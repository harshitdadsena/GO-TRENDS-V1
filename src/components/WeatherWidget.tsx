import React, { useState, useEffect } from 'react';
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
  ArrowUpRight,
  Sparkles,
  History,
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

  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);

    Promise.all([
      fetchOpenMeteoWeather(destination.id, destination.latitude, destination.longitude),
      fetchHistoricalWeatherComparison(destination.id, destination.latitude, destination.longitude),
    ]).then(([w, h]) => {
      if (!isCancelled) {
        setWeatherData(w);
        setHistComparison(h);
        setIsLoading(false);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [destination]);

  const suitability = calculateWeatherSuitability(destination.primaryCategory, weatherData);

  const renderWeatherIcon = (condition: string, className = 'w-5 h-5') => {
    const c = condition.toLowerCase();
    if (c.includes('sunny') || c.includes('clear')) {
      return <Sun className={`${className} text-[#C7F36B]`} />;
    }
    if (c.includes('rain') || c.includes('drizzle')) {
      return <CloudRain className={`${className} text-[#B69AE8]`} />;
    }
    if (c.includes('snow')) {
      return <Snowflake className={`${className} text-white`} />;
    }
    if (c.includes('cloud') || c.includes('overcast')) {
      return <Cloud className={`${className} text-[#B69AE8]`} />;
    }
    return <CloudSun className={`${className} text-[#C7F36B]`} />;
  };

  return (
    <div className="rounded-2xl plum-card p-5 shadow-xl flex flex-col justify-between h-full">
      <div>
        {/* Header with destination switcher */}
        <div className="flex items-center justify-between pb-3 border-b border-[rgba(182,154,232,0.18)]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#B69AE8]">
              <CloudSun className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                Open-Meteo Weather Intel
              </h3>
              <p className="text-[11px] text-[#8E87A2]">
                {weatherData?.isRealData ? 'Live Atmospheric Telemetry' : 'Demo Telemetry (Offline Mode)'}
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

        {/* Current Weather Main Display */}
        <div className="flex items-center justify-between py-4">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-bold font-mono tracking-tighter text-[#F3F1FA]">
                {weatherData?.current.temperature ?? 22}
              </span>
              <span className="text-xl font-bold text-[#B69AE8]">°C</span>
              <span className="text-xs text-[#8E87A2] ml-1">
                (Feels like {weatherData?.current.apparentTemperature ?? 22}°C)
              </span>
            </div>
            <p className="text-xs font-semibold text-[#C7F36B] mt-1 flex items-center gap-2">
              <span>{weatherData?.current.weatherCondition ?? 'Mainly Clear'}</span>
              <span className="text-[#8E87A2]">·</span>
              <span className="text-[#BCB5CE]">{destination.name}, {destination.country}</span>
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[#2B203D] border border-[rgba(182,154,232,0.2)] flex items-center justify-center shadow-inner">
            {renderWeatherIcon(weatherData?.current.weatherCondition || 'Clear', 'w-8 h-8')}
          </div>
        </div>

        {/* Weather Suitability Rating Pill */}
        <div className="p-2.5 rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.2)] flex items-center justify-between text-xs mb-3">
          <div>
            <span className="text-[#8E87A2] block text-[10px]">
              {destination.primaryCategory} Suitability
            </span>
            <span className="font-bold text-[#C7F36B] text-xs">
              {suitability.verdict} ({suitability.score} / 100)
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
              {weatherData?.current.relativeHumidity ?? 55}%
            </p>
          </div>
          <div className="p-2 rounded-lg bg-[#251D33]/60">
            <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
              <Wind className="w-3 h-3 text-[#C7F36B]" />
              Wind Speed
            </span>
            <p className="font-mono font-bold text-[#F3F1FA] mt-1">
              {weatherData?.current.windSpeed ?? 12} km/h
            </p>
          </div>
          <div className="p-2 rounded-lg bg-[#251D33]/60">
            <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
              <Cloud className="w-3 h-3 text-[#B69AE8]" />
              Cloud Cover
            </span>
            <p className="font-mono font-bold text-[#F3F1FA] mt-1">
              {weatherData?.current.cloudCover ?? 25}%
            </p>
          </div>
        </div>

        {/* Historical Past-Season Comparison (Archive API) */}
        {histComparison && (
          <div className="flex items-center justify-between text-[11px] text-[#8E87A2] mt-3 p-2 rounded-lg bg-[#21182F] border border-[rgba(182,154,232,0.15)]">
            <div className="flex items-center gap-1.5">
              <History className="w-3 h-3 text-[#B69AE8]" />
              <span>Historical 10-Yr Seasonal Mean:</span>
            </div>
            <span className="font-mono font-semibold text-[#B69AE8]">
              {histComparison.historicalAvgTemp}°C ({histComparison.tempAnomalyDelta > 0 ? `+${histComparison.tempAnomalyDelta}` : histComparison.tempAnomalyDelta}°C variance)
            </span>
          </div>
        )}
      </div>

      {/* 7-Day Forecast Micro Strip */}
      <div className="mt-3 pt-3 border-t border-[rgba(182,154,232,0.18)]">
        <div className="flex items-center justify-between text-[11px] text-[#8E87A2] mb-1.5">
          <span>7-Day Open-Meteo Forecast</span>
          <button
            onClick={() => onOpenCopilot(`Analyze upcoming 7-day weather suitability impact on tourist volume in ${destination.name}.`)}
            className="text-[10px] text-[#C7F36B] hover:underline flex items-center gap-1"
          >
            <Sparkles className="w-2.5 h-2.5" />
            Weather AI Audit
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {(weatherData?.daily || []).slice(0, 7).map((fc, i) => (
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
      </div>
    </div>
  );
};
