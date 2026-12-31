import React, { useState, useMemo, useEffect } from 'react';
import { DESTINATION_CATALOG, DestinationEntity, TourismSeason } from './services/destinationService';
import { TOURISM_EVENTS } from './services/eventService';
import { Sidebar, DashboardView } from './components/Sidebar';
import { TopNav } from './components/TopNav';
import { KpiStrip } from './components/KpiStrip';
import { MapLibreMapWidget } from './components/MapLibreMapWidget';
import { PredictiveSurgeChartWidget } from './components/PredictiveSurgeChartWidget';
import { WeatherWidget } from './components/WeatherWidget';
import { FestivalWidget } from './components/FestivalWidget';
import { DestinationGrid } from './components/DestinationGrid';
import { AiCopilotModal } from './components/AiCopilotModal';
import { Search, Sparkles, Filter, RefreshCw, Compass } from 'lucide-react';

export default function App() {
  const [currentView, setCurrentView] = useState<DashboardView>('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [selectedDestination, setSelectedDestination] = useState<DestinationEntity>(DESTINATION_CATALOG[0]);
  const [selectedSeason, setSelectedSeason] = useState<TourismSeason>('Spring');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(false);
  const [copilotInitialPrompt, setCopilotInitialPrompt] = useState<string | undefined>(undefined);

  // Keyboard shortcut for Copilot (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCopilotOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openCopilotWithPrompt = (prompt?: string) => {
    setCopilotInitialPrompt(prompt);
    setIsCopilotOpen(true);
  };

  // Filtered destinations based on Search and Season
  const filteredDestinations = useMemo(() => {
    return DESTINATION_CATALOG.filter((d) => {
      const query = searchQuery.toLowerCase().trim();
      if (!query) return true;
      return (
        d.name.toLowerCase().includes(query) ||
        d.state.toLowerCase().includes(query) ||
        d.country.toLowerCase().includes(query) ||
        d.primaryCategory.toLowerCase().includes(query)
      );
    });
  }, [searchQuery]);

  return (
    <div className="min-h-screen text-[#F3F1FA] flex font-sans selection:bg-[#B69AE8]/30 selection:text-[#C7F36B]">
      {/* Collapsible Sidebar (Clean, balanced layout without Anomaly tab) */}
      <Sidebar
        currentView={currentView}
        onSelectView={setCurrentView}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        onOpenCopilot={() => openCopilotWithPrompt()}
      />

      {/* Main Workspace Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract Navigation */}
        <TopNav
          currentView={currentView}
          onSelectView={setCurrentView}
          onOpenCopilot={() => openCopilotWithPrompt()}
        />

        {/* Content Viewport with atmospheric Midnight Violet & Plum gradient */}
        <main className="flex-1 p-6 lg:p-8 space-y-8 max-w-[1600px] w-full mx-auto">
          {/* Welcome & Global Filter Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-2">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F3F1FA]">
                  Tourism Intelligence & Predictive Cockpit
                </h1>
                <span className="hidden sm:inline-block text-[11px] font-mono px-2.5 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 font-bold">
                  OPEN-METEO + GOOGLE TRENDS READY
                </span>
              </div>
              <p className="text-xs text-[#BCB5CE] mt-1">
                Real-time Open-Meteo atmospheric telemetry, seasonal suitability scoring, and Google Trends search momentum.
              </p>
            </div>

            {/* Global Search & Seasonal Filter Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Destination Search */}
              <div className="relative min-w-[240px]">
                <Search className="w-4 h-4 text-[#B69AE8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search destinations, categories..."
                  className="w-full pl-9 pr-4 py-2 text-xs bg-[#2B203D] border border-[rgba(182,154,232,0.25)] focus:border-[#C7F36B] rounded-xl text-[#F3F1FA] placeholder-[#8E87A2] outline-none transition-colors"
                />
              </div>

              {/* Seasonal Segmented Tabs */}
              <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-xl text-xs">
                {(['Spring', 'Summer', 'Monsoon', 'Autumn', 'Winter'] as const).map((season) => (
                  <button
                    key={season}
                    onClick={() => setSelectedSeason(season)}
                    className={`px-3 py-1.5 font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      selectedSeason === season
                        ? 'bg-gradient-to-r from-[#7655B8] to-[#C7F36B] text-[#111018] shadow-sm'
                        : 'text-[#BCB5CE] hover:text-[#F3F1FA]'
                    }`}
                  >
                    {season}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5 KPI Cards Strip (No Anomaly card; features Weather Suitability Index) */}
          <KpiStrip
            onOpenWeather={() => setCurrentView('weather')}
            onOpenCopilot={(prompt) => openCopilotWithPrompt(prompt)}
          />

          {/* Dynamic View Sections */}
          {currentView === 'overview' && (
            <div className="space-y-8">
              {/* Row 1: Full-Width MapLibre GL Interactive Map */}
              <MapLibreMapWidget
                destinations={filteredDestinations}
                selectedDestination={selectedDestination}
                onSelectDestination={setSelectedDestination}
                selectedSeason={selectedSeason}
                onSelectSeason={setSelectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />

              {/* Row 2: Weather Intelligence (Open-Meteo) & Festivals & Events Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 h-full">
                  <WeatherWidget
                    destination={selectedDestination}
                    allDestinations={DESTINATION_CATALOG}
                    onSelectDestination={setSelectedDestination}
                    onOpenCopilot={openCopilotWithPrompt}
                  />
                </div>
                <div className="lg:col-span-5 h-full">
                  <FestivalWidget
                    events={TOURISM_EVENTS}
                    onSelectDestinationById={(id) => {
                      const found = DESTINATION_CATALOG.find((d) => d.id === id);
                      if (found) setSelectedDestination(found);
                    }}
                    onOpenCopilot={openCopilotWithPrompt}
                  />
                </div>
              </div>

              {/* Row 3: Full-Width Predictive Surge & Demand Modeling Chart */}
              <PredictiveSurgeChartWidget
                selectedDestination={selectedDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />

              {/* Row 4: Trending Destinations Grid */}
              <DestinationGrid
                destinations={filteredDestinations}
                selectedDestination={selectedDestination}
                onSelectDestination={setSelectedDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />
            </div>
          )}

          {currentView === 'map' && (
            <div className="space-y-6">
              <MapLibreMapWidget
                destinations={filteredDestinations}
                selectedDestination={selectedDestination}
                onSelectDestination={setSelectedDestination}
                selectedSeason={selectedSeason}
                onSelectSeason={setSelectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />
              <DestinationGrid
                destinations={filteredDestinations}
                selectedDestination={selectedDestination}
                onSelectDestination={setSelectedDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />
            </div>
          )}

          {currentView === 'predictive' && (
            <div className="space-y-6">
              <PredictiveSurgeChartWidget
                selectedDestination={selectedDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />
              <DestinationGrid
                destinations={filteredDestinations}
                selectedDestination={selectedDestination}
                onSelectDestination={setSelectedDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />
            </div>
          )}

          {currentView === 'weather' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {DESTINATION_CATALOG.slice(0, 4).map((d) => (
                  <WeatherWidget
                    key={d.id}
                    destination={d}
                    allDestinations={DESTINATION_CATALOG}
                    onSelectDestination={setSelectedDestination}
                    onOpenCopilot={openCopilotWithPrompt}
                  />
                ))}
              </div>
            </div>
          )}

          {currentView === 'festivals' && (
            <div className="space-y-6">
              <FestivalWidget
                events={TOURISM_EVENTS}
                onSelectDestinationById={(id) => {
                  const found = DESTINATION_CATALOG.find((d) => d.id === id);
                  if (found) setSelectedDestination(found);
                }}
                onOpenCopilot={openCopilotWithPrompt}
              />
            </div>
          )}
        </main>
      </div>

      {/* Persistent Floating AI Copilot Trigger (Bottom-Right) */}
      <div className="fixed bottom-6 right-6 z-40">
        <button
          onClick={() => openCopilotWithPrompt()}
          className="group relative flex items-center gap-3 px-4 py-3 rounded-full bg-[#251D33] border border-[rgba(182,154,232,0.3)] hover:border-[#C7F36B] shadow-[0_10px_35px_rgba(10,8,16,0.6)] transition-all duration-300 hover:scale-105"
        >
          {/* Subtle signature Wisteria Purple to Lime Green gradient pulse */}
          <div className="absolute inset-0 rounded-full bg-gradient-to-r from-[#B69AE8]/25 via-[#7655B8]/25 to-[#C7F36B]/25 blur-sm -z-10 group-hover:opacity-100 transition-opacity" />

          <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#7655B8] to-[#C7F36B] p-0.5 flex items-center justify-center">
            <div className="w-full h-full rounded-full bg-[#1A1426] flex items-center justify-center text-[#C7F36B]">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="text-left">
            <span className="text-xs font-bold text-[#F3F1FA] block leading-tight">
              Tourism Copilot
            </span>
            <span className="text-[10px] text-[#C7F36B] font-mono block">
              Weather & Trends AI
            </span>
          </div>

          <span className="text-[10px] font-mono text-[#C7F36B] bg-[#1B1527] border border-[#C7F36B]/30 px-1.5 py-0.5 rounded ml-1">
            ⌘K
          </span>
        </button>
      </div>

      {/* Floating AI Copilot Modal Dialog */}
      <AiCopilotModal
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        selectedDestination={selectedDestination}
        initialPrompt={copilotInitialPrompt}
      />
    </div>
  );
}
