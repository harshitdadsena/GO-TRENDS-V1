import {
  DESTINATION_CATALOG,
  type DestinationEntity,
} from '../src/services/destinationService.ts';

export interface TrendObservationPoint {
  date: string;
  value: number; // Normalized 0-100 scale
}

export interface SearchTrendsResult {
  destinationId: string;
  destinationName: string;
  keyword: string;
  timeframe: string;
  provider: 'Google Trends (SerpApi)' | 'None (Live Provider Not Configured)';
  status: 'live' | 'cached' | 'unavailable' | 'error';
  isLiveData: boolean;
  isCached: boolean;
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
  };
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
  // If provider already returns 0-100 Google Trends normalized index, preserve scale; otherwise normalize to 0-100
  const scale = maxVal <= 100 ? 1 : 100 / maxVal;
  return rawPoints.map((p) => ({
    date: p.date,
    value: Math.round(p.raw * scale),
  }));
}

/**
 * Retrieves search-interest data for a destination using SerpApi's supported Google Trends API
 * when SERPAPI_API_KEY is configured on the server. Never scrapes Google Trends directly and
 * never disguises static catalog benchmarks as live Google Trends observations.
 */
export async function fetchSearchTrendsForDestination(
  destinationId: string,
  timeframe: string = 'today 12-m'
): Promise<SearchTrendsResult> {
  const destination = DESTINATION_CATALOG.find((d) => d.id === destinationId);
  if (!destination) {
    return {
      destinationId,
      destinationName: destinationId,
      keyword: destinationId,
      timeframe,
      provider: 'None (Live Provider Not Configured)',
      status: 'unavailable',
      isLiveData: false,
      isCached: false,
      retrievedAt: new Date().toISOString(),
      currentScore: null,
      historicalAverage: null,
      changePercent: null,
      historicalSeries: [],
      currentSeries: [],
      reason: 'Destination is not in the GO TRENDS catalog.',
      limitations: ['No destination catalog record exists for this ID.'],
      catalogBenchmark: {
        searchInterestIndex: 0,
        searchGrowthYoY: 'Unavailable',
        historicalVisitorIndex: 0,
        provenance:
          'GO TRENDS destination catalog benchmark (static curated value, NOT live Google Trends data)',
      },
    };
  }

  const allowedTimeframes = new Set(['today 12-m', 'today 3-m', 'today 5-y', 'today 1-m']);
  const safeTimeframe = allowedTimeframes.has(timeframe) ? timeframe : 'today 12-m';
  const keyword = `${destination.name} travel`;
  const cacheKey = `${destination.id}|${safeTimeframe}`;
  const cached = trendsCache.get(cacheKey);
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
      destinationId: destination.id,
      destinationName: destination.name,
      keyword,
      timeframe: safeTimeframe,
      provider: 'None (Live Provider Not Configured)',
      status: 'unavailable',
      isLiveData: false,
      isCached: false,
      retrievedAt: new Date().toISOString(),
      currentScore: null,
      historicalAverage: null,
      changePercent: null,
      historicalSeries: [],
      currentSeries: [],
      reason:
        'Live Google Trends provider is not configured. Set SERPAPI_API_KEY in server environment secrets to enable live Google Trends observations.',
      limitations: [
        'Static destination catalog benchmarks are kept strictly separate from live Google Trends data.',
        'Direct scraping of Google Trends is intentionally avoided for terms compliance and reliability.',
      ],
      catalogBenchmark: buildCatalogBenchmark(destination),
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
        destinationId: destination.id,
        destinationName: destination.name,
        keyword,
        timeframe: safeTimeframe,
        provider: 'Google Trends (SerpApi)',
        status: 'unavailable',
        isLiveData: false,
        isCached: false,
        retrievedAt: new Date().toISOString(),
        currentScore: null,
        historicalAverage: null,
        changePercent: null,
        historicalSeries: [],
        currentSeries: [],
        reason: 'Google Trends provider returned no timeline observations for this keyword/timeframe.',
        limitations: ['Relative 0–100 search interest varies by keyword phrasing and timeframe.'],
        catalogBenchmark: buildCatalogBenchmark(destination),
      };
    }

    const normalized = normalizeTo100(rawPoints);
    // Split observations cleanly into historical (earlier 75%) and current/recent (latest 25%)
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
      destinationId: destination.id,
      destinationName: destination.name,
      keyword,
      timeframe: safeTimeframe,
      provider: 'Google Trends (SerpApi)',
      status: 'live',
      isLiveData: true,
      isCached: false,
      retrievedAt: new Date().toISOString(),
      currentScore: latestPoint.value,
      historicalAverage: Math.round(histMean),
      changePercent: changePct,
      historicalSeries,
      currentSeries,
      limitations: [
        'Values are relative search interest normalized to 0–100 within the requested timeframe, not absolute search volumes or arrival counts.',
      ],
      catalogBenchmark: buildCatalogBenchmark(destination),
    };

    trendsCache.set(cacheKey, { data: result, ts: Date.now() });
    return result;
  } catch (err: any) {
    const message = String(err?.message || 'Unknown upstream error').slice(0, 180);
    console.error('Trends provider error (key omitted):', message);
    return {
      destinationId: destination.id,
      destinationName: destination.name,
      keyword,
      timeframe: safeTimeframe,
      provider: 'Google Trends (SerpApi)',
      status: 'error',
      isLiveData: false,
      isCached: false,
      retrievedAt: new Date().toISOString(),
      currentScore: null,
      historicalAverage: null,
      changePercent: null,
      historicalSeries: [],
      currentSeries: [],
      reason: `Unable to retrieve live Google Trends data (${message.replace(/api_key=[^&\s]+/gi, 'api_key=[redacted]')}).`,
      limitations: [
        'Live provider request failed; static catalog benchmarks are NOT substituted as live search-interest observations.',
      ],
      catalogBenchmark: buildCatalogBenchmark(destination),
    };
  }
}
