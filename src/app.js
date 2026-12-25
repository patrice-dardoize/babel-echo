import { APP_CONFIG } from './config.js';
import { isWebAuthnSupported, registerBiometric, verifyBiometric } from './auth/auth.js';
import {
  DEFAULT_SETTINGS,
  DEFAULT_TEMPLATES,
  createEmptyStore,
  kvGet,
  kvSet
} from './core/db.js';
import {
  fetchBabelAssetsWallpapers,
  getCachedBabelAssetsWallpapers,
  getPreferredBackdropDim,
  normalizeWallpaperId,
  resolveBabelAssetImageUrl,
  resolveBabelAssetName
} from './core/babelAssets.js';
import { hashPin, verifyPinHash } from './core/crypto.js';
import { renderQrSvg } from './core/qr.js';
import {
  buildAppContactsFromCsv,
  decodeCsvBuffer,
  detectCsvColumnMapping,
  detectCsvHasHeader,
  formatPhoneDisplay,
  getContactDisplayName,
  isContactPickerSupported,
  mergeContactsByPriority,
  mergeImportedAppContacts,
  normalizePhone,
  normalizeText,
  parseCsvTable,
  parseVCard,
  pickPhoneContacts
} from './core/contacts.js';
import { matchEventToContact } from './core/matcher.js';
import {
  analyzeSmsLength,
  buildSmsUri,
  buildWhatsAppUrl,
  cleanMotifFromTitle,
  escapeHtml,
  getAddressTagForDate,
  getAllDynamicTags,
  getDefaultAddressValue,
  getDefaultSignatureValue,
  getNormalizedAddressTags,
  getNormalizedCustomTags,
  getNormalizedSignatureTags,
  pickAutoTemplate,
  renderTemplateText,
  sanitizeAddressTagName,
  sanitizeCustomTagName
} from './core/templates.js';
import { COUNTRY_DIAL_CODES, findCountryDial } from './core/countryCodes.js';
import { buildDemoDataset } from './core/demoData.js';
import {
  connectGoogle,
  disconnectGoogle,
  ensureGoogleToken,
  getGoogleSession
} from './services/googleAuth.js';
import {
  createGoogleCalendarEvent,
  createNamedGoogleCalendar,
  deleteGoogleCalendarEvent,
  ensureDedicatedCalendar,
  fetchUpcomingGoogleEvents,
  listGoogleCalendars,
  updateGoogleCalendarEvent
} from './services/googleCalendar.js';
import {
  createGoogleContact,
  fetchGoogleContactGroups,
  fetchGoogleContacts,
  reconcileGoogleContactGroups
} from './services/googleContacts.js';
import { getOneDriveSession } from './services/oneDriveSync.js';
import {
  attachAddressAutocomplete,
  closeAddressAutocomplete
} from './services/addressSuggest.js';
import { mountAddressMapPicker } from './services/mapPicker.js';
import {
  getStorageProvider,
  listStorageProviders,
  mergeSyncedPayloads,
  restoreAllStorageSessions
} from './services/storageRegistry.js';
import { getLang, setLang, t } from './i18n/index.js';

const KV_SETTINGS = 'settings';
const KV_STORE = 'store';
const BING_CACHE_KEY = 'be_bing_daily';

const ALL_WALLPAPER_CLASSES = [
  'wp-aquatic',
  'wp-beach',
  'wp-aurora',
  'wp-starry',
  'wp-spring',
  'wp-summer',
  'wp-autumn',
  'wp-winter',
  'wp-bing',
  'wp-ocean',
  'wp-sunset',
  'wp-forest',
  'wp-amethyst',
  'wp-obsidian'
];

const ACCENT_PRESETS = {
  blue:   { label: 'Bleu',      hex: '#2563eb', soft: 'rgba(37, 99, 235, 0.30)', softLight: 'rgba(37, 99, 235, 0.14)', border: 'rgba(96, 165, 250, 0.85)', borderLight: '#2563eb', fgLight: '#1e40af', fgDark: '#eff6ff', ring: 'rgba(59, 130, 246, 0.36)', grad: 'linear-gradient(135deg, #2563eb, #38bdf8)' },
  violet: { label: 'Violet',    hex: '#7c3aed', soft: 'rgba(124, 58, 237, 0.28)', softLight: 'rgba(124, 58, 237, 0.14)', border: 'rgba(167, 139, 250, 0.85)', borderLight: '#7c3aed', fgLight: '#5b21b6', fgDark: '#f5f3ff', ring: 'rgba(139, 92, 246, 0.35)', grad: 'linear-gradient(135deg, #7c3aed, #a855f7)' },
  teal:   { label: 'Turquoise', hex: '#0d9488', soft: 'rgba(13, 148, 136, 0.28)', softLight: 'rgba(13, 148, 136, 0.14)', border: 'rgba(45, 212, 191, 0.85)', borderLight: '#0f766e', fgLight: '#115e59', fgDark: '#f0fdfa', ring: 'rgba(20, 184, 166, 0.36)', grad: 'linear-gradient(135deg, #0ea5e9, #0d9488)' },
  green:  { label: 'Vert',      hex: '#16a34a', soft: 'rgba(22, 163, 74, 0.28)', softLight: 'rgba(22, 163, 74, 0.14)', border: 'rgba(74, 222, 128, 0.85)', borderLight: '#15803d', fgLight: '#166534', fgDark: '#f0fdf4', ring: 'rgba(34, 197, 94, 0.36)', grad: 'linear-gradient(135deg, #16a34a, #10b981)' },
  amber:  { label: 'Ambre',     hex: '#b45309', soft: 'rgba(180, 83, 9, 0.28)', softLight: 'rgba(180, 83, 9, 0.14)', border: 'rgba(251, 191, 36, 0.85)', borderLight: '#b45309', fgLight: '#92400e', fgDark: '#fffbeb', ring: 'rgba(245, 158, 11, 0.36)', grad: 'linear-gradient(135deg, #d97706, #b45309)' },
  pink:   { label: 'Rose',      hex: '#be185d', soft: 'rgba(190, 24, 93, 0.28)', softLight: 'rgba(190, 24, 93, 0.14)', border: 'rgba(244, 114, 182, 0.85)', borderLight: '#be185d', fgLight: '#9d174d', fgDark: '#fdf2f8', ring: 'rgba(236, 72, 153, 0.36)', grad: 'linear-gradient(135deg, #ec4899, #be185d)' }
};

const UI_STYLE_ICONS = {
  modern: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 9-9 9-9-9 9-9z"/></svg>`,
  classic: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="8" y1="14" x2="16" y2="14"/></svg>`
};

const THEME_ICONS = {
  auto: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" opacity="0.35"/></svg>`,
  light: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  dark: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
};

const VIEWMODE_ICONS = {
  cards: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  list: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`,
  compact: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="5" height="4" rx="1"/><rect x="10" y="4" width="5" height="4" rx="1"/><rect x="17" y="4" width="4" height="4" rx="1"/><rect x="3" y="10" width="5" height="4" rx="1"/><rect x="10" y="10" width="5" height="4" rx="1"/><rect x="17" y="10" width="4" height="4" rx="1"/><rect x="3" y="16" width="5" height="4" rx="1"/><rect x="10" y="16" width="5" height="4" rx="1"/><rect x="17" y="16" width="4" height="4" rx="1"/></svg>`
};

const DIRECTORY_DEFS = [
  { id: 'app', icon: '✦', nameKey: 'sourceApp', descFr: 'Contacts privés Babel Echo (import .csv, synchronisés Windows ⇄ Android).', descEn: 'Private Babel Echo contacts (CSV import, synced across Windows & Android).' },
  { id: 'google', icon: '🔵', nameKey: 'sourceGoogle', descFr: 'Contacts synchronisés depuis votre compte Google.', descEn: 'Contacts synced from your Google Contacts account.' },
  { id: 'phone', icon: '📱', nameKey: 'sourcePhone', descFr: 'Contacts importés depuis votre téléphone Android ou fichier .vcf.', descEn: 'Contacts imported from your Android phone or .vcf file.' }
];

function getSettingsTopics() {
  return [
    { id: 'google', icon: '☁️', label: t('settingsNavGoogle') },
    { id: 'storage', icon: '💾', label: t('settingsNavStorage') },
    { id: 'calendar', icon: '📅', label: t('settingsNavCalendar') },
    { id: 'directories', icon: '👥', label: t('settingsNavDirectories') },
    { id: 'matching', icon: '🏷️', label: t('settingsNavMatching') },
    { id: 'appearance', icon: '🎨', label: t('settingsNavAppearance') },
    { id: 'install', icon: '📲', label: t('settingsNavInstall') },
    { id: 'security', icon: '🛡', label: t('settingsNavSecurity') },
    { id: 'about', icon: 'ℹ', label: t('settingsNavAbout') }
  ];
}

const WEEKDAY_DEFS = [
  { id: 1, short: 'Lun', letter: 'L', label: 'Lundi' },
  { id: 2, short: 'Mar', letter: 'M', label: 'Mardi' },
  { id: 3, short: 'Mer', letter: 'M', label: 'Mercredi' },
  { id: 4, short: 'Jeu', letter: 'J', label: 'Jeudi' },
  { id: 5, short: 'Ven', letter: 'V', label: 'Vendredi' },
  { id: 6, short: 'Sam', letter: 'S', label: 'Samedi' },
  { id: 0, short: 'Dim', letter: 'D', label: 'Dimanche' }
];

function toLocalIsoDate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function addLocalDays(dt, days) {
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + days);
}

function startOfWeekMonday(dt) {
  const day = dt.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addLocalDays(dt, diff);
}

function getIsoWeekNumber(dt) {
  const tmp = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
}

function getClosedWeekdays() {
  const raw = Array.isArray(app.settings.closedWeekdays) ? app.settings.closedWeekdays : [6, 0];
  const unique = Array.from(
    new Set(raw.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  );
  return unique.length >= 7 ? unique.slice(0, 6) : unique;
}

function isWeekdayClosed(dow) {
  return getClosedWeekdays().includes(dow);
}

function isDateClosed(dt) {
  return isWeekdayClosed(dt.getDay());
}

function getOpenWeekdays() {
  const open = WEEKDAY_DEFS.filter((w) => !isWeekdayClosed(w.id));
  return open.length ? open : [WEEKDAY_DEFS[0]];
}

function snapToOpenDate(dt, preferDir = 1) {
  let cur = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const step = preferDir < 0 ? -1 : 1;
  for (let i = 0; i < 7; i++) {
    if (!isDateClosed(cur)) return cur;
    cur = addLocalDays(cur, step);
  }
  return cur;
}

function stepOpenDay(dt, dir) {
  const step = dir < 0 ? -1 : 1;
  let cur = addLocalDays(dt, step);
  for (let i = 0; i < 7; i++) {
    if (!isDateClosed(cur)) return cur;
    cur = addLocalDays(cur, step);
  }
  return cur;
}

function snapOpenDateInSameWeek(dt) {
  if (!isDateClosed(dt)) return dt;
  const ws = startOfWeekMonday(dt);
  const openInWeek = Array.from({ length: 7 }, (_, i) => addLocalDays(ws, i)).filter((d) => !isDateClosed(d));
  if (!openInWeek.length) return dt;
  const tMs = dt.getTime();
  return openInWeek.find((d) => d.getTime() >= tMs) || openInWeek[openInWeek.length - 1];
}

function getAddressOwnerForWeekday(dow, excludeTagId = null) {
  if (isWeekdayClosed(dow)) return null;
  return (
    getNormalizedAddressTags(app.settings).find(
      (a) => a.id !== excludeTagId && Array.isArray(a.weekdays) && a.weekdays.includes(dow)
    ) || null
  );
}

function formatOpenWeekdaysSummary(weekdays) {
  const list = Array.isArray(weekdays) ? weekdays : [];
  const ordered = WEEKDAY_DEFS.filter((w) => list.includes(w.id) && !isWeekdayClosed(w.id));
  return ordered.length ? ordered.map((w) => w.short).join(', ') : '';
}

const app = {
  settings: { ...DEFAULT_SETTINGS },
  store: createEmptyStore(),
  nav: 'relances', // relances | agenda | contacts | templates | settings
  settingsTab: 'google', // google | appearance | calendar | directories | matching | storage | install | security | about
  openDropdown: null, // 'theme' | 'lang' | 'accent' | null
  bingImageUrl: null,
  babelAssetsWallpapers: [],
  babelAssetsLoaded: false,
  babelAssetsLang: null,
  babelAssetsPromise: null,
  agendaView: 'week', // 'day' | 'week' | 'month'
  agendaDate: toLocalIsoDate(new Date()),
  filterStatus: 'all', // all | to_prepare | prepared | verify | sent
  search: '',
  mobRelanceSearchOpen: false,
  contactSourceFilter: 'all', // all | google | phone | app
  contactGoogleGroupFilter: 'all', // all | Google contactGroup resourceName
  contactOnlyActive: false,
  contactOnlyUnpaid: false,
  contactSearch: '',
  mobContactSearchOpen: false,
  activeTemplateId: null,
  templateViewMode: 'list', // list | edit | create
  templateDraft: null,
  tagFilterType: 'all', // all | address | signature | other
  syncing: false,
  lastSyncAt: null,
  cloudSaveState: 'idle', // idle | saving | saved | error
  lastCloudSaveAt: null,
  deferredInstallPrompt: null,
  pinBuffer: ''
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function scrollAppToTop() {
  const body = $('#app-body');
  if (body) body.scrollTop = 0;
  const pane = document.querySelector('.view-scroll-pane, .settings-screen');
  if (pane) pane.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/* -------------------- Persistence & Multi-Cloud Auto-Save -------------------- */

function getActiveCloudProvider() {
  return getStorageProvider(app.settings.storageProvider || 'googleDrive');
}

function canAutoCloudSave() {
  const provider = getActiveCloudProvider();
  return Boolean(
    provider &&
      provider.supportsAutoSave &&
      !app.settings.demoMode &&
      provider.isConnected()
  );
}

let cloudSaveTimer = null;
function scheduleCloudAutoSave() {
  if (!canAutoCloudSave()) return;
  clearTimeout(cloudSaveTimer);
  app.cloudSaveState = 'saving';
  cloudSaveTimer = setTimeout(() => {
    pushStateToCloudSilent();
  }, 900);
}

async function saveSettings({ pushCloud = false } = {}) {
  app.settings.customTags = getNormalizedCustomTags(app.settings);
  app.settings.addressTags = getNormalizedAddressTags(app.settings);
  app.settings.defaultAddress = getDefaultAddressValue(app.settings);
  app.settings.signature = getDefaultSignatureValue(app.settings);
  if (pushCloud) {
    app.settings.sharedPrefsUpdatedAt = Date.now();
  }
  await kvSet(KV_SETTINGS, app.settings);
  if (pushCloud) scheduleCloudAutoSave();
}

async function saveStore({ pushDrive = true } = {}) {
  app.store.updatedAt = Date.now();
  await kvSet(KV_STORE, app.store);
  if (pushDrive) scheduleCloudAutoSave();
}

function buildDrivePayload() {
  const activeCalId =
    app.settings.defaultTargetCalendarId ||
    (Array.isArray(app.settings.selectedCalendarIds) && app.settings.selectedCalendarIds[0]) ||
    null;
  const cleanCalId =
    activeCalId && !String(activeCalId).startsWith('demo-') && !String(activeCalId).startsWith('local-')
      ? activeCalId
      : null;

  return {
    version: 2,
    updatedAt: app.store.updatedAt || 0,
    appContacts: app.store.appContacts || [],
    phoneContacts: app.store.phoneContacts || [],
    templates: app.store.templates || [],
    templatesUpdatedAt: app.store.templatesUpdatedAt || 0,
    eventContactLinks: app.store.eventContactLinks || {},
    learnedAliases: app.store.learnedAliases || {},
    reminderStates: app.store.reminderStates || {},
    sharedPrefs: {
      calendarSource: app.settings.calendarSource === 'google' ? 'google' : 'babelEcho',
      googleCalendarId:
        app.settings.googleCalendarId && !String(app.settings.googleCalendarId).startsWith('demo-')
          ? app.settings.googleCalendarId
          : null,
      defaultTargetCalendarId: cleanCalId,
      selectedCalendarIds: cleanCalId ? [cleanCalId] : [],
      signature: getDefaultSignatureValue(app.settings),
      defaultAddress: getDefaultAddressValue(app.settings),
      addressTags: getNormalizedAddressTags(app.settings),
      customTags: getNormalizedCustomTags(app.settings),
      defaultCountryCode: app.settings.defaultCountryCode || '+33',
      defaultCountryIso: app.settings.defaultCountryIso || 'FR',
      enabledDirectories: getEnabledDirectories(),
      sourcePriority: app.settings.sourcePriority || ['app', 'google', 'phone'],
      selectedGoogleGroupIds: Array.isArray(app.settings.selectedGoogleGroupIds)
        ? [...app.settings.selectedGoogleGroupIds]
        : null,
      activeContactMonths: getActiveContactMonths(),
      horizon: app.settings.horizon || 'week',
      defaultDurationMin: app.settings.defaultDurationMin || 60,
      closedWeekdays: getClosedWeekdays(),
      lang: app.settings.lang || 'auto',
      uiStyle: app.settings.uiStyle === 'classic' ? 'classic' : 'modern',
      theme: app.settings.theme || 'auto',
      accent: resolveAccentKey(app.settings.accent),
      uiZoom: Math.max(85, Math.min(120, Number(app.settings.uiZoom) || 100)),
      wallpaper: app.settings.wallpaper === 'custom' ? 'asset:aurora' : normalizeWallpaperId(app.settings.wallpaper),
      viewMode: app.settings.viewMode || 'cards',
      updatedAt: app.settings.sharedPrefsUpdatedAt || 0
    }
  };
}

function applyMergedCloudPayload(merged) {
  app.store.appContacts = merged.appContacts || [];
  app.store.phoneContacts = merged.phoneContacts || [];
  if (merged.templates?.length) app.store.templates = merged.templates;
  app.store.templatesUpdatedAt = merged.templatesUpdatedAt || 0;
  app.store.eventContactLinks = merged.eventContactLinks || {};
  app.store.learnedAliases = merged.learnedAliases || {};
  app.store.reminderStates = merged.reminderStates || {};

  const prefs = merged.sharedPrefs;
  if (prefs && (prefs.updatedAt || 0) >= (app.settings.sharedPrefsUpdatedAt || 0)) {
    if (prefs.calendarSource === 'google' || prefs.calendarSource === 'babelEcho') {
      app.settings.calendarSource = prefs.calendarSource;
    }
    if (prefs.googleCalendarId) {
      app.settings.googleCalendarId = prefs.googleCalendarId;
    }
    if (prefs.defaultTargetCalendarId) {
      app.settings.defaultTargetCalendarId = prefs.defaultTargetCalendarId;
      app.settings.selectedCalendarIds = [prefs.defaultTargetCalendarId];
    }
    if (typeof prefs.signature === 'string') {
      app.settings.signature = prefs.signature;
    }
    if (typeof prefs.defaultCountryCode === 'string' && prefs.defaultCountryCode.trim()) {
      app.settings.defaultCountryCode = prefs.defaultCountryCode;
    }
    if (typeof prefs.defaultCountryIso === 'string' && prefs.defaultCountryIso.trim()) {
      app.settings.defaultCountryIso = prefs.defaultCountryIso;
    }
    if (Array.isArray(prefs.customTags) && prefs.customTags.length) {
      app.settings.customTags = getNormalizedCustomTags({
        customTags: prefs.customTags,
        defaultAddress: prefs.defaultAddress,
        signature: prefs.signature
      });
      app.settings.addressTags = getNormalizedAddressTags(app.settings);
      app.settings.defaultAddress = getDefaultAddressValue(app.settings);
      app.settings.signature = getDefaultSignatureValue(app.settings);
    } else if (Array.isArray(prefs.addressTags) && prefs.addressTags.length) {
      app.settings.customTags = getNormalizedCustomTags({
        addressTags: prefs.addressTags,
        signature: typeof prefs.signature === 'string' ? prefs.signature : app.settings.signature
      });
      app.settings.addressTags = getNormalizedAddressTags(app.settings);
      app.settings.defaultAddress = getDefaultAddressValue(app.settings);
      app.settings.signature = getDefaultSignatureValue(app.settings);
    } else if (typeof prefs.defaultAddress === 'string' && prefs.defaultAddress) {
      app.settings.defaultAddress = prefs.defaultAddress;
      app.settings.customTags = getNormalizedCustomTags({
        defaultAddress: prefs.defaultAddress,
        signature: typeof prefs.signature === 'string' ? prefs.signature : app.settings.signature
      });
      app.settings.addressTags = getNormalizedAddressTags(app.settings);
    }
    if (prefs.enabledDirectories && typeof prefs.enabledDirectories === 'object') {
      app.settings.enabledDirectories = {
        app: prefs.enabledDirectories.app !== false,
        google: prefs.enabledDirectories.google !== false,
        phone: prefs.enabledDirectories.phone !== false
      };
    }
    if (Array.isArray(prefs.sourcePriority) && prefs.sourcePriority.length) {
      app.settings.sourcePriority = prefs.sourcePriority;
    }
    if (prefs.selectedGoogleGroupIds === null || Array.isArray(prefs.selectedGoogleGroupIds)) {
      app.settings.selectedGoogleGroupIds =
        prefs.selectedGoogleGroupIds === null ? null : [...prefs.selectedGoogleGroupIds];
    }
    if (Number.isFinite(Number(prefs.activeContactMonths))) {
      app.settings.activeContactMonths = Math.max(1, Math.min(24, Math.round(Number(prefs.activeContactMonths))));
    }
    if (prefs.horizon) app.settings.horizon = prefs.horizon;
    if (prefs.defaultDurationMin) app.settings.defaultDurationMin = prefs.defaultDurationMin;
    if (Array.isArray(prefs.closedWeekdays)) {
      const cleanClosed = Array.from(
        new Set(prefs.closedWeekdays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
      );
      app.settings.closedWeekdays = cleanClosed.length >= 7 ? cleanClosed.slice(0, 6) : cleanClosed;
    }
    if (prefs.lang) {
      const prevLang = getLang();
      app.settings.lang = prefs.lang;
      const nextLang = setLang(app.settings.lang);
      if (nextLang !== prevLang) {
        refreshBabelAssetsWallpapers({ lang: nextLang, force: true });
      }
    }
    if (prefs.uiStyle) app.settings.uiStyle = prefs.uiStyle === 'classic' ? 'classic' : 'modern';
    if (prefs.theme) app.settings.theme = prefs.theme;
    if (prefs.accent) app.settings.accent = resolveAccentKey(prefs.accent);
    if (prefs.uiZoom) app.settings.uiZoom = Math.max(85, Math.min(120, Number(prefs.uiZoom) || 100));
    if (prefs.wallpaper && !app.settings.customWallpaper) {
      app.settings.wallpaper = normalizeWallpaperId(prefs.wallpaper);
    }
    if (prefs.viewMode) app.settings.viewMode = prefs.viewMode;
    if (prefs.updatedAt) {
      app.settings.sharedPrefsUpdatedAt = prefs.updatedAt;
    }
    applyThemeAndAppearance();
  }
}

async function pushStateToCloudSilent() {
  const provider = getActiveCloudProvider();
  if (!provider?.supportsAutoSave || !provider.isConnected() || app.settings.demoMode) return;
  try {
    app.cloudSaveState = 'saving';
    await provider.write(buildDrivePayload());
    app.cloudSaveState = 'saved';
    app.lastCloudSaveAt = Date.now();
  } catch (err) {
    app.cloudSaveState = 'error';
    console.warn(`${provider.name} background auto-save failed:`, err);
  }
}

async function pullAndMergeFromActiveCloud({ interactive = false } = {}) {
  const provider = getActiveCloudProvider();
  if (!provider?.supportsAutoSave) {
    throw new Error('Aucun service de stockage en ligne sélectionné');
  }
  if (!provider.isConnected()) {
    if (!interactive) return false;
    await provider.connect(app.settings);
  }
  const remote = await provider.read();
  if (remote) {
    const merged = mergeSyncedPayloads(buildDrivePayload(), remote);
    applyMergedCloudPayload(merged);
  }
  await provider.write(buildDrivePayload());
  app.cloudSaveState = 'saved';
  app.lastCloudSaveAt = Date.now();
  await saveSettings();
  await saveStore({ pushDrive: false });
  return true;
}

/* -------------------- Theme, Wallpaper & Bing Daily Image (Babel Flickr port) -------------------- */

function getLocalDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function fetchBingDailyImage(force = false) {
  const today = getLocalDateKey();
  const cached = await kvGet(BING_CACHE_KEY, null);
  if (cached?.url) app.bingImageUrl = cached.url;
  if (!force && cached?.date === today && cached?.url) return cached.url;
  if (!navigator.onLine) return cached?.url || null;

  const mkt = getLang() === 'fr' ? 'fr-FR' : 'en-US';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://bing.biturl.top/?resolution=1920&format=json&index=0&mkt=${mkt}`, {
      signal: controller.signal
    });
    if (!res.ok) throw new Error('Bing unavailable');
    const data = await res.json();
    if (data?.url) {
      app.bingImageUrl = data.url;
      await kvSet(BING_CACHE_KEY, { date: today, url: data.url });
      return data.url;
    }
  } catch {
    const fallbackUrl = `https://bing.biturl.top/?resolution=1920&format=image&index=0&mkt=${mkt}&d=${today}`;
    app.bingImageUrl = cached?.url || fallbackUrl;
    return app.bingImageUrl;
  } finally {
    clearTimeout(timer);
  }
  return cached?.url || null;
}

function resolveAccentKey(raw) {
  if (raw === 'emerald') return 'teal';
  return ACCENT_PRESETS[raw] ? raw : 'teal';
}

function resolveThemeSetting(setting = app.settings.theme) {
  if (setting === 'light' || setting === 'dark') return setting;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function getBabelAssetWallpaperUrl(wpId, preferredDim = getPreferredBackdropDim()) {
  if (!wpId?.startsWith('asset:')) return '';
  const itemId = wpId.slice('asset:'.length);
  const item = app.babelAssetsWallpapers.find((it) => it.id === itemId);
  if (!item) return '';
  return resolveBabelAssetImageUrl(item, preferredDim);
}

function getBabelAssetLabel(item) {
  if (!item) return '';
  const apiName = resolveBabelAssetName(item, getLang());
  if (apiName && apiName !== item.id) return apiName;
  const key = `wallpapers.${item.id}`;
  const translated = t(key);
  if (translated && translated !== key) return translated;
  return apiName || item.id;
}

async function refreshBabelAssetsWallpapers({ lang = getLang(), force = false } = {}) {
  const targetLang = lang || getLang() || 'en';
  if (app.babelAssetsPromise && !force && app.babelAssetsLang === targetLang) {
    return app.babelAssetsPromise;
  }
  const reqPromise = (async () => {
    try {
      app.babelAssetsLang = targetLang;
      const items = await fetchBabelAssetsWallpapers(targetLang);
      app.babelAssetsWallpapers = items;
      app.babelAssetsLoaded = true;
      const wp = normalizeWallpaperId(app.settings.wallpaper);
      if (!app.settings.customWallpaper && wp.startsWith('asset:')) {
        applyThemeAndAppearance();
      }
      if (app.nav === 'settings' && app.settingsTab === 'appearance') {
        renderApp();
      }
      return items;
    } catch {
      return app.babelAssetsWallpapers;
    } finally {
      if (app.babelAssetsPromise === reqPromise) {
        app.babelAssetsPromise = null;
      }
    }
  })();
  app.babelAssetsPromise = reqPromise;
  return reqPromise;
}

function applyThemeAndAppearance() {
  const root = document.documentElement;
  const theme = resolveThemeSetting(app.settings.theme || 'auto');
  const isClassic = app.settings.uiStyle === 'classic';
  const accentKey = resolveAccentKey(app.settings.accent);
  const acc = ACCENT_PRESETS[accentKey];

  root.setAttribute('data-theme', theme);
  root.setAttribute('data-ui-style', isClassic ? 'classic' : 'modern');
  root.setAttribute('data-accent', accentKey);

  // Apply Babel Hub accent CSS tokens dynamically
  root.style.setProperty('--accent-hex', acc.hex);
  root.style.setProperty('--accent-soft', acc.soft);
  root.style.setProperty('--accent-soft-light', acc.softLight);
  root.style.setProperty('--accent-border', acc.border);
  root.style.setProperty('--accent-border-light', acc.borderLight);
  root.style.setProperty('--accent-text-light', acc.fgLight);
  root.style.setProperty('--accent-text-dark', acc.fgDark);
  root.style.setProperty('--accent-ring', acc.ring);
  root.style.setProperty('--accent-grad', acc.grad);

  // Interface zoom (85%..120%)
  const zoom = Math.max(85, Math.min(120, Number(app.settings.uiZoom) || 100));
  root.style.setProperty('--ui-zoom-scale', String(zoom / 100));
  const container = $('#app-container');
  if (container) container.style.zoom = `${zoom}%`;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#f1f5f9' : '#0f172a');

  const backdrop = $('#app-backdrop');
  const topbar = $('#app-topbar');
  [backdrop, topbar].forEach((el) => {
    if (!el) return;
    ALL_WALLPAPER_CLASSES.forEach((cls) => el.classList.remove(cls));
    el.style.backgroundImage = '';
    el.style.backgroundSize = '';
    el.style.backgroundPosition = '';
    el.style.backgroundRepeat = '';
  });

  const wp = normalizeWallpaperId(app.settings.wallpaper);
  if (wp !== app.settings.wallpaper) {
    app.settings.wallpaper = wp;
  }
  root.setAttribute('data-backdrop-tone', 'dark');
  if (topbar) {
    if (isClassic) topbar.dataset.topbarTone = 'dark';
    else delete topbar.dataset.topbarTone;
  }

  const applyCoverImage = (el, url) => {
    if (!el || !url) return;
    el.style.backgroundImage = `url("${url}")`;
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center';
    el.style.backgroundRepeat = 'no-repeat';
  };

  const target = isClassic ? topbar : backdrop;
  if (target) {
    if (app.settings.customWallpaper) {
      applyCoverImage(target, app.settings.customWallpaper);
    } else if (wp === 'wp-bing') {
      target.classList.add('wp-bing');
      if (app.bingImageUrl) applyCoverImage(target, app.bingImageUrl);
      fetchBingDailyImage().then((url) => {
        if (url && !app.settings.customWallpaper && normalizeWallpaperId(app.settings.wallpaper) === 'wp-bing') {
          const dest = app.settings.uiStyle === 'classic' ? $('#app-topbar') : $('#app-backdrop');
          applyCoverImage(dest, url);
        }
        const bingThumb = document.querySelector('.wp-card[data-wp="wp-bing"] .wp-card-thumb');
        applyCoverImage(bingThumb, url);
      });
    } else {
      target.classList.add('wp-aurora');
      let assetUrl = getBabelAssetWallpaperUrl(wp);
      if (!assetUrl && app.babelAssetsLoaded && app.babelAssetsWallpapers.length > 0) {
        const fallbackItem = app.babelAssetsWallpapers[0];
        app.settings.wallpaper = `asset:${fallbackItem.id}`;
        assetUrl = resolveBabelAssetImageUrl(fallbackItem, getPreferredBackdropDim());
      }
      if (assetUrl) {
        applyCoverImage(target, assetUrl);
      } else if (!app.babelAssetsLoaded) {
        refreshBabelAssetsWallpapers();
      }
    }
  }

  const leftNav = $('#left-nav');
  if (leftNav) {
    leftNav.classList.toggle('collapsed', Boolean(app.settings.navCollapsed));
    const btnCol = $('#btn-nav-collapse');
    if (btnCol) btnCol.textContent = app.settings.navCollapsed ? '»' : '«';
  }
}

let toastTimer = null;
function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

/* -------------------- Derived Domain Data -------------------- */

function getEnabledDirectories() {
  const raw = app.settings.enabledDirectories;
  if (!raw || typeof raw !== 'object') {
    return { app: true, google: true, phone: true };
  }
  return {
    app: raw.app !== false,
    google: raw.google !== false,
    phone: raw.phone !== false
  };
}

function getActiveDirectoryOrder() {
  const enabled = getEnabledDirectories();
  const base = Array.isArray(app.settings.sourcePriority) && app.settings.sourcePriority.length
    ? [...app.settings.sourcePriority]
    : ['app', 'google', 'phone'];
  for (const k of ['app', 'google', 'phone']) {
    if (!base.includes(k)) base.push(k);
  }
  return base.filter((k) => enabled[k]);
}

function getEffectiveSelectedGoogleGroupIds() {
  const allGroups = app.store.googleContactGroupsCache || [];
  if (!allGroups.length) return [];
  const saved = app.settings.selectedGoogleGroupIds;
  if (saved === null || saved === undefined) {
    return allGroups.map((g) => g.id);
  }
  const validIds = new Set(allGroups.map((g) => g.id));
  return saved.filter((id) => validIds.has(id));
}

function filterGoogleContactsBySelectedGroups(rawGoogleContacts = []) {
  const allGroups = app.store.googleContactGroupsCache || [];
  const saved = app.settings.selectedGoogleGroupIds;
  if (!allGroups.length || saved === null || saved === undefined) {
    return rawGoogleContacts;
  }
  const keptSet = new Set(getEffectiveSelectedGoogleGroupIds());
  if (!keptSet.size) return [];
  return rawGoogleContacts.filter((c) => Array.isArray(c.groupIds) && c.groupIds.some((gid) => keptSet.has(gid)));
}

function getActiveContactMonths() {
  const n = Math.round(Number(app.settings?.activeContactMonths));
  return Number.isFinite(n) && n >= 1 ? Math.min(24, n) : 2;
}

function getActiveContactCutoffDate(months = getActiveContactMonths()) {
  const m = Math.max(1, Math.min(24, Math.round(Number(months) || 2)));
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - m, now.getDate(), 0, 0, 0, 0);
}

function isContactRecentlyActive(rdvStat, cutoffTs = getActiveContactCutoffDate().getTime()) {
  if (!rdvStat || !Number.isFinite(rdvStat.lastPastTs) || rdvStat.lastPastTs <= 0) return false;
  return rdvStat.lastPastTs >= cutoffTs;
}

function getMergedContacts() {
  const enabled = getEnabledDirectories();
  const activeOrder = getActiveDirectoryOrder();
  return mergeContactsByPriority(
    {
      appContacts: enabled.app ? app.store.appContacts || [] : [],
      googleContacts: enabled.google
        ? filterGoogleContactsBySelectedGroups(app.store.googleContactsCache || [])
        : [],
      phoneContacts: enabled.phone ? app.store.phoneContacts || [] : []
    },
    activeOrder.length ? activeOrder : ['app', 'google', 'phone'],
    app.settings.defaultCountryCode || '+33'
  );
}

function getAllCalendars() {
  return app.store.calendarsCache || [];
}

function getActiveCalendar() {
  const cals = getAllCalendars();
  if (!cals.length) return null;
  if (app.settings.calendarSource === 'babelEcho') {
    return (
      cals.find((c) => c.id === app.settings.dedicatedCalendarId) ||
      cals.find((c) => c.isDedicated) ||
      cals[0]
    );
  }
  const preferredId =
    app.settings.googleCalendarId ||
    app.settings.defaultTargetCalendarId ||
    (Array.isArray(app.settings.selectedCalendarIds) && app.settings.selectedCalendarIds[0]);
  const nonDedicated = cals.filter((c) => !c.isDedicated);
  return (
    cals.find((c) => c.id === preferredId) ||
    nonDedicated.find((c) => c.primary) ||
    nonDedicated[0] ||
    cals[0]
  );
}

function getActiveCalendarIds() {
  const active = getActiveCalendar();
  return active ? new Set([active.id]) : new Set();
}

function isRealGoogleCalendar(cal) {
  return Boolean(cal && cal.id && !cal.id.startsWith('demo-') && !cal.id.startsWith('local-'));
}

function getRawEvents() {
  const google = app.store.googleEventsCache || [];
  const local = app.store.localEvents || [];
  const combined = app.settings.demoMode ? [...local] : [...google, ...local];
  const activeCalIds = getActiveCalendarIds();

  return combined
    .filter((ev) => !activeCalIds.size || !ev.calendarId || activeCalIds.has(ev.calendarId))
    .sort((a, b) => new Date(a.start) - new Date(b.start));
}

function isEventInHorizon(ev, horizon) {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const startTomorrow = new Date(startToday.getTime() + 86400000);
  const evDate = new Date(ev.start);

  if (horizon === 'today') {
    return evDate >= startToday && evDate < startTomorrow;
  }
  if (horizon === 'tomorrow') {
    const endTomorrow = new Date(startTomorrow.getTime() + 86400000);
    return evDate >= startTomorrow && evDate < endTomorrow;
  }
  const daysMap = { '3days': 3, week: 7, '14days': 14 };
  const days = daysMap[horizon] || 7;
  const endRange = new Date(startToday.getTime() + (days + 1) * 86400000);
  return evDate >= startToday && evDate < endRange;
}

function getEnrichedEvents({ respectHorizon = true } = {}) {
  const contacts = getMergedContacts();
  const templates = app.store.templates?.length ? app.store.templates : DEFAULT_TEMPLATES;
  const lang = getLang();

  return getRawEvents()
    .filter((ev) => !respectHorizon || isEventInHorizon(ev, app.settings.horizon))
    .map((ev) => {
      const match = matchEventToContact(ev, contacts, {
        eventContactLinks: app.store.eventContactLinks || {},
        learnedAliases: app.store.learnedAliases || {},
        defaultCountryCode: app.settings.defaultCountryCode || '+33'
      });

      const rState = app.store.reminderStates?.[ev.key] || {};
      const autoTpl = pickAutoTemplate(ev, match.contact, templates);
      const selectedTpl =
        templates.find((tpl) => tpl.id === rState.templateId) || autoTpl || templates[0];

      const hasCustom = typeof rState.customBody === 'string' && rState.customBody.trim().length > 0;
      const bodyPlain = hasCustom
        ? rState.customBody
        : renderTemplateText(selectedTpl.body, ev, match.contact, app.settings, { highlight: false, lang });
      const bodyHtml = hasCustom
        ? escapeHtml(rState.customBody)
        : renderTemplateText(selectedTpl.body, ev, match.contact, app.settings, { highlight: true, lang });

      return {
        event: ev,
        match,
        contact: match.contact,
        template: selectedTpl,
        status: rState.status || 'to_prepare', // to_prepare | prepared | sent
        channel: rState.channel || '',
        sentAt: rState.sentAt || null,
        hasCustomBody: hasCustom,
        bodyPlain,
        bodyHtml
      };
    });
}

function formatDayBadge(iso) {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((target - today) / 86400000);
  const timeStr = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(d);

  let dayPart = '';
  if (diffDays === 0) dayPart = getLang() === 'en' ? 'Today' : "Aujourd'hui";
  else if (diffDays === 1) dayPart = getLang() === 'en' ? 'Tomorrow' : 'Demain';
  else {
    dayPart = new Intl.DateTimeFormat(getLang() === 'en' ? 'en-GB' : 'fr-FR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit'
    }).format(d);
  }
  return `${dayPart} · ${timeStr}`;
}

function renderSourcePill(source) {
  if (source === 'google') return `<span class="source-pill google">🔵 ${t('sourceGoogle')}</span>`;
  if (source === 'phone') return `<span class="source-pill phone">📱 ${t('sourcePhone')}</span>`;
  return `<span class="source-pill app">✦ ${t('sourceApp')}</span>`;
}

/* -------------------- Google Full Synchronization -------------------- */

async function syncAllWithGoogle({ interactive = false, onProgress = null } = {}) {
  if (app.syncing) return;
  const session = getGoogleSession();
  if (!session.connected && !interactive) {
    if (app.settings.demoMode) {
      showToast('Mode démo actif — connectez Google pour synchroniser vos vraies données.');
    }
    return;
  }

  const report = (evt) => {
    if (typeof onProgress === 'function') onProgress(evt);
  };

  app.syncing = true;
  $('#sync-svg')?.classList.add('spin');

  try {
    report({ index: 0, state: 'active', badge: interactive || !session.connected ? 'Connexion…' : 'Lecture…' });
    if (interactive || !session.connected) {
      await connectGoogle(APP_CONFIG.googleClientId, {
        interactive: true,
        forceSelectAccount: !session.knownEmail
      });
    }

    // Leaving demo mode cleanly when connecting Google for the first time
    // Reset local timestamps to 0 so cloud settings/templates/calendar win immediately on a fresh device
    if (app.settings.demoMode) {
      app.settings.demoMode = false;
      app.settings.defaultTargetCalendarId = null;
      app.settings.selectedCalendarIds = [];
      app.settings.sharedPrefsUpdatedAt = 0;
      app.store = createEmptyStore();
    }

    // 1. Pull & merge from active cloud provider (Google Drive or OneDrive)
    const cloudProvider = getActiveCloudProvider();
    let pulledCloud = false;
    if (cloudProvider?.supportsAutoSave && cloudProvider.isConnected()) {
      try {
        const remote = await cloudProvider.read();
        if (remote) {
          const merged = mergeSyncedPayloads(buildDrivePayload(), remote);
          applyMergedCloudPayload(merged);
          pulledCloud = true;
        }
      } catch (err) {
        console.warn(`${cloudProvider.name} read warning:`, err);
      }
    }
    report({
      index: 0,
      state: 'done',
      badge: pulledCloud ? 'Fusionné' : 'Prêt',
      detail: pulledCloud
        ? `Données fusionnées depuis ${cloudProvider.name} (${(app.store.templates || []).length} modèles, ${(app.store.appContacts || []).length} contacts Babel Echo)`
        : `Session Google active (${getGoogleSession().email || 'connecté'})`
    });

    // 2. Fetch Google Calendars & ensure dedicated "Babel Echo" calendar exists
    report({ index: 1, state: 'active', badge: 'Agendas…' });
    let calendars = await listGoogleCalendars();
    let dedicated = calendars.find((c) => c.isDedicated && c.writable);
    if (!dedicated) {
      dedicated = await ensureDedicatedCalendar(calendars);
      calendars = [dedicated, ...calendars];
    }
    app.settings.dedicatedCalendarId = dedicated.id;
    app.store.calendarsCache = calendars;

    // Ensure a single active synced calendar (Babel Echo dedicated vs chosen Google Calendar)
    let activeCal = dedicated;
    if (app.settings.calendarSource === 'google') {
      const gChosenId =
        app.settings.googleCalendarId ||
        app.settings.defaultTargetCalendarId ||
        (Array.isArray(app.settings.selectedCalendarIds) && app.settings.selectedCalendarIds[0]);
      const nonDed = calendars.filter((c) => !c.isDedicated);
      activeCal =
        calendars.find((c) => c.id === gChosenId && !c.isDedicated) ||
        nonDed.find((c) => c.primary) ||
        nonDed[0] ||
        dedicated;
      app.settings.googleCalendarId = activeCal.isDedicated ? null : activeCal.id;
    } else {
      app.settings.calendarSource = 'babelEcho';
      activeCal = dedicated;
    }
    app.settings.defaultTargetCalendarId = activeCal.id;
    app.settings.selectedCalendarIds = [activeCal.id];

    // 2.5 Upload any pending local-only events created while offline/expired token into Google Calendar
    const pendingLocal = (app.store.localEvents || []).filter((ev) => ev.source === 'local');
    let uploadedLocalCount = 0;
    if (pendingLocal.length) {
      const destCal = activeCal.writable !== false ? activeCal : dedicated;
      const remainingLocal = [];

      for (const ev of pendingLocal) {
        if (!destCal) {
          remainingLocal.push(ev);
          continue;
        }
        try {
          const linkedContactId =
            app.store.eventContactLinks[ev.key]?.contactId || ev.babelContactId || '';
          const created = await createGoogleCalendarEvent(destCal.id, {
            title: ev.title,
            location: ev.location || '',
            description: ev.description || '',
            motif: ev.babelMotif || ev.motif || '',
            contactId: linkedContactId,
            start: ev.start,
            end: ev.end
          });
          const newKey = `${destCal.id}::${created.id}`;
          if (app.store.eventContactLinks[ev.key]) {
            app.store.eventContactLinks[newKey] = {
              ...app.store.eventContactLinks[ev.key],
              updatedAt: Date.now()
            };
            delete app.store.eventContactLinks[ev.key];
          }
          if (app.store.reminderStates[ev.key]) {
            app.store.reminderStates[newKey] = {
              ...app.store.reminderStates[ev.key],
              updatedAt: Date.now()
            };
            delete app.store.reminderStates[ev.key];
          }
          uploadedLocalCount++;
        } catch (err) {
          console.warn('Pending local event upload failed:', err);
          remainingLocal.push(ev);
        }
      }
      app.store.localEvents = [
        ...(app.store.localEvents || []).filter((ev) => ev.source !== 'local'),
        ...remainingLocal
      ];
    }
    report({
      index: 1,
      state: 'done',
      badge: uploadedLocalCount > 0 ? `${uploadedLocalCount} envoyé${uploadedLocalCount > 1 ? 's' : ''}` : 'Prêt',
      detail: `Calendrier actif : « ${activeCal.summary} »${uploadedLocalCount > 0 ? ` · ${uploadedLocalCount} RDV local transféré` : ''}`
    });

    // 3. Fetch events from the single active synced calendar (past 365d for Contacts history + 180d ahead for Agenda)
    report({ index: 2, state: 'active', badge: 'Chargement…' });
    app.store.googleEventsCache = await fetchUpcomingGoogleEvents([activeCal], {
      daysAhead: 180,
      daysBack: Math.max(365, getActiveContactMonths() * 31)
    });
    const startTodayMs = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const upcomingCount = app.store.googleEventsCache.filter((ev) => new Date(ev.start).getTime() >= startTodayMs).length;
    const evCount = upcomingCount;
    report({
      index: 2,
      state: 'done',
      badge: `${evCount} RDV`,
      detail: `${evCount} rendez-vous à venir chargés depuis « ${activeCal.summary} » (${app.store.googleEventsCache.length} au total avec l’historique)`
    });

    // 4. Fetch Google Contacts & Contact Groups
    report({ index: 3, state: 'active', badge: 'Import…' });
    try {
      const [gContacts, rawGroups] = await Promise.all([
        fetchGoogleContacts(app.settings.defaultCountryCode),
        fetchGoogleContactGroups().catch((err) => {
          console.warn('Google Contact Groups fetch warning:', err);
          return app.store.googleContactGroupsCache || [];
        })
      ]);
      const gGroups = await reconcileGoogleContactGroups(rawGroups, gContacts);
      app.store.googleContactsCache = gContacts;
      app.store.googleContactGroupsCache = gGroups;
    } catch (err) {
      console.warn('Google Contacts fetch warning:', err);
    }
    const gCntCount = (app.store.googleContactsCache || []).length;
    const gGrpCount = (app.store.googleContactGroupsCache || []).length;
    report({
      index: 3,
      state: 'done',
      badge: `${gCntCount} contacts`,
      detail: `${gCntCount} contacts Google${gGrpCount ? ` et ${gGrpCount} groupe${gGrpCount > 1 ? 's' : ''}` : ''} actualisés (indicatif ${app.settings.defaultCountryCode || '+33'})`
    });

    // 5. Push merged state back to active cloud provider
    report({ index: 4, state: 'active', badge: 'Envoi…' });
    let pushedCloud = false;
    if (cloudProvider?.supportsAutoSave && cloudProvider.isConnected()) {
      try {
        await cloudProvider.write(buildDrivePayload());
        app.cloudSaveState = 'saved';
        app.lastCloudSaveAt = Date.now();
        pushedCloud = true;
      } catch (err) {
        app.cloudSaveState = 'error';
        console.warn(`${cloudProvider.name} write warning:`, err);
      }
    }

    app.lastSyncAt = Date.now();
    await saveSettings();
    await saveStore({ pushDrive: false });
    report({
      index: 4,
      state: 'done',
      badge: 'Synchronisé',
      detail: pushedCloud
        ? `État fusionné enregistré sur ${cloudProvider.name} et sur cet appareil`
        : 'État synchronisé et enregistré sur cet appareil'
    });
    showToast(
      uploadedLocalCount > 0
        ? `Synchronisé avec Google ✓ (${uploadedLocalCount} RDV local envoyé vers le calendrier Google)`
        : 'Calendriers, contacts et relances synchronisés avec Google ✓'
    );
    return { uploadedLocalCount, evCount, gCntCount };
  } catch (err) {
    console.error(err);
    showToast(`Erreur synchro Google : ${err.message}`);
    if (typeof onProgress === 'function') throw err;
  } finally {
    app.syncing = false;
    $('#sync-svg')?.classList.remove('spin');
    renderApp();
  }
}

/* -------------------- Rendering Shell & Navigation -------------------- */

function isMobileViewport() {
  return window.innerWidth <= 820;
}

function buildFallbackAvatarSvg(nameOrEmail = '', { from = '#0284c7', to = '#10b981', idSuffix = 'g' } = {}) {
  const gradId = `be-av-bg-${idSuffix}`;
  const initial = String(nameOrEmail || '').trim().charAt(0).toUpperCase();
  if (initial && /[A-Z0-9]/.test(initial)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="38" height="38" style="display:block;width:100%;height:100%;">
      <defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs>
      <rect width="64" height="64" fill="url(#${gradId})"/>
      <text x="32" y="42" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="28" font-weight="700">${escapeHtml(initial)}</text>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="38" height="38" style="display:block;width:100%;height:100%;">
    <defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs>
    <rect width="64" height="64" fill="url(#${gradId})"/>
    <circle cx="32" cy="24" r="11" fill="#f8fafc" fill-opacity="0.92"/>
    <path d="M13 56c2-11 10-17 19-17s17 6 19 17" fill="#f8fafc" fill-opacity="0.92"/>
  </svg>`;
}

function getAccountsHeaderBadge() {
  const session = getGoogleSession();
  const odProv = getStorageProvider('oneDrive');
  const odConnected = Boolean(odProv?.isConnected());
  const cls = session.connected ? 'sent' : odConnected ? 'prepared' : 'warn';
  const label =
    session.connected && odConnected
      ? '● Google & OneDrive'
      : session.connected
        ? '● Connecté'
        : odConnected
          ? '● OneDrive actif'
          : '○ Aucun compte';
  return { cls, label };
}

function getSecurityHeaderBadge() {
  const active = Boolean(app.settings.webauthnCredId) || Boolean(app.settings.pinHash);
  return {
    cls: active ? 'sent' : 'warn',
    label: active ? 'Protection active' : 'Non configurée'
  };
}

function renderHorizonDropdownHtml({ compact = false, align = 'right', inMobHeader = false } = {}) {
  const horizonOpts = [
    ['today', t('horizonToday'), 'Auj'],
    ['tomorrow', t('horizonTomorrow'), '1j'],
    ['3days', t('horizon3Days'), '3j'],
    ['week', t('horizonWeek'), '7j'],
    ['14days', t('horizon14Days'), '14j']
  ];
  const curOpt = horizonOpts.find((x) => x[0] === app.settings.horizon) || horizonOpts[3];
  const isOpen = app.openDropdown === 'horizon';
  const triggerHtml = compact
    ? `
      <button type="button" data-dd-toggle="horizon" class="${inMobHeader ? 'mob-horizon-icon-btn mob-hdr-horizon-btn' : 'mob-horizon-icon-btn'}" title="Période : ${escapeHtml(curOpt[1])}" aria-label="Période : ${escapeHtml(curOpt[1])}" aria-expanded="${isOpen ? 'true' : 'false'}">
        <svg width="${inMobHeader ? 15 : 17}" height="${inMobHeader ? 15 : 17}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="3" y1="10" x2="21" y2="10"/>
          <polyline points="12 13 12 16 14.5 17.5"/>
        </svg>
        <span class="mob-horizon-badge">${escapeHtml(curOpt[2])}</span>
      </button>`
    : `
      <button type="button" data-dd-toggle="horizon" class="glass-dd-btn" style="padding:7px 11px;font-size:12.5px;min-width:158px;" title="Période des relances" aria-expanded="${isOpen ? 'true' : 'false'}">
        <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:0.85;"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(curOpt[1])}</span>
        </span>
        <span style="opacity:0.75;">▾</span>
      </button>`;

  const menuPos = align === 'left' ? 'left:0;right:auto;' : 'left:auto;right:0;';
  return `
    <div class="glass-dd">
      ${triggerHtml}
      ${
        isOpen
          ? `<div class="glass-dd-menu" style="${menuPos}min-width:184px;">
              ${horizonOpts
                .map(
                  ([val, lbl]) => `
                <button type="button" class="glass-dd-item ${app.settings.horizon === val ? 'active' : ''}" data-dd-pick="horizon" data-dd-val="${val}">
                  <span>${escapeHtml(lbl)}</span>${app.settings.horizon === val ? '<span>✓</span>' : ''}
                </button>`
                )
                .join('')}
            </div>`
          : ''
      }
    </div>`;
}

function renderShellChrome() {
  $('#brand-title').textContent = t('appTitle');
  $('#brand-subtitle').textContent = t('appSubtitle');
  $('#lbl-nav-title').textContent = t('navTitle');

  // Brand App Icon overlay badge (☰ burger when menu closed/collapsed; ‹ on desktop or ✕ on mobile when open)
  const brandBtn = $('#btn-brand-home');
  const brandBurger = $('#brand-menu-burger-svg');
  const brandOpen = $('#brand-menu-open-svg');
  const brandClose = $('#brand-menu-close-svg');
  if (brandBtn && brandBurger && brandOpen && brandClose) {
    const isMob = isMobileViewport();
    const isMenuOpen = isMob ? app.openDropdown === 'mobnav' : !app.settings.navCollapsed;
    brandBtn.classList.toggle('is-menu-closed', !isMenuOpen);
    brandBtn.setAttribute('aria-expanded', String(isMenuOpen));
    brandBurger.classList.toggle('hidden', isMenuOpen);
    brandOpen.classList.toggle('hidden', !isMenuOpen || isMob);
    brandClose.classList.toggle('hidden', !isMenuOpen || !isMob);
    brandBtn.title = isMenuOpen
      ? (isMob ? 'Menu ouvert — Cliquer pour fermer' : 'Menu latéral ouvert — Cliquer pour replier')
      : (isMob ? 'Menu fermé — Cliquer pour ouvrir' : 'Menu latéral replié — Cliquer pour déplier');
  }

  // Google Account Avatar (preserved even when disconnected, with Pause overlay)
  const session = getGoogleSession();
  const isGoogleActive = Boolean(session.connected && !app.settings.demoMode);
  const avatarBtn = $('#btn-google-avatar');
  const avatarClip = $('#avatar-img-clip');
  const avatarPause = $('#avatar-pause-overlay');
  const demoBanner = $('#demo-banner');

  if (avatarBtn && avatarClip && avatarPause) {
    avatarBtn.classList.toggle('is-paused', !isGoogleActive);
    avatarPause.classList.toggle('hidden', isGoogleActive);
    const labelWho = session.knownEmail || session.name || 'Compte Google';
    avatarBtn.title = isGoogleActive
      ? `${labelWho} (Connecté) — Cliquer pour synchroniser`
      : `${labelWho} (En pause / hors-ligne) — Cliquer pour reconnecter et synchroniser`;

    if (session.picture) {
      const existingImg = avatarClip.querySelector('img');
      if (!existingImg || existingImg.dataset.src !== session.picture) {
        avatarClip.innerHTML = `<img src="${escapeHtml(session.picture)}" data-src="${escapeHtml(session.picture)}" referrerpolicy="no-referrer" alt="${escapeHtml(labelWho)}" />`;
        const imgEl = avatarClip.querySelector('img');
        if (imgEl) {
          imgEl.onerror = () => {
            avatarClip.innerHTML = buildFallbackAvatarSvg(session.name || session.knownEmail);
          };
        }
      }
    } else {
      avatarClip.innerHTML = buildFallbackAvatarSvg(session.name || session.knownEmail);
    }
  }

  const isMobMenuOpen = isMobileViewport() && app.openDropdown === 'mobnav';
  if (app.settings.demoMode && !isMobMenuOpen) {
    demoBanner.classList.remove('hidden');
    $('#lbl-demo-banner').textContent = t('demoBannerText');
    $('#btn-demo-connect-google').textContent = t('demoBannerBtn');
  } else {
    demoBanner.classList.add('hidden');
  }

  // Compute badges
  const enriched = getEnrichedEvents({ respectHorizon: true });
  const todoCount = enriched.filter((e) => e.status !== 'sent').length;
  const contactsCount = getMergedContacts().length;
  const tplCount = (app.store.templates || DEFAULT_TEMPLATES).length;

  const primaryItems = [
    { id: 'relances', icon: '💬', label: t('navRelances'), badge: todoCount, primary: true },
    { id: 'agenda', icon: '📅', label: t('navAgenda'), badge: enriched.length },
    { id: 'contacts', icon: '👥', label: t('navContacts'), badge: contactsCount },
    { id: 'templates', icon: '📝', label: t('navTemplates'), badge: tplCount }
  ];

  const navOpen = app.settings.navMenuOpen !== false;
  const navGroupBtn = $('#btn-toggle-nav-group');
  const navSecChev = $('#nav-sec-chev');
  const primaryNavEl = $('#nav-items-primary');
  if (navGroupBtn) navGroupBtn.setAttribute('aria-expanded', String(navOpen));
  if (navSecChev) navSecChev.textContent = navOpen ? '▾' : '▸';
  if (primaryNavEl) primaryNavEl.classList.toggle('hidden', !navOpen && !app.settings.navCollapsed);

  primaryNavEl.innerHTML = primaryItems
    .map(
      (item) => `
      <button type="button" class="nav-item ${app.nav === item.id ? 'active' : ''}" data-nav="${item.id}" title="${escapeHtml(item.label)}">
        <span class="nav-icon">${item.icon}</span>
        <span class="nav-label">${escapeHtml(item.label)}</span>
        <span class="nav-badge ${item.primary ? 'is-primary' : ''}">${item.badge}</span>
      </button>`
    )
    .join('');

  const settingsTopics = getSettingsTopics();
  const settingsOpen = app.settings.settingsMenuOpen !== false;
  const bioActive = Boolean(app.settings.webauthnCredId);
  const pinActive = Boolean(app.settings.pinHash);
  const lockReady = bioActive || pinActive;
  const lockBadgeText = bioActive ? 'Biométrie' : pinActive ? 'PIN' : 'Inactif';

  $('#nav-items-bottom').innerHTML = `
    <button type="button" class="sidebar-section-toggle" id="btn-toggle-settings-group" aria-expanded="${settingsOpen}">
      <span>${settingsOpen ? '▾' : '▸'}</span>
      <span>${escapeHtml(t('settingsTitle'))}</span>
    </button>
    <div class="nav-items ${settingsOpen || app.settings.navCollapsed ? '' : 'hidden'}">
      ${settingsTopics
        .map(
          (topic) => `
        <button type="button" class="nav-item ${app.nav === 'settings' && app.settingsTab === topic.id ? 'active' : ''}" data-stab="${topic.id}" title="${escapeHtml(topic.label)}">
          <span class="nav-icon">${topic.icon}</span>
          <span class="nav-label">${escapeHtml(topic.label)}</span>
        </button>`
        )
        .join('')}
    </div>
    <div class="sidebar-lock-sep">
      <button type="button" class="nav-item nav-item-lock" id="btn-sidebar-lock" title="${escapeHtml(t('lockBtn'))} (Biométrie / PIN)">
        <span class="nav-icon">🔒</span>
        <span class="nav-label">${escapeHtml(t('lockBtn'))}</span>
        <span class="lock-status-chip ${lockReady ? 'ready' : ''}">${lockBadgeText}</span>
      </button>
    </div>
  `;

  // Mobile Screen Title Header (non-clickable) + Full-Area Menu below Topbar (<= 820px)
  const mobWrap = $('#mobile-nav-wrap');
  const mobOverlay = $('#mobile-menu-overlay');
  const appBody = $('#app-body');
  if (mobWrap) {
    let curIcon = '💬';
    let curLabel = t('navRelances');
    if (app.nav === 'settings') {
      const curTopic = settingsTopics.find((x) => x.id === app.settingsTab) || settingsTopics[0];
      curIcon = curTopic.icon;
      curLabel = curTopic.label;
    } else {
      const curItem = primaryItems.find((x) => x.id === app.nav) || primaryItems[0];
      curIcon = curItem.icon;
      curLabel = curItem.label;
      if (app.nav === 'templates' && app.templateViewMode === 'create') {
        curLabel = 'Nouveau message';
      } else if (app.nav === 'templates' && app.templateViewMode === 'edit') {
        curLabel = 'Modifier le message';
      }
    }

    mobWrap.classList.toggle('hidden', isMobMenuOpen);
    const isRelancesMobile = isMobileViewport() && app.nav === 'relances';
    const isAgendaMobile = isMobileViewport() && app.nav === 'agenda';
    const isContactsMobile = isMobileViewport() && app.nav === 'contacts';
    const isMatchingTagsMobile = isMobileViewport() && app.nav === 'settings' && app.settingsTab === 'matching';
    const mobSettingsBadge =
      isMobileViewport() && app.nav === 'settings'
        ? app.settingsTab === 'google'
          ? getAccountsHeaderBadge()
          : app.settingsTab === 'security'
            ? getSecurityHeaderBadge()
            : null
        : null;
    const isAboutMobile = isMobileViewport() && app.nav === 'settings' && app.settingsTab === 'about';
    const mobHeaderRightHtml = mobSettingsBadge
      ? `<span class="state-badge mob-hdr-status-badge ${mobSettingsBadge.cls}">${escapeHtml(mobSettingsBadge.label)}</span>`
      : isAboutMobile
        ? `<button id="btn-copy-diag" type="button" class="glass-btn mob-hdr-btn" style="flex-shrink:0;" title="Copier diagnostic">📋 Copier</button>`
        : '';
    let mobileHeaderInnerHtml = `
      <div style="display:flex;align-items:center;gap:10px;min-width:0;${mobHeaderRightHtml ? 'flex:1 1 auto;' : 'flex-shrink:0;'}">
        <span class="nav-icon">${curIcon}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(curLabel)}</span>
      </div>
      ${mobHeaderRightHtml}
    `;

    if (isAgendaMobile) {
      const agendaViewOpts = [
        { id: 'day', label: 'Jour' },
        { id: 'week', label: 'Semaine' },
        { id: 'month', label: 'Mois' }
      ];
      const activeAv = agendaViewOpts.find((o) => o.id === app.agendaView) || agendaViewOpts[1];
      const isAvDdOpen = app.openDropdown === 'mobAgendaView';
      mobileHeaderInnerHtml = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-shrink:0;">
          <span class="nav-icon">${curIcon}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(curLabel)}</span>
        </div>
        <div class="mob-header-actions">
          <div class="glass-dd">
            <button
              type="button"
              data-dd-toggle="mobAgendaView"
              class="glass-btn mob-hdr-btn mob-hdr-filter-pill"
              aria-label="Affichage du calendrier : ${escapeHtml(activeAv.label)}"
              aria-expanded="${isAvDdOpen ? 'true' : 'false'}"
            >
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(activeAv.label)}</span>
              <span style="opacity:0.75;flex-shrink:0;font-size:10px;" aria-hidden="true">▾</span>
            </button>
            ${
              isAvDdOpen
                ? `<div class="glass-dd-menu mob-contacts-dd-menu" style="left:auto;right:0;min-width:170px;">
                    <div class="mob-dd-section-lbl">Affichage</div>
                    ${agendaViewOpts
                      .map((opt) => {
                        const isAct = app.agendaView === opt.id;
                        return `
                          <button type="button" data-agenda-view="${opt.id}" class="glass-dd-item mob-dd-row ${isAct ? 'active' : ''}">
                            <span class="mob-dd-main">
                              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(opt.label)}</span>
                            </span>
                            <span class="mob-dd-meta">
                              <span class="mob-dd-check">${isAct ? '✓' : ''}</span>
                            </span>
                          </button>`;
                      })
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        </div>
      `;
    } else if (isMatchingTagsMobile) {
      const allCustom = getNormalizedCustomTags(app.settings);
      const addrCount = allCustom.filter((x) => x.type === 'address').length;
      const sigCount = allCustom.filter((x) => x.type === 'signature').length;
      const otherCount = allCustom.filter((x) => x.type === 'other').length;
      const totalCount = allCustom.length;
      const tagFilterOptions = [
        { id: 'all', ico: '🗂️', label: 'Tous', count: totalCount },
        { id: 'address', ico: '📍', label: 'Adresses', count: addrCount },
        { id: 'signature', ico: '✍️', label: 'Signatures', count: sigCount },
        { id: 'other', ico: '🏷️', label: 'Autres', count: otherCount }
      ];
      const hasTagFilterActive = app.tagFilterType !== 'all';
      const isTagFilterDdOpen = app.openDropdown === 'mobTagsFilter';
      const activeTagOpt = tagFilterOptions.find((o) => o.id === app.tagFilterType) || tagFilterOptions[0];

      mobileHeaderInnerHtml = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-shrink:0;">
          <span class="nav-icon">${curIcon}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(curLabel)}</span>
        </div>
        <div class="mob-header-actions">
          <div class="glass-dd">
            <button
              type="button"
              data-dd-toggle="mobTagsFilter"
              class="glass-btn mob-hdr-btn mob-hdr-filter-pill ${hasTagFilterActive ? 'glass-btn-active' : ''}"
              aria-label="Filtrer les tags : ${escapeHtml(activeTagOpt.label)} (${activeTagOpt.count})"
              aria-expanded="${isTagFilterDdOpen ? 'true' : 'false'}"
              title="${hasTagFilterActive ? `Filtre actif : ${escapeHtml(activeTagOpt.label)}` : 'Filtrer les tags'}"
            >
              <span style="flex-shrink:0;line-height:1;" aria-hidden="true">${activeTagOpt.ico}</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(activeTagOpt.label)}</span>
              <span class="mob-hdr-pill-count">${activeTagOpt.count}</span>
              <span style="opacity:0.75;flex-shrink:0;font-size:10px;" aria-hidden="true">▾</span>
            </button>
            ${
              isTagFilterDdOpen
                ? `<div class="glass-dd-menu mob-contacts-dd-menu" style="left:auto;right:0;min-width:232px;max-width:min(310px,92vw);">
                    <div class="mob-dd-section-lbl">Type de tag</div>
                    ${tagFilterOptions
                      .map((opt) => {
                        const isAct = app.tagFilterType === opt.id;
                        return `
                          <button type="button" data-tag-filter="${opt.id}" class="glass-dd-item mob-dd-row ${isAct ? 'active' : ''}">
                            <span class="mob-dd-main">
                              <span class="mob-dd-ico" aria-hidden="true">${opt.ico}</span>
                              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(opt.label)}</span>
                            </span>
                            <span class="mob-dd-meta">
                              <span class="mob-dd-count">${opt.count}</span>
                              <span class="mob-dd-check">${isAct ? '✓' : ''}</span>
                            </span>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        </div>
      `;
    } else if (isRelancesMobile && app.mobRelanceSearchOpen) {
      mobileHeaderInnerHtml = `
        <div class="mob-header-search">
          <input id="inp-relance-search" type="search" data-no-clear="1" class="glass-input mob-header-search-input" value="${escapeHtml(app.search)}" placeholder="${escapeHtml(t('searchPlaceholder'))}" />
          <button type="button" data-close-mob-relance-search class="mob-header-search-close" aria-label="Fermer la recherche" title="Fermer la recherche">✕</button>
        </div>
      `;
    } else if (isRelancesMobile) {
      const relCtx = getRelancesFilterContext();
      const relFilterOptions = [
        { id: 'all', ico: '📅', label: t('kpiUpcoming'), count: relCtx.counts.all },
        { id: 'to_prepare', ico: '📝', label: t('kpiToPrepare'), count: relCtx.counts.to_prepare },
        { id: 'prepared', ico: '📲', label: t('kpiPrepared'), count: relCtx.counts.prepared },
        { id: 'verify', ico: '⚠️', label: t('kpiVerify'), count: relCtx.counts.verify },
        { id: 'sent', ico: '✅', label: t('kpiSent'), count: relCtx.counts.sent }
      ];
      const hasRelFilterActive = app.filterStatus !== 'all';
      const hasRelSearchActive = Boolean(app.search.trim());
      const isRelFilterDdOpen = app.openDropdown === 'mobRelancesFilter';
      const activeRelOpt = relFilterOptions.find((o) => o.id === app.filterStatus) || relFilterOptions[0];
      const relFilterTitle = hasRelFilterActive
        ? `Filtre actif : ${activeRelOpt.label}`
        : 'Filtrer les relances';

      mobileHeaderInnerHtml = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-shrink:0;">
          <span class="nav-icon">${curIcon}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(curLabel)}</span>
        </div>
        <div class="mob-header-actions">
          ${renderHorizonDropdownHtml({ compact: true, align: 'right', inMobHeader: true })}
          <div class="glass-dd">
            <button
              type="button"
              data-dd-toggle="mobRelancesFilter"
              class="glass-btn mob-hdr-btn mob-hdr-filter-pill ${hasRelFilterActive ? 'glass-btn-active' : ''}"
              aria-label="Filtrer les relances : ${escapeHtml(activeRelOpt.label)} (${activeRelOpt.count})"
              aria-expanded="${isRelFilterDdOpen ? 'true' : 'false'}"
              title="${escapeHtml(relFilterTitle)}"
            >
              <span style="flex-shrink:0;line-height:1;" aria-hidden="true">${activeRelOpt.ico}</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(activeRelOpt.label)}</span>
              <span class="mob-hdr-pill-count">${activeRelOpt.count}</span>
              <span style="opacity:0.75;flex-shrink:0;font-size:10px;" aria-hidden="true">▾</span>
            </button>
            ${
              isRelFilterDdOpen
                ? `<div class="glass-dd-menu mob-contacts-dd-menu" style="left:auto;right:0;min-width:248px;max-width:min(330px,92vw);">
                    <div class="mob-dd-section-lbl">Statut des relances</div>
                    ${relFilterOptions
                      .map((opt) => {
                        const isAct = app.filterStatus === opt.id;
                        return `
                          <button type="button" data-rfilter="${opt.id}" class="glass-dd-item mob-dd-row ${isAct ? 'active' : ''}">
                            <span class="mob-dd-main">
                              <span class="mob-dd-ico" aria-hidden="true">${opt.ico}</span>
                              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(opt.label)}</span>
                            </span>
                            <span class="mob-dd-meta">
                              <span class="mob-dd-count">${opt.count}</span>
                              <span class="mob-dd-check">${isAct ? '✓' : ''}</span>
                            </span>
                          </button>
                        `;
                      })
                      .join('')}
                    ${
                      hasRelFilterActive
                        ? `<div class="mob-dd-divider"></div>
                           <button type="button" data-rfilter="all" class="glass-dd-item mob-dd-row">
                             <span class="mob-dd-main">
                               <span class="mob-dd-ico" aria-hidden="true">↺</span>
                               <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Réinitialiser le filtre</span>
                             </span>
                           </button>`
                        : ''
                    }
                  </div>`
                : ''
            }
          </div>
          <button
            type="button"
            data-open-mob-relance-search
            class="glass-btn mob-hdr-btn mob-hdr-icon-btn ${hasRelSearchActive ? 'glass-btn-active' : ''}"
            aria-label="Rechercher une relance"
            title="${hasRelSearchActive ? `Recherche active : « ${escapeHtml(app.search.trim())} »` : 'Rechercher une relance'}"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
        </div>
      `;
    } else if (isContactsMobile && app.mobContactSearchOpen) {
      mobileHeaderInnerHtml = `
        <div class="mob-header-search">
          <input id="inp-contact-search" type="search" data-no-clear="1" class="glass-input mob-header-search-input" value="${escapeHtml(app.contactSearch)}" placeholder="Rechercher nom, numéro…" />
          <button type="button" data-close-mob-search class="mob-header-search-close" aria-label="Fermer la recherche" title="Fermer la recherche">✕</button>
        </div>
      `;
    } else if (isContactsMobile) {
      const ctx = getContactsFilterContext();
      const medals = ['🥇', '🥈', '🥉'];
      const hasFilterActive =
        app.contactSourceFilter !== 'all' ||
        app.contactGoogleGroupFilter !== 'all' ||
        app.contactOnlyActive ||
        app.contactOnlyUnpaid;
      const hasSearchActive = Boolean(app.contactSearch.trim());
      const isFilterDdOpen = app.openDropdown === 'mobContactsFilter';

      const filterSummaryParts = [];
      if (app.contactSourceFilter !== 'all') {
        const def = DIRECTORY_DEFS.find((d) => d.id === app.contactSourceFilter);
        const dirLabel = def ? t(def.nameKey) : app.contactSourceFilter;
        if (app.contactSourceFilter === 'google' && ctx.activeGoogleGroup) {
          filterSummaryParts.push(`${dirLabel} · ${ctx.activeGoogleGroup.name}`);
        } else {
          filterSummaryParts.push(dirLabel);
        }
      }
      if (app.contactOnlyActive) {
        filterSummaryParts.push(filterSummaryParts.length ? '⚡' : '⚡ Actifs');
      }
      if (app.contactOnlyUnpaid) {
        filterSummaryParts.push(filterSummaryParts.length ? '⏳' : '⏳ Impayés');
      }
      const filterTitle = filterSummaryParts.length
        ? `Filtres actifs : ${filterSummaryParts.join(' · ')}`
        : 'Filtrer les contacts';

      mobileHeaderInnerHtml = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-shrink:0;">
          <span class="nav-icon">${curIcon}</span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(curLabel)}</span>
        </div>
        <div class="mob-header-actions">
          <div class="glass-dd">
            <button
              type="button"
              data-dd-toggle="mobContactsFilter"
              class="glass-btn mob-hdr-btn mob-hdr-icon-btn ${hasFilterActive ? 'glass-btn-active' : ''}"
              aria-label="Filtrer les contacts"
              aria-expanded="${isFilterDdOpen ? 'true' : 'false'}"
              title="${escapeHtml(filterTitle)}"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
            </button>
            ${
              isFilterDdOpen
                ? `<div class="glass-dd-menu mob-contacts-dd-menu" style="left:auto;right:0;min-width:258px;max-width:min(340px,92vw);">
                    <div class="mob-dd-section-lbl">Répertoires</div>
                    <button type="button" data-cfilter="all" class="glass-dd-item mob-dd-row ${app.contactSourceFilter === 'all' && app.contactGoogleGroupFilter === 'all' ? 'active' : ''}">
                      <span class="mob-dd-main">
                        <span class="mob-dd-ico" aria-hidden="true">👥</span>
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t('sourceAll'))}</span>
                      </span>
                      <span class="mob-dd-meta">
                        <span class="mob-dd-count">${ctx.counts.all}</span>
                        <span class="mob-dd-check">${app.contactSourceFilter === 'all' && app.contactGoogleGroupFilter === 'all' ? '✓' : ''}</span>
                      </span>
                    </button>
                    ${ctx.activeOrder
                      .map((id, idx) => {
                        const def = DIRECTORY_DEFS.find((d) => d.id === id);
                        const medal = medals[idx] || '';
                        const isActiveRow =
                          id === 'google'
                            ? app.contactSourceFilter === 'google' && app.contactGoogleGroupFilter === 'all'
                            : app.contactSourceFilter === id;
                        return `
                          <button type="button" data-cfilter="${id}" class="glass-dd-item mob-dd-row ${isActiveRow ? 'active' : ''}" title="Priorité n°${idx + 1}">
                            <span class="mob-dd-main">
                              <span class="mob-dd-ico" aria-hidden="true">${def.icon}</span>
                              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t(def.nameKey))}</span>
                            </span>
                            <span class="mob-dd-meta">
                              ${medal ? `<span class="mob-dd-medal" aria-hidden="true">${medal}</span>` : ''}
                              <span class="mob-dd-count">${ctx.counts[id]}</span>
                              <span class="mob-dd-check">${isActiveRow ? '✓' : ''}</span>
                            </span>
                          </button>
                        `;
                      })
                      .join('')}
                    ${
                      ctx.enabledDirs.google && ctx.googleGroups.length > 0
                        ? `<div class="mob-dd-divider"></div>
                           <div class="mob-dd-section-lbl">Groupes Google</div>
                           ${ctx.googleGroups
                             .map((g) => {
                               const isGrpActive =
                                 app.contactSourceFilter === 'google' && app.contactGoogleGroupFilter === g.id;
                               return `
                                 <button type="button" data-dd-pick="googleGroup" data-dd-val="${escapeHtml(g.id)}" class="glass-dd-item mob-dd-row ${isGrpActive ? 'active' : ''}">
                                   <span class="mob-dd-main">
                                     <span class="mob-dd-ico" aria-hidden="true">🏷</span>
                                     <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(g.name)}</span>
                                   </span>
                                   <span class="mob-dd-meta">
                                     <span class="mob-dd-count">${g.matchedCount}</span>
                                     <span class="mob-dd-check">${isGrpActive ? '✓' : ''}</span>
                                   </span>
                                 </button>
                               `;
                             })
                             .join('')}`
                        : ''
                    }
                    <div class="mob-dd-divider"></div>
                    <div class="mob-dd-section-lbl">Activité &amp; Paiement</div>
                    <button type="button" data-toggle-contact-active data-keep-dd="1" aria-pressed="${app.contactOnlyActive ? 'true' : 'false'}" class="glass-dd-item mob-dd-row ${app.contactOnlyActive ? 'active' : ''}">
                      <span class="mob-dd-main">
                        <span class="mob-dd-ico" aria-hidden="true">⚡</span>
                        <span style="min-width:0;">
                          <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Contacts actifs</span>
                          <span style="display:block;font-size:10.5px;opacity:0.75;font-weight:400;">≥ 1 RDV sur ${ctx.activeMonths} mois</span>
                        </span>
                      </span>
                      <span class="mob-dd-meta">
                        <span class="mob-dd-count">${ctx.recentlyActiveCount}</span>
                        <span class="mob-dd-check">${app.contactOnlyActive ? '✓' : ''}</span>
                      </span>
                    </button>
                    <button type="button" data-toggle-contact-unpaid data-keep-dd="1" aria-pressed="${app.contactOnlyUnpaid ? 'true' : 'false'}" class="glass-dd-item mob-dd-row ${app.contactOnlyUnpaid ? 'active' : ''}">
                      <span class="mob-dd-main">
                        <span class="mob-dd-ico" aria-hidden="true">⏳</span>
                        <span style="min-width:0;">
                          <span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">RDV non payés</span>
                          <span style="display:block;font-size:10.5px;opacity:0.75;font-weight:400;">≥ 1 RDV en attente</span>
                        </span>
                      </span>
                      <span class="mob-dd-meta">
                        <span class="mob-dd-count">${ctx.unpaidContactsCount}</span>
                        <span class="mob-dd-check">${app.contactOnlyUnpaid ? '✓' : ''}</span>
                      </span>
                    </button>
                    ${
                      hasFilterActive
                        ? `<div class="mob-dd-divider"></div>
                           <button type="button" data-reset-contact-filters class="glass-dd-item mob-dd-row">
                             <span class="mob-dd-main">
                               <span class="mob-dd-ico" aria-hidden="true">↺</span>
                               <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Réinitialiser les filtres</span>
                             </span>
                           </button>`
                        : ''
                    }
                  </div>`
                : ''
            }
          </div>
          <button
            type="button"
            data-open-mob-search
            class="glass-btn mob-hdr-btn mob-hdr-icon-btn ${hasSearchActive ? 'glass-btn-active' : ''}"
            aria-label="Rechercher un contact"
            title="${hasSearchActive ? `Recherche active : « ${escapeHtml(app.contactSearch.trim())} »` : 'Rechercher un contact'}"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
        </div>
      `;
    }

    mobWrap.innerHTML = `
      <div class="glass-panel mob-screen-header">
        ${mobileHeaderInnerHtml}
      </div>
    `;
  }

  if (demoBanner && isMobMenuOpen) {
    demoBanner.classList.add('hidden');
  }
  if (appBody) {
    appBody.classList.toggle('hidden', isMobMenuOpen);
  }
  const fabNewRdv = $('#fab-new-rdv');
  if (fabNewRdv) {
    const showRdvFab = app.nav === 'agenda' && !isMobMenuOpen;
    fabNewRdv.classList.toggle('hidden', !showRdvFab);
    const activeCal = getActiveCalendar();
    fabNewRdv.title = `Nouveau rendez-vous — Calendrier : ${activeCal?.summary || 'Babel Echo'}`;
  }
  const fabNewContact = $('#fab-new-contact');
  if (fabNewContact) {
    const showContactFab = app.nav === 'contacts' && !isMobMenuOpen;
    fabNewContact.classList.toggle('hidden', !showContactFab);
  }
  const fabNewTemplate = $('#fab-new-template');
  if (fabNewTemplate) {
    const showTemplateFab = app.nav === 'templates' && app.templateViewMode === 'list' && !isMobMenuOpen;
    fabNewTemplate.classList.toggle('hidden', !showTemplateFab);
  }
  const fabNewTag = $('#fab-new-tag');
  if (fabNewTag) {
    const showTagFab = app.nav === 'settings' && app.settingsTab === 'matching' && !isMobMenuOpen;
    fabNewTag.classList.toggle('hidden', !showTagFab);
  }
  if (mobOverlay) {
    mobOverlay.classList.toggle('hidden', !isMobMenuOpen);
    if (isMobMenuOpen) {
      mobOverlay.innerHTML = `
        <div class="mob-menu-top">
          <div class="mob-menu-sec">
            <button type="button" class="sidebar-section-toggle" data-mob-toggle-sec="nav" aria-expanded="${navOpen}">
              <span>${navOpen ? '▾' : '▸'}</span>
              <span>${escapeHtml(t('navTitle'))}</span>
            </button>
            <div class="nav-items ${navOpen ? '' : 'hidden'}">
              ${primaryItems
                .map(
                  (item) => `
                <button type="button" class="nav-item ${app.nav === item.id ? 'active' : ''}" data-nav="${item.id}">
                  <span class="nav-icon">${item.icon}</span>
                  <span class="nav-label">${escapeHtml(item.label)}</span>
                  <span class="nav-badge ${item.primary ? 'is-primary' : ''}">${item.badge}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="mob-menu-sep mob-menu-sec">
            <button type="button" class="sidebar-section-toggle" data-mob-toggle-sec="settings" aria-expanded="${settingsOpen}">
              <span>${settingsOpen ? '▾' : '▸'}</span>
              <span>${escapeHtml(t('settingsTitle'))}</span>
            </button>
            <div class="nav-items ${settingsOpen ? '' : 'hidden'}">
              ${settingsTopics
                .map(
                  (topic) => `
                <button type="button" class="nav-item ${app.nav === 'settings' && app.settingsTab === topic.id ? 'active' : ''}" data-stab="${topic.id}">
                  <span class="nav-icon">${topic.icon}</span>
                  <span class="nav-label">${escapeHtml(topic.label)}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="mob-menu-sep">
          <button type="button" class="nav-item nav-item-lock" data-mob-lock="1">
            <span class="nav-icon">🔒</span>
            <span class="nav-label">${escapeHtml(t('lockBtn'))}</span>
            <span class="lock-status-chip ${lockReady ? 'ready' : ''}">${lockBadgeText}</span>
          </button>
        </div>
      `;
      mobOverlay.onclick = (e) => e.stopPropagation();
      mobOverlay.querySelectorAll('[data-mob-toggle-sec]').forEach((btn) => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          if (btn.dataset.mobToggleSec === 'nav') {
            app.settings.navMenuOpen = !(app.settings.navMenuOpen !== false);
          } else {
            app.settings.settingsMenuOpen = !(app.settings.settingsMenuOpen !== false);
          }
          await saveSettings();
          renderApp();
        };
      });
    } else {
      mobOverlay.innerHTML = '';
      mobOverlay.onclick = null;
    }
  }

  $$('[data-nav]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if (btn.dataset.nav !== 'contacts') app.mobContactSearchOpen = false;
      if (btn.dataset.nav !== 'relances') app.mobRelanceSearchOpen = false;
      app.templateViewMode = 'list';
      app.templateDraft = null;
      app.nav = btn.dataset.nav;
      app.openDropdown = null;
      renderApp();
      scrollAppToTop();
    };
  });

  $$('[data-stab]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.mobContactSearchOpen = false;
      app.mobRelanceSearchOpen = false;
      app.templateViewMode = 'list';
      app.templateDraft = null;
      app.nav = 'settings';
      app.settingsTab = btn.dataset.stab;
      app.openDropdown = null;
      if (app.settingsTab === 'appearance') {
        if (!app.bingImageUrl) {
          fetchBingDailyImage().then(() => {
            if (app.nav === 'settings' && app.settingsTab === 'appearance') renderApp();
          });
        }
        if (!app.babelAssetsLoaded) {
          refreshBabelAssetsWallpapers();
        }
      }
      renderApp();
      scrollAppToTop();
    };
  });

  $$('[data-mob-lock]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.openDropdown = null;
      renderApp();
      showLockScreen();
    };
  });

  const toggleNavGroup = $('#btn-toggle-nav-group');
  if (toggleNavGroup) {
    toggleNavGroup.onclick = async () => {
      app.settings.navMenuOpen = !(app.settings.navMenuOpen !== false);
      await saveSettings();
      renderApp();
    };
  }

  const toggleSettingsGroup = $('#btn-toggle-settings-group');
  if (toggleSettingsGroup) {
    toggleSettingsGroup.onclick = async () => {
      app.settings.settingsMenuOpen = !(app.settings.settingsMenuOpen !== false);
      await saveSettings();
      renderApp();
    };
  }

  const sidebarLockBtn = $('#btn-sidebar-lock');
  if (sidebarLockBtn) {
    sidebarLockBtn.onclick = () => showLockScreen();
  }
}

/* -------------------- View 1: Relances SMS -------------------- */

function getRelancesFilterContext() {
  const allItems = getEnrichedEvents({ respectHorizon: true });
  const counts = {
    all: allItems.length,
    to_prepare: allItems.filter((x) => x.status === 'to_prepare' && x.contact).length,
    prepared: allItems.filter((x) => x.status === 'prepared' && x.contact).length,
    verify: allItems.filter((x) => !x.contact).length,
    sent: allItems.filter((x) => x.status === 'sent').length
  };
  return { allItems, counts };
}

function renderRelancesView() {
  const { allItems, counts } = getRelancesFilterContext();

  const q = normalizeText(app.search);
  const filtered = allItems.filter((item) => {
    if (app.filterStatus === 'to_prepare' && !(item.status === 'to_prepare' && item.contact)) return false;
    if (app.filterStatus === 'prepared' && !(item.status === 'prepared' && item.contact)) return false;
    if (app.filterStatus === 'verify' && item.contact) return false;
    if (app.filterStatus === 'sent' && item.status !== 'sent') return false;

    if (q) {
      const hay = normalizeText(
        `${item.event.title} ${item.event.location} ${item.contact ? getContactDisplayName(item.contact) + ' ' + item.contact.phone : ''}`
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const templates = app.store.templates?.length ? app.store.templates : DEFAULT_TEMPLATES;
  const viewMode = app.settings.viewMode || 'cards';

  const topControlsHtml = isMobileViewport()
    ? counts.to_prepare > 0
      ? `<div style="display:flex;justify-content:flex-end;">
           <button id="btn-batch-prepare" type="button" class="glass-btn glass-btn-sm glass-btn-primary" style="width:100%;">✓ ${t('prepareAllReady')} (${counts.to_prepare})</button>
         </div>`
      : ''
    : `
    <!-- Clickable KPI Count Badges acting directly as filters -->
    <div class="kpi-grid">
      <button type="button" class="glass-card kpi-card kpi-filter-card ${app.filterStatus === 'all' ? 'active' : ''}" data-rfilter="all">
        <span class="kpi-label">${t('kpiUpcoming')}</span>
        <span class="kpi-val">${counts.all}</span>
      </button>
      <button type="button" class="glass-card kpi-card kpi-filter-card ${app.filterStatus === 'to_prepare' ? 'active' : ''}" data-rfilter="to_prepare">
        <span class="kpi-label">${t('kpiToPrepare')}</span>
        <span class="kpi-val">${counts.to_prepare}</span>
      </button>
      <button type="button" class="glass-card kpi-card kpi-filter-card ${app.filterStatus === 'prepared' ? 'active' : ''}" data-rfilter="prepared">
        <span class="kpi-label">${t('kpiPrepared')}</span>
        <span class="kpi-val cyan">${counts.prepared}</span>
      </button>
      <button type="button" class="glass-card kpi-card kpi-filter-card ${app.filterStatus === 'verify' ? 'active' : ''}" data-rfilter="verify">
        <span class="kpi-label">${t('kpiVerify')}</span>
        <span class="kpi-val amber">${counts.verify}</span>
      </button>
      <button type="button" class="glass-card kpi-card kpi-filter-card ${app.filterStatus === 'sent' ? 'active' : ''}" data-rfilter="sent">
        <span class="kpi-label">${t('kpiSent')}</span>
        <span class="kpi-val emerald">${counts.sent}</span>
      </button>
    </div>

    <!-- Compact Period + Search + Batch Prepare Bar -->
    <div class="glass-panel toolbar">
      <div class="toolbar-group" style="flex:1;min-width:220px;">
        ${renderHorizonDropdownHtml({ compact: false, align: 'left' })}
        <input id="inp-relance-search" type="search" class="glass-input search-input" style="flex:1;max-width:340px;" value="${escapeHtml(app.search)}" placeholder="${escapeHtml(t('searchPlaceholder'))}" />
      </div>

      ${
        counts.to_prepare > 0
          ? `<div class="toolbar-group"><button id="btn-batch-prepare" type="button" class="glass-btn glass-btn-sm glass-btn-primary">✓ ${t('prepareAllReady')} (${counts.to_prepare})</button></div>`
          : ''
      }
    </div>
  `;

  return `
    ${topControlsHtml}

    <!-- Reminder Cards / List -->
    <div class="view-scroll-pane">
      <div class="relances-grid-${viewMode}">
      ${
        !filtered.length
          ? `<div class="glass-panel" style="padding:36px;text-align:center;color:var(--text-muted);display:flex;flex-direction:column;align-items:center;gap:10px;">
              <div>${t('noAppointments')}</div>
              ${app.filterStatus !== 'all' ? `<button type="button" class="glass-btn glass-btn-sm" data-rfilter="all">Afficher tous les rendez-vous</button>` : ''}
            </div>`
          : filtered
              .map((item) => {
                const { event, match, contact, template, status, channel, bodyHtml } = item;
                const badgeHtml =
                  status === 'sent'
                    ? `<span class="state-badge sent">✓ Envoyé${channel ? ` (${channel === 'whatsapp' ? 'WA' : 'SMS'})` : ''}</span>`
                    : !contact
                      ? `<span class="state-badge warn">⚠ À associer</span>`
                      : status === 'prepared'
                        ? `<span class="state-badge prepared">✓ ${t('btnPreparedBadge')}</span>`
                        : `<span class="state-badge to_prepare">${t('filterToPrepare')}</span>`;

                if (viewMode === 'compact') {
                  return `
                    <div class="glass-card glass-card-hover compact-row ${status === 'sent' ? 'is-sent' : ''}">
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;">
                        <span class="time-chip">${escapeHtml(formatDayBadge(event.start))}</span>
                        <strong>${escapeHtml(event.title)}</strong>
                        ${contact ? `<span class="mono" style="font-size:12.5px;color:var(--text-muted);">${escapeHtml(contact.phoneDisplay)}</span> ${renderSourcePill(contact.source)}` : ''}
                        ${badgeHtml}
                      </div>
                      <div class="rdv-actions-group">
                        <button type="button" class="glass-btn glass-btn-sm" data-edit-event="${escapeHtml(event.key)}" title="Modifier / Supprimer le rendez-vous">📅</button>
                        ${
                          contact
                            ? `
                              <button type="button" class="glass-btn glass-btn-sm" data-open-sms-modal="${escapeHtml(event.key)}" title="Personnaliser le SMS">✏️</button>
                              <button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-quick-sms="${escapeHtml(event.key)}">📱 SMS</button>
                              <button type="button" class="glass-btn glass-btn-sm glass-btn-whatsapp" data-quick-wa="${escapeHtml(event.key)}">💬 WA</button>
                            `
                            : `<button type="button" class="glass-btn glass-btn-sm" data-link-event="${escapeHtml(event.key)}">${t('btnLinkContact')}</button>`
                        }
                      </div>
                    </div>
                  `;
                }

                return `
                  <article class="glass-card glass-card-hover rdv-card ${status === 'sent' ? 'is-sent' : ''}">
                    <div class="rdv-header">
                      <div style="min-width:0;">
                        <div class="rdv-time-row">
                          <span class="time-chip">${escapeHtml(formatDayBadge(event.start))}</span>
                          <span style="color:var(--text-dim);display:inline-flex;align-items:center;gap:5px;">
                            <span class="cal-dot" style="background:${escapeHtml(event.calendarColor || '#38bdf8')}"></span>
                            ${escapeHtml(event.calendarName || 'Agenda')}
                            ${event.source === 'local' ? '<span style="color:var(--accent-amber);font-weight:600;">· Local (non synchro)</span>' : ''}
                          </span>
                        </div>
                        <h3 class="rdv-title">${escapeHtml(event.title)}</h3>
                        ${event.location ? `<div class="rdv-location">📍 ${escapeHtml(event.location)}</div>` : ''}
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                        ${badgeHtml}
                        <button type="button" class="glass-btn glass-btn-sm" data-edit-event="${escapeHtml(event.key)}" title="Modifier ou supprimer le rendez-vous" style="padding:4px 8px;">✏️</button>
                      </div>
                    </div>

                    <!-- Contact Strip -->
                    <div class="contact-strip">
                      ${
                        contact
                          ? `
                            <div class="contact-strip-info">
                              <strong>${escapeHtml(getContactDisplayName(contact))}</strong>
                              <span class="mono" style="color:var(--text-muted);">${escapeHtml(contact.phoneDisplay)}</span>
                              ${renderSourcePill(contact.source)}
                            </div>
                          `
                          : `
                            <div style="color:var(--accent-amber);font-weight:600;">
                              ${
                                match.status === 'ambiguous'
                                  ? t('ambiguousWarning', { count: match.candidates.length })
                                  : t('unmatchedWarning')
                              }
                            </div>
                            <button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-link-event="${escapeHtml(event.key)}">${t('btnLinkContact')}</button>
                          `
                      }
                    </div>

                    <!-- SMS Preview -->
                    <div class="sms-block">
                      <div class="sms-block-header">
                        <span>${item.hasCustomBody ? '✏️ Message personnalisé' : 'Aperçu du message :'}</span>
                        <select class="glass-select" style="padding:4px 8px;font-size:12px;" data-event-tpl="${escapeHtml(event.key)}">
                          ${templates
                            .map(
                              (tpl) =>
                                `<option value="${escapeHtml(tpl.id)}" ${tpl.id === template.id ? 'selected' : ''}>${escapeHtml(tpl.name)}</option>`
                            )
                            .join('')}
                        </select>
                      </div>
                      <div class="sms-bubble">${bodyHtml}</div>
                    </div>

                    <!-- Actions -->
                    <div class="rdv-actions">
                      <div class="rdv-actions-group">
                        ${
                          contact && status === 'to_prepare'
                            ? `<button type="button" class="glass-btn glass-btn-sm" data-mark-prepared="${escapeHtml(event.key)}">✓ ${t('btnPrepareValidate')}</button>`
                            : ''
                        }
                        <button type="button" class="glass-btn glass-btn-sm" data-toggle-sent="${escapeHtml(event.key)}">
                          ${status === 'sent' ? `↩ ${t('btnResetStatus')}` : `✓ ${t('btnMarkSent')}`}
                        </button>
                        <button type="button" class="glass-btn glass-btn-sm" data-open-sms-modal="${escapeHtml(event.key)}" ${!contact ? 'disabled' : ''}>
                          ✏️ ${t('btnEditSms')}
                        </button>
                      </div>

                      <div class="rdv-actions-group">
                        <button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-quick-sms="${escapeHtml(event.key)}" ${!contact ? 'disabled' : ''}>
                          📱 ${t('btnSendSms')}
                        </button>
                        <button type="button" class="glass-btn glass-btn-sm glass-btn-whatsapp" data-quick-wa="${escapeHtml(event.key)}" ${!contact ? 'disabled' : ''}>
                          💬 ${t('btnSendWhatsApp')}
                        </button>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')
      }
      </div>
    </div>
  `;
}

/* -------------------- View 2: Rendez-vous (Single Synced Google Calendar) -------------------- */

const PAYMENT_STATUSES = [
  { id: 'pending', icon: '⏳', label: 'Paiement en attente', short: 'En attente', paid: false },
  { id: 'cash', icon: '💵', label: 'Payé en espèces', short: 'Espèces', paid: true },
  { id: 'check', icon: '🧾', label: 'Payé par chèque', short: 'Chèque', paid: true },
  { id: 'transfer', icon: '🏦', label: 'Payé par virement', short: 'Virement', paid: true }
];

function getPaymentDef(id) {
  return PAYMENT_STATUSES.find((p) => p.id === id) || PAYMENT_STATUSES[0];
}

function getEventPaymentStatus(eventKey) {
  return getPaymentDef(app.store.reminderStates?.[eventKey]?.paymentStatus).id;
}

async function setEventPaymentStatus(eventKey, nextPayStatus) {
  const validId = getPaymentDef(nextPayStatus).id;
  const prev = app.store.reminderStates[eventKey] || {};
  app.store.reminderStates[eventKey] = {
    ...prev,
    paymentStatus: validId,
    updatedAt: Date.now()
  };
  await saveStore();
}

function renderAgendaPaymentDropdown(eventKey, compact = false) {
  const cur = getPaymentDef(getEventPaymentStatus(eventKey));
  const ddKey = `pay::${eventKey}`;
  const isOpen = app.openDropdown === ddKey;
  return `
    <div class="glass-dd" style="display:inline-flex;">
      <button type="button" data-dd-toggle="${escapeHtml(ddKey)}" class="pay-dd-btn ${cur.paid ? 'is-paid' : 'is-pending'}" title="Statut du paiement : ${escapeHtml(cur.label)} (cliquer pour modifier)">
        <span>${cur.icon} ${escapeHtml(compact ? cur.short : cur.label)}</span>
        <span style="opacity:0.75;font-size:10px;">▾</span>
      </button>
      ${
        isOpen
          ? `<div class="glass-dd-menu" style="left:auto;right:0;min-width:205px;">
              ${PAYMENT_STATUSES.map(
                (p) => `
                <button type="button" class="glass-dd-item ${cur.id === p.id ? 'active' : ''}" data-set-pay-event="${escapeHtml(eventKey)}" data-pay-val="${p.id}">
                  <span>${p.icon} ${escapeHtml(p.label)}</span>${cur.id === p.id ? '<span>✓</span>' : ''}
                </button>`
              ).join('')}
            </div>`
          : ''
      }
    </div>`;
}

function renderAgendaView() {
  const items = getEnrichedEvents({ respectHorizon: false });
  const viewMode = app.settings.viewMode || 'cards';
  const view = app.agendaView || 'week'; // 'day' | 'week' | 'month'
  const locale = getLang() === 'en' ? 'en-GB' : 'fr-FR';
  const todayDate = new Date();
  const todayLocal = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate());
  const todayTargetDate = snapToOpenDate(todayLocal, 1);
  const todayTargetIso = toLocalIsoDate(todayTargetDate);

  const rawAnchorDate = parseLocalIsoDate(app.agendaDate || todayTargetIso);
  const anchorDate =
    view === 'week'
      ? snapOpenDateInSameWeek(rawAnchorDate)
      : snapToOpenDate(rawAnchorDate, 1);
  const anchorIso = toLocalIsoDate(anchorDate);
  const openWeekdays = getOpenWeekdays();
  const dowMetaById = new Map(WEEKDAY_DEFS.map((w) => [w.id, w]));

  const eventsByDate = new Map();
  for (const item of items) {
    const d = new Date(item.event.start);
    if (Number.isNaN(d.getTime())) continue;
    const key = toLocalIsoDate(d);
    if (!eventsByDate.has(key)) eventsByDate.set(key, []);
    eventsByDate.get(key).push(item);
  }
  eventsByDate.forEach((arr) =>
    arr.sort((a, b) => new Date(a.event.start).getTime() - new Date(b.event.start).getTime())
  );

  const fmtFullDay = (dt) =>
    new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(dt);
  const fmtShortDay = (dt) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(dt);
  const fmtMonthYear = (dt) =>
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(dt);
  const fmtTime = (iso) =>
    new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

  const renderAgendaItemCard = ({ event, contact, status }) => {
    const startT = fmtTime(event.start);
    const endT = fmtTime(event.end);
    const isPayOpen = app.openDropdown === `pay::${event.key}`;
    const openCls = isPayOpen ? 'has-open-dd' : '';

    if (viewMode === 'compact') {
      return `
        <div class="glass-card glass-card-hover agenda-compact-row ${openCls}">
          <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap;min-width:0;">
            <span class="time-chip mono">${startT} – ${endT}</span>
            <strong style="font-size:13.5px;">${escapeHtml(event.title)}</strong>
            ${event.source === 'local' ? '<span style="color:var(--accent-amber);font-size:11.5px;font-weight:600;">Local</span>' : ''}
          </div>
          <div class="rdv-actions-group">
            ${renderAgendaPaymentDropdown(event.key, true)}
            ${
              contact
                ? `${renderSourcePill(contact.source)} <span class="hide-mobile" style="font-size:12px;color:var(--text-muted);">${escapeHtml(getContactDisplayName(contact))}</span>`
                : `<button type="button" class="glass-btn glass-btn-sm" data-link-event="${escapeHtml(event.key)}">⚠ ${t('btnLinkContact')}</button>`
            }
            <button type="button" class="glass-btn glass-btn-sm" data-edit-event="${escapeHtml(event.key)}" title="Modifier ou supprimer ce rendez-vous">✏️</button>
            ${
              contact
                ? `<button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-open-sms-modal="${escapeHtml(event.key)}" title="${status === 'sent' ? 'Relancé ✓' : 'SMS'}">💬</button>`
                : ''
            }
          </div>
        </div>
      `;
    }

    if (viewMode === 'cards' || isMobileViewport()) {
      return `
        <article class="glass-card glass-card-hover agenda-card ${openCls}">
          <div style="display:flex;flex-direction:column;gap:7px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="time-chip mono">${startT} – ${endT}</span>
                <span style="font-size:11.5px;color:var(--text-dim);">
                  ${escapeHtml(event.calendarName || 'Agenda')}${event.source === 'local' ? ' · <span style="color:var(--accent-amber);font-weight:600;">Local</span>' : ''}
                </span>
              </div>
              ${renderAgendaPaymentDropdown(event.key, false)}
            </div>
            <div style="font-weight:700;font-size:14.5px;">${escapeHtml(event.title)}</div>
            ${event.location ? `<div style="font-size:12px;color:var(--text-muted);">📍 ${escapeHtml(event.location)}</div>` : ''}
          </div>

          <div class="contact-card-actions">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${
                contact
                  ? `${renderSourcePill(contact.source)} <span style="font-size:12.5px;">${escapeHtml(getContactDisplayName(contact))}</span>`
                  : `<button type="button" class="glass-btn glass-btn-sm" data-link-event="${escapeHtml(event.key)}">⚠ ${t('btnLinkContact')}</button>`
              }
            </div>
            <div class="rdv-actions-group">
              <button type="button" class="glass-btn glass-btn-sm" data-edit-event="${escapeHtml(event.key)}" title="Modifier ou supprimer ce rendez-vous">✏️ Modifier</button>
              ${
                contact
                  ? `<button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-open-sms-modal="${escapeHtml(event.key)}">💬 ${status === 'sent' ? 'Relancé ✓' : 'SMS'}</button>`
                  : ''
              }
            </div>
          </div>
        </article>
      `;
    }

    return `
      <div class="glass-card glass-card-hover agenda-event-row ${openCls}">
        <div style="display:flex;align-items:center;gap:12px;min-width:0;">
          <div class="time-chip mono" style="text-align:center;">
            ${startT}<br><span style="font-size:10.5px;opacity:0.8;">${endT}</span>
          </div>
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:14.5px;">${escapeHtml(event.title)}</div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">
              ${event.location ? `📍 ${escapeHtml(event.location)} · ` : ''}${escapeHtml(event.calendarName || 'Agenda')}
              ${event.source === 'local' ? ' · <span style="color:var(--accent-amber);font-weight:600;">Local</span>' : ''}
            </div>
          </div>
        </div>

        <div class="rdv-actions-group">
          ${renderAgendaPaymentDropdown(event.key, false)}
          ${
            contact
              ? `${renderSourcePill(contact.source)} <span style="font-size:12.5px;">${escapeHtml(getContactDisplayName(contact))}</span>`
              : `<button type="button" class="glass-btn glass-btn-sm" data-link-event="${escapeHtml(event.key)}">⚠ ${t('btnLinkContact')}</button>`
          }
          <button type="button" class="glass-btn glass-btn-sm" data-edit-event="${escapeHtml(event.key)}" title="Modifier ou supprimer ce rendez-vous">✏️ Modifier</button>
          ${
            contact
              ? `<button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-open-sms-modal="${escapeHtml(event.key)}">💬 ${status === 'sent' ? 'Relancé ✓' : 'SMS'}</button>`
              : ''
          }
        </div>
      </div>
    `;
  };

  const isMob = isMobileViewport();
  let periodTitle = '';
  let periodCount = 0;
  let bodyHtml = '';

  if (view === 'day') {
    periodTitle = isMob ? fmtShortDay(anchorDate) : fmtFullDay(anchorDate);
    const dayItems = eventsByDate.get(anchorIso) || [];
    periodCount = dayItems.length;
    bodyHtml = dayItems.length
      ? `<div class="agenda-day-group"><div class="agenda-grid-${viewMode}">${dayItems.map(renderAgendaItemCard).join('')}</div></div>`
      : `<div class="glass-panel" style="padding:34px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;">
          <div style="font-size:24px;">📅</div>
          <div style="font-weight:700;font-size:14px;">Aucun rendez-vous le ${escapeHtml(fmtFullDay(anchorDate))}</div>
          <div style="font-size:12px;color:var(--text-dim);">Cliquez sur <strong>+</strong> en bas à droite pour planifier un rendez-vous.</div>
        </div>`;
  } else if (view === 'week') {
    const weekStart = startOfWeekMonday(anchorDate);
    const allWeekDays = Array.from({ length: 7 }, (_, i) => addLocalDays(weekStart, i));
    const weekDays = allWeekDays.filter((d) => !isDateClosed(d));
    const visCols = weekDays.length || 1;
    const firstVis = weekDays[0] || allWeekDays[0];
    const lastVis = weekDays[weekDays.length - 1] || allWeekDays[6];
    const sameMonth = firstVis.getMonth() === lastVis.getMonth();
    const mFmt = (dt) => new Intl.DateTimeFormat(locale, { month: 'short' }).format(dt);
    periodTitle =
      firstVis.getTime() === lastVis.getTime()
        ? fmtShortDay(firstVis)
        : sameMonth
          ? `${firstVis.getDate()} – ${lastVis.getDate()} ${new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(lastVis)}`
          : `${firstVis.getDate()} ${mFmt(firstVis)} – ${lastVis.getDate()} ${mFmt(lastVis)} ${lastVis.getFullYear()}`;
    periodCount = weekDays.reduce((acc, d) => acc + (eventsByDate.get(toLocalIsoDate(d)) || []).length, 0);

    if (isMob) {
      const stripHtml = `
        <div class="glass-panel agenda-mob-strip" style="--agenda-cols:${visCols};margin-bottom:12px;">
          ${weekDays
            .map((d) => {
              const iso = toLocalIsoDate(d);
              const evts = eventsByDate.get(iso) || [];
              const isToday = iso === todayTargetIso;
              const isSel = iso === anchorIso;
              const dm = dowMetaById.get(d.getDay());
              return `
                <button type="button" data-agenda-select-day="${iso}" class="agenda-mob-day-btn ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}">
                  <span class="agenda-day-dow">${visCols <= 5 ? dm.short : dm.letter}</span>
                  <span class="agenda-day-num ${isToday ? 'is-today' : isSel ? 'is-selected' : ''}">${d.getDate()}</span>
                  <span class="agenda-dots-row">
                    ${evts
                      .slice(0, 3)
                      .map((it) => {
                        const paid = getPaymentDef(getEventPaymentStatus(it.event.key)).paid;
                        return `<span class="agenda-dot ${paid ? '' : 'is-pending'}"></span>`;
                      })
                      .join('')}
                  </span>
                </button>`;
            })
            .join('')}
        </div>`;
      const nonEmptyDays = weekDays.filter((d) => (eventsByDate.get(toLocalIsoDate(d)) || []).length > 0);
      const listHtml = nonEmptyDays.length
        ? nonEmptyDays
            .map((d) => {
              const iso = toLocalIsoDate(d);
              const evts = eventsByDate.get(iso) || [];
              const isToday = iso === todayTargetIso;
              const isSel = iso === anchorIso;
              return `
                <section class="agenda-day-group">
                  <button type="button" data-agenda-select-day="${iso}" class="agenda-day-header" style="display:flex;align-items:center;gap:8px;background:transparent;border:0;padding:0;cursor:pointer;text-align:left;" title="Sélectionner le ${escapeHtml(fmtFullDay(d))}">
                    <span>${escapeHtml(fmtFullDay(d))}</span>
                    ${isToday ? '<span class="agenda-today-pill">● Aujourd’hui</span>' : ''}
                    ${isSel && !isToday ? '<span class="state-badge prepared" style="font-size:10px;padding:1px 7px;">Sélectionné</span>' : ''}
                  </button>
                  <div class="agenda-grid-${viewMode}">${evts.map(renderAgendaItemCard).join('')}</div>
                </section>`;
            })
            .join('')
        : `<div class="glass-panel" style="padding:26px;text-align:center;font-size:13px;color:var(--text-muted);">Aucun rendez-vous sur cette semaine.</div>`;
      bodyHtml = `${stripHtml}${listHtml}`;
    } else {
      bodyHtml = `
        <div class="agenda-week-grid" style="--agenda-cols:${visCols};">
          ${weekDays
            .map((d) => {
              const iso = toLocalIsoDate(d);
              const evts = eventsByDate.get(iso) || [];
              const isToday = iso === todayTargetIso;
              const isSel = iso === anchorIso;
              const dm = dowMetaById.get(d.getDay());
              return `
                <div data-agenda-select-day="${iso}" class="agenda-week-col ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}" title="Sélectionner le ${escapeHtml(fmtFullDay(d))}">
                  <div class="agenda-week-col-head">
                    <div style="display:flex;align-items:center;justify-content:center;gap:4px;">
                      <span class="agenda-day-dow">${dm.short}</span>
                      ${isToday ? '<span class="agenda-today-pill" style="padding:0 5px;font-size:9px;">Auj.</span>' : ''}
                    </div>
                    <span class="agenda-day-num ${isToday ? 'is-today' : isSel ? 'is-selected' : ''}">${d.getDate()}</span>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
                    ${
                      evts.length
                        ? evts
                            .map(({ event, contact }) => {
                              const pDef = getPaymentDef(getEventPaymentStatus(event.key));
                              const startT = fmtTime(event.start);
                              return `
                                <button type="button" data-edit-event="${escapeHtml(event.key)}" data-stop-day="1" class="agenda-week-evt ${pDef.paid ? '' : 'is-pending'}" title="${escapeHtml(startT)} · ${escapeHtml(event.title)} (${escapeHtml(pDef.label)})">
                                  <div class="agenda-week-evt-top">
                                    <span>${escapeHtml(startT)}</span>
                                    <span title="${escapeHtml(pDef.label)}">${pDef.icon}</span>
                                  </div>
                                  <div class="agenda-week-evt-title">${escapeHtml(event.title)}</div>
                                  ${
                                    contact
                                      ? `<div class="agenda-week-evt-sub">${escapeHtml(getContactDisplayName(contact))}</div>`
                                      : `<div class="agenda-week-evt-sub" style="color:var(--accent-amber);">⚠ À associer</div>`
                                  }
                                </button>`;
                            })
                            .join('')
                        : `<div style="font-size:11px;color:var(--text-dim);text-align:center;padding:16px 0;opacity:0.5;">—</div>`
                    }
                  </div>
                </div>`;
            })
            .join('')}
        </div>`;
    }
  } else {
    // Month view
    periodTitle = fmtMonthYear(anchorDate);
    const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const gridStart = startOfWeekMonday(firstOfMonth);
    const lastOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0);
    const totalCells = Math.ceil(((lastOfMonth - gridStart) / 86400000 + 1) / 7) * 7;
    const rawCells = Array.from({ length: Math.max(35, totalCells) }, (_, i) => addLocalDays(gridStart, i));
    const visibleRows = [];
    for (let i = 0; i < rawCells.length; i += 7) {
      const row = rawCells.slice(i, i + 7).filter((d) => !isDateClosed(d));
      if (row.some((d) => d.getMonth() === anchorDate.getMonth())) {
        visibleRows.push(row);
      }
    }
    const monthCols = openWeekdays.length || 1;
    const anchorWeekIso = toLocalIsoDate(startOfWeekMonday(anchorDate));
    periodCount = items.filter(({ event }) => {
      const d = new Date(event.start);
      return (
        !Number.isNaN(d.getTime()) &&
        d.getFullYear() === anchorDate.getFullYear() &&
        d.getMonth() === anchorDate.getMonth() &&
        !isDateClosed(d)
      );
    }).length;

    if (isMob) {
      const selectedDayItems = eventsByDate.get(anchorIso) || [];
      const isSelToday = anchorIso === todayTargetIso;
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div class="glass-panel" style="padding:8px;">
            <div class="agenda-month-grid" style="--agenda-cols:${monthCols};--agenda-wk-col:26px;">
              <div class="agenda-month-dow" title="Numéro de semaine">S</div>
              ${openWeekdays.map((w) => `<div class="agenda-month-dow">${monthCols <= 5 ? w.short : w.letter}</div>`).join('')}
              ${visibleRows
                .map((row) => {
                  const weekNum = getIsoWeekNumber(row[0]);
                  const weekAnchor = row.find((d) => d.getMonth() === anchorDate.getMonth()) || row[0];
                  const isCurWeek = toLocalIsoDate(startOfWeekMonday(row[0])) === anchorWeekIso;
                  const wkBtn = `<button type="button" data-agenda-jump-week="${toLocalIsoDate(weekAnchor)}" class="agenda-week-num-btn ${isCurWeek ? 'is-current' : ''}" title="Afficher la semaine ${weekNum}">${weekNum}</button>`;
                  const dayBtns = row
                    .map((d) => {
                      const iso = toLocalIsoDate(d);
                      const inMonth = d.getMonth() === anchorDate.getMonth();
                      const isToday = iso === todayTargetIso;
                      const isSel = iso === anchorIso;
                      const evts = eventsByDate.get(iso) || [];
                      return `
                        <button type="button" data-agenda-select-day="${iso}" class="agenda-mob-day-btn ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''} ${!inMonth ? 'is-outside' : ''}">
                          <span class="agenda-day-num ${isToday ? 'is-today' : isSel ? 'is-selected' : ''}" style="width:26px;height:26px;font-size:12px;">${d.getDate()}</span>
                          <span class="agenda-dots-row">
                            ${evts
                              .slice(0, 3)
                              .map((it) => {
                                const paid = getPaymentDef(getEventPaymentStatus(it.event.key)).paid;
                                return `<span class="agenda-dot ${paid ? '' : 'is-pending'}"></span>`;
                              })
                              .join('')}
                          </span>
                        </button>`;
                    })
                    .join('');
                  return wkBtn + dayBtns;
                })
                .join('')}
            </div>
          </div>
          <section class="agenda-day-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                <span class="agenda-day-header" style="margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(fmtFullDay(anchorDate))}</span>
                ${isSelToday ? '<span class="agenda-today-pill">● Aujourd’hui</span>' : ''}
              </div>
              <span style="font-size:11.5px;color:var(--text-dim);flex-shrink:0;">${selectedDayItems.length} RDV</span>
            </div>
            ${
              selectedDayItems.length
                ? `<div class="agenda-grid-${viewMode}">${selectedDayItems.map(renderAgendaItemCard).join('')}</div>`
                : `<div class="glass-card" style="padding:16px;text-align:center;font-size:12.5px;color:var(--text-dim);">Aucun rendez-vous ce jour.</div>`
            }
          </section>
        </div>`;
    } else {
      bodyHtml = `
        <div class="glass-panel" style="padding:12px;">
          <div class="agenda-month-grid" style="--agenda-cols:${monthCols};--agenda-wk-col:38px;">
            <div class="agenda-month-dow" title="Numéro de semaine">Sem.</div>
            ${openWeekdays.map((w) => `<div class="agenda-month-dow">${w.short}</div>`).join('')}
            ${visibleRows
              .map((row) => {
                const weekNum = getIsoWeekNumber(row[0]);
                const weekAnchor = row.find((d) => d.getMonth() === anchorDate.getMonth()) || row[0];
                const isCurWeek = toLocalIsoDate(startOfWeekMonday(row[0])) === anchorWeekIso;
                const wkBtn = `<button type="button" data-agenda-jump-week="${toLocalIsoDate(weekAnchor)}" class="agenda-week-num-btn ${isCurWeek ? 'is-current' : ''}" title="Afficher la semaine ${weekNum}">S${weekNum}</button>`;
                const dayCells = row
                  .map((d) => {
                    const iso = toLocalIsoDate(d);
                    const inMonth = d.getMonth() === anchorDate.getMonth();
                    const isToday = iso === todayTargetIso;
                    const isSel = iso === anchorIso;
                    const evts = eventsByDate.get(iso) || [];
                    const visible = evts.slice(0, 3);
                    const extra = evts.length - visible.length;
                    return `
                      <div data-agenda-select-day="${iso}" class="agenda-month-cell ${!inMonth ? 'is-outside' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}" title="Sélectionner le ${escapeHtml(fmtFullDay(d))}">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                          <div style="display:flex;align-items:center;gap:4px;min-width:0;">
                            <span class="agenda-day-num ${isToday ? 'is-today' : isSel ? 'is-selected' : ''}" style="width:24px;height:24px;font-size:11.5px;">${d.getDate()}</span>
                            ${isToday ? '<span class="agenda-today-pill" style="padding:0 5px;font-size:9px;">Auj.</span>' : ''}
                          </div>
                          ${evts.length ? `<span style="font-size:10.5px;color:var(--text-dim);flex-shrink:0;">${evts.length}</span>` : ''}
                        </div>
                        <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
                          ${visible
                            .map(({ event }) => {
                              const pDef = getPaymentDef(getEventPaymentStatus(event.key));
                              const startT = fmtTime(event.start);
                              return `
                                <button type="button" data-edit-event="${escapeHtml(event.key)}" data-stop-day="1" class="agenda-month-pill ${pDef.paid ? '' : 'is-pending'}" title="${escapeHtml(startT)} · ${escapeHtml(event.title)} (${escapeHtml(pDef.label)})">
                                  <strong style="flex-shrink:0;">${escapeHtml(startT)}</strong>
                                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(event.title)}</span>
                                </button>`;
                            })
                            .join('')}
                          ${extra > 0 ? `<span style="font-size:10.5px;font-weight:600;padding:0 4px;color:var(--text-dim);">+${extra} autre${extra > 1 ? 's' : ''}</span>` : ''}
                        </div>
                      </div>`;
                  })
                  .join('');
                return wkBtn + dayCells;
              })
              .join('')}
          </div>
        </div>`;
    }
  }

  const prevLbl = view === 'day' ? 'Jour précédent' : view === 'week' ? 'Semaine précédente' : 'Mois précédent';
  const nextLbl = view === 'day' ? 'Jour suivant' : view === 'week' ? 'Semaine suivante' : 'Mois suivant';
  const isOnToday = anchorIso === todayTargetIso;

  const toolbarHtml = isMob
    ? `
      <div class="glass-panel agenda-mob-toolbar">
        <button type="button" data-agenda-today class="glass-btn glass-btn-sm" style="${isOnToday ? 'opacity:0.72;' : ''}" title="Revenir à aujourd’hui">Aujourd’hui</button>
        <div class="agenda-mob-toolbar-nav">
          <button type="button" data-agenda-nav="-1" class="glass-btn glass-btn-sm" aria-label="${prevLbl}" title="${prevLbl}" style="padding:3px 9px;">‹</button>
          <div style="display:flex;align-items:center;justify-content:center;gap:5px;min-width:0;flex:1;">
            <span class="agenda-period-title" style="font-size:12.5px;text-align:center;">${escapeHtml(periodTitle)}</span>
            ${view === 'day' && isOnToday ? '<span class="agenda-today-pill" style="padding:0 5px;font-size:9px;">Auj.</span>' : ''}
          </div>
          <button type="button" data-agenda-nav="1" class="glass-btn glass-btn-sm" aria-label="${nextLbl}" title="${nextLbl}" style="padding:3px 9px;">›</button>
        </div>
      </div>`
    : `
      <div class="glass-panel agenda-cal-toolbar">
        <div class="agenda-cal-nav">
          <button type="button" data-agenda-today class="glass-btn glass-btn-sm" style="${isOnToday ? 'opacity:0.75;' : ''}" title="Revenir à la date du jour">Aujourd’hui</button>
          <div class="agenda-nav-arrows">
            <button type="button" data-agenda-nav="-1" class="glass-btn" aria-label="${prevLbl}" title="${prevLbl}">‹</button>
            <button type="button" data-agenda-nav="1" class="glass-btn" aria-label="${nextLbl}" title="${nextLbl}">›</button>
          </div>
          <h2 class="agenda-period-title">${escapeHtml(periodTitle)}</h2>
          ${view === 'day' && isOnToday ? '<span class="agenda-today-pill">Auj.</span>' : ''}
          <span class="agenda-count-chip">${periodCount} RDV</span>
        </div>
        <div class="agenda-view-seg" role="group" aria-label="Vue du calendrier">
          <button type="button" data-agenda-view="day" class="${view === 'day' ? 'is-active' : ''}">Jour</button>
          <button type="button" data-agenda-view="week" class="${view === 'week' ? 'is-active' : ''}">Semaine</button>
          <button type="button" data-agenda-view="month" class="${view === 'month' ? 'is-active' : ''}">Mois</button>
        </div>
      </div>`;

  return `
    ${toolbarHtml}
    <div class="view-scroll-pane">
      <div class="has-fab-space">
        ${bodyHtml}
      </div>
    </div>
  `;
}

/* -------------------- View 3: Répertoires (Contacts multi-sources) -------------------- */

function getContactAppointmentStats(contacts) {
  const stats = new Map();
  const events = getRawEvents();
  const nowMs = Date.now();
  for (const ev of events) {
    const match = matchEventToContact(ev, contacts, {
      eventContactLinks: app.store.eventContactLinks || {},
      learnedAliases: app.store.learnedAliases || {},
      defaultCountryCode: app.settings.defaultCountryCode || '+33'
    });
    const cid = match?.contact?.id;
    if (!cid) continue;
    const entry = stats.get(cid) || {
      count: 0,
      unpaidCount: 0,
      lastPastIso: null,
      lastPastTs: -Infinity,
      nextFutureIso: null,
      nextFutureTs: Infinity
    };
    entry.count += 1;
    if (!getPaymentDef(getEventPaymentStatus(ev.key)).paid) {
      entry.unpaidCount += 1;
    }
    const ts = new Date(ev.start).getTime();
    if (Number.isFinite(ts)) {
      if (ts <= nowMs) {
        if (ts > entry.lastPastTs) {
          entry.lastPastTs = ts;
          entry.lastPastIso = ev.start;
        }
      } else if (ts < entry.nextFutureTs) {
        entry.nextFutureTs = ts;
        entry.nextFutureIso = ev.start;
      }
    }
    stats.set(cid, entry);
  }
  return stats;
}

function formatContactRdvMeta(stat, compact = false) {
  const count = stat?.count || 0;
  if (!count) {
    return `<span class="contact-rdv-meta is-empty">📅 0 RDV</span>`;
  }
  const fmt = (iso) =>
    new Intl.DateTimeFormat(getLang() === 'en' ? 'en-GB' : 'fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: compact ? '2-digit' : 'numeric'
    }).format(new Date(iso));

  const pills = [`<span class="contact-rdv-meta">📅 <strong>${count} RDV</strong></span>`];
  if (stat.lastPastIso) {
    pills.push(
      `<span class="contact-rdv-meta is-past">Dernier : <strong>${escapeHtml(fmt(stat.lastPastIso))}</strong></span>`
    );
  }
  if (stat.nextFutureIso) {
    pills.push(
      `<span class="contact-rdv-meta is-next">Prochain : <strong>${escapeHtml(fmt(stat.nextFutureIso))}</strong></span>`
    );
  }
  if (stat.unpaidCount > 0) {
    pills.push(
      `<span class="contact-rdv-meta is-unpaid">⏳ <strong>${stat.unpaidCount} impayé${stat.unpaidCount > 1 ? 's' : ''}</strong></span>`
    );
  }
  return `<span class="contact-rdv-meta-row">${pills.join('')}</span>`;
}

function getContactsFilterContext() {
  const enabledDirs = getEnabledDirectories();
  const activeOrder = getActiveDirectoryOrder();
  if (app.contactSourceFilter !== 'all' && !enabledDirs[app.contactSourceFilter]) {
    app.contactSourceFilter = 'all';
  }

  const allMerged = getMergedContacts();
  const rdvStatsByContact = getContactAppointmentStats(allMerged);
  const activeMonths = getActiveContactMonths();
  const activeCutoffTs = getActiveContactCutoffDate(activeMonths).getTime();
  const hasUnpaidRdv = (cid) => (rdvStatsByContact.get(cid)?.unpaidCount || 0) > 0;
  const all = allMerged.filter((c) => {
    if (app.contactOnlyActive && !isContactRecentlyActive(rdvStatsByContact.get(c.id), activeCutoffTs)) return false;
    if (app.contactOnlyUnpaid && !hasUnpaidRdv(c.id)) return false;
    return true;
  });

  const googleContactsInAll = all.filter((c) => c.source === 'google');
  const keptGroupSet = new Set(getEffectiveSelectedGoogleGroupIds());
  const googleGroups = (enabledDirs.google ? app.store.googleContactGroupsCache || [] : [])
    .filter((g) => keptGroupSet.has(g.id))
    .map((g) => ({
      ...g,
      matchedCount: googleContactsInAll.filter((c) => Array.isArray(c.groupIds) && c.groupIds.includes(g.id)).length
    }));
  const groupNameMap = new Map(googleGroups.map((g) => [g.id, g.name]));
  if (
    app.contactGoogleGroupFilter !== 'all' &&
    (!enabledDirs.google || !googleGroups.some((g) => g.id === app.contactGoogleGroupFilter))
  ) {
    app.contactGoogleGroupFilter = 'all';
  }
  const activeGoogleGroup = googleGroups.find((g) => g.id === app.contactGoogleGroupFilter) || null;

  const matchesDirAndGroup = (c) => {
    if (app.contactSourceFilter !== 'all' && c.source !== app.contactSourceFilter) return false;
    if (app.contactGoogleGroupFilter !== 'all') {
      const isGoogle = c.source === 'google' || c.otherSources?.includes('google');
      if (!isGoogle || !Array.isArray(c.groupIds) || !c.groupIds.includes(app.contactGoogleGroupFilter)) {
        return false;
      }
    }
    return true;
  };
  const scopedByDirAndGroup = allMerged.filter(matchesDirAndGroup);
  const recentlyActiveCount = scopedByDirAndGroup.filter(
    (c) => (!app.contactOnlyUnpaid || hasUnpaidRdv(c.id)) && isContactRecentlyActive(rdvStatsByContact.get(c.id), activeCutoffTs)
  ).length;
  const unpaidContactsCount = scopedByDirAndGroup.filter(
    (c) => (!app.contactOnlyActive || isContactRecentlyActive(rdvStatsByContact.get(c.id), activeCutoffTs)) && hasUnpaidRdv(c.id)
  ).length;

  const counts = {
    all: all.length,
    google: all.filter((c) => c.source === 'google').length,
    phone: all.filter((c) => c.source === 'phone').length,
    app: all.filter((c) => c.source === 'app').length
  };

  return {
    enabledDirs,
    activeOrder,
    rdvStatsByContact,
    activeMonths,
    all,
    googleGroups,
    groupNameMap,
    activeGoogleGroup,
    recentlyActiveCount,
    unpaidContactsCount,
    counts
  };
}

function renderContactsView() {
  const {
    activeOrder,
    rdvStatsByContact,
    activeMonths,
    all,
    googleGroups,
    groupNameMap,
    activeGoogleGroup,
    recentlyActiveCount,
    unpaidContactsCount,
    counts
  } = getContactsFilterContext();

  const q = normalizeText(app.contactSearch);
  const filtered = all.filter((c) => {
    if (app.contactSourceFilter !== 'all' && c.source !== app.contactSourceFilter) return false;
    if (app.contactGoogleGroupFilter !== 'all') {
      const isGoogle = c.source === 'google' || c.otherSources?.includes('google');
      if (!isGoogle || !Array.isArray(c.groupIds) || !c.groupIds.includes(app.contactGoogleGroupFilter)) {
        return false;
      }
    }
    if (q) {
      const grpNames = (c.groupIds || []).map((id) => groupNameMap.get(id) || '').join(' ');
      const hay = normalizeText(`${c.civilite} ${c.prenom} ${c.nom} ${c.phone} ${c.email} ${c.note} ${grpNames}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const medals = ['🥇', '🥈', '🥉'];
  const renderContactGroupPills = (c) => {
    const names = (c.groupIds || []).map((id) => groupNameMap.get(id)).filter(Boolean);
    if (!names.length) return '';
    return names.map((n) => `<span class="contact-group-pill">🏷 ${escapeHtml(n)}</span>`).join('');
  };

  const desktopToolbarHtml = isMobileViewport()
    ? ''
    : `
    <div class="glass-panel toolbar ${app.openDropdown === 'googleGroup' ? 'has-open-dd' : ''}" style="position:relative;${app.openDropdown === 'googleGroup' ? 'z-index:40;' : ''}">
      <div class="toolbar-group">
        <button type="button" class="glass-btn glass-btn-sm ${app.contactSourceFilter === 'all' && app.contactGoogleGroupFilter === 'all' ? 'glass-btn-active' : ''}" data-cfilter="all">${t('sourceAll')} (${counts.all})</button>
        ${activeOrder
          .map((id, idx) => {
            const def = DIRECTORY_DEFS.find((d) => d.id === id);
            const medal = medals[idx] || '';
            if (id === 'google' && googleGroups.length > 1) {
              const isGoogleActive = app.contactSourceFilter === 'google';
              const isDdOpen = app.openDropdown === 'googleGroup';
              const labelHtml =
                isGoogleActive && activeGoogleGroup
                  ? `${medal} ${def.icon} ${escapeHtml(t(def.nameKey))} · <span class="glass-split-group-name">${escapeHtml(activeGoogleGroup.name)}</span> (${activeGoogleGroup.matchedCount})`
                  : `${medal} ${def.icon} ${escapeHtml(t(def.nameKey))} (${counts[id]})`;
              const mainTitle =
                isGoogleActive && activeGoogleGroup
                  ? `Priorité n°${idx + 1} · Groupe « ${activeGoogleGroup.name} » (cliquer pour afficher tous les contacts Google)`
                  : `Priorité n°${idx + 1} · Tous les contacts Google`;
              return `<div class="glass-dd" style="display:inline-flex;">
                <div class="glass-split-btn ${isGoogleActive ? 'is-active' : ''}">
                  <button type="button" class="glass-btn glass-btn-sm glass-split-main ${isGoogleActive ? 'glass-btn-active' : ''}" data-cfilter="google" title="${escapeHtml(mainTitle)}">${labelHtml}</button>
                  <button type="button" class="glass-btn glass-btn-sm glass-split-caret ${isGoogleActive ? 'glass-btn-active' : ''} ${isDdOpen ? 'is-open' : ''}" data-dd-toggle="googleGroup" aria-label="Filtrer par groupe Google" aria-expanded="${isDdOpen ? 'true' : 'false'}" title="Choisir un groupe de contacts Google"><span class="split-chevron">▾</span></button>
                </div>
                ${
                  isDdOpen
                    ? `<div class="glass-dd-menu" style="left:0;right:auto;min-width:220px;max-width:min(290px,85vw);">
                        <button type="button" class="glass-dd-item ${isGoogleActive && app.contactGoogleGroupFilter === 'all' ? 'active' : ''}" data-dd-pick="googleGroup" data-dd-val="all">
                          <span>Tous les contacts Google (${counts.google})</span>${isGoogleActive && app.contactGoogleGroupFilter === 'all' ? '<span>✓</span>' : ''}
                        </button>
                        ${googleGroups
                          .map(
                            (g) => `
                          <button type="button" class="glass-dd-item ${isGoogleActive && app.contactGoogleGroupFilter === g.id ? 'active' : ''}" data-dd-pick="googleGroup" data-dd-val="${escapeHtml(g.id)}">
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">🏷 ${escapeHtml(g.name)} (${g.matchedCount})</span>${isGoogleActive && app.contactGoogleGroupFilter === g.id ? '<span>✓</span>' : ''}
                          </button>`
                          )
                          .join('')}
                      </div>`
                    : ''
                }
              </div>`;
            }
            if (id === 'google' && googleGroups.length === 1) {
              return `<button type="button" class="glass-btn glass-btn-sm ${app.contactSourceFilter === 'google' ? 'glass-btn-active' : ''}" data-cfilter="google" title="Priorité n°${idx + 1} · Groupe conservé : ${escapeHtml(googleGroups[0].name)}">${medal} ${def.icon} ${escapeHtml(t(def.nameKey))} · <span class="glass-split-group-name">${escapeHtml(googleGroups[0].name)}</span> (${counts[id]})</button>`;
            }
            return `<button type="button" class="glass-btn glass-btn-sm ${app.contactSourceFilter === id ? 'glass-btn-active' : ''}" data-cfilter="${id}" title="Priorité n°${idx + 1}">${medal} ${def.icon} ${escapeHtml(t(def.nameKey))} (${counts[id]})</button>`;
          })
          .join('')}
        <span style="width:1px;height:18px;background:var(--glass-border);margin:0 2px;display:inline-block;" aria-hidden="true"></span>
        <button type="button" class="glass-btn glass-btn-sm ${app.contactOnlyActive ? 'glass-btn-active' : ''}" data-toggle-contact-active aria-pressed="${app.contactOnlyActive ? 'true' : 'false'}" title="Contacts ayant eu au moins 1 RDV sur les ${activeMonths} derniers mois (configurable dans Paramètres → Répertoires)">⚡ Actifs (${recentlyActiveCount})</button>
        <button type="button" class="glass-btn glass-btn-sm ${app.contactOnlyUnpaid ? 'glass-btn-active' : ''}" data-toggle-contact-unpaid aria-pressed="${app.contactOnlyUnpaid ? 'true' : 'false'}" title="Contacts ayant au moins 1 rendez-vous non payé">⏳ Impayés (${unpaidContactsCount})</button>
      </div>
      <input id="inp-contact-search" type="search" class="glass-input search-input" value="${escapeHtml(app.contactSearch)}" placeholder="Rechercher nom, numéro…" />
    </div>
  `;

  return `
    ${desktopToolbarHtml}

    <div class="view-scroll-pane">
      <div class="contacts-grid-${app.settings.viewMode || 'cards'} has-fab-space">
      ${
        !filtered.length
          ? `<div class="glass-panel" style="padding:32px;text-align:center;color:var(--text-muted);grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:10px;">
              <div>${
                app.contactOnlyActive && app.contactOnlyUnpaid
                  ? `Aucun contact actif avec au moins 1 rendez-vous non payé pour ce filtre.`
                  : app.contactOnlyUnpaid
                    ? 'Aucun contact avec au moins 1 rendez-vous non payé pour ce filtre.'
                    : app.contactOnlyActive
                      ? `Aucun contact actif (au moins 1 RDV au cours des ${activeMonths} derniers mois) pour ce filtre.`
                      : 'Aucun contact trouvé.'
              }</div>
              ${
                app.contactOnlyActive || app.contactOnlyUnpaid
                  ? `<button type="button" class="glass-btn glass-btn-sm" data-reset-contact-filters>Afficher tous les contacts</button>`
                  : ''
              }
            </div>`
          : filtered
              .map((c) => {
                const viewMode = app.settings.viewMode || 'cards';
                const rdvStat = rdvStatsByContact.get(c.id);
                const editBtn =
                  c.source === 'app' || c.source === 'phone'
                    ? `<button type="button" class="glass-btn glass-btn-sm" data-edit-contact="${escapeHtml(c.id)}" title="Modifier">✏️</button>`
                    : '';

                if (viewMode === 'compact') {
                  return `
                    <article class="glass-card glass-card-hover contact-compact-row">
                      <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap;min-width:0;">
                        <strong style="font-size:13.5px;">${escapeHtml(getContactDisplayName(c))}</strong>
                        <span class="mono" style="font-size:12.5px;color:var(--text-muted);">${escapeHtml(c.phoneDisplay)}</span>
                        ${renderSourcePill(c.source)}
                        ${formatContactRdvMeta(rdvStat, true)}
                      </div>
                      <div class="rdv-actions-group">
                        <button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-rdv-from-contact="${escapeHtml(c.id)}" title="${escapeHtml(t('btnNewRdvShort'))}">📅</button>
                        <a class="glass-btn glass-btn-sm" href="${buildSmsUri(c.phone, '', app.settings.defaultCountryCode)}" title="SMS rapide">📱</a>
                        <a class="glass-btn glass-btn-sm glass-btn-whatsapp" href="${buildWhatsAppUrl(c.phone, '', app.settings.defaultCountryCode)}" target="_blank" rel="noopener" title="WhatsApp">💬</a>
                        ${editBtn}
                      </div>
                    </article>`;
                }

                if (viewMode === 'list') {
                  return `
                    <article class="glass-card glass-card-hover contact-list-row">
                      <div style="min-width:0;">
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <span class="contact-name">${escapeHtml(getContactDisplayName(c))}</span>
                          ${renderSourcePill(c.source)}
                          ${renderContactGroupPills(c)}
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:3px;font-size:12.5px;color:var(--text-muted);">
                          <span class="mono">${escapeHtml(c.phoneDisplay)}</span>
                          ${c.email ? `<span class="contact-note">· ✉ ${escapeHtml(c.email)}</span>` : ''}
                          ${c.address ? `<span class="contact-note">· 📍 ${escapeHtml(c.address)}</span>` : ''}
                          ${c.note ? `<span class="contact-note">· ${escapeHtml(c.note)}</span>` : ''}
                        </div>
                        <div style="margin-top:4px;">${formatContactRdvMeta(rdvStat, false)}</div>
                      </div>
                      <div class="rdv-actions-group">
                        <button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-rdv-from-contact="${escapeHtml(c.id)}">📅 ${t('btnNewRdvShort')}</button>
                        <a class="glass-btn glass-btn-sm" href="${buildSmsUri(c.phone, '', app.settings.defaultCountryCode)}" title="SMS rapide">📱</a>
                        <a class="glass-btn glass-btn-sm glass-btn-whatsapp" href="${buildWhatsAppUrl(c.phone, '', app.settings.defaultCountryCode)}" target="_blank" rel="noopener" title="WhatsApp">💬</a>
                        ${editBtn}
                      </div>
                    </article>`;
                }

                return `
                  <article class="glass-card glass-card-hover contact-card">
                    <div>
                      <div class="contact-card-head">
                        <div>
                          <div class="contact-name">${escapeHtml(getContactDisplayName(c))}</div>
                          <div class="contact-phone mono">${escapeHtml(c.phoneDisplay)}</div>
                        </div>
                        ${renderSourcePill(c.source)}
                      </div>
                      <div style="margin-top:7px;">${formatContactRdvMeta(rdvStat, false)}</div>
                      ${renderContactGroupPills(c) ? `<div class="contact-rdv-meta-row" style="margin-top:5px;">${renderContactGroupPills(c)}</div>` : ''}
                      ${c.email ? `<div class="contact-note" style="margin-top:5px;">✉ ${escapeHtml(c.email)}</div>` : ''}
                      ${c.address ? `<div class="contact-note" style="margin-top:4px;">📍 ${escapeHtml(c.address)}</div>` : ''}
                      ${c.note ? `<div class="contact-note" style="margin-top:4px;">${escapeHtml(c.note)}</div>` : ''}
                      ${
                        c.otherSources?.length
                          ? `<div class="contact-note" style="margin-top:4px;">Également présent dans : ${c.otherSources.map((s) => (s === 'app' ? t('sourceApp') : s === 'google' ? t('sourceGoogle') : t('sourcePhone'))).join(', ')}</div>`
                          : ''
                      }
                    </div>

                    <div class="contact-card-actions">
                      <button type="button" class="glass-btn glass-btn-sm glass-btn-primary" data-rdv-from-contact="${escapeHtml(c.id)}">
                        📅 ${t('btnNewRdvShort')}
                      </button>
                      <div class="rdv-actions-group">
                        <a class="glass-btn glass-btn-sm" href="${buildSmsUri(c.phone, '', app.settings.defaultCountryCode)}" title="SMS rapide">📱</a>
                        <a class="glass-btn glass-btn-sm glass-btn-whatsapp" href="${buildWhatsAppUrl(c.phone, '', app.settings.defaultCountryCode)}" target="_blank" rel="noopener" title="WhatsApp">💬</a>
                        ${editBtn}
                      </div>
                    </div>
                  </article>`;
              })
              .join('')
      }
      </div>
    </div>
  `;
}

/* -------------------- Atomic Tag Token Editor Helpers (Modèles & Tags) -------------------- */

let activeMentionMenuEl = null;
let activeMentionState = null;
let activeTplSelHandler = null;

function closeTagMentionMenu() {
  if (activeMentionMenuEl) {
    activeMentionMenuEl.remove();
    activeMentionMenuEl = null;
  }
  activeMentionState = null;
}

const SHORT_TAG_LABELS_FR = {
  '{{jour}}': 'Jour',
  '{{date}}': 'Date',
  '{{heure}}': 'Heure',
  '{{heure_fin}}': 'Heure fin',
  '{{motif}}': 'Motif'
};

function getCustomTagIcon(item) {
  if (!item) return '🏷️';
  if (item.systemKey === 'defaultCountryCode') return '📞';
  if (item.type === 'address') return '📍';
  if (item.type === 'signature') return '✍️';
  return '🏷️';
}

function getCustomTagChipClass(item) {
  if (!item) return 'tag-chip-custom';
  if (item.systemKey === 'defaultCountryCode') return 'tag-chip-phone';
  if (item.type === 'address') return 'tag-chip-addr';
  if (item.type === 'signature') return 'tag-chip-sig';
  return 'tag-chip-custom';
}

function getTagDisplayMeta(tagKey) {
  const lang = getLang();
  const all = getAllDynamicTags(app.settings, lang);
  const found = all.find((item) => item.key === tagKey);
  if (found) {
    const lbl = lang === 'en' ? found.labelEn : found.labelFr;
    if (found.isAddress) {
      return { label: `📍 ${lbl}`, kind: 'addr', isAddress: true };
    }
    if (found.isSignature) {
      return { label: `✍️ ${lbl}`, kind: 'sig', isAddress: false };
    }
    if (found.isCustom) {
      return { label: `🏷️ ${lbl}`, kind: 'custom', isAddress: false };
    }
    const baseLbl = lang === 'en' ? found.labelEn : SHORT_TAG_LABELS_FR[found.key] || found.labelFr;
    return { label: baseLbl, kind: 'core', isAddress: false };
  }
  const cleanName = String(tagKey || '').replace(/^\{\{|\}\}$/g, '');
  if (cleanName === 'adresse') return { label: '📍 Adresse', kind: 'addr', isAddress: true };
  if (cleanName === 'signature') return { label: '✍️ Signature', kind: 'sig', isAddress: false };
  return { label: cleanName || tagKey, kind: 'core', isAddress: false };
}

function createTagTokenElement(tagKey) {
  const meta = getTagDisplayMeta(tagKey);
  const span = document.createElement('span');
  const kindCls =
    meta.kind === 'addr'
      ? ' is-addr'
      : meta.kind === 'sig'
        ? ' is-sig'
        : meta.kind === 'custom'
          ? ' is-custom'
          : '';
  span.className = `tpl-tag-token${kindCls}`;
  span.setAttribute('contenteditable', 'false');
  span.dataset.tag = tagKey;
  span.title = tagKey;
  span.textContent = meta.label;
  return span;
}

function templateTextToFragment(text) {
  const frag = document.createDocumentFragment();
  const str = String(text || '');
  const regex = /(\{\{[a-z0-9_]+\}\})/gi;
  let lastIdx = 0;
  let m;
  while ((m = regex.exec(str)) !== null) {
    if (m.index > lastIdx) {
      frag.appendChild(document.createTextNode(str.slice(lastIdx, m.index)));
    }
    frag.appendChild(createTagTokenElement(m[1]));
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < str.length) {
    frag.appendChild(document.createTextNode(str.slice(lastIdx)));
  }
  return frag;
}

function serializeNodesToTemplateText(node) {
  if (!node) return '';
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.nodeValue || '').replace(/\u200B/g, '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
    return '';
  }
  if (node.nodeType === Node.ELEMENT_NODE) {
    if (node.classList?.contains('tpl-tag-token')) {
      return node.dataset.tag || '';
    }
    if (node.tagName === 'BR') return '\n';
  }
  let out = '';
  const children = Array.from(node.childNodes);
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const isBlock = child.nodeType === Node.ELEMENT_NODE && (child.tagName === 'DIV' || child.tagName === 'P');
    if (isBlock && i > 0 && !out.endsWith('\n')) out += '\n';
    out += serializeNodesToTemplateText(child);
  }
  return out;
}

/* -------------------- View 4: Modèles & Tags Dynamiques -------------------- */

function renderTemplatesView() {
  const templates = app.store.templates?.length ? app.store.templates : DEFAULT_TEMPLATES;
  const sampleEvent = getEnrichedEvents({ respectHorizon: false })[0]?.event || {
    title: 'Bilan suivi — Sophie Laurent',
    motif: 'bilan de suivi',
    location: app.settings.defaultAddress || '14 rue des Lilas, Lyon',
    start: new Date(Date.now() + 86400000).toISOString(),
    end: new Date(Date.now() + 86400000 + 3600000).toISOString()
  };
  const sampleContact = getMergedContacts()[0] || {
    civilite: 'Mme',
    prenom: 'Sophie',
    nom: 'Laurent',
    fullName: 'Sophie Laurent'
  };

  if (app.templateViewMode === 'edit' || app.templateViewMode === 'create') {
    const isCreate = app.templateViewMode === 'create';
    const draft = app.templateDraft || {
      id: null,
      name: '',
      body: '',
      isDefault: false
    };
    const renderedPlain = renderTemplateText(draft.body || '', sampleEvent, sampleContact, app.settings, {
      highlight: false,
      lang: getLang()
    });
    const renderedHtml = renderTemplateText(draft.body || '', sampleEvent, sampleContact, app.settings, {
      highlight: true,
      lang: getLang()
    });
    const smsStats = analyzeSmsLength(renderedPlain);
    const isMob = isMobileViewport();

    const defaultCheckboxHtml = `
      <label class="tpl-default-check">
        <input id="chk-tpl-default" type="checkbox" ${draft.isDefault ? 'checked' : ''} />
        <span>Modèle par défaut</span>
      </label>
    `;
    const trashIconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;
    const canDelete = !isCreate && templates.length > 1;
    const delBtnHtml = canDelete
      ? `<button id="btn-delete-template" type="button" class="glass-btn glass-btn-sm glass-btn-danger">${trashIconSvg}<span>${escapeHtml(t('delete'))}</span></button>`
      : '';

    return `
      <div class="view-scroll-pane">
        <section class="glass-panel tpl-editor-panel">
        <div class="tpl-editor-head">
          ${
            isMob
              ? defaultCheckboxHtml
              : `<h2 class="tpl-editor-title">${isCreate ? '✨ Nouveau message' : '✏️ Modifier le message'}</h2>`
          }
          <span id="lbl-tpl-stats" class="tpl-stats-pill mono">
            ${smsStats.length} car. · ${smsStats.segments} SMS${smsStats.isUnicode ? ' (Unicode)' : ''}
          </span>
        </div>

        <label class="field-col">
          <span>Nom du message</span>
          <input id="inp-tpl-name" type="text" class="glass-input" value="${escapeHtml(draft.name)}" placeholder="Ex : Rappel J-1 standard" />
        </label>

        <div class="field-col">
          <span style="color:var(--text-dim);">Cliquer sur un tag ou taper <strong class="mono" style="color:var(--text-main);">@</strong> dans le message pour l’insérer en pastille :</span>
          <div class="tags-bar">
            ${getAllDynamicTags(app.settings, getLang())
              .map((tag) => {
                const meta = getTagDisplayMeta(tag.key);
                const chipCls = tag.isAddress
                  ? 'tag-chip-addr'
                  : tag.isSignature
                    ? 'tag-chip-sig'
                    : tag.isCustom
                      ? 'tag-chip-custom'
                      : '';
                return `
              <button type="button" class="tag-chip ${chipCls}" data-insert-tag="${escapeHtml(tag.key)}" title="${escapeHtml(tag.key)}">
                + ${escapeHtml(meta.label)}
              </button>`;
              })
              .join('')}
          </div>
        </div>

        <div class="field-col">
          <span>Corps du message</span>
          <div id="inp-tpl-body" class="glass-input tpl-rich-editor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Rédigez votre modèle de SMS…"></div>
        </div>

        <div class="field-col">
          <span style="color:var(--text-dim);">Aperçu en direct (${escapeHtml(getContactDisplayName(sampleContact))}) :</span>
          <div id="tpl-live-preview" class="sms-bubble">${renderedHtml || '<span style="opacity:0.6;">L’aperçu du SMS s’affichera ici…</span>'}</div>
        </div>

        <div class="tpl-editor-footer">
          ${isMob ? (delBtnHtml || '<span></span>') : defaultCheckboxHtml}
          <div class="rdv-actions-group">
            ${!isMob ? delBtnHtml : ''}
            <button type="button" class="glass-btn glass-btn-sm" data-tpl-cancel>Annuler</button>
            <button id="btn-save-template" type="button" class="glass-btn glass-btn-sm glass-btn-primary">${isCreate ? '✓ Créer le message' : `💾 ${escapeHtml(t('save'))}`}</button>
          </div>
        </div>
        </section>
      </div>
    `;
  }

  const viewMode = app.settings.viewMode || 'cards';

  return `
    <div class="view-scroll-pane">
      <div class="templates-grid-${viewMode} has-fab-space">
      ${templates
        .map((tpl) => {
          const plain = renderTemplateText(tpl.body || '', sampleEvent, sampleContact, app.settings, {
            highlight: false,
            lang: getLang()
          });
          const smsStats = analyzeSmsLength(plain);
          const statsTxt = `${smsStats.length} car. · ${smsStats.segments} SMS`;

          if (viewMode === 'compact') {
            return `
              <button type="button" class="glass-card glass-card-hover tpl-compact-row" data-open-tpl="${escapeHtml(tpl.id)}">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                  <strong style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(tpl.name)}</strong>
                  ${tpl.isDefault ? '<span class="tpl-default-pill">★ Défaut</span>' : ''}
                  <span class="hide-mobile" style="font-size:12px;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(tpl.body)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                  <span class="mono" style="font-size:11.5px;color:var(--text-muted);">${statsTxt}</span>
                  <span style="font-size:12px;opacity:0.75;" aria-hidden="true">✏️</span>
                </div>
              </button>
            `;
          }

          if (viewMode === 'list') {
            return `
              <button type="button" class="glass-card glass-card-hover tpl-list-row" data-open-tpl="${escapeHtml(tpl.id)}">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <strong style="font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(tpl.name)}</strong>
                    ${tpl.isDefault ? '<span class="tpl-default-pill">★ Défaut</span>' : ''}
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                    <span class="mono" style="font-size:11.5px;color:var(--text-muted);">${statsTxt}</span>
                    <span style="font-size:12px;color:var(--text-muted);">✏️ Modifier</span>
                  </div>
                </div>
                <p class="tpl-body-clamp-2">${escapeHtml(tpl.body)}</p>
              </button>
            `;
          }

          return `
            <button type="button" class="glass-card glass-card-hover tpl-card" data-open-tpl="${escapeHtml(tpl.id)}">
              <div style="display:flex;flex-direction:column;gap:8px;min-width:0;">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                  <strong style="font-size:14.5px;line-height:1.3;">${escapeHtml(tpl.name)}</strong>
                  ${tpl.isDefault ? '<span class="tpl-default-pill">★ Défaut</span>' : ''}
                </div>
                <p class="tpl-body-clamp-3">${escapeHtml(tpl.body)}</p>
              </div>
              <div class="tpl-card-foot">
                <span class="mono">${statsTxt}</span>
                <span style="font-weight:600;color:var(--text-main);opacity:0.88;">✏️ Modifier</span>
              </div>
            </button>
          `;
        })
        .join('')}
      </div>
    </div>
  `;
}

/* -------------------- View 5: Paramètres (1 écran dédié par rubrique, style Babel Flickr) -------------------- */

function renderSettingsView() {
  let body = '';

  if (app.settingsTab === 'google') {
    const session = getGoogleSession();
    const odProv = getStorageProvider('oneDrive');
    const odSession = getOneDriveSession();
    const odConnected = Boolean(odProv?.isConnected());
    const odEmail = odProv?.getEmail() || '';
    const googleAvatarHtml = session.connected
      ? session.picture
        ? `<img src="${escapeHtml(session.picture)}" referrerpolicy="no-referrer" alt="${escapeHtml(session.name || session.email || 'Google')}" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" /><span style="display:none;width:100%;height:100%;">${buildFallbackAvatarSvg(session.name || session.email, { idSuffix: 'acc-g' })}</span>`
        : buildFallbackAvatarSvg(session.name || session.email, { idSuffix: 'acc-g' })
      : 'G';
    const odAvatarHtml = odConnected
      ? odSession.picture
        ? `<img src="${escapeHtml(odSession.picture)}" referrerpolicy="no-referrer" alt="${escapeHtml(odSession.name || odEmail || 'OneDrive')}" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" /><span style="display:none;width:100%;height:100%;">${buildFallbackAvatarSvg(odSession.name || odEmail, { from: '#0ea5e9', to: '#2563eb', idSuffix: 'acc-od' })}</span>`
        : buildFallbackAvatarSvg(odSession.name || odEmail, { from: '#0ea5e9', to: '#2563eb', idSuffix: 'acc-od' })
      : '☁️';
    const activeStorageId = app.settings.storageProvider || 'googleDrive';
    const isGoogleDriveActive = activeStorageId === 'googleDrive';
    const isOneDriveActive = activeStorageId === 'oneDrive';
    const hasOdClientId = Boolean((app.settings.oneDriveClientId || APP_CONFIG.oneDriveClientId || '').trim());
    const accBadge = getAccountsHeaderBadge();

    body = `
      <section class="settings-screen">
        <div class="panel-header">
          <div class="panel-header-top">
            <h2 class="panel-title">☁️ ${escapeHtml(t('settingsGoogleTitle'))}</h2>
            <span class="state-badge hide-mobile ${accBadge.cls}">
              ${escapeHtml(accBadge.label)}
            </span>
          </div>
          <p class="panel-sub">${escapeHtml(t('settingsGoogleSub'))}</p>
        </div>

        <!-- Google Account Card -->
        <div class="glass-card settings-subcard">
          <div class="field-row">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1 1 220px;">
              <div style="width:40px;height:40px;border-radius:9999px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;flex-shrink:0;${
                session.connected
                  ? 'border:2px solid rgba(52, 211, 153, 0.78);box-shadow:0 3px 10px rgba(0,0,0,0.22);'
                  : 'background:var(--glass-bg);border:1px dashed var(--glass-border-strong);color:var(--text-muted);'
              }">${googleAvatarHtml}</div>
              <div style="min-width:0;">
                <div style="font-weight:700;font-size:14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                  <span>${session.connected ? escapeHtml(session.email || 'Compte Google') : 'Compte Google'}</span>
                  <span class="state-badge ${session.connected ? 'sent' : 'to_prepare'}" style="font-size:11px;padding:2px 8px;">${session.connected ? 'Connecté' : 'Non paramétré'}</span>
                </div>
                <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">
                  ${
                    session.connected
                      ? app.lastSyncAt
                        ? `Dernière synchro : ${new Date(app.lastSyncAt).toLocaleTimeString('fr-FR')} · ${isGoogleDriveActive ? 'Calendrier, Contacts et Google Drive' : 'Calendrier et Contacts'}`
                        : isGoogleDriveActive
                          ? 'Calendrier, Contacts et Google Drive connectés'
                          : 'Calendrier Google et Contacts connectés'
                      : isOneDriveActive
                        ? 'Synchronise votre calendrier Google et vos contacts Google.'
                        : 'Synchronise votre calendrier Google, vos contacts et la sauvegarde Google Drive (Windows ⇄ Android).'
                  }
                </div>
              </div>
            </div>
            <div class="btn-row" style="flex-shrink:0;">
              <button id="btn-set-google-connect" type="button" class="glass-btn glass-btn-primary">
                ${session.connected ? '↻ Synchroniser' : 'Connecter Google'}
              </button>
              ${
                session.connected
                  ? `<button id="btn-set-google-disconnect" type="button" class="glass-btn glass-btn-danger">Déconnecter</button>`
                  : ''
              }
            </div>
          </div>
        </div>

        <!-- Microsoft OneDrive Account Card -->
        <div class="glass-card settings-subcard">
          <div class="field-row">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1 1 220px;">
              <div style="width:40px;height:40px;border-radius:9999px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;${
                odConnected
                  ? 'border:2px solid rgba(56, 189, 248, 0.78);box-shadow:0 3px 10px rgba(0,0,0,0.22);'
                  : 'background:var(--glass-bg);border:1px dashed var(--glass-border-strong);color:var(--text-muted);'
              }">${odAvatarHtml}</div>
              <div style="min-width:0;">
                <div style="font-weight:700;font-size:14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                  <span>${odConnected ? escapeHtml(odEmail || 'Microsoft OneDrive') : 'Microsoft OneDrive'}</span>
                  <span class="state-badge ${odConnected ? 'prepared' : 'to_prepare'}" style="font-size:11px;padding:2px 8px;">${odConnected ? 'Connecté' : 'Non paramétré'}</span>
                </div>
                <div style="font-size:12px;color:var(--text-dim);margin-top:2px;">
                  ${
                    odConnected
                      ? isOneDriveActive
                        ? 'Stockage actif · Sauvegarde automatique en ligne (Windows ⇄ Android).'
                        : 'Connecté · Non sélectionné comme stockage actif (voir Stockage & Sauvegarde).'
                      : 'Alternative en ligne pour sauvegarder vos modèles, contacts Babel Echo et paramètres.'
                  }
                </div>
              </div>
            </div>
            <div class="btn-row" style="flex-shrink:0;">
              ${
                odConnected
                  ? `<button id="btn-set-onedrive-sync" type="button" class="glass-btn glass-btn-primary">↻ Synchroniser</button>
                     <button id="btn-set-onedrive-disconnect" type="button" class="glass-btn glass-btn-danger">Déconnecter</button>`
                  : `<button id="btn-set-onedrive-connect" type="button" class="glass-btn glass-btn-primary">Connecter OneDrive</button>`
              }
            </div>
          </div>

          ${
            !odConnected && !APP_CONFIG.oneDriveClientId
              ? `
            <details id="det-onedrive-config" style="padding-top:6px;border-top:1px solid var(--glass-border);font-size:12px;">
              <summary style="cursor:pointer;color:var(--text-dim);user-select:none;">⚙ Configuration avancée Microsoft OneDrive ${hasOdClientId ? '(identifiant renseigné ✓)' : '(requis pour OneDrive)'}</summary>
              <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
                <label class="field-col">
                  <span class="field-label" style="margin:0;">Identifiant d’application Microsoft</span>
                  <input id="inp-onedrive-client-id" type="text" class="glass-input mono" style="font-size:12px;" value="${escapeHtml(app.settings.oneDriveClientId || '')}" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
                </label>
                <span style="color:var(--text-dim);line-height:1.4;">Adresse de retour à autoriser : <span class="mono">${escapeHtml(window.location.origin + window.location.pathname)}</span>.</span>
              </div>
            </details>`
              : ''
          }
        </div>

        <div class="glass-card settings-subcard">
          <div class="field-row">
            <div>
              <strong style="font-size:13.5px;">Mode démonstration</strong>
              <p class="settings-desc" style="margin-top:2px;">Permet de tester l'interface et l'appairage avec des rendez-vous et contacts fictifs.</p>
            </div>
            <button id="btn-toggle-demo" type="button" class="glass-btn">
              ${app.settings.demoMode ? 'Quitter le mode démo' : 'Charger les données démo'}
            </button>
          </div>
        </div>
      </section>
    `;
  } else if (app.settingsTab === 'calendar') {
    const calendars = getAllCalendars();
    const googleCals = calendars.filter((c) => !c.isDedicated);
    const calSource = app.settings.calendarSource === 'google' ? 'google' : 'babelEcho';
    const session = getGoogleSession();
    const activeGoogleCal =
      googleCals.find((c) => c.id === (app.settings.googleCalendarId || app.settings.defaultTargetCalendarId)) ||
      googleCals.find((c) => c.primary) ||
      googleCals[0] ||
      null;
    const activeGoogleLabel = activeGoogleCal
      ? `${activeGoogleCal.summary}${activeGoogleCal.primary ? ' (Principal Google)' : ''}`
      : 'Connecter Google pour choisir un calendrier';

    const calModes = [
      {
        id: 'babelEcho',
        icon: '✦',
        name: 'Calendrier Babel Echo',
        badge: 'Par défaut',
        desc: 'Utilise le calendrier dédié « Babel Echo », isolé de vos autres agendas.'
      },
      {
        id: 'google',
        icon: '📅',
        name: 'Calendrier Google',
        badge: session.connected ? 'Calendrier Google' : 'Connexion requise',
        desc: 'Synchronise avec un calendrier existant de votre compte Google ou créez-en un nouveau.'
      }
    ];

    body = `
      <section class="settings-screen">
        <div>
          <h2 class="panel-title">📅 ${escapeHtml(t('settingsCalendarTitle'))}</h2>
          <p class="panel-sub">${escapeHtml(t('settingsCalendarSub'))}</p>
        </div>

        <div class="glass-card settings-subcard ${app.openDropdown === 'calendar' ? 'has-open-dd' : ''}">
          <span class="field-label" style="margin:0;">Source du calendrier</span>
          <div class="provider-grid">
            ${calModes
              .map(
                (m) => `
              <button type="button" class="provider-card ${calSource === m.id ? 'active' : ''}" data-cal-mode="${m.id}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <strong style="font-size:13.5px;">${m.icon} ${escapeHtml(m.name)}</strong>
                  <span style="font-size:11px;opacity:0.8;">${escapeHtml(m.badge)}</span>
                </div>
                <div style="font-size:12px;color:var(--text-muted);line-height:1.4;">${escapeHtml(m.desc)}</div>
              </button>`
              )
              .join('')}
          </div>

          ${
            calSource === 'babelEcho'
              ? `
            <div style="padding-top:10px;border-top:1px solid var(--glass-border);display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-muted);">
              <span class="cal-dot" style="background:#10b981;"></span>
              <span>Calendrier actif : <strong style="color:var(--text-main);">Babel Echo</strong> ${session.connected ? '(créé et géré automatiquement par l’application).' : '(mode local hors-ligne, aucun compte requis).'}</span>
            </div>`
              : !session.connected
                ? `
            <div style="padding-top:12px;border-top:1px solid var(--glass-border);">
              <div style="padding:12px;border-radius:12px;border:1px solid rgba(251,191,36,0.42);background:rgba(245,158,11,0.12);font-size:12.5px;display:flex;flex-direction:column;gap:8px;">
                <strong>☁️ Aucun compte Google n’est paramétré</strong>
                <span style="color:var(--text-muted);line-height:1.45;">Connectez un compte Google pour accéder à vos calendriers Google existants ou en créer un nouveau. En attendant, vos rendez-vous restent dans le calendrier local <strong>Babel Echo</strong>.</span>
                <div>
                  <button type="button" class="glass-btn glass-btn-primary glass-btn-sm" data-stab-inline="google">Connecter un compte Google</button>
                </div>
              </div>
            </div>`
                : `
            <div style="padding-top:12px;border-top:1px solid var(--glass-border);display:flex;flex-direction:column;gap:12px;">
              <div>
                <span class="field-label">Calendrier Google à utiliser</span>
                <div class="glass-dd">
                  <button type="button" class="glass-dd-btn" data-dd-toggle="calendar">
                    <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;">
                      <span class="cal-dot" style="background:${escapeHtml(activeGoogleCal?.backgroundColor || '#38bdf8')}"></span>
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(activeGoogleLabel)}</span>
                    </span>
                    <span>▾</span>
                  </button>
                  ${
                    app.openDropdown === 'calendar'
                      ? `<div class="glass-dd-menu">
                          ${
                            googleCals.length
                              ? googleCals
                                  .map((cal) => {
                                    const isSel = activeGoogleCal && cal.id === activeGoogleCal.id;
                                    const tag = cal.primary ? ' (Principal Google)' : '';
                                    return `
                                    <button type="button" class="glass-dd-item ${isSel ? 'active' : ''}" data-dd-pick="calendar" data-dd-val="${escapeHtml(cal.id)}">
                                      <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;">
                                        <span class="cal-dot" style="background:${escapeHtml(cal.backgroundColor || '#38bdf8')}"></span>
                                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(cal.summary + tag)}</span>
                                      </span>
                                      ${isSel ? '<span>✓</span>' : ''}
                                    </button>`;
                                  })
                                  .join('')
                              : `<div style="padding:8px 10px;font-size:12.5px;color:var(--text-dim);">Connectez votre compte Google pour lister vos calendriers.</div>`
                          }
                        </div>`
                      : ''
                  }
                </div>
              </div>

              <div style="padding-top:10px;border-top:1px solid var(--glass-border);display:flex;flex-direction:column;gap:8px;">
                <span class="field-label" style="margin:0;">Ou créer un nouveau calendrier Google</span>
                <div class="form-grid-2">
                  <label class="field-col">
                    <span style="font-size:12px;color:var(--text-dim);">Nom du nouveau calendrier</span>
                    <input id="inp-new-cal-name" type="text" class="glass-input" placeholder="Ex : Consultations, Clients…" />
                  </label>
                  <div style="display:flex;align-items:flex-end;">
                    <button id="btn-create-new-cal" type="button" class="glass-btn glass-btn-primary" style="width:100%;">+ Créer et utiliser ce calendrier</button>
                  </div>
                </div>
              </div>
            </div>`
          }
        </div>

        ${(() => {
          const closedDefs = WEEKDAY_DEFS.filter((w) => isWeekdayClosed(w.id));
          const openCount = 7 - closedDefs.length;
          const summaryText = closedDefs.length
            ? `Jours masqués : ${closedDefs.map((w) => w.label).join(', ')} (${openCount} jour${openCount > 1 ? 's' : ''} affiché${openCount > 1 ? 's' : ''} / semaine).`
            : 'Tous les jours de la semaine sont affichés (7 j / 7).';
          return `
            <div class="glass-card settings-subcard">
              <div>
                <strong style="font-size:13.5px;">🚫 Jours sans rendez-vous</strong>
                <p style="font-size:12px;color:var(--text-muted);margin:4px 0 0;line-height:1.45;">Sélectionnez les jours où vous ne prenez pas de rendez-vous : ils seront masqués dans la navigation, les vues Semaine et Mois, ainsi que dans les tags d’adresse.</p>
              </div>
              <div class="closed-days-grid" role="group" aria-label="Jours sans rendez-vous">
                ${WEEKDAY_DEFS.map((w) => {
                  const isClosed = isWeekdayClosed(w.id);
                  return `
                    <button
                      type="button"
                      data-toggle-closed-day="${w.id}"
                      aria-pressed="${isClosed ? 'true' : 'false'}"
                      title="${isClosed ? `${w.label} masqué (cliquer pour réafficher)` : `Masquer le ${w.label.toLowerCase()}`}"
                      class="closed-day-btn ${isClosed ? 'is-closed' : ''}"
                    >
                      <span class="closed-day-lbl">${w.short}</span>
                      <span class="closed-day-state">${isClosed ? '✕' : '✓'}</span>
                    </button>`;
                }).join('')}
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--glass-border);font-size:12px;color:var(--text-dim);">
                <span>${escapeHtml(summaryText)}</span>
                ${
                  closedDefs.length
                    ? `<button type="button" id="btn-reset-closed-days" style="font-size:12px;font-weight:600;color:var(--pill-active-text);background:transparent;border:0;cursor:pointer;padding:0;">Tout réafficher</button>`
                    : ''
                }
              </div>
            </div>`;
        })()}
      </section>
    `;
  } else if (app.settingsTab === 'directories') {
    const enabledDirs = getEnabledDirectories();
    const activeOrder = getActiveDirectoryOrder();
    const medals = ['🥇', '🥈', '🥉'];
    const rankTitles = ['1re priorité (Or)', '2e priorité (Argent)', '3e priorité (Bronze)'];
    const isEn = getLang() === 'en';

    body = `
      <section class="settings-screen">
        <div>
          <h2 class="panel-title">👥 ${escapeHtml(t('settingsDirectoriesTitle'))}</h2>
          <p class="panel-sub">${escapeHtml(t('settingsDirectoriesSub'))}</p>
        </div>

        <div class="glass-card settings-subcard">
          <div class="field-row">
            <span class="field-label" style="margin:0;">Répertoires actifs (${activeOrder.length} / 3)</span>
            ${
              activeOrder.length >= 2
                ? `<span class="state-badge">${activeOrder.map((id, i) => `${medals[i]} ${escapeHtml(t(DIRECTORY_DEFS.find((d) => d.id === id).nameKey))}`).join(' › ')}</span>`
                : `<span style="font-size:12px;color:var(--text-dim);">Cliquez sur un badge pour l’activer ou le désactiver</span>`
            }
          </div>

          <div class="dir-badge-grid">
            ${DIRECTORY_DEFS.map((d) => {
              const enabled = Boolean(enabledDirs[d.id]);
              const rankIdx = activeOrder.indexOf(d.id);
              const dName = t(d.nameKey);
              const dDesc = isEn ? d.descEn : d.descFr;
              const googleGroupsBadge = (() => {
                if (d.id !== 'google' || !enabled) return '';
                const allGroups = app.store.googleContactGroupsCache || [];
                if (!allGroups.length) return '';
                const selIds = getEffectiveSelectedGoogleGroupIds();
                const keptCnt = filterGoogleContactsBySelectedGroups(app.store.googleContactsCache || []).length;
                return `
                  <button type="button" data-open-google-groups class="dir-groups-badge ${selIds.length === 0 ? 'is-empty' : ''}" title="Choisir les groupes de contacts Google à conserver">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${selIds.length === 0 ? '⚠' : '🏷'} ${selIds.length}/${allGroups.length} groupes · ${keptCnt} contact${keptCnt > 1 ? 's' : ''}</span>
                    <span style="opacity:0.75;flex-shrink:0;">▾</span>
                  </button>`;
              })();
              return `
                <div role="button" tabindex="0" class="dir-badge-card ${enabled ? 'is-enabled' : 'is-disabled'}" data-toggle-dir="${d.id}">
                  <div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <strong style="font-size:13.5px;">${d.icon} ${escapeHtml(dName)}</strong>
                      <span class="dir-status-pill ${enabled ? 'active' : ''}">${enabled ? '● Activé' : '○ Inactif'}</span>
                    </div>
                    <div style="font-size:12px;color:var(--text-muted);margin-top:6px;line-height:1.4;">${escapeHtml(dDesc)}</div>
                    ${googleGroupsBadge}
                  </div>

                  <div class="dir-badge-footer">
                    ${
                      !enabled
                        ? `<span style="font-size:11.5px;color:var(--text-dim);">Cliquer pour activer</span>`
                        : activeOrder.length === 1
                          ? `<span style="font-size:11.5px;font-weight:600;">🥇 Seul répertoire actif</span>`
                          : `
                            <span style="font-size:11.5px;color:var(--text-muted);font-weight:500;">Priorité :</span>
                            <div class="medal-seg" role="group" aria-label="Priorité de ${escapeHtml(dName)}">
                              ${activeOrder
                                .map(
                                  (_, idx) => `
                                <button type="button" class="medal-btn medal-${idx} ${rankIdx === idx ? 'active' : ''}" data-set-dir-rank="${d.id}" data-dir-rank="${idx}" title="${rankTitles[idx]}">${medals[idx]}</button>`
                                )
                                .join('')}
                            </div>`
                    }
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          ${
            activeOrder.length === 0
              ? `<div style="padding:10px 12px;border-radius:12px;border:1px solid rgba(251,191,36,0.48);background:rgba(251,191,36,0.14);font-size:12.5px;">⚠ Aucun répertoire n’est activé. Activez au moins un répertoire ci-dessus pour reconnaître vos contacts lors des relances.</div>`
              : `<p class="settings-desc">En cas de contact présent dans plusieurs répertoires actifs, la médaille 🥇 prévaut sur 🥈 puis 🥉. Changer une médaille ajuste automatiquement les autres.</p>`
          }
        </div>

        ${(() => {
          const curMonths = getActiveContactMonths();
          const cutoffDate = getActiveContactCutoffDate(curMonths);
          const cutoffFr = new Intl.DateTimeFormat(getLang() === 'en' ? 'en-US' : 'fr-FR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          }).format(cutoffDate);
          const mergedAll = getMergedContacts();
          const statsAll = getContactAppointmentStats(mergedAll);
          const activeCnt = mergedAll.filter((c) =>
            isContactRecentlyActive(statsAll.get(c.id), cutoffDate.getTime())
          ).length;
          const presets = [1, 2, 3, 6, 12];
          return `
            <div class="glass-card settings-subcard">
              <div class="field-row" style="align-items:flex-start;">
                <div>
                  <strong style="font-size:13.5px;">⚡ Contacts actifs</strong>
                  <p class="settings-desc" style="margin-top:3px;">Définit la période sur laquelle un contact doit avoir eu au moins un rendez-vous passé pour être considéré comme actif.</p>
                </div>
                <span class="state-badge" style="flex-shrink:0;">${activeCnt} / ${mergedAll.length} actifs</span>
              </div>

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                ${presets
                  .map(
                    (m) => `
                  <button type="button" class="glass-btn glass-btn-sm ${curMonths === m ? 'glass-btn-active' : ''}" data-set-active-months="${m}">${m} mois</button>`
                  )
                  .join('')}
                <label style="display:inline-flex;align-items:center;gap:6px;margin-left:auto;font-size:12.5px;color:var(--text-muted);">
                  <span>Personnalisé :</span>
                  <input id="inp-active-months" type="number" min="1" max="24" value="${curMonths}" class="glass-input mono" style="width:66px;padding:5px 8px;text-align:center;font-size:12.5px;" />
                  <span>mois</span>
                </label>
              </div>

              <p class="settings-desc">Utilisé par le filtre <strong>⚡ Actifs</strong> dans l’écran Contacts (au moins 1 RDV passé depuis le <strong>${escapeHtml(cutoffFr)}</strong>).</p>
            </div>
          `;
        })()}

        ${(() => {
          const curCc = findCountryDial(app.settings.defaultCountryCode, app.settings.defaultCountryIso);
          return `
            <div class="glass-card settings-subcard">
              <div class="field-row" style="align-items:center;gap:12px;">
                <div style="min-width:0;flex:1;">
                  <strong style="font-size:13.5px;">📞 Indicatif pays par défaut</strong>
                  <p class="settings-desc" style="margin-top:3px;">
                    Utilisé automatiquement pour compléter les numéros locaux lors de l’association des contacts et de l’envoi de SMS ou WhatsApp (ex. 06… → ${escapeHtml(curCc.dial)} 6…).
                  </p>
                </div>
                <button id="btn-pick-cc" type="button" class="glass-btn cc-picker-btn" title="Choisir l'indicatif pays">
                  <span class="cc-iso-pill mono">${escapeHtml(curCc.iso)}</span>
                  <span style="font-weight:600;">${escapeHtml(curCc.name)}</span>
                  <span class="mono" style="opacity:0.88;">${escapeHtml(curCc.dial)}</span>
                  <span style="opacity:0.7;">▾</span>
                </button>
              </div>
            </div>
          `;
        })()}
      </section>
    `;
  } else if (app.settingsTab === 'matching') {
    const customTags = getNormalizedCustomTags(app.settings);
    const addrCount = customTags.filter((x) => x.type === 'address').length;
    const sigCount = customTags.filter((x) => x.type === 'signature').length;
    const otherTags = customTags.filter((x) => x.type === 'other');
    const canDeleteAddr = addrCount > 1;
    const canDeleteSig = sigCount > 1;
    const allDisplayTags = [
      ...customTags.filter((x) => x.type === 'address'),
      ...customTags.filter((x) => x.type === 'signature'),
      ...otherTags
    ];
    const otherCount = otherTags.length;
    const filteredTags = allDisplayTags.filter((item) =>
      app.tagFilterType === 'all' ? true : item.type === app.tagFilterType
    );
    const isMob = isMobileViewport();

    body = `
      <section class="settings-screen settings-screen-tags">
        <div class="tags-screen-head">
          <div>
            <h2 class="panel-title">🏷️ ${escapeHtml(t('settingsMatchingTitle'))}</h2>
            <p class="panel-sub">${escapeHtml(t('settingsMatchingSub'))}</p>
          </div>

          ${
            !isMob
              ? `<div class="tags-filter-bar">
                  <button type="button" data-tag-filter="all" class="glass-btn glass-btn-sm ${app.tagFilterType === 'all' ? 'glass-btn-active' : ''}">
                    🗂️ Tous <span class="tag-filter-cnt">(${allDisplayTags.length})</span>
                  </button>
                  <button type="button" data-tag-filter="address" class="glass-btn glass-btn-sm ${app.tagFilterType === 'address' ? 'glass-btn-active' : ''}">
                    📍 Adresses <span class="tag-filter-cnt">(${addrCount})</span>
                  </button>
                  <button type="button" data-tag-filter="signature" class="glass-btn glass-btn-sm ${app.tagFilterType === 'signature' ? 'glass-btn-active' : ''}">
                    ✍️ Signatures <span class="tag-filter-cnt">(${sigCount})</span>
                  </button>
                  <button type="button" data-tag-filter="other" class="glass-btn glass-btn-sm ${app.tagFilterType === 'other' ? 'glass-btn-active' : ''}">
                    🏷️ Autres <span class="tag-filter-cnt">(${otherCount})</span>
                  </button>
                </div>`
              : ''
          }
        </div>

        <div class="view-scroll-pane tag-cards-list">
          ${
            filteredTags.length
              ? filteredTags
                  .map((item) => {
                    const isAddr = item.type === 'address';
                    const isSig = item.type === 'signature';
                    const delDisabled = (isAddr && !canDeleteAddr) || (isSig && !canDeleteSig);
                    const delTitle =
                      isAddr && !canDeleteAddr
                        ? "Il doit rester au moins 1 tag d'adresse"
                        : isSig && !canDeleteSig
                          ? 'Il doit rester au moins 1 tag de signature'
                          : 'Supprimer ce tag';
                    const icon = getCustomTagIcon(item);
                    const chipCls = getCustomTagChipClass(item);
                    const valLabel = isAddr ? 'Adresse complète' : isSig ? 'Signature' : 'Valeur';
                    const namePlaceholder = isAddr
                      ? 'Ex : Cabinet Lyon'
                      : isSig
                        ? 'Ex : Signature formelle'
                        : 'Ex : Lien visio';
                    const valPlaceholder = isSig
                      ? 'Ex : Patrice'
                      : "Ex : https://visio... ou code d'accès";
                    return `
              <div class="glass-card tag-card-row" data-tag-id="${escapeHtml(item.id)}">
                <div class="addr-tag-top">
                  <span class="tag-chip ${chipCls}" data-tag-chip="${escapeHtml(item.id)}" style="cursor:default;">${icon} ${escapeHtml(item.label || item.tag)}</span>
                  <div class="btn-row">
                    ${
                      isAddr || isSig
                        ? `<button type="button" class="glass-btn glass-btn-sm ${item.isDefault ? 'glass-btn-active' : ''}" data-tag-default="${escapeHtml(item.id)}">
                            ${item.isDefault ? '★ Par défaut' : 'Définir par défaut'}
                          </button>`
                        : ''
                    }
                    <button type="button" class="glass-btn glass-btn-sm glass-btn-danger" data-tag-del="${escapeHtml(item.id)}" ${delDisabled ? `disabled title="${escapeHtml(delTitle)}"` : `title="${escapeHtml(delTitle)}"`}>
                      🗑 Supprimer
                    </button>
                  </div>
                </div>
                <div class="addr-tag-grid">
                  <label class="field-col">
                    <span style="font-size:11.5px;color:var(--text-dim);">Nom</span>
                    <input type="text" class="glass-input" data-tag-field="label" data-tag-id="${escapeHtml(item.id)}" value="${escapeHtml(item.label)}" placeholder="${escapeHtml(namePlaceholder)}" />
                  </label>
                  <label class="field-col">
                    <span style="font-size:11.5px;color:var(--text-dim);">${escapeHtml(valLabel)}</span>
                    ${
                      isAddr
                        ? `<div class="addr-value-row">
                            <input type="text" class="glass-input" data-tag-field="value" data-tag-type="address" data-tag-id="${escapeHtml(item.id)}" value="${escapeHtml(item.value)}" placeholder="Ex : 14 rue des Lilas, 69003 Lyon" />
                            <button type="button" class="glass-btn addr-map-btn" data-tag-map="${escapeHtml(item.id)}" title="Choisir sur la carte">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/>
                                <line x1="8" y1="2" x2="8" y2="18"/>
                                <line x1="16" y1="6" x2="16" y2="22"/>
                              </svg>
                              <span>Carte</span>
                            </button>
                          </div>`
                        : `<input type="text" class="glass-input" data-tag-field="value" data-tag-id="${escapeHtml(item.id)}" value="${escapeHtml(item.value)}" placeholder="${escapeHtml(valPlaceholder)}" />`
                    }
                  </label>
                </div>
                ${
                  isAddr
                    ? (() => {
                        const assignedDays = Array.isArray(item.weekdays) ? item.weekdays : [];
                        const openDays = getOpenWeekdays();
                        const assignedSummary = formatOpenWeekdaysSummary(assignedDays);
                        return `
                          <div class="addr-days-block">
                            <div class="addr-days-head">
                              <span style="color:var(--text-dim);">Jours de rendez-vous associés</span>
                              <span style="color:${assignedSummary ? 'var(--accent-emerald, #34d399)' : 'var(--text-dim)'};font-weight:${assignedSummary ? '600' : '400'};">
                                ${assignedSummary ? escapeHtml(assignedSummary) : 'Aucun jour spécifique'}
                              </span>
                            </div>
                            <div class="addr-days-grid" style="--addr-cols:${openDays.length};" role="group" aria-label="Jours associés à ${escapeHtml(item.label || item.tag)}">
                              ${openDays
                                .map((w) => {
                                  const isAssigned = assignedDays.includes(w.id);
                                  const otherOwner = !isAssigned ? getAddressOwnerForWeekday(w.id, item.id) : null;
                                  const title = isAssigned
                                    ? `Retirer ${w.label.toLowerCase()} de « ${item.label || item.tag} »`
                                    : otherOwner
                                      ? `Actuellement associé à « ${otherOwner.label || otherOwner.tag} » — cliquer pour associer à « ${item.label || item.tag} »`
                                      : `Associer ${w.label.toLowerCase()} à « ${item.label || item.tag} »`;
                                  return `
                                    <button
                                      type="button"
                                      data-tag-day-id="${escapeHtml(item.id)}"
                                      data-tag-day="${w.id}"
                                      aria-pressed="${isAssigned ? 'true' : 'false'}"
                                      title="${escapeHtml(title)}"
                                      class="addr-day-btn ${isAssigned ? 'is-assigned' : otherOwner ? 'is-other-assigned' : ''}"
                                    >${w.short}</button>`;
                                })
                                .join('')}
                            </div>
                          </div>`;
                      })()
                    : ''
                }
              </div>`;
                  })
                  .join('')
              : `<div class="glass-card" style="padding:18px;text-align:center;color:var(--text-dim);font-size:13px;">Aucun tag dans cette catégorie.</div>`
          }
        </div>
      </section>
    `;
  } else if (app.settingsTab === 'appearance') {
    const curUiStyle = app.settings.uiStyle === 'classic' ? 'classic' : 'modern';
    const curTheme = app.settings.theme || 'auto';
    const curViewMode = app.settings.viewMode || 'cards';
    const curAccent = resolveAccentKey(app.settings.accent);
    const curZoom = Math.max(85, Math.min(120, Number(app.settings.uiZoom) || 100));

    const langOpts = [
      ['auto', `${t('langAuto')} (${getLang().toUpperCase()})`],
      ['fr', 'Français'],
      ['en', 'English']
    ];
    const curLangLbl = (langOpts.find((x) => x[0] === (app.settings.lang || 'auto')) || langOpts[0])[1];

    const renderTileBtn = ({ active, attr, val, icon, label, title = '' }) => `
      <button type="button" class="appearance-tile-btn ${active ? 'active' : ''}" data-${attr}="${escapeHtml(val)}"${title ? ` title="${escapeHtml(title)}"` : ''}>
        ${icon}
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;">${escapeHtml(label)}</span>
      </button>
    `;

    const activeWp = normalizeWallpaperId(app.settings.wallpaper);
    const assetCards = app.babelAssetsWallpapers
      .map((item) => {
        const wpId = `asset:${item.id}`;
        const isAct = !app.settings.customWallpaper && activeWp === wpId;
        const thumbUrl = resolveBabelAssetImageUrl(item, 'thumbnail');
        const dimMeta = item?.dimensions?.thumbnail || item?.dimensions?.fullhd || item?.dimensions?.['4k'];
        const ratioCss =
          dimMeta?.width > 0 && dimMeta?.height > 0 ? `aspect-ratio:${dimMeta.width} / ${dimMeta.height};` : '';
        const bgCss = thumbUrl ? `background-image:url('${escapeHtml(thumbUrl)}');` : '';
        const thumbStyle = ratioCss || bgCss ? `style="${ratioCss}${bgCss}"` : '';
        return `
          <button type="button" class="wp-card ${isAct ? 'active' : ''}" data-wp="${escapeHtml(wpId)}">
            <div class="wp-card-thumb wp-aurora" ${thumbStyle}></div>
            <div class="wp-card-cap">${escapeHtml(getBabelAssetLabel(item))}</div>
          </button>
        `;
      })
      .join('');

    const bingActive = !app.settings.customWallpaper && activeWp === 'wp-bing';
    const bingThumbStyle = app.bingImageUrl
      ? `style="background-image:url('${escapeHtml(app.bingImageUrl)}');"`
      : '';
    const bingCard = `
      <button type="button" class="wp-card ${bingActive ? 'active' : ''}" data-wp="wp-bing">
        <div class="wp-card-thumb wp-bing" ${bingThumbStyle}></div>
        <div class="wp-card-cap">${escapeHtml(t('wallpapers.bing'))}</div>
      </button>
    `;
    const wpCards = assetCards + bingCard;

    const customActive = app.settings.customWallpaper ? 'active' : '';
    const customThumbStyle = app.settings.customWallpaper
      ? `style="background-image:url('${escapeHtml(app.settings.customWallpaper)}');"`
      : '';
    const customCard = `
      <div class="wp-card wp-card-custom ${customActive}" data-pick-custom-wp="true" role="button" tabindex="0">
        <div class="wp-card-thumb" ${customThumbStyle}>
          ${app.settings.customWallpaper ? '' : '<span class="wp-card-custom-plus">+</span>'}
          ${
            app.settings.customWallpaper
              ? `<button type="button" class="wp-swatch-clear" data-clear-custom-wp="true" title="${escapeHtml(t('clearCustomWp'))}">✕</button>`
              : ''
          }
        </div>
        <div class="wp-card-cap">${escapeHtml(t('wallpapers.custom'))}</div>
      </div>
    `;

    body = `
      <section class="settings-screen settings-screen-appearance">
        <div>
          <h2 class="panel-title">${escapeHtml(t('settingsAppearanceTitle'))}</h2>
        </div>

        <div class="gen-layout-grid">
          <!-- Left Column (Babel Hub layout) -->
          <div class="gen-left-col">
            <div class="appearance-section">
              <span class="field-label">${escapeHtml(t('uiStyleLbl'))}</span>
              <div class="appearance-tile-grid-2">
                ${renderTileBtn({ active: curUiStyle === 'modern', attr: 'set-uistyle', val: 'modern', icon: UI_STYLE_ICONS.modern, label: t('uiStyleModern') })}
                ${renderTileBtn({ active: curUiStyle === 'classic', attr: 'set-uistyle', val: 'classic', icon: UI_STYLE_ICONS.classic, label: t('uiStyleClassic') })}
              </div>
            </div>

            <div class="appearance-section">
              <span class="field-label">${escapeHtml(t('themeLbl'))}</span>
              <div class="appearance-tile-grid-3">
                ${renderTileBtn({ active: curTheme === 'auto', attr: 'set-theme', val: 'auto', icon: THEME_ICONS.auto, label: t('themeAutoShort'), title: t('themeAuto') })}
                ${renderTileBtn({ active: curTheme === 'light', attr: 'set-theme', val: 'light', icon: THEME_ICONS.light, label: t('themeLight') })}
                ${renderTileBtn({ active: curTheme === 'dark', attr: 'set-theme', val: 'dark', icon: THEME_ICONS.dark, label: t('themeDark') })}
              </div>
            </div>

            <div class="appearance-section">
              <span class="field-label">${escapeHtml(t('viewModeLbl'))}</span>
              <div class="appearance-tile-grid-3">
                ${renderTileBtn({ active: curViewMode === 'cards', attr: 'set-viewmode', val: 'cards', icon: VIEWMODE_ICONS.cards, label: t('viewCards') })}
                ${renderTileBtn({ active: curViewMode === 'list', attr: 'set-viewmode', val: 'list', icon: VIEWMODE_ICONS.list, label: t('viewList') })}
                ${renderTileBtn({ active: curViewMode === 'compact', attr: 'set-viewmode', val: 'compact', icon: VIEWMODE_ICONS.compact, label: t('viewCompact') })}
              </div>
            </div>

            <div class="appearance-section">
              <span class="field-label">${escapeHtml(t('accentLbl'))}</span>
              <div class="glass-panel accent-swatch-bar">
                ${Object.entries(ACCENT_PRESETS)
                  .map(
                    ([key, cfg]) => `
                  <button type="button" class="accent-swatch-btn ${curAccent === key ? 'active' : ''}" data-set-accent="${key}" style="background:${cfg.hex};" title="${escapeHtml(cfg.label)}"></button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="appearance-section">
              <span class="field-label">${escapeHtml(t('zoomLbl'))}</span>
              <div class="zoom-control-row">
                <button id="btn-zoom-dec" type="button" class="glass-panel zoom-step-btn" title="−">−</button>
                <span id="lbl-zoom-val" class="glass-panel zoom-val-box">${curZoom} %</span>
                <button id="btn-zoom-inc" type="button" class="glass-panel zoom-step-btn" title="+">+</button>
                <button id="btn-zoom-reset" type="button" class="glass-panel zoom-reset-btn">${escapeHtml(t('zoomReset'))}</button>
              </div>
            </div>

            <div class="appearance-section" style="position:relative;z-index:${app.openDropdown === 'lang' ? 40 : 20};">
              <span class="field-label">${escapeHtml(t('langLbl'))}</span>
              <div class="glass-dd">
                <button type="button" class="glass-dd-btn" data-dd-toggle="lang">
                  <span>${escapeHtml(curLangLbl)}</span><span>▾</span>
                </button>
                ${
                  app.openDropdown === 'lang'
                    ? `<div class="glass-dd-menu">
                        ${langOpts
                          .map(
                            ([val, lbl]) => `
                          <button type="button" class="glass-dd-item ${(app.settings.lang || 'auto') === val ? 'active' : ''}" data-dd-pick="lang" data-dd-val="${val}">
                            <span>${escapeHtml(lbl)}</span>${(app.settings.lang || 'auto') === val ? '<span>✓</span>' : ''}
                          </button>`
                          )
                          .join('')}
                      </div>`
                    : ''
                }
              </div>
            </div>
          </div>

          <!-- Right Column (Babel Hub layout): Framed Wallpaper Gallery -->
          <div class="gen-right-col">
            <span class="field-label">${escapeHtml(t('wallpaperLbl'))}</span>
            <div class="wallpaper-grid">
              ${wpCards}
              ${customCard}
            </div>
          </div>
        </div>
      </section>
    `;
  } else if (app.settingsTab === 'storage') {
    const contactsCount = getMergedContacts().length;
    const eventsCount = getRawEvents().length;
    const tplCount = (app.store.templates || DEFAULT_TEMPLATES).length;
    const sentCount = Object.values(app.store.reminderStates || {}).filter((s) => s?.status === 'sent').length;
    const providers = listStorageProviders();
    const activeProv = getActiveCloudProvider();
    const activeConnected = activeProv.isConnected();
    const activeEmail = activeProv.getEmail();
    const autoSaveStatus =
      app.cloudSaveState === 'saving'
        ? 'Enregistrement en cours…'
        : app.lastCloudSaveAt
          ? `Dernier enregistrement : ${new Date(app.lastCloudSaveAt).toLocaleTimeString('fr-FR')}`
          : app.cloudSaveState === 'error'
            ? 'Erreur lors du dernier enregistrement'
            : 'Prêt pour enregistrement automatique';

    body = `
      <section class="settings-screen">
        <div>
          <h2 class="panel-title">💾 ${escapeHtml(t('settingsBackupTitle'))}</h2>
          <p class="panel-sub">${escapeHtml(t('settingsBackupSub'))}</p>
        </div>

        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
          <div class="glass-card kpi-card"><span class="kpi-label">Rendez-vous</span><span class="kpi-val mono">${eventsCount}</span></div>
          <div class="glass-card kpi-card"><span class="kpi-label">Contacts</span><span class="kpi-val mono">${contactsCount}</span></div>
          <div class="glass-card kpi-card"><span class="kpi-label">Modèles SMS</span><span class="kpi-val mono">${tplCount}</span></div>
          <div class="glass-card kpi-card"><span class="kpi-label">Relances envoyées</span><span class="kpi-val emerald mono">${sentCount}</span></div>
        </div>

        <!-- Extensible Cloud Storage Providers (Google Drive, OneDrive, extensible) -->
        <div class="glass-card settings-subcard">
          <div class="panel-header" style="align-items:center;">
            <div>
              <strong style="font-size:14px;">☁️ Emplacement de sauvegarde en ligne</strong>
              <p class="settings-desc" style="margin-top:2px;">
                Enregistrez automatiquement vos données (contacts Babel Echo, modèles, tags d’adresse, statuts SMS et paramètres) sur Google Drive ou Microsoft OneDrive.
              </p>
            </div>
            <span class="state-badge ${activeProv.supportsAutoSave ? (activeConnected ? 'sent' : 'warn') : 'to_prepare'}">
              ${activeProv.supportsAutoSave ? (activeConnected ? `● ${escapeHtml(activeProv.name)}` : `${escapeHtml(activeProv.name)} non connecté`) : 'Local uniquement'}
            </span>
          </div>

          <div class="provider-grid">
            ${providers
              .map((p) => {
                const isSelected = (app.settings.storageProvider || 'googleDrive') === p.id;
                const conn = p.supportsAutoSave && p.isConnected();
                return `
                <button type="button" class="provider-card ${isSelected ? 'active' : ''}" data-pick-provider="${escapeHtml(p.id)}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <strong style="font-size:13.5px;">${p.icon} ${escapeHtml(p.name)}</strong>
                    <span style="font-size:11px;opacity:0.85;">${conn ? '● Connecté' : escapeHtml(p.badge || '')}</span>
                  </div>
                  <span style="font-size:12px;color:var(--text-muted);line-height:1.4;">${escapeHtml(p.description)}</span>
                </button>`;
              })
              .join('')}
          </div>

          ${
            activeProv.supportsAutoSave
              ? activeConnected
                ? `
              <div style="padding-top:8px;border-top:1px solid var(--glass-border);font-size:12.5px;color:var(--text-muted);line-height:1.4;">
                <strong style="color:var(--text-main);">Enregistrement automatique actif sur ${escapeHtml(activeProv.name)}</strong><br>
                <small style="color:var(--text-dim);">${escapeHtml(autoSaveStatus)}${activeEmail ? ` · ${escapeHtml(activeEmail)}` : ''}</small>
              </div>

              <div class="btn-row">
                <button id="btn-cloud-save-now" type="button" class="glass-btn glass-btn-primary">☁️ Sauvegarder maintenant</button>
                <button id="btn-cloud-restore-now" type="button" class="glass-btn">⬇ Restaurer depuis ${escapeHtml(activeProv.name)}</button>
              </div>`
                : `
              <div class="btn-row" style="padding-top:8px;border-top:1px solid var(--glass-border);">
                <button id="btn-cloud-connect" type="button" class="glass-btn glass-btn-primary">
                  Connecter ${escapeHtml(activeProv.name)}
                </button>
              </div>`
              : ''
          }
        </div>

        <div class="glass-card settings-subcard">
          <strong style="font-size:13.5px;">Sauvegarde &amp; Restauration manuelle</strong>
          <div class="btn-row">
            <button id="btn-export-json" type="button" class="glass-btn">⬇ Exporter une sauvegarde (.json)</button>
            <button id="btn-import-json" type="button" class="glass-btn">⬆ Importer une sauvegarde (.json)</button>
          </div>
        </div>
      </section>
    `;
  } else if (app.settingsTab === 'install') {
    const appUrl =
      window.location.protocol.startsWith('http') && !window.location.hostname.includes('localhost')
        ? window.location.origin + window.location.pathname
        : 'https://patrice-dardoize.github.io/babel-echo/';
    let installQr = '';
    try {
      installQr = renderQrSvg(appUrl, 200);
    } catch {
      installQr = '';
    }

    body = `
      <section class="settings-screen">
        <div>
          <h2 class="panel-title">📲 ${escapeHtml(t('settingsInstallTitle'))}</h2>
          <p class="panel-sub">${escapeHtml(t('settingsInstallSub'))}</p>
        </div>

        <div class="glass-card settings-subcard">
          <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
            ${installQr ? `<div class="qr-box">${installQr}</div>` : ''}
            <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:10px;">
              <div>
                <strong style="font-size:14.5px;">Installer sur Android (code QR)</strong>
                <p class="settings-desc" style="margin-top:4px;">
                  1. Ouvrez l'appareil photo ou Google Lens sur votre téléphone Android.<br>
                  2. Scannez ce code QR pour ouvrir Babel Echo dans Chrome.<br>
                  3. Appuyez sur le menu <strong>⋮ → Installer l'application</strong> (ou « Ajouter à l'écran d'accueil »).
                </p>
              </div>
              <div class="mono" style="font-size:12px;color:var(--pill-active-text);word-break:break-all;">${escapeHtml(appUrl)}</div>
              <div class="btn-row">
                <button id="btn-copy-app-url" type="button" class="glass-btn glass-btn-sm">📋 Copier le lien</button>
                ${
                  app.deferredInstallPrompt
                    ? `<button id="btn-install-pwa" type="button" class="glass-btn glass-btn-sm glass-btn-primary">📲 Installer sur cet appareil</button>`
                    : ''
                }
              </div>
            </div>
          </div>
        </div>

        <div class="glass-card settings-subcard">
          <strong style="font-size:13.5px;">Installation sur Windows 10 / 11 (Edge / Chrome)</strong>
          <p class="settings-desc">
            Cliquez sur l'icône d'installation dans la barre d'adresse (ou le bouton <em>Installer sur cet appareil</em> ci-dessus) pour ouvrir Babel Echo dans sa propre fenêtre.
          </p>
        </div>
      </section>
    `;
  } else if (app.settingsTab === 'security') {
    const bioAvail = isWebAuthnSupported();
    const bioActive = Boolean(app.settings.webauthnCredId);
    const hasPin = Boolean(app.settings.pinHash);
    const secBadge = getSecurityHeaderBadge();
    body = `
      <section class="settings-screen">
        <div class="panel-header">
          <div class="panel-header-top">
            <h2 class="panel-title">🛡 ${escapeHtml(t('settingsSecurityTitle'))}</h2>
            <span class="state-badge hide-mobile ${secBadge.cls}">
              ${escapeHtml(secBadge.label)}
            </span>
          </div>
          <p class="panel-sub">${escapeHtml(t('settingsSecuritySub'))}</p>
        </div>

        <div class="glass-card settings-subcard">
          <strong style="font-size:13.5px;">Biométrie (Windows Hello / Empreinte Android)</strong>
          <p class="settings-desc">
            ${bioAvail ? 'Utilisez la biométrie de cet appareil pour verrouiller et déverrouiller rapidement Babel Echo.' : 'Biométrie indisponible dans ce navigateur (connexion sécurisée HTTPS requise).'}
          </p>
          <div class="btn-row">
            <button id="btn-setup-bio" type="button" class="glass-btn ${bioActive ? '' : 'glass-btn-primary'}" ${!bioAvail && !bioActive ? 'disabled' : ''}>
              👆 ${bioActive ? 'Biométrie activée ✓ (Réenregistrer)' : 'Activer la biométrie'}
            </button>
            ${
              bioActive
                ? `<button id="btn-disable-bio" type="button" class="glass-btn glass-btn-danger">Désactiver la biométrie</button>`
                : ''
            }
          </div>
        </div>

        <div class="glass-card settings-subcard">
          <strong style="font-size:13.5px;">Code PIN de secours</strong>
          <p class="settings-desc">
            ${hasPin ? 'Un code PIN à 4 chiffres est enregistré de façon sécurisée (chiffrée) sur cet appareil.' : 'Définissez un code PIN à 4 chiffres en complément ou alternative à la biométrie.'}
          </p>
          <div class="btn-row">
            <button id="btn-setup-pin" type="button" class="glass-btn ${hasPin ? '' : 'glass-btn-primary'}">
              🔢 ${hasPin ? 'Modifier le code PIN' : 'Définir un code PIN'}
            </button>
            ${
              hasPin
                ? `<button id="btn-disable-pin" type="button" class="glass-btn glass-btn-danger">Supprimer le code PIN</button>`
                : ''
            }
          </div>
        </div>

        ${
          hasPin || bioActive
            ? `<div class="glass-card settings-subcard">
                <div class="field-row">
                  <div>
                    <strong style="font-size:13.5px;">Verrouillage de l'application</strong>
                    <p class="settings-desc" style="margin-top:2px;">Verrouillez immédiatement Babel Echo pour protéger vos rendez-vous et contacts.</p>
                  </div>
                  <button id="btn-test-lock" type="button" class="glass-btn">🔒 Verrouiller maintenant</button>
                </div>
              </div>`
            : ''
        }
      </section>
    `;
  } else {
    const session = getGoogleSession();
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    body = `
      <section class="settings-screen">
        <div class="panel-header">
          <div class="panel-header-top">
            <h2 class="panel-title">ℹ ${escapeHtml(t('settingsAboutTitle'))}</h2>
            ${isMobileViewport() ? '' : '<button id="btn-copy-diag" type="button" class="glass-btn glass-btn-sm">📋 Copier diagnostic</button>'}
          </div>
          <p class="panel-sub">${escapeHtml(t('settingsAboutSub'))}</p>
        </div>

        <div class="glass-card settings-subcard" style="gap:0;">
          <div class="info-row"><span class="info-key">Application</span><span class="info-val">${APP_CONFIG.appName} v${APP_CONFIG.appVersion}</span></div>
          <div class="info-row"><span class="info-key">Mode d'exécution</span><span class="info-val">${isStandalone ? 'Application installée' : 'Navigateur web'}</span></div>
          <div class="info-row"><span class="info-key">Plateforme</span><span class="info-val">${/Android/i.test(navigator.userAgent) ? 'Android' : /Windows/i.test(navigator.userAgent) ? 'Windows' : 'Autre'}</span></div>
          <div class="info-row"><span class="info-key">Compte Google</span><span class="info-val">${session.connected ? escapeHtml(session.email || 'Connecté') : 'Non connecté'}</span></div>
          <div class="info-row"><span class="info-key">Sélecteur de contacts Android</span><span class="info-val">${isContactPickerSupported() ? 'Disponible ✓' : 'Import .vcf (ordinateur)'}</span></div>
          <div class="info-row"><span class="info-key">Déverrouillage biométrique</span><span class="info-val">${isWebAuthnSupported() ? 'Disponible ✓' : 'Indisponible'}</span></div>
          <div class="info-row"><span class="info-key">Mode hors-ligne</span><span class="info-val">${'serviceWorker' in navigator ? 'Pris en charge ✓' : 'Non pris en charge'}</span></div>
        </div>
      </section>
    `;
  }

  return body;
}

/* -------------------- Clearable Inputs (✕ inside text/search/tel/email/url inputs) -------------------- */

const CLEARABLE_INPUT_TYPES = new Set(['text', 'search', 'tel', 'email', 'url']);

function enhanceClearableInputs(root = document) {
  if (!root) return;
  const inputs = root.querySelectorAll('input.glass-input');
  inputs.forEach((inp) => {
    const type = (inp.getAttribute('type') || 'text').toLowerCase();
    if (!CLEARABLE_INPUT_TYPES.has(type) || inp.disabled || inp.readOnly || inp.dataset.noClear === '1') return;
    if (inp.parentElement?.classList.contains('clearable-input-wrap')) {
      inp.parentElement.classList.toggle('has-value', inp.value.length > 0);
      return;
    }

    const wrap = document.createElement('span');
    wrap.className = 'clearable-input-wrap';
    if (inp.classList.contains('search-input')) {
      wrap.classList.add('is-search-wrap');
    }
    if (inp.style.flex) {
      wrap.style.flex = inp.style.flex;
      inp.style.flex = '';
    }
    if (inp.style.maxWidth) {
      wrap.style.maxWidth = inp.style.maxWidth;
      inp.style.maxWidth = '';
    }

    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'input-clear-btn';
    clearBtn.setAttribute('aria-label', 'Effacer');
    clearBtn.title = 'Effacer';
    clearBtn.tabIndex = -1;
    clearBtn.textContent = '✕';
    wrap.appendChild(clearBtn);

    const sync = () => wrap.classList.toggle('has-value', inp.value.length > 0);
    sync();

    inp.addEventListener('input', sync);
    inp.addEventListener('change', sync);

    clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
    clearBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!inp.value) return;
      inp.value = '';
      sync();
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.focus();
    });
  });
}

/* -------------------- Browser / Device Back Navigation History -------------------- */

const navHistory = {
  initialized: false,
  lastRouteKey: null,
  modalPushed: false,
  mobNavPushed: false,
  applyingPopState: false,
  ignoreNextPopCount: 0
};

function getCurrentRouteKey() {
  if (app.nav === 'settings') return `settings:${app.settingsTab || 'google'}`;
  if (app.nav === 'templates' && app.templateViewMode !== 'list') {
    return `templates:${app.templateViewMode}:${app.templateDraft?.id || 'new'}`;
  }
  return app.nav || 'relances';
}

function buildRouteHistoryState(type = 'route') {
  return {
    babelEcho: true,
    type,
    nav: app.nav || 'relances',
    settingsTab: app.settingsTab || 'google',
    templateViewMode: app.nav === 'templates' ? app.templateViewMode || 'list' : 'list',
    templateId: app.nav === 'templates' && app.templateViewMode === 'edit' ? app.templateDraft?.id || app.activeTemplateId || null : null
  };
}

function syncBrowserHistory() {
  if (navHistory.applyingPopState || typeof window === 'undefined' || !window.history) return;

  const routeKey = getCurrentRouteKey();
  const isMobMenuOpen = isMobileViewport() && app.openDropdown === 'mobnav';

  if (!navHistory.initialized) {
    navHistory.initialized = true;
    navHistory.lastRouteKey = routeKey;
    try {
      window.history.replaceState(buildRouteHistoryState('route'), '');
    } catch {}
    return;
  }

  if (routeKey !== navHistory.lastRouteKey) {
    navHistory.lastRouteKey = routeKey;
    try {
      if (navHistory.mobNavPushed && !isMobMenuOpen) {
        navHistory.mobNavPushed = false;
        window.history.replaceState(buildRouteHistoryState('route'), '');
      } else {
        window.history.pushState(buildRouteHistoryState('route'), '');
      }
    } catch {}
    return;
  }

  if (isMobMenuOpen && !navHistory.mobNavPushed) {
    navHistory.mobNavPushed = true;
    try {
      window.history.pushState(buildRouteHistoryState('mobnav'), '');
    } catch {
      navHistory.mobNavPushed = false;
    }
    return;
  }

  if (!isMobMenuOpen && navHistory.mobNavPushed) {
    navHistory.mobNavPushed = false;
    navHistory.ignoreNextPopCount += 1;
    try {
      window.history.back();
    } catch {
      navHistory.ignoreNextPopCount = Math.max(0, navHistory.ignoreNextPopCount - 1);
    }
  }
}

/* -------------------- Modals -------------------- */

let activeModalOnClose = null;
let activeModalCloseOnBackdrop = true;

function openModal(html, { wide = false, cloud = false, fullMap = false, closeOnBackdrop = !fullMap, onClose = null } = {}) {
  if (typeof activeModalOnClose === 'function') {
    const prevCleanup = activeModalOnClose;
    activeModalOnClose = null;
    try { prevCleanup(); } catch {}
  }
  activeModalOnClose = typeof onClose === 'function' ? onClose : null;
  activeModalCloseOnBackdrop = Boolean(closeOnBackdrop);
  const backdrop = $('#modal-backdrop');
  const wasHidden = backdrop.classList.contains('hidden');
  const card = $('#modal-card');
  backdrop.classList.toggle('modal-backdrop-map', Boolean(fullMap));
  card.classList.toggle('modal-card-wide', Boolean(wide));
  card.classList.toggle('modal-card-cloud', Boolean(cloud));
  card.classList.toggle('modal-card-map', Boolean(fullMap));
  card.innerHTML = html;
  backdrop.classList.remove('hidden');
  enhanceClearableInputs(card);
  if (wasHidden && !navHistory.modalPushed && !navHistory.applyingPopState && window.history) {
    navHistory.modalPushed = true;
    try {
      window.history.pushState(buildRouteHistoryState('modal'), '');
    } catch {
      navHistory.modalPushed = false;
    }
  }
}

function closeModal({ fromPopState = false } = {}) {
  if (app.modalLocked) return;
  if (typeof activeModalOnClose === 'function') {
    const cleanup = activeModalOnClose;
    activeModalOnClose = null;
    try { cleanup(); } catch {}
  }
  closeAddressAutocomplete();
  const backdrop = $('#modal-backdrop');
  backdrop.classList.add('hidden');
  backdrop.classList.remove('modal-backdrop-map');
  const card = $('#modal-card');
  card.classList.remove('modal-card-wide', 'modal-card-cloud', 'modal-card-map');
  card.innerHTML = '';
  if (navHistory.modalPushed) {
    navHistory.modalPushed = false;
    if (!fromPopState && window.history) {
      navHistory.ignoreNextPopCount += 1;
      try {
        window.history.back();
      } catch {
        navHistory.ignoreNextPopCount = Math.max(0, navHistory.ignoreNextPopCount - 1);
      }
    }
  }
}

function openAddressMapModal({ initialAddress = '', onValidate } = {}) {
  if (!navigator.onLine) {
    showToast('Connexion Internet requise pour afficher la carte.');
    return;
  }

  let picker = null;
  let selectedItem = null;
  let closed = false;

  const html = `
    <div class="map-modal-head">
      <div>
        <h3 style="margin:0;font-size:16px;">🗺️ Choisir une adresse sur la carte</h3>
        <p style="margin:2px 0 0;font-size:12px;color:var(--text-dim);">
          Cliquez sur la carte ou déplacez le repère pour sélectionner l'adresse exacte.
        </p>
      </div>
      <button id="btn-map-close" type="button" class="glass-btn glass-btn-sm" aria-label="Fermer">✕</button>
    </div>

    <div class="map-search-row">
      <input id="inp-map-search" type="text" class="glass-input" value="${escapeHtml(initialAddress)}" placeholder="Rechercher une ville, une rue ou un lieu…" />
      <button id="btn-map-locate" type="button" class="glass-btn" title="Centrer sur ma position actuelle">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3"/>
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
          <circle cx="12" cy="12" r="7"/>
        </svg>
        <span class="hide-mobile">Ma position</span>
      </button>
    </div>

    <div class="map-canvas-wrap">
      <div id="be-address-map" class="map-canvas"></div>
      <div id="map-loading-overlay" class="map-loading-overlay">Chargement de la carte…</div>
      <div id="map-hint-pill" class="map-hint-pill hidden">Cliquez sur la carte pour placer le repère</div>
    </div>

    <div class="map-modal-footer">
      <div class="map-selected-preview">
        <div class="map-selected-label" id="map-selected-text">Cliquez sur la carte pour sélectionner une adresse</div>
        <div class="map-selected-meta" id="map-selected-meta"></div>
      </div>
      <div class="map-modal-actions">
        <button id="btn-map-cancel" type="button" class="glass-btn">Annuler</button>
        <button id="btn-map-validate" type="button" class="glass-btn glass-btn-primary" disabled>✓ Valider</button>
      </div>
    </div>
  `;

  openModal(html, {
    fullMap: true,
    onClose: () => {
      closed = true;
      if (picker) {
        picker.destroy();
        picker = null;
      }
    }
  });

  const mapEl = $('#be-address-map');
  const loadingOverlay = $('#map-loading-overlay');
  const hintPill = $('#map-hint-pill');
  const selectedTextEl = $('#map-selected-text');
  const selectedMetaEl = $('#map-selected-meta');
  const validateBtn = $('#btn-map-validate');
  const searchInp = $('#inp-map-search');
  const locateBtn = $('#btn-map-locate');

  const updateSelectionUi = (item) => {
    selectedItem = item;
    if (!item || !item.label) {
      if (selectedTextEl) selectedTextEl.textContent = 'Cliquez sur la carte pour sélectionner une adresse';
      if (selectedMetaEl) selectedMetaEl.textContent = '';
      if (validateBtn) validateBtn.disabled = true;
      return;
    }
    if (hintPill) hintPill.classList.add('hidden');
    if (selectedTextEl) selectedTextEl.textContent = `📍 ${item.label}`;
    if (selectedMetaEl) {
      const parts = [item.context, item.source ? `Source : ${item.source}` : ''].filter(Boolean);
      selectedMetaEl.textContent = parts.join(' · ');
    }
    if (validateBtn) validateBtn.disabled = false;
  };

  $('#btn-map-close').onclick = () => closeModal();
  $('#btn-map-cancel').onclick = () => closeModal();
  validateBtn.onclick = () => {
    if (!selectedItem?.label) return;
    const chosen = { ...selectedItem };
    closeModal();
    if (typeof onValidate === 'function') onValidate(chosen);
  };

  if (searchInp) {
    attachAddressAutocomplete(searchInp, {
      onSelect: (item) => {
        if (picker && Number.isFinite(item.lat) && Number.isFinite(item.lon)) {
          picker.focusCoordinates(item.lat, item.lon, { zoom: 16, prefilled: item });
        } else if (picker && item.label) {
          picker.focusAddress(item.label);
        }
      }
    });
    searchInp.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      if (document.querySelector('.addr-suggest-menu')) return;
      e.preventDefault();
      const q = searchInp.value.trim();
      if (!q || !picker) return;
      const ok = await picker.focusAddress(q);
      if (!ok) showToast('Adresse introuvable sur la carte.');
    });
  }

  if (locateBtn) {
    locateBtn.onclick = async () => {
      if (!picker) return;
      locateBtn.disabled = true;
      try {
        await picker.locateMe();
      } catch (err) {
        showToast(err?.message || 'Position actuelle indisponible.');
      } finally {
        if (!closed) locateBtn.disabled = false;
      }
    };
  }

  mountAddressMapPicker({
    containerEl: mapEl,
    initialAddress,
    onLoadingChange: (isLoading) => {
      if (closed) return;
      if (isLoading && selectedTextEl) {
        selectedTextEl.textContent = 'Recherche de l’adresse…';
        if (selectedMetaEl) selectedMetaEl.textContent = '';
      }
    },
    onSelectionChange: (item) => {
      if (closed) return;
      updateSelectionUi(item);
    }
  })
    .then((ctrl) => {
      if (closed) {
        ctrl.destroy();
        return;
      }
      picker = ctrl;
      if (loadingOverlay) loadingOverlay.classList.add('hidden');
      if (!selectedItem && hintPill) hintPill.classList.remove('hidden');
    })
    .catch((err) => {
      if (closed) return;
      if (loadingOverlay) {
        loadingOverlay.textContent = `Impossible de charger la carte (${err?.message || 'erreur réseau'}).`;
      }
    });
}

function openCountryCodeModal(initialSearch = '') {
  const norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const renderContent = (searchVal = '', focusSearch = false, scrollToSelected = false) => {
    const q = norm(searchVal.trim());
    const qDigits = q.replace(/^\+/, '');
    const cur = findCountryDial(app.settings.defaultCountryCode, app.settings.defaultCountryIso);

    const matches = (c) => {
      if (!q) return true;
      return (
        norm(c.name).includes(q) ||
        norm(c.iso).includes(q) ||
        c.dial.includes(q) ||
        c.dial.replace(/^\+/, '').includes(qDigits)
      );
    };

    const allSorted = [...COUNTRY_DIAL_CODES]
      .filter(matches)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));

    const renderRow = (c) => {
      const isAct = c.iso === cur.iso && c.dial === cur.dial;
      return `
        <button type="button" class="google-group-row ${isAct ? 'is-selected' : ''}" data-pick-cc-iso="${escapeHtml(c.iso)}" data-pick-cc-dial="${escapeHtml(c.dial)}">
          <span class="cc-row-left">
            <span class="cc-iso-pill mono">${escapeHtml(c.iso)}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(c.name)}</span>
          </span>
          <span class="cc-row-right">
            <span class="mono" style="font-size:12.5px;font-weight:600;opacity:0.92;">${escapeHtml(c.dial)}</span>
            <span class="gg-check">${isAct ? '✓' : ''}</span>
          </span>
        </button>
      `;
    };

    const html = `
      <div class="modal-header">
        <div>
          <h3 style="margin:0;font-size:16px;">📞 Indicatif pays par défaut</h3>
          <p style="margin:3px 0 0;font-size:12px;color:var(--text-dim);">Sélectionnez le pays utilisé par défaut pour les numéros locaux.</p>
        </div>
        <button id="btn-cc-close" type="button" class="glass-btn glass-btn-sm" aria-label="Fermer">✕</button>
      </div>

      <input id="inp-cc-search" type="search" class="glass-input" value="${escapeHtml(searchVal)}" placeholder="Rechercher un pays ou un indicatif (ex. France, +33)…" />

      <div class="cc-modal-list">
        ${
          allSorted.length
            ? allSorted.map(renderRow).join('')
            : `<div style="padding:18px;text-align:center;font-size:12.5px;color:var(--text-dim);">Aucun pays ne correspond à « ${escapeHtml(searchVal)} ».</div>`
        }
      </div>

      <div class="btn-row" style="justify-content:flex-end;">
        <button id="btn-cc-cancel" type="button" class="glass-btn">Fermer</button>
      </div>
    `;

    openModal(html);

    $('#btn-cc-close').onclick = () => closeModal();
    $('#btn-cc-cancel').onclick = () => closeModal();

    const sInp = $('#inp-cc-search');
    if (sInp && focusSearch) {
      sInp.focus();
      sInp.setSelectionRange(sInp.value.length, sInp.value.length);
    }
    if (sInp) {
      sInp.oninput = (e) => renderContent(e.target.value, true, false);
    }

    if (scrollToSelected) {
      requestAnimationFrame(() => {
        const listEl = document.querySelector('.cc-modal-list');
        const activeRow = listEl?.querySelector('.google-group-row.is-selected');
        if (listEl && activeRow) {
          listEl.scrollTop = Math.max(
            0,
            activeRow.offsetTop - listEl.offsetTop - (listEl.clientHeight - activeRow.offsetHeight) / 2
          );
        }
      });
    }

    $$('[data-pick-cc-iso]').forEach((b) => {
      b.onclick = async () => {
        const iso = b.dataset.pickCcIso;
        const dial = b.dataset.pickCcDial;
        const picked = COUNTRY_DIAL_CODES.find((c) => c.iso === iso);
        app.settings.defaultCountryCode = dial;
        app.settings.defaultCountryIso = iso;
        await saveSettings({ pushCloud: true });
        closeModal();
        showToast(`Indicatif défini : ${picked ? `${picked.name} (${dial})` : dial} ✓`);
        renderApp();
      };
    });
  };

  renderContent(initialSearch, !isMobileViewport(), true);
}

function openConfirmDeleteTagModal(target) {
  if (!target) return;
  const icon = getCustomTagIcon(target);
  const chipCls = getCustomTagChipClass(target);
  const html = `
    <div class="modal-header">
      <div>
        <h3 style="margin:0;font-size:16px;">🗑 Supprimer ce tag ?</h3>
        <p style="margin:3px 0 0;font-size:12px;color:var(--text-dim);">Cette action supprimera définitivement le tag de votre liste.</p>
      </div>
      <button id="btn-dt-close" type="button" class="glass-btn glass-btn-sm" aria-label="Fermer">✕</button>
    </div>
    <div class="glass-card" style="padding:12px;display:flex;flex-direction:column;gap:6px;">
      <div>
        <span class="tag-chip ${chipCls}" style="cursor:default;">${icon} ${escapeHtml(target.label || target.tag)}</span>
      </div>
      ${target.value ? `<div style="font-size:12px;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(target.value)}</div>` : ''}
    </div>
    <div class="btn-row" style="justify-content:flex-end;">
      <button id="btn-dt-cancel" type="button" class="glass-btn">Annuler</button>
      <button id="btn-dt-confirm" type="button" class="glass-btn glass-btn-danger">🗑 Supprimer</button>
    </div>
  `;
  openModal(html);
  $('#btn-dt-close').onclick = () => closeModal();
  $('#btn-dt-cancel').onclick = () => closeModal();
  $('#btn-dt-confirm').onclick = async () => {
    const remaining = getNormalizedCustomTags(app.settings).filter((x) => x.id !== target.id);
    app.settings.customTags = remaining;
    await saveSettings({ pushCloud: true });
    closeModal();
    showToast(`Tag « ${target.label} » supprimé ✓`);
    renderApp();
  };
}

function openNewTagModal(draftInit = null) {
  const initType =
    app.tagFilterType === 'signature'
      ? 'signature'
      : app.tagFilterType === 'other'
        ? 'other'
        : 'address';
  const draft = draftInit
    ? { ...draftInit, weekdays: Array.isArray(draftInit.weekdays) ? [...draftInit.weekdays] : [] }
    : { type: initType, label: '', value: '', weekdays: [] };

  const renderCreateTagModal = () => {
    const isAddr = draft.type === 'address';
    const isSig = draft.type === 'signature';
    const valLabel = isAddr ? 'Adresse complète' : isSig ? 'Signature' : 'Valeur';
    const namePlaceholder = isAddr
      ? 'Ex : Cabinet Lyon'
      : isSig
        ? 'Ex : Signature formelle'
        : 'Ex : Lien visio';
    const valPlaceholder = isSig
      ? 'Ex : Dr Patrice Dardoize'
      : "Ex : https://visio... ou code interphone B12";

    const html = `
      <div class="modal-header">
        <div>
          <h3 style="margin:0;font-size:16px;">✨ Nouveau tag</h3>
          <p style="margin:3px 0 0;font-size:12px;color:var(--text-dim);">Choisissez le type de tag puis renseignez son nom et sa valeur.</p>
        </div>
        <button id="btn-nt-close" type="button" class="glass-btn glass-btn-sm" aria-label="Fermer">✕</button>
      </div>

      <form id="form-new-tag" style="display:flex;flex-direction:column;gap:14px;">
        <div class="field-col">
          <span class="field-label" style="margin:0;">Type de tag</span>
          <div class="tag-type-grid">
            <button type="button" data-nt-type="address" class="tag-type-choice ${isAddr ? 'is-active-addr' : ''}">
              <span class="tag-type-title">📍 Adresse</span>
              <span class="tag-type-sub">Lieu / cabinet</span>
            </button>
            <button type="button" data-nt-type="signature" class="tag-type-choice ${isSig ? 'is-active-sig' : ''}">
              <span class="tag-type-title">✍️ Signature</span>
              <span class="tag-type-sub">Nom ou formule</span>
            </button>
            <button type="button" data-nt-type="other" class="tag-type-choice ${!isAddr && !isSig ? 'is-active-other' : ''}">
              <span class="tag-type-title">🏷️ Autre</span>
              <span class="tag-type-sub">Lien, code, infos…</span>
            </button>
          </div>
        </div>

        <label class="field-col">
          <span class="field-label" style="margin:0;">Nom du tag</span>
          <input id="inp-nt-label" type="text" required class="glass-input" value="${escapeHtml(draft.label)}" placeholder="${escapeHtml(namePlaceholder)}" />
        </label>

        <label class="field-col">
          <span class="field-label" style="margin:0;">${escapeHtml(valLabel)}</span>
          ${
            isAddr
              ? `<div class="addr-value-row">
                  <input id="inp-nt-value" type="text" class="glass-input" value="${escapeHtml(draft.value)}" placeholder="Ex : 14 rue des Lilas, 69003 Lyon" />
                  <button id="btn-nt-map" type="button" class="glass-btn addr-map-btn" title="Choisir sur la carte">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/>
                      <line x1="8" y1="2" x2="8" y2="18"/>
                      <line x1="16" y1="6" x2="16" y2="22"/>
                    </svg>
                    <span>Carte</span>
                  </button>
                </div>`
              : `<input id="inp-nt-value" type="text" class="glass-input" value="${escapeHtml(draft.value)}" placeholder="${escapeHtml(valPlaceholder)}" />`
          }
        </label>

        ${
          isAddr
            ? (() => {
                const openDays = getOpenWeekdays();
                const assignedSummary = formatOpenWeekdaysSummary(draft.weekdays);
                return `
                  <div class="field-col" style="gap:6px;">
                    <div class="addr-days-head">
                      <span class="field-label" style="margin:0;">Jours de rendez-vous associés (optionnel)</span>
                      <span style="color:var(--text-dim);">${assignedSummary ? escapeHtml(assignedSummary) : 'Aucun'}</span>
                    </div>
                    <div class="addr-days-grid" style="--addr-cols:${openDays.length};" role="group" aria-label="Jours associés à cette adresse">
                      ${openDays
                        .map((w) => {
                          const isAssigned = draft.weekdays.includes(w.id);
                          const otherOwner = !isAssigned ? getAddressOwnerForWeekday(w.id) : null;
                          const title = otherOwner
                            ? `Actuellement sur « ${otherOwner.label || otherOwner.tag} » — cliquer pour réattribuer`
                            : w.label;
                          return `
                            <button
                              type="button"
                              data-nt-day="${w.id}"
                              aria-pressed="${isAssigned ? 'true' : 'false'}"
                              title="${escapeHtml(title)}"
                              class="addr-day-btn ${isAssigned ? 'is-assigned' : otherOwner ? 'is-other-assigned' : ''}"
                            >${w.short}</button>`;
                        })
                        .join('')}
                    </div>
                  </div>`;
              })()
            : ''
        }

        <div class="btn-row" style="justify-content:flex-end;">
          <button id="btn-nt-cancel" type="button" class="glass-btn">Annuler</button>
          <button type="submit" class="glass-btn glass-btn-primary">✓ Créer le tag</button>
        </div>
      </form>
    `;

    openModal(html);

    const syncDraft = () => {
      draft.label = $('#inp-nt-label')?.value || '';
      draft.value = $('#inp-nt-value')?.value || '';
    };

    $('#btn-nt-close').onclick = () => closeModal();
    $('#btn-nt-cancel').onclick = () => closeModal();

    $$('[data-nt-type]').forEach((b) => {
      b.onclick = () => {
        syncDraft();
        draft.type = b.dataset.ntType;
        renderCreateTagModal();
      };
    });

    $$('[data-nt-day]').forEach((b) => {
      b.onclick = () => {
        syncDraft();
        const dow = Number(b.dataset.ntDay);
        const idx = draft.weekdays.indexOf(dow);
        if (idx >= 0) draft.weekdays.splice(idx, 1);
        else draft.weekdays.push(dow);
        renderCreateTagModal();
      };
    });

    const valInp = $('#inp-nt-value');
    if (isAddr && valInp) {
      attachAddressAutocomplete(valInp, {
        onSelect: (item) => {
          const lblInp = $('#inp-nt-label');
          if (lblInp && !lblInp.value.trim() && item.city) {
            lblInp.value = item.city;
            lblInp.parentElement?.classList.toggle('has-value', lblInp.value.length > 0);
          }
        }
      });
    }

    const mapBtn = $('#btn-nt-map');
    if (mapBtn) {
      mapBtn.onclick = () => {
        syncDraft();
        openAddressMapModal({
          initialAddress: draft.value.trim(),
          onValidate: (chosen) => {
            draft.value = chosen.label || '';
            if (!draft.label.trim() && chosen.city) draft.label = chosen.city;
            openNewTagModal(draft);
          }
        });
      };
    }

    $('#form-new-tag').onsubmit = async (e) => {
      e.preventDefault();
      syncDraft();
      const cleanLabel = draft.label.trim();
      if (!cleanLabel) return;
      const existing = getNormalizedCustomTags(app.settings);
      const used = new Set(existing.map((x) => x.tag));
      const fallback = draft.type === 'address' ? 'adresse' : draft.type === 'signature' ? 'signature' : 'tag';
      const rawSlug = sanitizeCustomTagName(cleanLabel, fallback, draft.type);
      const prefix =
        draft.type === 'address' && !rawSlug.startsWith('adresse')
          ? `adresse_${rawSlug}`
          : draft.type === 'signature' && !rawSlug.startsWith('signature')
            ? `signature_${rawSlug}`
            : rawSlug;
      let slug = prefix;
      let suffix = 2;
      while (used.has(slug)) slug = `${prefix}_${suffix++}`;
      const cleanWeekdays =
        draft.type === 'address'
          ? draft.weekdays.filter((d) => !isWeekdayClosed(d))
          : [];
      if (draft.type === 'address' && cleanWeekdays.length) {
        existing.forEach((item) => {
          if (item.type === 'address' && Array.isArray(item.weekdays)) {
            item.weekdays = item.weekdays.filter((d) => !cleanWeekdays.includes(d));
          }
        });
      }
      existing.push({
        id: `${draft.type}_${Date.now()}`,
        type: draft.type,
        tag: slug,
        label: cleanLabel,
        value: draft.value.trim(),
        isDefault: false,
        ...(draft.type === 'address' ? { weekdays: cleanWeekdays } : {})
      });
      app.settings.customTags = existing;
      if (app.tagFilterType !== 'all' && app.tagFilterType !== draft.type) {
        app.tagFilterType = 'all';
      }
      await saveSettings({ pushCloud: true });
      closeModal();
      showToast(`Tag « ${cleanLabel} » créé ✓`);
      renderApp();
    };
  };

  renderCreateTagModal();
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function openGoogleGroupsModal(initialSearch = '') {
  const allGroups = app.store.googleContactGroupsCache || [];
  if (!allGroups.length) {
    showToast('Aucun groupe de contacts Google synchronisé pour le moment.');
    return;
  }
  const allGoogleRaw = app.store.googleContactsCache || [];

  const renderModal = (q = '', preserveFocus = false, scrollTop = 0) => {
    const selectedIds = getEffectiveSelectedGoogleGroupIds();
    const selectedSet = new Set(selectedIds);
    const keptCnt = filterGoogleContactsBySelectedGroups(allGoogleRaw).length;
    const normQ = normalizeText(q);
    const visibleGroups = normQ
      ? allGroups.filter((g) => normalizeText(g.name).includes(normQ))
      : allGroups;

    openModal(`
      <div class="modal-header">
        <div>
          <h3 class="modal-title">🔵 Groupes de contacts Google</h3>
          <p class="modal-sub">Choisissez les groupes Google à conserver dans Babel Echo.</p>
        </div>
        <button type="button" class="icon-btn" id="btn-modal-close">✕</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
        <span class="state-badge">${selectedSet.size} / ${allGroups.length} groupes · ${keptCnt} contact${keptCnt > 1 ? 's' : ''}</span>
        <input id="inp-gg-search" type="search" class="glass-input" style="flex:1;min-width:160px;max-width:230px;padding:6px 10px;font-size:12.5px;" value="${escapeHtml(q)}" placeholder="Rechercher un groupe…" />
      </div>

      <div id="gg-modal-list" class="google-group-list" role="group" aria-label="Groupes de contacts Google à conserver">
        ${
          visibleGroups.length
            ? visibleGroups
                .map((g) => {
                  const checked = selectedSet.has(g.id);
                  const gCnt = allGoogleRaw.filter((c) => Array.isArray(c.groupIds) && c.groupIds.includes(g.id)).length;
                  return `
                    <button type="button" data-modal-toggle-gg="${escapeHtml(g.id)}" aria-pressed="${checked ? 'true' : 'false'}" class="google-group-row ${checked ? 'is-selected' : ''}">
                      <span style="display:flex;align-items:center;gap:9px;min-width:0;">
                        <span class="gg-check">${checked ? '✓' : ''}</span>
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">🏷 ${escapeHtml(g.name)}</span>
                      </span>
                      <span class="gg-count">${gCnt} contact${gCnt > 1 ? 's' : ''}</span>
                    </button>`;
                })
                .join('')
            : `<div style="padding:18px;text-align:center;font-size:12.5px;color:var(--text-muted);">Aucun groupe trouvé pour « ${escapeHtml(q)} ».</div>`
        }
      </div>

      ${
        selectedSet.size === 0
          ? `<div style="margin-top:10px;padding:9px 11px;border-radius:11px;border:1px solid rgba(251,191,36,0.48);background:rgba(251,191,36,0.14);font-size:12px;">⚠ Aucun groupe sélectionné : aucun contact Google ne sera conservé dans l’application.</div>`
          : ''
      }

      <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--glass-border);display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <span style="font-size:11.5px;color:var(--text-dim);">Seuls les contacts appartenant aux groupes cochés sont conservés.</span>
        <button type="button" id="btn-gg-done" class="glass-btn glass-btn-sm glass-btn-primary" style="flex-shrink:0;">Fermer</button>
      </div>
    `);

    const listEl = $('#gg-modal-list');
    if (listEl && scrollTop) listEl.scrollTop = scrollTop;

    $('#btn-modal-close').onclick = closeModal;
    $('#btn-gg-done').onclick = closeModal;

    const inp = $('#inp-gg-search');
    if (inp) {
      if (preserveFocus) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
      inp.oninput = (e) => renderModal(e.target.value, true, 0);
    }

    $$('[data-modal-toggle-gg]').forEach((btn) => {
      btn.onclick = async () => {
        const gid = btn.dataset.modalToggleGg;
        const cur = new Set(getEffectiveSelectedGoogleGroupIds());
        if (cur.has(gid)) cur.delete(gid);
        else cur.add(gid);
        app.settings.selectedGoogleGroupIds = allGroups.map((g) => g.id).filter((id) => cur.has(id));
        if (app.contactGoogleGroupFilter !== 'all' && !cur.has(app.contactGoogleGroupFilter)) {
          app.contactGoogleGroupFilter = 'all';
        }
        const curScroll = listEl ? listEl.scrollTop : 0;
        const curQ = inp ? inp.value : '';
        await saveSettings({ pushCloud: true });
        renderApp();
        renderModal(curQ, false, curScroll);
      };
    });
  };

  renderModal(initialSearch, false, 0);
}

function openCloudTransferModal(mode) {
  const prov = getActiveCloudProvider();
  if (!prov || !prov.supportsAutoSave || !prov.isConnected()) {
    showToast('Connectez d’abord un stockage en ligne dans Stockage & Sauvegarde.');
    return;
  }

  const isBackup = mode === 'backup';
  const providerName = prov.name;
  const folderHint = prov.id === 'oneDrive' ? 'espace privé OneDrive' : 'espace privé Google Drive';
  const appContactsCount = (app.store.appContacts || []).length;
  const phoneContactsCount = (app.store.phoneContacts || []).length;
  const tplCount = (app.store.templates || []).length;
  const addrCount = getNormalizedAddressTags(app.settings).length;
  const linksCount = Object.keys(app.store.eventContactLinks || {}).length;
  const statesCount = Object.keys(app.store.reminderStates || {}).length;

  const steps = isBackup
    ? [
        {
          icon: '👥',
          title: 'Répertoires locaux (Babel Echo & Téléphone)',
          detail: `${appContactsCount} contacts Babel Echo et ${phoneContactsCount} contacts téléphone importés`,
          activeTxt: 'Collecte…',
          doneTxt: 'Préparés'
        },
        {
          icon: '📝',
          title: "Modèles de SMS, signature & tags d'adresse",
          detail: `${tplCount} modèles de relance · ${addrCount} tags d'adresse · signature « ${app.settings.signature || '—'} »`,
          activeTxt: 'Préparation…',
          doneTxt: 'Préparés'
        },
        {
          icon: '💬',
          title: 'Statuts des relances & associations RDV ↔ contact',
          detail: `${statesCount} statuts suivis et ${linksCount} associations manuelles contact ↔ RDV`,
          activeTxt: 'Collecte…',
          doneTxt: 'Préparés'
        },
        {
          icon: '⚙️',
          title: 'Paramètres partagés Windows ⇄ Android',
          detail: 'Source du calendrier, priorité des répertoires, apparence, teinte et période de référence',
          activeTxt: 'Préparation…',
          doneTxt: 'Préparés'
        },
        {
          icon: '☁️',
          title: `Envoi vers ${providerName}`,
          detail: `Enregistrement sécurisé de votre sauvegarde dans votre ${folderHint}`,
          activeTxt: 'Envoi…',
          doneTxt: 'Enregistré'
        }
      ]
    : [
        {
          icon: '☁️',
          title: `Lecture depuis ${providerName}`,
          detail: `Récupération de la dernière sauvegarde depuis votre ${folderHint}`,
          activeTxt: 'Lecture…',
          doneTxt: 'Téléchargée'
        },
        {
          icon: '👥',
          title: 'Fusion des répertoires locaux',
          detail: `Fusion des contacts Babel Echo (${appContactsCount} locaux) et Téléphone (${phoneContactsCount} locaux) sans doublon`,
          activeTxt: 'Fusion…',
          doneTxt: 'Fusionnés'
        },
        {
          icon: '📝',
          title: "Fusion des modèles de SMS & tags d'adresse",
          detail: `Conservation de la version la plus récente (${tplCount} modèles · ${addrCount} tags d'adresse)`,
          activeTxt: 'Fusion…',
          doneTxt: 'À jour'
        },
        {
          icon: '💬',
          title: 'Fusion des statuts de relances & liens contact',
          detail: 'Récupération des états Prêt (Android) / Envoyé et des associations manuelles',
          activeTxt: 'Fusion…',
          doneTxt: 'Fusionnés'
        },
        {
          icon: '⚙️',
          title: 'Application des paramètres partagés & enregistrement local',
          detail: 'Mise à jour de vos préférences (calendrier, répertoires, apparence) sur cet appareil',
          activeTxt: 'Application…',
          doneTxt: 'Appliqués'
        }
      ];

  const directionBadge = isBackup
    ? `💻 Appareil  →  ☁️ ${escapeHtml(providerName)}`
    : `☁️ ${escapeHtml(providerName)}  →  💻 Appareil`;

  const scopeNote = isBackup
    ? `Sauvegarde vos données Babel Echo sur ${providerName} (sans toucher à votre calendrier ni à vos contacts Google).`
    : 'Fusionne la sauvegarde en ligne avec vos données locales en gardant les versions les plus récentes.';

  openModal(
    `
    <div class="modal-header" style="gap:10px;">
      <div style="min-width:0;flex:1;">
        <div class="cloud-modal-head-row">
          <h3 class="modal-title" style="font-size:15px;">${isBackup ? `☁️ Sauvegarde sur ${escapeHtml(providerName)}` : `⬇ Restauration depuis ${escapeHtml(providerName)}`}</h3>
          <span class="cloud-dir-pill">${directionBadge}</span>
        </div>
        <p class="cloud-modal-scope">${scopeNote}</p>
      </div>
      <button id="m-cloud-close-x" type="button" class="glass-btn glass-btn-sm" title="Fermer">✕</button>
    </div>

    <div class="cloud-prog-wrap">
      <div class="cloud-prog-head">
        <span id="m-cloud-phase" class="cloud-prog-phase">Prêt — vérifiez les éléments puis démarrez</span>
        <span id="m-cloud-pct" class="cloud-prog-pct mono">0 %</span>
      </div>
      <div id="m-cloud-bar-wrap" class="cloud-prog-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div id="m-cloud-bar" class="cloud-prog-fill"></div>
      </div>
    </div>

    <div class="cloud-steps-list">
      ${steps
        .map(
          (st, idx) => `
        <div id="m-cloud-step-${idx}" class="cloud-step-row" data-cloud-step="${idx}" role="button" tabindex="0" aria-expanded="false" title="Cliquer pour afficher tout le détail">
          <div class="cloud-step-main">
            <span class="cloud-step-ico">${st.icon}</span>
            <div class="cloud-step-copy">
              <div class="cloud-step-title">${escapeHtml(st.title)}</div>
              <div id="m-cloud-det-${idx}" class="cloud-step-detail">${escapeHtml(st.detail)}</div>
            </div>
          </div>
          <span id="m-cloud-st-${idx}" class="cloud-step-status">⏳ En attente</span>
        </div>`
        )
        .join('')}
    </div>

    <div class="cloud-modal-footer">
      <div id="m-cloud-footer-msg" class="cloud-footer-msg">Cliquez sur un cadre pour lire le détail, puis validez avec Démarrer.</div>
      <div class="cloud-footer-actions">
        <button id="m-cloud-secondary-btn" type="button" class="glass-btn glass-btn-sm">Annuler</button>
        <button id="m-cloud-primary-btn" type="button" class="glass-btn glass-btn-primary glass-btn-sm">▶ Démarrer</button>
      </div>
    </div>
  `,
    { cloud: true }
  );

  const card = $('#modal-card');
  const stepRows = Array.from(card.querySelectorAll('[data-cloud-step]'));
  const toggleStepRow = (targetRow) => {
    const willExpand = !targetRow.classList.contains('is-expanded');
    stepRows.forEach((r) => {
      const active = willExpand && r === targetRow;
      r.classList.toggle('is-expanded', active);
      r.setAttribute('aria-expanded', String(active));
    });
  };
  stepRows.forEach((row) => {
    row.onclick = () => toggleStepRow(row);
    row.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleStepRow(row);
      }
    };
  });

  const closeX = $('#m-cloud-close-x');
  const secondaryBtn = $('#m-cloud-secondary-btn');
  const primaryBtn = $('#m-cloud-primary-btn');
  const bar = $('#m-cloud-bar');
  const barWrap = $('#m-cloud-bar-wrap');
  const pctEl = $('#m-cloud-pct');
  const phaseEl = $('#m-cloud-phase');
  const footerEl = $('#m-cloud-footer-msg');

  const setProgress = (pct, label) => {
    if (bar) bar.style.width = `${pct}%`;
    if (barWrap) barWrap.setAttribute('aria-valuenow', String(pct));
    if (pctEl) pctEl.textContent = `${pct} %`;
    if (phaseEl && label) phaseEl.textContent = label;
  };

  const setStepState = (idx, stateName, badgeHtml) => {
    const row = $(`#m-cloud-step-${idx}`);
    const stEl = $(`#m-cloud-st-${idx}`);
    if (row) {
      row.classList.remove('is-pending', 'is-active', 'is-done', 'is-error');
      if (stateName) row.classList.add(stateName);
    }
    if (stEl && badgeHtml !== undefined) stEl.innerHTML = badgeHtml;
  };

  const finishButtons = ({ allowRetry = false, primaryLabel = '✓ Terminer' } = {}) => {
    app.modalLocked = false;
    if (closeX) {
      closeX.disabled = false;
      closeX.title = 'Fermer';
      closeX.onclick = closeModal;
    }
    if (secondaryBtn) {
      if (allowRetry) {
        secondaryBtn.disabled = false;
        secondaryBtn.textContent = '↻ Réessayer';
        secondaryBtn.classList.remove('is-invisible');
        secondaryBtn.onclick = runProcess;
      } else {
        secondaryBtn.disabled = true;
        secondaryBtn.classList.add('is-invisible');
        secondaryBtn.onclick = null;
      }
    }
    if (primaryBtn) {
      primaryBtn.disabled = false;
      primaryBtn.className = 'glass-btn glass-btn-primary glass-btn-sm';
      primaryBtn.textContent = primaryLabel;
      primaryBtn.onclick = closeModal;
    }
  };

  const runProcess = async () => {
    app.modalLocked = true;
    stepRows.forEach((_, idx) => setStepState(idx, 'is-pending', '⏳ En attente'));
    setProgress(0, 'Initialisation…');
    if (footerEl) footerEl.textContent = 'Opération en cours, veuillez patienter…';
    if (closeX) {
      closeX.disabled = true;
      closeX.title = "Disponible à la fin de l'opération";
    }
    if (secondaryBtn) {
      secondaryBtn.disabled = true;
      secondaryBtn.classList.add('is-invisible');
    }
    if (primaryBtn) {
      primaryBtn.disabled = true;
      primaryBtn.className = 'glass-btn glass-btn-sm';
      primaryBtn.textContent = 'En cours…';
      primaryBtn.onclick = null;
    }

    let currentStep = 0;
    const activate = (idx) => {
      currentStep = idx;
      setStepState(idx, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> ${escapeHtml(steps[idx].activeTxt)}`);
      const pct = Math.round(((idx + 0.5) / steps.length) * 100);
      setProgress(pct, `Étape ${idx + 1} / ${steps.length} — ${steps[idx].title}`);
    };
    const complete = (idx, labelOverride) => {
      setStepState(idx, 'is-done', `✓ ${escapeHtml(labelOverride || steps[idx].doneTxt)}`);
    };

    try {
      if (isBackup) {
        app.cloudSaveState = 'saving';
        let payload = null;
        for (let i = 0; i < 4; i++) {
          activate(i);
          if (i === 3) payload = buildDrivePayload();
          await sleepMs(220);
          complete(i);
        }

        activate(4);
        await prov.write(payload || buildDrivePayload());
        complete(4);

        app.cloudSaveState = 'saved';
        app.lastCloudSaveAt = Date.now();
        const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setProgress(100, `✓ Sauvegarde terminée sur ${providerName}`);
        if (footerEl) footerEl.textContent = `Sauvegarde complète enregistrée à ${nowTime} ✓`;
        showToast(`Données enregistrées sur ${providerName} ✓`);
        renderApp();
        finishButtons({ allowRetry: false, primaryLabel: '✓ Terminer' });
      } else {
        activate(0);
        const remote = await prov.read();
        if (!remote) {
          setStepState(0, 'is-error', '○ Vide');
          setProgress(20, `Aucune sauvegarde trouvée sur ${providerName}`);
          if (footerEl) footerEl.textContent = `Aucun fichier de sauvegarde trouvé sur ${providerName}.`;
          showToast(`Aucune sauvegarde trouvée sur ${providerName}`);
          finishButtons({ allowRetry: true, primaryLabel: 'Fermer' });
          return;
        }
        complete(0);

        const merged = mergeSyncedPayloads(buildDrivePayload(), remote);

        activate(1);
        const det1 = $('#m-cloud-det-1');
        if (det1) {
          det1.textContent = `${(merged.appContacts || []).length} contacts Babel Echo et ${(merged.phoneContacts || []).length} contacts téléphone après fusion`;
        }
        await sleepMs(220);
        complete(1);

        activate(2);
        const det2 = $('#m-cloud-det-2');
        if (det2) {
          const mAddr = merged.sharedPrefs?.addressTags?.length || addrCount;
          det2.textContent = `${(merged.templates || []).length} modèles de SMS · ${mAddr} tags d'adresse conservés`;
        }
        await sleepMs(220);
        complete(2);

        activate(3);
        const det3 = $('#m-cloud-det-3');
        if (det3) {
          det3.textContent = `${Object.keys(merged.reminderStates || {}).length} statuts de relances et ${Object.keys(merged.eventContactLinks || {}).length} liens contact fusionnés`;
        }
        await sleepMs(220);
        complete(3);

        activate(4);
        applyMergedCloudPayload(merged);
        await saveSettings();
        await saveStore({ pushDrive: false });
        complete(4);

        const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setProgress(100, `✓ Restauration terminée depuis ${providerName}`);
        if (footerEl) footerEl.textContent = `Données restaurées et fusionnées à ${nowTime} ✓`;
        showToast(`Données restaurées et fusionnées depuis ${providerName} ✓`);
        renderApp();
        finishButtons({ allowRetry: false, primaryLabel: '✓ Terminer' });
      }
    } catch (err) {
      if (isBackup) app.cloudSaveState = 'error';
      setStepState(currentStep, 'is-error', '⚠ Échec');
      if (phaseEl) phaseEl.textContent = isBackup ? `Échec de la sauvegarde sur ${providerName}` : `Échec de la restauration depuis ${providerName}`;
      if (footerEl) footerEl.textContent = `Erreur : ${err?.message || 'Opération interrompue'}`;
      showToast(`${isBackup ? 'Échec sauvegarde' : 'Échec restauration'} ${providerName} : ${err?.message || err}`);
      finishButtons({ allowRetry: true, primaryLabel: 'Fermer' });
    }
  };

  if (closeX) closeX.onclick = closeModal;
  if (secondaryBtn) secondaryBtn.onclick = closeModal;
  if (primaryBtn) primaryBtn.onclick = runProcess;
}

function openSyncProgressModal({ interactive = false, oneDriveOnly = false } = {}) {
  const session = getGoogleSession();
  const odProv = getStorageProvider('oneDrive');
  const needsAuth = oneDriveOnly ? !odProv?.isConnected() : interactive || !session.connected || app.settings.demoMode;
  const cloudProv = oneDriveOnly ? odProv : getActiveCloudProvider();
  const cloudName = cloudProv?.supportsAutoSave ? cloudProv.name : 'Stockage local';
  const activeCal = getAllCalendars().find((c) => c.id === app.settings.defaultTargetCalendarId);
  const calName = activeCal?.summary || (app.settings.calendarSource === 'google' ? 'Calendrier Google' : 'Babel Echo');
  const pendingLocalCount = (app.store.localEvents || []).filter((ev) => ev.source === 'local').length;
  const accountLabel = oneDriveOnly
    ? odProv?.getEmail() || 'Microsoft OneDrive'
    : session.email || session.knownEmail || 'Google';
  const appContactsCount = (app.store.appContacts || []).length;
  const phoneContactsCount = (app.store.phoneContacts || []).length;
  const tplCount = (app.store.templates || []).length;
  const addrCount = getNormalizedAddressTags(app.settings).length;

  const steps = oneDriveOnly
    ? [
        {
          icon: '☁️',
          title: 'Lecture depuis Microsoft OneDrive',
          detail: `Récupération de la dernière sauvegarde depuis votre espace privé OneDrive (${accountLabel})`
        },
        {
          icon: '👥',
          title: 'Répertoires locaux & modèles SMS',
          detail: `Fusion des contacts Babel Echo (${appContactsCount}), contacts téléphone (${phoneContactsCount}), ${tplCount} modèles et ${addrCount} tags d'adresse`
        },
        {
          icon: '💬',
          title: 'Statuts des relances & associations contact',
          detail: 'Fusion des états Prêt (Android) / Envoyé et des associations contact ↔ RDV'
        },
        {
          icon: '⚙️',
          title: 'Paramètres partagés Windows ⇄ Android',
          detail: 'Mise à jour de vos préférences partagées (calendrier, répertoires, apparence et période)'
        },
        {
          icon: '💾',
          title: 'Enregistrement final (Microsoft OneDrive & appareil)',
          detail: 'Envoi de l’état fusionné dans votre espace privé OneDrive et sauvegarde hors-ligne sur cet appareil'
        }
      ]
    : [
        {
          icon: '☁️',
          title: needsAuth ? `Connexion Google & fusion en ligne (${cloudName})` : `Récupération & fusion en ligne (${cloudName})`,
          detail: needsAuth
            ? `Connexion au compte (${accountLabel}), puis lecture et fusion des modèles, contacts Babel Echo et paramètres`
            : `Lecture et fusion des modèles SMS, contacts Babel Echo, tags d'adresse, statuts et paramètres partagés`
        },
        {
          icon: '📅',
          title: 'Calendriers & envoi des rendez-vous locaux',
          detail: pendingLocalCount > 0
            ? `Vérification du calendrier « ${calName} » et envoi de ${pendingLocalCount} RDV local en attente`
            : `Vérification de vos calendriers Google et du calendrier actif « ${calName} »`
        },
        {
          icon: '📆',
          title: 'Rendez-vous du calendrier Google (15 prochains jours)',
          detail: `Actualisation des prochains rendez-vous depuis le calendrier « ${calName} »`
        },
        {
          icon: '👥',
          title: 'Répertoire de contacts Google',
          detail: `Actualisation de vos contacts Google et normalisation des numéros (${app.settings.defaultCountryCode || '+33'})`
        },
        {
          icon: '💾',
          title: `Enregistrement final (${cloudName} & appareil)`,
          detail: cloudProv?.supportsAutoSave
            ? `Envoi de l'état fusionné vers ${cloudName} et sauvegarde hors-ligne sur cet appareil`
            : 'Enregistrement de l’état synchronisé sur cet appareil'
        }
      ];

  const dirLabel = oneDriveOnly
    ? '💻 Appareil  ⇄  ☁️ Microsoft OneDrive'
    : cloudProv?.id === 'oneDrive'
      ? '💻 Appareil  ⇄  ☁️ Google + OneDrive'
      : '💻 Appareil  ⇄  ☁️ Google';

  const modalTitle = oneDriveOnly ? '↻ Synchronisation Microsoft OneDrive' : '↻ Synchronisation complète';
  const modalScope = oneDriveOnly
    ? 'Synchronise dans les deux sens vos données Babel Echo (répertoires locaux, modèles, relances et paramètres) via Microsoft OneDrive.'
    : 'Synchronise dans les deux sens : sauvegarde en ligne, calendriers et rendez-vous Google, ainsi que vos contacts Google.';

  openModal(
    `
    <div class="modal-header" style="gap:10px;">
      <div style="min-width:0;flex:1;">
        <div class="cloud-modal-head-row">
          <h3 class="modal-title" style="font-size:15px;">${modalTitle}</h3>
          <span class="cloud-dir-pill">${dirLabel}</span>
        </div>
        <p class="cloud-modal-scope">${modalScope}</p>
      </div>
      <button id="m-sync-close-x" type="button" class="glass-btn glass-btn-sm" title="Fermer">✕</button>
    </div>

    <div class="cloud-prog-wrap">
      <div class="cloud-prog-head">
        <span id="m-sync-phase" class="cloud-prog-phase">Prêt — vérifiez les étapes puis démarrez</span>
        <span id="m-sync-pct" class="cloud-prog-pct mono">0 %</span>
      </div>
      <div id="m-sync-bar-wrap" class="cloud-prog-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div id="m-sync-bar" class="cloud-prog-fill"></div>
      </div>
    </div>

    <div class="cloud-steps-list">
      ${steps
        .map(
          (st, idx) => `
        <div id="m-sync-step-${idx}" class="cloud-step-row" data-sync-step="${idx}" role="button" tabindex="0" aria-expanded="false" title="Cliquer pour afficher tout le détail">
          <div class="cloud-step-main">
            <span class="cloud-step-ico">${st.icon}</span>
            <div class="cloud-step-copy">
              <div class="cloud-step-title">${escapeHtml(st.title)}</div>
              <div id="m-sync-det-${idx}" class="cloud-step-detail">${escapeHtml(st.detail)}</div>
            </div>
          </div>
          <span id="m-sync-st-${idx}" class="cloud-step-status">⏳ En attente</span>
        </div>`
        )
        .join('')}
    </div>

    <div class="cloud-modal-footer">
      <div id="m-sync-footer-msg" class="cloud-footer-msg">Cliquez sur un cadre pour lire le détail, puis validez avec Démarrer.</div>
      <div class="cloud-footer-actions">
        <button id="m-sync-secondary-btn" type="button" class="glass-btn glass-btn-sm">Annuler</button>
        <button id="m-sync-primary-btn" type="button" class="glass-btn glass-btn-primary glass-btn-sm">${needsAuth && !session.knownEmail ? '▶ Connecter et synchroniser' : '▶ Démarrer'}</button>
      </div>
    </div>
  `,
    { cloud: true }
  );

  const card = $('#modal-card');
  const stepRows = Array.from(card.querySelectorAll('[data-sync-step]'));
  const toggleStepRow = (targetRow) => {
    const willExpand = !targetRow.classList.contains('is-expanded');
    stepRows.forEach((r) => {
      const active = willExpand && r === targetRow;
      r.classList.toggle('is-expanded', active);
      r.setAttribute('aria-expanded', String(active));
    });
  };
  stepRows.forEach((row) => {
    row.onclick = () => toggleStepRow(row);
    row.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleStepRow(row);
      }
    };
  });

  const closeX = $('#m-sync-close-x');
  const secondaryBtn = $('#m-sync-secondary-btn');
  const primaryBtn = $('#m-sync-primary-btn');
  const bar = $('#m-sync-bar');
  const barWrap = $('#m-sync-bar-wrap');
  const pctEl = $('#m-sync-pct');
  const phaseEl = $('#m-sync-phase');
  const footerEl = $('#m-sync-footer-msg');

  const setProgress = (pct, label) => {
    if (bar) bar.style.width = `${pct}%`;
    if (barWrap) barWrap.setAttribute('aria-valuenow', String(pct));
    if (pctEl) pctEl.textContent = `${pct} %`;
    if (phaseEl && label) phaseEl.textContent = label;
  };

  const setStepState = (idx, stateName, badgeHtml, detailText) => {
    const row = $(`#m-sync-step-${idx}`);
    const stEl = $(`#m-sync-st-${idx}`);
    const detEl = $(`#m-sync-det-${idx}`);
    if (row) {
      row.classList.remove('is-pending', 'is-active', 'is-done', 'is-error');
      if (stateName) row.classList.add(stateName);
    }
    if (stEl && badgeHtml !== undefined) stEl.innerHTML = badgeHtml;
    if (detEl && detailText) detEl.textContent = detailText;
  };

  const finishButtons = ({ allowRetry = false, primaryLabel = '✓ Terminer' } = {}) => {
    app.modalLocked = false;
    if (closeX) {
      closeX.disabled = false;
      closeX.title = 'Fermer';
      closeX.onclick = closeModal;
    }
    if (secondaryBtn) {
      if (allowRetry) {
        secondaryBtn.disabled = false;
        secondaryBtn.textContent = '↻ Réessayer';
        secondaryBtn.classList.remove('is-invisible');
        secondaryBtn.onclick = runSync;
      } else {
        secondaryBtn.disabled = true;
        secondaryBtn.classList.add('is-invisible');
        secondaryBtn.onclick = null;
      }
    }
    if (primaryBtn) {
      primaryBtn.disabled = false;
      primaryBtn.className = 'glass-btn glass-btn-primary glass-btn-sm';
      primaryBtn.textContent = primaryLabel;
      primaryBtn.onclick = closeModal;
    }
  };

  const runSync = async () => {
    app.modalLocked = true;
    stepRows.forEach((_, idx) => setStepState(idx, 'is-pending', '⏳ En attente'));
    setProgress(0, 'Initialisation…');
    if (footerEl) footerEl.textContent = 'Synchronisation en cours, veuillez patienter…';
    if (closeX) {
      closeX.disabled = true;
      closeX.title = "Disponible à la fin de l'opération";
    }
    if (secondaryBtn) {
      secondaryBtn.disabled = true;
      secondaryBtn.classList.add('is-invisible');
    }
    if (primaryBtn) {
      primaryBtn.disabled = true;
      primaryBtn.className = 'glass-btn glass-btn-sm';
      primaryBtn.textContent = 'En cours…';
      primaryBtn.onclick = null;
    }

    let lastActiveIdx = 0;
    try {
      if (oneDriveOnly) {
        if (!odProv || !odProv.isConnected()) {
          throw new Error('Compte Microsoft OneDrive non connecté');
        }
        lastActiveIdx = 0;
        setStepState(0, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> Lecture…`);
        setProgress(10, `Étape 1 / ${steps.length} — ${steps[0].title}`);
        const remote = await odProv.read();
        setStepState(0, 'is-done', remote ? '✓ Téléchargée' : '✓ Première synchro');
        setProgress(20, `Étape 1 / ${steps.length} terminée`);

        lastActiveIdx = 1;
        setStepState(1, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> Fusion…`);
        setProgress(30, `Étape 2 / ${steps.length} — ${steps[1].title}`);
        await waitMs(180);
        if (remote) {
          const merged = mergeSyncedPayloads(buildDrivePayload(), remote);
          applyMergedCloudPayload(merged);
        }
        setStepState(1, 'is-done', '✓ Fusionnés');
        setProgress(40, `Étape 2 / ${steps.length} terminée`);

        lastActiveIdx = 2;
        setStepState(2, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> Fusion…`);
        setProgress(50, `Étape 3 / ${steps.length} — ${steps[2].title}`);
        await waitMs(180);
        setStepState(2, 'is-done', '✓ Fusionnés');
        setProgress(60, `Étape 3 / ${steps.length} terminée`);

        lastActiveIdx = 3;
        setStepState(3, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> Application…`);
        setProgress(70, `Étape 4 / ${steps.length} — ${steps[3].title}`);
        await saveSettings();
        applyAppearance();
        await waitMs(180);
        setStepState(3, 'is-done', '✓ À jour');
        setProgress(80, `Étape 4 / ${steps.length} terminée`);

        lastActiveIdx = 4;
        setStepState(4, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> Envoi…`);
        setProgress(90, `Étape 5 / ${steps.length} — ${steps[4].title}`);
        await odProv.write(buildDrivePayload());
        app.cloudSaveState = 'saved';
        app.lastCloudSaveAt = Date.now();
        await saveStore({ pushDrive: false });
        setStepState(4, 'is-done', '✓ Synchronisé');
        renderApp();
      } else {
        await syncAllWithGoogle({
          interactive: needsAuth,
          onProgress: ({ index, state: st, badge, detail }) => {
            lastActiveIdx = index;
            if (st === 'active') {
              setStepState(index, 'is-active', `<span class="cloud-step-spinner" aria-hidden="true"></span> ${escapeHtml(badge || 'En cours…')}`, detail);
              const pct = Math.round(((index + 0.5) / steps.length) * 100);
              setProgress(pct, `Étape ${index + 1} / ${steps.length} — ${steps[index].title}`);
            } else if (st === 'done') {
              setStepState(index, 'is-done', `✓ ${escapeHtml(badge || 'Terminé')}`, detail);
              const pct = Math.round(((index + 1) / steps.length) * 100);
              setProgress(pct, index === steps.length - 1 ? '✓ Synchronisation terminée' : `Étape ${index + 1} / ${steps.length} terminée`);
            }
          }
        });
      }

      const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setProgress(100, oneDriveOnly ? '✓ Synchronisation OneDrive terminée' : '✓ Synchronisation complète terminée');
      if (footerEl) footerEl.textContent = `Synchronisation terminée avec succès à ${nowTime} ✓`;
      finishButtons({ allowRetry: false, primaryLabel: '✓ Terminer' });
    } catch (err) {
      setStepState(lastActiveIdx, 'is-error', '⚠ Échec');
      if (phaseEl) phaseEl.textContent = 'Échec de la synchronisation';
      if (footerEl) footerEl.textContent = `Erreur : ${err?.message || 'Opération interrompue'}`;
      finishButtons({ allowRetry: true, primaryLabel: 'Fermer' });
    }
  };

  if (closeX) closeX.onclick = closeModal;
  if (secondaryBtn) secondaryBtn.onclick = closeModal;
  if (primaryBtn) primaryBtn.onclick = runSync;
}

function openSmsCustomizeModal(eventKey) {
  const item = getEnrichedEvents({ respectHorizon: false }).find((x) => x.event.key === eventKey);
  if (!item || !item.contact) return;

  const { event, contact, bodyPlain, status } = item;

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">Préparer / Envoyer la relance</h3>
        <p class="modal-sub">${escapeHtml(getContactDisplayName(contact))} · <span class="mono">${escapeHtml(contact.phoneDisplay)}</span> · ${escapeHtml(formatDayBadge(event.start))}</p>
      </div>
      <button type="button" class="icon-btn" id="btn-modal-close">✕</button>
    </div>

    <label class="field-col">
      <span style="display:flex;justify-content:space-between;">
        <span>Message pour ce rendez-vous</span>
        <span id="modal-sms-counter" class="mono" style="color:var(--text-dim);"></span>
      </span>
      <textarea id="modal-sms-ta" rows="5" class="glass-input" style="resize:vertical;line-height:1.5;">${escapeHtml(bodyPlain)}</textarea>
    </label>

    <div id="modal-qr-wrap" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:10px;border-radius:14px;background:rgba(0,0,0,0.16);border:1px solid var(--glass-border);"></div>

    <div class="modal-footer">
      <button type="button" class="glass-btn" id="btn-modal-copy">📋 ${t('copy')}</button>
      <button type="button" class="glass-btn" id="btn-modal-save-prepared">✓ ${t('btnPrepareValidate')}</button>
      <button type="button" class="glass-btn glass-btn-whatsapp" id="btn-modal-send-wa">💬 WhatsApp</button>
      <button type="button" class="glass-btn glass-btn-primary" id="btn-modal-send-sms">📱 Ouvrir appli SMS</button>
    </div>
  `);

  const ta = $('#modal-sms-ta');
  const counter = $('#modal-sms-counter');
  const qrWrap = $('#modal-qr-wrap');

  const refreshStatsAndQr = () => {
    const text = ta.value;
    const stats = analyzeSmsLength(text);
    counter.textContent = `${stats.length} car. · ${stats.segments} SMS${stats.isUnicode ? ' (Unicode)' : ''}`;

    const smsPayload = `SMSTO:${normalizePhone(contact.phone, app.settings.defaultCountryCode)}:${text}`;
    try {
      const svg = renderQrSvg(smsPayload, 184);
      qrWrap.innerHTML = `
        <div class="qr-box">${svg}</div>
        <div style="flex:1;min-width:170px;font-size:12px;color:var(--text-muted);line-height:1.45;">
          <strong style="color:var(--text-main);">Code QR SMS (depuis Windows)</strong><br>
          Scannez avec l’appareil photo ou Google Lens sur Android pour ouvrir le SMS déjà pré-rempli, ou cliquez sur <em>Valider (Prêt)</em> pour le retrouver dans l’application Android via votre stockage en ligne.
        </div>
      `;
    } catch {
      qrWrap.innerHTML = `
        <div style="font-size:12px;color:var(--text-muted);">
          💡 Message trop long pour un code QR SMS. Cliquez sur <strong>Valider (Prêt)</strong> pour le synchroniser automatiquement vers votre Android, ou utilisez <strong>WhatsApp</strong> / <strong>Copier</strong>.
        </div>
      `;
    }
  };

  refreshStatsAndQr();
  ta.oninput = refreshStatsAndQr;

  const persistBodyAndStatus = async (newStatus, channel = '') => {
    const prev = app.store.reminderStates[eventKey] || {};
    app.store.reminderStates[eventKey] = {
      ...prev,
      templateId: item.template.id,
      customBody: ta.value,
      status: newStatus,
      channel: channel || prev.channel || '',
      preparedAt: newStatus === 'prepared' ? Date.now() : prev.preparedAt || null,
      sentAt: newStatus === 'sent' ? Date.now() : prev.sentAt || null,
      updatedAt: Date.now()
    };
    await saveStore();
  };

  $('#btn-modal-close').onclick = closeModal;
  $('#btn-modal-copy').onclick = () => {
    navigator.clipboard?.writeText(ta.value).catch(() => {});
    showToast(t('copiedToast'));
  };
  $('#btn-modal-save-prepared').onclick = async () => {
    await persistBodyAndStatus('prepared');
    closeModal();
    showToast('SMS validé et prêt pour envoi sur Android ✓');
    renderApp();
  };
  $('#btn-modal-send-sms').onclick = async () => {
    const uri = buildSmsUri(contact.phone, ta.value, app.settings.defaultCountryCode);
    await persistBodyAndStatus('sent', 'sms');
    closeModal();
    window.location.href = uri;
    showToast('Application SMS ouverte · Relance marquée comme envoyée ✓');
    renderApp();
  };
  $('#btn-modal-send-wa').onclick = async () => {
    const url = buildWhatsAppUrl(contact.phone, ta.value, app.settings.defaultCountryCode);
    await persistBodyAndStatus('sent', 'whatsapp');
    closeModal();
    window.open(url, '_blank', 'noopener');
    showToast('WhatsApp ouvert · Relance marquée comme envoyée ✓');
    renderApp();
  };
}

function openLinkContactModal(eventKey) {
  const item = getEnrichedEvents({ respectHorizon: false }).find((x) => x.event.key === eventKey);
  if (!item) return;
  const contacts = getMergedContacts();
  const candidateIds = new Set((item.match.candidates || []).map((c) => c.id));

  const renderContactChoices = (query = '') => {
    const q = normalizeText(query);
    const sorted = [...contacts]
      .filter((c) => {
        if (!q) return true;
        return normalizeText(`${c.prenom} ${c.nom} ${c.phone} ${c.email}`).includes(q);
      })
      .sort((a, b) => Number(candidateIds.has(b.id)) - Number(candidateIds.has(a.id)));

    return sorted
      .map(
        (c) => `
      <button type="button" class="glass-card glass-card-hover" data-choose-contact="${escapeHtml(c.id)}" style="width:100%;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;cursor:pointer;${
          candidateIds.has(c.id) ? 'border-color:rgba(251,191,36,0.65);' : ''
        }">
        <div>
          <div style="font-weight:700;font-size:13.5px;">
            ${escapeHtml(getContactDisplayName(c))}
            ${candidateIds.has(c.id) ? '<span style="color:var(--accent-amber);font-size:11.5px;margin-left:6px;">★ Suggéré</span>' : ''}
          </div>
          <div class="mono" style="font-size:12px;color:var(--text-muted);">${escapeHtml(c.phoneDisplay)}</div>
        </div>
        ${renderSourcePill(c.source)}
      </button>`
      )
      .join('');
  };

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">Associer un contact au rendez-vous</h3>
        <p class="modal-sub">${escapeHtml(item.event.title)} — ${escapeHtml(formatDayBadge(item.event.start))}</p>
      </div>
      <button type="button" class="icon-btn" id="btn-modal-close">✕</button>
    </div>

    <input id="inp-link-search" type="search" class="glass-input" placeholder="Rechercher dans les 3 répertoires…" />

    <div id="link-choices" style="display:flex;flex-direction:column;gap:8px;max-height:310px;overflow-y:auto;">
      ${renderContactChoices()}
    </div>

    <div class="modal-footer">
      <button type="button" class="glass-btn" id="btn-link-create-contact">+ Créer un contact Babel Echo</button>
      <button type="button" class="glass-btn" id="btn-modal-cancel">${t('close')}</button>
    </div>
  `);

  const bindChoices = () => {
    $$('[data-choose-contact]').forEach((btn) => {
      btn.onclick = async () => {
        const contactId = btn.dataset.chooseContact;
        app.store.eventContactLinks[eventKey] = { contactId, updatedAt: Date.now() };
        await saveStore();
        closeModal();
        showToast('Contact associé au rendez-vous ✓');
        renderApp();
      };
    });
  };
  bindChoices();

  $('#inp-link-search').oninput = (e) => {
    $('#link-choices').innerHTML = renderContactChoices(e.target.value);
    bindChoices();
  };
  $('#btn-link-create-contact').onclick = () => {
    closeModal();
    openContactEditorModal(null, { linkToEventKey: eventKey });
  };
  $('#btn-modal-close').onclick = closeModal;
  $('#btn-modal-cancel').onclick = closeModal;
}

/**
 * Create or Edit an appointment — supports creating standalone, creating directly
 * from a Contact Card, or editing/deleting an existing Google/local appointment.
 */
function openNewAppointmentModal(preselectedContactId = '') {
  return openAppointmentModal({ preselectedContactId });
}

function openAppointmentModal({ preselectedContactId = '', editEventKey = null } = {}) {
  const contacts = getMergedContacts();
  const calendars = getAllCalendars().filter((c) => c.writable !== false);
  const existingItem = editEventKey
    ? getEnrichedEvents({ respectHorizon: false }).find((x) => x.event.key === editEventKey)
    : null;
  const existingEv = existingItem?.event || null;
  const isEdit = Boolean(existingEv);

  const selectedContactId = isEdit
    ? existingItem.contact?.id || existingEv.babelContactId || ''
    : preselectedContactId;
  const preContact = selectedContactId ? contacts.find((c) => c.id === selectedContactId) : null;

  const targetCal = isEdit
    ? calendars.find((c) => c.id === existingEv.calendarId) || getActiveCalendar() || calendars[0]
    : getActiveCalendar() || calendars[0];

  const defaultCreateDate =
    app.nav === 'agenda'
      ? snapToOpenDate(parseLocalIsoDate(app.agendaDate), 1)
      : snapToOpenDate(new Date(), 1);
  const startRef = isEdit ? new Date(existingEv.start) : defaultCreateDate;
  const defaultDate = toLocalIsoDate(startRef);
  const defaultTime = isEdit
    ? `${String(startRef.getHours()).padStart(2, '0')}:${String(startRef.getMinutes()).padStart(2, '0')}`
    : '10:00';

  let defaultDuration = 60;
  if (isEdit && existingEv.end) {
    defaultDuration = Math.max(15, Math.round((new Date(existingEv.end) - startRef) / 60000));
  }
  const stdDurations = [30, 45, 60, 90, 120];
  const durationOpts = stdDurations.includes(defaultDuration)
    ? stdDurations
    : [...stdDurations, defaultDuration].sort((a, b) => a - b);

  const initialMotif = isEdit
    ? existingEv.babelMotif || existingEv.motif || cleanMotifFromTitle(existingEv.title, preContact)
    : 'Rendez-vous';
  const initialTitle = isEdit
    ? existingEv.title
    : preContact
      ? `Rendez-vous — ${`${preContact.prenom} ${preContact.nom}`.trim()}`
      : '';
  const initAddrInfo = !isEdit ? getAddressTagForDate(app.settings, defaultDate) : null;
  const initialLocation = isEdit
    ? existingEv.location || ''
    : initAddrInfo?.tag?.value || getDefaultAddressValue(app.settings);
  const formatAutoAddrHint = (info) => {
    if (!info || !info.tag) return '';
    if (info.matchedByDay) {
      const dowLbl = (WEEKDAY_DEFS.find((w) => w.id === info.dow)?.label || '').toLowerCase();
      return `✨ Auto (${dowLbl} → ${info.tag.label || info.tag.tag})`;
    }
    return info.tag.value ? '★ Adresse par défaut' : '';
  };
  const fmtDuration = (m) =>
    m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
  const fmtDateBtnLabel = (iso) => {
    const dt = parseLocalIsoDate(iso);
    const raw = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(dt);
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  };
  const isBabelDedicatedCal = !targetCal || Boolean(targetCal.isDedicated);
  const calDisplayName = targetCal?.summary || existingEv?.calendarName || 'Babel Echo';
  const initialDesc = isEdit ? existingEv.description || '' : '';
  let pickedPayStatus = isEdit ? getEventPaymentStatus(existingEv.key) : 'pending';
  let cleanupRdvModal = null;

  openModal(
    `
    <div class="modal-header">
      <div style="min-width:0;">
        <div class="rdv-cal-hdr-row">
          <h3 class="modal-title">${isEdit ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}</h3>
          <span class="rdv-cal-hdr-pill" title="Calendrier synchronisé : ${escapeHtml(calDisplayName)}">
            ${
              isBabelDedicatedCal
                ? `<span style="flex-shrink:0;line-height:1;" aria-hidden="true">✦</span>`
                : `<span class="cal-dot" style="background:${escapeHtml(targetCal?.backgroundColor || '#38bdf8')}"></span>`
            }
            <span>${escapeHtml(calDisplayName)}</span>
          </span>
        </div>
        ${
          !isEdit && preContact
            ? `<p class="modal-sub">Pré-rempli pour <strong>${escapeHtml(getContactDisplayName(preContact))}</strong> (${escapeHtml(preContact.phoneDisplay)})</p>`
            : ''
        }
      </div>
      <button type="button" class="icon-btn" id="btn-modal-close" style="flex-shrink:0;">✕</button>
    </div>

    <form id="frm-new-rdv" style="display:flex;flex-direction:column;gap:11px;">
      <input id="rdv-calendar" type="hidden" value="${escapeHtml(targetCal?.id || 'demo-babel-echo')}" />
      ${(() => {
        const curContactObj = contacts.find((x) => x.id === selectedContactId) || null;
        const curContactLbl = curContactObj
          ? `${getContactDisplayName(curContactObj)}${curContactObj.phoneDisplay ? ` · ${curContactObj.phoneDisplay}` : ''}`
          : '';
        return `
          <div class="field-col">
            <label for="rdv-contact-input">Personne / Contact associé <span class="rdv-req-star">*</span></label>
            <input id="rdv-contact" type="hidden" value="${escapeHtml(selectedContactId)}" />
            <div id="rdv-contact-dd-wrap" class="glass-dd" style="width:100%;">
              <div class="rdv-combo-box">
                <input
                  id="rdv-contact-input"
                  type="text"
                  data-no-clear="1"
                  autocomplete="off"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded="false"
                  aria-controls="rdv-contact-menu"
                  aria-required="true"
                  class="glass-input"
                  value="${escapeHtml(curContactLbl)}"
                  placeholder="Rechercher un contact (nom, prénom, tél)…"
                />
                <div class="rdv-combo-actions">
                  <button
                    id="rdv-contact-clear"
                    type="button"
                    class="rdv-combo-btn ${curContactLbl ? '' : 'hidden'}"
                    title="Effacer le contact"
                    aria-label="Effacer le contact"
                  >✕</button>
                  <button
                    id="rdv-contact-toggle"
                    type="button"
                    class="rdv-combo-btn"
                    title="Afficher la liste des contacts"
                    aria-label="Afficher la liste des contacts"
                  >▾</button>
                </div>
              </div>
              <div id="rdv-contact-menu" class="glass-dd-menu hidden" style="max-height:220px;overflow-y:auto;"></div>
            </div>
            <p id="rdv-contact-err" class="rdv-field-err hidden">Veuillez sélectionner un contact dans la liste.</p>
          </div>`;
      })()}

      <label class="field-col">
        <span>Motif du rendez-vous</span>
        <input id="rdv-motif" type="text" class="glass-input" value="${escapeHtml(initialMotif)}" placeholder="ex : Bilan, 1er RDV, Suivi" />
      </label>

      <div class="form-grid-2">
        <div class="field-col">
          <span>Date</span>
          <input id="rdv-date" type="hidden" value="${defaultDate}" />
          <div id="rdv-date-dd-wrap" class="glass-dd" style="width:100%;">
            <button
              id="rdv-date-btn"
              type="button"
              class="glass-input rdv-picker-btn"
              aria-expanded="false"
              aria-controls="rdv-date-menu"
            >
              <span id="rdv-date-label">${escapeHtml(fmtDateBtnLabel(defaultDate))}</span>
              <span class="rdv-picker-ico" aria-hidden="true">📅</span>
            </button>
            <div id="rdv-date-menu" class="glass-dd-menu rdv-cal-popover hidden"></div>
          </div>
        </div>
        <div class="rdv-time-dur-grid">
          <div class="field-col">
            <span>Heure</span>
            <input id="rdv-time" type="hidden" value="${defaultTime}" />
            <div id="rdv-time-dd-wrap" class="glass-dd" style="width:100%;">
              <button
                id="rdv-time-btn"
                type="button"
                class="glass-input rdv-picker-btn"
                aria-expanded="false"
                aria-controls="rdv-time-menu"
              >
                <span id="rdv-time-label" class="mono">${escapeHtml(defaultTime)}</span>
                <span class="rdv-picker-ico" aria-hidden="true">🕒</span>
              </button>
              <div id="rdv-time-menu" class="glass-dd-menu rdv-time-popover hidden"></div>
            </div>
          </div>
          <div class="field-col">
            <span>Durée</span>
            <input id="rdv-duration" type="hidden" value="${defaultDuration}" />
            <div id="rdv-dur-dd-wrap" class="glass-dd" style="width:100%;">
              <button
                id="rdv-dur-btn"
                type="button"
                class="glass-input rdv-dur-btn"
                aria-expanded="false"
                aria-controls="rdv-dur-menu"
              >
                <span id="rdv-dur-label">${escapeHtml(fmtDuration(defaultDuration))}</span>
                <span style="opacity:0.75;font-size:10px;">▾</span>
              </button>
              <div id="rdv-dur-menu" class="glass-dd-menu hidden" style="max-height:220px;overflow-y:auto;">
                ${durationOpts
                  .map(
                    (m) => `
                  <button type="button" data-pick-rdv-dur="${m}" class="glass-dd-item ${m === defaultDuration ? 'active' : ''}">
                    <span>${escapeHtml(fmtDuration(m))}</span>
                    <span class="rdv-dur-chk" style="flex-shrink:0;">${m === defaultDuration ? '✓' : ''}</span>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="rdv-date-closed-warn" class="rdv-date-warn ${isDateClosed(parseLocalIsoDate(defaultDate)) ? '' : 'hidden'}">
        ⚠️ Ce jour est configuré comme jour sans rendez-vous dans Paramètres → Calendrier.
      </div>

      <div class="field-col">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;">
          <label for="rdv-location">Adresse / Lieu</label>
          <span id="rdv-addr-auto-hint" class="rdv-addr-auto-hint">${!isEdit ? escapeHtml(formatAutoAddrHint(initAddrInfo)) : ''}</span>
        </div>
        ${(() => {
          const filledAddrs = getNormalizedAddressTags(app.settings).filter((a) => a.value);
          return `
            <div class="rdv-loc-row">
              <input id="rdv-location" type="text" class="glass-input" value="${escapeHtml(initialLocation)}" placeholder="Saisir une adresse libre ou choisir un lieu" />
              ${
                filledAddrs.length
                  ? `<div id="rdv-addr-dd-wrap" class="glass-dd" style="flex-shrink:0;">
                      <button id="rdv-addr-menu-btn" type="button" class="glass-btn rdv-addr-menu-btn" aria-expanded="false" title="Choisir un lieu enregistré (tags d'adresse)">
                        <span>📍 Lieux</span><span style="opacity:0.75;font-size:10px;">▾</span>
                      </button>
                      <div id="rdv-addr-menu" class="glass-dd-menu hidden" style="max-height:220px;overflow-y:auto;">
                        ${filledAddrs
                          .map((a) => {
                            const daysTxt = formatOpenWeekdaysSummary(a.weekdays);
                            const isCur = a.value === initialLocation;
                            return `
                              <button type="button" data-fill-rdv-addr="${escapeHtml(a.value)}" class="glass-dd-item rdv-addr-dd-item ${isCur ? 'active' : ''}">
                                <span class="rdv-addr-dd-top">
                                  <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📍 ${escapeHtml(a.label || a.tag)}${daysTxt ? ` <span style="opacity:0.72;font-weight:400;font-size:10.5px;">(${escapeHtml(daysTxt)})</span>` : ''}</span>
                                  <span class="rdv-addr-chk" style="flex-shrink:0;">${isCur ? '✓' : ''}</span>
                                </span>
                                <span class="rdv-addr-dd-sub">${escapeHtml(a.value)}</span>
                              </button>`;
                          })
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }
            </div>`;
        })()}
      </div>

      <div id="rdv-opt-panel" class="rdv-opt-panel hidden">
        <label class="field-col">
          <span>Titre dans l'agenda (inclut le nom du contact pour le lien)</span>
          <input id="rdv-title" type="text" class="glass-input" value="${escapeHtml(initialTitle)}" placeholder="ex : Bilan — Sophie Laurent" />
        </label>
        <label class="field-col">
          <span>Notes / Description (optionnel)</span>
          <textarea id="rdv-desc" rows="2" class="glass-input rdv-notes-textarea" placeholder="Code d'accès, précisions…">${escapeHtml(initialDesc)}</textarea>
        </label>
      </div>

      ${
        isEdit
          ? `<div class="field-col">
              <span>Statut du paiement</span>
              <div class="pay-opt-grid" role="radiogroup" aria-label="Statut du paiement">
                ${PAYMENT_STATUSES.map(
                  (p) => `
                  <button type="button" data-rdv-pay="${p.id}" aria-pressed="${pickedPayStatus === p.id ? 'true' : 'false'}" class="pay-opt-btn ${p.paid ? 'is-paid' : 'is-pending'} ${pickedPayStatus === p.id ? 'is-selected' : ''}">
                    <span>${p.icon} ${escapeHtml(p.label)}</span>
                    <span class="rdv-pay-check">${pickedPayStatus === p.id ? '✓' : ''}</span>
                  </button>`
                ).join('')}
              </div>
            </div>`
          : ''
      }

      <div class="modal-footer" style="justify-content:space-between;align-items:center;">
        <div class="rdv-actions-group">
          <button
            type="button"
            id="rdv-opt-toggle"
            class="glass-btn rdv-opt-gear-btn"
            aria-expanded="false"
            aria-controls="rdv-opt-panel"
            title="${initialDesc ? 'Options avancées (titre, notes — notes présentes)' : 'Options avancées (titre, notes)'}"
            aria-label="Options avancées (titre, notes)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3"/>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
            </svg>
            ${initialDesc ? `<span class="rdv-opt-dot" aria-hidden="true"></span>` : ''}
          </button>
          ${
            isEdit
              ? `<button type="button" class="glass-btn glass-btn-danger" id="btn-delete-rdv">🗑 Supprimer</button>`
              : ''
          }
        </div>
        <div class="rdv-actions-group">
          <button type="button" class="glass-btn" id="btn-modal-cancel">${t('cancel')}</button>
          <button type="submit" class="glass-btn glass-btn-primary">${isEdit ? '💾 Enregistrer' : '📅 Créer le rendez-vous'}</button>
        </div>
      </div>
    </form>
  `,
    {
      closeOnBackdrop: false,
      onClose: () => {
        if (typeof cleanupRdvModal === 'function') cleanupRdvModal();
      }
    }
  );

  const modalCard = $('#modal-card');
  const rdvForm = $('#frm-new-rdv');
  const contactSel = $('#rdv-contact');
  const contactText = $('#rdv-contact-input');
  const contactClearBtn = $('#rdv-contact-clear');
  const contactToggleBtn = $('#rdv-contact-toggle');
  const contactMenu = $('#rdv-contact-menu');
  const contactErr = $('#rdv-contact-err');
  const motifInp = $('#rdv-motif');
  const titleInp = $('#rdv-title');
  const optToggleBtn = $('#rdv-opt-toggle');
  const optPanel = $('#rdv-opt-panel');
  const dateInp = $('#rdv-date');
  const dateBtn = $('#rdv-date-btn');
  const dateLabel = $('#rdv-date-label');
  const dateMenu = $('#rdv-date-menu');
  const timeInp = $('#rdv-time');
  const timeBtn = $('#rdv-time-btn');
  const timeLabel = $('#rdv-time-label');
  const timeMenu = $('#rdv-time-menu');
  const durInp = $('#rdv-duration');
  const durBtn = $('#rdv-dur-btn');
  const durLabel = $('#rdv-dur-label');
  const durMenu = $('#rdv-dur-menu');
  const locInput = $('#rdv-location');
  const locAutoHint = $('#rdv-addr-auto-hint');
  const locMenuBtn = $('#rdv-addr-menu-btn');
  const locMenu = $('#rdv-addr-menu');
  const dateWarn = $('#rdv-date-closed-warn');
  let titleManuallyEdited = isEdit;
  let locationManuallyEdited = isEdit;
  let contactFocusIdx = -1;
  let contactFiltered = [];
  const initDateObj = parseLocalIsoDate(defaultDate);
  let calViewYear = initDateObj.getFullYear();
  let calViewMonth = initDateObj.getMonth();

  // Portal dropdown popovers into #modal-backdrop (above #modal-card, outside its overflow-y:auto & backdrop-filter)
  const existingHost = document.getElementById('rdv-popover-host');
  if (existingHost) existingHost.remove();
  const popoverHost = document.createElement('div');
  popoverHost.id = 'rdv-popover-host';
  popoverHost.className = 'rdv-popover-host';
  popoverHost.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;transform:translateZ(0);';
  ($('#modal-backdrop') || document.body).appendChild(popoverHost);
  [contactMenu, dateMenu, timeMenu, durMenu, locMenu].forEach((m) => {
    if (m) popoverHost.appendChild(m);
  });

  const positionFixedPopover = (
    anchorEl,
    menuEl,
    { preferUp = false, matchWidth = false, minWidth = 0, maxWidth = 340, alignRight = false } = {}
  ) => {
    if (!anchorEl || !menuEl) return;
    const hr = popoverHost.getBoundingClientRect();
    const r = anchorEl.getBoundingClientRect();
    const aLeft = r.left - hr.left;
    const aRight = r.right - hr.left;
    const aTop = r.top - hr.top;
    const aBottom = r.bottom - hr.top;
    const vw = hr.width || window.innerWidth;
    const vh = hr.height || window.innerHeight;
    const pad = 10;
    menuEl.style.position = 'fixed';
    menuEl.style.zIndex = '10000';
    menuEl.style.bottom = 'auto';
    menuEl.style.right = 'auto';
    if (matchWidth) {
      const w = Math.min(Math.max(r.width, minWidth), vw - pad * 2);
      menuEl.style.width = `${Math.round(w)}px`;
      menuEl.style.minWidth = `${Math.round(w)}px`;
      menuEl.style.maxWidth = `${vw - pad * 2}px`;
    } else {
      menuEl.style.width = '';
      if (minWidth) menuEl.style.minWidth = `${Math.min(minWidth, vw - pad * 2)}px`;
      else menuEl.style.minWidth = '';
      menuEl.style.maxWidth = `${Math.min(maxWidth, vw - pad * 2)}px`;
    }
    menuEl.classList.remove('hidden');
    const mw = menuEl.offsetWidth || minWidth || r.width;
    const mh = menuEl.offsetHeight || 200;
    const spaceBelow = vh - aBottom - pad;
    const spaceAbove = aTop - pad;
    const openUp = preferUp
      ? spaceAbove >= mh || spaceAbove > spaceBelow
      : spaceBelow < mh && spaceAbove > spaceBelow;
    let top = openUp ? aTop - mh - 6 : aBottom + 6;
    if (top + mh > vh - pad) top = vh - pad - mh;
    if (top < pad) top = pad;
    let left = alignRight ? aRight - mw : aLeft;
    if (left + mw > vw - pad) left = vw - pad - mw;
    if (left < pad) left = pad;
    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.style.top = `${Math.round(top)}px`;
  };

  const setContactError = (show) => {
    if (contactErr) contactErr.classList.toggle('hidden', !show);
    if (contactText) contactText.style.borderColor = show ? 'rgba(248, 113, 113, 0.85)' : '';
  };

  if (optToggleBtn && optPanel) {
    optToggleBtn.onclick = () => {
      const willOpen = optPanel.classList.contains('hidden');
      optPanel.classList.toggle('hidden', !willOpen);
      optToggleBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      optToggleBtn.classList.toggle('glass-btn-active', willOpen);
    };
  }

  const srcIco = (src) => (src === 'google' ? '🔵' : src === 'phone' ? '📱' : '✦');
  const fmtContactComboLabel = (c) =>
    c ? `${getContactDisplayName(c)}${c.phoneDisplay ? ` · ${c.phoneDisplay}` : ''}` : '';

  const closeContactMenu = () => {
    if (!contactMenu || !contactText) return;
    contactMenu.classList.add('hidden');
    contactText.setAttribute('aria-expanded', 'false');
    contactFocusIdx = -1;
  };
  const closeDateMenu = () => {
    if (!dateMenu || !dateBtn) return;
    dateMenu.classList.add('hidden');
    dateBtn.setAttribute('aria-expanded', 'false');
  };
  const closeTimeMenu = () => {
    if (!timeMenu || !timeBtn) return;
    timeMenu.classList.add('hidden');
    timeBtn.setAttribute('aria-expanded', 'false');
  };
  const closeDurMenu = () => {
    if (!durMenu || !durBtn) return;
    durMenu.classList.add('hidden');
    durBtn.setAttribute('aria-expanded', 'false');
  };
  const closeLocMenu = () => {
    if (!locMenu || !locMenuBtn) return;
    locMenu.classList.add('hidden');
    locMenuBtn.setAttribute('aria-expanded', 'false');
  };
  const closeAllRdvPopovers = () => {
    closeContactMenu();
    closeDateMenu();
    closeTimeMenu();
    closeDurMenu();
    closeLocMenu();
  };
  const hasOpenRdvPopover = () =>
    [contactMenu, dateMenu, timeMenu, durMenu, locMenu].some((m) => m && !m.classList.contains('hidden'));

  const onDocClickRdv = (e) => {
    const tEl = e.target;
    if (tEl.closest('#rdv-popover-host')) return;
    if (!tEl.closest('#rdv-contact-dd-wrap')) closeContactMenu();
    if (!tEl.closest('#rdv-date-dd-wrap')) closeDateMenu();
    if (!tEl.closest('#rdv-time-dd-wrap')) closeTimeMenu();
    if (!tEl.closest('#rdv-dur-dd-wrap')) closeDurMenu();
    if (!tEl.closest('#rdv-addr-dd-wrap')) closeLocMenu();
  };
  const onKeyDownRdv = (e) => {
    if (e.key === 'Escape' && hasOpenRdvPopover()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeAllRdvPopovers();
    }
  };
  const onViewportChangeRdv = () => {
    if (hasOpenRdvPopover()) closeAllRdvPopovers();
  };
  document.addEventListener('click', onDocClickRdv);
  document.addEventListener('keydown', onKeyDownRdv, true);
  window.addEventListener('resize', onViewportChangeRdv);
  if (modalCard) modalCard.addEventListener('scroll', onViewportChangeRdv);
  cleanupRdvModal = () => {
    document.removeEventListener('click', onDocClickRdv);
    document.removeEventListener('keydown', onKeyDownRdv, true);
    window.removeEventListener('resize', onViewportChangeRdv);
    if (modalCard) modalCard.removeEventListener('scroll', onViewportChangeRdv);
    popoverHost.remove();
  };

  if (durBtn && durMenu) {
    durBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = durMenu.classList.contains('hidden');
      closeAllRdvPopovers();
      if (willOpen) {
        positionFixedPopover(durBtn, durMenu, { matchWidth: true, minWidth: 112 });
        durBtn.setAttribute('aria-expanded', 'true');
      }
    };
  }
  popoverHost.querySelectorAll('[data-pick-rdv-dur]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const mins = Number(btn.dataset.pickRdvDur || 60);
      if (durInp) durInp.value = String(mins);
      if (durLabel) durLabel.textContent = fmtDuration(mins);
      popoverHost.querySelectorAll('[data-pick-rdv-dur]').forEach((el) => {
        const act = Number(el.dataset.pickRdvDur) === mins;
        el.classList.toggle('active', act);
        const chk = el.querySelector('.rdv-dur-chk');
        if (chk) chk.textContent = act ? '✓' : '';
      });
      closeDurMenu();
    };
  });

  // Custom Liquid Glass Date Picker
  const renderDatePicker = () => {
    if (!dateMenu) return;
    const selIso = dateInp?.value || defaultDate;
    const todayIso = toLocalIsoDate(new Date());
    const monthTitle = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
      new Date(calViewYear, calViewMonth, 1)
    );
    const firstOfMonth = new Date(calViewYear, calViewMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const gridStart = new Date(calViewYear, calViewMonth, 1 - startOffset);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toLocalIsoDate(dt);
      const isOther = dt.getMonth() !== calViewMonth;
      const isSel = iso === selIso;
      const isToday = iso === todayIso;
      const isClosed = isDateClosed(dt);
      cells.push(`
        <button
          type="button"
          data-pick-rdv-date="${iso}"
          class="rdv-cal-day ${isOther ? 'is-other' : ''} ${isClosed ? 'is-closed' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}"
          title="${escapeHtml(fmtDateBtnLabel(iso))}${isClosed ? ' (jour sans RDV)' : ''}"
        >${dt.getDate()}</button>`);
    }
    dateMenu.innerHTML = `
      <div class="rdv-cal-head">
        <button type="button" class="rdv-cal-nav-btn" data-cal-nav="-1" title="Mois précédent" aria-label="Mois précédent">‹</button>
        <span class="rdv-cal-month-lbl">${escapeHtml(monthTitle)}</span>
        <button type="button" class="rdv-cal-nav-btn" data-cal-nav="1" title="Mois suivant" aria-label="Mois suivant">›</button>
      </div>
      <div class="rdv-cal-dow-row">
        <span>Lun</span><span>Mar</span><span>Mer</span><span>Jeu</span><span>Ven</span><span>Sam</span><span>Dim</span>
      </div>
      <div class="rdv-cal-grid">${cells.join('')}</div>
      <div class="rdv-cal-foot">
        <button type="button" class="rdv-cal-today-btn" data-pick-rdv-date="${todayIso}">Aujourd'hui</button>
        <span style="font-size:11px;color:var(--text-dim);">${escapeHtml(fmtDateBtnLabel(selIso))}</span>
      </div>
    `;
    dateMenu.querySelectorAll('[data-cal-nav]').forEach((navBtn) => {
      navBtn.onclick = (e) => {
        e.stopPropagation();
        const delta = Number(navBtn.dataset.calNav || 0);
        const nextDt = new Date(calViewYear, calViewMonth + delta, 1);
        calViewYear = nextDt.getFullYear();
        calViewMonth = nextDt.getMonth();
        renderDatePicker();
        positionFixedPopover(dateBtn, dateMenu, { minWidth: 274, maxWidth: 290 });
      };
    });
    dateMenu.querySelectorAll('[data-pick-rdv-date]').forEach((dayBtn) => {
      dayBtn.onclick = (e) => {
        e.stopPropagation();
        const pickedIso = dayBtn.dataset.pickRdvDate;
        if (!pickedIso) return;
        const pickedDt = parseLocalIsoDate(pickedIso);
        calViewYear = pickedDt.getFullYear();
        calViewMonth = pickedDt.getMonth();
        if (dateInp) dateInp.value = pickedIso;
        if (dateLabel) dateLabel.textContent = fmtDateBtnLabel(pickedIso);
        handleDateChange();
        closeDateMenu();
      };
    });
  };
  if (dateBtn && dateMenu) {
    dateBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = dateMenu.classList.contains('hidden');
      closeAllRdvPopovers();
      if (willOpen) {
        const curDt = parseLocalIsoDate(dateInp?.value || defaultDate);
        calViewYear = curDt.getFullYear();
        calViewMonth = curDt.getMonth();
        renderDatePicker();
        positionFixedPopover(dateBtn, dateMenu, { minWidth: 274, maxWidth: 290 });
        dateBtn.setAttribute('aria-expanded', 'true');
      }
    };
  }

  // Custom Liquid Glass Time Picker
  const renderTimePicker = ({ scrollSelected = false } = {}) => {
    if (!timeMenu) return;
    const curVal = (timeInp?.value || defaultTime || '10:00').trim();
    const [curH = '10', curM = '00'] = curVal.split(':');
    const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
    const baseMins = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
    const mins = baseMins.includes(curM)
      ? baseMins
      : [...baseMins, curM].sort((a, b) => Number(a) - Number(b));
    timeMenu.innerHTML = `
      <div class="rdv-time-head">
        <span class="rdv-time-preview mono">🕒 ${escapeHtml(curH)}:${escapeHtml(curM)}</span>
        <button type="button" class="glass-btn glass-btn-primary rdv-time-ok-btn" id="rdv-time-ok">OK</button>
      </div>
      <div class="rdv-time-cols">
        <div class="rdv-time-col-wrap">
          <span class="rdv-time-col-lbl">Heures</span>
          <div class="rdv-time-col" id="rdv-time-col-h">
            ${hours
              .map(
                (h) =>
                  `<button type="button" data-pick-rdv-hour="${h}" class="rdv-time-opt mono ${h === curH ? 'active' : ''}">${h}h</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="rdv-time-col-wrap">
          <span class="rdv-time-col-lbl">Min</span>
          <div class="rdv-time-col" id="rdv-time-col-m">
            ${mins
              .map(
                (m) =>
                  `<button type="button" data-pick-rdv-min="${m}" class="rdv-time-opt mono ${m === curM ? 'active' : ''}">${m}</button>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    const applyTime = (nextH, nextM) => {
      const nextVal = `${nextH}:${nextM}`;
      if (timeInp) timeInp.value = nextVal;
      if (timeLabel) timeLabel.textContent = nextVal;
    };
    const okBtn = timeMenu.querySelector('#rdv-time-ok');
    if (okBtn) {
      okBtn.onclick = (e) => {
        e.stopPropagation();
        closeTimeMenu();
      };
    }
    timeMenu.querySelectorAll('[data-pick-rdv-hour]').forEach((hBtn) => {
      hBtn.onclick = (e) => {
        e.stopPropagation();
        const [, mNow = '00'] = (timeInp?.value || defaultTime).split(':');
        applyTime(hBtn.dataset.pickRdvHour, mNow);
        renderTimePicker({ scrollSelected: false });
      };
    });
    timeMenu.querySelectorAll('[data-pick-rdv-min]').forEach((mBtn) => {
      mBtn.onclick = (e) => {
        e.stopPropagation();
        const [hNow = '10'] = (timeInp?.value || defaultTime).split(':');
        applyTime(hNow, mBtn.dataset.pickRdvMin);
        closeTimeMenu();
      };
    });
    if (scrollSelected) {
      ['#rdv-time-col-h', '#rdv-time-col-m'].forEach((sel) => {
        const col = timeMenu.querySelector(sel);
        const act = col?.querySelector('.active');
        if (col && act) {
          col.scrollTop = Math.max(0, act.offsetTop - col.clientHeight / 2 + act.offsetHeight / 2);
        }
      });
    }
  };
  if (timeBtn && timeMenu) {
    timeBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = timeMenu.classList.contains('hidden');
      closeAllRdvPopovers();
      if (willOpen) {
        renderTimePicker({ scrollSelected: false });
        positionFixedPopover(timeBtn, timeMenu, { minWidth: 214, maxWidth: 240 });
        ['#rdv-time-col-h', '#rdv-time-col-m'].forEach((sel) => {
          const col = timeMenu.querySelector(sel);
          const act = col?.querySelector('.active');
          if (col && act) {
            col.scrollTop = Math.max(0, act.offsetTop - col.clientHeight / 2 + act.offsetHeight / 2);
          }
        });
        timeBtn.setAttribute('aria-expanded', 'true');
      }
    };
  }

  $$('[data-rdv-pay]').forEach((btn) => {
    btn.onclick = () => {
      pickedPayStatus = btn.dataset.rdvPay;
      $$('[data-rdv-pay]').forEach((el) => {
        const active = el.dataset.rdvPay === pickedPayStatus;
        el.classList.toggle('is-selected', active);
        el.setAttribute('aria-pressed', active ? 'true' : 'false');
        const chk = el.querySelector('.rdv-pay-check');
        if (chk) chk.textContent = active ? '✓' : '';
      });
    };
  });

  const autoUpdateTitle = () => {
    if (titleManuallyEdited) return;
    const c = contacts.find((x) => x.id === contactSel.value);
    const motif = motifInp.value.trim() || 'Rendez-vous';
    if (c) {
      const name = `${c.prenom || ''} ${c.nom || ''}`.trim() || c.fullName;
      titleInp.value = `${motif} — ${name}`;
    } else {
      titleInp.value = motif;
    }
    titleInp.parentElement?.classList.toggle('has-value', titleInp.value.length > 0);
  };

  const applyContactSelection = (cid) => {
    const picked = contacts.find((x) => x.id === cid) || null;
    if (contactSel) contactSel.value = picked ? picked.id : '';
    if (contactText) contactText.value = fmtContactComboLabel(picked);
    if (contactClearBtn) contactClearBtn.classList.toggle('hidden', !(contactText && contactText.value.length > 0));
    if (picked) setContactError(false);
    if (isEdit) {
      const motif = motifInp.value.trim() || 'Rendez-vous';
      if (picked) {
        const name = `${picked.prenom || ''} ${picked.nom || ''}`.trim() || picked.fullName;
        titleInp.value = `${motif} — ${name}`;
        titleInp.parentElement?.classList.toggle('has-value', titleInp.value.length > 0);
      }
    } else {
      autoUpdateTitle();
    }
    closeContactMenu();
  };

  const renderContactMenu = (queryRaw = '') => {
    if (!contactMenu) return;
    const curId = contactSel?.value || '';
    const curObj = contacts.find((x) => x.id === curId) || null;
    const q = normalizeText(queryRaw);
    const qDigits = String(queryRaw || '').replace(/[^0-9+]/g, '');
    const isExactCurrent = curObj && normalizeText(fmtContactComboLabel(curObj)) === q;
    const list =
      !q || isExactCurrent
        ? contacts
        : contacts.filter((c) => {
            const hay = normalizeText(
              `${getContactDisplayName(c)} ${c.phoneDisplay || ''} ${c.phone || ''} ${c.email || ''}`
            );
            if (hay.includes(q)) return true;
            if (qDigits.length >= 2) {
              const pDigits = `${c.phone || ''} ${c.phoneDisplay || ''}`.replace(/[^0-9+]/g, '');
              if (pDigits.includes(qDigits)) return true;
            }
            return false;
          });
    contactFiltered = list;
    if (contactFocusIdx >= list.length) contactFocusIdx = list.length - 1;

    const rowsHtml = list.length
      ? list
          .map((c, idx) => {
            const isCur = c.id === curId;
            const isKbd = idx === contactFocusIdx;
            return `
              <button type="button" data-pick-rdv-contact="${escapeHtml(c.id)}" class="glass-dd-item ${isCur || isKbd ? 'active' : ''}" style="gap:10px;">
                <span style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <span style="display:inline-flex;align-items:center;justify-content:center;width:20px;flex-shrink:0;line-height:1;">${srcIco(c.source)}</span>
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(getContactDisplayName(c))}</span>
                </span>
                <span style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                  ${c.phoneDisplay ? `<span class="mono" style="font-size:11.5px;opacity:0.75;">${escapeHtml(c.phoneDisplay)}</span>` : ''}
                  ${isCur ? '<span>✓</span>' : ''}
                </span>
              </button>`;
          })
          .join('')
      : `<div style="padding:10px 12px;font-size:12px;color:var(--text-dim);text-align:center;">Aucun contact correspondant à « ${escapeHtml(queryRaw.trim())} »</div>`;

    contactMenu.innerHTML = rowsHtml;
    contactMenu.querySelectorAll('[data-pick-rdv-contact]').forEach((btn) => {
      btn.onmousedown = (e) => e.preventDefault();
      btn.onclick = (e) => {
        e.stopPropagation();
        applyContactSelection(btn.dataset.pickRdvContact || '');
      };
    });
  };

  const openContactMenu = (queryRaw = '') => {
    if (!contactMenu || !contactText) return;
    closeDateMenu();
    closeTimeMenu();
    closeDurMenu();
    closeLocMenu();
    renderContactMenu(queryRaw);
    positionFixedPopover(contactText, contactMenu, { matchWidth: true });
    contactText.setAttribute('aria-expanded', 'true');
  };

  if (contactText && contactMenu) {
    contactText.onfocus = () => openContactMenu(contactText.value);
    contactText.onclick = (e) => {
      e.stopPropagation();
      openContactMenu(contactText.value);
    };
    contactText.oninput = () => {
      const val = contactText.value;
      if (contactClearBtn) contactClearBtn.classList.toggle('hidden', val.length === 0);
      const curObj = contacts.find((x) => x.id === (contactSel?.value || '')) || null;
      if (contactSel && (!curObj || normalizeText(fmtContactComboLabel(curObj)) !== normalizeText(val))) {
        contactSel.value = '';
      }
      setContactError(false);
      contactFocusIdx = 0;
      openContactMenu(val);
    };
    contactText.onkeydown = (e) => {
      const isOpen = !contactMenu.classList.contains('hidden');
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!isOpen) {
          contactFocusIdx = 0;
          openContactMenu(contactText.value);
        } else if (contactFiltered.length) {
          contactFocusIdx = (contactFocusIdx + 1) % contactFiltered.length;
          renderContactMenu(contactText.value);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (isOpen && contactFiltered.length) {
          contactFocusIdx = contactFocusIdx <= 0 ? contactFiltered.length - 1 : contactFocusIdx - 1;
          renderContactMenu(contactText.value);
        }
      } else if (e.key === 'Enter' && isOpen) {
        e.preventDefault();
        const pick = contactFiltered[contactFocusIdx >= 0 ? contactFocusIdx : 0];
        if (pick) applyContactSelection(pick.id);
        else closeContactMenu();
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeContactMenu();
      }
    };
  }
  if (contactClearBtn) {
    contactClearBtn.onclick = (e) => {
      e.stopPropagation();
      applyContactSelection('');
      if (contactText) {
        contactText.focus();
        openContactMenu('');
      }
    };
  }
  if (contactToggleBtn && contactMenu) {
    contactToggleBtn.onclick = (e) => {
      e.stopPropagation();
      if (contactMenu.classList.contains('hidden')) {
        if (contactText) contactText.focus();
        openContactMenu('');
      } else {
        closeContactMenu();
      }
    };
  }

  titleInp.oninput = () => {
    titleManuallyEdited = titleInp.value.trim().length > 0;
  };
  motifInp.oninput = autoUpdateTitle;

  $('#btn-modal-close').onclick = closeModal;
  $('#btn-modal-cancel').onclick = closeModal;

  const syncLocPresetUi = () => {
    locInput.parentElement?.classList.toggle('has-value', locInput.value.length > 0);
    const curVal = locInput.value.trim();
    popoverHost.querySelectorAll('[data-fill-rdv-addr]').forEach((b) => {
      const isAct = b.dataset.fillRdvAddr === curVal;
      b.classList.toggle('active', isAct);
      const chk = b.querySelector('.rdv-addr-chk');
      if (chk) chk.textContent = isAct ? '✓' : '';
    });
  };
  if (locMenuBtn && locMenu) {
    locMenuBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = locMenu.classList.contains('hidden');
      closeAllRdvPopovers();
      if (willOpen) {
        positionFixedPopover(locMenuBtn, locMenu, { preferUp: true, minWidth: 255, maxWidth: 340, alignRight: true });
        locMenuBtn.setAttribute('aria-expanded', 'true');
      }
    };
  }
  locInput.oninput = () => {
    locationManuallyEdited = locInput.value.trim().length > 0;
    if (locAutoHint) locAutoHint.textContent = '';
    syncLocPresetUi();
  };
  attachAddressAutocomplete(locInput, {
    onSelect: () => {
      locationManuallyEdited = true;
      if (locAutoHint) locAutoHint.textContent = '';
      syncLocPresetUi();
    }
  });

  popoverHost.querySelectorAll('[data-fill-rdv-addr]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      locationManuallyEdited = true;
      if (locAutoHint) locAutoHint.textContent = '';
      locInput.value = btn.dataset.fillRdvAddr;
      syncLocPresetUi();
      closeLocMenu();
    };
  });

  const handleDateChange = () => {
    const pickedIso = dateInp?.value;
    if (!pickedIso) return;
    const pickedDt = parseLocalIsoDate(pickedIso);
    if (dateWarn) dateWarn.classList.toggle('hidden', !isDateClosed(pickedDt));
    if (!isEdit && !locationManuallyEdited) {
      const info = getAddressTagForDate(app.settings, pickedDt);
      locInput.value = info?.tag?.value || getDefaultAddressValue(app.settings);
      syncLocPresetUi();
      if (locAutoHint) locAutoHint.textContent = formatAutoAddrHint(info);
    }
  };

  const delBtn = $('#btn-delete-rdv');
  if (delBtn && isEdit) {
    delBtn.onclick = async () => {
      if (!window.confirm(`Supprimer le rendez-vous « ${existingEv.title} » ?`)) return;
      try {
        if (existingEv.source === 'google' && !app.settings.demoMode && navigator.onLine) {
          await deleteGoogleCalendarEvent(existingEv.calendarId, existingEv.id);
        }
        app.store.googleEventsCache = (app.store.googleEventsCache || []).filter(
          (ev) => ev.key !== existingEv.key
        );
        app.store.localEvents = (app.store.localEvents || []).filter(
          (ev) => ev.key !== existingEv.key
        );
        delete app.store.eventContactLinks[existingEv.key];
        delete app.store.reminderStates[existingEv.key];
        await saveStore();
        closeModal();
        showToast('Rendez-vous supprimé ✓');
        renderApp();
      } catch (err) {
        showToast(`Erreur suppression RDV : ${err.message}`);
      }
    };
  }

  $('#frm-new-rdv').onsubmit = async (e) => {
    e.preventDefault();
    const contactId = (contactSel.value || '').trim();
    const contactObj = contacts.find((c) => c.id === contactId) || null;
    if (!contactObj) {
      setContactError(true);
      if (contactText) {
        contactText.focus();
        openContactMenu(contactText.value);
      }
      return;
    }
    const dateVal = $('#rdv-date').value;
    const timeVal = $('#rdv-time').value;
    const durMin = Number($('#rdv-duration').value || 60);
    const startDt = new Date(`${dateVal}T${timeVal}:00`);
    const endDt = new Date(startDt.getTime() + durMin * 60000);
    const calId = $('#rdv-calendar').value;
    const calObj = calendars.find((c) => c.id === calId);

    const location = $('#rdv-location').value.trim();
    const motif = motifInp.value.trim();
    const contactName = `${contactObj.prenom || ''} ${contactObj.nom || ''}`.trim() || contactObj.fullName;
    const title = titleInp.value.trim() || `${motif || 'Rendez-vous'} — ${contactName}`;
    let description = $('#rdv-desc').value.trim();
    if (!isEdit && contactObj && !description.includes(contactObj.phoneDisplay)) {
      description = `${description ? description + '\n' : ''}Contact : ${getContactDisplayName(contactObj)} (${contactObj.phoneDisplay})`;
    }

    try {
      if (isEdit) {
        const oldKey = existingEv.key;
        let newKey = oldKey;
        const canWriteGoogle = !app.settings.demoMode && navigator.onLine && isRealGoogleCalendar(calObj);

        if (canWriteGoogle) {
          const tok = await ensureGoogleToken(APP_CONFIG.googleClientId, {
            interactive: true
          });
          if (!tok.token) throw new Error('Reconnexion Google annulée');

          if (existingEv.source === 'google') {
            const updated = await updateGoogleCalendarEvent(
              existingEv.calendarId,
              existingEv.id,
              {
                title,
                location,
                description,
                motif,
                contactId,
                start: startDt.toISOString(),
                end: endDt.toISOString()
              },
              { newCalendarId: calId }
            );
            const finalCalId = updated.targetCalendarId || calId;
            newKey = `${finalCalId}::${updated.id || existingEv.id}`;

            const nextEv = {
              ...existingEv,
              key: newKey,
              calendarId: finalCalId,
              calendarName: calObj?.summary || existingEv.calendarName,
              calendarColor: calObj?.backgroundColor || existingEv.calendarColor,
              isDedicatedCalendar: Boolean(calObj?.isDedicated),
              title,
              motif,
              babelMotif: motif,
              description,
              location,
              start: startDt.toISOString(),
              end: endDt.toISOString(),
              babelContactId: contactId || null
            };

            app.store.googleEventsCache = (app.store.googleEventsCache || []).map((ev) =>
              ev.key === oldKey ? nextEv : ev
            );
          } else {
            // Promote a previously local-only event straight into Google Calendar on edit!
            const created = await createGoogleCalendarEvent(calId, {
              title,
              location,
              description,
              motif,
              contactId,
              start: startDt.toISOString(),
              end: endDt.toISOString()
            });
            newKey = `${calId}::${created.id}`;
            app.store.localEvents = (app.store.localEvents || []).filter((ev) => ev.key !== oldKey);
            app.store.googleEventsCache.push({
              key: newKey,
              id: created.id,
              calendarId: calId,
              calendarName: calObj.summary,
              calendarColor: calObj.backgroundColor || '#10b981',
              isDedicatedCalendar: Boolean(calObj.isDedicated),
              title,
              motif,
              babelMotif: motif,
              description,
              location,
              start: startDt.toISOString(),
              end: endDt.toISOString(),
              babelContactId: contactId || null,
              htmlLink: created.htmlLink || '',
              source: 'google'
            });
          }
        } else {
          const effectiveCalId = calObj?.id || existingEv.calendarId;
          newKey = `${effectiveCalId}::${existingEv.id}`;
          const nextEv = {
            ...existingEv,
            key: newKey,
            calendarId: effectiveCalId,
            calendarName: calObj?.summary || existingEv.calendarName,
            calendarColor: calObj?.backgroundColor || existingEv.calendarColor,
            isDedicatedCalendar: Boolean(calObj?.isDedicated),
            title,
            motif,
            babelMotif: motif,
            description,
            location,
            start: startDt.toISOString(),
            end: endDt.toISOString(),
            babelContactId: contactId || null
          };
          app.store.localEvents = (app.store.localEvents || []).map((ev) =>
            ev.key === oldKey ? nextEv : ev
          );
        }

        // Migrate link & reminder state if calendar changed
        if (newKey !== oldKey) {
          if (app.store.reminderStates[oldKey]) {
            app.store.reminderStates[newKey] = { ...app.store.reminderStates[oldKey], updatedAt: Date.now() };
            delete app.store.reminderStates[oldKey];
          }
          delete app.store.eventContactLinks[oldKey];
        }
        if (contactId) {
          app.store.eventContactLinks[newKey] = { contactId, updatedAt: Date.now() };
        } else {
          delete app.store.eventContactLinks[newKey];
        }
        const prevRem = app.store.reminderStates[newKey] || {};
        app.store.reminderStates[newKey] = {
          ...prevRem,
          paymentStatus: pickedPayStatus,
          updatedAt: Date.now()
        };

        await saveStore();
        closeModal();
        showToast(
          canWriteGoogle
            ? `Rendez-vous mis à jour dans le calendrier Google (« ${calObj.summary} ») ✓`
            : 'Rendez-vous mis à jour localement ✓'
        );
        renderApp();
        return;
      }

      let createdKey = '';
      let createdInGoogle = false;
      const shouldPushGoogle = !app.settings.demoMode && navigator.onLine && isRealGoogleCalendar(calObj);

      if (shouldPushGoogle) {
        const tok = await ensureGoogleToken(APP_CONFIG.googleClientId, {
          interactive: true
        });
        if (!tok.token) throw new Error('Reconnexion Google annulée — RDV non créé');

        const created = await createGoogleCalendarEvent(calId, {
          title,
          location,
          description,
          motif,
          contactId,
          start: startDt.toISOString(),
          end: endDt.toISOString()
        });
        createdKey = `${calId}::${created.id}`;
        createdInGoogle = true;
        app.store.googleEventsCache.push({
          key: createdKey,
          id: created.id,
          calendarId: calId,
          calendarName: calObj.summary,
          calendarColor: calObj.backgroundColor || '#10b981',
          isDedicatedCalendar: Boolean(calObj.isDedicated),
          title,
          motif,
          babelMotif: motif,
          description,
          location,
          start: startDt.toISOString(),
          end: endDt.toISOString(),
          babelContactId: contactId || null,
          htmlLink: created.htmlLink || '',
          source: 'google'
        });
      } else {
        const localId = 'loc_' + Date.now();
        const effectiveCalId = calObj?.id || 'demo-babel-echo';
        createdKey = `${effectiveCalId}::${localId}`;
        app.store.localEvents.push({
          key: createdKey,
          id: localId,
          calendarId: effectiveCalId,
          calendarName: calObj?.summary || 'Babel Echo',
          calendarColor: calObj?.backgroundColor || '#10b981',
          isDedicatedCalendar: true,
          title,
          motif,
          babelMotif: motif,
          description,
          location,
          start: startDt.toISOString(),
          end: endDt.toISOString(),
          babelContactId: contactId || null,
          source: app.settings.demoMode ? 'demo' : 'local'
        });
      }

      if (contactId && createdKey) {
        app.store.eventContactLinks[createdKey] = { contactId, updatedAt: Date.now() };
      }
      if (createdKey) {
        const prevRem = app.store.reminderStates[createdKey] || {};
        app.store.reminderStates[createdKey] = {
          ...prevRem,
          paymentStatus: pickedPayStatus,
          updatedAt: Date.now()
        };
      }

      await saveStore();
      if (app.nav === 'agenda' && dateVal) {
        app.agendaDate = dateVal;
      }
      closeModal();
      showToast(
        createdInGoogle
          ? `Rendez-vous créé dans le calendrier Google (« ${calObj.summary} ») ✓`
          : app.settings.demoMode
            ? 'Rendez-vous créé (mode démo) ✓'
            : 'Rendez-vous enregistré localement (cliquez Synchro pour l\'envoyer vers Google)'
      );
      renderApp();
    } catch (err) {
      showToast(`Erreur RDV : ${err.message}`);
    }
  };
}

function openContactEditorModal(contactId = null, { linkToEventKey = null } = {}) {
  const existingApp = (app.store.appContacts || []).find((c) => c.id === contactId);
  const existingPhone = (app.store.phoneContacts || []).find((c) => c.id === contactId);
  const existing = existingApp || existingPhone || null;
  const templates = app.store.templates?.length ? app.store.templates : DEFAULT_TEMPLATES;

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${existing ? 'Modifier le contact' : 'Nouveau contact (Répertoire Babel Echo)'}</h3>
        <p class="modal-sub">Stocké localement et synchronisé entre Windows et Android via votre stockage en ligne.</p>
      </div>
      <button type="button" class="icon-btn" id="btn-modal-close">✕</button>
    </div>

    <form id="frm-contact" style="display:flex;flex-direction:column;gap:11px;">
      <div class="form-grid-2">
        <label class="field-col">
          <span>Civilité</span>
          <select id="cnt-civ" class="glass-select">
            <option value="" ${!existing?.civilite ? 'selected' : ''}>—</option>
            <option value="Mme" ${existing?.civilite === 'Mme' ? 'selected' : ''}>Mme</option>
            <option value="M." ${existing?.civilite === 'M.' ? 'selected' : ''}>M.</option>
            <option value="Dr" ${existing?.civilite === 'Dr' ? 'selected' : ''}>Dr</option>
          </select>
        </label>
        <label class="field-col">
          <span>Téléphone mobile *</span>
          <input id="cnt-phone" type="tel" class="glass-input mono" required value="${escapeHtml(existing?.phone || '')}" placeholder="06 12 34 56 78" />
        </label>
      </div>

      <div class="form-grid-2">
        <label class="field-col">
          <span>Prénom *</span>
          <input id="cnt-prenom" type="text" class="glass-input" required value="${escapeHtml(existing?.prenom || '')}" />
        </label>
        <label class="field-col">
          <span>Nom</span>
          <input id="cnt-nom" type="text" class="glass-input" value="${escapeHtml(existing?.nom || '')}" />
        </label>
      </div>

      <div class="form-grid-2">
        <label class="field-col">
          <span>E-mail (optionnel)</span>
          <input id="cnt-email" type="email" class="glass-input" value="${escapeHtml(existing?.email || '')}" />
        </label>
        <label class="field-col">
          <span>Modèle SMS préféré</span>
          <select id="cnt-tpl" class="glass-select">
            <option value="">Automatique</option>
            ${templates
              .map(
                (tpl) =>
                  `<option value="${escapeHtml(tpl.id)}" ${existing?.defaultTemplateId === tpl.id ? 'selected' : ''}>${escapeHtml(tpl.name)}</option>`
              )
              .join('')}
          </select>
        </label>
      </div>

      <label class="field-col">
        <span>Adresse postale (optionnelle)</span>
        <input id="cnt-address" type="text" class="glass-input" value="${escapeHtml(existing?.address || '')}" placeholder="Ex : 14 rue des Lilas, 69003 Lyon" />
      </label>

      <label class="field-col">
        <span>Note</span>
        <input id="cnt-note" type="text" class="glass-input" value="${escapeHtml(existing?.note || '')}" />
      </label>

      <div class="modal-footer">
        ${existing ? `<button type="button" class="glass-btn glass-btn-danger" id="btn-delete-contact">${t('delete')}</button>` : ''}
        <button type="button" class="glass-btn" id="btn-modal-cancel">${t('cancel')}</button>
        <button type="submit" class="glass-btn glass-btn-primary">💾 ${t('save')}</button>
      </div>
    </form>
  `);

  $('#btn-modal-close').onclick = closeModal;
  $('#btn-modal-cancel').onclick = closeModal;

  const delBtn = $('#btn-delete-contact');
  if (delBtn && existing) {
    delBtn.onclick = async () => {
      app.store.appContacts = (app.store.appContacts || []).filter((c) => c.id !== existing.id);
      app.store.phoneContacts = (app.store.phoneContacts || []).filter((c) => c.id !== existing.id);
      await saveStore();
      closeModal();
      showToast('Contact supprimé');
      renderApp();
    };
  }

  $('#frm-contact').onsubmit = async (e) => {
    e.preventDefault();
    const record = {
      id: existing?.id || `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      civilite: $('#cnt-civ').value,
      prenom: $('#cnt-prenom').value.trim(),
      nom: $('#cnt-nom').value.trim(),
      phone: normalizePhone($('#cnt-phone').value, app.settings.defaultCountryCode),
      email: $('#cnt-email').value.trim().toLowerCase(),
      address: ($('#cnt-address')?.value || '').trim(),
      defaultTemplateId: $('#cnt-tpl').value,
      note: $('#cnt-note').value.trim(),
      source: existingPhone ? 'phone' : 'app',
      updatedAt: Date.now()
    };

    const targetList = existingPhone ? app.store.phoneContacts : app.store.appContacts;
    const idx = targetList.findIndex((c) => c.id === record.id);
    if (idx >= 0) targetList[idx] = record;
    else targetList.push(record);

    if (linkToEventKey) {
      app.store.eventContactLinks[linkToEventKey] = { contactId: record.id, updatedAt: Date.now() };
    }

    await saveStore();
    closeModal();
    showToast(existing ? 'Contact mis à jour ✓' : 'Contact ajouté au répertoire Babel Echo ✓');
    renderApp();
  };
}

function openCreateContactModal() {
  const googleSession = getGoogleSession();
  const googleAvailable = Boolean(app.settings.demoMode || googleSession.connected);
  let dest = googleAvailable && app.contactSourceFilter === 'google' ? 'google' : 'app';

  const allGroups = app.store.googleContactGroupsCache || [];
  const keptIds = getEffectiveSelectedGoogleGroupIds();
  const writableGroupFilter = (g) =>
    (g && g.groupType !== 'SYSTEM_CONTACT_GROUP') || g?.id === 'contactGroups/starred';
  const selectableGroups = allGroups.filter(writableGroupFilter);
  const keptSelectable = selectableGroups.filter((g) => keptIds.includes(g.id));
  const groupChoices = keptSelectable.length ? keptSelectable : selectableGroups;

  let pickedGroupIds =
    app.contactGoogleGroupFilter !== 'all' && groupChoices.some((g) => g.id === app.contactGoogleGroupFilter)
      ? [app.contactGoogleGroupFilter]
      : keptSelectable.length
        ? [keptSelectable[0].id]
        : [];

  const formValues = { prenom: '', nom: '', phone: '', email: '', address: '' };

  const renderForm = () => {
    openModal(`
      <div class="modal-header">
        <div>
          <h3 class="modal-title">👤 Nouveau contact</h3>
          <p class="modal-sub">Choisissez où enregistrer ce contact puis renseignez ses coordonnées.</p>
        </div>
        <button type="button" class="icon-btn" id="btn-modal-close">✕</button>
      </div>

      <form id="frm-new-contact" style="display:flex;flex-direction:column;gap:12px;">
        <div class="field-col">
          <span class="field-label" style="margin:0;">Répertoire de stockage</span>
          <div class="dest-pick-grid" role="radiogroup" aria-label="Répertoire de stockage">
            <button type="button" data-nc-dest="app" aria-pressed="${dest === 'app' ? 'true' : 'false'}" class="dest-pick-card ${dest === 'app' ? 'is-selected' : ''}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:700;font-size:13px;">
                <span>✦ Babel Echo</span>
                ${dest === 'app' ? '<span>✓</span>' : ''}
              </div>
              <span style="font-size:11.5px;color:var(--text-muted);line-height:1.35;">Répertoire privé Babel Echo</span>
            </button>
            <button type="button" data-nc-dest="google" ${!googleAvailable ? 'disabled' : ''} aria-pressed="${dest === 'google' ? 'true' : 'false'}" class="dest-pick-card ${dest === 'google' ? 'is-selected' : ''}" title="${googleAvailable ? 'Enregistrer dans vos contacts Google' : 'Connectez un compte Google dans Comptes & Synchro'}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:700;font-size:13px;">
                <span>🔵 Google</span>
                ${dest === 'google' ? '<span>✓</span>' : !googleAvailable ? '<span style="font-size:10.5px;color:#fbbf24;">Compte requis</span>' : ''}
              </div>
              <span style="font-size:11.5px;color:var(--text-muted);line-height:1.35;">${googleAvailable ? 'Enregistré dans Google Contacts' : 'Connectez un compte Google'}</span>
            </button>
          </div>
        </div>

        ${
          dest === 'google' && groupChoices.length
            ? `<div class="field-col">
                <span class="field-label" style="margin:0;">Groupes Google</span>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${groupChoices
                    .map((g) => {
                      const sel = pickedGroupIds.includes(g.id);
                      return `<button type="button" data-nc-grp="${escapeHtml(g.id)}" class="nc-grp-chip ${sel ? 'is-selected' : ''}"><span>${sel ? '✓' : '+'}</span><span>🏷 ${escapeHtml(g.name)}</span></button>`;
                    })
                    .join('')}
                </div>
              </div>`
            : ''
        }

        <div class="form-grid-2">
          <label class="field-col">
            <span>Prénom *</span>
            <input id="nc-prenom" type="text" class="glass-input" required value="${escapeHtml(formValues.prenom)}" placeholder="Ex : Claire" />
          </label>
          <label class="field-col">
            <span>Nom *</span>
            <input id="nc-nom" type="text" class="glass-input" required value="${escapeHtml(formValues.nom)}" placeholder="Ex : Martin" />
          </label>
        </div>

        <label class="field-col">
          <span>Numéro de téléphone *</span>
          <input id="nc-phone" type="tel" class="glass-input mono" required value="${escapeHtml(formValues.phone)}" placeholder="Ex : 06 12 34 56 78" />
        </label>

        <label class="field-col">
          <span>Adresse e-mail <span style="color:var(--text-dim);">(optionnel)</span></span>
          <input id="nc-email" type="email" class="glass-input" value="${escapeHtml(formValues.email)}" placeholder="Ex : claire.martin@exemple.fr" />
        </label>

        <label class="field-col">
          <span>Adresse postale <span style="color:var(--text-dim);">(optionnelle)</span></span>
          <input id="nc-address" type="text" class="glass-input" value="${escapeHtml(formValues.address)}" placeholder="Ex : 14 rue des Lilas, 69003 Lyon" />
        </label>

        <div class="modal-footer">
          <button type="button" class="glass-btn" id="btn-modal-cancel">${t('cancel')}</button>
          <button type="submit" id="btn-nc-submit" class="glass-btn glass-btn-primary">✓ Créer le contact</button>
        </div>
      </form>
    `);

    const addrInput = $('#nc-address');
    if (addrInput) attachAddressAutocomplete(addrInput);

    const syncDraft = () => {
      formValues.prenom = $('#nc-prenom')?.value || '';
      formValues.nom = $('#nc-nom')?.value || '';
      formValues.phone = $('#nc-phone')?.value || '';
      formValues.email = $('#nc-email')?.value || '';
      formValues.address = $('#nc-address')?.value || '';
    };

    $('#btn-modal-close').onclick = closeModal;
    $('#btn-modal-cancel').onclick = closeModal;

    $$('[data-nc-dest]').forEach((btn) => {
      btn.onclick = () => {
        if (btn.disabled) return;
        syncDraft();
        dest = btn.dataset.ncDest;
        renderForm();
      };
    });

    $$('[data-nc-grp]').forEach((btn) => {
      btn.onclick = () => {
        syncDraft();
        const gid = btn.dataset.ncGrp;
        if (pickedGroupIds.includes(gid)) {
          pickedGroupIds = pickedGroupIds.filter((x) => x !== gid);
        } else {
          pickedGroupIds = [...pickedGroupIds, gid];
        }
        renderForm();
      };
    });

    $('#frm-new-contact').onsubmit = async (e) => {
      e.preventDefault();
      syncDraft();
      const prenom = formValues.prenom.trim();
      const nom = formValues.nom.trim();
      const phone = normalizePhone(formValues.phone, app.settings.defaultCountryCode);
      const email = formValues.email.trim().toLowerCase();
      const address = formValues.address.trim();
      if (!prenom || !nom || !phone) {
        showToast('Renseignez le prénom, le nom et le numéro de téléphone.');
        return;
      }

      const submitBtn = $('#btn-nc-submit');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Enregistrement…';
      }

      try {
        if (dest === 'google') {
          let createdContact;
          if (!app.settings.demoMode && navigator.onLine) {
            try {
              createdContact = await createGoogleContact(
                { prenom, nom, phone, email, address, groupIds: pickedGroupIds },
                app.settings.defaultCountryCode
              );
            } catch (err) {
              if (err?.status === 403 || /403|insufficient|permission|scope/i.test(err?.message || '')) {
                showToast('Autorisation d’écriture Google Contacts requise…');
                const tok = await ensureGoogleToken(APP_CONFIG.googleClientId, {
                  interactive: true,
                  forceConsent: true
                });
                if (!tok.token) throw new Error('Autorisation Google annulée');
                createdContact = await createGoogleContact(
                  { prenom, nom, phone, email, address, groupIds: pickedGroupIds },
                  app.settings.defaultCountryCode
                );
              } else {
                throw err;
              }
            }
          } else {
            createdContact = {
              id: `google_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              civilite: '',
              prenom,
              nom,
              phone,
              email,
              address,
              note: '',
              groupIds: [...pickedGroupIds],
              source: 'google',
              updatedAt: Date.now()
            };
          }

          app.store.googleContactsCache = [createdContact, ...(app.store.googleContactsCache || [])];

          if (Array.isArray(app.settings.selectedGoogleGroupIds) && createdContact.groupIds?.length) {
            const nextSel = Array.from(new Set([...app.settings.selectedGoogleGroupIds, ...createdContact.groupIds]));
            app.settings.selectedGoogleGroupIds = nextSel;
            await saveSettings({ pushCloud: true });
          }
          if (!getEnabledDirectories().google) {
            app.settings.enabledDirectories = { ...getEnabledDirectories(), google: true };
            await saveSettings({ pushCloud: true });
          }
          await saveStore({ pushDrive: false });
          if (app.contactOnlyActive) app.contactOnlyActive = false;
          if (app.contactOnlyUnpaid) app.contactOnlyUnpaid = false;
          closeModal();
          showToast(`Contact « ${prenom} ${nom} » créé dans Google ✓`);
          renderApp();
          return;
        }

        const record = {
          id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          civilite: '',
          prenom,
          nom,
          phone,
          email,
          address,
          defaultTemplateId: '',
          note: '',
          source: 'app',
          updatedAt: Date.now()
        };
        app.store.appContacts = [record, ...(app.store.appContacts || [])];
        if (!getEnabledDirectories().app) {
          app.settings.enabledDirectories = { ...getEnabledDirectories(), app: true };
          await saveSettings({ pushCloud: true });
        }
        await saveStore();
        if (app.contactOnlyActive) app.contactOnlyActive = false;
        if (app.contactOnlyUnpaid) app.contactOnlyUnpaid = false;
        closeModal();
        showToast(`Contact « ${prenom} ${nom} » enregistré dans Babel Echo ✓`);
        renderApp();
      } catch (err) {
        console.error('Create contact error:', err);
        showToast(`Erreur lors de la création : ${err?.message || err}`);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = '✓ Créer le contact';
        }
      }
    };
  };

  renderForm();
  setTimeout(() => $('#nc-prenom')?.focus(), 20);
}

function openCsvImportModal(rawText, fileName = 'contacts.csv') {
  let parsed = parseCsvTable(rawText);
  if (!parsed.rows.length) {
    showToast('Le fichier CSV est vide ou illisible.');
    return;
  }

  let delimiter = parsed.delimiter;
  let hasHeader = detectCsvHasHeader(parsed.rows);
  let mapping = detectCsvColumnMapping(parsed.rows, hasHeader);
  let duplicateMode = 'update'; // update | skip | add

  const fieldDefs = [
    { key: 'prenom', label: 'Prénom' },
    { key: 'nom', label: 'Nom' },
    { key: 'fullName', label: 'Nom complet (si 1 colonne)' },
    { key: 'phone', label: 'Téléphone mobile' },
    { key: 'civilite', label: 'Civilité' },
    { key: 'email', label: 'E-mail' },
    { key: 'note', label: 'Note' }
  ];

  const getColumnLabel = (colIdx) => {
    const headerVal = hasHeader ? parsed.rows[0]?.[colIdx] || '' : '';
    const sampleRow = hasHeader ? parsed.rows[1] : parsed.rows[0];
    const sampleVal = sampleRow?.[colIdx] || '';
    const shortSample = sampleVal.length > 24 ? `${sampleVal.slice(0, 24)}…` : sampleVal;
    if (headerVal) {
      return shortSample ? `Col ${colIdx + 1} · ${headerVal} (ex: ${shortSample})` : `Col ${colIdx + 1} · ${headerVal}`;
    }
    return shortSample ? `Col ${colIdx + 1} (ex: ${shortSample})` : `Col ${colIdx + 1}`;
  };

  const renderModalContent = () => {
    const built = buildAppContactsFromCsv({
      rows: parsed.rows,
      hasHeader,
      mapping,
      defaultCountryCode: app.settings.defaultCountryCode
    });
    const previewContacts = built.contacts.slice(0, 5);
    const totalDataRows = built.totalRows;

    openModal(
      `
      <div class="modal-header">
        <div>
          <h3 class="modal-title">📄 Importer un fichier CSV dans le répertoire Babel Echo</h3>
          <p class="modal-sub">
            <strong>${escapeHtml(fileName)}</strong> · ${totalDataRows} ligne(s) de données · ${parsed.columnCount} colonne(s) détectée(s).
          </p>
        </div>
        <button type="button" class="icon-btn" id="btn-modal-close">✕</button>
      </div>

      <div class="csv-options-bar">
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;">
          <span>Séparateur :</span>
          <select id="csv-delimiter" class="glass-select" style="width:auto;padding:5px 9px;font-size:12.5px;">
            <option value=";" ${delimiter === ';' ? 'selected' : ''}>Point-virgule ( ; )</option>
            <option value="," ${delimiter === ',' ? 'selected' : ''}>Virgule ( , )</option>
            <option value="\t" ${delimiter === '\t' ? 'selected' : ''}>Tabulation ( Tab )</option>
          </select>
        </label>

        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer;">
          <input id="csv-has-header" type="checkbox" ${hasHeader ? 'checked' : ''} />
          <span>1ère ligne = en-têtes</span>
        </label>

        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;">
          <span>Doublons :</span>
          <select id="csv-dup-mode" class="glass-select" style="width:auto;padding:5px 9px;font-size:12.5px;">
            <option value="update" ${duplicateMode === 'update' ? 'selected' : ''}>Mettre à jour</option>
            <option value="skip" ${duplicateMode === 'skip' ? 'selected' : ''}>Ignorer</option>
            <option value="add" ${duplicateMode === 'add' ? 'selected' : ''}>Tout ajouter</option>
          </select>
        </label>
      </div>

      <div class="field-col">
        <span style="font-weight:600;color:var(--text-muted);">Correspondance des colonnes (détection automatique)</span>
        <div class="csv-map-grid">
          ${fieldDefs
            .map(
              (f) => `
            <label class="field-col">
              <span>${escapeHtml(f.label)}</span>
              <select class="glass-select" data-csv-map="${f.key}" style="padding:7px 9px;font-size:12.5px;">
                <option value="-1" ${mapping[f.key] === -1 ? 'selected' : ''}>— Ignorer —</option>
                ${Array.from({ length: parsed.columnCount }, (_, idx) => idx)
                  .map(
                    (idx) =>
                      `<option value="${idx}" ${mapping[f.key] === idx ? 'selected' : ''}>${escapeHtml(getColumnLabel(idx))}</option>`
                  )
                  .join('')}
              </select>
            </label>`
            )
            .join('')}
        </div>
      </div>

      <div class="field-col">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span style="font-weight:600;color:var(--text-muted);">Aperçu (${previewContacts.length} sur ${built.contacts.length} contact(s) prêt(s))</span>
          <span style="font-size:12px;color:var(--text-dim);">
            ${built.skipped > 0 ? `${built.skipped} ligne(s) vide(s)/invalide(s) ignorée(s)` : 'Synchronisé Windows & Android via votre Drive actif'}
          </span>
        </div>
        ${
          !previewContacts.length
            ? `<div class="csv-preview-wrap" style="padding:14px;text-align:center;font-size:12.5px;color:var(--text-muted);">Aucun contact détecté avec cette correspondance. Sélectionnez au moins une colonne Nom/Prénom ou Téléphone.</div>`
            : `
          <div class="csv-preview-wrap">
            <table class="csv-preview-table">
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Téléphone</th>
                  <th>E-mail</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                ${previewContacts
                  .map(
                    (c) => `
                  <tr>
                    <td><strong>${escapeHtml(getContactDisplayName(c))}</strong></td>
                    <td class="mono">${escapeHtml(c.phone ? formatPhoneDisplay(c.phone) : '—')}</td>
                    <td>${escapeHtml(c.email || '—')}</td>
                    <td>${escapeHtml(c.note || '—')}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
        }
      </div>

      <div class="modal-footer">
        <button type="button" class="glass-btn" id="btn-modal-cancel">${t('cancel')}</button>
        <button type="button" class="glass-btn glass-btn-primary" id="btn-csv-confirm" ${!built.contacts.length ? 'disabled' : ''}>
          ✦ Importer ${built.contacts.length} contact(s) dans Babel Echo
        </button>
      </div>
    `,
      { wide: true }
    );

    $('#btn-modal-close').onclick = closeModal;
    $('#btn-modal-cancel').onclick = closeModal;

    $('#csv-delimiter').onchange = (e) => {
      delimiter = e.target.value;
      parsed = parseCsvTable(rawText, delimiter);
      hasHeader = detectCsvHasHeader(parsed.rows);
      mapping = detectCsvColumnMapping(parsed.rows, hasHeader);
      renderModalContent();
    };

    $('#csv-has-header').onchange = (e) => {
      hasHeader = e.target.checked;
      mapping = detectCsvColumnMapping(parsed.rows, hasHeader);
      renderModalContent();
    };

    $('#csv-dup-mode').onchange = (e) => {
      duplicateMode = e.target.value;
    };

    $$('[data-csv-map]').forEach((sel) => {
      sel.onchange = () => {
        mapping[sel.dataset.csvMap] = Number(sel.value);
        renderModalContent();
      };
    });

    const confirmBtn = $('#btn-csv-confirm');
    if (confirmBtn) {
      confirmBtn.onclick = async () => {
        if (!built.contacts.length) return;
        const { merged, addedCount, updatedCount, skippedDuplicates } = mergeImportedAppContacts(
          app.store.appContacts || [],
          built.contacts,
          {
            duplicateMode,
            defaultCountryCode: app.settings.defaultCountryCode
          }
        );
        app.store.appContacts = merged;
        app.contactSourceFilter = 'app';
        await saveStore();
        closeModal();
        const parts = [];
        if (addedCount) parts.push(`${addedCount} ajouté(s)`);
        if (updatedCount) parts.push(`${updatedCount} mis à jour`);
        if (skippedDuplicates) parts.push(`${skippedDuplicates} doublon(s) ignoré(s)`);
        showToast(`Répertoire Babel Echo : ${parts.join(', ') || 'aucune modification'} ✓`);
        renderApp();
      };
    }
  };

  renderModalContent();
}

/* -------------------- Lock Screen (Biometrics + PIN) -------------------- */

function showLockScreen() {
  if (!app.settings.pinHash && !app.settings.webauthnCredId) {
    app.nav = 'settings';
    app.settingsTab = 'security';
    renderApp();
    showToast('Activez la biométrie ou un code PIN dans Sécurité & Identité pour verrouiller l\'appli.');
    return;
  }
  app.pinBuffer = '';
  $('#lock-screen').classList.remove('hidden');
  $('#btn-unlock-bio').classList.toggle('hidden', !app.settings.webauthnCredId);
  $('#lock-pin-area').classList.toggle('hidden', !app.settings.pinHash);
  updatePinDisplay();
}

function updatePinDisplay() {
  const filled = '● '.repeat(app.pinBuffer.length);
  const empty = '○ '.repeat(Math.max(0, 4 - app.pinBuffer.length));
  $('#lock-pin-display').textContent = (filled + empty).trim();
}

async function submitPinUnlock() {
  const ok = await verifyPinHash(app.pinBuffer, app.settings.pinSalt, app.settings.pinHash);
  if (ok) {
    $('#lock-screen').classList.add('hidden');
    app.pinBuffer = '';
  } else {
    app.pinBuffer = '';
    updatePinDisplay();
    showToast('Code PIN incorrect');
  }
}

/* -------------------- View Event Binding -------------------- */

function bindActiveViewEvents() {
  // Relances View
  $$('[data-rfilter]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.filterStatus = btn.dataset.rfilter;
      app.openDropdown = null;
      renderApp();
    };
  });
  $$('[data-open-mob-relance-search]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.openDropdown = null;
      app.mobRelanceSearchOpen = true;
      renderApp();
      const ref = $('#inp-relance-search');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    };
  });
  $$('[data-close-mob-relance-search]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.search = '';
      app.mobRelanceSearchOpen = false;
      renderApp();
    };
  });

  $$('[data-viewmode]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.viewMode = btn.dataset.viewmode;
      await saveSettings({ pushCloud: true });
      renderApp();
    };
  });

  const searchInp = $('#inp-relance-search');
  if (searchInp) {
    searchInp.oninput = (e) => {
      app.search = e.target.value;
      renderApp();
      const ref = $('#inp-relance-search');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    };
  }

  const batchBtn = $('#btn-batch-prepare');
  if (batchBtn) {
    batchBtn.onclick = async () => {
      const items = getEnrichedEvents({ respectHorizon: true }).filter(
        (x) => x.status === 'to_prepare' && x.contact
      );
      for (const item of items) {
        const prev = app.store.reminderStates[item.event.key] || {};
        app.store.reminderStates[item.event.key] = {
          ...prev,
          templateId: item.template.id,
          customBody: item.bodyPlain,
          status: 'prepared',
          preparedAt: Date.now(),
          updatedAt: Date.now()
        };
      }
      await saveStore();
      showToast(`${items.length} relance(s) validée(s) et prêtes pour Android ✓`);
      renderApp();
    };
  }

  $$('[data-event-tpl]').forEach((sel) => {
    sel.onchange = async () => {
      const key = sel.dataset.eventTpl;
      const prev = app.store.reminderStates[key] || {};
      app.store.reminderStates[key] = {
        ...prev,
        templateId: sel.value,
        customBody: '',
        updatedAt: Date.now()
      };
      await saveStore();
      renderApp();
    };
  });

  $$('[data-mark-prepared]').forEach((btn) => {
    btn.onclick = async () => {
      const key = btn.dataset.markPrepared;
      const item = getEnrichedEvents({ respectHorizon: false }).find((x) => x.event.key === key);
      if (!item) return;
      const prev = app.store.reminderStates[key] || {};
      app.store.reminderStates[key] = {
        ...prev,
        templateId: item.template.id,
        customBody: item.bodyPlain,
        status: 'prepared',
        preparedAt: Date.now(),
        updatedAt: Date.now()
      };
      await saveStore();
      showToast('SMS validé et synchronisé pour Android ✓');
      renderApp();
    };
  });

  $$('[data-toggle-sent]').forEach((btn) => {
    btn.onclick = async () => {
      const key = btn.dataset.toggleSent;
      const prev = app.store.reminderStates[key] || {};
      const nextStatus = prev.status === 'sent' ? 'to_prepare' : 'sent';
      app.store.reminderStates[key] = {
        ...prev,
        status: nextStatus,
        sentAt: nextStatus === 'sent' ? Date.now() : null,
        updatedAt: Date.now()
      };
      await saveStore();
      showToast(nextStatus === 'sent' ? 'Relance marquée comme envoyée ✓' : 'Relance remise à préparer');
      renderApp();
    };
  });

  $$('[data-open-sms-modal]').forEach((btn) => {
    btn.onclick = () => openSmsCustomizeModal(btn.dataset.openSmsModal);
  });

  $$('[data-quick-sms]').forEach((btn) => {
    btn.onclick = async () => {
      const key = btn.dataset.quickSms;
      const item = getEnrichedEvents({ respectHorizon: false }).find((x) => x.event.key === key);
      if (!item?.contact) return;
      const uri = buildSmsUri(item.contact.phone, item.bodyPlain, app.settings.defaultCountryCode);
      const prev = app.store.reminderStates[key] || {};
      app.store.reminderStates[key] = {
        ...prev,
        templateId: item.template.id,
        status: 'sent',
        channel: 'sms',
        sentAt: Date.now(),
        updatedAt: Date.now()
      };
      await saveStore();
      window.location.href = uri;
      showToast('SMS prêt dans l\'appli native · Marqué envoyé ✓');
      renderApp();
    };
  });

  $$('[data-quick-wa]').forEach((btn) => {
    btn.onclick = async () => {
      const key = btn.dataset.quickWa;
      const item = getEnrichedEvents({ respectHorizon: false }).find((x) => x.event.key === key);
      if (!item?.contact) return;
      const url = buildWhatsAppUrl(item.contact.phone, item.bodyPlain, app.settings.defaultCountryCode);
      const prev = app.store.reminderStates[key] || {};
      app.store.reminderStates[key] = {
        ...prev,
        templateId: item.template.id,
        status: 'sent',
        channel: 'whatsapp',
        sentAt: Date.now(),
        updatedAt: Date.now()
      };
      await saveStore();
      window.open(url, '_blank', 'noopener');
      showToast('WhatsApp ouvert · Marqué envoyé ✓');
      renderApp();
    };
  });

  $$('[data-link-event]').forEach((btn) => {
    btn.onclick = () => openLinkContactModal(btn.dataset.linkEvent);
  });

  $$('[data-edit-event]').forEach((btn) => {
    btn.onclick = (e) => {
      if (btn.dataset.stopDay === '1') e.stopPropagation();
      openAppointmentModal({ editEventKey: btn.dataset.editEvent });
    };
  });

  $$('[data-agenda-view]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.agendaView = btn.dataset.agendaView || 'week';
      if (app.openDropdown === 'mobAgendaView') app.openDropdown = null;
      renderApp();
    };
  });

  $$('[data-agenda-today]').forEach((btn) => {
    btn.onclick = () => {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const snapped = snapToOpenDate(today, 1);
      app.agendaDate = toLocalIsoDate(snapped);
      if (isDateClosed(today)) {
        const dowLbl = WEEKDAY_DEFS.find((w) => w.id === today.getDay())?.label || 'Aujourd’hui';
        showToast(`${dowLbl} est masqué — affichage du prochain jour ouvert`);
      }
      renderApp();
    };
  });

  $$('[data-agenda-nav]').forEach((btn) => {
    btn.onclick = () => {
      const dir = Number(btn.dataset.agendaNav) || 0;
      const cur = parseLocalIsoDate(app.agendaDate);
      let next;
      if (app.agendaView === 'day') {
        next = stepOpenDay(cur, dir);
      } else if (app.agendaView === 'week') {
        next = snapOpenDateInSameWeek(addLocalDays(cur, dir * 7));
      } else {
        next = snapToOpenDate(new Date(cur.getFullYear(), cur.getMonth() + dir, 1), 1);
      }
      app.agendaDate = toLocalIsoDate(next);
      renderApp();
    };
  });

  $$('[data-agenda-select-day]').forEach((btn) => {
    btn.onclick = () => {
      app.agendaDate = btn.dataset.agendaSelectDay;
      renderApp();
    };
  });

  $$('[data-agenda-jump-day]').forEach((el) => {
    el.onclick = () => {
      app.agendaDate = el.dataset.agendaJumpDay;
      app.agendaView = 'day';
      renderApp();
    };
  });

  $$('[data-agenda-jump-week]').forEach((btn) => {
    btn.onclick = () => {
      app.agendaDate = btn.dataset.agendaJumpWeek;
      app.agendaView = 'week';
      renderApp();
    };
  });

  $$('[data-set-pay-event]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const key = btn.dataset.setPayEvent;
      const val = btn.dataset.payVal;
      app.openDropdown = null;
      await setEventPaymentStatus(key, val);
      showToast(`Paiement : ${getPaymentDef(val).label} ✓`);
      renderApp();
    };
  });

  // Agenda View
  const agendaPickCalBtn = $('#btn-agenda-pick-cal');
  if (agendaPickCalBtn) {
    agendaPickCalBtn.onclick = () => {
      app.nav = 'settings';
      app.settingsTab = 'calendar';
      renderApp();
    };
  }

  // Contacts View
  $$('[data-cfilter]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.contactSourceFilter = btn.dataset.cfilter;
      app.contactGoogleGroupFilter = 'all';
      app.openDropdown = null;
      renderApp();
    };
  });
  $$('[data-toggle-contact-active]').forEach((btn) => {
    btn.onclick = (e) => {
      if (btn.dataset.keepDd === '1') e.stopPropagation();
      app.contactOnlyActive = !app.contactOnlyActive;
      renderApp();
    };
  });
  $$('[data-toggle-contact-unpaid]').forEach((btn) => {
    btn.onclick = (e) => {
      if (btn.dataset.keepDd === '1') e.stopPropagation();
      app.contactOnlyUnpaid = !app.contactOnlyUnpaid;
      renderApp();
    };
  });
  $$('[data-reset-contact-filters]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.contactSourceFilter = 'all';
      app.contactGoogleGroupFilter = 'all';
      app.contactOnlyActive = false;
      app.contactOnlyUnpaid = false;
      app.openDropdown = null;
      renderApp();
    };
  });
  $$('[data-open-mob-search]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.openDropdown = null;
      app.mobContactSearchOpen = true;
      renderApp();
      const ref = $('#inp-contact-search');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    };
  });
  $$('[data-close-mob-search]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.contactSearch = '';
      app.mobContactSearchOpen = false;
      renderApp();
    };
  });

  const cntSearch = $('#inp-contact-search');
  if (cntSearch) {
    cntSearch.oninput = (e) => {
      app.contactSearch = e.target.value;
      renderApp();
      const ref = $('#inp-contact-search');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    };
  }

  const newCntBtn = $('#btn-new-app-contact');
  if (newCntBtn) newCntBtn.onclick = () => openContactEditorModal(null);

  const pickPhoneBtn = $('#btn-pick-phone-contacts');
  if (pickPhoneBtn) {
    pickPhoneBtn.onclick = async () => {
      if (!isContactPickerSupported()) {
        showToast('Le sélecteur natif fonctionne sur Chrome Android. Utilisez « Importer .vcf » sur PC.');
        $('#inp-import-vcf').click();
        return;
      }
      try {
        const picked = await pickPhoneContacts(app.settings.defaultCountryCode);
        if (!picked.length) return;
        const map = new Map((app.store.phoneContacts || []).map((c) => [c.id, c]));
        for (const c of picked) map.set(c.id, c);
        app.store.phoneContacts = Array.from(map.values());
        await saveStore();
        showToast(`${picked.length} contact(s) importé(s) du téléphone ✓`);
        renderApp();
      } catch (err) {
        showToast(`Import téléphone : ${err.message}`);
      }
    };
  }

  const importVcfBtn = $('#btn-import-vcf');
  if (importVcfBtn) importVcfBtn.onclick = () => $('#inp-import-vcf').click();

  const importCsvBtn = $('#btn-import-csv');
  if (importCsvBtn) importCsvBtn.onclick = () => $('#inp-import-csv').click();

  $$('[data-rdv-from-contact]').forEach((btn) => {
    btn.onclick = () => openNewAppointmentModal(btn.dataset.rdvFromContact);
  });

  $$('[data-edit-contact]').forEach((btn) => {
    btn.onclick = () => openContactEditorModal(btn.dataset.editContact);
  });

  // Templates View
  $$('[data-open-tpl]').forEach((btn) => {
    btn.onclick = () => {
      const list = app.store.templates?.length ? app.store.templates : DEFAULT_TEMPLATES;
      const tpl = list.find((x) => x.id === btn.dataset.openTpl);
      if (!tpl) return;
      app.activeTemplateId = tpl.id;
      app.templateViewMode = 'edit';
      app.templateDraft = {
        id: tpl.id,
        name: tpl.name || '',
        body: tpl.body || '',
        isDefault: Boolean(tpl.isDefault)
      };
      renderApp();
      scrollAppToTop();
    };
  });

  $$('[data-tpl-cancel]').forEach((btn) => {
    btn.onclick = () => {
      app.templateViewMode = 'list';
      app.templateDraft = null;
      renderApp();
    };
  });

  const inpTplName = $('#inp-tpl-name');
  if (inpTplName && app.templateDraft) {
    inpTplName.oninput = (e) => {
      app.templateDraft.name = e.target.value;
    };
  }
  const chkTplDef = $('#chk-tpl-default');
  if (chkTplDef && app.templateDraft) {
    chkTplDef.onchange = (e) => {
      app.templateDraft.isDefault = e.target.checked;
    };
  }

  const tplBodyEl = $('#inp-tpl-body');
  if (tplBodyEl && app.templateDraft) {
    const draftTpl = app.templateDraft;
    tplBodyEl.innerHTML = '';
    tplBodyEl.appendChild(templateTextToFragment(draftTpl.body || ''));

    const sampleEv = getEnrichedEvents({ respectHorizon: false })[0]?.event || {
      title: 'Bilan suivi — Sophie Laurent',
      motif: 'bilan de suivi',
      location: app.settings.defaultAddress || '14 rue des Lilas, Lyon',
      start: new Date(Date.now() + 86400000).toISOString(),
      end: new Date(Date.now() + 86400000 + 3600000).toISOString()
    };
    const sampleCnt = getMergedContacts()[0] || {
      civilite: 'Mme',
      prenom: 'Sophie',
      nom: 'Laurent',
      fullName: 'Sophie Laurent'
    };

    let savedRange = null;

    const getAllMentionCandidates = () => {
      const lang = getLang();
      const customByTag = new Map(getNormalizedCustomTags(app.settings).map((item) => [`{{${item.tag}}}`, item]));
      return getAllDynamicTags(app.settings, lang).map((tag) => {
        const meta = getTagDisplayMeta(tag.key);
        const customObj = customByTag.get(tag.key);
        const hint = customObj?.value || tag.key;
        const typeWords = tag.isAddress ? 'adresse location' : tag.isSignature ? 'signature' : tag.isCustom ? 'tag' : '';
        const searchStr = normalizeText(
          `${meta.label} ${tag.labelFr} ${tag.labelEn} ${tag.key} ${customObj?.value || ''} ${typeWords}`
        );
        return {
          key: tag.key,
          label: meta.label,
          hint,
          isAddress: Boolean(tag.isAddress),
          isSignature: Boolean(tag.isSignature),
          isCustom: Boolean(tag.isCustom),
          search: searchStr
        };
      });
    };

    const saveSelection = () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && tplBodyEl.contains(sel.anchorNode)) {
        savedRange = sel.getRangeAt(0).cloneRange();
      }
    };

    const syncSelectedTokens = () => {
      const sel = window.getSelection();
      const hasRange = sel && sel.rangeCount > 0 && !sel.isCollapsed && tplBodyEl.contains(sel.anchorNode);
      const range = hasRange ? sel.getRangeAt(0) : null;
      tplBodyEl.querySelectorAll('.tpl-tag-token').forEach((tok) => {
        tok.classList.toggle('is-selected', Boolean(range && range.intersectsNode(tok)));
      });
    };

    const refreshTplPreview = () => {
      const rawBody = serializeNodesToTemplateText(tplBodyEl);
      draftTpl.body = rawBody;
      const plain = renderTemplateText(rawBody, sampleEv, sampleCnt, app.settings, {
        highlight: false,
        lang: getLang()
      });
      const html = renderTemplateText(rawBody, sampleEv, sampleCnt, app.settings, {
        highlight: true,
        lang: getLang()
      });
      const stats = analyzeSmsLength(plain);
      const prevEl = $('#tpl-live-preview');
      if (prevEl) prevEl.innerHTML = html || '<span style="opacity:0.6;">L’aperçu du SMS s’affichera ici…</span>';
      const statsEl = $('#lbl-tpl-stats');
      if (statsEl) {
        statsEl.textContent = `${stats.length} car. · ${stats.segments} SMS${stats.isUnicode ? ' (Unicode)' : ''}`;
      }
    };

    const applyMentionChoice = (item) => {
      if (!activeMentionState || !item) return;
      const { textNode, startOffset, endOffset } = activeMentionState;
      closeTagMentionMenu();
      if (!tplBodyEl.contains(textNode)) return;

      tplBodyEl.focus();
      const range = document.createRange();
      range.setStart(textNode, startOffset);
      range.setEnd(textNode, Math.min(endOffset, textNode.nodeValue.length));
      range.deleteContents();

      const tok = createTagTokenElement(item.key);
      const spaceNode = document.createTextNode(' ');
      range.insertNode(spaceNode);
      range.insertNode(tok);

      const after = document.createRange();
      after.setStartAfter(spaceNode);
      after.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(after);

      saveSelection();
      syncSelectedTokens();
      refreshTplPreview();
    };

    const renderMentionMenu = () => {
      if (activeMentionMenuEl) {
        activeMentionMenuEl.remove();
        activeMentionMenuEl = null;
      }
      if (!activeMentionState || !activeMentionState.items.length) return;

      const menu = document.createElement('div');
      menu.className = 'tpl-mention-menu';
      menu.setAttribute('role', 'listbox');
      menu.innerHTML = activeMentionState.items
        .map(
          (item, idx) => `
        <button type="button" class="tpl-mention-item ${idx === activeMentionState.activeIdx ? 'active' : ''}" data-midx="${idx}" role="option">
          <span style="font-weight:600;${item.isAddress ? 'color:var(--accent-emerald);' : ''}">${escapeHtml(item.label)}</span>
          <span class="tpl-mention-hint mono">${escapeHtml(item.hint)}</span>
        </button>`
        )
        .join('');

      menu.addEventListener('pointerdown', (e) => {
        const btn = e.target.closest('[data-midx]');
        if (!btn) return;
        e.preventDefault();
        const idx = Number(btn.dataset.midx);
        if (activeMentionState?.items[idx]) applyMentionChoice(activeMentionState.items[idx]);
      });

      document.body.appendChild(menu);
      activeMentionMenuEl = menu;

      const caretRange = document.createRange();
      caretRange.setStart(activeMentionState.textNode, activeMentionState.startOffset);
      caretRange.setEnd(
        activeMentionState.textNode,
        Math.min(activeMentionState.endOffset, activeMentionState.textNode.nodeValue.length)
      );
      const rect = caretRange.getBoundingClientRect();
      const anchor = rect.width || rect.height ? rect : tplBodyEl.getBoundingClientRect();
      const menuW = Math.min(300, window.innerWidth - 24);
      const left = Math.max(12, Math.min(anchor.left, window.innerWidth - menuW - 12));
      const spaceBelow = window.innerHeight - anchor.bottom - 12;
      const showAbove = spaceBelow < 160 && anchor.top > 180;
      menu.style.left = `${left}px`;
      if (showAbove) {
        menu.style.bottom = `${window.innerHeight - anchor.top + 6}px`;
        menu.style.top = 'auto';
      } else {
        menu.style.top = `${anchor.bottom + 6}px`;
        menu.style.bottom = 'auto';
      }
    };

    const updateMentionFromCaret = () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed || !tplBodyEl.contains(sel.anchorNode)) {
        closeTagMentionMenu();
        return;
      }
      if (sel.anchorNode.nodeType !== Node.TEXT_NODE) {
        closeTagMentionMenu();
        return;
      }
      const textNode = sel.anchorNode;
      const offset = sel.anchorOffset;
      const before = (textNode.nodeValue || '').slice(0, offset);
      const match = before.match(/(^|[\s(\['"\u00AB])@([a-zA-Z\u00C0-\u024F0-9_]*)$/);
      if (!match) {
        closeTagMentionMenu();
        return;
      }
      const query = normalizeText(match[2] || '');
      const startOffset = offset - match[2].length - 1;
      const all = getAllMentionCandidates();
      const items = query ? all.filter((c) => c.search.includes(query)) : all;
      if (!items.length) {
        closeTagMentionMenu();
        return;
      }
      const prevKey = activeMentionState?.items[activeMentionState.activeIdx]?.key;
      const keptIdx = prevKey ? items.findIndex((x) => x.key === prevKey) : 0;
      activeMentionState = {
        textNode,
        startOffset,
        endOffset: offset,
        items,
        activeIdx: keptIdx >= 0 ? keptIdx : 0
      };
      renderMentionMenu();
    };

    const findAdjacentToken = (direction) => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;
      const { startContainer, startOffset } = sel.getRangeAt(0);
      const isEmptyText = (n) => n && n.nodeType === Node.TEXT_NODE && n.nodeValue.replace(/\u200B/g, '') === '';
      const stepSibling = (n, dir) => {
        let cur = dir < 0 ? n.previousSibling : n.nextSibling;
        while (cur && isEmptyText(cur)) cur = dir < 0 ? cur.previousSibling : cur.nextSibling;
        return cur;
      };

      if (startContainer === tplBodyEl || startContainer.nodeType === Node.ELEMENT_NODE) {
        const idx = direction < 0 ? startOffset - 1 : startOffset;
        let cand = startContainer.childNodes[idx];
        while (cand && isEmptyText(cand)) {
          cand = direction < 0 ? cand.previousSibling : cand.nextSibling;
        }
        return cand?.classList?.contains('tpl-tag-token') ? cand : null;
      }
      if (startContainer.nodeType === Node.TEXT_NODE) {
        if (direction < 0 && startOffset === 0) {
          const prev = stepSibling(startContainer, -1);
          return prev?.classList?.contains('tpl-tag-token') ? prev : null;
        }
        if (direction > 0 && startOffset === startContainer.nodeValue.length) {
          const next = stepSibling(startContainer, 1);
          return next?.classList?.contains('tpl-tag-token') ? next : null;
        }
      }
      return null;
    };

    const deleteAtomicIfAdjacent = (direction, e) => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
      const tok = findAdjacentToken(direction);
      if (!tok) return false;
      e.preventDefault();
      const parent = tok.parentNode;
      const idx = Array.from(parent.childNodes).indexOf(tok);
      tok.remove();
      const r = document.createRange();
      r.setStart(parent, Math.min(idx, parent.childNodes.length));
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      saveSelection();
      syncSelectedTokens();
      refreshTplPreview();
      updateMentionFromCaret();
      return true;
    };

    tplBodyEl.addEventListener('click', (e) => {
      const tok = e.target.closest('.tpl-tag-token');
      if (tok && tplBodyEl.contains(tok)) {
        e.preventDefault();
        tplBodyEl.focus();
        const range = document.createRange();
        range.selectNode(tok);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        saveSelection();
        syncSelectedTokens();
        closeTagMentionMenu();
      }
    });

    tplBodyEl.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'deleteContentBackward') deleteAtomicIfAdjacent(-1, e);
      else if (e.inputType === 'deleteContentForward') deleteAtomicIfAdjacent(1, e);
    });

    tplBodyEl.addEventListener('keydown', (e) => {
      if (activeMentionState && activeMentionState.items.length) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          activeMentionState.activeIdx = (activeMentionState.activeIdx + 1) % activeMentionState.items.length;
          renderMentionMenu();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          activeMentionState.activeIdx =
            (activeMentionState.activeIdx - 1 + activeMentionState.items.length) % activeMentionState.items.length;
          renderMentionMenu();
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          applyMentionChoice(activeMentionState.items[activeMentionState.activeIdx]);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          closeTagMentionMenu();
          return;
        }
      }
      if (e.key === 'Backspace') deleteAtomicIfAdjacent(-1, e);
      else if (e.key === 'Delete') deleteAtomicIfAdjacent(1, e);
    });

    tplBodyEl.addEventListener('input', () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && sel.anchorNode?.nodeType === Node.TEXT_NODE) {
        const txtNode = sel.anchorNode;
        const match = txtNode.nodeValue.match(/\{\{[a-z0-9_]+\}\}/i);
        if (match) {
          const idx = match.index;
          const before = txtNode.nodeValue.slice(0, idx);
          const after = txtNode.nodeValue.slice(idx + match[0].length);
          const tok = createTagTokenElement(match[0]);
          const parent = txtNode.parentNode;
          const afterNode = document.createTextNode(after);
          if (before) parent.insertBefore(document.createTextNode(before), txtNode);
          parent.insertBefore(tok, txtNode);
          parent.insertBefore(afterNode, txtNode);
          parent.removeChild(txtNode);
          const r = document.createRange();
          r.setStart(afterNode, 0);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        }
      }
      saveSelection();
      syncSelectedTokens();
      refreshTplPreview();
      updateMentionFromCaret();
    });

    tplBodyEl.addEventListener('copy', (e) => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const frag = sel.getRangeAt(0).cloneContents();
      e.clipboardData.setData('text/plain', serializeNodesToTemplateText(frag));
      e.preventDefault();
    });

    tplBodyEl.addEventListener('cut', (e) => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      e.clipboardData.setData('text/plain', serializeNodesToTemplateText(range.cloneContents()));
      range.deleteContents();
      e.preventDefault();
      saveSelection();
      syncSelectedTokens();
      refreshTplPreview();
      updateMentionFromCaret();
    });

    tplBodyEl.addEventListener('paste', (e) => {
      e.preventDefault();
      const plain = e.clipboardData?.getData('text/plain') || '';
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const frag = templateTextToFragment(plain);
      const lastChild = frag.lastChild;
      range.insertNode(frag);
      if (lastChild) {
        const r = document.createRange();
        r.setStartAfter(lastChild);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      saveSelection();
      syncSelectedTokens();
      refreshTplPreview();
      updateMentionFromCaret();
    });

    tplBodyEl.addEventListener('keyup', (e) => {
      saveSelection();
      syncSelectedTokens();
      if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
        updateMentionFromCaret();
      }
    });
    tplBodyEl.addEventListener('mouseup', () => {
      saveSelection();
      syncSelectedTokens();
      updateMentionFromCaret();
    });
    tplBodyEl.addEventListener('blur', () => {
      setTimeout(() => {
        if (document.activeElement !== tplBodyEl) closeTagMentionMenu();
      }, 140);
    });

    if (activeTplSelHandler) document.removeEventListener('selectionchange', activeTplSelHandler);
    activeTplSelHandler = () => {
      if (document.contains(tplBodyEl)) {
        saveSelection();
        syncSelectedTokens();
      }
    };
    document.addEventListener('selectionchange', activeTplSelHandler);

    $$('[data-insert-tag]').forEach((btn) => {
      btn.onmousedown = (e) => e.preventDefault();
      btn.onclick = () => {
        const tagKey = btn.dataset.insertTag;
        closeTagMentionMenu();
        tplBodyEl.focus();
        const sel = window.getSelection();
        let range;
        if (sel && sel.rangeCount > 0 && tplBodyEl.contains(sel.anchorNode)) {
          range = sel.getRangeAt(0);
        } else if (savedRange && tplBodyEl.contains(savedRange.startContainer)) {
          range = savedRange.cloneRange();
        } else {
          range = document.createRange();
          range.selectNodeContents(tplBodyEl);
          range.collapse(false);
        }
        range.deleteContents();
        const tok = createTagTokenElement(tagKey);
        const spaceNode = document.createTextNode(' ');
        range.insertNode(spaceNode);
        range.insertNode(tok);
        const after = document.createRange();
        after.setStartAfter(spaceNode);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
        saveSelection();
        syncSelectedTokens();
        refreshTplPreview();
      };
    });
  }

  const saveTplBtn = $('#btn-save-template');
  if (saveTplBtn && app.templateDraft) {
    saveTplBtn.onclick = async () => {
      if (!Array.isArray(app.store.templates) || !app.store.templates.length) {
        app.store.templates = DEFAULT_TEMPLATES.map((x) => ({ ...x }));
      }
      const nameVal = ($('#inp-tpl-name')?.value || app.templateDraft.name || '').trim();
      const bodyVal = serializeNodesToTemplateText($('#inp-tpl-body')).trim();
      const isDef = Boolean($('#chk-tpl-default')?.checked);
      if (!nameVal) {
        showToast('Saisissez un nom pour ce message');
        $('#inp-tpl-name')?.focus();
        return;
      }
      if (!bodyVal) {
        showToast('Rédigez le contenu du message avant d’enregistrer');
        $('#inp-tpl-body')?.focus();
        return;
      }
      if (app.templateViewMode === 'create') {
        const newId = 'tpl-' + Date.now();
        if (isDef) {
          for (const item of app.store.templates) item.isDefault = false;
        }
        app.store.templates.push({
          id: newId,
          name: nameVal,
          isDefault: isDef || app.store.templates.length === 0,
          body: bodyVal
        });
        app.activeTemplateId = newId;
        showToast(`Message « ${nameVal} » créé ✓`);
      } else {
        const tpl = app.store.templates.find((x) => x.id === app.templateDraft.id);
        if (tpl) {
          tpl.name = nameVal;
          tpl.body = bodyVal;
          delete tpl.keywords;
          if (isDef) {
            for (const item of app.store.templates) item.isDefault = item.id === tpl.id;
          } else {
            tpl.isDefault = false;
          }
        }
        showToast('Message enregistré et synchronisé ✓');
      }
      app.store.templatesUpdatedAt = Date.now();
      app.templateViewMode = 'list';
      app.templateDraft = null;
      await saveStore();
      renderApp();
    };
  }

  const delTplBtn = $('#btn-delete-template');
  if (delTplBtn && app.templateDraft) {
    delTplBtn.onclick = async () => {
      if (!Array.isArray(app.store.templates) || app.store.templates.length <= 1) return;
      const targetId = app.templateDraft.id;
      const removed = app.store.templates.find((x) => x.id === targetId);
      app.store.templates = app.store.templates.filter((x) => x.id !== targetId);
      if (removed?.isDefault && app.store.templates.length) {
        app.store.templates[0].isDefault = true;
      }
      app.activeTemplateId = app.store.templates[0]?.id || null;
      app.store.templatesUpdatedAt = Date.now();
      app.templateViewMode = 'list';
      app.templateDraft = null;
      await saveStore();
      showToast('Message supprimé');
      renderApp();
    };
  }

  // Settings View (Dedicated screens + Babel Flickr Appearance & Language)
  $$('[data-stab-inline]').forEach((btn) => {
    btn.onclick = () => {
      app.mobContactSearchOpen = false;
      app.mobRelanceSearchOpen = false;
      app.templateViewMode = 'list';
      app.templateDraft = null;
      app.nav = 'settings';
      app.settingsTab = btn.dataset.stabInline;
      app.openDropdown = null;
      if (app.settingsTab === 'appearance') {
        if (!app.bingImageUrl) {
          fetchBingDailyImage().then(() => {
            if (app.nav === 'settings' && app.settingsTab === 'appearance') renderApp();
          });
        }
        if (!app.babelAssetsLoaded) {
          refreshBabelAssetsWallpapers();
        }
      }
      renderApp();
    };
  });

  $$('[data-dd-toggle]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const dd = btn.dataset.ddToggle;
      app.openDropdown = app.openDropdown === dd ? null : dd;
      renderApp();
    };
  });

  $$('[data-dd-pick]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const kind = btn.dataset.ddPick;
      const val = btn.dataset.ddVal;
      app.openDropdown = null;
      if (kind === 'theme') {
        app.settings.theme = val;
        await saveSettings({ pushCloud: true });
        applyThemeAndAppearance();
        renderApp();
      } else if (kind === 'lang') {
        app.settings.lang = val;
        const resolvedLang = setLang(val);
        await saveSettings({ pushCloud: true });
        renderApp();
        refreshBabelAssetsWallpapers({ lang: resolvedLang, force: true });
      } else if (kind === 'accent') {
        app.settings.accent = val;
        await saveSettings({ pushCloud: true });
        applyThemeAndAppearance();
        renderApp();
      } else if (kind === 'horizon') {
        app.settings.horizon = val;
        await saveSettings({ pushCloud: true });
        renderApp();
      } else if (kind === 'googleGroup') {
        app.contactSourceFilter = 'google';
        app.contactGoogleGroupFilter = val;
        renderApp();
      } else if (kind === 'calendar') {
        app.settings.calendarSource = 'google';
        app.settings.googleCalendarId = val;
        app.settings.defaultTargetCalendarId = val;
        app.settings.selectedCalendarIds = [val];
        await saveSettings({ pushCloud: true });
        const pickedCal = getAllCalendars().find((c) => c.id === val);
        showToast(`Calendrier Google sélectionné : « ${pickedCal?.summary || val} » ✓`);
        if (!app.settings.demoMode && getGoogleSession().connected) {
          await syncAllWithGoogle();
        } else {
          renderApp();
        }
      }
    };
  });

  // Calendar source badge selection (Babel Echo dedicated vs Google Calendar)
  $$('[data-cal-mode]').forEach((btn) => {
    btn.onclick = async () => {
      const mode = btn.dataset.calMode === 'google' ? 'google' : 'babelEcho';
      app.settings.calendarSource = mode;
      app.openDropdown = null;
      const cals = getAllCalendars();
      if (mode === 'babelEcho') {
        const ded = cals.find((c) => c.id === app.settings.dedicatedCalendarId) || cals.find((c) => c.isDedicated);
        if (ded) {
          app.settings.defaultTargetCalendarId = ded.id;
          app.settings.selectedCalendarIds = [ded.id];
        }
        await saveSettings({ pushCloud: true });
        showToast('Calendrier actif : Babel Echo ✓');
      } else {
        const gCals = cals.filter((c) => !c.isDedicated);
        const pick =
          gCals.find((c) => c.id === app.settings.googleCalendarId) ||
          gCals.find((c) => c.primary) ||
          gCals[0];
        if (pick) {
          app.settings.googleCalendarId = pick.id;
          app.settings.defaultTargetCalendarId = pick.id;
          app.settings.selectedCalendarIds = [pick.id];
          showToast(`Calendrier Google actif : « ${pick.summary} » ✓`);
        } else {
          showToast('Mode Calendrier Google sélectionné');
        }
        await saveSettings({ pushCloud: true });
      }
      if (!app.settings.demoMode && getGoogleSession().connected) {
        await syncAllWithGoogle();
      } else {
        renderApp();
      }
    };
  });

  // Closed weekdays ("Jours sans rendez-vous") in Calendar settings
  $$('[data-toggle-closed-day]').forEach((btn) => {
    btn.onclick = async () => {
      const dow = Number(btn.dataset.toggleClosedDay);
      const cur = [...getClosedWeekdays()];
      const idx = cur.indexOf(dow);
      if (idx >= 0) {
        cur.splice(idx, 1);
      } else {
        if (cur.length >= 6) {
          showToast('Conservez au moins un jour ouvert dans la semaine.');
          return;
        }
        cur.push(dow);
      }
      app.settings.closedWeekdays = cur;
      if (isDateClosed(parseLocalIsoDate(app.agendaDate))) {
        app.agendaDate = toLocalIsoDate(snapToOpenDate(parseLocalIsoDate(app.agendaDate), 1));
      }
      await saveSettings({ pushCloud: true });
      const def = WEEKDAY_DEFS.find((w) => w.id === dow);
      showToast(idx >= 0 ? `${def?.label || 'Jour'} réaffiché dans le calendrier ✓` : `${def?.label || 'Jour'} masqué dans le calendrier ✓`);
      renderApp();
    };
  });

  const btnResetClosedDays = $('#btn-reset-closed-days');
  if (btnResetClosedDays) {
    btnResetClosedDays.onclick = async () => {
      app.settings.closedWeekdays = [];
      await saveSettings({ pushCloud: true });
      showToast('Tous les jours de la semaine sont réaffichés ✓');
      renderApp();
    };
  }

  // Directories enable/disable & [🥇 🥈 🥉] medal priority selector
  $$('[data-toggle-dir]').forEach((card) => {
    card.onclick = async () => {
      const id = card.dataset.toggleDir;
      const cur = getEnabledDirectories();
      const nextVal = !cur[id];
      app.settings.enabledDirectories = { ...cur, [id]: nextVal };
      if (!Array.isArray(app.settings.sourcePriority)) {
        app.settings.sourcePriority = ['app', 'google', 'phone'];
      }
      if (nextVal && !app.settings.sourcePriority.includes(id)) {
        app.settings.sourcePriority.push(id);
      }
      await saveSettings({ pushCloud: true });
      const def = DIRECTORY_DEFS.find((d) => d.id === id);
      showToast(`${def ? t(def.nameKey) : id} ${nextVal ? 'activé ✓' : 'désactivé'}`);
      renderApp();
    };
  });

  $$('[data-open-google-groups]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openGoogleGroupsModal();
    };
  });

  $$('[data-set-active-months]').forEach((btn) => {
    btn.onclick = async () => {
      const m = Math.max(1, Math.min(24, Math.round(Number(btn.dataset.setActiveMonths) || 2)));
      app.settings.activeContactMonths = m;
      await saveSettings({ pushCloud: true });
      showToast(`Contacts actifs : au moins 1 RDV sur les ${m} derniers mois ✓`);
      renderApp();
    };
  });

  const inpActiveMonths = $('#inp-active-months');
  if (inpActiveMonths) {
    inpActiveMonths.onchange = async (e) => {
      const m = Math.max(1, Math.min(24, Math.round(Number(e.target.value) || 2)));
      app.settings.activeContactMonths = m;
      await saveSettings({ pushCloud: true });
      showToast(`Contacts actifs : au moins 1 RDV sur les ${m} derniers mois ✓`);
      renderApp();
    };
  }

  $$('[data-set-dir-rank]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const id = btn.dataset.setDirRank;
      const targetIdx = Number(btn.dataset.dirRank);
      const enabled = getEnabledDirectories();
      const active = getActiveDirectoryOrder().filter((x) => x !== id);
      const clampedIdx = Math.max(0, Math.min(active.length, targetIdx));
      active.splice(clampedIdx, 0, id);
      const inactive = ['app', 'google', 'phone'].filter((x) => !enabled[x]);
      app.settings.sourcePriority = [...active, ...inactive];
      await saveSettings({ pushCloud: true });
      const medals = ['🥇', '🥈', '🥉'];
      const def = DIRECTORY_DEFS.find((d) => d.id === id);
      showToast(`${medals[clampedIdx]} ${def ? t(def.nameKey) : id} placé en priorité n°${clampedIdx + 1} ✓`);
      renderApp();
    };
  });

  const btnCreateCal = $('#btn-create-new-cal');
  if (btnCreateCal) {
    btnCreateCal.onclick = async () => {
      const name = $('#inp-new-cal-name')?.value.trim();
      if (!name) {
        showToast('Saisissez un nom pour le nouveau calendrier.');
        return;
      }
      try {
        let createdCal;
        if (!app.settings.demoMode && getGoogleSession().connected) {
          createdCal = await createNamedGoogleCalendar(name);
        } else {
          createdCal = {
            id: 'cal_' + Date.now(),
            summary: name,
            description: 'Calendrier créé depuis Babel Echo',
            primary: false,
            backgroundColor: '#a855f7',
            accessRole: 'owner',
            writable: true,
            isDedicated: false
          };
        }
        app.store.calendarsCache = [...(app.store.calendarsCache || []), createdCal];
        app.settings.calendarSource = 'google';
        app.settings.googleCalendarId = createdCal.id;
        app.settings.defaultTargetCalendarId = createdCal.id;
        app.settings.selectedCalendarIds = [createdCal.id];
        await saveSettings({ pushCloud: true });
        await saveStore();
        showToast(`Calendrier Google « ${name} » créé et sélectionné ✓`);
        if (!app.settings.demoMode && getGoogleSession().connected) {
          await syncAllWithGoogle();
        } else {
          renderApp();
        }
      } catch (err) {
        showToast(`Erreur création calendrier : ${err.message}`);
      }
    };
  }

  const btnCopyAppUrl = $('#btn-copy-app-url');
  if (btnCopyAppUrl) {
    btnCopyAppUrl.onclick = () => {
      const url =
        window.location.protocol.startsWith('http') && !window.location.hostname.includes('localhost')
          ? window.location.origin + window.location.pathname
          : 'https://patrice-dardoize.github.io/babel-echo/';
      navigator.clipboard?.writeText(url).catch(() => {});
      showToast('Lien copié dans le presse-papiers 📋');
    };
  }

  const setConnectBtn = $('#btn-set-google-connect');
  if (setConnectBtn) {
    setConnectBtn.onclick = () => {
      if (!getGoogleSession().connected) {
        syncAllWithGoogle({ interactive: true });
        return;
      }
      openSyncProgressModal({ interactive: Boolean(app.settings.demoMode) });
    };
  }

  const setDisconnectBtn = $('#btn-set-google-disconnect');
  if (setDisconnectBtn) {
    setDisconnectBtn.onclick = async () => {
      await disconnectGoogle();
      showToast('Compte Google déconnecté');
      renderApp();
    };
  }

  const connectOneDriveAccount = async () => {
    const odInp = $('#inp-onedrive-client-id');
    if (odInp) {
      app.settings.oneDriveClientId = odInp.value.trim();
      await saveSettings();
    }
    const effectiveId = (app.settings.oneDriveClientId || APP_CONFIG.oneDriveClientId || '').trim();
    if (!effectiveId) {
      if (app.settingsTab !== 'google') {
        app.nav = 'settings';
        app.settingsTab = 'google';
        renderApp();
      }
      const det = $('#det-onedrive-config');
      if (det) det.open = true;
      $('#inp-onedrive-client-id')?.focus();
      showToast('Renseignez l’identifiant d’application Microsoft pour connecter OneDrive');
      return;
    }
    const odProv = getStorageProvider('oneDrive');
    try {
      await odProv.connect(app.settings);
      if (app.settings.storageProvider === 'localOnly') {
        app.settings.storageProvider = 'oneDrive';
        await saveSettings();
      }
      if (app.settings.demoMode) {
        app.settings.demoMode = false;
        app.store = createEmptyStore();
      }
      await pullAndMergeFromActiveCloud({ interactive: true });
      showToast('Microsoft OneDrive connecté ✓');
      renderApp();
    } catch (err) {
      showToast(`Erreur OneDrive : ${err.message}`);
    }
  };

  const setOdConnectBtn = $('#btn-set-onedrive-connect');
  if (setOdConnectBtn) {
    setOdConnectBtn.onclick = connectOneDriveAccount;
  }

  const setOdSyncBtn = $('#btn-set-onedrive-sync');
  if (setOdSyncBtn) {
    setOdSyncBtn.onclick = () => openSyncProgressModal({ oneDriveOnly: true });
  }

  const setOdDisconnectBtn = $('#btn-set-onedrive-disconnect');
  if (setOdDisconnectBtn) {
    setOdDisconnectBtn.onclick = async () => {
      const odProv = getStorageProvider('oneDrive');
      await odProv.disconnect();
      if (app.settings.storageProvider === 'oneDrive') {
        app.settings.storageProvider = getGoogleSession().connected ? 'googleDrive' : 'localOnly';
        await saveSettings();
      }
      showToast('Compte Microsoft OneDrive déconnecté');
      renderApp();
    };
  }

  // Cloud Storage Providers (Google Drive / OneDrive / Local — extensible)
  $$('[data-pick-provider]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.storageProvider = btn.dataset.pickProvider;
      await saveSettings();
      showToast(`Fournisseur sélectionné : ${getActiveCloudProvider().name}`);
      renderApp();
    };
  });

  const btnCloudConnect = $('#btn-cloud-connect');
  if (btnCloudConnect) {
    btnCloudConnect.onclick = async () => {
      const prov = getActiveCloudProvider();
      if (prov.id === 'googleDrive') {
        openSyncProgressModal({ interactive: true });
        return;
      }
      if (prov.id === 'oneDrive') {
        await connectOneDriveAccount();
        return;
      }
      try {
        await prov.connect(app.settings);
        if (app.settings.demoMode) {
          app.settings.demoMode = false;
          app.store = createEmptyStore();
        }
        await pullAndMergeFromActiveCloud({ interactive: true });
        showToast(`${prov.name} connecté et synchronisé ✓`);
        renderApp();
      } catch (err) {
        showToast(`Erreur ${prov.name} : ${err.message}`);
      }
    };
  }

  const btnCloudSaveNow = $('#btn-cloud-save-now');
  if (btnCloudSaveNow) {
    btnCloudSaveNow.onclick = () => openCloudTransferModal('backup');
  }

  const btnCloudRestoreNow = $('#btn-cloud-restore-now');
  if (btnCloudRestoreNow) {
    btnCloudRestoreNow.onclick = () => openCloudTransferModal('restore');
  }

  const btnCloudDisconnect = $('#btn-cloud-disconnect');
  if (btnCloudDisconnect) {
    btnCloudDisconnect.onclick = async () => {
      const prov = getActiveCloudProvider();
      await prov.disconnect();
      showToast(`${prov.name} déconnecté`);
      renderApp();
    };
  }

  // Typed Custom Tags Manager (Address / Signature / Other + built-in Country Code, automatic save)
  $$('[data-tag-filter]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      app.tagFilterType = btn.dataset.tagFilter;
      if (app.openDropdown === 'mobTagsFilter') app.openDropdown = null;
      renderApp();
    };
  });

  const readCustomTagsFromDom = () => {
    const current = getNormalizedCustomTags(app.settings);
    const byId = new Map(current.map((item) => [item.id, { ...item }]));
    $$('[data-tag-field]').forEach((inp) => {
      const item = byId.get(inp.dataset.tagId);
      if (!item) return;
      const f = inp.dataset.tagField;
      if (f === 'label' || f === 'value') {
        item[f] = inp.value.trim();
      }
    });
    return getNormalizedCustomTags({ customTags: Array.from(byId.values()) });
  };

  let customTagsSaveTimer = null;
  const persistCustomTags = async ({ normalizeInputs = false } = {}) => {
    clearTimeout(customTagsSaveTimer);
    customTagsSaveTimer = null;
    if (!document.querySelector('[data-tag-field]')) return;
    const nextList = readCustomTagsFromDom();
    nextList.forEach((item) => {
      const chip = document.querySelector(`[data-tag-chip="${item.id}"]`);
      if (chip) chip.textContent = `${getCustomTagIcon(item)} ${item.label}`;
      if (normalizeInputs) {
        const labelInp = document.querySelector(`[data-tag-field="label"][data-tag-id="${item.id}"]`);
        if (labelInp && labelInp.value.trim() !== item.label) labelInp.value = item.label;
      }
    });
    const prevSerialized = JSON.stringify(getNormalizedCustomTags(app.settings));
    const nextSerialized = JSON.stringify(nextList);
    if (prevSerialized === nextSerialized) return;
    app.settings.customTags = nextList;
    await saveSettings({ pushCloud: true });
  };

  const scheduleCustomTagsSave = () => {
    clearTimeout(customTagsSaveTimer);
    customTagsSaveTimer = setTimeout(() => {
      persistCustomTags({ normalizeInputs: false });
    }, 450);
  };

  $$('[data-tag-field]').forEach((inp) => {
    if (inp.readOnly) return;
    inp.addEventListener('input', () => {
      if (inp.dataset.tagField === 'label') {
        const id = inp.dataset.tagId;
        const current = getNormalizedCustomTags(app.settings).find((item) => item.id === id);
        if (current) {
          const preview = inp.value.trim() || current.label || current.tag;
          const chip = document.querySelector(`[data-tag-chip="${id}"]`);
          if (chip) chip.textContent = `${getCustomTagIcon(current)} ${preview}`;
        }
      }
      scheduleCustomTagsSave();
    });
    inp.addEventListener('change', () => persistCustomTags({ normalizeInputs: true }));
    inp.addEventListener('blur', () => persistCustomTags({ normalizeInputs: true }));
  });

  // Attach IGN Géoplateforme + Photon address autocomplete to address tag value fields
  $$('[data-tag-field="value"][data-tag-type="address"]').forEach((inp) => {
    attachAddressAutocomplete(inp, {
      onSelect: (item) => {
        const id = inp.dataset.tagId;
        const labelInp = document.querySelector(`[data-tag-field="label"][data-tag-id="${id}"]`);
        if (labelInp && (!labelInp.value.trim() || /^Adresse\s+\d+$/i.test(labelInp.value.trim())) && item.city) {
          labelInp.value = item.city;
          const chip = document.querySelector(`[data-tag-chip="${id}"]`);
          if (chip) chip.textContent = `📍 ${item.city}`;
        }
        persistCustomTags({ normalizeInputs: false });
      }
    });
  });

  $$('[data-tag-map]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.tagMap;
      const valInp = document.querySelector(`[data-tag-field="value"][data-tag-id="${id}"]`);
      const labelInp = document.querySelector(`[data-tag-field="label"][data-tag-id="${id}"]`);
      openAddressMapModal({
        initialAddress: valInp?.value?.trim() || '',
        onValidate: (chosen) => {
          if (valInp) {
            valInp.value = chosen.label || '';
            valInp.parentElement?.classList.toggle('has-value', valInp.value.length > 0);
          }
          if (
            labelInp &&
            chosen.city &&
            (!labelInp.value.trim() || /^Adresse\s+\d+$/i.test(labelInp.value.trim()))
          ) {
            labelInp.value = chosen.city;
            labelInp.parentElement?.classList.toggle('has-value', labelInp.value.length > 0);
            const chip = document.querySelector(`[data-tag-chip="${id}"]`);
            if (chip) chip.textContent = `📍 ${chosen.city}`;
          }
          persistCustomTags({ normalizeInputs: false });
          showToast('Adresse sélectionnée sur la carte ✓');
        }
      });
    };
  });

  $$('[data-tag-day-id]').forEach((btn) => {
    btn.onclick = async () => {
      clearTimeout(customTagsSaveTimer);
      const targetId = btn.dataset.tagDayId;
      const dow = Number(btn.dataset.tagDay);
      if (isWeekdayClosed(dow)) return;
      const list = readCustomTagsFromDom();
      const target = list.find((item) => item.id === targetId && item.type === 'address');
      if (!target) return;
      if (!Array.isArray(target.weekdays)) target.weekdays = [];
      const idx = target.weekdays.indexOf(dow);
      const dayLbl = WEEKDAY_DEFS.find((w) => w.id === dow)?.label || 'Jour';
      if (idx >= 0) {
        target.weekdays.splice(idx, 1);
        showToast(`${dayLbl} retiré de « ${target.label || target.tag} »`);
      } else {
        const prevOwner = list.find(
          (item) => item.type === 'address' && item.id !== target.id && Array.isArray(item.weekdays) && item.weekdays.includes(dow)
        );
        if (prevOwner) {
          prevOwner.weekdays = prevOwner.weekdays.filter((d) => d !== dow);
        }
        target.weekdays.push(dow);
        showToast(
          prevOwner
            ? `${dayLbl} associé à « ${target.label || target.tag} » (retiré de « ${prevOwner.label || prevOwner.tag} ») ✓`
            : `${dayLbl} associé à « ${target.label || target.tag} » ✓`
        );
      }
      app.settings.customTags = list;
      await saveSettings({ pushCloud: true });
      renderApp();
    };
  });

  $$('[data-tag-default]').forEach((btn) => {
    btn.onclick = async () => {
      clearTimeout(customTagsSaveTimer);
      const targetId = btn.dataset.tagDefault;
      const list = readCustomTagsFromDom();
      const target = list.find((item) => item.id === targetId);
      if (!target) return;
      const updated = list.map((item) =>
        item.type === target.type ? { ...item, isDefault: item.id === targetId } : item
      );
      app.settings.customTags = updated;
      await saveSettings({ pushCloud: true });
      showToast(target.type === 'signature' ? 'Signature par défaut mise à jour ✓' : 'Adresse par défaut mise à jour ✓');
      renderApp();
    };
  });

  $$('[data-tag-del]').forEach((btn) => {
    btn.onclick = () => {
      clearTimeout(customTagsSaveTimer);
      const targetId = btn.dataset.tagDel;
      if (targetId === 'sys_default_cc') {
        showToast('Ce tag par défaut ne peut pas être supprimé.');
        return;
      }
      const list = readCustomTagsFromDom();
      const target = list.find((item) => item.id === targetId);
      if (!target) return;
      if (target.type === 'address' && list.filter((x) => x.type === 'address').length <= 1) {
        showToast("Impossible : il doit rester au moins 1 tag d'adresse.");
        return;
      }
      if (target.type === 'signature' && list.filter((x) => x.type === 'signature').length <= 1) {
        showToast('Impossible : il doit rester au moins 1 tag de signature.');
        return;
      }
      app.settings.customTags = list;
      openConfirmDeleteTagModal(target);
    };
  });

  const toggleDemoBtn = $('#btn-toggle-demo');
  if (toggleDemoBtn) {
    toggleDemoBtn.onclick = async () => {
      app.settings.demoMode = !app.settings.demoMode;
      app.store = app.settings.demoMode ? buildDemoDataset() : createEmptyStore();
      app.settings.selectedCalendarIds = app.settings.demoMode
        ? app.store.calendarsCache.map((c) => c.id)
        : [];
      await saveSettings();
      await saveStore({ pushDrive: false });
      showToast(app.settings.demoMode ? 'Données de démonstration chargées' : 'Mode démo désactivé');
      renderApp();
    };
  }

  // Babel Hub Appearance controls
  $$('[data-set-uistyle]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.uiStyle = btn.dataset.setUistyle === 'classic' ? 'classic' : 'modern';
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      renderApp();
    };
  });

  $$('[data-set-theme]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.theme = btn.dataset.setTheme;
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      renderApp();
    };
  });

  $$('[data-set-viewmode]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.viewMode = btn.dataset.setViewmode;
      await saveSettings({ pushCloud: true });
      renderApp();
    };
  });

  $$('[data-set-accent]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.accent = resolveAccentKey(btn.dataset.setAccent);
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      renderApp();
    };
  });

  const btnZoomDec = $('#btn-zoom-dec');
  if (btnZoomDec) {
    btnZoomDec.onclick = async () => {
      app.settings.uiZoom = Math.max(85, (Number(app.settings.uiZoom) || 100) - 5);
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      renderApp();
    };
  }
  const btnZoomInc = $('#btn-zoom-inc');
  if (btnZoomInc) {
    btnZoomInc.onclick = async () => {
      app.settings.uiZoom = Math.min(120, (Number(app.settings.uiZoom) || 100) + 5);
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      renderApp();
    };
  }
  const btnZoomReset = $('#btn-zoom-reset');
  if (btnZoomReset) {
    btnZoomReset.onclick = async () => {
      app.settings.uiZoom = 100;
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      renderApp();
    };
  }

  $$('[data-wp]').forEach((btn) => {
    btn.onclick = async () => {
      app.settings.customWallpaper = null;
      app.settings.wallpaper = btn.dataset.wp;
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      if (btn.dataset.wp === 'wp-bing') {
        fetchBingDailyImage(false).then((url) => {
          if (url && !app.settings.customWallpaper && app.settings.wallpaper === 'wp-bing') {
            applyThemeAndAppearance();
            if (app.nav === 'settings' && app.settingsTab === 'appearance') renderApp();
          }
        });
      }
      renderApp();
    };
  });

  $$('[data-pick-custom-wp]').forEach((btn) => {
    btn.onclick = () => $('#inp-custom-wp').click();
  });

  $$('[data-clear-custom-wp]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      app.settings.customWallpaper = null;
      if (!app.settings.wallpaper || app.settings.wallpaper === 'custom') {
        app.settings.wallpaper = 'asset:aurora';
      }
      await saveSettings({ pushCloud: true });
      applyThemeAndAppearance();
      showToast('Fond d\'écran réinitialisé ✓');
      renderApp();
    };
  });

  const btnTestLock = $('#btn-test-lock');
  if (btnTestLock) btnTestLock.onclick = showLockScreen;

  const btnCopyDiag = $('#btn-copy-diag');
  if (btnCopyDiag) {
    btnCopyDiag.onclick = () => {
      const diag = [
        `${APP_CONFIG.appName} v${APP_CONFIG.appVersion} (${APP_CONFIG.buildTag})`,
        `URL: ${window.location.href}`,
        `UA: ${navigator.userAgent}`,
        `Standalone: ${window.matchMedia('(display-mode: standalone)').matches}`,
        `ContactPicker: ${isContactPickerSupported()}`,
        `WebAuthn: ${isWebAuthnSupported()}`,
        `Google: ${getGoogleSession().connected ? getGoogleSession().email || 'connected' : 'disconnected'}`
      ].join('\n');
      navigator.clipboard?.writeText(diag).catch(() => {});
      showToast('Diagnostic copié dans le presse-papiers 📋');
    };
  }

  const btnPickCc = $('#btn-pick-cc');
  if (btnPickCc) {
    btnPickCc.onclick = () => openCountryCodeModal();
  }

  const btnBio = $('#btn-setup-bio');
  if (btnBio) {
    btnBio.onclick = async () => {
      if (!isWebAuthnSupported()) {
        showToast('Biométrie non disponible dans ce contexte (HTTPS requis)');
        return;
      }
      try {
        const credId = await registerBiometric(getGoogleSession().email || 'babel-echo-user');
        app.settings.webauthnCredId = credId;
        await saveSettings();
        showToast('Biométrie activée ✓');
        renderApp();
      } catch (err) {
        showToast(`Biométrie : ${err.message}`);
      }
    };
  }

  const btnDisableBio = $('#btn-disable-bio');
  if (btnDisableBio) {
    btnDisableBio.onclick = async () => {
      app.settings.webauthnCredId = null;
      await saveSettings();
      showToast('Biométrie désactivée');
      renderApp();
    };
  }

  const btnPin = $('#btn-setup-pin');
  if (btnPin) {
    btnPin.onclick = async () => {
      const pin = window.prompt('Entrez un nouveau code PIN à 4 chiffres :');
      if (!pin || !/^\d{4}$/.test(pin.trim())) {
        if (pin !== null) showToast('Le code PIN doit comporter exactement 4 chiffres.');
        return;
      }
      const { salt, hash } = await hashPin(pin.trim());
      app.settings.pinSalt = salt;
      app.settings.pinHash = hash;
      await saveSettings();
      showToast('Code PIN configuré ✓');
      renderApp();
    };
  }

  const btnDisablePin = $('#btn-disable-pin');
  if (btnDisablePin) {
    btnDisablePin.onclick = async () => {
      app.settings.pinHash = null;
      app.settings.pinSalt = null;
      await saveSettings();
      showToast('Code PIN supprimé');
      renderApp();
    };
  }

  const btnExp = $('#btn-export-json');
  if (btnExp) {
    btnExp.onclick = () => {
      const data = {
        exportedAt: new Date().toISOString(),
        app: 'Babel Echo',
        version: APP_CONFIG.appVersion,
        settings: { ...app.settings, pinHash: null, pinSalt: null, webauthnCredId: null },
        store: app.store
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `babel-echo-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Fichier de sauvegarde exporté ✓');
    };
  }

  const btnImp = $('#btn-import-json');
  if (btnImp) btnImp.onclick = () => $('#inp-import-json').click();

  const btnInstall = $('#btn-install-pwa');
  if (btnInstall && app.deferredInstallPrompt) {
    btnInstall.onclick = async () => {
      app.deferredInstallPrompt.prompt();
      await app.deferredInstallPrompt.userChoice;
      app.deferredInstallPrompt = null;
      renderApp();
    };
  }
}

/* -------------------- Master Render -------------------- */

function renderApp() {
  closeAddressAutocomplete();
  closeTagMentionMenu();
  syncBrowserHistory();
  renderShellChrome();
  const container = $('#view-content');
  if (app.nav === 'relances') container.innerHTML = renderRelancesView();
  else if (app.nav === 'agenda') container.innerHTML = renderAgendaView();
  else if (app.nav === 'contacts') container.innerHTML = renderContactsView();
  else if (app.nav === 'templates') container.innerHTML = renderTemplatesView();
  else container.innerHTML = renderSettingsView();

  bindActiveViewEvents();
  enhanceClearableInputs($('#view-content'));
  enhanceClearableInputs($('#mobile-nav-wrap'));
}

/* -------------------- Global Event Wiring & Bootstrap -------------------- */

function bindGlobalEvents() {
  const toggleSidebarCollapse = async (e) => {
    if (isMobileViewport()) {
      if (e) e.stopPropagation();
      app.mobContactSearchOpen = false;
      app.mobRelanceSearchOpen = false;
      app.openDropdown = app.openDropdown === 'mobnav' ? null : 'mobnav';
      renderApp();
      return;
    }
    app.settings.navCollapsed = !app.settings.navCollapsed;
    await saveSettings();
    applyThemeAndAppearance();
    renderApp();
  };

  $('#btn-brand-home').onclick = toggleSidebarCollapse;
  $('#btn-nav-collapse').onclick = toggleSidebarCollapse;

  $('#btn-google-avatar').onclick = () => {
    const needsReconnect = !getGoogleSession().connected || app.settings.demoMode;
    openSyncProgressModal({ interactive: needsReconnect });
  };

  document.addEventListener('click', () => {
    if (app.openDropdown) {
      app.openDropdown = null;
      renderApp();
    }
  });

  let wasMob = isMobileViewport();
  window.addEventListener('resize', () => {
    const nowMob = isMobileViewport();
    if (nowMob !== wasMob) {
      wasMob = nowMob;
      if (!nowMob) {
        app.mobContactSearchOpen = false;
        app.mobRelanceSearchOpen = false;
        if (
          app.openDropdown === 'mobnav' ||
          app.openDropdown === 'mobContactsFilter' ||
          app.openDropdown === 'mobRelancesFilter' ||
          app.openDropdown === 'mobAgendaView'
        ) {
          app.openDropdown = null;
        }
      }
      renderApp();
    }
  });

  const fabRdv = $('#fab-new-rdv');
  if (fabRdv) fabRdv.onclick = () => openNewAppointmentModal('');
  const fabContact = $('#fab-new-contact');
  if (fabContact) fabContact.onclick = () => openCreateContactModal();
  const fabTemplate = $('#fab-new-template');
  if (fabTemplate) {
    fabTemplate.onclick = () => {
      app.templateViewMode = 'create';
      app.templateDraft = {
        id: null,
        name: '',
        body: 'Bonjour {{prenom}}, rappel de votre rendez-vous {{jour}} {{date}} à {{heure}} ({{adresse}}). {{signature}}',
        isDefault: false
      };
      renderApp();
      scrollAppToTop();
      $('#inp-tpl-name')?.focus();
    };
  }
  const fabTag = $('#fab-new-tag');
  if (fabTag) fabTag.onclick = () => openNewTagModal();

  $('#btn-demo-connect-google').onclick = () => syncAllWithGoogle({ interactive: true });
  $('#btn-demo-exit').onclick = async () => {
    app.settings.demoMode = false;
    app.store = createEmptyStore();
    await saveSettings();
    await saveStore({ pushDrive: false });
    showToast('Mode démo quitté — espace prêt pour vos propres données');
    renderApp();
  };

  // Close modal when clicking backdrop or pressing Escape
  $('#modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop' && activeModalCloseOnBackdrop) closeModal();
  };
  window.addEventListener('popstate', (e) => {
    if (navHistory.ignoreNextPopCount > 0) {
      navHistory.ignoreNextPopCount -= 1;
      return;
    }

    const backdrop = $('#modal-backdrop');
    const isModalOpen = backdrop && !backdrop.classList.contains('hidden');
    if (isModalOpen) {
      if (app.modalLocked) {
        navHistory.modalPushed = true;
        try {
          window.history.pushState(buildRouteHistoryState('modal'), '');
        } catch {}
        return;
      }
      navHistory.applyingPopState = true;
      closeModal({ fromPopState: true });
      navHistory.applyingPopState = false;
      return;
    }

    const st = e.state;
    if (app.openDropdown === 'mobnav' && st?.type !== 'mobnav') {
      navHistory.mobNavPushed = false;
      navHistory.applyingPopState = true;
      app.openDropdown = null;
      renderApp();
      navHistory.applyingPopState = false;
      return;
    }

    if (st && st.babelEcho) {
      navHistory.applyingPopState = true;
      navHistory.mobNavPushed = st.type === 'mobnav';
      app.openDropdown = st.type === 'mobnav' && isMobileViewport() ? 'mobnav' : null;
      const prevRouteKey = getCurrentRouteKey();
      if (st.nav) app.nav = st.nav;
      if (app.nav !== 'contacts') app.mobContactSearchOpen = false;
      if (app.nav !== 'relances') app.mobRelanceSearchOpen = false;
      if (app.nav === 'templates' && st.templateViewMode === 'edit' && st.templateId) {
        const list = app.store.templates?.length ? app.store.templates : DEFAULT_TEMPLATES;
        const found = list.find((x) => x.id === st.templateId);
        if (found) {
          app.activeTemplateId = found.id;
          app.templateViewMode = 'edit';
          app.templateDraft = { id: found.id, name: found.name || '', body: found.body || '', isDefault: Boolean(found.isDefault) };
        } else {
          app.templateViewMode = 'list';
          app.templateDraft = null;
        }
      } else {
        app.templateViewMode = 'list';
        app.templateDraft = null;
      }
      if (st.settingsTab) app.settingsTab = st.settingsTab;
      const nextRouteKey = getCurrentRouteKey();
      navHistory.lastRouteKey = nextRouteKey;
      renderApp();
      if (nextRouteKey !== prevRouteKey) {
        scrollAppToTop();
      }
      navHistory.applyingPopState = false;
      return;
    }

    if (app.nav !== 'relances') {
      navHistory.applyingPopState = true;
      app.openDropdown = null;
      app.nav = 'relances';
      navHistory.lastRouteKey = getCurrentRouteKey();
      renderApp();
      scrollAppToTop();
      navHistory.applyingPopState = false;
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.querySelector('.addr-suggest-menu')) {
      e.preventDefault();
      closeAddressAutocomplete();
      return;
    }
    const backdrop = $('#modal-backdrop');
    if (backdrop && !backdrop.classList.contains('hidden')) {
      e.preventDefault();
      closeModal();
      return;
    }
    if (app.openDropdown) {
      e.preventDefault();
      app.openDropdown = null;
      renderApp();
      return;
    }
    if (app.mobContactSearchOpen || app.mobRelanceSearchOpen) {
      e.preventDefault();
      if (app.mobContactSearchOpen) {
        app.contactSearch = '';
        app.mobContactSearchOpen = false;
      }
      if (app.mobRelanceSearchOpen) {
        app.search = '';
        app.mobRelanceSearchOpen = false;
      }
      renderApp();
      return;
    }
    if (app.nav === 'templates' && app.templateViewMode !== 'list') {
      if (document.querySelector('.tpl-mention-menu')) return;
      e.preventDefault();
      app.templateViewMode = 'list';
      app.templateDraft = null;
      renderApp();
    }
  });

  // File Inputs
  $('#inp-custom-wp').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      app.settings.customWallpaper = reader.result;
      app.settings.wallpaper = 'custom';
      await saveSettings();
      applyThemeAndAppearance();
      showToast('Fond d\'écran personnalisé appliqué ✓');
      renderApp();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  $('#inp-import-json').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed.store) app.store = { ...createEmptyStore(), ...parsed.store };
        if (parsed.settings) {
          app.settings = {
            ...app.settings,
            ...parsed.settings,
            pinHash: app.settings.pinHash,
            pinSalt: app.settings.pinSalt,
            webauthnCredId: app.settings.webauthnCredId
          };
        }
        await saveSettings();
        await saveStore();
        applyThemeAndAppearance();
        showToast('Sauvegarde restaurée ✓');
        renderApp();
      } catch {
        showToast('Fichier de sauvegarde invalide');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  $('#inp-import-vcf').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const imported = parseVCard(reader.result, app.settings.defaultCountryCode);
      if (!imported.length) {
        showToast('Aucun contact valide trouvé dans ce fichier .vcf');
        return;
      }
      const map = new Map((app.store.phoneContacts || []).map((c) => [c.id, c]));
      for (const c of imported) map.set(c.id, c);
      app.store.phoneContacts = Array.from(map.values());
      await saveStore();
      showToast(`${imported.length} contact(s) importé(s) depuis .vcf ✓`);
      renderApp();
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  $('#inp-import-csv').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = decodeCsvBuffer(reader.result);
        openCsvImportModal(text, file.name);
      } catch {
        showToast('Impossible de lire ce fichier CSV');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  // Lock Screen Controls
  $('#btn-unlock-bio').onclick = async () => {
    try {
      const ok = await verifyBiometric(app.settings.webauthnCredId);
      if (ok) $('#lock-screen').classList.add('hidden');
    } catch {
      showToast('Authentification biométrique annulée');
    }
  };

  $$('.pin-key[data-digit]').forEach((btn) => {
    btn.onclick = () => {
      if (app.pinBuffer.length >= 4) return;
      app.pinBuffer += btn.dataset.digit;
      updatePinDisplay();
      if (app.pinBuffer.length === 4) submitPinUnlock();
    };
  });
  $('#btn-pin-back').onclick = () => {
    app.pinBuffer = app.pinBuffer.slice(0, -1);
    updatePinDisplay();
  };
  $('#btn-pin-submit').onclick = submitPinUnlock;

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    app.deferredInstallPrompt = e;
    renderApp();
  });

  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (app.settings.theme === 'auto') applyThemeAndAppearance();
  });
}

async function init() {
  const savedSettings = await kvGet(KV_SETTINGS, null);
  app.settings = { ...DEFAULT_SETTINGS, ...(savedSettings || {}) };
  if (!Array.isArray(app.settings.closedWeekdays)) {
    app.settings.closedWeekdays = [6, 0];
  } else {
    app.settings.closedWeekdays = getClosedWeekdays();
  }
  app.settings.customTags = getNormalizedCustomTags(app.settings);
  app.settings.addressTags = getNormalizedAddressTags(app.settings);
  app.settings.signature = getDefaultSignatureValue(app.settings);
  if (app.settings.demoMode && app.settings.addressTags.length === 1 && !app.settings.addressTags[0].value) {
    app.settings.customTags = [
      { id: 'addr_default', type: 'address', tag: 'adresse', label: 'Cabinet Principal', value: '14 rue des Lilas, Lyon', isDefault: true, weekdays: [1, 2, 3] },
      { id: 'addr_bellecour', type: 'address', tag: 'adresse_bellecour', label: 'Cabinet Bellecour', value: '8 place Bellecour, Lyon (Interphone B12)', isDefault: false, weekdays: [4, 5] },
      { id: 'sig_default', type: 'signature', tag: 'signature', label: 'Signature principale', value: app.settings.signature || 'Patrice', isDefault: true }
    ];
    app.settings.addressTags = getNormalizedAddressTags(app.settings);
    app.settings.defaultAddress = getDefaultAddressValue(app.settings);
    app.settings.signature = getDefaultSignatureValue(app.settings);
  }

  let savedStore = await kvGet(KV_STORE, null);
  if (!savedStore) {
    savedStore = app.settings.demoMode ? buildDemoDataset() : createEmptyStore();
    if (app.settings.demoMode && !app.settings.selectedCalendarIds?.length) {
      app.settings.selectedCalendarIds = savedStore.calendarsCache.map((c) => c.id);
    }
    await kvSet(KV_SETTINGS, app.settings);
    await kvSet(KV_STORE, savedStore);
  }
  app.store = { ...createEmptyStore(), ...savedStore };

  // Infer calendarSource cleanly for existing installations upgrading from <= v1.3.1
  if (savedSettings && !savedSettings.calendarSource && app.settings.defaultTargetCalendarId) {
    const matchedCal = (app.store.calendarsCache || []).find((c) => c.id === app.settings.defaultTargetCalendarId);
    if (matchedCal && !matchedCal.isDedicated) {
      app.settings.calendarSource = 'google';
      app.settings.googleCalendarId = matchedCal.id;
    }
  }

  const cachedBing = await kvGet(BING_CACHE_KEY, null);
  if (cachedBing?.url) app.bingImageUrl = cachedBing.url;
  app.babelAssetsWallpapers = await getCachedBabelAssetsWallpapers();
  app.settings.wallpaper = normalizeWallpaperId(app.settings.wallpaper);

  setLang(app.settings.lang);
  applyThemeAndAppearance();
  bindGlobalEvents();
  refreshBabelAssetsWallpapers();
  fetchBingDailyImage().then((url) => {
    if (url && app.nav === 'settings' && app.settingsTab === 'appearance') {
      const thumb = document.querySelector('.wp-card[data-wp="wp-bing"] .wp-card-thumb');
      if (thumb) thumb.style.backgroundImage = `url("${url}")`;
    }
  });

  await restoreAllStorageSessions(app.settings);
  renderApp();

  // Flush pending auto cloud save if user backgrounds the tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && canAutoCloudSave() && app.cloudSaveState === 'saving') {
      clearTimeout(cloudSaveTimer);
      pushStateToCloudSilent();
    }
  });

  // Register Service Worker for offline PWA
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Silent background refresh when already signed into Google
  if (!app.settings.demoMode && getGoogleSession().connected && navigator.onLine) {
    syncAllWithGoogle({ interactive: false });
  }
}

init();
