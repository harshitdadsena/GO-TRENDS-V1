import React, { useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import { DashboardView } from './Sidebar';
import { DESTINATION_CATALOG } from '../services/destinationService';
import { INDIA_DESTINATIONS } from '../services/indiaDestinationService';
import { TOURISM_EVENTS } from '../services/eventService';

interface TopNavProps {
  currentView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  onOpenCopilot: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({ currentView, onSelectView }) => {
  const [showExportModal, setShowExportModal] = useState<boolean>(false);

  const navLinks: { id: DashboardView; label: string }[] = [
    { id: 'overview', label: 'Overview Cockpit' },
    { id: 'india', label: 'India Discovery' },
    { id: 'map', label: 'Spatial Map' },
    { id: 'predictive', label: 'Predictive Trends' },
    { id: 'weather', label: 'Weather Intel' },
    { id: 'festivals', label: 'Festivals & Events' },
  ];

  const handleExportJSON = () => {
    const reportData = {
      platform: 'GO TRENDS Tourism Intelligence Platform',
      generatedAt: new Date().toISOString(),
      dataProvenance: {
        destinations: 'GO TRENDS destination catalog (static curated benchmarks, NOT live Google Trends)',
        events: 'GO TRENDS events calendar (static curated estimates)',
        weather: 'Open-Meteo API (retrieved live per destination inside the dashboard/Copilot)',
        liveGoogleTrends: 'Requires optional server-side SERPAPI_API_KEY configuration',
      },
      summary: {
        trackedDestinations: DESTINATION_CATALOG.length,
        indiaVerifiedDestinations: INDIA_DESTINATIONS.filter((d) => d.isVerified).length,
        indiaTotalDestinations: INDIA_DESTINATIONS.length,
        trendingDestinations: DESTINATION_CATALOG.filter((d) => d.isTrending).length,
        trackedEvents: TOURISM_EVENTS.length,
      },
      destinations: DESTINATION_CATALOG.map((d) => ({
        id: d.id,
        name: d.name,
        country: d.country,
        category: d.primaryCategory,
        rank: d.rank,
        bestSeason: d.bestSeason,
        catalogSearchBenchmark: d.searchInterestIndex,
        catalogSearchGrowthLabel: d.searchGrowthYoY,
        seasonalSuitability: d.seasonalSuitability,
      })),
      events: TOURISM_EVENTS,
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GO-TRENDS-Intelligence-Report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-8 px-8 h-16 bg-[#21182F]/85 backdrop-blur-md border-b border-[rgba(182,154,232,0.18)] shadow-lg">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          className="text-base font-bold tracking-tight text-[#F3F1FA] whitespace-nowrap shrink-0 flex items-center gap-2"
        >
          <span className="text-brand-gradient">GO TRENDS</span>
          <span className="text-[#B69AE8] text-xs font-mono font-normal">/ SaaS Intel</span>
        </a>

        {/* Zone 2: 4-5 single-line clean text navigation links (No Anomaly tab) */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#BCB5CE]">
          {navLinks.map((link) => (
            <button
              key={link.id}
              onClick={() => onSelectView(link.id)}
              className={`hover:text-[#F3F1FA] transition-colors whitespace-nowrap shrink-0 ${
                currentView === link.id
                  ? 'text-[#C7F36B] font-bold border-b-2 border-[#C7F36B] pb-0.5'
                  : ''
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowExportModal(true)}
            className="px-4 py-2 text-xs font-bold text-[#111018] bg-gradient-to-r from-[#B69AE8] to-[#C7F36B] rounded-xl hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-md"
          >
            <Download className="w-3.5 h-3.5 text-[#111018]" />
            <span>Export Report</span>
          </button>
        </div>
      </header>

      {/* Export Report Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg rounded-2xl plum-card shadow-2xl p-6 bg-[#251D33]">
            <div className="flex items-center justify-between pb-3 border-b border-[rgba(182,154,232,0.2)] mb-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#C7F36B]" />
                <h3 className="text-sm font-bold text-[#F3F1FA]">
                  Export Tourism Intelligence Briefing
                </h3>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="p-1 rounded text-[#8E87A2] hover:text-[#F3F1FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#BCB5CE] mb-6">
              <p>
                Download verified tourism intelligence summary incorporating:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[#B69AE8]">
                <li>{DESTINATION_CATALOG.length} GO TRENDS global catalog hubs and seasonal suitability matrices</li>
                <li>{INDIA_DESTINATIONS.length} India destinations across 28 states &amp; 8 Union Territories</li>
                <li>{TOURISM_EVENTS.length} tracked events with modelled surge multipliers</li>
                <li>Explicit data provenance and static-vs-live disclaimers</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[rgba(182,154,232,0.2)]">
              <button
                onClick={handlePrint}
                className="px-3.5 py-2 rounded-xl bg-[#342749] border border-[rgba(182,154,232,0.25)] text-xs font-semibold text-[#F3F1FA] hover:bg-[#3D2E55] transition-colors flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print View
              </button>
              <button
                onClick={handleExportJSON}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#B69AE8] to-[#C7F36B] text-[#111018] text-xs font-bold hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-md"
              >
                <Download className="w-3.5 h-3.5" />
                Download JSON Dataset
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
