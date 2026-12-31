import rawIndiaDestinations from '../data/indiaDestinations.json' with { type: 'json' };
import {
  INDIA_STATES_AND_UTS,
  INDIA_STATE_BY_CODE,
  type IndiaStateMeta,
} from '../data/indiaStates.ts';
import type { ActiveLocation } from '../types/location.ts';
import { DESTINATION_CATALOG } from './destinationService.ts';

export interface IndiaDestination {
  id: string;
  name: string;
  state: string;
  stateCode: string;
  district?: string;
  country: 'India';
  latitude: number;
  longitude: number;
  category: string[];
  description: string;
  tourismType: string[];
  bestSeason?: string;
  popularActivities?: string[];
  aliases?: string[];
  isVerified: boolean;
  dataSource: string;
  wikipediaTitle?: string;
}

export interface IndiaStateSummary extends IndiaStateMeta {
  totalCount: number;
  verifiedCount: number;
  unverifiedCount: number;
  categories: Record<string, number>;
}

export interface IndiaFilterOptions {
  stateCode?: string; // 'ALL' or 2-letter code
  category?: string; // 'All' or category name
  query?: string;
  verifiedOnly?: boolean;
}

// Strongly typed local verified database (418 real records across all 28 States + 8 UTs)
export const INDIA_DESTINATIONS: IndiaDestination[] = rawIndiaDestinations as IndiaDestination[];

// Fast O(1) indexes built once on module load
const BY_ID = new Map<string, IndiaDestination>();
const BY_STATE_CODE = new Map<string, IndiaDestination[]>();
const BY_CATEGORY = new Map<string, IndiaDestination[]>();
const SEARCH_INDEX = new Map<string, {
  name: string;
  state: string;
  stateCode: string;
  district: string;
  categories: string;
  tourismTypes: string;
  aliases: string;
  activities: string;
  haystack: string;
}>();

const LEGACY_CATALOG_ID_SET = new Set(DESTINATION_CATALOG.map((d) => d.id));

for (const dest of INDIA_DESTINATIONS) {
  BY_ID.set(dest.id, dest);

  const stList = BY_STATE_CODE.get(dest.stateCode) || [];
  stList.push(dest);
  BY_STATE_CODE.set(dest.stateCode, stList);

  for (const cat of dest.category) {
    const key = cat.toLowerCase();
    const cList = BY_CATEGORY.get(key) || [];
    cList.push(dest);
    BY_CATEGORY.set(key, cList);
  }

  const name = dest.name.toLowerCase();
  const state = dest.state.toLowerCase();
  const stateCode = dest.stateCode.toLowerCase();
  const district = (dest.district || '').toLowerCase();
  const categories = dest.category.join(' ').toLowerCase();
  const tourismTypes = dest.tourismType.join(' ').toLowerCase();
  const aliases = (dest.aliases || []).join(' ').toLowerCase();
  const activities = (dest.popularActivities || []).join(' ').toLowerCase();
  const stateAliases = (INDIA_STATE_BY_CODE.get(dest.stateCode)?.aliases || []).join(' ').toLowerCase();

  SEARCH_INDEX.set(dest.id, {
    name,
    state,
    stateCode,
    district,
    categories,
    tourismTypes,
    aliases: `${aliases} ${stateAliases}`.trim(),
    activities,
    haystack: `${name} ${state} ${stateCode} ${district} ${categories} ${tourismTypes} ${aliases} ${stateAliases} ${activities}`,
  });
}

// Track duplicate destination names across India for explicit disambiguation UI
const NAME_COUNTS = new Map<string, number>();
for (const dest of INDIA_DESTINATIONS) {
  const k = dest.name.trim().toLowerCase();
  NAME_COUNTS.set(k, (NAME_COUNTS.get(k) || 0) + 1);
}

export function isDuplicateIndiaDestinationName(name: string): boolean {
  return (NAME_COUNTS.get(name.trim().toLowerCase()) || 0) > 1;
}

export function getIndiaDestinationById(id: string): IndiaDestination | undefined {
  return BY_ID.get(id);
}

export function getIndiaDestinationsByState(stateCode: string): IndiaDestination[] {
  if (!stateCode || stateCode.toUpperCase() === 'ALL') return INDIA_DESTINATIONS;
  return BY_STATE_CODE.get(stateCode.toUpperCase()) || [];
}

export function getIndiaStateSummaries(
  extraRecords: IndiaDestination[] = []
): IndiaStateSummary[] {
  const extraByState = new Map<string, IndiaDestination[]>();
  for (const r of extraRecords) {
    if (BY_ID.has(r.id)) continue;
    const arr = extraByState.get(r.stateCode) || [];
    arr.push(r);
    extraByState.set(r.stateCode, arr);
  }

  return INDIA_STATES_AND_UTS.map((meta) => {
    const base = BY_STATE_CODE.get(meta.code) || [];
    const extras = extraByState.get(meta.code) || [];
    const all = extras.length > 0 ? [...base, ...extras] : base;
    let verifiedCount = 0;
    const categories: Record<string, number> = {};
    for (const d of all) {
      if (d.isVerified) verifiedCount++;
      for (const c of d.category) {
        categories[c] = (categories[c] || 0) + 1;
      }
    }
    return {
      ...meta,
      totalCount: all.length,
      verifiedCount,
      unverifiedCount: all.length - verifiedCount,
      categories,
    };
  });
}

function scoreTokenForIndiaDest(
  dest: IndiaDestination,
  token: string,
  idx: ReturnType<typeof SEARCH_INDEX.get>
): number {
  const name = idx ? idx.name : dest.name.toLowerCase();
  const state = idx ? idx.state : dest.state.toLowerCase();
  const stateCode = idx ? idx.stateCode : dest.stateCode.toLowerCase();
  const district = idx ? idx.district : (dest.district || '').toLowerCase();
  const categories = idx ? idx.categories : dest.category.join(' ').toLowerCase();
  const tourismTypes = idx ? idx.tourismTypes : dest.tourismType.join(' ').toLowerCase();
  const aliases = idx ? idx.aliases : (dest.aliases || []).join(' ').toLowerCase();
  const activities = idx ? idx.activities : (dest.popularActivities || []).join(' ').toLowerCase();

  // Singularize common plural search tokens (e.g. "beaches" -> "beach", "waterfalls" -> "waterfall", "lakes" -> "lake")
  const variants = [token];
  if (token.endsWith('es') && token.length > 4) variants.push(token.slice(0, -2));
  if (token.endsWith('s') && token.length > 3) variants.push(token.slice(0, -1));

  let best = 0;
  for (const t of variants) {
    if (name === t) best = Math.max(best, 120);
    else if (name.startsWith(t)) best = Math.max(best, 96);
    else if (aliases.split(/\s+/).includes(t)) best = Math.max(best, 92);
    else if (name.includes(t)) best = Math.max(best, 78);
    else if (aliases.includes(t)) best = Math.max(best, 72);
    else if (state === t || (t.length === 2 && stateCode === t)) best = Math.max(best, 68);
    else if (state.startsWith(t)) best = Math.max(best, 60);
    else if (state.includes(t)) best = Math.max(best, 52);
    else if (district === t) best = Math.max(best, 56);
    else if (district.includes(t)) best = Math.max(best, 45);
    else if (categories.includes(t)) best = Math.max(best, 42);
    else if (tourismTypes.includes(t)) best = Math.max(best, 36);
    else if (activities.includes(t)) best = Math.max(best, 22);
  }
  return best;
}

export function searchIndiaDestinations(
  rawQuery: string,
  source: IndiaDestination[] = INDIA_DESTINATIONS
): IndiaDestination[] {
  const normalized = rawQuery.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!normalized) return source;

  const tokens = normalized.split(' ').filter(Boolean);
  const scored: Array<{ dest: IndiaDestination; score: number }> = [];

  for (const dest of source) {
    const idx = SEARCH_INDEX.get(dest.id);
    let total = 0;
    let matchedAll = true;
    for (const token of tokens) {
      const s = scoreTokenForIndiaDest(dest, token, idx);
      if (s === 0) {
        matchedAll = false;
        break;
      }
      total += s;
    }
    if (matchedAll) {
      const lowerName = dest.name.toLowerCase();
      if (lowerName === normalized) total += 60;
      else if (lowerName.startsWith(normalized)) total += 30;
      if (dest.state.toLowerCase() === normalized) total += 40;
      if (dest.isVerified) total += 5;
      scored.push({ dest, score: total });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.dest.name.localeCompare(b.dest.name))
    .map((e) => e.dest);
}

export function filterIndiaDestinations(
  options: IndiaFilterOptions,
  source: IndiaDestination[] = INDIA_DESTINATIONS
): IndiaDestination[] {
  let pool = source;
  const st = options.stateCode?.trim().toUpperCase();
  if (st && st !== 'ALL') {
    pool = source === INDIA_DESTINATIONS
      ? BY_STATE_CODE.get(st) || []
      : pool.filter((d) => d.stateCode.toUpperCase() === st);
  }

  if (options.verifiedOnly) {
    pool = pool.filter((d) => d.isVerified);
  }

  const cat = options.category?.trim();
  if (cat && cat.toLowerCase() !== 'all') {
    const catLower = cat.toLowerCase();
    pool = pool.filter((d) =>
      d.category.some((c) => c.toLowerCase() === catLower || c.toLowerCase().includes(catLower)) ||
      d.tourismType.some((t) => t.toLowerCase().includes(catLower))
    );
  }

  if (options.query && options.query.trim()) {
    pool = searchIndiaDestinations(options.query, pool);
  }

  return pool;
}

export function indiaDestinationToActiveLocation(dest: IndiaDestination): ActiveLocation {
  const isLegacyCatalog = LEGACY_CATALOG_ID_SET.has(dest.id);
  return {
    id: dest.id,
    name: dest.name,
    admin1: dest.state,
    country: 'India',
    latitude: dest.latitude,
    longitude: dest.longitude,
    source: isLegacyCatalog ? 'catalog' : 'geocoded',
    catalogDestinationId: isLegacyCatalog ? dest.id : undefined,
    indiaDestinationId: dest.id,
    district: dest.district,
  };
}

export function findIndiaDestinationMatch(params: {
  indiaDestinationId?: string;
  name?: string;
  admin1?: string;
  latitude?: number;
  longitude?: number;
}): IndiaDestination | undefined {
  if (params.indiaDestinationId && BY_ID.has(params.indiaDestinationId)) {
    return BY_ID.get(params.indiaDestinationId);
  }
  const n = params.name?.trim().toLowerCase();
  if (!n) return undefined;
  const st = params.admin1?.trim().toLowerCase() || '';
  const candidates = INDIA_DESTINATIONS.filter(
    (d) =>
      d.name.toLowerCase() === n ||
      (d.aliases?.some((a) => a.toLowerCase() === n) ?? false)
  );
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];
  if (st) {
    const stMatch = candidates.find((d) => d.state.toLowerCase() === st || d.state.toLowerCase().includes(st));
    if (stMatch) return stMatch;
  }
  if (typeof params.latitude === 'number' && typeof params.longitude === 'number') {
    let best = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      const dist = Math.hypot(c.latitude - params.latitude, c.longitude - params.longitude);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    if (bestDist < 0.5) return best;
  }
  return undefined;
}

/**
 * Ready-to-use GeoJSON FeatureCollection for MapLibre GL native clustering.
 */
export function buildIndiaDestinationsGeoJSON(
  destinations: IndiaDestination[] = INDIA_DESTINATIONS
) {
  return {
    type: 'FeatureCollection' as const,
    features: destinations.map((d) => ({
      type: 'Feature' as const,
      id: d.id,
      properties: {
        id: d.id,
        name: d.name,
        state: d.state,
        stateCode: d.stateCode,
        district: d.district || '',
        primaryCategory: d.category[0] || 'Tourism',
        categories: d.category.join(', '),
        isVerified: d.isVerified,
        dataSource: d.dataSource,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [d.longitude, d.latitude],
      },
    })),
  };
}
