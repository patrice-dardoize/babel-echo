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
      if (!existing.address && raw.address) existing.address = raw.address;
      if (!existing.civilite && raw.civilite) existing.civilite = raw.civilite;
      if (!existing.note && raw.note) existing.note = raw.note;
      if (Array.isArray(raw.groupIds) && raw.groupIds.length) {
        existing.groupIds = Array.from(new Set([...(existing.groupIds || []), ...raw.groupIds]));
      }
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
      address: (raw.address || '').trim(),
      note: raw.note || '',
      groupIds: Array.isArray(raw.groupIds) ? [...raw.groupIds] : [],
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

/* -------------------- CSV Import (Babel Echo Directory) -------------------- */

/**
 * Decodes raw CSV bytes as UTF-8 first, falling back to Windows-1252 (French Excel ANSI)
 * when UTF-8 decoding fails on accented characters.
 */
export function decodeCsvBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      text = new TextDecoder('windows-1252').decode(bytes);
    } catch {
      text = new TextDecoder('utf-8').decode(bytes);
    }
  }
  return text.replace(/^\uFEFF/, '');
}

/**
 * Detects the most likely CSV delimiter (';', ',', or '\t') from the first non-empty lines.
 */
export function detectCsvDelimiter(text) {
  const sampleLines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);

  if (!sampleLines.length) return ';';

  const candidates = [';', ',', '\t'];
  let bestDelim = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') i++;
          else inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          count++;
        }
      }
      return count;
    });

    const nonZero = counts.filter((c) => c > 0);
    if (!nonZero.length) continue;

    const first = counts[0];
    const consistent = counts.filter((c) => c === first && c > 0).length;
    const avg = nonZero.reduce((a, b) => a + b, 0) / sampleLines.length;
    // Favor delimiters that appear consistently across every sample row
    const score = consistent * 100 + avg * 10 + (delim === ';' ? 0.2 : delim === ',' ? 0.1 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes (""),
 * multiline cells, UTF-8 BOM, and auto-detected delimiters (';', ',', '\t').
 */
export function parseCsvTable(text, forcedDelimiter = null) {
  const cleaned = String(text || '').replace(/^\uFEFF/, '');
  if (!cleaned.trim()) {
    return { delimiter: forcedDelimiter || ';', rows: [], columnCount: 0 };
  }

  const delimiter = forcedDelimiter || detectCsvDelimiter(cleaned);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rows.push(row);
  }

  const columnCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const normalizedRows = rows.map((r) => {
    if (r.length === columnCount) return r;
    return [...r, ...new Array(columnCount - r.length).fill('')];
  });

  return { delimiter, rows: normalizedRows, columnCount };
}

function looksLikePhoneValue(val) {
  const s = String(val || '').trim();
  if (!s || /@/.test(s)) return false;
  const firstPart = s.split(':::')[0].trim();
  const digits = firstPart.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return false;
  // Reject values that contain lots of letters (e.g., postal addresses)
  if (/[a-zA-Z]{3,}/.test(firstPart)) return false;
  return true;
}

function looksLikeEmailValue(val) {
  const s = String(val || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.split(':::')[0].trim());
}

const CSV_HEADER_HINTS = new Set([
  'civilite',
  'titre',
  'title',
  'prefix',
  'name prefix',
  'salutation',
  'prenom',
  'first name',
  'firstname',
  'given name',
  'nom',
  'nom de famille',
  'last name',
  'lastname',
  'family name',
  'surname',
  'nom complet',
  'nom et prenom',
  'prenom et nom',
  'full name',
  'fullname',
  'name',
  'display name',
  'contact',
  'client',
  'patient',
  'personne',
  'telephone',
  'tel',
  'phone',
  'mobile',
  'portable',
  'gsm',
  'numero',
  'numero de telephone',
  'phone 1 value',
  'phone number',
  'cell',
  'whatsapp',
  'email',
  'e mail',
  'mail',
  'courriel',
  'e mail 1 value',
  'note',
  'notes',
  'commentaire',
  'commentaires',
  'remarque',
  'remarques',
  'entreprise',
  'societe'
]);

/**
 * Guesses whether row 0 of a parsed CSV table is a header row.
 */
export function detectCsvHasHeader(rows) {
  if (!rows || !rows.length) return true;
  const firstRow = rows[0];
  let headerHits = 0;
  let dataHits = 0;

  for (const cell of firstRow) {
    const norm = normalizeText(cell);
    if (!norm) continue;
    if (CSV_HEADER_HINTS.has(norm)) headerHits++;
    if (looksLikePhoneValue(cell) || looksLikeEmailValue(cell)) dataHits++;
  }

  if (headerHits > 0 && dataHits === 0) return true;
  if (dataHits > 0 && headerHits === 0) return false;
  return rows.length > 1;
}

/**
 * Automatically maps CSV columns to Babel Echo contact fields.
 * Supports French & English headers (including Google Contacts & Excel exports)
 * and falls back to content-based inference when headers are missing or custom.
 */
export function detectCsvColumnMapping(rows, hasHeader = true) {
  const mapping = {
    civilite: -1,
    prenom: -1,
    nom: -1,
    fullName: -1,
    phone: -1,
    email: -1,
    note: -1
  };

  if (!rows || !rows.length) return mapping;
  const colCount = rows[0].length;
  const headers = hasHeader ? rows[0].map((h) => normalizeText(h)) : [];
  const dataSample = (hasHeader ? rows.slice(1) : rows).slice(0, 15);

  const usedCols = new Set();

  if (hasHeader) {
    const pickHeader = (matchers) => {
      for (const fn of matchers) {
        for (let i = 0; i < headers.length; i++) {
          if (usedCols.has(i)) continue;
          if (fn(headers[i])) {
            usedCols.add(i);
            return i;
          }
        }
      }
      return -1;
    };

    mapping.civilite = pickHeader([
      (h) => h === 'civilite' || h === 'name prefix' || h === 'prefix' || h === 'salutation',
      (h) => h === 'titre' || h === 'title'
    ]);

    mapping.prenom = pickHeader([
      (h) => h === 'prenom' || h === 'first name' || h === 'firstname' || h === 'given name',
      (h) => h.includes('prenom') && !h.includes('nom complet') && !h.includes('et nom'),
      (h) => h.includes('first name') || h.includes('given name')
    ]);

    mapping.nom = pickHeader([
      (h) => h === 'nom' || h === 'nom de famille' || h === 'last name' || h === 'lastname' || h === 'family name' || h === 'surname',
      (h) => h.includes('last name') || h.includes('family name') || h.includes('nom de famille')
    ]);

    mapping.fullName = pickHeader([
      (h) =>
        h === 'nom complet' ||
        h === 'full name' ||
        h === 'fullname' ||
        h === 'display name' ||
        h === 'nom et prenom' ||
        h === 'prenom et nom',
      (h) => h === 'name' || h === 'contact' || h === 'client' || h === 'patient' || h === 'personne'
    ]);

    mapping.phone = pickHeader([
      (h) => h === 'mobile' || h === 'portable' || h === 'gsm' || h === 'tel mobile' || h === 'tel portable' || h === 'phone 1 value',
      (h) => h === 'telephone' || h === 'tel' || h === 'phone' || h === 'phone number' || h === 'numero' || h === 'numero de telephone' || h === 'cell' || h === 'whatsapp',
      (h) =>
        (h.includes('phone') || h.includes('tel') || h.includes('mobile') || h.includes('portable') || h.includes('gsm')) &&
        !h.includes('type') &&
        !h.includes('label')
    ]);

    mapping.email = pickHeader([
      (h) => h === 'email' || h === 'e mail' || h === 'mail' || h === 'courriel' || h === 'e mail 1 value',
      (h) => (h.includes('email') || h.includes('e mail') || h.includes('courriel')) && !h.includes('type') && !h.includes('label')
    ]);

    mapping.note = pickHeader([
      (h) => h === 'note' || h === 'notes' || h === 'commentaire' || h === 'commentaires' || h === 'remarque' || h === 'remarques',
      (h) => h.includes('note') || h.includes('comment') || h.includes('remarque') || h === 'entreprise' || h === 'societe' || h === 'organization name'
    ]);
  }

  // Content-based fallback for any unmapped essential columns (phone, email, names)
  if (dataSample.length) {
    if (mapping.phone === -1) {
      let bestCol = -1;
      let bestHits = 0;
      for (let c = 0; c < colCount; c++) {
        if (usedCols.has(c)) continue;
        const hits = dataSample.filter((r) => looksLikePhoneValue(r[c])).length;
        if (hits > bestHits) {
          bestHits = hits;
          bestCol = c;
        }
      }
      if (bestCol >= 0) {
        mapping.phone = bestCol;
        usedCols.add(bestCol);
      }
    }

    if (mapping.email === -1) {
      let bestCol = -1;
      let bestHits = 0;
      for (let c = 0; c < colCount; c++) {
        if (usedCols.has(c)) continue;
        const hits = dataSample.filter((r) => looksLikeEmailValue(r[c])).length;
        if (hits > bestHits) {
          bestHits = hits;
          bestCol = c;
        }
      }
      if (bestCol >= 0) {
        mapping.email = bestCol;
        usedCols.add(bestCol);
      }
    }

    if (mapping.prenom === -1 && mapping.nom === -1 && mapping.fullName === -1) {
      const textCols = [];
      for (let c = 0; c < colCount; c++) {
        if (usedCols.has(c)) continue;
        const hasLetters = dataSample.some((r) => /[a-zA-Z\u00C0-\u024F]{2,}/.test(String(r[c] || '')));
        if (hasLetters) textCols.push(c);
      }
      if (textCols.length >= 2) {
        mapping.prenom = textCols[0];
        mapping.nom = textCols[1];
      } else if (textCols.length === 1) {
        mapping.fullName = textCols[0];
      }
    }
  }

  return mapping;
}

function normalizeCiviliteValue(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const low = normalizeText(s);
  if (low === 'mme' || low === 'madame' || low === 'mrs' || low === 'ms') return 'Mme';
  if (low === 'mlle' || low === 'mademoiselle' || low === 'miss') return 'Mlle';
  if (low === 'm' || low === 'mr' || low === 'monsieur') return 'M.';
  if (low === 'dr' || low === 'docteur') return 'Dr';
  if (low === 'me' || low === 'maitre') return 'Me';
  return s.slice(0, 12);
}

/**
 * Converts parsed CSV rows into normalized Babel Echo (`source: 'app'`) contacts.
 */
export function buildAppContactsFromCsv({
  rows = [],
  hasHeader = true,
  mapping = {},
  defaultCountryCode = '+33'
}) {
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const contacts = [];
  let skipped = 0;
  const now = Date.now();

  const cellAt = (row, idx) => (idx >= 0 && idx < row.length ? String(row[idx] || '').trim() : '');

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    let civilite = normalizeCiviliteValue(cellAt(row, mapping.civilite));
    let prenom = cellAt(row, mapping.prenom);
    let nom = cellAt(row, mapping.nom);
    const rawFull = cellAt(row, mapping.fullName);

    if (!prenom && !nom && rawFull) {
      const split = splitFullName(rawFull);
      if (!civilite && split.civilite) civilite = split.civilite;
      prenom = split.prenom;
      nom = split.nom;
    }

    const rawPhoneCell = cellAt(row, mapping.phone);
    const firstPhone = rawPhoneCell.split(':::').map((p) => p.trim()).find(Boolean) || '';
    const phone = normalizePhone(firstPhone, defaultCountryCode);

    const rawEmailCell = cellAt(row, mapping.email);
    const email = (rawEmailCell.split(':::').map((e) => e.trim()).find(Boolean) || '').toLowerCase();
    const note = cellAt(row, mapping.note);

    if (!phone && !prenom && !nom) {
      skipped++;
      continue;
    }

    contacts.push({
      id: `app_csv_${now}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      civilite,
      prenom,
      nom,
      phone,
      email,
      defaultTemplateId: '',
      note,
      source: 'app',
      updatedAt: now
    });
  }

  return { contacts, skipped, totalRows: dataRows.length };
}

/**
 * Merges imported CSV contacts into `appContacts` (Babel Echo directory)
 * with configurable duplicate handling ('update' | 'skip' | 'add').
 */
export function mergeImportedAppContacts(
  existingAppContacts = [],
  importedContacts = [],
  { duplicateMode = 'update', defaultCountryCode = '+33' } = {}
) {
  const result = existingAppContacts.map((c) => ({ ...c, source: 'app' }));
  const indexByPhone = new Map();
  const indexByName = new Map();

  const registerIndex = (contact, idx) => {
    const pKey = phoneDigitsKey(contact.phone, defaultCountryCode);
    const nKey = normalizeText(`${contact.prenom || ''} ${contact.nom || ''}`);
    if (pKey && !indexByPhone.has(pKey)) indexByPhone.set(pKey, idx);
    if (nKey && !indexByName.has(nKey)) indexByName.set(nKey, idx);
  };

  result.forEach(registerIndex);

  let addedCount = 0;
  let updatedCount = 0;
  let skippedDuplicates = 0;

  for (const incoming of importedContacts) {
    const pKey = phoneDigitsKey(incoming.phone, defaultCountryCode);
    const nKey = normalizeText(`${incoming.prenom || ''} ${incoming.nom || ''}`);

    let matchIdx = -1;
    if (pKey && indexByPhone.has(pKey)) {
      matchIdx = indexByPhone.get(pKey);
    } else if (!pKey && nKey && indexByName.has(nKey)) {
      matchIdx = indexByName.get(nKey);
    }

    if (matchIdx >= 0 && duplicateMode !== 'add') {
      if (duplicateMode === 'skip') {
        skippedDuplicates++;
        continue;
      }
      const prev = result[matchIdx];
      result[matchIdx] = {
        ...prev,
        civilite: incoming.civilite || prev.civilite || '',
        prenom: incoming.prenom || prev.prenom || '',
        nom: incoming.nom || prev.nom || '',
        phone: incoming.phone || prev.phone || '',
        email: incoming.email || prev.email || '',
        note: incoming.note || prev.note || '',
        source: 'app',
        updatedAt: Date.now()
      };
      updatedCount++;
      continue;
    }

    const newIdx = result.length;
    const created = { ...incoming, source: 'app', updatedAt: Date.now() };
    result.push(created);
    registerIndex(created, newIdx);
    addedCount++;
  }

  return { merged: result, addedCount, updatedCount, skippedDuplicates };
}
