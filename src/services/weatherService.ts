/**
 * Open-Meteo Weather API Integration Service
 * Free, non-commercial and commercial open-source weather API
 * Docs: https://open-meteo.com/en/docs
 */

export interface OpenMeteoCurrentWeather {
  temperature: number;
  relativeHumidity: number;
  apparentTemperature: number;
  precipitation: number;
  weatherCode: number;
  weatherCondition: string;
  windSpeed: number;
  cloudCover: number;
  isDay: boolean;
  time: string;
}

export interface OpenMeteoDailyForecast {
  date: string;
  weatherCode: number;
  weatherCondition: string;
  tempMax: number;
  tempMin: number;
  precipitationSum: number;
  precipitationProbability: number;
  windSpeedMax: number;
  sunrise: string;
  sunset: string;
}

export interface DestinationWeatherData {
  destinationId: string;
  latitude: number;
  longitude: number;
  current: OpenMeteoCurrentWeather;
  daily: OpenMeteoDailyForecast[];
  isRealData: boolean;
  fetchedAt: string;
}

// In-memory cache to prevent redundant API calls
const weatherCache: Record<string, { data: DestinationWeatherData; timestamp: number }> = {};
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Maps WMO Weather Interpretation Codes to human readable descriptions
 */
export function interpretWmoCode(code: number): { condition: string; category: 'sunny' | 'cloudy' | 'rain' | 'snow' | 'storm' } {
  switch (code) {
    case 0:
      return { condition: 'Clear Sky', category: 'sunny' };
    case 1:
      return { condition: 'Mainly Clear', category: 'sunny' };
    case 2:
      return { condition: 'Partly Cloudy', category: 'cloudy' };
    case 3:
      return { condition: 'Overcast', category: 'cloudy' };
    case 45:
    case 48:
      return { condition: 'Fog / Mist', category: 'cloudy' };
    case 51:
    case 53:
    case 55:
      return { condition: 'Light Drizzle', category: 'rain' };
    case 61:
    case 63:
    case 65:
      return { condition: 'Rain Showers', category: 'rain' };
    case 71:
    case 73:
    case 75:
      return { condition: 'Snowfall', category: 'snow' };
    case 77:
      return { condition: 'Snow Grains', category: 'snow' };
    case 80:
    case 81:
    case 82:
      return { condition: 'Heavy Rain Showers', category: 'rain' };
    case 85:
    case 86:
      return { condition: 'Snow Showers', category: 'snow' };
    case 95:
    case 96:
    case 99:
      return { condition: 'Thunderstorm', category: 'storm' };
    default:
      return { condition: 'Clear / Pleasant', category: 'sunny' };
  }
}

/**
 * Fetch 7-day forecast from Open-Meteo API
 */
export async function fetchOpenMeteoWeather(
  destinationId: string,
  latitude: number,
  longitude: number
): Promise<DestinationWeatherData> {
  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const now = Date.now();

  if (weatherCache[cacheKey] && now - weatherCache[cacheKey].timestamp < CACHE_TTL_MS) {
    return weatherCache[cacheKey].data;
  }

  const endpoint = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,cloud_cover,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset&timezone=auto&forecast_days=7`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) {
      throw new Error(`Open-Meteo returned status ${res.status}`);
    }

    const json = await res.json();
    const current = json.current;
    const daily = json.daily;

    const weatherCode = current?.weather_code ?? 0;
    const { condition } = interpretWmoCode(weatherCode);

    const parsedDaily: OpenMeteoDailyForecast[] = (daily?.time || []).map((dateStr: string, idx: number) => {
      const code = daily.weather_code?.[idx] ?? 0;
      return {
        date: dateStr,
        weatherCode: code,
        weatherCondition: interpretWmoCode(code).condition,
        tempMax: Math.round(daily.temperature_2m_max?.[idx] ?? 20),
        tempMin: Math.round(daily.temperature_2m_min?.[idx] ?? 12),
        precipitationSum: daily.precipitation_sum?.[idx] ?? 0,
        precipitationProbability: daily.precipitation_probability_max?.[idx] ?? 0,
        windSpeedMax: Math.round(daily.wind_speed_10m_max?.[idx] ?? 10),
        sunrise: daily.sunrise?.[idx] ?? '',
        sunset: daily.sunset?.[idx] ?? '',
      };
    });

    const weatherData: DestinationWeatherData = {
      destinationId,
      latitude,
      longitude,
      current: {
        temperature: Math.round(current?.temperature_2m ?? 20),
        relativeHumidity: Math.round(current?.relative_humidity_2m ?? 55),
        apparentTemperature: Math.round(current?.apparent_temperature ?? 20),
        precipitation: current?.precipitation ?? 0,
        weatherCode,
        weatherCondition: condition,
        windSpeed: Math.round(current?.wind_speed_10m ?? 12),
        cloudCover: Math.round(current?.cloud_cover ?? 20),
        isDay: current?.is_day === 1,
        time: current?.time ?? new Date().toISOString(),
      },
      daily: parsedDaily,
      isRealData: true,
      fetchedAt: new Date().toISOString(),
    };

    weatherCache[cacheKey] = { data: weatherData, timestamp: now };
    return weatherData;
  } catch (error) {
    console.warn(`Failed to fetch Open-Meteo weather for ${destinationId}, utilizing fallback model:`, error);
    return getFallbackWeather(destinationId, latitude, longitude);
  }
}

/**
 * Fallback generator when network is disconnected or rate limited
 */
function getFallbackWeather(destinationId: string, latitude: number, longitude: number): DestinationWeatherData {
  const days = ['Today', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const baseTemp = Math.round(22 - Math.abs(latitude) * 0.2);

  const daily: OpenMeteoDailyForecast[] = days.map((day, i) => ({
    date: new Date(Date.now() + i * 86400000).toISOString().slice(0, 10),
    weatherCode: i % 3 === 0 ? 0 : 2,
    weatherCondition: i % 3 === 0 ? 'Clear Sky' : 'Partly Cloudy',
    tempMax: baseTemp + 4 + (i % 2),
    tempMin: baseTemp - 4 - (i % 2),
    precipitationSum: i % 4 === 0 ? 1.2 : 0,
    precipitationProbability: i % 4 === 0 ? 25 : 5,
    windSpeedMax: 14,
    sunrise: '06:15',
    sunset: '18:45',
  }));

  return {
    destinationId,
    latitude,
    longitude,
    current: {
      temperature: baseTemp,
      relativeHumidity: 58,
      apparentTemperature: baseTemp,
      precipitation: 0,
      weatherCode: 1,
      weatherCondition: 'Mainly Clear',
      windSpeed: 11,
      cloudCover: 25,
      isDay: true,
      time: new Date().toISOString(),
    },
    daily,
    isRealData: false,
    fetchedAt: new Date().toISOString(),
  };
}
