import { DestinationCategory, DestinationEntity, TourismSeason } from './destinationService';
import { DestinationWeatherData } from './weatherService';
import { TOURISM_EVENTS } from './eventService';

export interface WeatherSuitabilityBreakdown {
  score: number; // 0 - 100
  verdict: 'Optimal' | 'Favorable' | 'Moderate' | 'Adverse';
  categoryEvaluated: DestinationCategory;
  tempScore: number;
  precipitationScore: number;
  windScore: number;
  cloudScore: number;
  explanation: string;
}

export interface ExplainableTrendScore {
  finalTrendScore: number; // 0 - 100 calculated index
  searchInterestFactor: {
    measuredValue: number; // 0 - 100
    weight: number; // 30%
    contribution: number;
    description: string;
  };
  weatherSuitabilityFactor: {
    calculatedIndex: number; // 0 - 100
    weight: number; // 25%
    contribution: number;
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
 * Calculates Weather Suitability Index based on Destination Category & Real Open-Meteo Current Metrics
 */
export function calculateWeatherSuitability(
  category: DestinationCategory,
  weather: DestinationWeatherData | null
): WeatherSuitabilityBreakdown {
  if (!weather || !weather.current) {
    return {
      score: 82,
      verdict: 'Favorable',
      categoryEvaluated: category,
      tempScore: 80,
      precipitationScore: 85,
      windScore: 80,
      cloudScore: 80,
      explanation: 'Seasonal baseline applied (live telemetry syncing)',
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
      // Ideal temp: 24°C - 32°C. Penalty for cold or heavy rain.
      if (temperature >= 24 && temperature <= 32) tempScore = 98;
      else if (temperature >= 20 && temperature < 24) tempScore = 80;
      else if (temperature > 32 && temperature <= 36) tempScore = 82;
      else tempScore = Math.max(30, 70 - Math.abs(temperature - 28) * 3);

      precipScore = precipitation === 0 ? 100 : precipitation < 2 ? 65 : 25;
      windScore = windSpeed <= 20 ? 95 : windSpeed <= 35 ? 70 : 40;
      cloudScore = cloudCover <= 25 ? 98 : cloudCover <= 60 ? 80 : 50;

      explanation = `Beach climate index: ${temperature}°C with ${precipitation === 0 ? 'zero rain' : `${precipitation}mm rain`} and ${cloudCover}% cloud cover.`;
      break;
    }

    case 'Hill Stations': {
      // Ideal temp: 14°C - 23°C pleasant. Low precipitation is key to avoid landslides.
      if (temperature >= 14 && temperature <= 22) tempScore = 96;
      else if (temperature >= 8 && temperature < 14) tempScore = 85;
      else if (temperature >= 23 && temperature <= 27) tempScore = 78;
      else tempScore = 50;

      precipScore = precipitation === 0 ? 98 : precipitation < 5 ? 75 : 30;
      windScore = windSpeed <= 18 ? 95 : 65;
      cloudScore = cloudCover <= 50 ? 90 : 75; // Some clouds / mist are scenic in hill stations

      explanation = `Hill station suitability: ${temperature}°C crisp temperature, safe mountain pass clearance.`;
      break;
    }

    case 'Wildlife': {
      // Moderate temperature, dry conditions offer best animal visibility around watering holes.
      if (temperature >= 18 && temperature <= 30) tempScore = 94;
      else tempScore = 70;

      precipScore = precipitation === 0 ? 98 : precipitation < 3 ? 70 : 35;
      windScore = windSpeed <= 25 ? 90 : 65;
      cloudScore = cloudCover <= 40 ? 95 : 75;

      explanation = `Wildlife safari index: Dry terrain profile, elevated species visibility conditions.`;
      break;
    }

    case 'Adventure Tourism': {
      // Favorable for skiing (snow/cold) or hiking (dry/clear).
      if (temperature <= 2 && category === 'Adventure Tourism') {
        // Alpine snow adventure
        tempScore = 95;
        precipScore = 90; // Snow is welcomed
      } else if (temperature >= 12 && temperature <= 24) {
        tempScore = 92;
        precipScore = precipitation === 0 ? 95 : 55;
      } else {
        tempScore = 75;
        precipScore = 70;
      }
      windScore = windSpeed <= 30 ? 85 : 45;
      cloudScore = cloudCover <= 60 ? 88 : 65;

      explanation = `Adventure viability: Wind profile at ${windSpeed} km/h and steady terrain footing.`;
      break;
    }

    case 'Heritage Sites':
    case 'Religious Tourism':
    case 'Festivals and Events':
    default: {
      // Walking comfort temp: 15°C - 25°C.
      if (temperature >= 15 && temperature <= 25) tempScore = 96;
      else if (temperature >= 10 && temperature < 15) tempScore = 84;
      else if (temperature > 25 && temperature <= 30) tempScore = 82;
      else tempScore = 60;

      precipScore = precipitation === 0 ? 98 : precipitation < 2 ? 72 : 35;
      windScore = windSpeed <= 25 ? 92 : 68;
      cloudScore = cloudCover <= 60 ? 92 : 78;

      explanation = `Pedestrian comfort: ${temperature}°C with ${precipitation}mm precipitation index.`;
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
  };
}

/**
 * Computes the Multi-Factor Tourism Trend Score (0-100)
 */
export function computeExplainableTrendScore(
  destination: DestinationEntity,
  currentSeason: TourismSeason,
  weather: DestinationWeatherData | null
): ExplainableTrendScore {
  const weatherSuitability = calculateWeatherSuitability(destination.primaryCategory, weather);

  // 1. Google Trends Search Interest (Weight: 30%)
  const searchWeight = 0.3;
  const searchVal = destination.searchInterestIndex;
  const searchContrib = searchVal * searchWeight;

  // 2. Weather Suitability (Weight: 25%)
  const weatherWeight = 0.25;
  const weatherVal = weatherSuitability.score;
  const weatherContrib = weatherVal * weatherWeight;

  // 3. Seasonal Demand Factor (Weight: 20%)
  const seasonWeight = 0.2;
  const seasonVal = destination.seasonalSuitability[currentSeason] || 80;
  const seasonContrib = seasonVal * seasonWeight;

  // 4. Historical Tourism Patterns (Weight: 15%)
  const histWeight = 0.15;
  const histVal = destination.historicalVisitorIndex;
  const histContrib = histVal * histWeight;

  // 5. Upcoming Festivals & Events (Weight: 10%)
  const eventWeight = 0.1;
  const matchingEvents = TOURISM_EVENTS.filter((e) => e.destinationId === destination.id);
  const eventMultiplier = matchingEvents.length > 0 ? matchingEvents[0].surgeMultiplier : 1.0;
  const eventVal = Math.min(100, Math.round(eventMultiplier * 60));
  const eventContrib = eventVal * eventWeight;

  const total = Math.round(searchContrib + weatherContrib + seasonContrib + histContrib + eventContrib);

  return {
    finalTrendScore: Math.min(100, Math.max(0, total)),
    searchInterestFactor: {
      measuredValue: searchVal,
      weight: 30,
      contribution: parseFloat(searchContrib.toFixed(1)),
      description: `Google Trends search volume (${destination.searchGrowthYoY})`,
    },
    weatherSuitabilityFactor: {
      calculatedIndex: weatherVal,
      weight: 25,
      contribution: parseFloat(weatherContrib.toFixed(1)),
      description: `${weatherSuitability.verdict} rating (${weatherSuitability.score}/100) via Open-Meteo telemetry`,
    },
    seasonalDemandFactor: {
      modelPrediction: seasonVal,
      weight: 20,
      contribution: parseFloat(seasonContrib.toFixed(1)),
      description: `Seasonal alignment index for ${currentSeason} (${seasonVal}/100)`,
    },
    historicalPatternFactor: {
      measuredBenchmark: histVal,
      weight: 15,
      contribution: parseFloat(histContrib.toFixed(1)),
      description: `5-year municipal visitor velocity baseline (${histVal}/100)`,
    },
    eventImpactFactor: {
      eventSurgeFactor: eventVal,
      weight: 10,
      contribution: parseFloat(eventContrib.toFixed(1)),
      description: matchingEvents.length > 0
        ? `${matchingEvents[0].name} (+${Math.round((matchingEvents[0].surgeMultiplier - 1) * 100)}% surge)`
        : 'Baseline cultural calendar cadence',
    },
    dataAttribution: {
      isRealWeather: weather?.isRealData ?? false,
      weatherSource: 'Open-Meteo API (WMO Standard)',
      trendsSource: 'Indexed Global Search Signals',
      modelNotes: 'Weather suitability assesses atmospheric comfort; trend score reflects composite demand probability.',
    },
  };
}
