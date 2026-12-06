import { normalizePhone, normalizeText } from './contacts.js';

/**
 * Extracts potential phone numbers embedded inside an appointment title or description.
 */
function extractPhonesFromText(text, defaultCountryCode = '+33') {
  const matches = String(text || '').match(/(?:\+|00)?\d[\d\s.\-()]{7,16}\d/g) || [];
  const keys = new Set();
  for (const m of matches) {
    const norm = normalizePhone(m, defaultCountryCode);
    const digits = norm.replace(/\D/g, '');
    if (digits.length >= 9) keys.add(digits);
  }
  return Array.from(keys);
}

/**
 * Automatic & deterministic contact-to-appointment matcher.
 * Priority:
 *  1. Explicit manual link stored in eventContactLinks
 *  2. Explicit `babelContactId` metadata written by Babel Echo into Google Calendar extendedProperties
 *  3. Exact phone number found inside event title or description
 *  4. Attendee email match
 *  5. Learned alias match
 *  6. Fuzzy accent/case/order-agnostic Full Name match (Prénom Nom / Nom Prénom)
 *  7. Unique Surname match (or flags `ambiguous` with candidate list when multiple homonyms exist)
 */
export function matchEventToContact(
  event,
  contacts,
  { eventContactLinks = {}, learnedAliases = {}, defaultCountryCode = '+33' } = {}
) {
  const byId = new Map(contacts.map((c) => [c.id, c]));

  // 1. Explicit manual link
  const manual = eventContactLinks[event.key];
  if (manual?.contactId && byId.has(manual.contactId)) {
    return {
      status: 'matched',
      confidence: 'manual',
      contact: byId.get(manual.contactId),
      candidates: []
    };
  }

  // 2. Explicit Google Calendar private metadata written by Babel Echo
  if (event.babelContactId && byId.has(event.babelContactId)) {
    return {
      status: 'matched',
      confidence: 'linked',
      contact: byId.get(event.babelContactId),
      candidates: []
    };
  }

  const combinedRaw = `${event.title || ''} ${event.description || ''}`;
  const titleNorm = normalizeText(event.title || '');
  const fullNorm = normalizeText(combinedRaw);
  const fullTokens = new Set(fullNorm.split(' ').filter((w) => w.length >= 2));

  // 3. Phone number found in event title or description
  const foundPhones = extractPhonesFromText(combinedRaw, defaultCountryCode);
  if (foundPhones.length) {
    const phoneMatch = contacts.find((c) => c.phoneKey && foundPhones.includes(c.phoneKey));
    if (phoneMatch) {
      return {
        status: 'matched',
        confidence: 'phone',
        contact: phoneMatch,
        candidates: []
      };
    }
  }

  // 4. Attendee email match
  if (Array.isArray(event.attendeeEmails) && event.attendeeEmails.length) {
    const emails = new Set(event.attendeeEmails.map((e) => String(e).toLowerCase()));
    const emailMatch = contacts.find((c) => c.email && emails.has(c.email));
    if (emailMatch) {
      return {
        status: 'matched',
        confidence: 'email',
        contact: emailMatch,
        candidates: []
      };
    }
  }

  // 5. Learned alias match
  for (const [aliasKey, info] of Object.entries(learnedAliases)) {
    if (aliasKey && aliasKey.length >= 3 && fullNorm.includes(aliasKey) && byId.has(info.contactId)) {
      return {
        status: 'matched',
        confidence: 'learned',
        contact: byId.get(info.contactId),
        candidates: []
      };
    }
  }

  // 6. Full name (both tokens present, order-agnostic, accent-insensitive)
  const fullMatches = [];
  const partialMatches = [];

  for (const c of contacts) {
    const pNorm = normalizeText(c.prenom);
    const nNorm = normalizeText(c.nom);

    if (pNorm && nNorm) {
      const pParts = pNorm.split(' ').filter((w) => w.length >= 2);
      const nParts = nNorm.split(' ').filter((w) => w.length >= 2);
      const hasFirst = pParts.length > 0 && pParts.every((w) => fullTokens.has(w));
      const hasLast = nParts.length > 0 && nParts.every((w) => fullTokens.has(w));

      if (hasFirst && hasLast) {
        fullMatches.push({ contact: c, score: titleNorm.includes(nNorm) ? 100 : 90 });
        continue;
      }
      if (hasLast && nNorm.length >= 3) {
        partialMatches.push({ contact: c, matchedToken: nNorm, score: titleNorm.includes(nNorm) ? 65 : 50 });
        continue;
      }
    } else {
      const single = pNorm || nNorm;
      if (single && single.length >= 3 && fullTokens.has(single)) {
        partialMatches.push({ contact: c, matchedToken: single, score: 55 });
      }
    }
  }

  if (fullMatches.length === 1) {
    return {
      status: 'matched',
      confidence: 'auto',
      contact: fullMatches[0].contact,
      candidates: []
    };
  }

  if (fullMatches.length > 1) {
    return {
      status: 'ambiguous',
      confidence: 'ambiguous',
      contact: null,
      candidates: fullMatches.map((m) => m.contact)
    };
  }

  if (partialMatches.length === 1) {
    return {
      status: 'matched',
      confidence: 'auto_surname',
      contact: partialMatches[0].contact,
      candidates: []
    };
  }

  if (partialMatches.length > 1) {
    return {
      status: 'ambiguous',
      confidence: 'ambiguous',
      contact: null,
      candidates: partialMatches.map((m) => m.contact)
    };
  }

  return {
    status: 'unmatched',
    confidence: 'none',
    contact: null,
    candidates: []
  };
}
