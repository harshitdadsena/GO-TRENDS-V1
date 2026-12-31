import {
  DESTINATION_CATALOG,
  type DestinationCategory,
  type DestinationEntity,
  type TourismSeason,
} from '../src/services/destinationService.ts';
import {
  TOURISM_EVENTS,
  filterEventsForActiveLocation,
  type TourismEvent,
} from '../src/services/eventService.ts';
import {
  fetchSearchTrendsForLocation,
  type SearchTrendsResult,
} from './trendsProvider.ts';
import { findIndiaDestinationMatch } from '../src/services/indiaDestinationService.ts';

export interface ActiveLocationInput {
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

export interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export interface GroundingSource {
  label: string;
  type: 'live' | 'cached' | 'historical' | 'catalog' | 'model' | 'unavailable';
  timestamp?: string;
}

interface LiveWeatherSnapshot {
  source: 'Open-Meteo Live Forecast API';
  fetchedAt: string;
  isCached: boolean;
  timezone?: string;
  current: {
    temperatureC: number;
    apparentTemperatureC: number;
    relativeHumidityPct: number;
    precipitationMm: number;
    weatherCondition: string;
    windSpeedKmh: number;
    cloudCoverPct: number;
    isDay: boolean;
    observedAt: string;
  };
  next7Days: Array<{
    date: string;
    condition: string;
    tempMaxC: number;
    tempMinC: number;
    precipitationSumMm: number;
    precipitationProbMaxPct: number;
    windSpeedMaxKmh: number;
  }>;
}

interface HistoricalWeatherSnapshot {
  source: 'Open-Meteo Historical Archive API';
  fetchedAt: string;
  isCached: boolean;
  periodStart: string;
  periodEnd: string;
  avgDailyMaxTempC: number;
  avgDailyMinTempC: number;
  totalPrecipitationMm: number;
  daysSampled: number;
}

interface GeocodedLocation {
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

interface ComputedTrendBreakdown {
  finalTrendScore: number;
  scoreBasisNote: string;
  weatherSuitabilityScore: number | null;
  weatherSuitabilityVerdict: 'Optimal' | 'Favorable' | 'Moderate' | 'Adverse' | 'Unavailable';
  weatherBasis: string;
  searchInterestContribution: number;
  weatherContribution: number | null;
  seasonalContribution: number;
  historicalContribution: number;
  eventContribution: number;
  eventLabel: string;
}

export interface GroundingResult {
  contextText: string;
  sources: GroundingSource[];
  groundedDestinations: string[];
  season: TourismSeason;
  retrievedAt: string;
}

const WEATHER_TTL_MS = 10 * 60 * 1000;
const HIST_TTL_MS = 60 * 60 * 1000;
const GEO_TTL_MS = 30 * 60 * 1000;

const weatherCache = new Map<string, { data: LiveWeatherSnapshot; ts: number }>();
const histCache = new Map<string, { data: HistoricalWeatherSnapshot; ts: number }>();
const geoCache = new Map<string, { data: GeocodedLocation | null; ts: number }>();

const VALID_SEASONS: TourismSeason[] = ['Spring', 'Summer', 'Monsoon', 'Autumn', 'Winter'];

const DESTINATION_ALIASES: Record<string, string[]> = {
  kyoto: ['kyoto', 'kansai'],
  amalfi: ['amalfi', 'amalfi coast', 'positano', 'ravello'],
  manali: ['manali', 'solang', 'rohtang', 'himachal'],
  banff: ['banff', 'lake louise', 'moraine lake'],
  reykjavik: ['reykjavik', 'iceland'],
  goa: ['goa', 'palolem'],
  varanasi: ['varanasi', 'banaras', 'kashi'],
  oaxaca: ['oaxaca'],
  munnar: ['munnar', 'kerala'],
  queenstown: ['queenstown'],
  santorini: ['santorini', 'oia'],
  serengeti: ['serengeti', 'tanzania'],
};

function interpretWmoCode(code: number): string {
  switch (code) {
    case 0: return 'Clear Sky';
    case 1: return 'Mainly Clear';
    case 2: return 'Partly Cloudy';
    case 3: return 'Overcast';
    case 45:
    case 48: return 'Fog / Mist';
    case 51:
    case 53:
    case 55: return 'Light Drizzle';
    case 61:
    case 63:
    case 65: return 'Rain Showers';
    case 71:
    case 73:
    case 75: return 'Snowfall';
    case 77: return 'Snow Grains';
    case 80:
    case 81:
    case 82: return 'Heavy Rain Showers';
    case 85:
    case 86: return 'Snow Showers';
    case 95:
    case 96:
    case 99: return 'Thunderstorm';
    default: return `WMO Code ${code}`;
  }
}

function cleanTextField(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Validates and normalizes an incoming activeLocation payload from the client.
 * Rejects invalid coordinates or empty names; only preserves catalogDestinationId
 * if it matches an actual entry in DESTINATION_CATALOG.
 */
export function validateActiveLocation(raw: unknown): ActiveLocationInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = cleanTextField(obj.name, 120);
  const admin1 = cleanTextField(obj.admin1, 120) || undefined;
  const country = cleanTextField(obj.country, 120);
  const latitude = Number(obj.latitude);
  const longitude = Number(obj.longitude);

  if (!name) return null;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;

  const rawCatalogId = cleanTextField(obj.catalogDestinationId, 64);
  const validCatalogDest = rawCatalogId
    ? DESTINATION_CATALOG.find((d) => d.id === rawCatalogId)
    : undefined;
  const district = cleanTextField(obj.district, 120) || undefined;
  const indiaDestinationId = cleanTextField(obj.indiaDestinationId, 120) || undefined;

  return {
    id: cleanTextField(obj.id, 120) || validCatalogDest?.id || undefined,
    name,
    admin1,
    district,
    country,
    latitude,
    longitude,
    source: validCatalogDest ? 'catalog' : 'geocoded',
    catalogDestinationId: validCatalogDest?.id,
    indiaDestinationId,
  };
}

function formatLocationLabel(loc: { name: string; admin1?: string; country?: string }): string {
  return [loc.name, loc.admin1, loc.country].filter((p) => Boolean(p && p.trim())).join(', ');
}

function computeOutdoorSuitabilityForExternal(
  liveWeather: LiveWeatherSnapshot | null
): { score: number | null; verdict: string; basis: string } {
  if (!liveWeather) {
    return {
      score: null,
      verdict: 'Unavailable',
      basis: 'Live Open-Meteo weather unavailable.',
    };
  }
  const { temperatureC: temperature, precipitationMm: precipitation, windSpeedKmh: windSpeed, cloudCoverPct: cloudCover } = liveWeather.current;
  let tempScore = 60;
  if (temperature >= 15 && temperature <= 25) tempScore = 96;
  else if (temperature >= 10 && temperature < 15) tempScore = 84;
  else if (temperature > 25 && temperature <= 30) tempScore = 82;
  const precipScore = precipitation === 0 ? 98 : precipitation < 2 ? 72 : 35;
  const windScore = windSpeed <= 25 ? 92 : 68;
  const cloudScore = cloudCover <= 60 ? 92 : 78;
  const score = Math.round(tempScore * 0.35 + precipScore * 0.35 + windScore * 0.15 + cloudScore * 0.15);
  const verdict = score >= 90 ? 'Optimal' : score >= 75 ? 'Favorable' : score >= 60 ? 'Moderate' : 'Adverse';
  return {
    score,
    verdict,
    basis: `General outdoor rule-based index from ${liveWeather.isCached ? 'cached' : 'live'} Open-Meteo (${temperature}°C, ${precipitation}mm, ${windSpeed} km/h wind, ${cloudCover}% cloud). Modelled estimate, not a catalog category score.`,
  };
}

export function normalizeSeason(value: unknown): TourismSeason {
  if (typeof value === 'string') {
    const match = VALID_SEASONS.find((s) => s.toLowerCase() === value.trim().toLowerCase());
    if (match) return match;
  }
  return 'Spring';
}

function detectSeasonFromText(text: string): TourismSeason | null {
  const lower = text.toLowerCase();
  for (const s of VALID_SEASONS) {
    if (new RegExp(`\\b${s.toLowerCase()}\\b`, 'i').test(lower)) {
      return s;
    }
  }
  return null;
}

function matchCatalogDestinations(text: string): DestinationEntity[] {
  const lower = text.toLowerCase();
  const matched: DestinationEntity[] = [];
  for (const dest of DESTINATION_CATALOG) {
    const aliases = DESTINATION_ALIASES[dest.id] || [dest.name.toLowerCase()];
    const hit = aliases.some((alias) => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
    });
    if (hit) matched.push(dest);
  }
  return matched;
}

function computeTrendBreakdown(
  destination: DestinationEntity,
  season: TourismSeason,
  liveWeather: LiveWeatherSnapshot | null,
  liveTrends: SearchTrendsResult | null
): ComputedTrendBreakdown {
  let weatherSuitabilityScore: number | null = null;
  let weatherSuitabilityVerdict: ComputedTrendBreakdown['weatherSuitabilityVerdict'] = 'Unavailable';
  let weatherBasis = 'Live Open-Meteo weather unavailable; score renormalized over available non-weather inputs';

  if (liveWeather) {
    const { temperatureC: temperature, precipitationMm: precipitation, windSpeedKmh: windSpeed, cloudCoverPct: cloudCover } = liveWeather.current;
    const category: DestinationCategory = destination.primaryCategory;
    let tempScore = 80;
    let precipScore = 80;
    let windScore = 80;
    let cloudScore = 80;

    switch (category) {
      case 'Beaches':
        if (temperature >= 24 && temperature <= 32) tempScore = 98;
        else if (temperature >= 20 && temperature < 24) tempScore = 80;
        else if (temperature > 32 && temperature <= 36) tempScore = 82;
        else tempScore = Math.max(30, 70 - Math.abs(temperature - 28) * 3);
        precipScore = precipitation === 0 ? 100 : precipitation < 2 ? 65 : 25;
        windScore = windSpeed <= 20 ? 95 : windSpeed <= 35 ? 70 : 40;
        cloudScore = cloudCover <= 25 ? 98 : cloudCover <= 60 ? 80 : 50;
        break;
      case 'Hill Stations':
        if (temperature >= 14 && temperature <= 22) tempScore = 96;
        else if (temperature >= 8 && temperature < 14) tempScore = 85;
        else if (temperature >= 23 && temperature <= 27) tempScore = 78;
        else tempScore = 50;
        precipScore = precipitation === 0 ? 98 : precipitation < 5 ? 75 : 30;
        windScore = windSpeed <= 18 ? 95 : 65;
        cloudScore = cloudCover <= 50 ? 90 : 75;
        break;
      case 'Wildlife':
        tempScore = temperature >= 18 && temperature <= 30 ? 94 : 70;
        precipScore = precipitation === 0 ? 98 : precipitation < 3 ? 70 : 35;
        windScore = windSpeed <= 25 ? 90 : 65;
        cloudScore = cloudCover <= 40 ? 95 : 75;
        break;
      case 'Adventure Tourism':
        if (temperature <= 2) {
          tempScore = 95;
          precipScore = 90;
        } else if (temperature >= 12 && temperature <= 24) {
          tempScore = 92;
          precipScore = precipitation === 0 ? 95 : 55;
        } else {
          tempScore = 75;
          precipScore = 70;
        }
        windScore = windSpeed <= 30 ? 85 : 45;
        cloudScore = cloudCover <= 60 ? 88 : 65;
        break;
      default:
        if (temperature >= 15 && temperature <= 25) tempScore = 96;
        else if (temperature >= 10 && temperature < 15) tempScore = 84;
        else if (temperature > 25 && temperature <= 30) tempScore = 82;
        else tempScore = 60;
        precipScore = precipitation === 0 ? 98 : precipitation < 2 ? 72 : 35;
        windScore = windSpeed <= 25 ? 92 : 68;
        cloudScore = cloudCover <= 60 ? 92 : 78;
        break;
    }

    weatherSuitabilityScore = Math.round(
      tempScore * 0.35 + precipScore * 0.35 + windScore * 0.15 + cloudScore * 0.15
    );
    weatherSuitabilityVerdict =
      weatherSuitabilityScore >= 90
        ? 'Optimal'
        : weatherSuitabilityScore >= 75
        ? 'Favorable'
        : weatherSuitabilityScore >= 60
        ? 'Moderate'
        : 'Adverse';
    weatherBasis = `Rule-based index from ${liveWeather.isCached ? 'cached' : 'live'} Open-Meteo (${temperature}°C, ${precipitation}mm, ${windSpeed} km/h wind, ${cloudCover}% cloud) for ${category}`;
  }

  const searchInput =
    liveTrends?.isLiveData && liveTrends.currentScore !== null
      ? liveTrends.currentScore
      : destination.searchInterestIndex;
  const searchSourceNote =
    liveTrends?.isLiveData && liveTrends.currentScore !== null
      ? 'live Google Trends (SerpApi)'
      : 'static GO TRENDS catalog benchmark (not live Google Trends)';

  const searchContrib = Number((searchInput * 0.3).toFixed(1));
  const weatherContrib =
    weatherSuitabilityScore !== null ? Number((weatherSuitabilityScore * 0.25).toFixed(1)) : null;
  const seasonVal = destination.seasonalSuitability[season];
  const seasonalContrib = Number((seasonVal * 0.2).toFixed(1));
  const historicalContrib = Number((destination.historicalVisitorIndex * 0.15).toFixed(1));

  const matchingEvents = TOURISM_EVENTS.filter((e) => e.destinationId === destination.id);
  const eventMultiplier = matchingEvents.length > 0 ? matchingEvents[0].surgeMultiplier : 1.0;
  const eventVal = Math.min(100, Math.round(eventMultiplier * 60));
  const eventContrib = Number((eventVal * 0.1).toFixed(1));

  const rawTotal =
    weatherContrib !== null
      ? searchContrib + weatherContrib + seasonalContrib + historicalContrib + eventContrib
      : (searchContrib + seasonalContrib + historicalContrib + eventContrib) / 0.75;

  return {
    finalTrendScore: Math.min(100, Math.max(0, Math.round(rawTotal))),
    scoreBasisNote: `Illustrative weighted index (30% ${searchSourceNote}, 25% weather suitability, 20% catalog seasonal fit, 15% catalog historical index, 10% calendar event multiplier) — NOT statistically validated`,
    weatherSuitabilityScore,
    weatherSuitabilityVerdict,
    weatherBasis,
    searchInterestContribution: searchContrib,
    weatherContribution: weatherContrib,
    seasonalContribution: seasonalContrib,
    historicalContribution: historicalContrib,
    eventContribution: eventContrib,
    eventLabel:
      matchingEvents.length > 0
        ? `${matchingEvents[0].name} (${matchingEvents[0].startDate}–${matchingEvents[0].endDate}, +${Math.round((matchingEvents[0].surgeMultiplier - 1) * 100)}% modelled event multiplier, ${matchingEvents[0].attendeeProjection} catalog estimate)`
        : 'No tracked event in GO TRENDS calendar',
  };
}

function computeSeasonalModelSummary(destination: DestinationEntity) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const peakSeason = destination.bestSeason;
  const growthFactor = destination.isTrending ? 1.32 : 1.18;

  const points = months.map((month, i) => {
    let seasonMult = 1.0;
    if (
      (peakSeason === 'Spring' && i >= 2 && i <= 4) ||
      (peakSeason === 'Summer' && i >= 5 && i <= 7) ||
      (peakSeason === 'Monsoon' && i >= 6 && i <= 8) ||
      (peakSeason === 'Autumn' && i >= 8 && i <= 10) ||
      (peakSeason === 'Winter' && (i === 11 || i <= 1))
    ) {
      seasonMult = 1.48;
    } else if (Math.abs(i - 6) <= 2) {
      seasonMult = 1.25;
    }
    const baselineIndex = Math.round((70 + (12 - destination.rank) * 2.5) * seasonMult);
    const modelledDemandIndex = Math.round(baselineIndex * growthFactor);
    const illustrativeAdrIndex = Math.round(160 + baselineIndex * 1.8);
    return { month, baselineIndex, modelledDemandIndex, illustrativeAdrIndex };
  });

  const peak = points.reduce((best, p) => (p.modelledDemandIndex > best.modelledDemandIndex ? p : best), points[0]);
  const trough = points.reduce((low, p) => (p.modelledDemandIndex < low.modelledDemandIndex ? p : low), points[0]);

  return {
    methodology: `Illustrative heuristic curve: base=(70+(12-rank)*2.5)*seasonMult (1.48 peak / 1.25 mid-year / 1.0 off-peak), projected=base*${growthFactor} (${destination.isTrending ? 'trending' : 'non-trending'} flag), ADR index=160+base*1.8. NOT observed visitor arrivals or actual USD hotel rates.`,
    peakMonth: peak.month,
    peakBaselineIndex: peak.baselineIndex,
    peakModelledDemandIndex: peak.modelledDemandIndex,
    peakIllustrativeAdrIndex: peak.illustrativeAdrIndex,
    lowMonth: trough.month,
    lowModelledDemandIndex: trough.modelledDemandIndex,
    monthlyPoints: points,
  };
}

async function fetchLiveWeather(lat: number, lon: number): Promise<LiveWeatherSnapshot | null> {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.ts < WEATHER_TTL_MS) {
    return { ...cached.data, isCached: true };
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}` +
    `&longitude=${encodeURIComponent(String(lon))}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,cloud_cover,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json: any = await res.json();
    if (!json?.current || typeof json.current.temperature_2m !== 'number') return null;

    const daily = json.daily || {};
    const times: string[] = Array.isArray(daily.time) ? daily.time : [];
    const next7Days = times.map((date, idx) => ({
      date,
      condition: interpretWmoCode(daily.weather_code?.[idx] ?? -1),
      tempMaxC: Math.round(daily.temperature_2m_max?.[idx] ?? 0),
      tempMinC: Math.round(daily.temperature_2m_min?.[idx] ?? 0),
      precipitationSumMm: Number((daily.precipitation_sum?.[idx] ?? 0).toFixed(1)),
      precipitationProbMaxPct: Math.round(daily.precipitation_probability_max?.[idx] ?? 0),
      windSpeedMaxKmh: Math.round(daily.wind_speed_10m_max?.[idx] ?? 0),
    }));

    const snapshot: LiveWeatherSnapshot = {
      source: 'Open-Meteo Live Forecast API',
      fetchedAt: new Date().toISOString(),
      isCached: false,
      timezone: json.timezone,
      current: {
        temperatureC: Number(json.current.temperature_2m.toFixed(1)),
        apparentTemperatureC: Number((json.current.apparent_temperature ?? json.current.temperature_2m).toFixed(1)),
        relativeHumidityPct: Math.round(json.current.relative_humidity_2m ?? 0),
        precipitationMm: Number((json.current.precipitation ?? 0).toFixed(1)),
        weatherCondition: interpretWmoCode(json.current.weather_code ?? -1),
        windSpeedKmh: Math.round(json.current.wind_speed_10m ?? 0),
        cloudCoverPct: Math.round(json.current.cloud_cover ?? 0),
        isDay: json.current.is_day === 1,
        observedAt: json.current.time || new Date().toISOString(),
      },
      next7Days,
    };

    weatherCache.set(key, { data: snapshot, ts: Date.now() });
    return snapshot;
  } catch {
    return null;
  }
}

async function fetchHistoricalWeather(lat: number, lon: number): Promise<HistoricalWeatherSnapshot | null> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = histCache.get(key);
  if (cached && Date.now() - cached.ts < HIST_TTL_MS) {
    return { ...cached.data, isCached: true };
  }

  const ref = new Date();
  ref.setFullYear(ref.getFullYear() - 1);
  const startDate = new Date(ref.getTime() - 15 * 86400000).toISOString().slice(0, 10);
  const endDate = new Date(ref.getTime() + 15 * 86400000).toISOString().slice(0, 10);

  const url =
    `https://archive-api.open-meteo.com/v1/archive?latitude=${encodeURIComponent(String(lat))}` +
    `&longitude=${encodeURIComponent(String(lon))}` +
    `&start_date=${startDate}&end_date=${endDate}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json: any = await res.json();
    const maxArr: number[] = (json?.daily?.temperature_2m_max || []).filter((v: unknown) => typeof v === 'number');
    const minArr: number[] = (json?.daily?.temperature_2m_min || []).filter((v: unknown) => typeof v === 'number');
    const rainArr: number[] = (json?.daily?.precipitation_sum || []).filter((v: unknown) => typeof v === 'number');
    if (maxArr.length === 0) return null;

    const avgMax = maxArr.reduce((a, b) => a + b, 0) / maxArr.length;
    const avgMin = minArr.length > 0 ? minArr.reduce((a, b) => a + b, 0) / minArr.length : avgMax;
    const rainSum = rainArr.reduce((a, b) => a + b, 0);

    const snapshot: HistoricalWeatherSnapshot = {
      source: 'Open-Meteo Historical Archive API',
      fetchedAt: new Date().toISOString(),
      isCached: false,
      periodStart: startDate,
      periodEnd: endDate,
      avgDailyMaxTempC: Number(avgMax.toFixed(1)),
      avgDailyMinTempC: Number(avgMin.toFixed(1)),
      totalPrecipitationMm: Number(rainSum.toFixed(1)),
      daysSampled: maxArr.length,
    };

    histCache.set(key, { data: snapshot, ts: Date.now() });
    return snapshot;
  } catch {
    return null;
  }
}

async function geocodePlace(placeQuery: string): Promise<GeocodedLocation | null> {
  const clean = placeQuery.trim();
  if (clean.length < 2 || clean.length > 60) return null;
  const key = clean.toLowerCase();
  const cached = geoCache.get(key);
  if (cached && Date.now() - cached.ts < GEO_TTL_MS) {
    return cached.data;
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=en&format=json`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const json: any = await res.json();
    const first = json?.results?.[0];
    if (!first || typeof first.latitude !== 'number' || typeof first.longitude !== 'number') {
      geoCache.set(key, { data: null, ts: Date.now() });
      return null;
    }

    const loc: GeocodedLocation = {
      name: String(first.name),
      admin1: first.admin1 ? String(first.admin1) : undefined,
      country: String(first.country || ''),
      latitude: first.latitude,
      longitude: first.longitude,
      timezone: first.timezone ? String(first.timezone) : undefined,
    };
    geoCache.set(key, { data: loc, ts: Date.now() });
    return loc;
  } catch {
    return null;
  }
}

function extractUncatalogedPlaceCandidate(prompt: string): string | null {
  const patterns = [
    /\b(?:weather|forecast|temperature|climate|visit|travel(?:ing)?|trip|tourism|demand|trends?)\s+(?:in|for|at|to)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/,
    /\bcompare\s+[A-Za-z\s]+\s+(?:with|vs\.?|versus|and)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/,
    /\bhow\s+is\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\b/,
  ];
  const stopWords = new Set([
    'Spring', 'Summer', 'Monsoon', 'Autumn', 'Winter',
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
    'Google', 'Trends', 'Open', 'Meteo', 'Tourism', 'Festival', 'Events', 'Global',
  ]);
  for (const re of patterns) {
    const match = prompt.match(re);
    if (match?.[1]) {
      const candidate = match[1].trim();
      if (!stopWords.has(candidate) && candidate.length >= 3) {
        if (matchCatalogDestinations(candidate).length === 0) {
          return candidate;
        }
      }
    }
  }
  return null;
}

export async function buildTourismGrounding(params: {
  prompt: string;
  history: ChatHistoryTurn[];
  activeLocation?: ActiveLocationInput | null;
  selectedDestinationId?: string;
  selectedSeason?: unknown;
}): Promise<GroundingResult> {
  const { prompt, history, activeLocation, selectedDestinationId, selectedSeason } = params;
  const retrievedAt = new Date().toISOString();
  const promptSeason = detectSeasonFromText(prompt);
  const season: TourismSeason = promptSeason || normalizeSeason(selectedSeason);
  const lowerPrompt = prompt.toLowerCase();

  // Determine the authoritative active dashboard location.
  // NEVER default to DESTINATION_CATALOG[0] when an external activeLocation is supplied!
  const authoritativeActive: ActiveLocationInput | null = activeLocation
    ? activeLocation
    : (() => {
        const legacy = DESTINATION_CATALOG.find((d) => d.id === selectedDestinationId);
        const chosen = legacy || DESTINATION_CATALOG[0];
        return {
          id: chosen.id,
          name: chosen.name,
          admin1: chosen.state,
          country: chosen.country,
          latitude: chosen.latitude,
          longitude: chosen.longitude,
          source: 'catalog' as const,
          catalogDestinationId: chosen.id,
        };
      })();

  const activeCatalogDest = authoritativeActive?.catalogDestinationId
    ? DESTINATION_CATALOG.find((d) => d.id === authoritativeActive.catalogDestinationId) ?? null
    : null;
  const activeIndiaDest = authoritativeActive
    ? findIndiaDestinationMatch({
        indiaDestinationId: authoritativeActive.indiaDestinationId,
        name: authoritativeActive.name,
        admin1: authoritativeActive.admin1,
        latitude: authoritativeActive.latitude,
        longitude: authoritativeActive.longitude,
      }) ?? null
    : null;
  const isExternalActive = Boolean(authoritativeActive && !activeCatalogDest);

  const refersToSelected =
    /\b(this destination|selected destination|current destination|this location|selected location|my location|this city|here|selected hub)\b/i.test(
      lowerPrompt
    );
  const isCompareQuery = /\b(compare|vs\.?|versus|better than|difference between)\b/i.test(lowerPrompt);

  const promptCatalogMatches = matchCatalogDestinations(prompt);
  const recentHistoryText = history.slice(-4).map((h) => h.text).join(' ');
  const historyCatalogMatches = matchCatalogDestinations(recentHistoryText);

  const isGlobalQuery =
    /\b(all|global|overall|top|rank|best|trending|festival|festivals|events?|calendar|compare all|portfolio|overview|which destination|where should)\b/i.test(
      lowerPrompt
    );
  const isWeatherQuery =
    /\b(weather|temp|temperature|rain|precipitation|wind|forecast|climate|sunny|snow|cloud|humid|outdoor|comfort|7-day|week)\b/i.test(
      lowerPrompt
    );
  const isForecastQuery =
    /\b(predict|forecast|surge|model|projection|adr|hotel|rate|month|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|demand|growth|season|summer|winter|spring|autumn|monsoon|executive|briefing|report|audit)\b/i.test(
      lowerPrompt
    );
  const isEventQuery =
    /\b(festival|event|hanami|ravello|solang|guelaguetza|aurora|deepawali|winter fest|holiday|crowd|surge)\b/i.test(
      lowerPrompt
    );

  // Build focused catalog destinations list WITHOUT letting stale history override an external active location.
  const targetCatalogMap = new Map<string, DestinationEntity>();
  for (const d of promptCatalogMatches) {
    targetCatalogMap.set(d.id, d);
  }

  if (targetCatalogMap.size === 0) {
    if (activeCatalogDest) {
      // Catalog location is active; prefer it unless user clearly references another catalog destination in recent history without referring to selected
      if (!refersToSelected && historyCatalogMatches.length > 0 && !isExternalActive) {
        targetCatalogMap.set(activeCatalogDest.id, activeCatalogDest);
        for (const d of historyCatalogMatches) {
          if (!targetCatalogMap.has(d.id) && targetCatalogMap.size < 2) {
            targetCatalogMap.set(d.id, d);
          }
        }
      } else {
        targetCatalogMap.set(activeCatalogDest.id, activeCatalogDest);
      }
    }
    // Note: if isExternalActive is true and user did NOT name a catalog destination in the prompt,
    // leave targetCatalogMap empty so Kyoto or another catalog city is NEVER pulled in silently!
  } else if (isCompareQuery && targetCatalogMap.size === 1 && activeCatalogDest) {
    if (!targetCatalogMap.has(activeCatalogDest.id)) {
      targetCatalogMap.set(activeCatalogDest.id, activeCatalogDest);
    }
  }

  const targetDestinations = Array.from(targetCatalogMap.values()).slice(0, 3);

  // Use prompt-based location extraction ONLY when user explicitly mentions a different place than the active location
  const rawPromptPlaceCandidate = extractUncatalogedPlaceCandidate(prompt);
  const promptPlaceCandidate =
    rawPromptPlaceCandidate &&
    authoritativeActive &&
    rawPromptPlaceCandidate.toLowerCase() !== authoritativeActive.name.toLowerCase()
      ? rawPromptPlaceCandidate
      : null;

  // Fetch data in parallel for active external location, focused catalog destinations, and optional other mentioned place
  const [
    externalActiveWeather,
    externalActiveHist,
    externalActiveTrends,
    weatherResults,
    histResults,
    trendsResults,
    otherMentionedGeo,
  ] = await Promise.all([
    isExternalActive && authoritativeActive
      ? fetchLiveWeather(authoritativeActive.latitude, authoritativeActive.longitude)
      : Promise.resolve(null),
    isExternalActive && authoritativeActive
      ? fetchHistoricalWeather(authoritativeActive.latitude, authoritativeActive.longitude)
      : Promise.resolve(null),
    isExternalActive && authoritativeActive
      ? fetchSearchTrendsForLocation({
          name: authoritativeActive.name,
          admin1: authoritativeActive.admin1,
          country: authoritativeActive.country,
          latitude: authoritativeActive.latitude,
          longitude: authoritativeActive.longitude,
          timeframe: 'today 12-m',
        })
      : Promise.resolve(null),
    Promise.all(
      targetDestinations.map(async (d) => ({
        id: d.id,
        data: await fetchLiveWeather(d.latitude, d.longitude),
      }))
    ),
    Promise.all(
      targetDestinations.slice(0, 2).map(async (d) => ({
        id: d.id,
        data: await fetchHistoricalWeather(d.latitude, d.longitude),
      }))
    ),
    Promise.all(
      targetDestinations.slice(0, 2).map(async (d) => ({
        id: d.id,
        data: await fetchSearchTrendsForLocation({
          name: d.name,
          admin1: d.state,
          country: d.country,
          latitude: d.latitude,
          longitude: d.longitude,
          catalogDestinationId: d.id,
          timeframe: 'today 12-m',
        }),
      }))
    ),
    promptPlaceCandidate ? geocodePlace(promptPlaceCandidate) : Promise.resolve(null),
  ]);

  const otherMentionedWeather = otherMentionedGeo
    ? await fetchLiveWeather(otherMentionedGeo.latitude, otherMentionedGeo.longitude)
    : null;

  const weatherById = new Map<string, LiveWeatherSnapshot | null>();
  for (const r of weatherResults) weatherById.set(r.id, r.data);
  const histById = new Map<string, HistoricalWeatherSnapshot | null>();
  for (const r of histResults) histById.set(r.id, r.data);
  const trendsById = new Map<string, SearchTrendsResult>();
  for (const r of trendsResults) trendsById.set(r.id, r.data);

  // Build provenance source badges honestly
  const sources: GroundingSource[] = [];

  if (targetDestinations.length > 0 || isGlobalQuery) {
    sources.push({ label: 'GO TRENDS Catalog', type: 'catalog' });
  } else if (activeIndiaDest) {
    sources.push({
      label: activeIndiaDest.isVerified
        ? 'GO TRENDS India Registry (Verified)'
        : 'India Discovery (Unverified)',
      type: activeIndiaDest.isVerified ? 'catalog' : 'unavailable',
    });
  } else if (isExternalActive) {
    sources.push({ label: 'Open-Meteo Geocoded Location', type: 'live' });
  }

  const allWeatherSnapshots = [
    externalActiveWeather,
    ...weatherResults.map((r) => r.data),
    otherMentionedWeather,
  ].filter((x): x is LiveWeatherSnapshot => x !== null);

  if (allWeatherSnapshots.length > 0) {
    const allCached = allWeatherSnapshots.every((w) => w.isCached);
    sources.push({
      label: allCached ? 'Open-Meteo (Cached)' : 'Open-Meteo (Live)',
      type: allCached ? 'cached' : 'live',
      timestamp: allWeatherSnapshots[0].fetchedAt,
    });
  } else {
    sources.push({ label: 'Open-Meteo Unavailable', type: 'unavailable' });
  }

  const allHistSnapshots = [
    externalActiveHist,
    ...histResults.map((r) => r.data),
  ].filter((x): x is HistoricalWeatherSnapshot => x !== null);

  if (allHistSnapshots.length > 0) {
    sources.push({
      label: 'Open-Meteo Archive',
      type: 'historical',
      timestamp: allHistSnapshots[0].fetchedAt,
    });
  }

  const allTrendsSnapshots = [
    externalActiveTrends,
    ...trendsResults.map((r) => r.data),
  ].filter((x): x is SearchTrendsResult => x !== null);
  const liveTrendsItems = allTrendsSnapshots.filter((t) => t.isLiveData);

  if (liveTrendsItems.length > 0) {
    const allCached = liveTrendsItems.every((t) => t.isCached);
    sources.push({
      label: allCached ? 'Google Trends (Cached)' : 'Google Trends (SerpApi)',
      type: allCached ? 'cached' : 'live',
      timestamp: liveTrendsItems[0].retrievedAt,
    });
  } else {
    sources.push({ label: 'Live Google Trends Unavailable', type: 'unavailable' });
  }

  if (isExternalActive) {
    sources.push({ label: 'Catalog Demand Unavailable', type: 'unavailable' });
  } else {
    sources.push({ label: 'Illustrative Trend Model', type: 'model' });
  }

  if (
    isEventQuery ||
    isGlobalQuery ||
    targetDestinations.some((d) => TOURISM_EVENTS.some((e) => e.destinationId === d.id))
  ) {
    sources.push({ label: 'Events Calendar (Catalog)', type: 'catalog' });
  }

  // Assemble grounding prompt text
  const lines: string[] = [];
  lines.push(`=== SESSION CONTEXT ===`);
  lines.push(`Retrieval Timestamp (UTC): ${retrievedAt}`);
  if (authoritativeActive) {
    lines.push(
      `Authoritative Active Dashboard Location: ${formatLocationLabel(authoritativeActive)} ` +
        `(lat: ${authoritativeActive.latitude}, lon: ${authoritativeActive.longitude}, ` +
        `source: ${authoritativeActive.source}` +
        `${activeCatalogDest ? `, catalogDestinationId: ${activeCatalogDest.id}` : ', NOT in GO TRENDS catalog'})`
    );
  }
  lines.push(`Active Season Filter: ${season}`);
  lines.push(
    `CRITICAL LOCATION RULE: Always treat the Authoritative Active Dashboard Location above as the user's selected destination ("this location", "my selected destination", "here"). NEVER substitute Kyoto or any other catalog city when an external location is active.`
  );
  lines.push(``);
  lines.push(`=== DATA CLASSIFICATION & PROVENANCE BOUNDARIES ===`);
  lines.push(`1. OBSERVED DATA: Open-Meteo current observations & 7-day forecast when fetched; Google Trends (SerpApi) ONLY when marked LIVE/CACHED below.`);
  lines.push(`2. HISTORICAL DATA: Open-Meteo Archive API (same 30-day window 1 year prior) when fetched; prior Google Trends timeline slice ONLY when marked LIVE below.`);
  lines.push(`3. MODELLED ESTIMATES: Explainable Trend Score (catalog hubs only), Weather Suitability rule-based score, seasonal monthly demand index curve (catalog hubs only), illustrative ADR index (catalog hubs only), and catalog event surge multipliers.`);
  lines.push(`4. UNAVAILABLE DATA: Live Google Trends (unless SerpApi returned live data below), live tourist arrivals, live hotel occupancy/ADR feeds, live flight booking demand/prices, real-time footfall counters, visa/safety alerts, and GO TRENDS catalog demand/rankings/events for locations outside the 12-destination catalog.`);
  lines.push(``);

  // Authoritative External Active Location Block
  if (isExternalActive && authoritativeActive) {
    const extLabel = formatLocationLabel(authoritativeActive);
    const extSuitability = computeOutdoorSuitabilityForExternal(externalActiveWeather);
    const extEvents = filterEventsForActiveLocation(TOURISM_EVENTS, authoritativeActive);

    if (activeIndiaDest) {
      lines.push(`=== VERIFIED INDIA DESTINATION RECORD ===`);
      lines.push(`- Name: ${activeIndiaDest.name}`);
      lines.push(`- State / UT: ${activeIndiaDest.state} (${activeIndiaDest.stateCode})${activeIndiaDest.district ? ` | District: ${activeIndiaDest.district}` : ''}`);
      lines.push(`- Coordinates: ${activeIndiaDest.latitude}, ${activeIndiaDest.longitude}`);
      lines.push(`- Categories: ${activeIndiaDest.category.join(', ')}`);
      lines.push(`- Tourism Types: ${activeIndiaDest.tourismType.join(', ')}`);
      if (activeIndiaDest.bestSeason) lines.push(`- Best Season (Registry): ${activeIndiaDest.bestSeason}`);
      if (activeIndiaDest.popularActivities?.length) {
        lines.push(`- Popular Activities (Registry): ${activeIndiaDest.popularActivities.join(', ')}`);
      }
      lines.push(`- Description (Registry): ${activeIndiaDest.description}`);
      lines.push(`- Verification Status: ${activeIndiaDest.isVerified ? 'VERIFIED' : 'UNVERIFIED'} | Data Source: ${activeIndiaDest.dataSource}`);
      lines.push(`- NOTE: Static India registry metadata describes destination profile only. It does NOT provide live tourist arrivals, hotel occupancy, ADR, or Google Trends metrics unless marked LIVE below.`);
      lines.push(``);
    }

    lines.push(`=== ACTIVE EXTERNAL LOCATION DATA (NOT IN 12-HUB GLOBAL CATALOG) ===`);
    lines.push(`\n## ${extLabel}`);
    lines.push(`- Coordinates: ${authoritativeActive.latitude}, ${authoritativeActive.longitude}`);
    lines.push(
      `- GO TRENDS 12-Hub Catalog Status: NOT IN 12-HUB PORTFOLIO CATALOG. Portfolio rank, static search benchmark, historical visitor index, and illustrative ADR/demand curve are UNAVAILABLE. Do NOT borrow or imply metrics from any catalog destination.`
    );

    if (externalActiveWeather) {
      lines.push(
        `- [OBSERVED WEATHER via Open-Meteo | ${externalActiveWeather.isCached ? 'CACHED' : 'LIVE'} | observed ${externalActiveWeather.current.observedAt} local time (${externalActiveWeather.timezone || 'local'}) | fetched ${externalActiveWeather.fetchedAt}]: ` +
          `${externalActiveWeather.current.temperatureC}°C (feels like ${externalActiveWeather.current.apparentTemperatureC}°C), ${externalActiveWeather.current.weatherCondition}, Humidity ${externalActiveWeather.current.relativeHumidityPct}%, Precipitation ${externalActiveWeather.current.precipitationMm}mm, Wind ${externalActiveWeather.current.windSpeedKmh} km/h, Cloud Cover ${externalActiveWeather.current.cloudCoverPct}%`
      );
      lines.push(
        `- [FORECAST 7-DAY via Open-Meteo]: ${externalActiveWeather.next7Days
          .map(
            (day) =>
              `${day.date}: ${day.tempMinC}–${day.tempMaxC}°C, ${day.condition}, rain ${day.precipitationSumMm}mm (${day.precipitationProbMaxPct}%), wind ${day.windSpeedMaxKmh}km/h`
          )
          .join(' | ')}`
      );
    } else {
      lines.push(`- [OBSERVED WEATHER via Open-Meteo]: UNAVAILABLE (API failed or timed out).`);
    }

    if (externalActiveHist) {
      lines.push(
        `- [HISTORICAL WEATHER via Open-Meteo Archive | ${externalActiveHist.isCached ? 'CACHED' : 'RECORDED'} | ${externalActiveHist.periodStart} to ${externalActiveHist.periodEnd}, ${externalActiveHist.daysSampled} days]: ` +
          `Avg Daily Max ${externalActiveHist.avgDailyMaxTempC}°C, Avg Daily Min ${externalActiveHist.avgDailyMinTempC}°C, Total Precipitation ${externalActiveHist.totalPrecipitationMm}mm`
      );
    } else {
      lines.push(`- [HISTORICAL WEATHER via Open-Meteo Archive]: UNAVAILABLE.`);
    }

    lines.push(
      `- [MODELLED] Outdoor Weather Suitability Score: ${
        extSuitability.score !== null ? `${extSuitability.score}/100 (${extSuitability.verdict})` : 'UNAVAILABLE'
      } — ${extSuitability.basis}`
    );

    if (externalActiveTrends?.isLiveData) {
      lines.push(
        `- [OBSERVED/HISTORICAL GOOGLE TRENDS via ${externalActiveTrends.provider} | ${externalActiveTrends.isCached ? 'CACHED' : 'LIVE'} | retrieved ${externalActiveTrends.retrievedAt} | keyword "${externalActiveTrends.keyword}" | timeframe ${externalActiveTrends.timeframe}]: ` +
          `Latest normalized score=${externalActiveTrends.currentScore}/100, Earlier-period mean=${externalActiveTrends.historicalAverage}/100, Recent-vs-earlier delta=${
            externalActiveTrends.changePercent !== null
              ? `${externalActiveTrends.changePercent > 0 ? '+' : ''}${externalActiveTrends.changePercent}%`
              : 'N/A'
          }`
      );
    } else {
      lines.push(
        `- [LIVE GOOGLE TRENDS]: UNAVAILABLE (${externalActiveTrends?.reason || 'Location-specific data currently unavailable.'})`
      );
    }

    if (extEvents.events.length > 0) {
      lines.push(
        `- [CATALOG EVENTS (${extEvents.scope.toUpperCase()} MATCH ONLY)]: ${extEvents.events
          .map(
            (e) =>
              `${e.name} in ${e.destinationName}, ${e.country} (${e.startDate}–${e.endDate}, ${e.category}, modelled multiplier ${e.surgeMultiplier}x, catalog attendee est. ${e.attendeeProjection})`
          )
          .join(' | ')}`
      );
    } else {
      lines.push(`- [CATALOG EVENTS]: None listed in the GO TRENDS event calendar for ${extLabel}.`);
    }
    lines.push(``);
  }

  // Focused Catalog Destination Data (only when catalog active or explicitly requested/compared in prompt)
  if (targetDestinations.length > 0) {
    lines.push(`=== FOCUSED CATALOG DESTINATION DATA (${targetDestinations.length}) ===`);
    for (const d of targetDestinations) {
      const live = weatherById.get(d.id) ?? null;
      const hist = histById.get(d.id) ?? null;
      const trends = trendsById.get(d.id) ?? null;
      const score = computeTrendBreakdown(d, season, live, trends);
      const events: TourismEvent[] = TOURISM_EVENTS.filter((e) => e.destinationId === d.id);
      const model = computeSeasonalModelSummary(d);

      lines.push(`\n## ${d.name}, ${d.state}, ${d.country} (Catalog Rank #${d.rank})`);
      lines.push(`- Category: ${d.primaryCategory} | Catalog Trending Flag: ${d.isTrending ? 'Yes' : 'No'} | Best Season: ${d.bestSeason}`);
      lines.push(`- Coordinates: ${d.latitude}, ${d.longitude}`);
      lines.push(`- Key Attractions (Catalog): ${d.nearbyAttractions.join(', ')}`);
      lines.push(`- Catalog Seasonal Suitability Indices (0-100, static): Spring=${d.seasonalSuitability.Spring}, Summer=${d.seasonalSuitability.Summer}, Monsoon=${d.seasonalSuitability.Monsoon}, Autumn=${d.seasonalSuitability.Autumn}, Winter=${d.seasonalSuitability.Winter}`);
      lines.push(`- [STATIC CATALOG BENCHMARK - NOT LIVE GOOGLE TRENDS]: Search Benchmark Index=${d.searchInterestIndex}/100, Catalog Growth Label=${d.searchGrowthYoY}, Catalog Historical Index=${d.historicalVisitorIndex}/100`);

      if (trends?.isLiveData) {
        lines.push(`- [OBSERVED/HISTORICAL GOOGLE TRENDS via ${trends.provider} | ${trends.isCached ? 'CACHED' : 'LIVE'} | retrieved ${trends.retrievedAt} | keyword "${trends.keyword}" | timeframe ${trends.timeframe}]: Latest normalized score=${trends.currentScore}/100, Earlier-period mean=${trends.historicalAverage}/100, Recent-vs-earlier delta=${trends.changePercent !== null ? `${trends.changePercent > 0 ? '+' : ''}${trends.changePercent}%` : 'N/A'}`);
      } else {
        lines.push(`- [LIVE GOOGLE TRENDS]: UNAVAILABLE (${trends?.reason || 'Not retrieved for this destination'}). Do NOT present catalog search benchmarks as live Google Trends.`);
      }

      if (live) {
        lines.push(`- [OBSERVED WEATHER via Open-Meteo | ${live.isCached ? 'CACHED' : 'LIVE'} | observed ${live.current.observedAt} local time (${live.timezone || 'local'}) | fetched ${live.fetchedAt}]: ${live.current.temperatureC}°C (feels like ${live.current.apparentTemperatureC}°C), ${live.current.weatherCondition}, Humidity ${live.current.relativeHumidityPct}%, Precipitation ${live.current.precipitationMm}mm, Wind ${live.current.windSpeedKmh} km/h, Cloud Cover ${live.current.cloudCoverPct}%`);
        lines.push(`- [FORECAST 7-DAY via Open-Meteo]: ${live.next7Days.map((day) => `${day.date}: ${day.tempMinC}–${day.tempMaxC}°C, ${day.condition}, rain ${day.precipitationSumMm}mm (${day.precipitationProbMaxPct}%), wind ${day.windSpeedMaxKmh}km/h`).join(' | ')}`);
      } else {
        lines.push(`- [OBSERVED WEATHER via Open-Meteo]: UNAVAILABLE (API failed or timed out).`);
      }

      if (hist) {
        lines.push(`- [HISTORICAL WEATHER via Open-Meteo Archive | ${hist.isCached ? 'CACHED' : 'RECORDED'} | ${hist.periodStart} to ${hist.periodEnd}, ${hist.daysSampled} days]: Avg Daily Max ${hist.avgDailyMaxTempC}°C, Avg Daily Min ${hist.avgDailyMinTempC}°C, Total Precipitation ${hist.totalPrecipitationMm}mm`);
      } else {
        lines.push(`- [HISTORICAL WEATHER via Open-Meteo Archive]: UNAVAILABLE.`);
      }

      lines.push(`- [MODELLED] Explainable Trend Score (${season}): ${score.finalTrendScore}/100 | Basis: ${score.scoreBasisNote}`);
      lines.push(`  Contributions: Search=${score.searchInterestContribution}, Weather=${score.weatherContribution !== null ? score.weatherContribution : 'UNAVAILABLE (renormalized)'}, Season=${score.seasonalContribution}, Historical=${score.historicalContribution}, Event=${score.eventContribution}`);
      lines.push(`- [MODELLED] Weather Suitability Score: ${score.weatherSuitabilityScore !== null ? `${score.weatherSuitabilityScore}/100 (${score.weatherSuitabilityVerdict})` : 'UNAVAILABLE'} — ${score.weatherBasis}`);

      if (events.length > 0) {
        lines.push(`- [CATALOG EVENTS]: ${events.map((e) => `${e.name} (${e.startDate}–${e.endDate}, ${e.category}, modelled multiplier ${e.surgeMultiplier}x / +${Math.round((e.surgeMultiplier - 1) * 100)}%, catalog attendee estimate ${e.attendeeProjection}, status: ${e.status})`).join(' | ')}`);
      } else {
        lines.push(`- [CATALOG EVENTS]: None listed in the GO TRENDS event calendar for this destination.`);
      }

      if (isForecastQuery || !isWeatherQuery) {
        lines.push(`- [ILLUSTRATIVE MODEL] Seasonal Curve: ${model.methodology}`);
        lines.push(`  Peak month: ${model.peakMonth} (baseline idx ${model.peakBaselineIndex}, modelled demand idx ${model.peakModelledDemandIndex}, illustrative ADR idx ${model.peakIllustrativeAdrIndex}); Low month: ${model.lowMonth} (modelled demand idx ${model.lowModelledDemandIndex})`);
      }
    }
  }

  // Optional separate location explicitly mentioned in the prompt (e.g. "Compare with Tokyo")
  if (promptPlaceCandidate) {
    lines.push(``);
    lines.push(`=== ADDITIONAL LOCATION MENTIONED IN PROMPT ===`);
    if (otherMentionedGeo) {
      lines.push(`Resolved via Open-Meteo Geocoding: ${otherMentionedGeo.name}${otherMentionedGeo.admin1 ? `, ${otherMentionedGeo.admin1}` : ''}, ${otherMentionedGeo.country} (${otherMentionedGeo.latitude}, ${otherMentionedGeo.longitude})`);
      lines.push(`GO TRENDS Catalog Status: NOT in the 12-destination catalog. Demand scores, search benchmarks, rankings, and events are UNAVAILABLE.`);
      if (otherMentionedWeather) {
        lines.push(`[OBSERVED WEATHER via Open-Meteo | ${otherMentionedWeather.isCached ? 'CACHED' : 'LIVE'} | observed ${otherMentionedWeather.current.observedAt} local time (${otherMentionedWeather.timezone || 'local'})]: ${otherMentionedWeather.current.temperatureC}°C (feels like ${otherMentionedWeather.current.apparentTemperatureC}°C), ${otherMentionedWeather.current.weatherCondition}, Humidity ${otherMentionedWeather.current.relativeHumidityPct}%, Precip ${otherMentionedWeather.current.precipitationMm}mm, Wind ${otherMentionedWeather.current.windSpeedKmh} km/h`);
        lines.push(`[FORECAST 7-DAY via Open-Meteo]: ${otherMentionedWeather.next7Days.map((d) => `${d.date}: ${d.tempMinC}–${d.tempMaxC}°C ${d.condition} (${d.precipitationProbMaxPct}% rain)`).join(' | ')}`);
      } else {
        lines.push(`[OBSERVED WEATHER via Open-Meteo]: UNAVAILABLE.`);
      }
    } else {
      lines.push(`Location "${promptPlaceCandidate}" could not be resolved in the GO TRENDS catalog or Open-Meteo Geocoding.`);
    }
  }

  if (isGlobalQuery || (!isExternalActive && targetDestinations.length === 0) || isEventQuery) {
    lines.push(``);
    lines.push(`=== FULL GO TRENDS CATALOG (12 STATIC ENTRIES - NOT LIVE GOOGLE TRENDS) ===`);
    for (const d of DESTINATION_CATALOG) {
      lines.push(
        `#${d.rank} ${d.name} (${d.country}) | Cat: ${d.primaryCategory} | Trending: ${d.isTrending ? 'Yes' : 'No'} | Best: ${d.bestSeason} | CatalogSearchIdx: ${d.searchInterestIndex} (${d.searchGrowthYoY}) | CatalogHistIdx: ${d.historicalVisitorIndex} | Fit(Sp/Su/Mo/Au/Wi): ${d.seasonalSuitability.Spring}/${d.seasonalSuitability.Summer}/${d.seasonalSuitability.Monsoon}/${d.seasonalSuitability.Autumn}/${d.seasonalSuitability.Winter}`
      );
    }
    lines.push(``);
    lines.push(`=== FULL CATALOG EVENTS CALENDAR (7 ENTRIES) ===`);
    for (const ev of TOURISM_EVENTS) {
      lines.push(
        `- ${ev.name} | ${ev.destinationName}, ${ev.country} | ${ev.startDate}–${ev.endDate} | ${ev.category} | Modelled multiplier: +${Math.round((ev.surgeMultiplier - 1) * 100)}% (${ev.surgeMultiplier}x) | Catalog attendee est.: ${ev.attendeeProjection} | ${ev.status}`
      );
    }
  }

  const groundedDestinations = [
    ...(isExternalActive && authoritativeActive ? [formatLocationLabel(authoritativeActive)] : []),
    ...targetDestinations.map((d) => d.name),
  ];

  return {
    contextText: lines.join('\n'),
    sources,
    groundedDestinations,
    season,
    retrievedAt,
  };
}
