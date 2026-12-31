/**
 * Open-Meteo Geocoding Search Service
 * Docs: https://geocoding-api.open-meteo.com/v1/search
 */

export interface GeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  country: string;
  countryCode?: string;
  admin1?: string; // State or Province
  timezone?: string;
}

export interface GeocodingSearchResponse {
  results: GeocodingResult[];
  error: string | null;
  aborted?: boolean;
}

export async function searchDestinationsGeocodingDetailed(
  query: string,
  externalSignal?: AbortSignal
): Promise<GeocodingSearchResponse> {
  const cleaned = query.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 100) {
    return { results: [], error: null };
  }

  // Strip comma-separated suffix if user typed "City, Country" since Open-Meteo expects a place name
  const placeName = cleaned.split(',')[0].trim();
  if (placeName.length < 2) {
    return { results: [], error: null };
  }

  if (externalSignal?.aborted) {
    return { results: [], error: null, aborted: true };
  }

  const endpoint = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    placeName
  )}&count=6&language=en&format=json`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) {
      return {
        results: [],
        error: `Geocoding service returned HTTP ${res.status}. Please try again.`,
      };
    }

    const json = await res.json();
    const rawResults = Array.isArray(json?.results) ? json.results : [];

    const results: GeocodingResult[] = rawResults
      .filter(
        (r: any) =>
          r &&
          typeof r.name === 'string' &&
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number'
      )
      .map((r: any) => ({
        id: Number(r.id),
        name: r.name,
        latitude: r.latitude,
        longitude: r.longitude,
        elevation: typeof r.elevation === 'number' ? r.elevation : undefined,
        country: typeof r.country === 'string' ? r.country : '',
        countryCode: typeof r.country_code === 'string' ? r.country_code : undefined,
        admin1: typeof r.admin1 === 'string' ? r.admin1 : undefined,
        timezone: typeof r.timezone === 'string' ? r.timezone : undefined,
      }));

    return { results, error: null };
  } catch (error: any) {
    if (externalSignal?.aborted) {
      return { results: [], error: null, aborted: true };
    }
    if (error?.name === 'AbortError') {
      return {
        results: [],
        error: 'Location lookup timed out. Please try again.',
      };
    }
    return {
      results: [],
      error: 'Unable to reach location geocoding service. Check your connection.',
    };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function searchDestinationsGeocoding(query: string): Promise<GeocodingResult[]> {
  const { results } = await searchDestinationsGeocodingDetailed(query);
  return results;
}
