/**
 * Multi-directory contact utilities (App, Google, Phone):
 * - Phone normalization (E.164 / French +33)
 * - Unified deduplication with configurable source priority
 * - Android Contact Picker API & vCard (.vcf) / CSV import
 */

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePhone(raw, defaultCountryCode = '+33') {
  const s = String(raw || '').trim();
  if (!s) return '';
  let cleaned = s.replace(/[^\d+]/g, '');
  if (!cleaned) return '';

  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }
  if (!cleaned.startsWith('+')) {
    const cc = String(defaultCountryCode || '+33').replace(/[^\d+]/g, '') || '+33';
    if (cleaned.startsWith('0') && cleaned.length >= 9) {
      cleaned = cc + cleaned.slice(1);
    } else if (cleaned.length >= 9 && cc === '+33' && cleaned.startsWith('33')) {
      cleaned = '+' + cleaned;
    } else {
      cleaned = cc + cleaned;
    }
  }
  return cleaned;
}

export function formatPhoneDisplay(raw) {
  const norm = normalizePhone(raw);
  if (!norm) return String(raw || '').trim();
  if (norm.startsWith('+33') && norm.length === 12) {
    const rest = norm.slice(3);
    return `+33 ${rest[0]} ${rest.slice(1, 3)} ${rest.slice(3, 5)} ${rest.slice(5, 7)} ${rest.slice(7, 9)}`;
  }
  return norm;
}

export function phoneDigitsKey(raw, defaultCountryCode = '+33') {
  const norm = normalizePhone(raw, defaultCountryCode);
  return norm.replace(/\D/g, '');
}

export function splitFullName(fullName) {
  const cleaned = String(fullName || '').trim();
  if (!cleaned) return { civilite: '', prenom: '', nom: '' };
  let civilite = '';
  let rest = cleaned;
  const civMatch = rest.match(/^(mme|mr|m\.|mlle|dr|me)\s+/i);
  if (civMatch) {
    const rawCiv = civMatch[1].toLowerCase();
    if (rawCiv === 'mme') civilite = 'Mme';
    else if (rawCiv === 'mlle') civilite = 'Mlle';
    else if (rawCiv === 'dr') civilite = 'Dr';
    else if (rawCiv === 'me') civilite = 'Me';
    else civilite = 'M.';
    rest = rest.slice(civMatch[0].length).trim();
  }
  const parts = rest.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return { civilite, prenom: parts[0], nom: '' };
  }
  return {
    civilite,
    prenom: parts[0],
    nom: parts.slice(1).join(' ')
  };
}

export function getContactDisplayName(contact) {
  if (!contact) return '';
  const parts = [contact.civilite, contact.prenom, contact.nom].filter(Boolean);
  return parts.join(' ').trim() || contact.fullName || contact.phone || 'Contact';
}

/**
 * Merges contacts from App, Google, and Phone directories according to priority order.
 * Keeps all unique entries and tags merged duplicates with `otherSources`.
 */
export function mergeContactsByPriority(
  { appContacts = [], googleContacts = [], phoneContacts = [] },
  priority = ['app', 'google', 'phone'],
  defaultCountryCode = '+33'
) {
  const buckets = {
    app: appContacts.map((c) => ({ ...c, source: 'app' })),
    google: googleContacts.map((c) => ({ ...c, source: 'google' })),
    phone: phoneContacts.map((c) => ({ ...c, source: 'phone' }))
  };

  const ordered = [];
  for (const src of priority) {
    if (buckets[src]) ordered.push(...buckets[src]);
  }
  for (const src of ['app', 'google', 'phone']) {
    if (!priority.includes(src) && buckets[src]) ordered.push(...buckets[src]);
  }

  const byPhone = new Map();
  const byName = new Map();
  const merged = [];

  for (const raw of ordered) {
    const phoneNorm = normalizePhone(raw.phone, defaultCountryCode);
    const phoneKey = phoneNorm.replace(/\D/g, '');
    const fullName = `${raw.prenom || ''} ${raw.nom || ''}`.trim() || raw.fullName || '';
    const nameKey = normalizeText(fullName);

    let existing = null;
    if (phoneKey && byPhone.has(phoneKey)) {
      existing = byPhone.get(phoneKey);
    } else if (!phoneKey && nameKey && byName.has(nameKey)) {
      existing = byName.get(nameKey);
    }

    if (existing) {
      if (!existing.otherSources.includes(raw.source) && existing.source !== raw.source) {
        existing.otherSources.push(raw.source);
      }
      if (!existing.email && raw.email) existing.email = raw.email;
      if (!existing.civilite && raw.civilite) existing.civilite = raw.civilite;
      if (!existing.note && raw.note) existing.note = raw.note;
      continue;
    }

    const item = {
      id: raw.id || `${raw.source}_${Math.random().toString(36).slice(2, 10)}`,
      civilite: raw.civilite || '',
      prenom: raw.prenom || '',
      nom: raw.nom || '',
      fullName: fullName || phoneNorm || 'Contact',
      phone: phoneNorm || String(raw.phone || '').trim(),
      phoneDisplay: formatPhoneDisplay(phoneNorm || raw.phone),
      phoneKey,
      email: (raw.email || '').trim().toLowerCase(),
      note: raw.note || '',
      defaultTemplateId: raw.defaultTemplateId || '',
      source: raw.source,
      otherSources: [],
      updatedAt: raw.updatedAt || Date.now()
    };

    merged.push(item);
    if (phoneKey) byPhone.set(phoneKey, item);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, item);
  }

  return merged.sort((a, b) =>
    normalizeText(`${a.nom} ${a.prenom}`).localeCompare(normalizeText(`${b.nom} ${b.prenom}`))
  );
}

export function isContactPickerSupported() {
  return Boolean(navigator.contacts && typeof navigator.contacts.select === 'function');
}

/**
 * Opens Android Chrome native Contact Picker API.
 */
export async function pickPhoneContacts(defaultCountryCode = '+33') {
  if (!isContactPickerSupported()) {
    throw new Error('CONTACT_PICKER_UNSUPPORTED');
  }
  const props = ['name', 'tel', 'email'];
  const selected = await navigator.contacts.select(props, { multiple: true });
  const results = [];
  for (const entry of selected || []) {
    const rawName = Array.isArray(entry.name) ? entry.name[0] : '';
    const rawTel = Array.isArray(entry.tel) ? entry.tel[0] : '';
    const rawEmail = Array.isArray(entry.email) ? entry.email[0] : '';
    if (!rawName && !rawTel) continue;
    const { civilite, prenom, nom } = splitFullName(rawName);
    const phone = normalizePhone(rawTel, defaultCountryCode);
    results.push({
      id: 'phone_' + (phoneDigitsKey(phone) || Math.random().toString(36).slice(2, 10)),
      civilite,
      prenom: prenom || rawName || 'Contact',
      nom,
      phone,
      email: rawEmail || '',
      note: 'Importé du téléphone',
      source: 'phone',
      updatedAt: Date.now()
    });
  }
  return results;
}

/**
 * Parses a vCard (.vcf) file into phone contacts.
 */
export function parseVCard(text, defaultCountryCode = '+33') {
  const unfolded = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const contacts = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let fn = '';
    let nField = '';
    let tel = '';
    let email = '';

    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).toUpperCase();
      const val = line.slice(idx + 1).trim();
      if (!val) continue;

      if (key === 'FN' || key.startsWith('FN;')) fn = val;
      else if (key === 'N' || key.startsWith('N;')) nField = val;
      else if ((key === 'TEL' || key.startsWith('TEL;')) && !tel) tel = val;
      else if ((key === 'EMAIL' || key.startsWith('EMAIL;')) && !email) email = val;
    }

    if (!fn && !nField && !tel) continue;

    let civilite = '';
    let prenom = '';
    let nom = '';
    if (nField) {
      const parts = nField.split(';');
      nom = (parts[0] || '').trim();
      prenom = (parts[1] || '').trim();
      civilite = (parts[3] || '').trim();
    }
    if (!prenom && !nom && fn) {
      ({ civilite, prenom, nom } = splitFullName(fn));
    }

    const phone = normalizePhone(tel, defaultCountryCode);
    if (!phone && !prenom && !nom) continue;

    contacts.push({
      id: 'phone_' + (phoneDigitsKey(phone) || Math.random().toString(36).slice(2, 10)),
      civilite,
      prenom: prenom || fn || 'Contact',
      nom,
      phone,
      email,
      note: 'Import vCard (.vcf)',
      source: 'phone',
      updatedAt: Date.now()
    });
  }

  return contacts;
}
