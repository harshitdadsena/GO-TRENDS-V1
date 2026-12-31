import {
  DESTINATION_CATALOG,
  type DestinationEntity,
} from '../src/services/destinationService.ts';

export interface TrendObservationPoint {
  date: string;
  value: number; // Normalized 0-100 scale
}

export interface SearchTrendsLocationParams {
  name: string;
  admin1?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  catalogDestinationId?: string;
  timeframe?: string;
}

export interface SearchTrendsResult {
  locationKey: string;
  destinationId: string | null;
  destinationName: string;
  admin1?: string;
  country?: string;
  keyword: string;
  timeframe: string;
  provider: 'Google Trends (SerpApi)' | 'None (Live Provider Not Configured)';
  status: 'live' | 'cached' | 'unavailable' | 'error';
  isLiveData: boolean;
  isCached: boolean;
  isCatalogLocation: boolean;
  retrievedAt: string;
  currentScore: number | null; // 0-100 normalized latest observation
  historicalAverage: number | null; // 0-100 normalized mean of prior observations
  changePercent: number | null; // Computed strictly from real returned points
  historicalSeries: TrendObservationPoint[];
  currentSeries: TrendObservationPoint[];
  reason?: string;
  limitations: string[];
  catalogBenchmark: {
    searchInterestIndex: number;
    searchGrowthYoY: string;
    historicalVisitorIndex: number;
    provenance: 'GO TRENDS destination catalog benchmark (static curated value, NOT live Google Trends data)';
  } | null;
}

const TRENDS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const trendsCache = new Map<string, { data: SearchTrendsResult; ts: number }>();

function buildCatalogBenchmark(destination: DestinationEntity) {
  return {
    searchInterestIndex: destination.searchInterestIndex,
    searchGrowthYoY: destination.searchGrowthYoY,
    historicalVisitorIndex: destination.historicalVisitorIndex,
    provenance:
      'GO TRENDS destination catalog benchmark (static curated value, NOT live Google Trends data)' as const,
  };
}

function getSerpApiKey(): string | null {
  const key = process.env.SERPAPI_API_KEY?.trim();
  if (!key || key === 'MY_SERPAPI_API_KEY') return null;
  return key;
}

export function isLiveTrendsConfigured(): boolean {
  return getSerpApiKey() !== null;
}

export function getTrendsProviderName(): string {
  return isLiveTrendsConfigured() ? 'serpapi-google-trends' : 'unconfigured';
}

function normalizeTo100(rawPoints: Array<{ date: string; raw: number }>): TrendObservationPoint[] {
  if (rawPoints.length === 0) return [];
  const maxVal = Math.max(...rawPoints.map((p) => p.raw));
  if (maxVal <= 0) {
    return rawPoints.map((p) => ({ date: p.date, value: 0 }));
  }
  const scale = maxVal <= 100 ? 1 : 100 / maxVal;
  return rawPoints.map((p) => ({
    date: p.date,
    value: Math.round(p.raw * scale),
  }));
}

function buildSearchKeyword(name: string, admin1?: string, country?: string, isCatalog?: boolean): string {
  if (isCatalog) {
    return `${name} travel`;
  }
  const cleanName = name.trim();
  const cleanAdmin = (admin1 || '').trim();
  const cleanCountry = (country || '').trim();
  const skipAdmin =
    !cleanAdmin ||
    cleanAdmin.toLowerCase() === cleanName.toLowerCase() ||
    /\b(region|prefecture|department|district)\b/i.test(cleanAdmin);

  const parts = [cleanName];
  if (!skipAdmin) parts.push(cleanAdmin);
  if (cleanCountry && cleanCountry.toLowerCase() !== cleanName.toLowerCase()) {
    parts.push(cleanCountry);
  }
  parts.push('travel');
  return parts.join(' ');
}

function buildLocationKey(params: {
  catalogId?: string;
  name: string;
  admin1?: string;
  country?: string;
  timeframe: string;
}): string {
  return [
    params.catalogId || 'ext',
    params.name.trim().toLowerCase(),
    (params.admin1 || '').trim().toLowerCase(),
    (params.country || '').trim().toLowerCase(),
    params.timeframe,
  ].join('|');
}

/**
 * Retrieves location-specific search-interest data using SerpApi's Google Trends API
 * when SERPAPI_API_KEY is configured on the server. Works for both catalog destinations
 * and external geocoded locations without ever substituting another city's data.
 */
export async function fetchSearchTrendsForLocation(
  params: SearchTrendsLocationParams
): Promise<SearchTrendsResult> {
  const catalogDestination = params.catalogDestinationId
    ? DESTINATION_CATALOG.find((d) => d.id === params.catalogDestinationId)
    : undefined;

  const allowedTimeframes = new Set(['today 12-m', 'today 3-m', 'today 5-y', 'today 1-m']);
  const safeTimeframe = params.timeframe && allowedTimeframes.has(params.timeframe)
    ? params.timeframe
    : 'today 12-m';

  const resolvedName = catalogDestination ? catalogDestination.name : params.name.trim();
  const resolvedAdmin1 = catalogDestination
    ? params.admin1?.trim() || catalogDestination.state
    : params.admin1?.trim() || undefined;
  const resolvedCountry = catalogDestination
    ? params.country?.trim() || catalogDestination.country
    : params.country?.trim() || undefined;

  const locationKey = buildLocationKey({
    catalogId: catalogDestination?.id,
    name: resolvedName,
    admin1: resolvedAdmin1,
    country: resolvedCountry,
    timeframe: safeTimeframe,
  });

  if (!resolvedName) {
    return {
      locationKey,
      destinationId: null,
      destinationName: '',
      timeframe: safeTimeframe,
      keyword: '',
      provider: 'None (Live Provider Not Configured)',
      status: 'unavailable',
      isLiveData: false,
      isCached: false,
      isCatalogLocation: false,
      retrievedAt: new Date().toISOString(),
      currentScore: null,
      historicalAverage: null,
      changePercent: null,
      historicalSeries: [],
      currentSeries: [],
      reason: 'Location-specific data currently unavailable. No valid location name was supplied.',
      limitations: ['A valid location name is required to query search trends.'],
      catalogBenchmark: null,
    };
  }

  const keyword = buildSearchKeyword(
    resolvedName,
    resolvedAdmin1,
    resolvedCountry,
    Boolean(catalogDestination)
  );

  const cached = trendsCache.get(locationKey);
  if (cached && Date.now() - cached.ts < TRENDS_CACHE_TTL_MS) {
    return {
      ...cached.data,
      status: cached.data.isLiveData ? 'cached' : cached.data.status,
      isCached: true,
    };
  }

  const apiKey = getSerpApiKey();
  if (!apiKey) {
    return {
      locationKey,
      destinationId: catalogDestination?.id ?? null,
      destinationName: resolvedName,
      admin1: resolvedAdmin1,
      country: resolvedCountry,
      keyword,
      timeframe: safeTimeframe,
      provider: 'None (Live Provider Not Configured)',
      status: 'unavailable',
      isLiveData: false,
      isCached: false,
      isCatalogLocation: Boolean(catalogDestination),
      retrievedAt: new Date().toISOString(),
      currentScore: null,
      historicalAverage: null,
      changePercent: null,
      historicalSeries: [],
      currentSeries: [],
      reason:
        'Location-specific data currently unavailable. Live Google Trends provider is not configured (set SERPAPI_API_KEY on the server to enable live Google Trends observations).',
      limitations: catalogDestination
        ? [
            'Static destination catalog benchmarks are kept strictly separate from live Google Trends data.',
            'Direct scraping of Google Trends is intentionally avoided for reliability and compliance.',
          ]
        : [
            'This location is outside the GO TRENDS static catalog, so no static benchmark exists.',
            'No other destination data is ever substituted when location-specific trends are unavailable.',
          ],
      catalogBenchmark: catalogDestination ? buildCatalogBenchmark(catalogDestination) : null,
    };
  }

  const url =
    `https://serpapi.com/search.json?engine=google_trends` +
    `&q=${encodeURIComponent(keyword)}` +
    `&data_type=TIMESERIES` +
    `&date=${encodeURIComponent(safeTimeframe)}` +
    `&api_key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      throw new Error(`SerpApi returned HTTP ${res.status}`);
    }
    const json: any = await res.json();
    if (json?.error) {
      throw new Error(String(json.error));
    }

    const timeline: any[] = Array.isArray(json?.interest_over_time?.timeline_data)
      ? json.interest_over_time.timeline_data
      : [];

    const rawPoints = timeline
      .map((item) => {
        const valObj = Array.isArray(item?.values) ? item.values[0] : null;
        const extracted = Number(valObj?.extracted_value ?? valObj?.value);
        if (!Number.isFinite(extracted)) return null;
        return {
          date: String(item.date || item.timestamp || ''),
          raw: extracted,
        };
      })
      .filter((p): p is { date: string; raw: number } => p !== null);

    if (rawPoints.length === 0) {
      return {
        locationKey,
        destinationId: catalogDestination?.id ?? null,
        destinationName: resolvedName,
        admin1: resolvedAdmin1,
        country: resolvedCountry,
        keyword,
        timeframe: safeTimeframe,
        provider: 'Google Trends (SerpApi)',
        status: 'unavailable',
        isLiveData: false,
        isCached: false,
        isCatalogLocation: Boolean(catalogDestination),
        retrievedAt: new Date().toISOString(),
        currentScore: null,
        historicalAverage: null,
        changePercent: null,
        historicalSeries: [],
        currentSeries: [],
        reason: `Location-specific data currently unavailable. Google Trends returned no timeline observations for "${keyword}" (${safeTimeframe}).`,
        limitations: ['Relative 0–100 search interest varies by keyword phrasing and timeframe.'],
        catalogBenchmark: catalogDestination ? buildCatalogBenchmark(catalogDestination) : null,
      };
    }

    const normalized = normalizeTo100(rawPoints);
    const splitIndex = Math.max(1, Math.floor(normalized.length * 0.75));
    const historicalSeries = normalized.slice(0, splitIndex);
    const currentSeries = normalized.slice(splitIndex);

    const histMean =
      historicalSeries.reduce((sum, p) => sum + p.value, 0) / historicalSeries.length;
    const recentMean =
      currentSeries.reduce((sum, p) => sum + p.value, 0) / currentSeries.length;
    const latestPoint = normalized[normalized.length - 1];
    const changePct =
      histMean > 0 ? Number((((recentMean - histMean) / histMean) * 100).toFixed(1)) : null;

    const result: SearchTrendsResult = {
      locationKey,
      destinationId: catalogDestination?.id ?? null,
      destinationName: resolvedName,
      admin1: resolvedAdmin1,
      country: resolvedCountry,
      keyword,
      timeframe: safeTimeframe,
      provider: 'Google Trends (SerpApi)',
      status: 'live',
      isLiveData: true,
      isCached: false,
      isCatalogLocation: Boolean(catalogDestination),
      retrievedAt: new Date().toISOString(),
      currentScore: latestPoint.value,
      historicalAverage: Math.round(histMean),
      changePercent: changePct,
      historicalSeries,
      currentSeries,
      limitations: [
        'Values are relative worldwide search interest normalized to 0–100 within the requested timeframe, not absolute search volumes, arrivals, or hotel occupancy.',
      ],
      catalogBenchmark: catalogDestination ? buildCatalogBenchmark(catalogDestination) : null,
    };

    trendsCache.set(locationKey, { data: result, ts: Date.now() });
    return result;
  } catch (err: any) {
    const message = String(err?.message || 'Unknown upstream error').slice(0, 180);
    console.error('Trends provider error (key omitted):', message);
    return {
      locationKey,
      destinationId: catalogDestination?.id ?? null,
      destinationName: resolvedName,
      admin1: resolvedAdmin1,
      country: resolvedCountry,
      keyword,
      timeframe: safeTimeframe,
      provider: 'Google Trends (SerpApi)',
      status: 'error',
      isLiveData: false,
      isCached: false,
      isCatalogLocation: Boolean(catalogDestination),
      retrievedAt: new Date().toISOString(),
      currentScore: null,
      historicalAverage: null,
      changePercent: null,
      historicalSeries: [],
      currentSeries: [],
      reason: `Location-specific data currently unavailable. Unable to retrieve live Google Trends (${message.replace(/api_key=[^&\s]+/gi, 'api_key=[redacted]')}).`,
      limitations: [
        'Live provider request failed; no catalog benchmark or other city data is substituted as live observations.',
      ],
      catalogBenchmark: catalogDestination ? buildCatalogBenchmark(catalogDestination) : null,
    };
  }
}

/**
 * Backward-compatible wrapper for catalog destination ID lookups.
 */
export async function fetchSearchTrendsForDestination(
  destinationId: string,
  timeframe: string = 'today 12-m'
): Promise<SearchTrendsResult> {
  const destination = DESTINATION_CATALOG.find((d) => d.id === destinationId);
  return fetchSearchTrendsForLocation({
    name: destination ? destination.name : destinationId,
    admin1: destination?.state,
    country: destination?.country,
    latitude: destination?.latitude,
    longitude: destination?.longitude,
    catalogDestinationId: destination?.id,
    timeframe,
  });
}
