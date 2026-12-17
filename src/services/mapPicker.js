/**
 * Interactive Map Address Picker for Babel Echo.
 * Uses Leaflet (loaded lazily on demand) + OpenStreetMap tiles
 * + IGN Géoplateforme BAN / Photon OSM reverse geocoding.
 */
import { geocodeAddress, reverseGeocode } from './addressSuggest.js';

const LEAFLET_CDNS = [
  {
    css: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
    js: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'
  },
  {
    css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
  }
];

let leafletLoadPromise = null;

function injectStylesheet(href) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`link[data-leaflet-css="${href}"]`);
    if (existing) {
      resolve();
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.leafletCss = href;
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      reject(new Error(`CSS failed: ${href}`));
    };
    document.head.appendChild(link);
  });
}

function injectScript(src) {
  return new Promise((resolve, reject) => {
    if (window.L && typeof window.L.map === 'function') {
      resolve(window.L);
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      if (window.L && typeof window.L.map === 'function') resolve(window.L);
      else reject(new Error(`Leaflet global missing after ${src}`));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`JS failed: ${src}`));
    };
    document.head.appendChild(script);
  });
}

export function loadLeaflet() {
  if (window.L && typeof window.L.map === 'function') {
    return Promise.resolve(window.L);
  }
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = (async () => {
    let lastErr = null;
    for (const cdn of LEAFLET_CDNS) {
      try {
        await injectStylesheet(cdn.css);
        const L = await injectScript(cdn.js);
        return L;
      } catch (err) {
        lastErr = err;
      }
    }
    leafletLoadPromise = null;
    throw lastErr || new Error('Impossible de charger la cartographie');
  })();

  return leafletLoadPromise;
}

function createPinIcon(L) {
  return L.divIcon({
    className: 'be-map-pin-wrap',
    html: `<div class="be-map-pin" aria-hidden="true">
      <svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17 1.5C8.44 1.5 1.5 8.44 1.5 17C1.5 28.1 17 40.5 17 40.5C17 40.5 32.5 28.1 32.5 17C32.5 8.44 25.56 1.5 17 1.5Z" fill="var(--accent-hex, #0d9488)" stroke="#ffffff" stroke-width="2.5"/>
        <circle cx="17" cy="16.5" r="5.5" fill="#ffffff"/>
      </svg>
    </div>`,
    iconSize: [34, 42],
    iconAnchor: [17, 41]
  });
}

/**
 * Mounts a Leaflet map inside `containerEl` with click + drag reverse geocoding.
 * Returns a controller `{ destroy, locateMe, focusCoordinates, focusAddress }`.
 */
export async function mountAddressMapPicker({
  containerEl,
  initialAddress = '',
  onSelectionChange = () => {},
  onLoadingChange = () => {}
}) {
  const L = await loadLeaflet();
  let destroyed = false;
  let activeAbort = null;
  let marker = null;

  const map = L.map(containerEl, {
    center: [46.603354, 1.888334], // France center fallback
    zoom: 6,
    zoomControl: true,
    attributionControl: true
  });

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  const pinIcon = createPinIcon(L);

  const placeMarker = (lat, lon, { pan = false, zoom = null } = {}) => {
    if (destroyed) return;
    if (!marker) {
      marker = L.marker([lat, lon], { icon: pinIcon, draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        resolvePoint(pos.lat, pos.lng);
      });
    } else {
      marker.setLatLng([lat, lon]);
    }
    if (pan) {
      const targetZoom = zoom ?? Math.max(map.getZoom(), 16);
      map.setView([lat, lon], targetZoom, { animate: true });
    }
  };

  const resolvePoint = async (lat, lon, prefilled = null) => {
    if (destroyed) return;
    if (activeAbort) activeAbort.abort();
    activeAbort = new AbortController();

    if (prefilled && prefilled.label) {
      onLoadingChange(false);
      onSelectionChange({ ...prefilled, lat, lon });
      return;
    }

    onLoadingChange(true);
    try {
      const res = await reverseGeocode(lat, lon, { signal: activeAbort.signal });
      if (destroyed) return;
      onLoadingChange(false);
      if (res) onSelectionChange(res);
    } catch (err) {
      if (err?.name !== 'AbortError' && !destroyed) {
        onLoadingChange(false);
        onSelectionChange({
          label: `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
          city: '',
          context: 'Coordonnées GPS',
          source: 'GPS',
          lat,
          lon
        });
      }
    }
  };

  map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    placeMarker(lat, lng, { pan: false });
    resolvePoint(lat, lng);
  });

  // Ensure Leaflet computes exact viewport dimensions after modal opens
  const resizeTimer = setTimeout(() => {
    if (!destroyed) map.invalidateSize();
  }, 80);

  const focusCoordinates = (lat, lon, { zoom = 16, prefilled = null } = {}) => {
    if (destroyed || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    placeMarker(lat, lon, { pan: true, zoom });
    resolvePoint(lat, lon, prefilled);
  };

  const focusAddress = async (query) => {
    const q = String(query || '').trim();
    if (!q || destroyed) return false;
    if (activeAbort) activeAbort.abort();
    activeAbort = new AbortController();
    onLoadingChange(true);
    try {
      const found = await geocodeAddress(q, { signal: activeAbort.signal });
      if (destroyed) return false;
      onLoadingChange(false);
      if (found && Number.isFinite(found.lat) && Number.isFinite(found.lon)) {
        placeMarker(found.lat, found.lon, { pan: true, zoom: 16 });
        onSelectionChange(found);
        return true;
      }
      return false;
    } catch (err) {
      if (err?.name !== 'AbortError' && !destroyed) onLoadingChange(false);
      return false;
    }
  };

  const locateMe = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Géolocalisation non prise en charge sur cet appareil.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (destroyed) return;
          const { latitude, longitude } = pos.coords;
          focusCoordinates(latitude, longitude, { zoom: 16 });
          resolve({ lat: latitude, lon: longitude });
        },
        (err) => {
          if (err?.code === 1) reject(new Error('Accès à la position refusé.'));
          else reject(new Error('Position actuelle indisponible.'));
        },
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
      );
    });

  // If an initial address is already present, geocode and center on it
  if (initialAddress && initialAddress.trim().length >= 3) {
    focusAddress(initialAddress.trim());
  }

  return {
    focusCoordinates,
    focusAddress,
    locateMe,
    invalidateSize: () => {
      if (!destroyed) map.invalidateSize();
    },
    destroy: () => {
      destroyed = true;
      clearTimeout(resizeTimer);
      if (activeAbort) activeAbort.abort();
      try {
        map.remove();
      } catch {
        // Ignore cleanup errors if DOM already detached
      }
    }
  };
}
