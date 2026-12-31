import type { DestinationEntity } from '../services/destinationService.ts';
import type { GeocodingResult } from '../services/geocodingService.ts';

export interface ActiveLocation {
  id?: string;
  name: string;
  admin1?: string;
  district?: string;
  country: string;
  latitude: number;
  longitude: number;
  source: 'catalog' | 'geocoded';
  catalogDestinationId?: string;
  indiaDestinationId?: string;
}

export function locationFromCatalogDestination(dest: DestinationEntity): ActiveLocation {
  return {
    id: dest.id,
    name: dest.name,
    admin1: dest.state,
    country: dest.country,
    latitude: dest.latitude,
    longitude: dest.longitude,
    source: 'catalog',
    catalogDestinationId: dest.id,
  };
}

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Converts an Open-Meteo geocoding result into a full ActiveLocation, preserving
 * city, admin1 (state/region), country, and exact coordinates. Only links to a
 * catalogDestinationId when the name, country, and coordinates clearly match.
 */
export function locationFromGeocodingResult(
  geo: GeocodingResult,
  catalog: DestinationEntity[] = []
): ActiveLocation {
  const normalizedName = geo.name.trim().toLowerCase();
  const normalizedCountry = geo.country.trim().toLowerCase();

  const matchingCatalog = catalog.find((dest) => {
    const destName = dest.name.trim().toLowerCase();
    const destCountry = dest.country.trim().toLowerCase();
    const nameMatches = destName === normalizedName;
    const countryMatches = !normalizedCountry || destCountry === normalizedCountry;
    if (!nameMatches || !countryMatches) return false;
    return haversineDistanceKm(dest.latitude, dest.longitude, geo.latitude, geo.longitude) < 35;
  });

  if (matchingCatalog) {
    return {
      id: matchingCatalog.id,
      name: geo.name,
      admin1: geo.admin1 || matchingCatalog.state,
      country: geo.country || matchingCatalog.country,
      latitude: geo.latitude,
      longitude: geo.longitude,
      source: 'catalog',
      catalogDestinationId: matchingCatalog.id,
    };
  }

  return {
    id: `geo-${geo.id}`,
    name: geo.name,
    admin1: geo.admin1,
    country: geo.country,
    latitude: geo.latitude,
    longitude: geo.longitude,
    source: 'geocoded',
    catalogDestinationId: undefined,
  };
}

export function getActiveLocationKey(loc: ActiveLocation): string {
  const parts = [
    loc.source,
    loc.catalogDestinationId || '',
    loc.name.trim().toLowerCase(),
    (loc.admin1 || '').trim().toLowerCase(),
    loc.country.trim().toLowerCase(),
    loc.latitude.toFixed(4),
    loc.longitude.toFixed(4),
  ];
  return parts.join('|');
}

export function isSameActiveLocation(a: ActiveLocation | null, b: ActiveLocation | null): boolean {
  if (!a || !b) return false;
  return getActiveLocationKey(a) === getActiveLocationKey(b);
}

export function formatActiveLocationLabel(loc: ActiveLocation): string {
  return [loc.name, loc.admin1, loc.country].filter((part) => Boolean(part && part.trim())).join(', ');
}

export function formatActiveLocationShort(loc: ActiveLocation): string {
  return [loc.name, loc.country].filter((part) => Boolean(part && part.trim())).join(', ');
}
