import { DestinationCategory, DestinationEntity, TourismSeason } from './destinationService';
import { DestinationWeatherData } from './weatherService';
import { TOURISM_EVENTS } from './eventService';

export interface WeatherSuitabilityBreakdown {
  score: number | null; // 0 - 100, null when live weather is unavailable
  verdict: 'Optimal' | 'Favorable' | 'Moderate' | 'Adverse' | 'Unavailable';
  categoryEvaluated: DestinationCategory | 'General Outdoor';
  tempScore: number | null;
  precipitationScore: number | null;
  windScore: number | null;
  cloudScore: number | null;
  explanation: string;
  isBasedOnLiveWeather: boolean;
}

export interface ExplainableTrendScore {
  finalTrendScore: number; // 0 - 100 illustrative composite index
  isWeatherIncluded: boolean;
  searchInterestFactor: {
    measuredValue: number; // 0 - 100
    weight: number; // 30%
    contribution: number;
    description: string;
    isLiveData: boolean;
  };
  weatherSuitabilityFactor: {
    calculatedIndex: number | null; // 0 - 100 or null when unavailable
    weight: number; // 25%
    contribution: number | null;
    description: string;
  };
  seasonalDemandFactor: {
    modelPrediction: number; // 0 - 100
    weight: number; // 20%
    contribution: number;
    description: string;
  };
  historicalPatternFactor: {
    measuredBenchmark: number; // 0 - 100
    weight: number; // 15%
    contribution: number;
    description: string;
  };
  eventImpactFactor: {
    eventSurgeFactor: number; // 0 - 100
    weight: number; // 10%
    contribution: number;
    description: string;
  };
  dataAttribution: {
    isRealWeather: boolean;
    weatherSource: string;
    trendsSource: string;
    modelNotes: string;
  };
}

/**
 * Calculates a rule-based Weather Suitability Index using real Open-Meteo current observations.
 * Returns score: null / verdict: 'Unavailable' when live weather data is missing.
 */
export function calculateWeatherSuitability(
  category: DestinationCategory | 'General Outdoor',
  weather: DestinationWeatherData | null
): WeatherSuitabilityBreakdown {
  if (!weather || !weather.isRealData || !weather.current) {
    return {
      score: null,
      verdict: 'Unavailable',
      categoryEvaluated: category,
      tempScore: null,
      precipitationScore: null,
      windScore: null,
      cloudScore: null,
      explanation: weather?.error || 'Live Open-Meteo weather unavailable.',
      isBasedOnLiveWeather: false,
    };
  }

  const { temperature, precipitation, windSpeed, cloudCover } = weather.current;

  let tempScore = 80;
  let precipScore = 80;
  let windScore = 80;
  let cloudScore = 80;
  let explanation = '';

  switch (category) {
    case 'Beaches': {
      if (temperature >= 24 && temperature <= 32) tempScore = 98;
      else if (temperature >= 20 && temperature < 24) tempScore = 80;
      else if (temperature > 32 && temperature <= 36) tempScore = 82;
      else tempScore = Math.max(30, 70 - Math.abs(temperature - 28) * 3);

      precipScore = precipitation === 0 ? 100 : precipitation < 2 ? 65 : 25;
      windScore = windSpeed <= 20 ? 95 : windSpeed <= 35 ? 70 : 40;
      cloudScore = cloudCover <= 25 ? 98 : cloudCover <= 60 ? 80 : 50;

      explanation = `Beach rule index: ${temperature}°C, ${precipitation}mm precip, ${cloudCover}% cloud cover.`;
      break;
    }

    case 'Hill Stations': {
      if (temperature >= 14 && temperature <= 22) tempScore = 96;
      else if (temperature >= 8 && temperature < 14) tempScore = 85;
      else if (temperature >= 23 && temperature <= 27) tempScore = 78;
      else tempScore = 50;

      precipScore = precipitation === 0 ? 98 : precipitation < 5 ? 75 : 30;
      windScore = windSpeed <= 18 ? 95 : 65;
      cloudScore = cloudCover <= 50 ? 90 : 75;

      explanation = `Hill station rule index: ${temperature}°C, ${precipitation}mm precip, ${windSpeed} km/h wind.`;
      break;
    }

    case 'Wildlife': {
      tempScore = temperature >= 18 && temperature <= 30 ? 94 : 70;
      precipScore = precipitation === 0 ? 98 : precipitation < 3 ? 70 : 35;
      windScore = windSpeed <= 25 ? 90 : 65;
      cloudScore = cloudCover <= 40 ? 95 : 75;

      explanation = `Wildlife rule index: ${temperature}°C, ${precipitation}mm precip, ${cloudCover}% cloud cover.`;
      break;
    }

    case 'Adventure Tourism': {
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

      explanation = `Adventure rule index: ${temperature}°C, ${windSpeed} km/h wind, ${precipitation}mm precip.`;
      break;
    }

    default: {
      if (temperature >= 15 && temperature <= 25) tempScore = 96;
      else if (temperature >= 10 && temperature < 15) tempScore = 84;
      else if (temperature > 25 && temperature <= 30) tempScore = 82;
      else tempScore = 60;

      precipScore = precipitation === 0 ? 98 : precipitation < 2 ? 72 : 35;
      windScore = windSpeed <= 25 ? 92 : 68;
      cloudScore = cloudCover <= 60 ? 92 : 78;

      explanation = `Outdoor comfort rule index: ${temperature}°C, ${precipitation}mm precip.`;
      break;
    }
  }

  const compositeScore = Math.round(
    tempScore * 0.35 + precipScore * 0.35 + windScore * 0.15 + cloudScore * 0.15
  );

  const verdict: 'Optimal' | 'Favorable' | 'Moderate' | 'Adverse' =
    compositeScore >= 90
      ? 'Optimal'
      : compositeScore >= 75
      ? 'Favorable'
      : compositeScore >= 60
      ? 'Moderate'
      : 'Adverse';

  return {
    score: compositeScore,
    verdict,
    categoryEvaluated: category,
    tempScore,
    precipitationScore: precipScore,
    windScore,
    cloudScore,
    explanation,
    isBasedOnLiveWeather: true,
  };
}

/**
 * Computes an illustrative multi-factor Tourism Trend Score (0-100).
 * Renormalizes over available non-weather inputs if live weather is unavailable.
 */
export function computeExplainableTrendScore(
  destination: DestinationEntity,
  currentSeason: TourismSeason,
  weather: DestinationWeatherData | null,
  liveSearchIndex?: number | null
): ExplainableTrendScore {
  const weatherSuitability = calculateWeatherSuitability(destination.primaryCategory, weather);
  const hasLiveSearch = typeof liveSearchIndex === 'number' && Number.isFinite(liveSearchIndex);
  const searchVal = hasLiveSearch ? Math.round(liveSearchIndex) : destination.searchInterestIndex;

  const searchContrib = searchVal * 0.3;
  const weatherContrib =
    weatherSuitability.score !== null ? weatherSuitability.score * 0.25 : null;
  const seasonVal = destination.seasonalSuitability[currentSeason] || 80;
  const seasonContrib = seasonVal * 0.2;
  const histVal = destination.historicalVisitorIndex;
  const histContrib = histVal * 0.15;

  const matchingEvents = TOURISM_EVENTS.filter((e) => e.destinationId === destination.id);
  const eventMultiplier = matchingEvents.length > 0 ? matchingEvents[0].surgeMultiplier : 1.0;
  const eventVal = Math.min(100, Math.round(eventMultiplier * 60));
  const eventContrib = eventVal * 0.1;

  const rawTotal =
    weatherContrib !== null
      ? searchContrib + weatherContrib + seasonContrib + histContrib + eventContrib
      : (searchContrib + seasonContrib + histContrib + eventContrib) / 0.75;

  return {
    finalTrendScore: Math.min(100, Math.max(0, Math.round(rawTotal))),
    isWeatherIncluded: weatherContrib !== null,
    searchInterestFactor: {
      measuredValue: searchVal,
      weight: 30,
      contribution: Number(searchContrib.toFixed(1)),
      description: hasLiveSearch
        ? 'Live Google Trends (SerpApi) normalized 0–100 score'
        : `Static catalog search benchmark (${destination.searchGrowthYoY} catalog label — not live Google Trends)`,
      isLiveData: hasLiveSearch,
    },
    weatherSuitabilityFactor: {
      calculatedIndex: weatherSuitability.score,
      weight: 25,
      contribution: weatherContrib !== null ? Number(weatherContrib.toFixed(1)) : null,
      description:
        weatherSuitability.score !== null
          ? `${weatherSuitability.verdict} (${weatherSuitability.score}/100) via ${weather?.isCached ? 'cached' : 'live'} Open-Meteo`
          : 'Unavailable (live Open-Meteo weather missing; score renormalized)',
    },
    seasonalDemandFactor: {
      modelPrediction: seasonVal,
      weight: 20,
      contribution: Number(seasonContrib.toFixed(1)),
      description: `Catalog seasonal suitability index for ${currentSeason} (${seasonVal}/100)`,
    },
    historicalPatternFactor: {
      measuredBenchmark: histVal,
      weight: 15,
      contribution: Number(histContrib.toFixed(1)),
      description: `Static catalog historical index (${histVal}/100)`,
    },
    eventImpactFactor: {
      eventSurgeFactor: eventVal,
      weight: 10,
      contribution: Number(eventContrib.toFixed(1)),
      description:
        matchingEvents.length > 0
          ? `${matchingEvents[0].name} (+${Math.round((matchingEvents[0].surgeMultiplier - 1) * 100)}% modelled multiplier)`
          : 'No catalog event listed (baseline 1.0x)',
    },
    dataAttribution: {
      isRealWeather: weather?.isRealData ?? false,
      weatherSource: weather?.isRealData
        ? `Open-Meteo API (${weather.isCached ? 'cached' : 'live'})`
        : 'Unavailable',
      trendsSource: hasLiveSearch
        ? 'Google Trends via SerpApi (live)'
        : 'GO TRENDS destination catalog (static benchmark)',
      modelNotes:
        'Illustrative rule-based weighted index (not a statistically validated forecast).',
    },
  };
}
