import React from 'react';
import { TourismEvent } from '../services/eventService';
import { Calendar, Sparkles, ChevronRight } from 'lucide-react';

interface FestivalWidgetProps {
  events: TourismEvent[];
  onSelectDestinationById: (destId: string) => void;
  onOpenCopilot: (prompt?: string) => void;
}

export const FestivalWidget: React.FC<FestivalWidgetProps> = ({
  events,
  onSelectDestinationById,
  onOpenCopilot,
}) => {
  return (
    <div className="rounded-2xl plum-card p-5 shadow-xl flex flex-col justify-between h-full">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[rgba(182,154,232,0.18)]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#C7F36B]/15 border border-[#C7F36B]/30 flex items-center justify-center text-[#C7F36B]">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                Upcoming Tourism Events & Festivals
              </h3>
              <p className="text-[11px] text-[#8E87A2]">Surge catalysts & cultural gatherings</p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-[#B69AE8]">
            {events.length} Tracked
          </span>
        </div>

        {/* Events List */}
        <div className="space-y-3 mt-3">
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
                    <div className="flex items-center gap-2 text-[11px] text-[#8E87A2] mt-0.5">
                      <span>{ev.destinationName} ({ev.stateOrRegion})</span>
                      <span>·</span>
                      <span>{ev.startDate} - {ev.endDate}</span>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono font-bold text-[#C7F36B] px-2 py-0.5 rounded bg-[#C7F36B]/10 border border-[#C7F36B]/20 whitespace-nowrap">
                    +{surgePercent}% Surge
                  </span>
                </div>

                <p className="text-[11px] text-[#BCB5CE] line-clamp-1 mb-2">
                  {ev.description}
                </p>

                <div className="flex items-center justify-between text-[11px] text-[#8E87A2] pt-2 border-t border-[rgba(182,154,232,0.15)]">
                  <span>Projection: {ev.attendeeProjection}</span>
                  <div className="flex items-center gap-1 text-[#B69AE8] group-hover:translate-x-0.5 transition-transform">
                    <span>Inspect Hub</span>
                    <ChevronRight className="w-3 h-3" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <button
        onClick={() => onOpenCopilot('Generate a festival surge calendar report for all major cultural events and predict seasonal demand spikes.')}
        className="mt-4 w-full py-2 px-3 text-xs font-semibold rounded-xl bg-[#251D33] border border-[rgba(182,154,232,0.25)] hover:border-[#C7F36B]/50 text-[#C7F36B] transition-colors flex items-center justify-center gap-1.5 shadow"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Analyze Event Impact With AI
      </button>
    </div>
  );
};
