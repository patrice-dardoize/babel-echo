import { normalizePhone, normalizeText } from './contacts.js';

export const CORE_DYNAMIC_TAGS = [
  { key: '{{prenom}}', labelFr: 'Prénom', labelEn: 'First name' },
  { key: '{{nom}}', labelFr: 'Nom', labelEn: 'Last name' },
  { key: '{{nom_complet}}', labelFr: 'Nom complet', labelEn: 'Full name' },
  { key: '{{civilite}}', labelFr: 'Civilité', labelEn: 'Title' },
  { key: '{{jour}}', labelFr: 'Jour (lundi…)', labelEn: 'Weekday' },
  { key: '{{date}}', labelFr: 'Date (JJ/MM)', labelEn: 'Date' },
  { key: '{{heure}}', labelFr: 'Heure début', labelEn: 'Start time' },
  { key: '{{heure_fin}}', labelFr: 'Heure fin', labelEn: 'End time' },
  { key: '{{duree}}', labelFr: 'Durée', labelEn: 'Duration' },
  { key: '{{motif}}', labelFr: 'Motif / Titre', labelEn: 'Subject' }
];

export const DYNAMIC_TAGS = [
  ...CORE_DYNAMIC_TAGS,
  { key: '{{adresse}}', labelFr: 'Adresse / Lieu', labelEn: 'Location', isAddress: true, tagType: 'address' },
  { key: '{{signature}}', labelFr: 'Signature', labelEn: 'Signature', isSignature: true, tagType: 'signature' }
];

const RESERVED_TAG_NAMES = new Set([
  'prenom',
  'nom',
  'nom_complet',
  'civilite',
  'jour',
  'date',
  'heure',
  'heure_fin',
  'duree',
  'motif'
]);

export function sanitizeCustomTagName(raw, fallback = 'tag', type = 'other') {
  let clean = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean) clean = fallback;
  if (RESERVED_TAG_NAMES.has(clean)) {
    const prefix = type === 'address' ? 'adresse' : type === 'signature' ? 'signature' : 'tag';
    clean = `${prefix}_${clean}`;
  }
  return clean;
}

export function sanitizeAddressTagName(raw, fallback = 'adresse') {
  return sanitizeCustomTagName(raw, fallback, 'address');
}

export function getNormalizedCustomTags(settings = {}) {
  let source = [];
  if (Array.isArray(settings.customTags) && settings.customTags.length) {
    source = settings.customTags.map((item) => ({ ...item }));
  } else {
    const legacyAddrs = Array.isArray(settings.addressTags) && settings.addressTags.length
      ? settings.addressTags
      : [
          {
            id: 'addr_default',
            tag: 'adresse',
            label: 'Adresse principale',
            value: settings.defaultAddress || '',
            isDefault: true
          }
        ];
    source = [
      ...legacyAddrs.map((a) => ({ ...a, type: 'address' })),
      {
        id: 'sig_default',
        type: 'signature',
        tag: 'signature',
        label: 'Signature principale',
        value: String(settings.signature || '').trim(),
        isDefault: true
      }
    ];
  }

  let addrIdx = 0;
  let sigIdx = 0;
  let otherIdx = 0;
  const seenTags = new Set();

  const normalized = source.map((raw, idx) => {
    const type = raw?.type === 'address' || raw?.type === 'signature' ? raw.type : 'other';
    let fallbackTag = 'tag';
    let fallbackLabel = 'Tag';
    if (type === 'address') {
      addrIdx += 1;
      fallbackTag = addrIdx === 1 ? 'adresse' : `adresse_${addrIdx}`;
      fallbackLabel = addrIdx === 1 ? 'Adresse principale' : `Adresse ${addrIdx}`;
    } else if (type === 'signature') {
      sigIdx += 1;
      fallbackTag = sigIdx === 1 ? 'signature' : `signature_${sigIdx}`;
      fallbackLabel = sigIdx === 1 ? 'Signature principale' : `Signature ${sigIdx}`;
    } else {
      otherIdx += 1;
      fallbackTag = `tag_${otherIdx}`;
      fallbackLabel = `Tag ${otherIdx}`;
    }

    const baseTag = sanitizeCustomTagName(raw?.tag, fallbackTag, type);
    let candidate = baseTag;
    let suffix = 2;
    while (seenTags.has(candidate)) {
      candidate = `${baseTag}_${suffix++}`;
    }
    seenTags.add(candidate);

    const cleanWeekdays =
      type === 'address' && Array.isArray(raw?.weekdays)
        ? Array.from(
            new Set(
              raw.weekdays
                .map((d) => Number(d))
                .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            )
          )
        : [];

    return {
      id: raw?.id || `${type}_${idx + 1}`,
      type,
      tag: candidate,
      label: String(raw?.label || fallbackLabel).trim() || fallbackLabel,
      value: String(raw?.value ?? '').trim(),
      isDefault: type === 'address' || type === 'signature' ? Boolean(raw?.isDefault) : false,
      ...(type === 'address' ? { weekdays: cleanWeekdays } : {})
    };
  });

  // Guarantee at least 1 address tag and 1 default address
  let addrs = normalized.filter((t) => t.type === 'address');
  if (!addrs.length) {
    const defAddr = {
      id: 'addr_default',
      type: 'address',
      tag: seenTags.has('adresse') ? 'adresse_1' : 'adresse',
      label: 'Adresse principale',
      value: String(settings.defaultAddress || '').trim(),
      isDefault: true,
      weekdays: []
    };
    seenTags.add(defAddr.tag);
    normalized.unshift(defAddr);
    addrs = [defAddr];
  }
  if (!addrs.some((a) => a.isDefault)) {
    addrs[0].isDefault = true;
  } else {
    let foundDef = false;
    addrs.forEach((a) => {
      if (a.isDefault && !foundDef) foundDef = true;
      else a.isDefault = false;
    });
  }

  // Guarantee at least 1 signature tag and 1 default signature
  let sigs = normalized.filter((t) => t.type === 'signature');
  if (!sigs.length) {
    const defSig = {
      id: 'sig_default',
      type: 'signature',
      tag: seenTags.has('signature') ? 'signature_1' : 'signature',
      label: 'Signature principale',
      value: String(settings.signature || '').trim(),
      isDefault: true
    };
    seenTags.add(defSig.tag);
    const firstNonAddrIdx = normalized.findIndex((t) => t.type !== 'address');
    if (firstNonAddrIdx >= 0) normalized.splice(firstNonAddrIdx, 0, defSig);
    else normalized.push(defSig);
    sigs = [defSig];
  }
  if (!sigs.some((s) => s.isDefault)) {
    sigs[0].isDefault = true;
  } else {
    let foundDef = false;
    sigs.forEach((s) => {
      if (s.isDefault && !foundDef) foundDef = true;
      else s.isDefault = false;
    });
  }

  return normalized;
}

export function getNormalizedAddressTags(settings = {}) {
  return getNormalizedCustomTags(settings).filter((t) => t.type === 'address');
}

export function getNormalizedSignatureTags(settings = {}) {
  return getNormalizedCustomTags(settings).filter((t) => t.type === 'signature');
}

export function getDefaultAddressValue(settings = {}) {
  const tags = getNormalizedAddressTags(settings);
  const def = tags.find((a) => a.isDefault) || tags[0];
  return def?.value || settings.defaultAddress || '';
}

export function getAddressTagForDate(settings = {}, dateOrIso = null) {
  const dt =
    dateOrIso instanceof Date
      ? dateOrIso
      : typeof dateOrIso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateOrIso)
        ? new Date(
            Number(dateOrIso.slice(0, 4)),
            Number(dateOrIso.slice(5, 7)) - 1,
            Number(dateOrIso.slice(8, 10))
          )
        : new Date();
  const dow = dt.getDay();
  const closed = Array.isArray(settings.closedWeekdays) ? settings.closedWeekdays : [6, 0];
  const tags = getNormalizedAddressTags(settings);
  const byDay = !closed.includes(dow)
    ? tags.find((a) => Array.isArray(a.weekdays) && a.weekdays.includes(dow) && a.value)
    : null;
  if (byDay) return { tag: byDay, matchedByDay: true, dow };
  const def = tags.find((a) => a.isDefault && a.value) || tags.find((a) => a.value) || null;
  return { tag: def, matchedByDay: false, dow };
}

export function getDefaultSignatureValue(settings = {}) {
  const tags = getNormalizedSignatureTags(settings);
  const def = tags.find((s) => s.isDefault) || tags[0];
  return def ? def.value : String(settings.signature || '');
}

export function getAllDynamicTags(settings = {}, lang = 'fr') {
  const typeRank = { address: 0, signature: 1, other: 2 };
  const customTags = [...getNormalizedCustomTags(settings)].sort(
    (a, b) => (typeRank[a.type] ?? 2) - (typeRank[b.type] ?? 2)
  );
  const seen = new Set();
  const customChips = [];

  for (const item of customTags) {
    const key = `{{${item.tag}}}`;
    if (seen.has(key)) continue;
    seen.add(key);
    customChips.push({
      key,
      labelFr: item.label || item.tag,
      labelEn: item.label || item.tag,
      isAddress: item.type === 'address',
      isSignature: item.type === 'signature',
      isCustom: item.type === 'other',
      tagType: item.type
    });
  }

  // Always ensure {{adresse}} is available as a generic location/default-address tag
  if (!seen.has('{{adresse}}')) {
    customChips.unshift({
      key: '{{adresse}}',
      labelFr: lang === 'en' ? 'Event / Default address' : 'Adresse du RDV / Défaut',
      labelEn: 'Event / Default address',
      isAddress: true,
      isSignature: false,
      isCustom: false,
      tagType: 'address'
    });
  }

  return [...CORE_DYNAMIC_TAGS, ...customChips];
}

function formatWeekday(date, lang = 'fr') {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'fr-FR', { weekday: 'long' }).format(date);
}

function formatShortDate(date, lang = 'fr') {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
    day: '2-digit',
    month: '2-digit'
  }).format(date);
}

function formatTime(date) {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(date);
}

function formatDuration(start, end) {
  const mins = Math.max(5, Math.round((end.getTime() - start.getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${h}h${String(rem).padStart(2, '0')}` : `${h}h`;
}

export function cleanMotifFromTitle(title, contact) {
  let clean = String(title || '').trim();
  if (!clean) return 'rendez-vous';
  if (contact) {
    const names = [contact.fullName, `${contact.prenom} ${contact.nom}`, `${contact.nom} ${contact.prenom}`, contact.nom, contact.prenom]
      .filter((s) => s && s.trim().length >= 2);
    for (const n of names) {
      const escaped = n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      clean = clean.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '');
    }
  }
  clean = clean
    .replace(/^[\s\-—:|•/]+|[\s\-—:|•/]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return clean || String(title || 'rendez-vous').trim();
}

export function buildTagValues(event, contact, settings = {}, lang = 'fr') {
  const start = new Date(event.start);
  const end = new Date(event.end || start.getTime() + 60 * 60000);
  const fullName = contact
    ? `${contact.prenom || ''} ${contact.nom || ''}`.trim() || contact.fullName || ''
    : '';
  const customTags = getNormalizedCustomTags(settings);
  const defaultAddr = getDefaultAddressValue(settings);
  const defaultSig = getDefaultSignatureValue(settings);
  const placeholderAddr = lang === 'en' ? '[Location]' : '[Adresse]';

  const map = {
    '{{prenom}}': contact?.prenom || (lang === 'en' ? '[First name]' : '[Prénom]'),
    '{{nom}}': contact?.nom || (lang === 'en' ? '[Last name]' : '[Nom]'),
    '{{nom_complet}}': fullName || (lang === 'en' ? '[Contact]' : '[Contact]'),
    '{{civilite}}': contact?.civilite || '',
    '{{jour}}': formatWeekday(start, lang),
    '{{date}}': formatShortDate(start, lang),
    '{{heure}}': formatTime(start),
    '{{heure_fin}}': formatTime(end),
    '{{duree}}': formatDuration(start, end),
    '{{adresse}}': event.location || defaultAddr || placeholderAddr,
    '{{motif}}': event.motif || cleanMotifFromTitle(event.title, contact),
    '{{signature}}': defaultSig
  };

  for (const item of customTags) {
    const key = `{{${item.tag}}}`;
    if (item.type === 'address' && item.tag === 'adresse') {
      map[key] = event.location || item.value || defaultAddr || placeholderAddr;
    } else if (item.type === 'signature' && item.tag === 'signature') {
      map[key] = item.value || defaultSig;
    } else {
      map[key] = item.value || (item.type === 'signature' ? '' : `[${item.label || item.tag}]`);
    }
  }

  return map;
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderTemplateText(templateBody, event, contact, settings = {}, { highlight = false, lang = 'fr' } = {}) {
  const values = buildTagValues(event, contact, settings, lang);
  let out = highlight ? escapeHtml(templateBody || '') : String(templateBody || '');

  for (const [tag, val] of Object.entries(values)) {
    const renderedVal = highlight
      ? val
        ? `<span class="resolved-tag">${escapeHtml(val)}</span>`
        : ''
      : val;
    out = out.split(tag).join(renderedVal);
  }

  // Tidy double spaces created by empty optional tags (like empty civilite or signature)
  return out.replace(/[ \t]{2,}/g, ' ').replace(/ \./g, '.').trim();
}

/**
 * Picks the best default template for an appointment:
 * 1. Contact's preferred template
 * 2. Template whose keywords match the appointment title/motif
 * 3. Default template
 */
export function pickAutoTemplate(event, contact, templates = []) {
  if (!templates.length) return null;
  if (contact?.defaultTemplateId) {
    const found = templates.find((t) => t.id === contact.defaultTemplateId);
    if (found) return found;
  }

  return templates.find((t) => t.isDefault) || templates[0];
}

/**
 * Computes SMS length & segment count (detecting GSM-7 vs Unicode/UCS-2 accents like é/à/ç).
 */
export function analyzeSmsLength(text) {
  const s = String(text || '');
  const len = s.length;
  // Standard GSM-7 basic character set check (French ç, ê, ô, î, ï, œ, etc. trigger UCS-2 on many carriers)
  const gsm7Regex = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà]*$/;
  const isUnicode = !gsm7Regex.test(s);
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;
  const segments = len <= singleLimit ? 1 : Math.ceil(len / multiLimit);
  return { length: len, segments, isUnicode, limit: segments === 1 ? singleLimit : segments * multiLimit };
}

/**
 * Builds a native `sms:` URI compatible with Android, iOS, and Windows Phone Link.
 */
export function buildSmsUri(phone, body, defaultCountryCode = '+33') {
  const norm = normalizePhone(phone, defaultCountryCode);
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const sep = isIOS ? '&' : '?';
  return `sms:${encodeURIComponent(norm)}${sep}body=${encodeURIComponent(body || '')}`;
}

/**
 * Builds a WhatsApp click-to-chat URL (`https://wa.me/<digits>?text=...`).
 */
export function buildWhatsAppUrl(phone, body, defaultCountryCode = '+33') {
  const norm = normalizePhone(phone, defaultCountryCode);
  const digits = norm.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(body || '')}`;
}
