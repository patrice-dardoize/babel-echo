import { normalizePhone, normalizeText } from './contacts.js';

export const DYNAMIC_TAGS = [
  { key: '{{prenom}}', labelFr: 'Prénom', labelEn: 'First name' },
  { key: '{{nom}}', labelFr: 'Nom', labelEn: 'Last name' },
  { key: '{{nom_complet}}', labelFr: 'Nom complet', labelEn: 'Full name' },
  { key: '{{civilite}}', labelFr: 'Civilité', labelEn: 'Title' },
  { key: '{{jour}}', labelFr: 'Jour (lundi…)', labelEn: 'Weekday' },
  { key: '{{date}}', labelFr: 'Date (JJ/MM)', labelEn: 'Date' },
  { key: '{{heure}}', labelFr: 'Heure début', labelEn: 'Start time' },
  { key: '{{heure_fin}}', labelFr: 'Heure fin', labelEn: 'End time' },
  { key: '{{duree}}', labelFr: 'Durée', labelEn: 'Duration' },
  { key: '{{adresse}}', labelFr: 'Adresse / Lieu', labelEn: 'Location' },
  { key: '{{motif}}', labelFr: 'Motif / Titre', labelEn: 'Subject' },
  { key: '{{signature}}', labelFr: 'Signature', labelEn: 'Signature' }
];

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

  return {
    '{{prenom}}': contact?.prenom || (lang === 'en' ? '[First name]' : '[Prénom]'),
    '{{nom}}': contact?.nom || (lang === 'en' ? '[Last name]' : '[Nom]'),
    '{{nom_complet}}': fullName || (lang === 'en' ? '[Contact]' : '[Contact]'),
    '{{civilite}}': contact?.civilite || '',
    '{{jour}}': formatWeekday(start, lang),
    '{{date}}': formatShortDate(start, lang),
    '{{heure}}': formatTime(start),
    '{{heure_fin}}': formatTime(end),
    '{{duree}}': formatDuration(start, end),
    '{{adresse}}': event.location || settings.defaultAddress || (lang === 'en' ? '[Location]' : '[Adresse]'),
    '{{motif}}': event.motif || cleanMotifFromTitle(event.title, contact),
    '{{signature}}': settings.signature || ''
  };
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

  const hay = normalizeText(`${event.title || ''} ${event.motif || ''} ${event.description || ''}`);
  for (const tpl of templates) {
    if (!tpl.keywords) continue;
    const kws = String(tpl.keywords)
      .split(',')
      .map((k) => normalizeText(k))
      .filter((k) => k.length >= 2);
    if (kws.some((kw) => hay.includes(kw))) {
      return tpl;
    }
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
