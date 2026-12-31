import type { DestinationEntity } from '../services/destinationService.ts';
import type { TourismEvent } from '../services/eventService.ts';

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Normalizes a user search string safely for case-insensitive matching.
 */
export function normalizeSearchQuery(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Splits text into plain and matching segments for safe React highlighting
 * (no HTML injection or unsafe dynamic RegExp).
 */
export function splitHighlightSegments(text: string, rawQuery: string): HighlightSegment[] {
  const normalized = normalizeSearchQuery(rawQuery);
  if (!normalized || !text) {
    return [{ text, match: false }];
  }

  const tokens = Array.from(new Set(normalized.split(' ').filter((t) => t.length > 0)))
    .sort((a, b) => b.length - a.length);

  if (tokens.length === 0) {
    return [{ text, match: false }];
  }

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const matcher = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(matcher);

  const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: lowerTokens.has(part.toLowerCase()),
    }));
}

function scoreDestinationToken(dest: DestinationEntity, token: string): number {
  const name = dest.name.toLowerCase();
  const state = dest.state.toLowerCase();
  const country = dest.country.toLowerCase();
  const category = dest.primaryCategory.toLowerCase();
  const attractions = dest.nearbyAttractions.join(' ').toLowerCase();

  if (name === token) return 100;
  if (name.startsWith(token)) return 85;
  if (name.includes(token)) return 70;
  if (country === token || state === token) return 60;
  if (state.startsWith(token) || country.startsWith(token)) return 52;
  if (state.includes(token) || country.includes(token)) return 44;
  if (category.startsWith(token)) return 40;
  if (category.includes(token)) return 32;
  if (attractions.includes(token)) return 18;
  return 0;
}

/**
 * Filters and relevance-ranks destinations across name, state/region, country,
 * category, and nearby attractions. Supports partial, case-insensitive, multi-word queries.
 */
export function filterAndRankDestinations(
  destinations: DestinationEntity[],
  rawQuery: string
): DestinationEntity[] {
  const normalized = normalizeSearchQuery(rawQuery);
  if (!normalized) {
    return destinations;
  }

  const tokens = normalized.split(' ').filter((t) => t.length > 0);
  const scored: Array<{ dest: DestinationEntity; score: number }> = [];

  for (const dest of destinations) {
    let totalScore = 0;
    let allTokensMatched = true;

    for (const token of tokens) {
      const tokenScore = scoreDestinationToken(dest, token);
      if (tokenScore === 0) {
        allTokensMatched = false;
        break;
      }
      totalScore += tokenScore;
    }

    if (allTokensMatched) {
      // Bonus for exact full-query name match
      if (dest.name.toLowerCase() === normalized) totalScore += 50;
      else if (dest.name.toLowerCase().startsWith(normalized)) totalScore += 25;
      scored.push({ dest, score: totalScore });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.dest.rank - b.dest.rank)
    .map((entry) => entry.dest);
}

/**
 * Filters tourism events using the same case-insensitive partial multi-token logic.
 */
export function filterEventsByQuery(events: TourismEvent[], rawQuery: string): TourismEvent[] {
  const normalized = normalizeSearchQuery(rawQuery);
  if (!normalized) {
    return events;
  }

  const tokens = normalized.split(' ').filter((t) => t.length > 0);
  return events.filter((ev) => {
    const haystack = [
      ev.name,
      ev.destinationName,
      ev.stateOrRegion,
      ev.country,
      ev.category,
      ev.description,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export interface UnifiedSearchResult {
  id: string;
  name: string;
  state: string;
  district?: string;
  country: string;
  categoryLabel: string;
  badgeLabel: string;
  latitude: number;
  longitude: number;
  kind: 'catalog' | 'india';
  isDuplicateName: boolean;
  isVerified: boolean;
  catalogDest?: DestinationEntity;
  indiaDest?: import('../services/indiaDestinationService.ts').IndiaDestination;
}

/**
 * Searches both the 12-hub global catalog AND the 418+ India destination database,
 * deduplicating overlapping Indian catalog hubs (Manali, Goa, Varanasi, Munnar) and
 * marking duplicate destination names for explicit state/district disambiguation.
 */
export function searchUnifiedDestinations(
  rawQuery: string,
  catalogDestinations: DestinationEntity[],
  indiaDestinations: import('../services/indiaDestinationService.ts').IndiaDestination[],
  limit = 16
): UnifiedSearchResult[] {
  const normalized = normalizeSearchQuery(rawQuery);
  if (!normalized) return [];

  const catalogMatches = filterAndRankDestinations(catalogDestinations, rawQuery);
  const nameCounts = new Map<string, number>();
  for (const d of indiaDestinations) {
    const k = d.name.trim().toLowerCase();
    nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
  }

  const tokens = normalized.split(' ').filter(Boolean);
  const indiaScored: Array<{ dest: typeof indiaDestinations[number]; score: number }> = [];

  for (const dest of indiaDestinations) {
    const name = dest.name.toLowerCase();
    const state = dest.state.toLowerCase();
    const stateCode = dest.stateCode.toLowerCase();
    const district = (dest.district || '').toLowerCase();
    const cats = dest.category.join(' ').toLowerCase();
    const ttypes = dest.tourismType.join(' ').toLowerCase();
    const aliases = (dest.aliases || []).join(' ').toLowerCase();
    const acts = (dest.popularActivities || []).join(' ').toLowerCase();

    let total = 0;
    let allMatched = true;
    for (const token of tokens) {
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
        else if (cats.includes(t)) best = Math.max(best, 42);
        else if (ttypes.includes(t)) best = Math.max(best, 36);
        else if (acts.includes(t)) best = Math.max(best, 22);
      }
      if (best === 0) {
        allMatched = false;
        break;
      }
      total += best;
    }

    if (allMatched) {
      if (name === normalized) total += 60;
      else if (name.startsWith(normalized)) total += 30;
      if (state === normalized) total += 40;
      if (dest.isVerified) total += 5;
      indiaScored.push({ dest, score: total });
    }
  }

  indiaScored.sort((a, b) => b.score - a.score || a.dest.name.localeCompare(b.dest.name));

  const seenIds = new Set<string>();
  const results: UnifiedSearchResult[] = [];

  for (const d of catalogMatches) {
    if (seenIds.has(d.id)) continue;
    seenIds.add(d.id);
    results.push({
      id: d.id,
      name: d.name,
      state: d.state,
      country: d.country,
      categoryLabel: d.primaryCategory,
      badgeLabel: `Rank #${d.rank}`,
      latitude: d.latitude,
      longitude: d.longitude,
      kind: 'catalog',
      isDuplicateName: (nameCounts.get(d.name.trim().toLowerCase()) || 0) > 1,
      isVerified: true,
      catalogDest: d,
    });
  }

  for (const entry of indiaScored) {
    const d = entry.dest;
    if (seenIds.has(d.id)) continue;
    seenIds.add(d.id);
    results.push({
      id: d.id,
      name: d.name,
      state: d.state,
      district: d.district,
      country: 'India',
      categoryLabel: d.category[0] || 'Tourism',
      badgeLabel: d.stateCode,
      latitude: d.latitude,
      longitude: d.longitude,
      kind: 'india',
      isDuplicateName: (nameCounts.get(d.name.trim().toLowerCase()) || 0) > 1,
      isVerified: d.isVerified,
      indiaDest: d,
    });
    if (results.length >= limit) break;
  }

  return results.slice(0, limit);
}
