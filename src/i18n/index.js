import { fr } from './fr.js';
import { en } from './en.js';

const DICTS = { fr, en };
let currentLang = 'fr';

export function resolveLang(pref = 'auto') {
  if (pref === 'fr' || pref === 'en') return pref;
  const nav = (navigator.language || 'fr').toLowerCase();
  return nav.startsWith('en') ? 'en' : 'fr';
}

export function setLang(pref = 'auto') {
  currentLang = resolveLang(pref);
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function getLang() {
  return currentLang;
}

function lookup(dict, key) {
  if (!dict) return undefined;
  if (key in dict) return dict[key];
  if (!key.includes('.')) return undefined;
  return key.split('.').reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined), dict);
}

export function t(key, vars = {}) {
  const dict = DICTS[currentLang] || DICTS.fr;
  const val = lookup(dict, key) ?? lookup(DICTS.fr, key) ?? key;
  if (typeof val !== 'string') return val;
  let str = val;
  for (const [k, v] of Object.entries(vars)) {
    str = str.split(`{${k}}`).join(String(v));
  }
  return str;
}
