import React from 'react';
import { DestinationEntity, TourismSeason } from '../services/destinationService';
import { DestinationVisual } from './DestinationVisual';
import { CloudSun, Sparkles, TrendingUp, Sun, ArrowUpRight } from 'lucide-react';

interface DestinationGridProps {
  destinations: DestinationEntity[];
  selectedDestination: DestinationEntity;
  onSelectDestination: (dest: DestinationEntity) => void;
  selectedSeason: TourismSeason;
  onOpenCopilot: (prompt?: string) => void;
  searchQuery?: string;
  onClearSearch?: () => void;
}

export const DestinationGrid: React.FC<DestinationGridProps> = ({
  destinations,
  selectedDestination,
  onSelectDestination,
  selectedSeason,
  onOpenCopilot,
  searchQuery,
  onClearSearch,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[rgba(182,154,232,0.18)]">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
            Monitored Global Tourism Hubs
          </h2>
          <p className="text-xs text-[#8E87A2]">
            Catalog rankings, seasonal suitability matrices, and search benchmarks (live Google Trends optional via server provider)
          </p>
        </div>
        <span className="text-xs font-mono text-[#B69AE8]" aria-live="polite">
          Showing {destinations.length} {destinations.length === 1 ? 'Hub' : 'Hubs'}
        </span>
      </div>

      {destinations.length === 0 ? (
        <div className="rounded-2xl plum-card p-8 text-center space-y-2.5">
          <p className="text-sm font-semibold text-[#F3F1FA]">No destinations found</p>
          <p className="text-xs text-[#8E87A2]">
            {searchQuery
              ? `No catalog hubs matched "${searchQuery}". Try another destination name, state, country, or category.`
              : 'No catalog hubs match the current filter.'}
          </p>
          {onClearSearch && searchQuery && (
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-1 inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#342749] border border-[rgba(182,154,232,0.3)] text-xs font-semibold text-[#C7F36B] hover:border-[#C7F36B] transition-colors"
            >
              Clear search
            </button>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {destinations.map((dest) => {
          const isSelected = selectedDestination.id === dest.id;
          const isTrending = dest.isTrending;
          const seasonalScore = dest.seasonalSuitability[selectedSeason] || 80;

          return (
            <div
              key={dest.id}
              onClick={() => onSelectDestination(dest)}
              className={`group relative rounded-2xl plum-card transition-all duration-200 overflow-hidden cursor-pointer flex flex-col justify-between shadow-lg ${
                isSelected
                  ? 'border-[#C7F36B] shadow-[0_0_25px_rgba(199,243,107,0.15)] ring-1 ring-[#C7F36B]/60'
                  : 'hover:border-[#B69AE8]/50 hover:-translate-y-0.5'
              }`}
            >
              {/* Card Visual Header */}
              <div className="relative h-44 w-full overflow-hidden">
                <DestinationVisual
                  id={dest.id}
                  name={dest.name}
                  className="transition-transform duration-500 group-hover:scale-105"
                />

                {/* Top Badges */}
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                  <span
                    className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded backdrop-blur-md shadow-sm ${
                      isTrending
                        ? 'bg-[#21182F]/90 text-[#C7F36B] border border-[#C7F36B]/40'
                        : 'bg-[#21182F]/90 text-[#B69AE8] border border-[#B69AE8]/40'
                    }`}
                  >
                    {dest.primaryCategory}
                  </span>

                  <span className="text-[10px] font-semibold text-[#F3F1FA] bg-[#21182F]/85 backdrop-blur-md px-2 py-0.5 rounded border border-[rgba(182,154,232,0.25)]">
                    {dest.bestSeason} Peak
                  </span>
                </div>

                {/* Bottom Title Scrim */}
                <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between pointer-events-none">
                  <div>
                    <h3 className="text-base font-bold text-[#F3F1FA] drop-shadow-md">
                      {dest.name}
                    </h3>
                    <p className="text-xs text-[#BCB5CE] drop-shadow-sm">
                      {dest.state}, {dest.country}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-mono text-sm font-bold text-[#C7F36B] drop-shadow-md">
                      {dest.searchInterestIndex}
                    </span>
                    <p className="text-[9px] text-[#BCB5CE] font-mono">CATALOG IDX</p>
                  </div>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 flex flex-col justify-between flex-1">
                <p className="text-xs text-[#BCB5CE] line-clamp-2 mb-4 leading-relaxed">
                  {dest.summary}
                </p>

                {/* Suitability & Rank Strip */}
                <div className="grid grid-cols-2 gap-2 py-2.5 border-t border-[rgba(182,154,232,0.15)] text-xs">
                  <div className="flex items-center gap-1.5 text-[#8E87A2]">
                    <Sun className="w-3.5 h-3.5 text-[#C7F36B]" />
                    <span>
                      <strong className="text-[#F3F1FA] font-mono">{seasonalScore}</strong>/100 {selectedSeason} Fit
                    </span>
                  </div>
                  <div className="text-right text-[#8E87A2]">
                    Search <span className="text-[#C7F36B] font-mono font-bold">{dest.searchGrowthYoY}</span>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-[rgba(182,154,232,0.15)] flex items-center justify-between text-xs">
                  <span className="text-[11px] text-[#8E87A2]">
                    Rank <strong className="text-[#F3F1FA] font-mono">#{dest.rank}</strong> in Global Velocity
                  </span>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCopilot(
                        `Analyze tourism trend projections, seasonal weather suitability, and search momentum for ${dest.name}, ${dest.country}.`
                      );
                    }}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#C7F36B] hover:text-[#B69AE8] transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Copilot Audit</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
};
