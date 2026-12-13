/**
 * Dual-purpose Google Maps controller (`src/map.ts`).
 *
 * Purpose:
 *   Loads Google Maps JS API strictly on demand (never at first paint),
 *   monitors auth/CSP/quota errors, supports `?mapdebug=1` diagnostics,
 *   renders the Home Service Area map with a ~15 km coverage circle, and
 *   provides an interactive Booking Form pin picker with explicit-tap
 *   geolocation.
 *
 * Public exports:
 *   - MapDebugState, ServiceAreaMapOptions, PickerMapOptions, FallbackOptions
 *   - getConfiguredMapsKey, isMapDebugEnabled, getMapDebugState
 *   - loadMaps, initServiceAreaMap, initPicker, showFallback
 */

/// <reference types="google.maps" />
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { CONFIG } from './config';
import { Lang, t } from './i18n';
import { iconExternalLink, iconMapPin, iconRefresh } from './icons';
import { isPinOutsideServiceArea, roundCoord6 } from './validation';

export interface MapDebugState {
  hasKey: boolean;
  keyLast4: string;
  origin: string;
  referrerPattern: string;
  loaderState: 'idle' | 'loading' | 'loaded' | 'error' | 'timeout' | 'offline' | 'nokey';
  lastErrorCode: string;
  lastErrorDetail: string;
  cspBlockedUri: string;
}

export interface ServiceAreaMapOptions {
  canvasEl: HTMLElement;
  debugSlot?: HTMLElement;
  lang: Lang;
  theme: 'light' | 'dark';
  onFallback: () => void;
}

export interface PickerResult {
  lat: number | null;
  lng: number | null;
  mapsLink: string;
  outsideArea: boolean;
}

export interface PickerMapOptions {
  canvasEl: HTMLElement;
  debugSlot?: HTMLElement;
  lang: Lang;
  theme: 'light' | 'dark';
  initialLat: number | null;
  initialLng: number | null;
  onChange: (result: PickerResult) => void;
  onFallback: () => void;
}

export interface FallbackOptions {
  title: string;
  desc: string;
  retryLabel?: string;
  externalLabel: string;
  onRetry?: () => void;
}

interface LoadedMapsLibraries {
  mapsLib: google.maps.MapsLibrary;
  markerLib: google.maps.MarkerLibrary;
  coreLib: google.maps.CoreLibrary;
  placesLib?: google.maps.PlacesLibrary;
}

const LOAD_TIMEOUT_MS = 10000;
let optionsConfigured = false;
let preconnectInjected = false;
let loadPromise: Promise<LoadedMapsLibraries> | null = null;
let quotaLatched = false;
let listenersAttached = false;

const debugState: MapDebugState = {
  hasKey: false,
  keyLast4: '',
  origin: typeof window !== 'undefined' ? window.location.origin : '',
  referrerPattern:
    typeof window !== 'undefined' ? `https://${window.location.host}/*` : '',
  loaderState: 'idle',
  lastErrorCode: '',
  lastErrorDetail: '',
  cspBlockedUri: '',
};

const KNOWN_ERROR_TRANSLATIONS: Array<{ match: string; code: string; detail: string }> = [
  {
    match: 'RefererNotAllowedMapError',
    code: 'RefererNotAllowedMapError',
    detail:
      'The Google Cloud API key referrer restriction blocks this origin. Add the exact referrer pattern above in Google Cloud Console.',
  },
  {
    match: 'ApiNotActivatedMapError',
    code: 'ApiNotActivatedMapError',
    detail:
      'Maps JavaScript API is not enabled on the Google Cloud project for this API key.',
  },
  {
    match: 'BillingNotEnabledMapError',
    code: 'BillingNotEnabledMapError',
    detail: 'Billing must be linked to the Google Cloud project (even within the free tier).',
  },
  {
    match: 'InvalidKeyMapError',
    code: 'InvalidKeyMapError',
    detail: 'The configured VITE_GOOGLE_MAPS_API_KEY was rejected by Google Maps.',
  },
  {
    match: 'MissingKeyMapError',
    code: 'MissingKeyMapError',
    detail: 'No API key was passed to the Google Maps loader.',
  },
  {
    match: 'OverQuotaMapError',
    code: 'OverQuotaMapError',
    detail: 'Daily Maps quota or budget cap has been reached.',
  },
  {
    match: 'OVER_QUERY_LIMIT',
    code: 'OVER_QUERY_LIMIT',
    detail: 'Maps service query limit reached.',
  },
  {
    match: 'RESOURCE_EXHAUSTED',
    code: 'RESOURCE_EXHAUSTED',
    detail: 'Maps API quota exhausted.',
  },
];

function recordGoogleErrorText(text: string): void {
  for (const item of KNOWN_ERROR_TRANSLATIONS) {
    if (text.includes(item.match)) {
      debugState.lastErrorCode = item.code;
      debugState.lastErrorDetail = item.detail;
      if (
        item.code === 'OverQuotaMapError' ||
        item.code === 'OVER_QUERY_LIMIT' ||
        item.code === 'RESOURCE_EXHAUSTED' ||
        item.code === 'BillingNotEnabledMapError'
      ) {
        quotaLatched = true;
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      window.dispatchEvent(new CustomEvent('km:map-debug-update'));
      return;
    }
  }
}

function attachGlobalDiagnosticListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  window.addEventListener('securitypolicyviolation', (ev) => {
    const uri = ev.blockedURI || ev.violatedDirective || '';
    if (uri) {
      debugState.cspBlockedUri = `${ev.violatedDirective}: ${uri}`;
      window.dispatchEvent(new CustomEvent('km:map-debug-update'));
    }
  });

  window.addEventListener('gmp-quota-exceeded', () => {
    quotaLatched = true;
    if (!debugState.lastErrorCode) {
      debugState.lastErrorCode = 'AuthOrQuotaError';
      debugState.lastErrorDetail =
        'Google Maps signaled gm_authFailure or a quota limit. Check Google Cloud billing, API activation, and HTTP referrer restrictions.';
    }
    if (debugState.loaderState === 'loading') {
      debugState.loaderState = 'error';
    }
    window.dispatchEvent(new CustomEvent('km:map-debug-update'));
  });
}

function injectMapsPreconnect(): void {
  if (preconnectInjected || typeof document === 'undefined') return;
  preconnectInjected = true;
  const hosts = ['https://maps.googleapis.com', 'https://maps.gstatic.com'];
  for (const href of hosts) {
    if (!document.head.querySelector(`link[rel="preconnect"][href="${href}"]`)) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = href;
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  }
}

export function getConfiguredMapsKey(): string {
  const raw = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_GOOGLE_MAPS_API_KEY') return '';
  return trimmed;
}

export function isMapDebugEnabled(): boolean {
  if (CONFIG.MAP_DEBUG_DEFAULT) return true;
  if (typeof window === 'undefined') return false;
  try {
    const search = new URLSearchParams(window.location.search);
    if (search.get('mapdebug') === '1') return true;
    const hashQueryIdx = window.location.hash.indexOf('?');
    if (hashQueryIdx !== -1) {
      const hashSearch = new URLSearchParams(window.location.hash.slice(hashQueryIdx + 1));
      if (hashSearch.get('mapdebug') === '1') return true;
    }
  } catch {
    // Ignore malformed URL params
  }
  return false;
}

export function getMapDebugState(): MapDebugState {
  const key = getConfiguredMapsKey();
  debugState.hasKey = Boolean(key);
  debugState.keyLast4 = key ? key.slice(-4) : '----';
  debugState.origin = typeof window !== 'undefined' ? window.location.origin : '';
  debugState.referrerPattern =
    typeof window !== 'undefined' ? `https://${window.location.host}/*` : '';
  return { ...debugState };
}

function renderDebugPanel(slot?: HTMLElement): void {
  if (!slot || !isMapDebugEnabled()) return;
  const info = getMapDebugState();
  slot.replaceChildren();

  const panel = document.createElement('aside');
  panel.className = 'km-map-debug mt-3';
  panel.setAttribute('aria-label', 'Map Diagnostics');

  const lines = [
    `Key configured: ${info.hasKey ? `YES (••••${info.keyLast4})` : 'NO'}`,
    `Origin: ${info.origin}`,
    `Expected HTTP referrer: ${info.referrerPattern}`,
    `Loader state: ${info.loaderState}`,
    `Last error: ${info.lastErrorCode || 'none'}${info.lastErrorDetail ? ` — ${info.lastErrorDetail}` : ''}`,
    `CSP violation: ${info.cspBlockedUri || 'none'}`,
  ];

  const title = document.createElement('p');
  title.className = 'font-semibold mb-1';
  title.textContent = 'Map Debug (?mapdebug=1)';
  panel.appendChild(title);

  for (const line of lines) {
    const p = document.createElement('p');
    p.textContent = line;
    panel.appendChild(p);
  }

  slot.appendChild(panel);
}

/**
 * Dynamically configures and loads Google Maps JS libraries once on demand.
 * Enforces a strict 10-second timeout so slow networks fall back cleanly.
 */
export async function loadMaps(lang: Lang): Promise<LoadedMapsLibraries> {
  attachGlobalDiagnosticListeners();

  const apiKey = getConfiguredMapsKey();
  if (!apiKey) {
    debugState.loaderState = 'nokey';
    debugState.lastErrorCode = 'MissingKey';
    debugState.lastErrorDetail = 'VITE_GOOGLE_MAPS_API_KEY is not set in environment variables.';
    throw new Error('MAPS_NO_KEY');
  }
  if (!navigator.onLine) {
    debugState.loaderState = 'offline';
    throw new Error('MAPS_OFFLINE');
  }
  if (quotaLatched) {
    debugState.loaderState = 'error';
    throw new Error('MAPS_QUOTA');
  }

  if (loadPromise) {
    return loadPromise;
  }

  injectMapsPreconnect();
  debugState.loaderState = 'loading';
  window.dispatchEvent(new CustomEvent('km:map-debug-update'));

  if (!optionsConfigured) {
    setOptions({
      key: apiKey,
      v: 'weekly',
      language: lang === 'ta' ? 'ta' : 'en',
      region: 'IN',
    });
    optionsConfigured = true;
  }

  const libsPromise = (async (): Promise<LoadedMapsLibraries> => {
    const promises: [
      Promise<google.maps.MapsLibrary>,
      Promise<google.maps.MarkerLibrary>,
      Promise<google.maps.CoreLibrary>,
      Promise<google.maps.PlacesLibrary> | Promise<undefined>
    ] = [
      importLibrary('maps') as Promise<google.maps.MapsLibrary>,
      importLibrary('marker') as Promise<google.maps.MarkerLibrary>,
      importLibrary('core') as Promise<google.maps.CoreLibrary>,
      CONFIG.MAP_SEARCH_ENABLED
        ? (importLibrary('places') as Promise<google.maps.PlacesLibrary>)
        : Promise.resolve(undefined),
    ];

    const [mapsLib, markerLib, coreLib, placesLib] = await Promise.all(promises);
    return { mapsLib, markerLib, coreLib, placesLib };
  })();

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      debugState.loaderState = 'timeout';
      debugState.lastErrorCode = 'LoaderTimeout';
      debugState.lastErrorDetail = 'Google Maps took longer than 10 seconds to load.';
      window.dispatchEvent(new CustomEvent('km:map-debug-update'));
      reject(new Error('MAPS_TIMEOUT'));
    }, LOAD_TIMEOUT_MS);
  });

  loadPromise = Promise.race([libsPromise, timeoutPromise])
    .then((libs) => {
      if (timeoutId) clearTimeout(timeoutId);
      debugState.loaderState = 'loaded';
      window.dispatchEvent(new CustomEvent('km:map-debug-update'));
      return libs;
    })
    .catch((err) => {
      if (timeoutId) clearTimeout(timeoutId);
      loadPromise = null; // Allow manual retry on transient failure
      if (debugState.loaderState === 'loading') {
        debugState.loaderState = 'error';
      }
      recordGoogleErrorText(String(err || ''));
      if (!debugState.lastErrorCode) {
        debugState.lastErrorCode = 'LoadFailed';
        debugState.lastErrorDetail = String(err || 'Unknown loader error');
      }
      window.dispatchEvent(new CustomEvent('km:map-debug-update'));
      throw err;
    });

  return loadPromise;
}

function externalMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

export function showFallback(containerEl: HTMLElement, opts: FallbackOptions): void {
  containerEl.replaceChildren();

  const box = document.createElement('div');
  box.className = 'max-w-md mx-auto flex flex-col items-center justify-center gap-2.5 p-5 text-center';

  box.appendChild(iconMapPin(28));

  const titleEl = document.createElement('p');
  titleEl.className = 'font-semibold text-base';
  titleEl.textContent = opts.title;
  box.appendChild(titleEl);

  const descEl = document.createElement('p');
  descEl.className = 'text-sm';
  descEl.style.color = 'var(--text-secondary)';
  descEl.textContent = opts.desc;
  box.appendChild(descEl);

  const actions = document.createElement('div');
  actions.className = 'flex flex-wrap items-center justify-center gap-2.5 mt-2';

  if (opts.onRetry && opts.retryLabel) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'km-btn km-btn-secondary';
    retryBtn.style.minHeight = '48px';
    retryBtn.appendChild(iconRefresh(16));
    const span = document.createElement('span');
    span.textContent = opts.retryLabel;
    retryBtn.appendChild(span);
    retryBtn.addEventListener('click', opts.onRetry);
    actions.appendChild(retryBtn);
  }

  const extLink = document.createElement('a');
  extLink.href = externalMapsUrl(
    CONFIG.SERVICE_AREA_CENTER.lat,
    CONFIG.SERVICE_AREA_CENTER.lng
  );
  extLink.target = '_blank';
  extLink.rel = 'noopener noreferrer';
  extLink.className = 'km-btn km-btn-secondary';
  extLink.style.minHeight = '48px';
  const extText = document.createElement('span');
  extText.textContent = opts.externalLabel;
  extLink.appendChild(extText);
  extLink.appendChild(iconExternalLink(15));
  actions.appendChild(extLink);

  box.appendChild(actions);
  containerEl.appendChild(box);
}

function createBrandPinNode(labelText: string): HTMLElement {
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'km-map-pin-badge';
  badge.setAttribute('data-active', 'true');
  badge.setAttribute('aria-label', labelText);

  const dot = document.createElement('span');
  dot.className = 'km-map-pin-dot';
  dot.setAttribute('aria-hidden', 'true');

  const txt = document.createElement('span');
  txt.textContent = labelText;

  badge.appendChild(dot);
  badge.appendChild(txt);
  return badge;
}

function attachMapResizeHooks(
  map: google.maps.Map,
  containerEl: HTMLElement,
  getCenter: () => { lat: number; lng: number }
): () => void {
  let ro: ResizeObserver | null = null;
  let lastWidth = containerEl.clientWidth;

  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(() => {
      const w = containerEl.clientWidth;
      if (w > 0 && Math.abs(w - lastWidth) > 8) {
        lastWidth = w;
        google.maps.event.trigger(map, 'resize');
        map.panTo(getCenter());
      }
    });
    ro.observe(containerEl);
  }

  const onVisChange = () => {
    if (!document.hidden && containerEl.clientWidth > 0) {
      google.maps.event.trigger(map, 'resize');
      map.panTo(getCenter());
    }
  };
  document.addEventListener('visibilitychange', onVisChange);

  return () => {
    if (ro) ro.disconnect();
    document.removeEventListener('visibilitychange', onVisChange);
  };
}

/**
 * Mounts the Home Service Area Map centered on Vaniyambadi with a coverage circle
 * (`CONFIG.SERVICE_AREA_RADIUS_KM`) and single labelled KindMate pin.
 */
export async function initServiceAreaMap(opts: ServiceAreaMapOptions): Promise<() => void> {
  const { canvasEl, debugSlot, lang, theme, onFallback } = opts;
  let disposed = false;

  const onDebugUpdate = () => renderDebugPanel(debugSlot);
  window.addEventListener('km:map-debug-update', onDebugUpdate);
  renderDebugPanel(debugSlot);

  try {
    const { mapsLib, markerLib, coreLib } = await loadMaps(lang);
    if (disposed) {
      window.removeEventListener('km:map-debug-update', onDebugUpdate);
      return () => {};
    }

    canvasEl.replaceChildren();
    const center = CONFIG.SERVICE_AREA_CENTER;
    const colorScheme =
      theme === 'dark' ? coreLib.ColorScheme?.DARK : coreLib.ColorScheme?.LIGHT;

    const map = new mapsLib.Map(canvasEl, {
      center,
      zoom: 12,
      mapId: 'DEMO_MAP_ID',
      colorScheme,
      gestureHandling: 'cooperative',
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    } as google.maps.MapOptions);

    // Highlight approximate Vaniyambadi coverage radius
    const circle = new mapsLib.Circle({
      map,
      center,
      radius: CONFIG.SERVICE_AREA_RADIUS_KM * 1000,
      strokeColor: theme === 'dark' ? '#EDC497' : '#3C1D11',
      strokeOpacity: 0.72,
      strokeWeight: 2,
      fillColor: '#D8A575',
      fillOpacity: theme === 'dark' ? 0.16 : 0.14,
      clickable: false,
    });

    const pinLabel = `KindMate — ${CONFIG.SERVICE_AREA}`;
    const pinBadge = createBrandPinNode(pinLabel);
    const marker = new markerLib.AdvancedMarkerElement({
      map,
      position: center,
      title: pinLabel,
    });
    marker.append(pinBadge);

    const recenter = () => {
      map.panTo(center);
      map.setZoom(12);
    };
    pinBadge.addEventListener('click', recenter);
    marker.addListener('click', recenter);

    const detachResize = attachMapResizeHooks(map, canvasEl, () => center);

    renderDebugPanel(debugSlot);

    return () => {
      disposed = true;
      detachResize();
      circle.setMap(null);
      marker.map = null;
      window.removeEventListener('km:map-debug-update', onDebugUpdate);
    };
  } catch {
    renderDebugPanel(debugSlot);
    if (!disposed) onFallback();
    return () => {
      disposed = true;
      window.removeEventListener('km:map-debug-update', onDebugUpdate);
    };
  }
}

/**
 * Mounts the Booking Form interactive pin picker.
 * Never requests device geolocation unless the user taps "Use my current location".
 */
export async function initPicker(opts: PickerMapOptions): Promise<{
  dispose: () => void;
  clearPin: () => void;
  locateMe: () => Promise<'ok' | 'denied' | 'timeout' | 'unsupported'>;
  searchPlace?: (query: string) => Promise<void>;
}> {
  const {
    canvasEl,
    debugSlot,
    lang,
    theme,
    initialLat,
    initialLng,
    onChange,
    onFallback,
  } = opts;

  let disposed = false;
  let currentMarker: google.maps.marker.AdvancedMarkerElement | null = null;
  let mapInstance: google.maps.Map | null = null;
  let detachResize: (() => void) | null = null;
  let searchTimer: ReturnType<typeof setTimeout> | null = null;

  const hasInitial = initialLat !== null && initialLng !== null;
  let activePos = hasInitial
    ? { lat: roundCoord6(initialLat), lng: roundCoord6(initialLng) }
    : null;

  const onDebugUpdate = () => renderDebugPanel(debugSlot);
  window.addEventListener('km:map-debug-update', onDebugUpdate);
  renderDebugPanel(debugSlot);

  try {
    const { mapsLib, markerLib, coreLib, placesLib } = await loadMaps(lang);
    if (disposed) {
      window.removeEventListener('km:map-debug-update', onDebugUpdate);
      return {
        dispose: () => {},
        clearPin: () => {},
        locateMe: async () => 'unsupported',
      };
    }

    canvasEl.replaceChildren();
    const startCenter = activePos || CONFIG.SERVICE_AREA_CENTER;
    const colorScheme =
      theme === 'dark' ? coreLib.ColorScheme?.DARK : coreLib.ColorScheme?.LIGHT;

    const map = new mapsLib.Map(canvasEl, {
      center: startCenter,
      zoom: activePos ? 16 : 13,
      mapId: 'DEMO_MAP_ID',
      colorScheme,
      gestureHandling: 'cooperative',
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    } as google.maps.MapOptions);
    mapInstance = map;

    const placeOrMovePin = (latRaw: number, lngRaw: number, pan = false) => {
      const lat = roundCoord6(latRaw);
      const lng = roundCoord6(lngRaw);
      activePos = { lat, lng };

      if (!currentMarker) {
        currentMarker = new markerLib.AdvancedMarkerElement({
          map,
          position: activePos,
          gmpDraggable: true,
          title: t(lang, 'pickerHeading'),
        });
        currentMarker.addListener('dragend', () => {
          const p = currentMarker?.position;
          if (!p) return;
          const maybeFn = p as unknown as { lat: unknown; lng: unknown };
          const pLat =
            typeof maybeFn.lat === 'function'
              ? (maybeFn.lat as () => number)()
              : Number(maybeFn.lat);
          const pLng =
            typeof maybeFn.lng === 'function'
              ? (maybeFn.lng as () => number)()
              : Number(maybeFn.lng);
          if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
            placeOrMovePin(pLat, pLng, false);
          }
        });
      } else {
        currentMarker.map = map;
        currentMarker.position = activePos;
      }

      if (pan) {
        map.panTo(activePos);
        if ((map.getZoom() || 0) < 15) map.setZoom(16);
      }

      onChange({
        lat,
        lng,
        mapsLink: `https://www.google.com/maps?q=${lat},${lng}`,
        outsideArea: isPinOutsideServiceArea(lat, lng),
      });
    };

    if (activePos) {
      placeOrMovePin(activePos.lat, activePos.lng, false);
    }

    map.addListener('click', (ev: google.maps.MapMouseEvent) => {
      if (!ev.latLng) return;
      placeOrMovePin(ev.latLng.lat(), ev.latLng.lng(), true);
    });

    detachResize = attachMapResizeHooks(
      map,
      canvasEl,
      () => activePos || CONFIG.SERVICE_AREA_CENTER
    );

    const clearPin = () => {
      activePos = null;
      if (currentMarker) {
        currentMarker.map = null;
      }
      onChange({
        lat: null,
        lng: null,
        mapsLink: '',
        outsideArea: false,
      });
    };

    const locateMe = (): Promise<'ok' | 'denied' | 'timeout' | 'unsupported'> => {
      if (!navigator.geolocation) {
        return Promise.resolve('unsupported');
      }
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (disposed) {
              resolve('ok');
              return;
            }
            placeOrMovePin(pos.coords.latitude, pos.coords.longitude, true);
            resolve('ok');
          },
          (err) => {
            if (err.code === err.PERMISSION_DENIED) {
              resolve('denied');
            } else if (err.code === err.TIMEOUT) {
              resolve('timeout');
            } else {
              resolve('unsupported');
            }
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
      });
    };

    const searchPlace =
      CONFIG.MAP_SEARCH_ENABLED && placesLib
        ? (query: string) =>
            new Promise<void>((resolve) => {
              if (searchTimer) clearTimeout(searchTimer);
              const trimmed = query.trim();
              if (trimmed.length < 3) {
                resolve();
                return;
              }
              searchTimer = setTimeout(async () => {
                try {
                  const res = await placesLib.Place.searchByText({
                    textQuery: `${trimmed}, Vaniyambadi, Tamil Nadu`,
                    fields: ['location', 'displayName'],
                    locationBias: CONFIG.SERVICE_AREA_CENTER,
                    region: 'IN',
                    language: lang === 'ta' ? 'ta' : 'en',
                    maxResultCount: 1,
                    internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
                  } as google.maps.places.SearchByTextRequest);
                  const first = res.places?.[0];
                  if (first?.location && !disposed) {
                    placeOrMovePin(first.location.lat(), first.location.lng(), true);
                  }
                } catch (err) {
                  recordGoogleErrorText(String(err || ''));
                } finally {
                  resolve();
                }
              }, 300);
            })
        : undefined;

    renderDebugPanel(debugSlot);

    return {
      dispose: () => {
        disposed = true;
        if (searchTimer) clearTimeout(searchTimer);
        if (detachResize) detachResize();
        if (currentMarker) currentMarker.map = null;
        mapInstance = null;
        window.removeEventListener('km:map-debug-update', onDebugUpdate);
      },
      clearPin,
      locateMe,
      searchPlace,
    };
  } catch {
    renderDebugPanel(debugSlot);
    if (!disposed) onFallback();
    return {
      dispose: () => {
        disposed = true;
        if (mapInstance) mapInstance = null;
        window.removeEventListener('km:map-debug-update', onDebugUpdate);
      },
      clearPin: () => {},
      locateMe: async () => 'unsupported',
    };
  }
}
