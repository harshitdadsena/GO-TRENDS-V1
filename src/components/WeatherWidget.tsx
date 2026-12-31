import React, { useState, useEffect, useCallback } from 'react';
import { DestinationEntity } from '../services/destinationService';
import { DestinationWeatherData, fetchOpenMeteoWeather } from '../services/weatherService';
import { fetchHistoricalWeatherComparison, HistoricalWeatherComparison } from '../services/historicalWeatherService';
import { calculateWeatherSuitability } from '../services/trendsService';
import {
  CloudSun,
  Sun,
  CloudRain,
  Snowflake,
  Wind,
  Droplets,
  Cloud,
  Sparkles,
  History,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

interface WeatherWidgetProps {
  destination: DestinationEntity;
  allDestinations: DestinationEntity[];
  onSelectDestination: (dest: DestinationEntity) => void;
  onOpenCopilot: (prompt?: string) => void;
}

export const WeatherWidget: React.FC<WeatherWidgetProps> = ({
  destination,
  allDestinations,
  onSelectDestination,
  onOpenCopilot,
}) => {
  const [weatherData, setWeatherData] = useState<DestinationWeatherData | null>(null);
  const [histComparison, setHistComparison] = useState<HistoricalWeatherComparison | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadWeather = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);
    const [w, h] = await Promise.all([
      fetchOpenMeteoWeather(destination.id, destination.latitude, destination.longitude, forceRefresh),
      fetchHistoricalWeatherComparison(destination.id, destination.latitude, destination.longitude),
    ]);
    return { w, h };
  }, [destination.id, destination.latitude, destination.longitude]);

  useEffect(() => {
    let isCancelled = false;
    loadWeather(false).then(({ w, h }) => {
      if (!isCancelled) {
        setWeatherData(w);
        setHistComparison(h);
        setIsLoading(false);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [loadWeather]);

  const handleRetry = () => {
    loadWeather(true).then(({ w, h }) => {
      setWeatherData(w);
      setHistComparison(h);
      setIsLoading(false);
    });
  };

  const suitability = calculateWeatherSuitability(destination.primaryCategory, weatherData);
  const hasRealCurrent = Boolean(weatherData?.isRealData && weatherData.current);

  const renderWeatherIcon = (condition: string, className = 'w-5 h-5') => {
    const c = condition.toLowerCase();
    if (c.includes('sunny') || c.includes('clear')) {
      return <Sun className={`${className} text-[#C7F36B]`} />;
    }
    if (c.includes('rain') || c.includes('drizzle') || c.includes('storm')) {
      return <CloudRain className={`${className} text-[#B69AE8]`} />;
    }
    if (c.includes('snow')) {
      return <Snowflake className={`${className} text-white`} />;
    }
    if (c.includes('cloud') || c.includes('overcast') || c.includes('fog') || c.includes('mist')) {
      return <Cloud className={`${className} text-[#B69AE8]`} />;
    }
    return <CloudSun className={`${className} text-[#C7F36B]`} />;
  };

  return (
    <div className="rounded-2xl plum-card p-5 shadow-xl flex flex-col justify-between h-full">
      <div>
        {/* Header with destination switcher */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[rgba(182,154,232,0.18)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#B69AE8] shrink-0">
              <CloudSun className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                Open-Meteo Weather Intel
              </h3>
              <p className="text-[11px] text-[#8E87A2] truncate">
                {isLoading
                  ? 'Retrieving Open-Meteo observations...'
                  : hasRealCurrent
                  ? `${weatherData?.isCached ? 'Cached' : 'Live'} · Observed ${weatherData?.current?.time.replace('T', ' ')}${weatherData?.timezone ? ` (${weatherData.timezone})` : ''}`
                  : 'Open-Meteo unavailable'}
              </p>
            </div>
          </div>

          <select
            value={destination.id}
            onChange={(e) => {
              const found = allDestinations.find((d) => d.id === e.target.value);
              if (found) onSelectDestination(found);
            }}
            className="text-xs bg-[#251D33] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] rounded-lg px-2.5 py-1 outline-none focus:border-[#C7F36B]"
          >
            {allDestinations.map((d) => (
              <option key={d.id} value={d.id} className="bg-[#21182F]">
                {d.name} ({d.state})
              </option>
            ))}
          </select>
        </div>

        {/* Loading State */}
        {isLoading ? (
          <div className="py-10 text-center text-xs text-[#BCB5CE]">
            Fetching current conditions and 7-day forecast from Open-Meteo...
          </div>
        ) : !hasRealCurrent || !weatherData?.current ? (
          /* Honest Unavailable State (No fabricated weather) */
          <div className="my-5 p-4 rounded-xl bg-[#321B2E]/80 border border-amber-400/30 text-xs space-y-2.5">
            <div className="flex items-start gap-2 text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Live weather unavailable from Open-Meteo</p>
                <p className="text-[11px] text-amber-100/80 mt-0.5">
                  {weatherData?.error || 'Could not retrieve observations. Simulated weather is intentionally never shown as live data.'}
                </p>
              </div>
            </div>
            <button
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#251D33] border border-[rgba(182,154,232,0.3)] text-[#F3F1FA] hover:border-[#C7F36B] transition-colors text-[11px] font-semibold"
            >
              <RefreshCw className="w-3 h-3" />
              Retry Open-Meteo
            </button>
          </div>
        ) : (
          <>
            {/* Current Weather Main Display */}
            <div className="flex items-center justify-between py-4">
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold font-mono tracking-tighter text-[#F3F1FA]">
                    {weatherData.current.temperature}
                  </span>
                  <span className="text-xl font-bold text-[#B69AE8]">°C</span>
                  <span className="text-xs text-[#8E87A2] ml-1">
                    (Feels like {weatherData.current.apparentTemperature}°C)
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#C7F36B] mt-1 flex items-center gap-2">
                  <span>{weatherData.current.weatherCondition}</span>
                  <span className="text-[#8E87A2]">·</span>
                  <span className="text-[#BCB5CE]">{destination.name}, {destination.country}</span>
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#2B203D] border border-[rgba(182,154,232,0.2)] flex items-center justify-center shadow-inner">
                {renderWeatherIcon(weatherData.current.weatherCondition, 'w-8 h-8')}
              </div>
            </div>

            {/* Weather Suitability Rating (Rule-based Modelled Index from live observations) */}
            <div className="p-2.5 rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.2)] flex items-center justify-between gap-2 text-xs mb-3">
              <div>
                <span className="text-[#8E87A2] block text-[10px]">
                  {destination.primaryCategory} Suitability (Rule Index)
                </span>
                <span className="font-bold text-[#C7F36B] text-xs">
                  {suitability.score !== null ? `${suitability.verdict} (${suitability.score} / 100)` : 'Unavailable'}
                </span>
              </div>
              <span className="text-[11px] text-[#BCB5CE] max-w-[55%] text-right truncate">
                {suitability.explanation}
              </span>
            </div>

            {/* Atmospheric Metrics Strip */}
            <div className="grid grid-cols-3 gap-2 py-2 border-y border-[rgba(182,154,232,0.15)] text-xs">
              <div className="p-2 rounded-lg bg-[#251D33]/60">
                <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-[#B69AE8]" />
                  Humidity
                </span>
                <p className="font-mono font-bold text-[#F3F1FA] mt-1">
                  {weatherData.current.relativeHumidity}%
                </p>
              </div>
              <div className="p-2 rounded-lg bg-[#251D33]/60">
                <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
                  <Wind className="w-3 h-3 text-[#C7F36B]" />
                  Wind Speed
                </span>
                <p className="font-mono font-bold text-[#F3F1FA] mt-1">
                  {weatherData.current.windSpeed} km/h
                </p>
              </div>
              <div className="p-2 rounded-lg bg-[#251D33]/60">
                <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
                  <Cloud className="w-3 h-3 text-[#B69AE8]" />
                  Cloud Cover
                </span>
                <p className="font-mono font-bold text-[#F3F1FA] mt-1">
                  {weatherData.current.cloudCover}%
                </p>
              </div>
            </div>
          </>
        )}

        {/* Historical Archive Comparison (Real 1-Yr-Ago Open-Meteo Archive) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E87A2] mt-3 p-2 rounded-lg bg-[#21182F] border border-[rgba(182,154,232,0.15)]">
          <div className="flex items-center gap-1.5">
            <History className="w-3 h-3 text-[#B69AE8]" />
            <span>
              {histComparison?.isHistoricalRealData
                ? `Archive (${histComparison.periodStart} to ${histComparison.periodEnd})`
                : 'Prior-Year Open-Meteo Archive:'}
            </span>
          </div>
          {histComparison?.isHistoricalRealData && histComparison.historicalAvgMaxTemp !== null ? (
            <span className="font-mono font-semibold text-[#B69AE8]">
              Avg {histComparison.historicalAvgMinTemp}°–{histComparison.historicalAvgMaxTemp}°C · {histComparison.historicalRainfallSum}mm rain
            </span>
          ) : (
            <span className="font-mono text-amber-300/90">Unavailable</span>
          )}
        </div>
      </div>

      {/* 7-Day Forecast Micro Strip */}
      <div className="mt-3 pt-3 border-t border-[rgba(182,154,232,0.18)]">
        <div className="flex items-center justify-between text-[11px] text-[#8E87A2] mb-1.5">
          <span>
            7-Day Open-Meteo Forecast
            {weatherData?.fetchedAt && hasRealCurrent ? (
              <span className="ml-1.5 text-[10px] font-mono text-[#7D7593]">
                ({new Date(weatherData.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            ) : null}
          </span>
          <button
            onClick={() => onOpenCopilot(`Analyze the current live Open-Meteo weather and upcoming 7-day forecast suitability impact for ${destination.name}.`)}
            className="text-[10px] text-[#C7F36B] hover:underline flex items-center gap-1"
          >
            <Sparkles className="w-2.5 h-2.5" />
            Weather AI Audit
          </button>
        </div>
        {hasRealCurrent && weatherData?.daily.length ? (
          <div className="grid grid-cols-7 gap-1 text-center">
            {weatherData.daily.slice(0, 7).map((fc, i) => (
              <div key={i} className="p-1 rounded bg-[#251D33] border border-[rgba(182,154,232,0.1)]">
                <span className="text-[9px] text-[#8E87A2] font-mono block">
                  {fc.date.slice(5)}
                </span>
                <div className="flex justify-center my-0.5">
                  {renderWeatherIcon(fc.weatherCondition, 'w-3 h-3')}
                </div>
                <span className="font-mono text-[10px] font-bold text-[#C7F36B] block">
                  {fc.tempMax}°
                </span>
                <span className="font-mono text-[9px] text-[#8E87A2] block">
                  {fc.tempMin}°
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-[#8E87A2] py-2 text-center bg-[#251D33]/50 rounded-lg">
            7-day forecast unavailable.
          </div>
        )}
      </div>
    </div>
  );
};
