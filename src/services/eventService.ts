export interface TourismEvent {
  id: string;
  name: string;
  destinationId: string;
  destinationName: string;
  stateOrRegion: string;
  country: string;
  startDate: string;
  endDate: string;
  category: 'Cultural' | 'Culinary' | 'Music & Arts' | 'Nature & Solstice' | 'Religious' | 'Adventure';
  surgeMultiplier: number; // e.g. 1.62 (+62%)
  attendeeProjection: string;
  status: 'Confirmed' | 'High Surge Anticipated' | 'Upcoming';
  description: string;
}

export const TOURISM_EVENTS: TourismEvent[] = [
  {
    id: 'ev-kyoto-hanami',
    name: 'Cherry Blossom Hanami Season',
    destinationId: 'kyoto',
    destinationName: 'Kyoto',
    stateOrRegion: 'Kansai',
    country: 'Japan',
    startDate: 'Apr 02',
    endDate: 'Apr 18',
    category: 'Cultural',
    surgeMultiplier: 1.62,
    attendeeProjection: '480,000 visitors',
    status: 'High Surge Anticipated',
    description: 'Peak bloom window across Arashiyama and philosopher path temples.',
  },
  {
    id: 'ev-ravello-fest',
    name: 'Ravello Cliffside Symphony',
    destinationId: 'amalfi',
    destinationName: 'Amalfi Coast',
    stateOrRegion: 'Campania',
    country: 'Italy',
    startDate: 'Jun 28',
    endDate: 'Aug 20',
    category: 'Music & Arts',
    surgeMultiplier: 1.38,
    attendeeProjection: '115,000 visitors',
    status: 'Confirmed',
    description: 'Renowned open-air concerts poised 350 meters above the Amalfi shoreline.',
  },
  {
    id: 'ev-manali-snow',
    name: 'Solang Valley Winter Carnival',
    destinationId: 'manali',
    destinationName: 'Manali',
    stateOrRegion: 'Himachal Pradesh',
    country: 'India',
    startDate: 'Jan 02',
    endDate: 'Jan 08',
    category: 'Adventure',
    surgeMultiplier: 1.55,
    attendeeProjection: '120,000 visitors',
    status: 'Confirmed',
    description: 'Folk dances, paragliding spectacles, and alpine ski competitions.',
  },
  {
    id: 'ev-oaxaca-guela',
    name: 'Guelaguetza Indigenous Gathering',
    destinationId: 'oaxaca',
    destinationName: 'Oaxaca',
    stateOrRegion: 'Oaxaca State',
    country: 'Mexico',
    startDate: 'Jul 21',
    endDate: 'Jul 28',
    category: 'Cultural',
    surgeMultiplier: 1.58,
    attendeeProjection: '180,000 visitors',
    status: 'High Surge Anticipated',
    description: 'Celebration of 16 ethnolinguistic traditions on Fortín Hill amphitheatre.',
  },
  {
    id: 'ev-reyk-lights',
    name: 'Winter Lights Festival & Aurora Vigil',
    destinationId: 'reykjavik',
    destinationName: 'Reykjavik',
    stateOrRegion: 'Capital Region',
    country: 'Iceland',
    startDate: 'Feb 06',
    endDate: 'Feb 10',
    category: 'Nature & Solstice',
    surgeMultiplier: 1.54,
    attendeeProjection: '62,000 visitors',
    status: 'High Surge Anticipated',
    description: 'Sub-polar light installations, geothermal museum nights, and aurora viewings.',
  },
  {
    id: 'ev-varanasi-dev',
    name: 'Dev Deepawali on the Ganges Ghats',
    destinationId: 'varanasi',
    destinationName: 'Varanasi',
    stateOrRegion: 'Uttar Pradesh',
    country: 'India',
    startDate: 'Nov 15',
    endDate: 'Nov 18',
    category: 'Religious',
    surgeMultiplier: 1.75,
    attendeeProjection: '950,000 visitors',
    status: 'High Surge Anticipated',
    description: 'Millions of earthen lamps illuminate the riverfront ghats under the full moon.',
  },
  {
    id: 'ev-queenstown-winter',
    name: 'Queenstown Alpine Winter Fest',
    destinationId: 'queenstown',
    destinationName: 'Queenstown',
    stateOrRegion: 'Otago',
    country: 'New Zealand',
    startDate: 'Jun 19',
    endDate: 'Jun 23',
    category: 'Adventure',
    surgeMultiplier: 1.48,
    attendeeProjection: '55,000 visitors',
    status: 'Upcoming',
    description: 'Southern Hemisphere ski kickoff with lakeside concerts and street food.',
  },
];

export type EventMatchScope = 'local' | 'regional' | 'none';

export interface ActiveLocationEventFilterResult {
  events: TourismEvent[];
  scope: EventMatchScope;
}

/**
 * Filters catalog events strictly for an active location.
 * Returns local matches first (exact catalog ID or city name), then regional
 * matches (matching admin1/state or country) clearly tagged as 'regional', or
 * an empty list with scope 'none' when no tracked events match.
 */
export function filterEventsForActiveLocation(
  events: TourismEvent[],
  location: {
    name: string;
    admin1?: string;
    country: string;
    catalogDestinationId?: string;
  }
): ActiveLocationEventFilterResult {
  const nameLower = location.name.trim().toLowerCase();
  const adminLower = (location.admin1 || '').trim().toLowerCase();
  const countryLower = location.country.trim().toLowerCase();

  // 1. Exact local matches (catalog destination ID or destination name + country)
  const localMatches = events.filter((ev) => {
    if (location.catalogDestinationId && ev.destinationId === location.catalogDestinationId) {
      return true;
    }
    const evDest = ev.destinationName.trim().toLowerCase();
    const evCountry = ev.country.trim().toLowerCase();
    if (nameLower && evDest === nameLower && (!countryLower || evCountry === countryLower)) {
      return true;
    }
    return false;
  });

  if (localMatches.length > 0) {
    return { events: localMatches, scope: 'local' };
  }

  // 2. Regional matches (same state/region in same country, or same country)
  const regionalMatches = events.filter((ev) => {
    const evRegion = ev.stateOrRegion.trim().toLowerCase();
    const evCountry = ev.country.trim().toLowerCase();
    if (countryLower && evCountry !== countryLower) {
      return false;
    }
    if (adminLower && (evRegion === adminLower || adminLower.includes(evRegion) || evRegion.includes(adminLower))) {
      return true;
    }
    return Boolean(countryLower && evCountry === countryLower);
  });

  if (regionalMatches.length > 0) {
    return { events: regionalMatches, scope: 'regional' };
  }

  return { events: [], scope: 'none' };
}
