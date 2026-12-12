/// <reference types="google.maps" />
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { Lang } from './i18n';

export interface VaniyambadiPin {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

interface CachedAreaData {
  center: { lat: number; lng: number };
  pins: VaniyambadiPin[];
}

const sessionCache: Partial<Record<Lang, CachedAreaData>> = {};
let optionsConfigured = false;
let quotaLatched = false;

function isQuotaError(err: unknown): boolean {
  const text = String(err || '');
  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuota') ||
    text.includes('Quota')
  );
}

function createPinBadge(labelText: string, active: boolean): HTMLElement {
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'km-map-pin-badge';
  badge.setAttribute('aria-label', labelText);
  if (active) badge.setAttribute('data-active', 'true');

  const dot = document.createElement('span');
  dot.className = 'km-map-pin-dot';
  dot.setAttribute('aria-hidden', 'true');

  const txt = document.createElement('span');
  txt.textContent = labelText;
  badge.appendChild(dot);
  badge.appendChild(txt);
  return badge;
}

export function getConfiguredMapsKey(): string {
  const raw = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_GOOGLE_MAPS_API_KEY') return '';
  return trimmed;
}

export async function mountVaniyambadiMap(opts: {
  canvasEl: HTMLElement;
  lang: Lang;
  onSelectPin: (pin: VaniyambadiPin) => void;
  onFallback: () => void;
}): Promise<() => void> {
  const { canvasEl, lang, onSelectPin, onFallback } = opts;
  const apiKey = getConfiguredMapsKey();
  if (!apiKey || !navigator.onLine || quotaLatched) {
    onFallback();
    return () => {};
  }

  let disposed = false;

  try {
    if (!optionsConfigured) {
      setOptions({
        key: apiKey,
        v: 'weekly',
        language: lang === 'ta' ? 'ta' : 'en',
        region: 'IN',
      });
      optionsConfigured = true;
    }

    const [mapsLib, markerLib, placesLib, coreLib] = await Promise.all([
      importLibrary('maps') as Promise<google.maps.MapsLibrary>,
      importLibrary('marker') as Promise<google.maps.MarkerLibrary>,
      importLibrary('places') as Promise<google.maps.PlacesLibrary>,
      importLibrary('core') as Promise<google.maps.CoreLibrary>,
    ]);

    if (disposed) return () => {};

    let areaData = sessionCache[lang];
    if (!areaData) {
      // Dynamic Place lookup — zero LLM-sourced coordinates
      const cityRes = await placesLib.Place.searchByText({
        textQuery: 'Vaniyambadi, Tamil Nadu, India',
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
        region: 'IN',
        language: lang === 'ta' ? 'ta' : 'en',
        maxResultCount: 1,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      } as google.maps.places.SearchByTextRequest);

      const cityPlace = cityRes.places?.[0];
      if (!cityPlace || !cityPlace.location) {
        onFallback();
        return () => {};
      }

      const center = {
        lat: cityPlace.location.lat(),
        lng: cityPlace.location.lng(),
      };

      const pins: VaniyambadiPin[] = [
        {
          id: cityPlace.id || 'vaniyambadi-center',
          name: cityPlace.displayName || 'Vaniyambadi',
          address: cityPlace.formattedAddress || 'Vaniyambadi, Tamil Nadu, India',
          lat: center.lat,
          lng: center.lng,
        },
      ];

      // Fetch a small curated set of local neighborhoods / landmarks within Vaniyambadi bounds
      try {
        const localRes = await placesLib.Place.searchByText({
          textQuery: 'localities in Vaniyambadi Tamil Nadu',
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
          locationBias: cityPlace.viewport || center,
          region: 'IN',
          language: lang === 'ta' ? 'ta' : 'en',
          maxResultCount: 6,
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        } as google.maps.places.SearchByTextRequest);

        for (const p of localRes.places || []) {
          if (!p.location || !p.displayName) continue;
          const pId = p.id || p.displayName;
          if (pins.some((existing) => existing.id === pId)) continue;
          pins.push({
            id: pId,
            name: p.displayName,
            address: p.formattedAddress || 'Vaniyambadi, Tamil Nadu',
            lat: p.location.lat(),
            lng: p.location.lng(),
          });
        }
      } catch (subErr) {
        if (isQuotaError(subErr)) {
          quotaLatched = true;
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }

      areaData = { center, pins };
      sessionCache[lang] = areaData;
    }

    if (disposed) return () => {};

    canvasEl.replaceChildren();
    const map = new mapsLib.Map(canvasEl, {
      center: areaData.center,
      zoom: 13,
      mapId: 'DEMO_MAP_ID',
      gestureHandling: 'cooperative',
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    } as google.maps.MapOptions);

    const bounds = new coreLib.LatLngBounds();
    const badges: HTMLElement[] = [];

    areaData.pins.forEach((pin, idx) => {
      const pos = { lat: pin.lat, lng: pin.lng };
      bounds.extend(pos);

      const badge = createPinBadge(pin.name, idx === 0);
      badges.push(badge);

      const marker = new markerLib.AdvancedMarkerElement({
        map,
        position: pos,
        title: pin.name,
      });
      marker.append(badge);

      const selectThisPin = () => {
        badges.forEach((b) => b.removeAttribute('data-active'));
        badge.setAttribute('data-active', 'true');
        map.panTo(pos);
        onSelectPin(pin);
      };

      badge.addEventListener('click', selectThisPin);
      marker.addListener('click', selectThisPin);
    });

    if (areaData.pins.length > 1) {
      map.fitBounds(bounds, 48);
    }
    onSelectPin(areaData.pins[0]);

    return () => {
      disposed = true;
    };
  } catch (err) {
    if (isQuotaError(err)) {
      quotaLatched = true;
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    onFallback();
    return () => {};
  }
}
