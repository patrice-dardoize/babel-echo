/**
 * Zero-key address autocomplete service for Babel Echo:
 * 1. Primary (France): IGN Géoplateforme BAN (`https://data.geopf.fr/geocodage/search`)
 * 2. Fallback (International): Photon / OpenStreetMap (`https://photon.komoot.io/api/`)
 */

const IGN_SEARCH_URL = 'https://data.geopf.fr/geocodage/search';
const IGN_REVERSE_URL = 'https://data.geopf.fr/geocodage/reverse';
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api/';
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse';
const queryCache = new Map();
let activeMenuEl = null;

function formatPhotonFeature(feat) {
  const p = feat?.properties || {};
  const coords = Array.isArray(feat?.geometry?.coordinates) ? feat.geometry.coordinates : null;
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
  const mainPart = p.name && p.name !== streetLine ? p.name : '';
  const cityPart = [p.postcode, p.city || p.town || p.village || p.municipality]
    .filter(Boolean)
    .join(' ')
    .trim();

  const pieces = [];
  if (mainPart) pieces.push(mainPart);
  if (streetLine) pieces.push(streetLine);
  if (cityPart) pieces.push(cityPart);
  if (p.country && p.country.toLowerCase() !== 'france') pieces.push(p.country);

  const label = pieces.join(', ').trim();
  if (!label) return null;

  const context = [p.county || p.state, p.country].filter(Boolean).join(', ');
  return {
    label,
    context,
    city: p.city || p.town || p.village || p.municipality || '',
    source: 'OSM',
    lon: coords ? Number(coords[0]) : null,
    lat: coords ? Number(coords[1]) : null
  };
}

export async function searchAddresses(query, { limit = 6, signal } = {}) {
  const q = String(query || '').trim();
  if (q.length < 3 || !navigator.onLine) return [];

  const cacheKey = `${q.toLowerCase()}|${limit}`;
  if (queryCache.has(cacheKey)) {
    return queryCache.get(cacheKey);
  }

  const results = [];
  const seen = new Set();

  // 1. Primary: IGN Géoplateforme (Base Adresse Nationale, France)
  try {
    const url = `${IGN_SEARCH_URL}?q=${encodeURIComponent(q)}&limit=${limit}&autocomplete=1`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = await res.json();
      for (const feat of data.features || []) {
        const props = feat?.properties || {};
        const coords = Array.isArray(feat?.geometry?.coordinates) ? feat.geometry.coordinates : null;
        const label = String(props.label || '').trim();
        if (!label) continue;
        const norm = label.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        results.push({
          label,
          context: String(props.context || props.city || '').trim(),
          city: String(props.city || '').trim(),
          source: 'IGN',
          lon: coords ? Number(coords[0]) : null,
          lat: coords ? Number(coords[1]) : null
        });
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  // 2. Fallback / International complement: Photon (OpenStreetMap)
  if (results.length < 2) {
    try {
      const url = `${PHOTON_SEARCH_URL}?q=${encodeURIComponent(q)}&limit=${limit}&lang=fr`;
      const res = await fetch(url, { signal });
      if (res.ok) {
        const data = await res.json();
        for (const feat of data.features || []) {
          const item = formatPhotonFeature(feat);
          if (!item) continue;
          const norm = item.label.toLowerCase();
          if (seen.has(norm)) continue;
          seen.add(norm);
          results.push(item);
          if (results.length >= limit) break;
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
    }
  }

  if (queryCache.size >= 60) {
    const firstKey = queryCache.keys().next().value;
    queryCache.delete(firstKey);
  }
  queryCache.set(cacheKey, results);
  return results;
}

export async function geocodeAddress(query, { signal } = {}) {
  const results = await searchAddresses(query, { limit: 1, signal });
  const first = results[0];
  if (first && Number.isFinite(first.lat) && Number.isFinite(first.lon)) {
    return first;
  }
  return null;
}

export async function reverseGeocode(lat, lon, { signal } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (!navigator.onLine) {
    return {
      label: `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
      context: 'Hors ligne',
      city: '',
      source: 'GPS',
      lat,
      lon
    };
  }

  // 1. Primary (France): IGN Géoplateforme BAN reverse geocoding
  try {
    const url = `${IGN_REVERSE_URL}?lon=${encodeURIComponent(lon)}&lat=${encodeURIComponent(lat)}&limit=1`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = await res.json();
      const feat = (data.features || [])[0];
      const props = feat?.properties || {};
      const label = String(props.label || '').trim();
      if (label) {
        return {
          label,
          context: String(props.context || props.city || '').trim(),
          city: String(props.city || '').trim(),
          source: 'IGN',
          lat,
          lon
        };
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  // 2. Fallback (International): Photon / OpenStreetMap reverse geocoding
  try {
    const url = `${PHOTON_REVERSE_URL}?lon=${encodeURIComponent(lon)}&lat=${encodeURIComponent(lat)}&lang=fr`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = await res.json();
      const feat = (data.features || [])[0];
      const item = feat ? formatPhotonFeature(feat) : null;
      if (item) {
        return { ...item, lat, lon };
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  return {
    label: `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
    context: 'Coordonnées GPS',
    city: '',
    source: 'GPS',
    lat,
    lon
  };
}

export function closeAddressAutocomplete() {
  if (activeMenuEl) {
    activeMenuEl.remove();
    activeMenuEl = null;
  }
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Attaches a floating Liquid Glass autocomplete popover to an address <input>.
 * Uses position:fixed on document.body to avoid any backdrop-filter / modal clipping.
 */
export function attachAddressAutocomplete(inputEl, { onSelect } = {}) {
  if (!inputEl || inputEl.dataset.addrAcBound === '1') return;
  inputEl.dataset.addrAcBound = '1';
  inputEl.setAttribute('autocomplete', 'off');

  let debounceTimer = null;
  let abortCtrl = null;
  let items = [];
  let activeIdx = -1;

  const positionMenu = (menu) => {
    const rect = inputEl.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      closeAddressAutocomplete();
      return;
    }
    const spaceBelow = window.innerHeight - rect.bottom;
    const maxH = 240;
    const openUp = spaceBelow < 160 && rect.top > spaceBelow;

    menu.style.width = `${Math.max(240, rect.width)}px`;
    menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(240, rect.width) - 8))}px`;
    if (openUp) {
      menu.style.top = 'auto';
      menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
      menu.style.maxHeight = `${Math.min(maxH, rect.top - 16)}px`;
    } else {
      menu.style.bottom = 'auto';
      menu.style.top = `${rect.bottom + 6}px`;
      menu.style.maxHeight = `${Math.min(maxH, spaceBelow - 16)}px`;
    }
  };

  const pickItem = (item) => {
    inputEl.value = item.label;
    closeAddressAutocomplete();
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof onSelect === 'function') onSelect(item);
  };

  const renderMenu = () => {
    closeAddressAutocomplete();
    if (!items.length || document.activeElement !== inputEl) return;

    const menu = document.createElement('div');
    menu.className = 'addr-suggest-menu';
    menu.setAttribute('role', 'listbox');
    menu.innerHTML = items
      .map(
        (item, idx) => `
      <button type="button" class="addr-suggest-item ${idx === activeIdx ? 'active' : ''}" data-sidx="${idx}" role="option">
        <div class="addr-suggest-main">
          <span class="addr-suggest-label">📍 ${escapeHtml(item.label)}</span>
          ${item.context ? `<span class="addr-suggest-ctx">${escapeHtml(item.context)}</span>` : ''}
        </div>
        <span class="addr-suggest-src">${escapeHtml(item.source)}</span>
      </button>`
      )
      .join('');

    menu.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('[data-sidx]');
      if (!btn) return;
      e.preventDefault();
      const idx = Number(btn.dataset.sidx);
      if (items[idx]) pickItem(items[idx]);
    });

    document.body.appendChild(menu);
    activeMenuEl = menu;
    positionMenu(menu);
  };

  const runSearch = async () => {
    const q = inputEl.value.trim();
    if (q.length < 3) {
      items = [];
      closeAddressAutocomplete();
      return;
    }
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();

    try {
      const found = await searchAddresses(q, { limit: 6, signal: abortCtrl.signal });
      items = found;
      activeIdx = -1;
      renderMenu();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        closeAddressAutocomplete();
      }
    }
  };

  inputEl.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runSearch, 260);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (!activeMenuEl || !items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % items.length;
      renderMenu();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + items.length) % items.length;
      renderMenu();
    } else if (e.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
      e.preventDefault();
      pickItem(items[activeIdx]);
    } else if (e.key === 'Escape') {
      if (activeMenuEl) {
        e.preventDefault();
        e.stopPropagation();
        closeAddressAutocomplete();
      }
    }
  });

  inputEl.addEventListener('blur', () => {
    setTimeout(() => {
      if (document.activeElement !== inputEl) {
        closeAddressAutocomplete();
      }
    }, 140);
  });
}
