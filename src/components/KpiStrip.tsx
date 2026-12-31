import React from 'react';
import { Activity, Users, Plane, Sun, Sparkles, TrendingUp } from 'lucide-react';

interface KpiStripProps {
  onOpenWeather: () => void;
  onOpenCopilot: (prompt?: string) => void;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ onOpenWeather, onOpenCopilot }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {/* KPI 1: Velocity Index */}
      <div className="p-4 rounded-xl plum-card plum-card-hover transition-all">
        <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
          <span>Global Tourism Velocity</span>
          <div className="w-6 h-6 rounded-md bg-[#7655B8]/25 flex items-center justify-center text-[#B69AE8]">
            <Activity className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono tracking-tight text-[#F3F1FA]">
            +24.8%
          </span>
          <span className="text-xs font-mono font-bold text-[#C7F36B] flex items-center gap-0.5">
            <TrendingUp className="w-3 h-3" />
            YoY
          </span>
        </div>
        <p className="text-[11px] text-[#8E87A2] mt-1.5 truncate">
          +4.2% vs previous quarter baseline
        </p>
      </div>

      {/* KPI 2: Predicted Peak Surge */}
      <div className="p-4 rounded-xl plum-card plum-card-hover transition-all">
        <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
          <span>Predicted Peak Surge</span>
          <div className="w-6 h-6 rounded-md bg-[#C7F36B]/15 flex items-center justify-center text-[#C7F36B]">
            <Users className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono tracking-tight text-[#C7F36B]">
            1.84M
          </span>
          <span className="text-xs text-[#BCB5CE]">travelers</span>
        </div>
        <p className="text-[11px] text-[#8E87A2] mt-1.5 truncate">
          July - August global peak window
        </p>
      </div>

      {/* KPI 3: Flight Sentiment Score */}
      <div className="p-4 rounded-xl plum-card plum-card-hover transition-all">
        <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
          <span>Flight & Search Intent</span>
          <div className="w-6 h-6 rounded-md bg-[#7655B8]/25 flex items-center justify-center text-[#B69AE8]">
            <Plane className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono tracking-tight text-[#F3F1FA]">
            89.4
          </span>
          <span className="text-xs text-[#8E87A2]">/ 100</span>
        </div>
        <p className="text-[11px] text-[#8E87A2] mt-1.5 truncate">
          +6.8 pts purchase commitment YoY
        </p>
      </div>

      {/* KPI 4: Weather Suitability Index (Replaces removed Anomaly KPI) */}
      <div
        onClick={onOpenWeather}
        className="p-4 rounded-xl plum-card plum-card-hover transition-all cursor-pointer group"
      >
        <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
          <span>Weather Suitability Index</span>
          <div className="w-6 h-6 rounded-md bg-[#C7F36B]/15 flex items-center justify-center text-[#C7F36B] group-hover:scale-110 transition-transform">
            <Sun className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono tracking-tight text-[#C7F36B]">
            91.8%
          </span>
          <span className="text-xs text-[#BCB5CE]">Optimal</span>
        </div>
        <p className="text-[11px] text-[#8E87A2] mt-1.5 flex items-center justify-between">
          <span>Open-Meteo live climate rating</span>
          <span className="text-[#B69AE8] group-hover:underline">Explore ·</span>
        </p>
      </div>

      {/* KPI 5: Festival Impact Multiplier */}
      <div
        onClick={() => onOpenCopilot('Simulate cultural festival surge multipliers across global hubs for the upcoming season.')}
        className="p-4 rounded-xl plum-card plum-card-hover transition-all cursor-pointer group"
      >
        <div className="flex items-center justify-between text-[#8E87A2] text-xs mb-2">
          <span>Festival Impact Factor</span>
          <div className="w-6 h-6 rounded-md bg-[#7655B8]/25 flex items-center justify-center text-[#C7F36B] group-hover:scale-110 transition-transform">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono tracking-tight text-[#C7F36B]">
            +46.2%
          </span>
          <span className="text-xs text-[#BCB5CE]">bump</span>
        </div>
        <p className="text-[11px] text-[#8E87A2] mt-1.5 flex items-center justify-between">
          <span>Top Tier-1 cultural events</span>
          <span className="text-[#C7F36B] group-hover:underline">Simulate ·</span>
        </p>
      </div>
    </div>
  );
};
