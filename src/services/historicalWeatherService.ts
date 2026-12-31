/**
 * Open-Meteo Historical Weather Archive Service
 * Docs: https://archive-api.open-meteo.com/v1/archive
 *
 * Returns real recorded observations from the prior-year 30-day window.
 * Never synthesizes fake comparisons or fallback numbers.
 */

export interface HistoricalWeatherComparison {
  destinationId: string;
  locationKey: string;
  latitude: number;
  longitude: number;
  source: 'Open-Meteo Historical Archive API';
  periodStart: string;
  periodEnd: string;
  daysSampled: number;
  historicalAvgMaxTemp: number | null;
  historicalAvgMinTemp: number | null;
  historicalRainfallSum: number | null;
  isHistoricalRealData: boolean;
  isCached: boolean;
  aborted?: boolean;
  fetchedAt: string;
  error?: string;
}

const historicalCache: Record<string, { data: HistoricalWeatherComparison; timestamp: number }> = {};
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function fetchHistoricalWeatherComparison(
  locationId: string,
  latitude: number,
  longitude: number,
  externalSignal?: AbortSignal
): Promise<HistoricalWeatherComparison> {
  const coordKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const cacheKey = `hist_${coordKey}`;
  const now = Date.now();

  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const startDate = new Date(oneYearAgo.getTime() - 15 * 86400000).toISOString().slice(0, 10);
  const endDate = new Date(oneYearAgo.getTime() + 15 * 86400000).toISOString().slice(0, 10);

  if (externalSignal?.aborted) {
    return {
      destinationId: locationId,
      locationKey: coordKey,
      latitude,
      longitude,
      source: 'Open-Meteo Historical Archive API',
      periodStart: startDate,
      periodEnd: endDate,
      daysSampled: 0,
      historicalAvgMaxTemp: null,
      historicalAvgMinTemp: null,
      historicalRainfallSum: null,
      isHistoricalRealData: false,
      isCached: false,
      aborted: true,
      fetchedAt: new Date().toISOString(),
    };
  }

  if (historicalCache[cacheKey] && now - historicalCache[cacheKey].timestamp < CACHE_TTL_MS) {
    return {
      ...historicalCache[cacheKey].data,
      destinationId: locationId,
      locationKey: coordKey,
      isCached: true,
    };
  }

  const endpoint =
    `https://archive-api.open-meteo.com/v1/archive?latitude=${encodeURIComponent(String(latitude))}` +
    `&longitude=${encodeURIComponent(String(longitude))}` +
    `&start_date=${startDate}&end_date=${endDate}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(endpoint, { signal: controller.signal });

    if (!res.ok) {
      throw new Error(`Archive API returned HTTP ${res.status}`);
    }

    const json = await res.json();
    const tempsMax: number[] = (json?.daily?.temperature_2m_max || []).filter(
      (v: unknown): v is number => typeof v === 'number'
    );
    const tempsMin: number[] = (json?.daily?.temperature_2m_min || []).filter(
      (v: unknown): v is number => typeof v === 'number'
    );
    const rains: number[] = (json?.daily?.precipitation_sum || []).filter(
      (v: unknown): v is number => typeof v === 'number'
    );

    if (tempsMax.length === 0) {
      throw new Error('Archive API returned no daily observations for this period.');
    }

    const avgMax = tempsMax.reduce((a, b) => a + b, 0) / tempsMax.length;
    const avgMin = tempsMin.length > 0 ? tempsMin.reduce((a, b) => a + b, 0) / tempsMin.length : avgMax;
    const rainSum = rains.reduce((a, b) => a + b, 0);

    const result: HistoricalWeatherComparison = {
      destinationId: locationId,
      locationKey: coordKey,
      latitude,
      longitude,
      source: 'Open-Meteo Historical Archive API',
      periodStart: startDate,
      periodEnd: endDate,
      daysSampled: tempsMax.length,
      historicalAvgMaxTemp: Number(avgMax.toFixed(1)),
      historicalAvgMinTemp: Number(avgMin.toFixed(1)),
      historicalRainfallSum: Number(rainSum.toFixed(1)),
      isHistoricalRealData: true,
      isCached: false,
      fetchedAt: new Date().toISOString(),
    };

    historicalCache[cacheKey] = { data: result, timestamp: now };
    return result;
  } catch (err: any) {
    if (externalSignal?.aborted) {
      return {
        destinationId: locationId,
        locationKey: coordKey,
        latitude,
        longitude,
        source: 'Open-Meteo Historical Archive API',
        periodStart: startDate,
        periodEnd: endDate,
        daysSampled: 0,
        historicalAvgMaxTemp: null,
        historicalAvgMinTemp: null,
        historicalRainfallSum: null,
        isHistoricalRealData: false,
        isCached: false,
        aborted: true,
        fetchedAt: new Date().toISOString(),
      };
    }

    const message =
      err?.name === 'AbortError'
        ? 'Historical archive request timed out.'
        : String(err?.message || 'Unable to load historical weather records.');
    return {
      destinationId: locationId,
      locationKey: coordKey,
      latitude,
      longitude,
      source: 'Open-Meteo Historical Archive API',
      periodStart: startDate,
      periodEnd: endDate,
      daysSampled: 0,
      historicalAvgMaxTemp: null,
      historicalAvgMinTemp: null,
      historicalRainfallSum: null,
      isHistoricalRealData: false,
      isCached: false,
      fetchedAt: new Date().toISOString(),
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
