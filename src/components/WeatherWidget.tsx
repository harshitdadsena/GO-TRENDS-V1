import React, { useState, useEffect, useRef, useCallback } from 'react';
import { DestinationEntity } from '../services/destinationService';
import { DestinationWeatherData, fetchOpenMeteoWeather } from '../services/weatherService';
import {
  fetchHistoricalWeatherComparison,
  HistoricalWeatherComparison,
} from '../services/historicalWeatherService';
import { calculateWeatherSuitability } from '../services/trendsService';
import {
  ActiveLocation,
  formatActiveLocationLabel,
  getActiveLocationKey,
  locationFromCatalogDestination,
} from '../types/location';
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
  activeLocation: ActiveLocation;
  allDestinations: DestinationEntity[];
  onSelectLocation: (loc: ActiveLocation) => void;
  onOpenCopilot: (prompt?: string) => void;
  showSelector?: boolean;
}

export const WeatherWidget: React.FC<WeatherWidgetProps> = ({
  activeLocation,
  allDestinations,
  onSelectLocation,
  onOpenCopilot,
  showSelector = true,
}) => {
  const [weatherData, setWeatherData] = useState<DestinationWeatherData | null>(null);
  const [histComparison, setHistComparison] = useState<HistoricalWeatherComparison | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadedForKey, setLoadedForKey] = useState<string>('');

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  const locationKey = getActiveLocationKey(activeLocation);
  const locationLabel = formatActiveLocationLabel(activeLocation);
  const catalogMatch = activeLocation.catalogDestinationId
    ? allDestinations.find((d) => d.id === activeLocation.catalogDestinationId)
    : undefined;
  const suitabilityCategory = catalogMatch ? catalogMatch.primaryCategory : 'General Outdoor';

  const executeFetch = useCallback(
    (forceRefresh: boolean) => {
      abortRef.current?.abort();
      const requestId = ++requestIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      // Clear previous location data immediately so stale weather never shows under a new location name
      setIsLoading(true);
      setWeatherData(null);
      setHistComparison(null);

      const reqKey = locationKey;
      const locationId = activeLocation.catalogDestinationId || activeLocation.id || locationKey;

      Promise.all([
        fetchOpenMeteoWeather(
          locationId,
          activeLocation.latitude,
          activeLocation.longitude,
          forceRefresh,
          controller.signal
        ),
        fetchHistoricalWeatherComparison(
          locationId,
          activeLocation.latitude,
          activeLocation.longitude,
          controller.signal
        ),
      ]).then(([w, h]) => {
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current ||
          w.aborted ||
          h.aborted
        ) {
          return;
        }
        setWeatherData(w);
        setHistComparison(h);
        setLoadedForKey(reqKey);
        setIsLoading(false);
      });
    },
    [
      locationKey,
      activeLocation.catalogDestinationId,
      activeLocation.id,
      activeLocation.latitude,
      activeLocation.longitude,
    ]
  );

  useEffect(() => {
    executeFetch(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [executeFetch]);

  const handleRetry = () => {
    executeFetch(true);
  };

  // Extra safety guard: only render data confirmed to belong to the current locationKey
  const isDataFreshForLocation = loadedForKey === locationKey && !isLoading;
  const currentWeatherData = isDataFreshForLocation ? weatherData : null;
  const currentHistData = isDataFreshForLocation ? histComparison : null;

  const suitability = calculateWeatherSuitability(suitabilityCategory, currentWeatherData);
  const hasRealCurrent = Boolean(currentWeatherData?.isRealData && currentWeatherData.current);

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

  const selectValue = activeLocation.catalogDestinationId || '__external_active__';

  return (
    <div className="rounded-2xl plum-card p-5 shadow-xl flex flex-col justify-between h-full">
      <div>
        {/* Header with location switcher */}
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pb-3 border-b border-[rgba(182,154,232,0.18)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#B69AE8] shrink-0">
              <CloudSun className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                  Open-Meteo Weather Intel
                </h3>
                {!isLoading && hasRealCurrent && (
                  <span
                    className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                      currentWeatherData?.isCached
                        ? 'bg-sky-500/10 border-sky-400/30 text-sky-300'
                        : 'bg-[#C7F36B]/10 border-[#C7F36B]/30 text-[#C7F36B]'
                    }`}
                  >
                    {currentWeatherData?.isCached ? 'CACHED' : 'LIVE'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8E87A2] truncate">
                {isLoading
                  ? `Retrieving Open-Meteo for ${locationLabel}...`
                  : hasRealCurrent
                  ? `${currentWeatherData?.isCached ? 'Cached' : 'Live'} · Observed ${currentWeatherData?.current?.time.replace('T', ' ')}${currentWeatherData?.timezone ? ` (${currentWeatherData.timezone})` : ''}`
                  : `Open-Meteo unavailable for ${activeLocation.name}`}
              </p>
            </div>
          </div>

          {showSelector && (
            <select
              aria-label="Select weather location"
              value={selectValue}
              onChange={(e) => {
                if (e.target.value === '__external_active__') return;
                const found = allDestinations.find((d) => d.id === e.target.value);
                if (found) onSelectLocation(locationFromCatalogDestination(found));
              }}
              className="text-xs bg-[#251D33] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] rounded-lg px-2.5 py-1 outline-none focus:border-[#C7F36B] max-w-[200px]"
            >
              {!activeLocation.catalogDestinationId && (
                <option value="__external_active__" className="bg-[#21182F]">
                  {activeLocation.name} ({activeLocation.country || 'External'})
                </option>
              )}
              {allDestinations.map((d) => (
                <option key={d.id} value={d.id} className="bg-[#21182F]">
                  {d.name} ({d.state})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Loading State */}
        {isLoading || !isDataFreshForLocation ? (
          <div className="py-10 text-center text-xs text-[#BCB5CE] space-y-1">
            <p>Fetching current conditions and 7-day forecast for {locationLabel}...</p>
            <p className="text-[10px] font-mono text-[#8E87A2]">
              {activeLocation.latitude.toFixed(4)}°, {activeLocation.longitude.toFixed(4)}°
            </p>
          </div>
        ) : !hasRealCurrent || !currentWeatherData?.current ? (
          /* Honest Unavailable State (No fabricated weather) */
          <div className="my-5 p-4 rounded-xl bg-[#321B2E]/80 border border-amber-400/30 text-xs space-y-2.5">
            <div className="flex items-start gap-2 text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Live weather unavailable for {locationLabel}
                </p>
                <p className="text-[11px] text-amber-100/80 mt-0.5">
                  {currentWeatherData?.error ||
                    'Could not retrieve observations from Open-Meteo. Previous location weather is never shown as a substitute.'}
                </p>
              </div>
            </div>
            <button
              type="button"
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
            <div className="flex items-center justify-between py-4 gap-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold font-mono tracking-tighter text-[#F3F1FA]">
                    {currentWeatherData.current.temperature}
                  </span>
                  <span className="text-xl font-bold text-[#B69AE8]">°C</span>
                  <span className="text-xs text-[#8E87A2] ml-1">
                    (Feels like {currentWeatherData.current.apparentTemperature}°C)
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#C7F36B] mt-1 flex items-center gap-2 flex-wrap">
                  <span>{currentWeatherData.current.weatherCondition}</span>
                  <span className="text-[#8E87A2]">·</span>
                  <span className="text-[#BCB5CE]">{locationLabel}</span>
                </p>
                <p className="text-[10px] font-mono text-[#7D7593] mt-0.5">
                  Coords: {activeLocation.latitude.toFixed(4)}°, {activeLocation.longitude.toFixed(4)}°
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#2B203D] border border-[rgba(182,154,232,0.2)] flex items-center justify-center shadow-inner shrink-0">
                {renderWeatherIcon(currentWeatherData.current.weatherCondition, 'w-8 h-8')}
              </div>
            </div>

            {/* Weather Suitability Rating (Rule-based Modelled Index from live observations) */}
            <div className="p-2.5 rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.2)] flex items-center justify-between gap-2 text-xs mb-3">
              <div>
                <span className="text-[#8E87A2] block text-[10px]">
                  {suitabilityCategory} Suitability (Rule Index)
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
                  {currentWeatherData.current.relativeHumidity}%
                </p>
              </div>
              <div className="p-2 rounded-lg bg-[#251D33]/60">
                <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
                  <Wind className="w-3 h-3 text-[#C7F36B]" />
                  Wind Speed
                </span>
                <p className="font-mono font-bold text-[#F3F1FA] mt-1">
                  {currentWeatherData.current.windSpeed} km/h
                </p>
              </div>
              <div className="p-2 rounded-lg bg-[#251D33]/60">
                <span className="text-[10px] text-[#8E87A2] flex items-center gap-1">
                  <Cloud className="w-3 h-3 text-[#B69AE8]" />
                  Cloud Cover
                </span>
                <p className="font-mono font-bold text-[#F3F1FA] mt-1">
                  {currentWeatherData.current.cloudCover}%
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
              {currentHistData?.isHistoricalRealData
                ? `Archive (${currentHistData.periodStart} to ${currentHistData.periodEnd})${currentHistData.isCached ? ' · Cached' : ''}`
                : 'Prior-Year Open-Meteo Archive:'}
            </span>
          </div>
          {isLoading ? (
            <span className="font-mono text-[#7D7593]">Loading...</span>
          ) : currentHistData?.isHistoricalRealData && currentHistData.historicalAvgMaxTemp !== null ? (
            <span className="font-mono font-semibold text-[#B69AE8]">
              Avg {currentHistData.historicalAvgMinTemp}°–{currentHistData.historicalAvgMaxTemp}°C · {currentHistData.historicalRainfallSum}mm rain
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
            {currentWeatherData?.fetchedAt && hasRealCurrent ? (
              <span className="ml-1.5 text-[10px] font-mono text-[#7D7593]">
                ({new Date(currentWeatherData.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={() =>
              onOpenCopilot(
                `Analyze the current live Open-Meteo weather and upcoming 7-day forecast suitability impact for ${locationLabel}.`
              )
            }
            className="text-[10px] text-[#C7F36B] hover:underline flex items-center gap-1"
          >
            <Sparkles className="w-2.5 h-2.5" />
            Weather AI Audit
          </button>
        </div>
        {hasRealCurrent && currentWeatherData?.daily.length ? (
          <div className="grid grid-cols-7 gap-1 text-center">
            {currentWeatherData.daily.slice(0, 7).map((fc, i) => (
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
            {isLoading ? 'Loading 7-day forecast...' : '7-day forecast unavailable.'}
          </div>
        )}
      </div>
    </div>
  );
};
