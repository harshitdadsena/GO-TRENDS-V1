import React, { useState, useMemo, useEffect } from 'react';
import { DestinationEntity, TourismSeason } from '../services/destinationService';
import { Activity, Info, ChevronDown, ChevronUp } from 'lucide-react';

interface PredictiveSurgeChartWidgetProps {
  selectedDestination: DestinationEntity;
  selectedSeason: TourismSeason;
  onOpenCopilot: (prompt?: string) => void;
}

type MetricMode = 'visitorVolume' | 'flightIntent' | 'hotelRate' | 'weatherSuitability';

interface LiveTrendsSnapshot {
  status: 'live' | 'cached' | 'unavailable' | 'error';
  provider: string;
  isLiveData: boolean;
  currentScore: number | null;
  historicalAverage: number | null;
  changePercent: number | null;
  retrievedAt: string;
  reason?: string;
}

export const PredictiveSurgeChartWidget: React.FC<PredictiveSurgeChartWidgetProps> = ({
  selectedDestination,
  selectedSeason,
  onOpenCopilot,
}) => {
  const [metricMode, setMetricMode] = useState<MetricMode>('visitorVolume');
  const [activeMonthIndex, setActiveMonthIndex] = useState<number | null>(4);
  const [timeframe, setTimeframe] = useState<'12m' | '6m'>('12m');
  const [showMethodology, setShowMethodology] = useState<boolean>(false);
  const [liveTrends, setLiveTrends] = useState<LiveTrendsSnapshot | null>(null);

  // Fetch optional live Google Trends data from backend /api/trends
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/trends?destinationId=${encodeURIComponent(selectedDestination.id)}&timeframe=today+12-m`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setLiveTrends(data);
      })
      .catch(() => {
        if (!cancelled) setLiveTrends(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDestination.id]);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Illustrative modelled seasonal curves derived strictly from catalog attributes (NOT observed arrivals or live pricing)
  const monthlyData = useMemo(() => {
    const baseRank = selectedDestination.rank;
    const peakSeason = selectedDestination.bestSeason;
    const uplift = selectedDestination.isTrending ? 0.32 : 0.18;
    const searchBase =
      liveTrends?.isLiveData && liveTrends.currentScore !== null
        ? liveTrends.currentScore
        : selectedDestination.searchInterestIndex;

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
        Math.round(selectedDestination.seasonalSuitability[selectedSeason] * (seasonMult > 1.2 ? 1.02 : 0.92))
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
  }, [selectedDestination, selectedSeason, liveTrends]);

  const trends = useMemo(() => {
    if (timeframe === '6m') return monthlyData.slice(2, 8);
    return monthlyData;
  }, [monthlyData, timeframe]);

  const { maxVal, getYHistorical, getYPredicted } = useMemo(() => {
    let max = 100;
    if (metricMode === 'visitorVolume') {
      max = Math.max(...trends.map((t) => t.predicted)) * 1.15;
    } else if (metricMode === 'hotelRate') {
      max = Math.max(...trends.map((t) => t.hotelRate)) * 1.15;
    } else {
      max = 100;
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

    return { maxVal: max, getYHistorical: getH, getYPredicted: getP };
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
    return trends.map((t, idx) => {
      const x = paddingLeft + (idx / (trends.length - 1)) * chartW;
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
              <span className="text-xs text-[#B69AE8]">· {selectedDestination.name}</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#7655B8]/25 text-[#B69AE8] border border-[#B69AE8]/30">
                MODELLED
              </span>
            </div>
            <p className="text-xs text-[#8E87A2]">
              {liveTrends?.isLiveData
                ? `Search curve anchored to live Google Trends (${liveTrends.currentScore}/100, ${liveTrends.status})`
                : 'Illustrative seasonal demand indices from GO TRENDS catalog — not observed arrivals or live pricing'}
            </p>
          </div>
        </div>

        {/* Metric Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-lg">
            <button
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
              onClick={() => setTimeframe('12m')}
              className={`px-2.5 py-1 rounded font-medium ${
                timeframe === '12m' ? 'bg-[#7655B8]/40 text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              12 Months
            </button>
            <button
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
            onClick={() =>
              onOpenCopilot(
                `Provide an executive tourism briefing for ${selectedDestination.name} covering ${activeTrend.trend.month} seasonality, live weather, search signals, and model limitations.`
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
              <code>projected = baseline × {selectedDestination.isTrending ? '1.32' : '1.18'}</code>;{' '}
              <code>ADR index = 160 + baseline × 1.8</code>.
            </p>
            <p>
              <strong className="text-[#F3F1FA]">Data Provenance &amp; Limitations:</strong> These curves are illustrative modelled indices, not statistically validated arrival forecasts, real hotel ADR pricing, or live flight demand. Live Google Trends status:{' '}
              <span className="text-[#C7F36B] font-mono">
                {liveTrends?.isLiveData
                  ? `${liveTrends.provider} (${liveTrends.status}, ${new Date(liveTrends.retrievedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                  : 'Unavailable (set SERPAPI_API_KEY on server to enable live Google Trends)'}
              </span>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
