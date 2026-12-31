import React from 'react';
import { Activity, Users, Compass, Sun, Sparkles, TrendingUp } from 'lucide-react';
import { DESTINATION_CATALOG } from '../services/destinationService';
import { TOURISM_EVENTS } from '../services/eventService';

interface KpiStripProps {
  onOpenWeather: () => void;
  onOpenCopilot: (prompt?: string) => void;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ onOpenWeather, onOpenCopilot }) => {
  // Global portfolio KPIs computed strictly from the full static GO TRENDS catalog & events datasets
  const catalogCount = DESTINATION_CATALOG.length;
  const trendingCount = DESTINATION_CATALOG.filter((d) => d.isTrending).length;
  const avgSearchBenchmark = (
    DESTINATION_CATALOG.reduce((sum, d) => sum + d.searchInterestIndex, 0) / catalogCount
  ).toFixed(1);
  const avgPeakFit = (
    DESTINATION_CATALOG.reduce((sum, d) => sum + d.seasonalSuitability[d.bestSeason], 0) / catalogCount
  ).toFixed(1);
  const maxEventSurgePct = Math.max(
    ...TOURISM_EVENTS.map((e) => Math.round((e.surgeMultiplier - 1) * 100))
  );
  const topEvent = TOURISM_EVENTS.reduce((best, e) =>
    e.surgeMultiplier > best.surgeMultiplier ? e : best
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#8E87A2] px-0.5">
        <span>Global Catalog Portfolio Metrics (All {catalogCount} Tracked Hubs)</span>
        <span className="text-[#7D7593] hidden sm:inline">Static benchmarks — not selected location</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* KPI 1: Tracked Hubs */}
        <div className="p-4 rounded-xl plum-card plum-card-hover transition-all">
          <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
            <span>Global Catalog Hubs</span>
            <div className="w-6 h-6 rounded-md bg-[#7655B8]/25 flex items-center justify-center text-[#B69AE8]">
              <Compass className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-[#F3F1FA]">
              {catalogCount}
            </span>
            <span className="text-xs font-mono font-bold text-[#C7F36B] flex items-center gap-0.5">
              <TrendingUp className="w-3 h-3" />
              {trendingCount} trending
            </span>
          </div>
          <p className="text-[11px] text-[#8E87A2] mt-1.5 truncate">
            Portfolio-wide static catalog
          </p>
        </div>

        {/* KPI 2: Catalog Events Tracked */}
        <div className="p-4 rounded-xl plum-card plum-card-hover transition-all">
          <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
            <span>Global Calendar Events</span>
            <div className="w-6 h-6 rounded-md bg-[#C7F36B]/15 flex items-center justify-center text-[#C7F36B]">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-[#C7F36B]">
              {TOURISM_EVENTS.length}
            </span>
            <span className="text-xs text-[#BCB5CE]">cataloged</span>
          </div>
          <p className="text-[11px] text-[#8E87A2] mt-1.5 truncate">
            Global festival dataset
          </p>
        </div>

        {/* KPI 3: Avg Catalog Search Benchmark */}
        <div className="p-4 rounded-xl plum-card plum-card-hover transition-all">
          <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
            <span>Portfolio Avg Search</span>
            <div className="w-6 h-6 rounded-md bg-[#7655B8]/25 flex items-center justify-center text-[#B69AE8]">
              <Activity className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-[#F3F1FA]">
              {avgSearchBenchmark}
            </span>
            <span className="text-xs text-[#8E87A2]">/ 100</span>
          </div>
          <p className="text-[11px] text-[#8E87A2] mt-1.5 truncate">
            Global static index (not live)
          </p>
        </div>

        {/* KPI 4: Avg Peak Seasonal Fit */}
        <div
          onClick={onOpenWeather}
          className="p-4 rounded-xl plum-card plum-card-hover transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
            <span>Portfolio Peak Fit</span>
            <div className="w-6 h-6 rounded-md bg-[#C7F36B]/15 flex items-center justify-center text-[#C7F36B] group-hover:scale-110 transition-transform">
              <Sun className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-[#C7F36B]">
              {avgPeakFit}%
            </span>
            <span className="text-xs text-[#BCB5CE]">global avg</span>
          </div>
          <p className="text-[11px] text-[#8E87A2] mt-1.5 flex items-center justify-between">
            <span>Open live Open-Meteo view</span>
            <span className="text-[#B69AE8] group-hover:underline">Explore ·</span>
          </p>
        </div>

        {/* KPI 5: Peak Event Multiplier */}
        <div
          onClick={() =>
            onOpenCopilot(
              'Analyze all tracked festivals in the GO TRENDS events calendar and rank their modelled surge multipliers.'
            )
          }
          className="p-4 rounded-xl plum-card plum-card-hover transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
            <span>Global Top Event</span>
            <div className="w-6 h-6 rounded-md bg-[#7655B8]/25 flex items-center justify-center text-[#C7F36B] group-hover:scale-110 transition-transform">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-[#C7F36B]">
              +{maxEventSurgePct}%
            </span>
            <span className="text-xs text-[#BCB5CE]">est.</span>
          </div>
          <p className="text-[11px] text-[#8E87A2] mt-1.5 flex items-center justify-between gap-2">
            <span className="truncate">{topEvent.destinationName} ({topEvent.startDate})</span>
            <span className="text-[#C7F36B] group-hover:underline shrink-0">Analyze ·</span>
          </p>
        </div>
      </div>
    </div>
  );
};
