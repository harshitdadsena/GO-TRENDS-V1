import React, { useState, useMemo, useEffect, useRef } from 'react';
import { DestinationEntity, TourismSeason } from '../services/destinationService';
import {
  ActiveLocation,
  formatActiveLocationLabel,
  getActiveLocationKey,
} from '../types/location';
import { Activity, Info, ChevronDown, ChevronUp, AlertTriangle, Loader2 } from 'lucide-react';

interface PredictiveSurgeChartWidgetProps {
  activeLocation: ActiveLocation;
  catalogDestination: DestinationEntity | null;
  selectedSeason: TourismSeason;
  onOpenCopilot: (prompt?: string) => void;
}

type MetricMode = 'visitorVolume' | 'flightIntent' | 'hotelRate' | 'weatherSuitability';

interface TrendObservationPoint {
  date: string;
  value: number;
}

interface LiveTrendsSnapshot {
  locationKey: string;
  status: 'live' | 'cached' | 'unavailable' | 'error';
  provider: string;
  keyword: string;
  timeframe: string;
  isLiveData: boolean;
  isCached: boolean;
  isCatalogLocation: boolean;
  currentScore: number | null;
  historicalAverage: number | null;
  changePercent: number | null;
  historicalSeries: TrendObservationPoint[];
  currentSeries: TrendObservationPoint[];
  retrievedAt: string;
  reason?: string;
}

export const PredictiveSurgeChartWidget: React.FC<PredictiveSurgeChartWidgetProps> = ({
  activeLocation,
  catalogDestination,
  selectedSeason,
  onOpenCopilot,
}) => {
  const [metricMode, setMetricMode] = useState<MetricMode>('visitorVolume');
  const [activeMonthIndex, setActiveMonthIndex] = useState<number | null>(4);
  const [timeframe, setTimeframe] = useState<'12m' | '6m'>('12m');
  const [showMethodology, setShowMethodology] = useState<boolean>(false);
  const [liveTrends, setLiveTrends] = useState<LiveTrendsSnapshot | null>(null);
  const [loadedForKey, setLoadedForKey] = useState<string>('');
  const [isLoadingTrends, setIsLoadingTrends] = useState<boolean>(true);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  const locationKey = getActiveLocationKey(activeLocation);
  const locationLabel = formatActiveLocationLabel(activeLocation);
  const requestScopeKey = `${locationKey}|${timeframe}`;
  const apiTimeframe = timeframe === '6m' ? 'today 3-m' : 'today 12-m';

  // Fetch location-specific Google Trends data from backend /api/trends
  useEffect(() => {
    abortRef.current?.abort();
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    // Clear previous location's trends snapshot immediately
    setLiveTrends(null);
    setIsLoadingTrends(true);

    const params = new URLSearchParams({
      name: activeLocation.name,
      country: activeLocation.country || '',
      latitude: String(activeLocation.latitude),
      longitude: String(activeLocation.longitude),
      timeframe: apiTimeframe,
    });
    if (activeLocation.admin1) params.set('admin1', activeLocation.admin1);
    if (activeLocation.catalogDestinationId) {
      params.set('catalogDestinationId', activeLocation.catalogDestinationId);
    }

    fetch(`/api/trends?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted || requestId !== requestIdRef.current) return;
        setLiveTrends(data);
        setLoadedForKey(requestScopeKey);
        setIsLoadingTrends(false);
      })
      .catch(() => {
        if (controller.signal.aborted || requestId !== requestIdRef.current) return;
        setLiveTrends(null);
        setLoadedForKey(requestScopeKey);
        setIsLoadingTrends(false);
      });

    return () => {
      controller.abort();
    };
  }, [
    requestScopeKey,
    activeLocation.name,
    activeLocation.admin1,
    activeLocation.country,
    activeLocation.latitude,
    activeLocation.longitude,
    activeLocation.catalogDestinationId,
    apiTimeframe,
  ]);

  const activeTrends = loadedForKey === requestScopeKey ? liveTrends : null;
  const hasLiveExternalSeries = Boolean(
    activeTrends?.isLiveData &&
      activeTrends.historicalSeries.length + activeTrends.currentSeries.length >= 2
  );

  // Catalog Destination Mode memos (always executed before any early return to satisfy Rules of Hooks)
  const months = useMemo(
    () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    []
  );

  const monthlyData = useMemo(() => {
    if (!catalogDestination) return [];
    const baseRank = catalogDestination.rank;
    const peakSeason = catalogDestination.bestSeason;
    const uplift = catalogDestination.isTrending ? 0.32 : 0.18;
    const searchBase =
      activeTrends?.isLiveData && activeTrends.currentScore !== null
        ? activeTrends.currentScore
        : catalogDestination.searchInterestIndex;

    return months.map((month, i) => {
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

      const historical = Math.round((70 + (12 - baseRank) * 2.5) * seasonMult);
      const predicted = Math.round(historical * (1 + uplift));
      const flightIntent = Math.min(100, Math.round(searchBase * (seasonMult > 1.2 ? 1.05 : 0.85)));
      const hotelRate = Math.round(160 + historical * 1.8);
      const weatherSuitability = Math.min(
        99,
        Math.round(catalogDestination.seasonalSuitability[selectedSeason] * (seasonMult > 1.2 ? 1.02 : 0.92))
      );

      return {
        month,
        historical,
        predicted,
        flightIntent,
        hotelRate,
        weatherSuitability,
      };
    });
  }, [catalogDestination, selectedSeason, activeTrends, months]);

  const trends = useMemo(() => {
    if (monthlyData.length === 0) return [];
    if (timeframe === '6m') return monthlyData.slice(2, 8);
    return monthlyData;
  }, [monthlyData, timeframe]);

  const { maxVal, getYHistorical, getYPredicted } = useMemo(() => {
    let max = 100;
    if (trends.length > 0) {
      if (metricMode === 'visitorVolume') {
        max = Math.max(...trends.map((t) => t.predicted)) * 1.15;
      } else if (metricMode === 'hotelRate') {
        max = Math.max(...trends.map((t) => t.hotelRate)) * 1.15;
      }
    }

    const getH = (t: (typeof trends)[0]) => {
      if (metricMode === 'visitorVolume') return t.historical;
      if (metricMode === 'flightIntent') return Math.max(10, t.flightIntent - 15);
      if (metricMode === 'hotelRate') return t.hotelRate * 0.8;
      return Math.max(10, t.weatherSuitability - 10);
    };

    const getP = (t: (typeof trends)[0]) => {
      if (metricMode === 'visitorVolume') return t.predicted;
      if (metricMode === 'flightIntent') return t.flightIntent;
      if (metricMode === 'hotelRate') return t.hotelRate;
      return t.weatherSuitability;
    };

    return { maxVal: max || 100, getYHistorical: getH, getYPredicted: getP };
  }, [trends, metricMode]);

  const svgWidth = 800;
  const svgHeight = 260;
  const paddingLeft = 45;
  const paddingRight = 30;
  const paddingTop = 25;
  const paddingBottom = 35;

  const chartW = svgWidth - paddingLeft - paddingRight;
  const chartH = svgHeight - paddingTop - paddingBottom;

  const points = useMemo(() => {
    if (trends.length === 0) return [];
    const denom = Math.max(1, trends.length - 1);
    return trends.map((t, idx) => {
      const x = paddingLeft + (idx / denom) * chartW;
      const hVal = getYHistorical(t);
      const pVal = getYPredicted(t);

      const yH = paddingTop + chartH - (hVal / maxVal) * chartH;
      const yP = paddingTop + chartH - (pVal / maxVal) * chartH;

      return { x, yH, yP, trend: t, idx };
    });
  }, [trends, getYHistorical, getYPredicted, maxVal, chartW, chartH]);

  const historicalPath = useMemo(() => {
    if (points.length === 0) return '';
    return points.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x} ${p.yH}`;
      const prev = points[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `${acc} C ${cx} ${prev.yH}, ${cx} ${p.yH}, ${p.x} ${p.yH}`;
    }, '');
  }, [points]);

  const predictedPath = useMemo(() => {
    if (points.length === 0) return '';
    return points.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x} ${p.yP}`;
      const prev = points[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `${acc} C ${cx} ${prev.yP}, ${cx} ${p.yP}, ${p.x} ${p.yP}`;
    }, '');
  }, [points]);

  const predictedArea = useMemo(() => {
    if (points.length === 0) return '';
    const lastX = points[points.length - 1].x;
    const firstX = points[0].x;
    const bottomY = paddingTop + chartH;
    return `${predictedPath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;
  }, [predictedPath, points, chartH]);

  // External location without catalog record: NEVER reuse another city's curve!
  if (!catalogDestination) {
    const combinedSeries = hasLiveExternalSeries
      ? [...(activeTrends?.historicalSeries || []), ...(activeTrends?.currentSeries || [])]
      : [];

    const extSvgWidth = 800;
    const extSvgHeight = 230;
    const padL = 45;
    const padR = 30;
    const padT = 22;
    const padB = 34;
    const extChartW = extSvgWidth - padL - padR;
    const extChartH = extSvgHeight - padT - padB;

    const extPoints = combinedSeries.map((pt, idx) => {
      const x =
        combinedSeries.length > 1
          ? padL + (idx / (combinedSeries.length - 1)) * extChartW
          : padL + extChartW / 2;
      const y = padT + extChartH - (pt.value / 100) * extChartH;
      return { x, y, pt, idx };
    });

    const extLinePath = extPoints.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = extPoints[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    }, '');

    const extAreaPath =
      extPoints.length > 0
        ? `${extLinePath} L ${extPoints[extPoints.length - 1].x} ${padT + extChartH} L ${extPoints[0].x} ${padT + extChartH} Z`
        : '';

    return (
      <div className="rounded-2xl plum-card p-6 shadow-xl flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[rgba(182,154,232,0.18)]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B]">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                  Predictive Tourism & Search Trends
                </h2>
                <span className="text-xs text-[#B69AE8]">· {locationLabel}</span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                    hasLiveExternalSeries
                      ? 'bg-[#C7F36B]/15 text-[#C7F36B] border-[#C7F36B]/30'
                      : 'bg-amber-500/10 text-amber-300 border-amber-400/30'
                  }`}
                >
                  {isLoadingTrends
                    ? 'LOADING'
                    : hasLiveExternalSeries
                    ? activeTrends?.isCached
                      ? 'GOOGLE TRENDS · CACHED'
                      : 'GOOGLE TRENDS · LIVE'
                    : 'UNAVAILABLE'}
                </span>
              </div>
              <p className="text-xs text-[#8E87A2]">
                {isLoadingTrends
                  ? `Checking live Google Trends availability for ${locationLabel}...`
                  : hasLiveExternalSeries
                  ? `Live relative search interest (0–100) for "${activeTrends?.keyword}" (${activeTrends?.timeframe})`
                  : 'External location outside GO TRENDS static catalog — no other destination data is reused'}
              </p>
            </div>
          </div>

          <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTimeframe('12m')}
              className={`px-2.5 py-1 rounded font-medium ${
                timeframe === '12m' ? 'bg-[#7655B8]/40 text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              12 Months
            </button>
            <button
              type="button"
              onClick={() => setTimeframe('6m')}
              className={`px-2.5 py-1 rounded font-medium ${
                timeframe === '6m' ? 'bg-[#7655B8]/40 text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              3 Months
            </button>
          </div>
        </div>

        {isLoadingTrends ? (
          <div className="py-12 flex items-center justify-center gap-2.5 text-xs text-[#BCB5CE]">
            <Loader2 className="w-4 h-4 text-[#C7F36B] animate-spin" />
            <span>Querying location-specific search trends for {locationLabel}...</span>
          </div>
        ) : hasLiveExternalSeries && activeTrends ? (
          <div className="pt-4 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-3 border-b border-[rgba(182,154,232,0.15)] text-xs">
              <div>
                <span className="text-[#8E87A2]">Latest Score</span>
                <p className="text-base font-bold font-mono text-[#C7F36B] mt-0.5">
                  {activeTrends.currentScore ?? 'N/A'} <span className="text-xs font-normal text-[#8E87A2]">/ 100</span>
                </p>
              </div>
              <div>
                <span className="text-[#8E87A2]">Earlier-Period Mean</span>
                <p className="text-base font-bold font-mono text-[#B69AE8] mt-0.5">
                  {activeTrends.historicalAverage ?? 'N/A'} <span className="text-xs font-normal text-[#8E87A2]">/ 100</span>
                </p>
              </div>
              <div>
                <span className="text-[#8E87A2]">Observed Delta</span>
                <p className="text-base font-bold font-mono text-[#F3F1FA] mt-0.5">
                  {activeTrends.changePercent !== null
                    ? `${activeTrends.changePercent > 0 ? '+' : ''}${activeTrends.changePercent}%`
                    : 'N/A'}
                </p>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[#8E87A2]">Retrieved</span>
                  <p className="text-xs font-mono text-[#BCB5CE] mt-1">
                    {new Date(activeTrends.retrievedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenCopilot(
                      `Analyze the live Google Trends search interest and Open-Meteo weather outlook for ${locationLabel} (${selectedSeason}).`
                    )
                  }
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[#7655B8]/30 border border-[#B69AE8]/40 text-[#C7F36B] hover:bg-[#7655B8]/50 transition-colors"
                >
                  AI Audit
                </button>
              </div>
            </div>

            <svg viewBox={`0 0 ${extSvgWidth} ${extSvgHeight}`} className="w-full h-auto overflow-visible select-none">
              <defs>
                <linearGradient id="extTrendsArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C7F36B" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#C7F36B" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 25, 50, 75, 100].map((v) => {
                const y = padT + extChartH - (v / 100) * extChartH;
                return (
                  <g key={v}>
                    <line x1={padL} y1={y} x2={extSvgWidth - padR} y2={y} stroke="rgba(182,154,232,0.12)" strokeDasharray="4 4" />
                    <text x={padL - 8} y={y + 3} textAnchor="end" fill="#8E87A2" fontSize="10" fontFamily="monospace">{v}</text>
                  </g>
                );
              })}
              <path d={extAreaPath} fill="url(#extTrendsArea)" />
              <path d={extLinePath} fill="none" stroke="#C7F36B" strokeWidth="2.5" strokeLinecap="round" />
            </svg>

            <p className="text-[11px] text-[#8E87A2] pt-2 border-t border-[rgba(182,154,232,0.15)]">
              Source: <strong className="text-[#C7F36B]">{activeTrends.provider}</strong> ({activeTrends.status}) · Relative 0–100 search interest, not visitor arrival counts or hotel ADR.
            </p>
          </div>
        ) : (
          <div className="my-4 p-6 rounded-xl bg-[#1E162B]/80 border border-amber-400/25 text-center space-y-2.5">
            <AlertTriangle className="w-6 h-6 text-amber-300 mx-auto" />
            <p className="text-sm font-semibold text-[#F3F1FA]">
              Location-specific data currently unavailable.
            </p>
            <p className="text-xs text-[#BCB5CE] max-w-xl mx-auto leading-relaxed">
              {activeTrends?.reason ||
                `No live Google Trends series or static GO TRENDS catalog demand model is available for ${locationLabel}. Live Open-Meteo weather and map data remain available independently.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[10px] font-mono text-[#8E87A2]">
              <span>Provider: {activeTrends?.provider || 'Unavailable'}</span>
              <span>·</span>
              <span>Timeframe: {apiTimeframe}</span>
              <span>·</span>
              <span>Status: {activeTrends?.status || 'unavailable'}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenCopilot(
                  `What is the current weather, travel suitability, and available vs unavailable tourism data for ${locationLabel} in ${selectedSeason}?`
                )
              }
              className="mt-2 inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#7655B8]/30 border border-[#B69AE8]/40 text-xs font-semibold text-[#C7F36B] hover:bg-[#7655B8]/50 transition-colors"
            >
              Ask AI Copilot about {activeLocation.name}
            </button>
          </div>
        )}
      </div>
    );
  }

  const activeTrend =
    activeMonthIndex !== null && points[activeMonthIndex]
      ? points[activeMonthIndex]
      : points[Math.min(3, points.length - 1)];

  const unitLabel = metricMode === 'hotelRate' ? 'idx' : 'pts';
  const upliftPct =
    ((getYPredicted(activeTrend.trend) - getYHistorical(activeTrend.trend)) /
      getYHistorical(activeTrend.trend)) *
    100;

  return (
    <div className="rounded-2xl plum-card p-6 shadow-xl flex flex-col">
      {/* Widget Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[rgba(182,154,232,0.18)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B]">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                Predictive Tourism Model (Illustrative Indices)
              </h2>
              <span className="text-xs text-[#B69AE8]">· {locationLabel}</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#7655B8]/25 text-[#B69AE8] border border-[#B69AE8]/30">
                {activeTrends?.isLiveData ? 'MODEL + LIVE TRENDS' : 'MODELLED (STATIC CATALOG)'}
              </span>
            </div>
            <p className="text-xs text-[#8E87A2]">
              {activeTrends?.isLiveData
                ? `Search curve anchored to live Google Trends (${activeTrends.currentScore}/100, ${activeTrends.status}, ${apiTimeframe})`
                : isLoadingTrends
                ? `Checking live Google Trends for ${catalogDestination.name}...`
                : 'Illustrative seasonal indices from GO TRENDS static catalog — live Google Trends unavailable'}
            </p>
          </div>
        </div>

        {/* Metric Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-lg">
            <button
              type="button"
              onClick={() => setMetricMode('visitorVolume')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                metricMode === 'visitorVolume'
                  ? 'bg-[#3A2E50] text-[#C7F36B] shadow-sm'
                  : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              Demand Index
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('flightIntent')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                metricMode === 'flightIntent'
                  ? 'bg-[#3A2E50] text-[#C7F36B] shadow-sm'
                  : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              Search Index
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('hotelRate')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                metricMode === 'hotelRate'
                  ? 'bg-[#3A2E50] text-[#C7F36B] shadow-sm'
                  : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              ADR Index (Est.)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('weatherSuitability')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                metricMode === 'weatherSuitability'
                  ? 'bg-[#3A2E50] text-[#C7F36B] shadow-sm'
                  : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              Seasonal Fit
            </button>
          </div>

          <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTimeframe('12m')}
              className={`px-2.5 py-1 rounded font-medium ${
                timeframe === '12m' ? 'bg-[#7655B8]/40 text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              12 Months
            </button>
            <button
              type="button"
              onClick={() => setTimeframe('6m')}
              className={`px-2.5 py-1 rounded font-medium ${
                timeframe === '6m' ? 'bg-[#7655B8]/40 text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              Peak 6M
            </button>
          </div>
        </div>
      </div>

      {/* Analytics Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-[rgba(182,154,232,0.15)] text-xs">
        <div>
          <span className="text-[#8E87A2]">Baseline Index (Est.)</span>
          <p className="text-base font-bold font-mono text-[#B69AE8] mt-0.5">
            {getYHistorical(activeTrend.trend).toFixed(0)}
            <span className="text-xs font-normal text-[#8E87A2] ml-1">{unitLabel}</span>
          </p>
        </div>
        <div>
          <span className="text-[#8E87A2]">Projected Index (Model)</span>
          <p className="text-base font-bold font-mono text-[#C7F36B] mt-0.5">
            {getYPredicted(activeTrend.trend).toFixed(0)}
            <span className="text-xs font-normal text-[#8E87A2] ml-1">{unitLabel}</span>
          </p>
        </div>
        <div>
          <span className="text-[#8E87A2]">Modelled Uplift</span>
          <p className="text-base font-bold font-mono text-[#C7F36B] mt-0.5">
            +{upliftPct.toFixed(1)}%
          </p>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[#8E87A2]">Selected Month</span>
            <p className="text-base font-bold text-[#F3F1FA] mt-0.5 font-mono">
              {activeTrend.trend.month}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenCopilot(
                `Provide an executive tourism briefing for ${locationLabel} covering ${activeTrend.trend.month} seasonality, live weather, search signals, and model limitations.`
              )
            }
            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[#7655B8]/30 border border-[#B69AE8]/40 text-[#C7F36B] hover:bg-[#7655B8]/50 transition-colors"
          >
            AI Audit
          </button>
        </div>
      </div>

      {/* SVG Interactive Chart Canvas */}
      <div className="relative w-full pt-4">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto overflow-visible select-none"
        >
          <defs>
            <linearGradient id="predictedLimeArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C7F36B" stopOpacity="0.25" />
              <stop offset="70%" stopColor="#C7F36B" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#C7F36B" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="purpleHistoryLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7655B8" />
              <stop offset="100%" stopColor="#B69AE8" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
            const y = paddingTop + chartH * (1 - ratio);
            const val = (maxVal * ratio).toFixed(0);
            return (
              <g key={i}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={svgWidth - paddingRight}
                  y2={y}
                  stroke="rgba(182, 154, 232, 0.12)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text
                  x={paddingLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="#8E87A2"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {val}
                </text>
              </g>
            );
          })}

          <path d={predictedArea} fill="url(#predictedLimeArea)" />

          <path
            d={historicalPath}
            fill="none"
            stroke="url(#purpleHistoryLine)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          <path
            d={predictedPath}
            fill="none"
            stroke="#C7F36B"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {points.map((p) => {
            const isHovered = activeMonthIndex === p.idx;

            return (
              <g
                key={p.idx}
                className="cursor-pointer"
                onMouseEnter={() => setActiveMonthIndex(p.idx)}
              >
                <rect
                  x={p.x - chartW / (trends.length * 2)}
                  y={paddingTop}
                  width={chartW / trends.length}
                  height={chartH}
                  fill="transparent"
                />

                {isHovered && (
                  <line
                    x1={p.x}
                    y1={paddingTop}
                    x2={p.x}
                    y2={paddingTop + chartH}
                    stroke="#C7F36B"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.8"
                  />
                )}

                <circle
                  cx={p.x}
                  cy={p.yH}
                  r={isHovered ? '5' : '3'}
                  fill="#B69AE8"
                  stroke="#21182F"
                  strokeWidth="2"
                />

                <circle
                  cx={p.x}
                  cy={p.yP}
                  r={isHovered ? '6' : '4'}
                  fill="#C7F36B"
                  stroke="#21182F"
                  strokeWidth="2"
                />

                <text
                  x={p.x}
                  y={paddingTop + chartH + 20}
                  textAnchor="middle"
                  fill={isHovered ? '#C7F36B' : '#8E87A2'}
                  fontSize="11"
                  fontWeight={isHovered ? '700' : '500'}
                  fontFamily="system-ui"
                >
                  {p.trend.month}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Legend & Methodology Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-3 pt-3 border-t border-[rgba(182,154,232,0.15)] text-xs text-[#8E87A2]">
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-2">
              <span className="w-3 h-0.5 bg-[#B69AE8]" />
              <span className="text-[#F3F1FA]">Baseline Index (Illustrative)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-0.5 bg-[#C7F36B]" />
              <span className="text-[#C7F36B] font-medium">Projected Index (Model)</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowMethodology((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] text-[#B69AE8] hover:text-[#C7F36B] transition-colors"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Methodology &amp; limitations</span>
            {showMethodology ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {showMethodology && (
          <div className="mt-3 p-3.5 rounded-xl bg-[#1E162B] border border-[rgba(182,154,232,0.2)] text-[11px] text-[#C7C0DA] space-y-1.5 leading-relaxed">
            <p>
              <strong className="text-[#F3F1FA]">Model Methodology (Illustrative Heuristic):</strong>{' '}
              <code>baseline = (70 + (12 - rank) × 2.5) × seasonMult</code> (1.48 peak season, 1.25 mid-year, 1.0 off-peak);{' '}
              <code>projected = baseline × {catalogDestination.isTrending ? '1.32' : '1.18'}</code>;{' '}
              <code>ADR index = 160 + baseline × 1.8</code>.
            </p>
            <p>
              <strong className="text-[#F3F1FA]">Data Provenance &amp; Limitations:</strong> These curves are illustrative modelled indices, not statistically validated arrival forecasts, real hotel ADR pricing, or live flight demand. Live Google Trends status:{' '}
              <span className="text-[#C7F36B] font-mono">
                {activeTrends?.isLiveData
                  ? `${activeTrends.provider} (${activeTrends.status}, ${apiTimeframe}, ${new Date(activeTrends.retrievedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                  : `${activeTrends?.status || 'unavailable'} (set SERPAPI_API_KEY on server to enable live Google Trends)`}
              </span>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
