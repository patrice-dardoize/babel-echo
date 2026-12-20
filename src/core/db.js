import { APP_CONFIG } from '../config.js';

const DB_NAME = 'babel_echo_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function kvGet(key, fallback = null) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallback);
    req.onerror = () => reject(req.error);
  });
}

export async function kvSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    const req = tx.objectStore(STORE_KV).put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function kvDel(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    const req = tx.objectStore(STORE_KV).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export const DEFAULT_TEMPLATES = [
  {
    id: 'tpl-rappel-j1',
    name: 'Rappel J-1 standard',
    isDefault: true,
    body: "Bonjour {{prenom}}, je vous rappelle votre rendez-vous ({{motif}}) {{jour}} {{date}} à {{heure}} au {{adresse}}. Merci de me prévenir en cas d'empêchement. {{signature}}"
  },
  {
    id: 'tpl-premier-rdv',
    name: '1er RDV + Accès',
    isDefault: false,
    body: 'Bonjour {{civilite}} {{nom}}, petit rappel pour notre premier rendez-vous {{jour}} {{date}} à {{heure}} ({{adresse}}). À très bientôt ! {{signature}}'
  },
  {
    id: 'tpl-court',
    name: 'Confirmation courte',
    isDefault: false,
    body: 'Bonjour {{prenom}}, confirmation de votre RDV {{jour}} {{date}} à {{heure}} ({{adresse}}). À bientôt ! {{signature}}'
  }
];

export const DEFAULT_ADDRESS_TAGS = [
  {
    id: 'addr_default',
    type: 'address',
    tag: 'adresse',
    label: 'Adresse principale',
    value: '',
    isDefault: true,
    weekdays: []
  }
];

export const DEFAULT_CUSTOM_TAGS = [
  ...DEFAULT_ADDRESS_TAGS.map((a) => ({ ...a })),
  {
    id: 'sig_default',
    type: 'signature',
    tag: 'signature',
    label: 'Signature principale',
    value: '',
    isDefault: true
  }
];

export const DEFAULT_SETTINGS = {
  lang: 'auto',
  uiStyle: 'modern', // 'modern' (Liquid Glass) | 'classic' (solid panels + topbar wallpaper)
  theme: 'auto',
  accent: 'teal', // 'blue' | 'violet' | 'teal' | 'green' | 'amber' | 'pink'
  uiZoom: 100, // 85..120
  wallpaper: 'asset:aurora',
  customWallpaper: null,
  viewMode: 'cards', // 'cards' | 'list' | 'compact'
  navCollapsed: false,
  navMenuOpen: true,
  settingsMenuOpen: true,
  horizon: 'week', // 'today' | 'tomorrow' | '3days' | 'week' | '14days'
  defaultCountryCode: '+33',
  defaultCountryIso: 'FR',
  signature: '',
  defaultAddress: '',
  addressTags: DEFAULT_ADDRESS_TAGS.map((a) => ({ ...a })),
  customTags: DEFAULT_CUSTOM_TAGS.map((t) => ({ ...t })),
  defaultDurationMin: 60,
  closedWeekdays: [6, 0], // JS getDay() values (0=Dim..6=Sam) where no RDV are taken
  enabledDirectories: { app: true, google: true, phone: true },
  sourcePriority: ['app', 'google', 'phone'],
  selectedGoogleGroupIds: null, // null = all Google contact groups kept; string[] = explicit subset
  activeContactMonths: 2, // months window for "active contacts" filter (1..24)
  googleClientId: APP_CONFIG.googleClientId,
  oneDriveClientId: '',
  storageProvider: 'googleDrive', // 'googleDrive' | 'oneDrive' | 'localOnly' (extensible via storageRegistry)
  autoCloudSave: true,
  driveSyncEnabled: true,
  calendarSource: 'babelEcho', // 'babelEcho' | 'google'
  googleCalendarId: null,
  dedicatedCalendarId: null,
  defaultTargetCalendarId: null,
  selectedCalendarIds: [],
  sharedPrefsUpdatedAt: 0,
  demoMode: true,
  pinHash: null,
  pinSalt: null,
  webauthnCredId: null
};

export function createEmptyStore() {
  return {
    version: 1,
    updatedAt: 0,
    appContacts: [],
    phoneContacts: [],
    googleContactsCache: [],
    googleContactGroupsCache: [],
    templates: DEFAULT_TEMPLATES.map((t) => ({ ...t })),
    templatesUpdatedAt: 0,
    // Manual contact links: { [eventKey]: { contactId, updatedAt } }
    eventContactLinks: {},
    // Learned alias -> contactId: { [normalizedPhrase]: { contactId, updatedAt } }
    learnedAliases: {},
    // Reminder states: { [eventKey]: { status: 'to_prepare'|'prepared'|'sent', templateId, customBody, channel, sentAt, preparedAt, updatedAt } }
    reminderStates: {},
    // Local appointments (used in offline/demo mode or before Google connection)
    localEvents: [],
    googleEventsCache: [],
    calendarsCache: []
  };
}
