/**
 * Open-Meteo Weather API Integration Service
 * Docs: https://open-meteo.com/en/docs
 *
 * Strictly returns real observed/forecast data from Open-Meteo, or clearly
 * flagged unavailable status on failure. Never fabricates simulated weather.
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
  locationKey: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  source: 'Open-Meteo API';
  current: OpenMeteoCurrentWeather | null;
  daily: OpenMeteoDailyForecast[];
  isRealData: boolean;
  isCached: boolean;
  aborted?: boolean;
  fetchedAt: string;
  error?: string;
}

const weatherCache: Record<string, { data: DestinationWeatherData; timestamp: number }> = {};
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Maps WMO Weather Interpretation Codes to human-readable descriptions.
 */
export function interpretWmoCode(code: number): {
  condition: string;
  category: 'sunny' | 'cloudy' | 'rain' | 'snow' | 'storm';
} {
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
      return { condition: `WMO Code ${code}`, category: 'cloudy' };
  }
}

export function getWeatherCoordCacheKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
}

/**
 * Fetch current weather and 7-day forecast from Open-Meteo API by coordinates.
 * Supports AbortSignal for cancelling stale requests on rapid location switches.
 */
export async function fetchOpenMeteoWeather(
  locationId: string,
  latitude: number,
  longitude: number,
  forceRefresh = false,
  externalSignal?: AbortSignal
): Promise<DestinationWeatherData> {
  const coordKey = getWeatherCoordCacheKey(latitude, longitude);
  const now = Date.now();

  if (externalSignal?.aborted) {
    return {
      destinationId: locationId,
      locationKey: coordKey,
      latitude,
      longitude,
      source: 'Open-Meteo API',
      current: null,
      daily: [],
      isRealData: false,
      isCached: false,
      aborted: true,
      fetchedAt: new Date().toISOString(),
    };
  }

  if (
    !forceRefresh &&
    weatherCache[coordKey] &&
    now - weatherCache[coordKey].timestamp < CACHE_TTL_MS
  ) {
    return {
      ...weatherCache[coordKey].data,
      destinationId: locationId,
      locationKey: coordKey,
      isCached: true,
    };
  }

  const endpoint =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(latitude))}` +
    `&longitude=${encodeURIComponent(String(longitude))}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,cloud_cover,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset` +
    `&timezone=auto&forecast_days=7`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(endpoint, { signal: controller.signal });

    if (!res.ok) {
      throw new Error(`Open-Meteo returned HTTP ${res.status}`);
    }

    const json = await res.json();
    const current = json?.current;
    const daily = json?.daily;

    if (!current || typeof current.temperature_2m !== 'number') {
      throw new Error('Open-Meteo response was missing current temperature observations.');
    }

    const weatherCode = Number(current.weather_code ?? -1);
    const { condition } = interpretWmoCode(weatherCode);

    const parsedDaily: OpenMeteoDailyForecast[] = (Array.isArray(daily?.time) ? daily.time : []).map(
      (dateStr: string, idx: number) => {
        const code = Number(daily.weather_code?.[idx] ?? -1);
        return {
          date: dateStr,
          weatherCode: code,
          weatherCondition: interpretWmoCode(code).condition,
          tempMax: Math.round(daily.temperature_2m_max?.[idx] ?? 0),
          tempMin: Math.round(daily.temperature_2m_min?.[idx] ?? 0),
          precipitationSum: Number((daily.precipitation_sum?.[idx] ?? 0).toFixed(1)),
          precipitationProbability: Math.round(daily.precipitation_probability_max?.[idx] ?? 0),
          windSpeedMax: Math.round(daily.wind_speed_10m_max?.[idx] ?? 0),
          sunrise: daily.sunrise?.[idx] ?? '',
          sunset: daily.sunset?.[idx] ?? '',
        };
      }
    );

    const weatherData: DestinationWeatherData = {
      destinationId: locationId,
      locationKey: coordKey,
      latitude,
      longitude,
      timezone: typeof json.timezone === 'string' ? json.timezone : undefined,
      source: 'Open-Meteo API',
      current: {
        temperature: Math.round(current.temperature_2m),
        relativeHumidity: Math.round(current.relative_humidity_2m ?? 0),
        apparentTemperature: Math.round(current.apparent_temperature ?? current.temperature_2m),
        precipitation: Number((current.precipitation ?? 0).toFixed(1)),
        weatherCode,
        weatherCondition: condition,
        windSpeed: Math.round(current.wind_speed_10m ?? 0),
        cloudCover: Math.round(current.cloud_cover ?? 0),
        isDay: current.is_day === 1,
        time: typeof current.time === 'string' ? current.time : new Date().toISOString(),
      },
      daily: parsedDaily,
      isRealData: true,
      isCached: false,
      fetchedAt: new Date().toISOString(),
    };

    weatherCache[coordKey] = { data: weatherData, timestamp: now };
    return weatherData;
  } catch (error: any) {
    if (externalSignal?.aborted) {
      return {
        destinationId: locationId,
        locationKey: coordKey,
        latitude,
        longitude,
        source: 'Open-Meteo API',
        current: null,
        daily: [],
        isRealData: false,
        isCached: false,
        aborted: true,
        fetchedAt: new Date().toISOString(),
      };
    }

    const message =
      error?.name === 'AbortError'
        ? 'Open-Meteo request timed out.'
        : String(error?.message || 'Unable to retrieve live weather from Open-Meteo.');
    console.warn(`Open-Meteo weather unavailable for ${locationId} (${coordKey}):`, message);
    return {
      destinationId: locationId,
      locationKey: coordKey,
      latitude,
      longitude,
      source: 'Open-Meteo API',
      current: null,
      daily: [],
      isRealData: false,
      isCached: false,
      fetchedAt: new Date().toISOString(),
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
