import { APP_CONFIG } from '../config.js';
import { kvGet, kvSet } from './db.js';

const BABEL_ASSETS_CACHE_KEY = 'babel_assets_wallpapers_cache';
const BABEL_ASSETS_LANGS_CACHE_KEY = 'babel_assets_languages_cache';
const DEFAULT_BASE_URL = 'https://patrice-dardoize.github.io/babel-assets';

const LEGACY_WP_TO_ASSET = {
  'wp-spring': 'asset:spring',
  'wp-summer': 'asset:summer',
  'wp-autumn': 'asset:autumn',
  'wp-winter': 'asset:winter',
  'wp-starry': 'asset:starry',
  'wp-aurora': 'asset:aurora',
  'wp-aquatic': 'asset:aurora',
  'wp-beach': 'asset:seaside',
  'wp-ocean': 'asset:aurora',
  'wp-sunset': 'asset:aurora',
  'wp-forest': 'asset:aurora',
  'wp-amethyst': 'asset:aurora',
  'wp-obsidian': 'asset:aurora'
};

function getBabelAssetsBaseUrl() {
  return (APP_CONFIG.babelAssetsUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function normalizeIsoLang(lang) {
  return String(lang || '').trim().toLowerCase().split(/[-_]/)[0] || '';
}

function appendCacheBuster(url) {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}t=${Date.now()}`;
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(appendCacheBuster(url), {
      cache: 'no-cache',
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`BabelAssets HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Normalize legacy local wallpaper identifiers to BabelAssets IDs (defaulting to asset:aurora).
 */
export function normalizeWallpaperId(wp) {
  if (!wp) return 'asset:aurora';
  if (wp === 'wp-bing' || String(wp).startsWith('asset:')) return wp;
  return LEGACY_WP_TO_ASSET[wp] || 'asset:aurora';
}

/**
 * Resolve preferred BabelAssets image dimension URL for a wallpaper item.
 */
export function resolveBabelAssetImageUrl(item, preferredDim = 'fullhd') {
  const dims = item?.dimensions;
  if (!dims) return '';
  if (preferredDim === 'thumbnail') {
    return dims.thumbnail?.url || dims.fullhd?.url || dims['4k']?.url || '';
  }
  if (preferredDim === '4k') {
    return dims['4k']?.url || dims.fullhd?.url || dims.thumbnail?.url || '';
  }
  return dims.fullhd?.url || dims['4k']?.url || dims.thumbnail?.url || '';
}

/**
 * Resolve localized display name of a BabelAssets item (API v1.1 `names[lang]` + `name`).
 */
export function resolveBabelAssetName(item, lang = 'en') {
  if (!item) return '';
  const code = normalizeIsoLang(lang);
  const names = item.names && typeof item.names === 'object' ? item.names : null;
  if (names) {
    if (code && names[code]) return names[code];
    if (item.name) return item.name;
    if (names.en) return names.en;
    const first = Object.values(names).find((v) => typeof v === 'string' && v.trim());
    if (first) return first;
  }
  return item.name || item.id || '';
}

/**
 * Choose optimal wallpaper resolution based on current viewport size and pixel density.
 */
export function getPreferredBackdropDim() {
  const pxWidth = (window.innerWidth || 1280) * (window.devicePixelRatio || 1);
  return pxWidth > 2000 ? '4k' : 'fullhd';
}

/**
 * Read cached BabelAssets wallpaper items from IndexedDB.
 */
export async function getCachedBabelAssetsWallpapers() {
  const cached = await kvGet(BABEL_ASSETS_CACHE_KEY, null);
  return Array.isArray(cached?.items) ? cached.items : [];
}

/**
 * Discover supported languages from GET /api/languages.json (OpenAPI v1.1 step 1).
 */
export async function fetchBabelAssetsLanguages() {
  const baseUrl = getBabelAssetsBaseUrl();
  try {
    const doc = await fetchJsonWithTimeout(`${baseUrl}/api/languages.json`);
    const languages = Array.isArray(doc?.languages) ? doc.languages.filter((l) => l && l.code) : [];
    const manifest = {
      version: doc?.version || '1.1',
      baseUrl: (doc?.baseUrl || baseUrl).replace(/\/+$/, ''),
      defaultLanguage: normalizeIsoLang(doc?.defaultLanguage) || 'en',
      updatedAt: doc?.updatedAt || new Date().toISOString(),
      languages
    };
    await kvSet(BABEL_ASSETS_LANGS_CACHE_KEY, manifest);
    return manifest;
  } catch {
    const cached = await kvGet(BABEL_ASSETS_LANGS_CACHE_KEY, null);
    if (cached && Array.isArray(cached.languages)) return cached;
    return {
      version: '1.1',
      baseUrl,
      defaultLanguage: 'en',
      updatedAt: null,
      languages: []
    };
  }
}

/**
 * Resolve a supported language entry against the /api/languages.json manifest.
 */
function pickSupportedLanguageEntry(manifest, requestedLang) {
  const req = normalizeIsoLang(requestedLang);
  const list = Array.isArray(manifest?.languages) ? manifest.languages : [];
  const defaultCode = normalizeIsoLang(manifest?.defaultLanguage) || 'en';
  const exact = req ? list.find((l) => normalizeIsoLang(l.code) === req) : null;
  if (exact) return { code: normalizeIsoLang(exact.code), categoriesEndpoint: exact.categoriesEndpoint || '' };
  const defEntry = list.find((l) => l.default) || list.find((l) => normalizeIsoLang(l.code) === defaultCode);
  if (defEntry) {
    return {
      code: normalizeIsoLang(defEntry.code),
      categoriesEndpoint: defEntry.categoriesEndpoint || ''
    };
  }
  return { code: req || defaultCode, categoriesEndpoint: '' };
}

/**
 * Fetch a localized asset category following BabelAssets OpenAPI v1.1 flow:
 * 1) GET /api/languages.json
 * 2) GET /api/{lang}/categories.json (to resolve localized category endpoint)
 * 3) GET /api/{lang}/categories/{categoryId}.json (fallback: /api/categories/{categoryId}.json)
 */
export async function fetchBabelAssetsCategory(categoryId = 'wallpapers', requestedLang = 'en') {
  const manifest = await fetchBabelAssetsLanguages();
  const baseUrl = (manifest.baseUrl || getBabelAssetsBaseUrl()).replace(/\/+$/, '');
  const pickedLang = pickSupportedLanguageEntry(manifest, requestedLang);
  const langCode = pickedLang.code || 'en';

  let categoryEndpoint = `${baseUrl}/api/${encodeURIComponent(langCode)}/categories/${encodeURIComponent(categoryId)}.json`;
  const categoriesUrl =
    pickedLang.categoriesEndpoint || `${baseUrl}/api/${encodeURIComponent(langCode)}/categories.json`;

  try {
    const catsDoc = await fetchJsonWithTimeout(categoriesUrl);
    const cat = Array.isArray(catsDoc?.categories)
      ? catsDoc.categories.find((c) => c && c.id === categoryId)
      : null;
    if (cat) {
      categoryEndpoint = cat.localizedEndpoints?.[langCode] || cat.endpoint || categoryEndpoint;
    }
  } catch {
    // Proceed directly with deterministic /api/{lang}/categories/{categoryId}.json path
  }

  let doc;
  try {
    doc = await fetchJsonWithTimeout(categoryEndpoint);
  } catch {
    // Fallback to default unlocalized endpoint (returns default English + full `names` map)
    const defaultEndpoint = `${baseUrl}/api/categories/${encodeURIComponent(categoryId)}.json`;
    doc = await fetchJsonWithTimeout(defaultEndpoint);
  }

  const items = Array.isArray(doc?.items)
    ? doc.items.filter((it) => it && it.id && it.dimensions)
    : [];

  return {
    version: doc?.version || '1.1',
    language: normalizeIsoLang(doc?.language) || langCode,
    languages: Array.isArray(doc?.languages) ? doc.languages : [],
    category: doc?.category || { id: categoryId },
    updatedAt: doc?.updatedAt || new Date().toISOString(),
    items
  };
}

/**
 * Fetch the dynamic wallpapers catalog from BabelAssets API v1.1 in the active language and persist cache.
 */
export async function fetchBabelAssetsWallpapers(requestedLang = 'en') {
  const result = await fetchBabelAssetsCategory('wallpapers', requestedLang);
  await kvSet(BABEL_ASSETS_CACHE_KEY, {
    version: result.version,
    language: result.language,
    languages: result.languages,
    category: result.category,
    updatedAt: result.updatedAt,
    items: result.items
  });
  return result.items;
}
