import React from 'react';
import { TourismEvent, EventMatchScope } from '../services/eventService';
import { ActiveLocation, formatActiveLocationShort } from '../types/location';
import { Calendar, Sparkles, ChevronRight } from 'lucide-react';

interface FestivalWidgetProps {
  events: TourismEvent[];
  activeLocation?: ActiveLocation;
  matchScope?: EventMatchScope | 'search';
  onSelectDestinationById: (destId: string) => void;
  onOpenCopilot: (prompt?: string) => void;
  searchQuery?: string;
  onClearSearch?: () => void;
}

export const FestivalWidget: React.FC<FestivalWidgetProps> = ({
  events,
  activeLocation,
  matchScope,
  onSelectDestinationById,
  onOpenCopilot,
  searchQuery,
  onClearSearch,
}) => {
  const locationLabel = activeLocation ? formatActiveLocationShort(activeLocation) : '';

  const subtitle = (() => {
    if (searchQuery && searchQuery.trim()) {
      return `Filtered by "${searchQuery.trim()}"`;
    }
    if (!activeLocation) {
      return 'Surge catalysts & cultural gatherings';
    }
    if (matchScope === 'local') {
      return `Catalog events in ${locationLabel}`;
    }
    if (matchScope === 'regional') {
      return `No city-level match; showing regional catalog events for ${activeLocation.country}`;
    }
    return `No catalog events listed for ${locationLabel}`;
  })();

  return (
    <div className="rounded-2xl plum-card p-5 shadow-xl flex flex-col justify-between h-full">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[rgba(182,154,232,0.18)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                  Tourism Events &amp; Festivals
                </h3>
                {matchScope && matchScope !== 'search' && (
                  <span
                    className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                      matchScope === 'local'
                        ? 'bg-[#C7F36B]/10 border-[#C7F36B]/30 text-[#C7F36B]'
                        : matchScope === 'regional'
                        ? 'bg-[#B69AE8]/15 border-[#B69AE8]/30 text-[#B69AE8]'
                        : 'bg-amber-500/10 border-amber-400/30 text-amber-300'
                    }`}
                  >
                    {matchScope === 'local'
                      ? 'LOCAL'
                      : matchScope === 'regional'
                      ? 'REGIONAL'
                      : 'NO MATCH'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8E87A2] truncate">{subtitle}</p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-[#B69AE8] shrink-0" aria-live="polite">
            {events.length} {events.length === 1 ? 'Event' : 'Events'}
          </span>
        </div>

        {/* Events List */}
        {events.length === 0 ? (
          <div className="my-6 p-5 rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.18)] text-center space-y-2">
            <p className="text-xs font-semibold text-[#F3F1FA]">
              {searchQuery?.trim()
                ? 'No matching events found'
                : activeLocation
                ? `No tracked events for ${locationLabel}`
                : 'No tracked events available'}
            </p>
            <p className="text-[11px] text-[#8E87A2]">
              {searchQuery?.trim()
                ? `No tracked festivals matched "${searchQuery.trim()}".`
                : 'The GO TRENDS static event calendar only tracks 7 curated global festivals. No local festivals are fabricated for uncataloged cities.'}
            </p>
            {onClearSearch && searchQuery?.trim() && (
              <button
                type="button"
                onClick={onClearSearch}
                className="mt-1 inline-flex items-center px-3 py-1 rounded-lg bg-[#342749] border border-[rgba(182,154,232,0.3)] text-[11px] font-semibold text-[#C7F36B] hover:border-[#C7F36B] transition-colors"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 mt-3 max-h-[360px] overflow-y-auto pr-1">
            {events.map((ev) => {
              const surgePercent = Math.round((ev.surgeMultiplier - 1) * 100);

              return (
                <div
                  key={ev.id}
                  onClick={() => onSelectDestinationById(ev.destinationId)}
                  className="p-3 rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.18)] hover:border-[#C7F36B]/40 transition-all cursor-pointer group shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <h4 className="text-xs font-bold text-[#F3F1FA] group-hover:text-[#C7F36B] transition-colors">
                        {ev.name}
                      </h4>
                      <div className="flex items-center gap-2 text-[11px] text-[#8E87A2] mt-0.5 flex-wrap">
                        <span>{ev.destinationName} ({ev.stateOrRegion})</span>
                        <span>·</span>
                        <span>{ev.startDate} - {ev.endDate}</span>
                      </div>
                    </div>

                    <span className="text-[11px] font-mono font-bold text-[#C7F36B] px-2 py-0.5 rounded bg-[#C7F36B]/10 border border-[#C7F36B]/20 whitespace-nowrap">
                      +{surgePercent}% Est.
                    </span>
                  </div>

                  <p className="text-[11px] text-[#BCB5CE] line-clamp-1 mb-2">
                    {ev.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-[#8E87A2] pt-2 border-t border-[rgba(182,154,232,0.15)]">
                    <span>Catalog est.: {ev.attendeeProjection}</span>
                    <div className="flex items-center gap-1 text-[#B69AE8] group-hover:translate-x-0.5 transition-transform">
                      <span>Inspect Hub</span>
                      <ChevronRight className="w-3 h-3" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() =>
          onOpenCopilot(
            activeLocation
              ? `Check whether any tracked GO TRENDS festivals apply to ${locationLabel} and summarize the available event data and limitations.`
              : 'Generate a festival calendar report covering all tracked events, their modelled surge multipliers, catalog attendee estimates, and data limitations.'
          )
        }
        className="mt-4 w-full py-2 px-3 text-xs font-semibold rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.25)] hover:border-[#C7F36B]/50 text-[#C7F36B] transition-colors flex items-center justify-center gap-1.5 shadow"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Analyze Event Impact With AI
      </button>
    </div>
  );
};
