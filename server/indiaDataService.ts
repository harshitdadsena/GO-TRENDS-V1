import {
  INDIA_DESTINATIONS,
  filterIndiaDestinations,
  getIndiaStateSummaries,
  type IndiaDestination,
} from '../src/services/indiaDestinationService.ts';
import {
  INDIA_BOUNDS,
  INDIA_STATE_BY_CODE,
  getIndiaStateMeta,
} from '../src/data/indiaStates.ts';

const DISCOVERY_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const DISCOVERY_TIMEOUT_MS = 8_000;
const WIKIPEDIA_UA =
  'GoTrendsIndiaTourismServer/1.0 (https://github.com/gotrends; server-discovery@example.org)';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const discoveryCache = new Map<string, CacheEntry<IndiaDestination[]>>();
const lastDiscoveryFetchAt = new Map<string, number>();

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function insideBbox(lat: number, lon: number, bbox: [number, number, number, number], pad = 0.2): boolean {
  const [w, s, e, n] = bbox;
  return lon >= w - pad && lon <= e + pad && lat >= s - pad && lat <= n + pad;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getIndiaStatesPayload() {
  const summaries = getIndiaStateSummaries();
  const totalVerified = INDIA_DESTINATIONS.filter((d) => d.isVerified).length;
  return {
    totalDestinations: INDIA_DESTINATIONS.length,
    verifiedCount: totalVerified,
    unverifiedCount: INDIA_DESTINATIONS.length - totalVerified,
    statesCount: summaries.filter((s) => s.type === 'State').length,
    unionTerritoriesCount: summaries.filter((s) => s.type === 'Union Territory').length,
    states: summaries,
  };
}

export function queryIndiaDestinations(params: {
  state?: string;
  category?: string;
  q?: string;
  verifiedOnly?: boolean;
  page?: number;
  limit?: number;
}) {
  const stateMeta = params.state && params.state.toUpperCase() !== 'ALL'
    ? getIndiaStateMeta(params.state)
    : undefined;

  const filtered = filterIndiaDestinations({
    stateCode: stateMeta ? stateMeta.code : params.state,
    category: params.category,
    query: params.q,
    verifiedOnly: params.verifiedOnly,
  });

  const safeLimit = Math.max(1, Math.min(500, params.limit || 50));
  const safePage = Math.max(1, params.page || 1);
  const start = (safePage - 1) * safeLimit;
  const items = filtered.slice(start, start + safeLimit);

  return {
    total: filtered.length,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(filtered.length / safeLimit)),
    stateMeta: stateMeta || null,
    items,
  };
}

/**
 * On-demand live enrichment for a selected Indian state/UT using Wikipedia Geosearch
 * and OpenStreetMap Overpass API. Always marks externally fetched entries as
 * `isVerified: false` so they are never conflated with verified records.
 */
export async function discoverLiveDestinationsForState(stateCodeOrName: string): Promise<{
  stateCode: string;
  stateName: string;
  source: string;
  cached: boolean;
  rateLimited: boolean;
  items: IndiaDestination[];
  note: string;
}> {
  const meta = getIndiaStateMeta(stateCodeOrName);
  if (!meta) {
    throw new Error(`Unknown Indian state or Union Territory: ${stateCodeOrName}`);
  }

  const cacheKey = meta.code;
  const now = Date.now();
  const cached = discoveryCache.get(cacheKey);
  if (cached && now - cached.timestamp < DISCOVERY_CACHE_TTL_MS) {
    return {
      stateCode: meta.code,
      stateName: meta.name,
      source: 'Wikipedia Geosearch / OpenStreetMap Overpass (Server Cache)',
      cached: true,
      rateLimited: false,
      items: cached.data,
      note: 'Cached live discovery entries are marked unverified until reviewed against official tourism directories.',
    };
  }

  // Per-state rate limit cooldown (10s) to protect upstream public APIs
  const lastCall = lastDiscoveryFetchAt.get(cacheKey) || 0;
  if (now - lastCall < 10_000) {
    return {
      stateCode: meta.code,
      stateName: meta.name,
      source: 'Rate-limited',
      cached: false,
      rateLimited: true,
      items: [],
      note: 'Please wait a few seconds before retrying live discovery for this state.',
    };
  }
  lastDiscoveryFetchAt.set(cacheKey, now);

  const centerLat = Number(((meta.bbox[1] + meta.bbox[3]) / 2).toFixed(4));
  const centerLon = Number(((meta.bbox[0] + meta.bbox[2]) / 2).toFixed(4));
  const existingInState = INDIA_DESTINATIONS.filter((d) => d.stateCode === meta.code);
  const discovered: IndiaDestination[] = [];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);

  try {
    // Source 1: Wikipedia Geosearch around state center (radius max 10km; pair with keyword search)
    const wpUrl =
      'https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search' +
      '&gsrlimit=12&prop=coordinates|extracts&exintro=1&explaintext=1&exsentences=1&exlimit=12&coprimary=primary' +
      `&gsrsearch=${encodeURIComponent(`tourist attractions OR waterfall OR fort OR temple OR sanctuary "${meta.name}"`)}`;

    const wpRes = await fetch(wpUrl, {
      headers: { 'User-Agent': WIKIPEDIA_UA },
      signal: controller.signal,
    });

    if (wpRes.ok) {
      const json: any = await wpRes.json();
      const pages: any[] = Object.values(json?.query?.pages || {});
      for (const p of pages) {
        const coord = p?.coordinates?.[0];
        if (!coord) continue;
        const lat = Number(coord.lat);
        const lon = Number(coord.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        if (!insideBbox(lat, lon, INDIA_BOUNDS, 0) || !insideBbox(lat, lon, meta.bbox, 0.15)) {
          continue;
        }
        const title = String(p.title || '').trim();
        if (!title || /^list of|^tourism in/i.test(title)) continue;

        // Deduplicate against verified DB and current batch
        const isDupe =
          existingInState.some(
            (e) =>
              e.name.toLowerCase() === title.toLowerCase() ||
              haversineKm(e.latitude, e.longitude, lat, lon) < 1.5
          ) ||
          discovered.some(
            (e) =>
              e.name.toLowerCase() === title.toLowerCase() ||
              haversineKm(e.latitude, e.longitude, lat, lon) < 1.0
          );
        if (isDupe) continue;

        const lowerTitle = title.toLowerCase();
        const cats: string[] = [];
        if (/temple|shrine|mosque|church|monastery|gurdwara|ashram/.test(lowerTitle)) cats.push('Religious');
        if (/fort|palace|cave|monument|museum|stupa|tomb|heritage/.test(lowerTitle)) cats.push('Heritage');
        if (/national park|sanctuary|tiger|wildlife|bird/.test(lowerTitle)) cats.push('Wildlife');
        if (/waterfall|falls/.test(lowerTitle)) cats.push('Waterfall');
        if (/lake|dam|reservoir/.test(lowerTitle)) cats.push('Lake');
        if (/beach|island/.test(lowerTitle)) cats.push('Beach');
        if (/hill|peak|valley|pass/.test(lowerTitle)) cats.push('Nature');
        if (cats.length === 0) cats.push('Cultural');

        const extract = typeof p.extract === 'string' ? p.extract.replace(/\s+/g, ' ').trim() : '';
        discovered.push({
          id: `live-${meta.code.toLowerCase()}-${slugify(title).slice(0, 40)}`,
          name: title,
          state: meta.name,
          stateCode: meta.code,
          country: 'India',
          latitude: Number(lat.toFixed(5)),
          longitude: Number(lon.toFixed(5)),
          category: cats,
          description:
            extract.length >= 20
              ? extract.slice(0, 220)
              : `Discovered via live Wikipedia search near ${meta.name}, India (unverified).`,
          tourismType: ['Live Discovery', 'Unverified'],
          isVerified: false,
          dataSource: 'Live Wikipedia Geosearch (Unverified)',
          wikipediaTitle: title,
        });
      }
    }

    // Source 2: If fewer than 3 hits, try Overpass API near state center
    if (discovered.length < 3) {
      const ovQuery = `[out:json][timeout:6];(node["tourism"~"attraction|viewpoint|museum"](around:45000,${centerLat},${centerLon}););out body 12;`;
      const ovRes = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': WIKIPEDIA_UA,
        },
        body: `data=${encodeURIComponent(ovQuery)}`,
        signal: controller.signal,
      });
      if (ovRes.ok) {
        const ovJson: any = await ovRes.json();
        for (const el of ovJson?.elements || []) {
          const rawName = el?.tags?.['name:en'] || el?.tags?.name;
          if (!rawName || typeof rawName !== 'string') continue;
          const lat = Number(el.lat);
          const lon = Number(el.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          if (!insideBbox(lat, lon, meta.bbox, 0.1)) continue;
          const name = rawName.trim();
          const isDupe =
            existingInState.some((e) => haversineKm(e.latitude, e.longitude, lat, lon) < 1.2) ||
            discovered.some((e) => haversineKm(e.latitude, e.longitude, lat, lon) < 0.8);
          if (isDupe) continue;

          discovered.push({
            id: `osm-${meta.code.toLowerCase()}-${el.id}`,
            name,
            state: meta.name,
            stateCode: meta.code,
            country: 'India',
            latitude: Number(lat.toFixed(5)),
            longitude: Number(lon.toFixed(5)),
            category: [el.tags.tourism === 'museum' ? 'Heritage' : 'Nature'],
            description: `Point of interest retrieved live from OpenStreetMap (${el.tags.tourism || 'tourism'}) in ${meta.name}.`,
            tourismType: ['Live OSM POI', 'Unverified'],
            isVerified: false,
            dataSource: 'OpenStreetMap Overpass API (Unverified)',
          });
        }
      }
    }

    const finalList = discovered.slice(0, 12);
    discoveryCache.set(cacheKey, { data: finalList, timestamp: now });

    return {
      stateCode: meta.code,
      stateName: meta.name,
      source: 'Wikipedia Geosearch / OpenStreetMap Overpass (Live)',
      cached: false,
      rateLimited: false,
      items: finalList,
      note:
        finalList.length > 0
          ? 'Unverified live discoveries are clearly labeled and kept separate from verified records.'
          : 'No additional unique nearby points returned right now; verified local state catalog remains active.',
    };
  } catch {
    return {
      stateCode: meta.code,
      stateName: meta.name,
      source: 'Fallback (upstream unavailable)',
      cached: false,
      rateLimited: false,
      items: [],
      note: 'External discovery endpoint is currently unavailable; showing verified local database records.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function getIndiaStateMetaSafe(code: string) {
  return INDIA_STATE_BY_CODE.get(code.toUpperCase()) || null;
}
