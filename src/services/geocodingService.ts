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

export async function searchDestinationsGeocoding(query: string): Promise<GeocodingResult[]> {
  if (!query || query.trim().length < 2) return [];

  const endpoint = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query.trim()
  )}&count=6&language=en&format=json`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) return [];

    const json = await res.json();
    const results = json.results || [];

    return results.map((r: any) => ({
      id: r.id,
      name: r.name,
      latitude: r.latitude,
      longitude: r.longitude,
      elevation: r.elevation,
      country: r.country,
      countryCode: r.country_code,
      admin1: r.admin1,
      timezone: r.timezone,
    }));
  } catch (error) {
    console.warn('Geocoding search failed:', error);
    return [];
  }
}
