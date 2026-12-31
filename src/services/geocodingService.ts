/**
 * Open-Meteo Geocoding Search Service
 * Docs: https://geocoding-api.open-meteo.com/v1/search
 *
 * Preserves full location qualifiers (e.g. "Springfield, Illinois, United States")
 * so duplicate city names disambiguate accurately by administrative region and country.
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

function rankQualifiedResults(results: GeocodingResult[], rawQuery: string): GeocodingResult[] {
  const parts = rawQuery
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length <= 1) return results;

  const cityPart = parts[0];
  const qualifierParts = parts.slice(1);

  return [...results].sort((a, b) => {
    const score = (r: GeocodingResult) => {
      let s = 0;
      const name = r.name.toLowerCase();
      const admin = (r.admin1 || '').toLowerCase();
      const country = r.country.toLowerCase();
      const code = (r.countryCode || '').toLowerCase();

      if (name === cityPart) s += 100;
      else if (name.startsWith(cityPart)) s += 60;
      else if (name.includes(cityPart)) s += 30;

      for (const q of qualifierParts) {
        if (admin === q || country === q || code === q) s += 80;
        else if (admin.includes(q) || country.includes(q)) s += 45;
      }
      return s;
    };
    return score(b) - score(a);
  });
}

export async function searchDestinationsGeocodingDetailed(
  query: string,
  externalSignal?: AbortSignal
): Promise<GeocodingSearchResponse> {
  const cleaned = query.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 120) {
    return { results: [], error: null };
  }

  if (externalSignal?.aborted) {
    return { results: [], error: null, aborted: true };
  }

  // Send the FULL query including state/region/country qualifiers to Open-Meteo
  const endpoint = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    cleaned
  )}&count=8&language=en&format=json`;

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

    const parsed: GeocodingResult[] = rawResults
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

    return {
      results: rankQualifiedResults(parsed, cleaned),
      error: null,
    };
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
