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
