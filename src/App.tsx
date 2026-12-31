import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { DESTINATION_CATALOG, TourismSeason } from './services/destinationService';
import { TOURISM_EVENTS, filterEventsForActiveLocation, EventMatchScope } from './services/eventService';
import {
  ActiveLocation,
  locationFromCatalogDestination,
  formatActiveLocationLabel,
  getActiveLocationKey,
} from './types/location';
import { Sidebar, DashboardView } from './components/Sidebar';
import { TopNav } from './components/TopNav';
import { KpiStrip } from './components/KpiStrip';
import { MapLibreMapWidget } from './components/MapLibreMapWidget';
import { PredictiveSurgeChartWidget } from './components/PredictiveSurgeChartWidget';
import { WeatherWidget } from './components/WeatherWidget';
import { FestivalWidget } from './components/FestivalWidget';
import { DestinationGrid } from './components/DestinationGrid';
import { AiCopilotModal } from './components/AiCopilotModal';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { IndiaDiscoveryPanel } from './components/IndiaDiscoveryPanel';
import {
  INDIA_DESTINATIONS,
  IndiaDestination,
  indiaDestinationToActiveLocation,
} from './services/indiaDestinationService';
import {
  filterAndRankDestinations,
  filterEventsByQuery,
  searchUnifiedDestinations,
  UnifiedSearchResult,
} from './utils/destinationSearch';
import { Sparkles, X, MapPin, Globe, Globe2, ShieldCheck, ArrowRight } from 'lucide-react';

export default function App() {
  const [currentView, setCurrentView] = useState<DashboardView>('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [activeLocation, setActiveLocation] = useState<ActiveLocation>(() =>
    locationFromCatalogDestination(DESTINATION_CATALOG[0])
  );
  const [selectedSeason, setSelectedSeason] = useState<TourismSeason>('Spring');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(false);
  const [copilotInitialPrompt, setCopilotInitialPrompt] = useState<string | undefined>(undefined);
  const [selectedIndiaState, setSelectedIndiaState] = useState<string>('ALL');
  const [focusIndiaNonce, setFocusIndiaNonce] = useState<number>(0);
  const [extraLiveIndiaDestinations, setExtraLiveIndiaDestinations] = useState<IndiaDestination[]>([]);

  const allIndiaDestinations = useMemo(() => {
    if (extraLiveIndiaDestinations.length === 0) return INDIA_DESTINATIONS;
    const seen = new Set(INDIA_DESTINATIONS.map((d) => d.id));
    const extras = extraLiveIndiaDestinations.filter((d) => !seen.has(d.id));
    return extras.length > 0 ? [...INDIA_DESTINATIONS, ...extras] : INDIA_DESTINATIONS;
  }, [extraLiveIndiaDestinations]);

  const handleAddLiveDestinations = useCallback((_stateCode: string, items: IndiaDestination[]) => {
    setExtraLiveIndiaDestinations((prev) => {
      const existing = new Set([...INDIA_DESTINATIONS.map((d) => d.id), ...prev.map((d) => d.id)]);
      const fresh = items.filter((it) => !existing.has(it.id));
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, []);

  const handleFocusMapState = useCallback((code: string) => {
    setSelectedIndiaState(code);
    setFocusIndiaNonce((n) => n + 1);
  }, []);

  const activeCatalogDestination = useMemo(
    () =>
      activeLocation.catalogDestinationId
        ? DESTINATION_CATALOG.find((d) => d.id === activeLocation.catalogDestinationId) ?? null
        : null,
    [activeLocation.catalogDestinationId]
  );

  const activeIndiaDestination = useMemo(() => {
    if (activeLocation.indiaDestinationId) {
      return allIndiaDestinations.find((d) => d.id === activeLocation.indiaDestinationId) ?? null;
    }
    return null;
  }, [activeLocation.indiaDestinationId, allIndiaDestinations]);

  const handleSelectLocation = useCallback((loc: ActiveLocation) => {
    setActiveLocation(loc);
  }, []);

  const handleSelectUnifiedResult = useCallback((result: UnifiedSearchResult) => {
    if (result.kind === 'catalog' && result.catalogDest) {
      handleSelectLocation(locationFromCatalogDestination(result.catalogDest));
    } else if (result.kind === 'india' && result.indiaDest) {
      handleSelectLocation(indiaDestinationToActiveLocation(result.indiaDest));
    }
  }, [handleSelectLocation]);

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

  const openCopilotWithPrompt = useCallback((prompt?: string) => {
    setCopilotInitialPrompt(prompt);
    setIsCopilotOpen(true);
  }, []);

  const handleSelectView = (view: DashboardView) => {
    if (view !== currentView) {
      setSearchQuery('');
      setCurrentView(view);
    }
  };

  // Filtered destinations using shared case-insensitive, partial, ranked search
  const filteredDestinations = useMemo(
    () => filterAndRankDestinations(DESTINATION_CATALOG, searchQuery),
    [searchQuery]
  );

  // Unified global + 418+ India destination search results
  const unifiedSearchResults = useMemo(
    () => searchUnifiedDestinations(searchQuery, DESTINATION_CATALOG, allIndiaDestinations, 16),
    [searchQuery, allIndiaDestinations]
  );

  // Events strictly follow search query if active, otherwise activeLocation
  const { events: filteredEvents, scope: eventMatchScope } = useMemo<{
    events: typeof TOURISM_EVENTS;
    scope: EventMatchScope | 'search';
  }>(() => {
    if (searchQuery.trim().length > 0) {
      return {
        events: filterEventsByQuery(TOURISM_EVENTS, searchQuery),
        scope: 'search',
      };
    }
    return filterEventsForActiveLocation(TOURISM_EVENTS, activeLocation);
  }, [searchQuery, activeLocation]);

  const weatherLocations = useMemo<ActiveLocation[]>(() => {
    if (searchQuery.trim().length > 0) {
      return filteredDestinations.map(locationFromCatalogDestination);
    }
    if (activeLocation.source === 'geocoded') {
      return [
        activeLocation,
        ...DESTINATION_CATALOG.slice(0, 3).map(locationFromCatalogDestination),
      ];
    }
    const others = DESTINATION_CATALOG.filter(
      (d) => d.id !== activeLocation.catalogDestinationId
    ).slice(0, 3);
    return [activeLocation, ...others.map(locationFromCatalogDestination)];
  }, [searchQuery, filteredDestinations, activeLocation]);

  const activeLocationLabel = formatActiveLocationLabel(activeLocation);

  return (
    <div className="min-h-screen text-[#F3F1FA] flex font-sans selection:bg-[#B69AE8]/30 selection:text-[#C7F36B]">
      {/* Collapsible Sidebar (Clean, balanced layout without Anomaly tab) */}
      <Sidebar
        currentView={currentView}
        onSelectView={handleSelectView}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        onOpenCopilot={() => openCopilotWithPrompt()}
      />

      {/* Main Workspace Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract Navigation */}
        <TopNav
          currentView={currentView}
          onSelectView={handleSelectView}
          onOpenCopilot={() => openCopilotWithPrompt()}
        />

        {/* Content Viewport with atmospheric Midnight Violet & Plum gradient */}
        <main className="flex-1 p-6 lg:p-8 space-y-8 max-w-[1600px] w-full mx-auto">
          {/* Welcome & Global Filter Header */}
          <div className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F3F1FA]">
                    Tourism Intelligence & Predictive Cockpit
                  </h1>
                  <span className="hidden sm:inline-block text-[11px] font-mono px-2.5 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 font-bold">
                    OPEN-METEO LIVE · GEMINI COPILOT
                  </span>
                </div>
                <p className="text-xs text-[#BCB5CE] mt-1">
                  Live Open-Meteo weather telemetry, transparent seasonal models, and source-grounded AI tourism intelligence.
                </p>
              </div>

              {/* Global Search & Seasonal Filter Controls */}
              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                <GlobalSearchBar
                  query={searchQuery}
                  onQueryChange={setSearchQuery}
                  results={unifiedSearchResults}
                  totalCatalogCount={DESTINATION_CATALOG.length}
                  totalIndiaCount={allIndiaDestinations.length}
                  selectedId={
                    activeLocation.indiaDestinationId ||
                    activeLocation.catalogDestinationId ||
                    null
                  }
                  onSelectResult={handleSelectUnifiedResult}
                />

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

            {/* Unified Active Location Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#251D33]/80 border border-[rgba(182,154,232,0.22)] text-xs">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
                  {activeLocation.source === 'catalog' ? (
                    <MapPin className="w-3.5 h-3.5" />
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                </div>
                <span className="text-[#8E87A2] font-mono text-[10px] uppercase tracking-wider">
                  Active Location:
                </span>
                <strong className="text-[#F3F1FA] font-semibold truncate">
                  {activeLocationLabel}
                </strong>
                <span className="text-[10px] font-mono text-[#BCB5CE]">
                  {activeLocation.latitude.toFixed(3)}°, {activeLocation.longitude.toFixed(3)}°
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                    activeLocation.source === 'catalog'
                      ? 'bg-[#C7F36B]/15 text-[#C7F36B] border-[#C7F36B]/30'
                      : activeIndiaDestination?.isVerified
                      ? 'bg-[#C7F36B]/15 text-[#C7F36B] border-[#C7F36B]/30'
                      : 'bg-[#B69AE8]/15 text-[#B69AE8] border-[#B69AE8]/35'
                  }`}
                >
                  {activeIndiaDestination?.isVerified && <ShieldCheck className="w-3 h-3" />}
                  {activeLocation.source === 'catalog'
                    ? 'Catalog Hub'
                    : activeIndiaDestination
                    ? activeIndiaDestination.isVerified
                      ? 'India DB · Verified'
                      : 'India Live · Unverified'
                    : 'Geocoded Location'}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  openCopilotWithPrompt(
                    `Provide a live weather, travel suitability, and available data summary for ${activeLocationLabel} in ${selectedSeason}.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#7655B8]/30 border border-[#B69AE8]/35 text-[#C7F36B] hover:bg-[#7655B8]/50 transition-colors font-semibold text-[11px]"
              >
                <Sparkles className="w-3 h-3" />
                <span>Ask Copilot</span>
              </button>
            </div>
          </div>

          {/* 5 KPI Cards Strip (Global Catalog Portfolio Metrics) */}
          <KpiStrip
            onOpenWeather={() => handleSelectView('weather')}
            onOpenCopilot={(prompt) => openCopilotWithPrompt(prompt)}
          />

          {/* Dynamic View Sections */}
          {currentView === 'overview' && (
            <div className="space-y-8">
              {/* Row 1: Full-Width MapLibre GL Interactive Map */}
              <MapLibreMapWidget
                destinations={DESTINATION_CATALOG}
                activeLocation={activeLocation}
                catalogDestination={activeCatalogDestination}
                onSelectLocation={handleSelectLocation}
                selectedSeason={selectedSeason}
                onSelectSeason={setSelectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
                viewKey={currentView}
                selectedIndiaState={selectedIndiaState}
                onSelectIndiaState={setSelectedIndiaState}
                indiaDestinations={allIndiaDestinations}
                focusIndiaNonce={focusIndiaNonce}
              />

              {/* Compact India-wide Discovery Callout Bar */}
              <div className="plum-card rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4 border border-[rgba(182,154,232,0.25)]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
                    <Globe2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#F3F1FA]">
                        Explore All 28 Indian States &amp; 8 Union Territories
                      </h3>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30">
                        {allIndiaDestinations.length} DESTINATIONS
                      </span>
                    </div>
                    <p className="text-xs text-[#BCB5CE] mt-0.5">
                      Browse state-wise heritage sites, hill stations, waterfalls, beaches, wildlife reserves, and pilgrimage hubs with verified coordinates.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView('india');
                    setFocusIndiaNonce((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#B69AE8] to-[#C7F36B] text-[#111018] hover:opacity-90 transition-opacity shadow-md shrink-0"
                >
                  <span>Open India Discovery</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Row 2: Weather Intelligence (Open-Meteo) & Festivals & Events Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 h-full">
                  <WeatherWidget
                    activeLocation={activeLocation}
                    allDestinations={DESTINATION_CATALOG}
                    onSelectLocation={handleSelectLocation}
                    onOpenCopilot={openCopilotWithPrompt}
                  />
                </div>
                <div className="lg:col-span-5 h-full">
                  <FestivalWidget
                    events={filteredEvents}
                    activeLocation={activeLocation}
                    matchScope={eventMatchScope}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    onSelectDestinationById={(id) => {
                      const found = DESTINATION_CATALOG.find((d) => d.id === id);
                      if (found) handleSelectLocation(locationFromCatalogDestination(found));
                    }}
                    onOpenCopilot={openCopilotWithPrompt}
                  />
                </div>
              </div>

              {/* Row 3: Full-Width Predictive Surge & Demand Modeling Chart */}
              <PredictiveSurgeChartWidget
                activeLocation={activeLocation}
                catalogDestination={activeCatalogDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />

              {/* Row 4: Trending Destinations Grid */}
              <DestinationGrid
                destinations={filteredDestinations}
                selectedDestinationId={activeLocation.catalogDestinationId || null}
                onSelectDestination={(dest) => handleSelectLocation(locationFromCatalogDestination(dest))}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
              />
            </div>
          )}

          {currentView === 'india' && (
            <div className="space-y-6">
              <MapLibreMapWidget
                destinations={DESTINATION_CATALOG}
                activeLocation={activeLocation}
                catalogDestination={activeCatalogDestination}
                onSelectLocation={handleSelectLocation}
                selectedSeason={selectedSeason}
                onSelectSeason={setSelectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
                viewKey={currentView}
                selectedIndiaState={selectedIndiaState}
                onSelectIndiaState={setSelectedIndiaState}
                indiaDestinations={allIndiaDestinations}
                focusIndiaNonce={focusIndiaNonce}
              />
              <IndiaDiscoveryPanel
                selectedStateCode={selectedIndiaState}
                onSelectStateCode={setSelectedIndiaState}
                activeLocation={activeLocation}
                onSelectLocation={handleSelectLocation}
                onFocusMapState={handleFocusMapState}
                onOpenCopilot={openCopilotWithPrompt}
                extraLiveDestinations={extraLiveIndiaDestinations}
                onAddLiveDestinations={handleAddLiveDestinations}
              />
            </div>
          )}

          {currentView === 'map' && (
            <div className="space-y-6">
              <MapLibreMapWidget
                destinations={DESTINATION_CATALOG}
                activeLocation={activeLocation}
                catalogDestination={activeCatalogDestination}
                onSelectLocation={handleSelectLocation}
                selectedSeason={selectedSeason}
                onSelectSeason={setSelectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
                viewKey={currentView}
                selectedIndiaState={selectedIndiaState}
                onSelectIndiaState={setSelectedIndiaState}
                indiaDestinations={allIndiaDestinations}
                focusIndiaNonce={focusIndiaNonce}
              />
              <DestinationGrid
                destinations={filteredDestinations}
                selectedDestinationId={activeLocation.catalogDestinationId || null}
                onSelectDestination={(dest) => handleSelectLocation(locationFromCatalogDestination(dest))}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
              />
            </div>
          )}

          {currentView === 'predictive' && (
            <div className="space-y-6">
              <PredictiveSurgeChartWidget
                activeLocation={activeLocation}
                catalogDestination={activeCatalogDestination}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
              />
              <DestinationGrid
                destinations={filteredDestinations}
                selectedDestinationId={activeLocation.catalogDestinationId || null}
                onSelectDestination={(dest) => handleSelectLocation(locationFromCatalogDestination(dest))}
                selectedSeason={selectedSeason}
                onOpenCopilot={openCopilotWithPrompt}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
              />
            </div>
          )}

          {currentView === 'weather' && (
            <div className="space-y-6">
              {searchQuery.trim().length > 0 && (
                <div className="flex items-center justify-between text-xs text-[#BCB5CE]">
                  <span aria-live="polite">
                    Showing <strong className="text-[#C7F36B] font-mono">{weatherLocations.length}</strong>{' '}
                    {weatherLocations.length === 1 ? 'destination' : 'destinations'} matching &ldquo;{searchQuery.trim()}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#251D33] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] hover:border-[#C7F36B] transition-colors"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear search</span>
                  </button>
                </div>
              )}

              {weatherLocations.length === 0 ? (
                <div className="plum-card rounded-2xl p-10 text-center">
                  <p className="text-sm font-semibold text-[#F3F1FA]">No destinations found</p>
                  <p className="text-xs text-[#8E87A2] mt-1">
                    No weather telemetry hubs match &ldquo;{searchQuery.trim()}&rdquo;. Try a different name, state, country, or category.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#2B203D] border border-[rgba(182,154,232,0.3)] text-[#C7F36B] hover:border-[#C7F36B] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear search</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {weatherLocations.map((loc) => (
                    <WeatherWidget
                      key={getActiveLocationKey(loc)}
                      activeLocation={loc}
                      allDestinations={DESTINATION_CATALOG}
                      onSelectLocation={handleSelectLocation}
                      onOpenCopilot={openCopilotWithPrompt}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {currentView === 'festivals' && (
            <div className="space-y-6">
              <FestivalWidget
                events={filteredEvents}
                activeLocation={activeLocation}
                matchScope={eventMatchScope}
                searchQuery={searchQuery}
                onClearSearch={() => setSearchQuery('')}
                onSelectDestinationById={(id) => {
                  const found = DESTINATION_CATALOG.find((d) => d.id === id);
                  if (found) handleSelectLocation(locationFromCatalogDestination(found));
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
        onClose={() => {
          setIsCopilotOpen(false);
          setCopilotInitialPrompt(undefined);
        }}
        activeLocation={activeLocation}
        catalogDestination={activeCatalogDestination}
        selectedSeason={selectedSeason}
        initialPrompt={copilotInitialPrompt}
        onConsumeInitialPrompt={() => setCopilotInitialPrompt(undefined)}
      />
    </div>
  );
}
