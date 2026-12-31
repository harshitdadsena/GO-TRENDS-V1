import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  INDIA_DISCOVERY_CATEGORIES,
  INDIA_STATE_BY_CODE,
} from '../data/indiaStates';
import {
  INDIA_DESTINATIONS,
  IndiaDestination,
  filterIndiaDestinations,
  getIndiaStateSummaries,
  indiaDestinationToActiveLocation,
  isDuplicateIndiaDestinationName,
} from '../services/indiaDestinationService';
import { ActiveLocation } from '../types/location';
import { HighlightText } from './HighlightText';
import {
  Search,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Sparkles,
  Loader2,
  X,
  Radar,
  Check,
  Globe2,
} from 'lucide-react';

interface IndiaDiscoveryPanelProps {
  selectedStateCode: string; // 'ALL' or 2-letter code
  onSelectStateCode: (code: string) => void;
  activeLocation: ActiveLocation;
  onSelectLocation: (loc: ActiveLocation) => void;
  onFocusMapState?: (code: string) => void;
  onOpenCopilot?: (prompt?: string) => void;
  extraLiveDestinations?: IndiaDestination[];
  onAddLiveDestinations?: (stateCode: string, items: IndiaDestination[]) => void;
  compact?: boolean;
}

const PAGE_SIZE = 18;

export const IndiaDiscoveryPanel: React.FC<IndiaDiscoveryPanelProps> = ({
  selectedStateCode,
  onSelectStateCode,
  activeLocation,
  onSelectLocation,
  onFocusMapState,
  onOpenCopilot,
  extraLiveDestinations = [],
  onAddLiveDestinations,
  compact = false,
}) => {
  const [rawSearch, setRawSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);

  // Searchable State / UT dropdown state
  const [stateDropdownOpen, setStateDropdownOpen] = useState<boolean>(false);
  const [stateSearch, setStateSearch] = useState<string>('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Live OSM / Wikipedia discovery state
  const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
  const [discoverStatus, setDiscoverStatus] = useState<{
    stateCode: string;
    message: string;
    isError?: boolean;
  } | null>(null);
  const discoverAbortRef = useRef<AbortController | null>(null);

  // Debounce in-panel search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch);
      setPage(1);
    }, 180);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  // Reset pagination when state/category/verified filter changes
  useEffect(() => {
    setPage(1);
  }, [selectedStateCode, selectedCategory, verifiedOnly]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setStateDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Abort live discovery on unmount
  useEffect(() => {
    return () => {
      discoverAbortRef.current?.abort();
    };
  }, []);

  // Combine verified local records with any user-fetched live unverified discoveries
  const allDestinations = useMemo(() => {
    if (extraLiveDestinations.length === 0) return INDIA_DESTINATIONS;
    const seen = new Set(INDIA_DESTINATIONS.map((d) => d.id));
    const extras = extraLiveDestinations.filter((d) => !seen.has(d.id));
    return extras.length > 0 ? [...INDIA_DESTINATIONS, ...extras] : INDIA_DESTINATIONS;
  }, [extraLiveDestinations]);

  const stateSummaries = useMemo(
    () => getIndiaStateSummaries(extraLiveDestinations),
    [extraLiveDestinations]
  );

  const statesCount = useMemo(
    () => stateSummaries.filter((s) => s.type === 'State').length,
    [stateSummaries]
  );
  const utsCount = useMemo(
    () => stateSummaries.filter((s) => s.type === 'Union Territory').length,
    [stateSummaries]
  );
  const verifiedTotal = useMemo(
    () => allDestinations.filter((d) => d.isVerified).length,
    [allDestinations]
  );
  const unverifiedTotal = allDestinations.length - verifiedTotal;

  const selectedStateMeta =
    selectedStateCode !== 'ALL' ? INDIA_STATE_BY_CODE.get(selectedStateCode) ?? null : null;

  const filteredStateSummaries = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return stateSummaries;
    return stateSummaries.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase() === q ||
        s.capital.toLowerCase().includes(q) ||
        (s.aliases || []).some((a) => a.toLowerCase().includes(q))
    );
  }, [stateSummaries, stateSearch]);

  const groupedStates = useMemo(
    () => filteredStateSummaries.filter((s) => s.type === 'State'),
    [filteredStateSummaries]
  );
  const groupedUTs = useMemo(
    () => filteredStateSummaries.filter((s) => s.type === 'Union Territory'),
    [filteredStateSummaries]
  );

  const filteredDestinations = useMemo(
    () =>
      filterIndiaDestinations(
        {
          stateCode: selectedStateCode,
          category: selectedCategory,
          query: debouncedSearch,
          verifiedOnly,
        },
        allDestinations
      ),
    [selectedStateCode, selectedCategory, debouncedSearch, verifiedOnly, allDestinations]
  );

  const effectivePageSize = compact ? 6 : PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(filteredDestinations.length / effectivePageSize));
  const safePage = Math.min(page, totalPages);
  const visibleDestinations = useMemo(() => {
    const start = (safePage - 1) * effectivePageSize;
    return filteredDestinations.slice(start, start + effectivePageSize);
  }, [filteredDestinations, safePage, effectivePageSize]);

  const handleChooseState = (code: string) => {
    onSelectStateCode(code);
    setStateDropdownOpen(false);
    setStateSearch('');
    setDiscoverStatus(null);
    if (onFocusMapState) {
      onFocusMapState(code);
    }
  };

  const handleDiscoverMoreLive = async () => {
    if (!selectedStateMeta || isDiscovering) return;

    discoverAbortRef.current?.abort();
    const controller = new AbortController();
    discoverAbortRef.current = controller;

    setIsDiscovering(true);
    setDiscoverStatus(null);

    try {
      const res = await fetch(
        `/api/india/discover?state=${encodeURIComponent(selectedStateMeta.code)}`,
        { signal: controller.signal }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const items: IndiaDestination[] = Array.isArray(data?.items) ? data.items : [];
      if (items.length > 0 && onAddLiveDestinations) {
        onAddLiveDestinations(selectedStateMeta.code, items);
      }
      setDiscoverStatus({
        stateCode: selectedStateMeta.code,
        message:
          items.length > 0
            ? `Added ${items.length} live ${data.cached ? 'cached ' : ''}suggestions from ${data.source} (tagged Unverified).`
            : data?.note || `No additional live entries returned for ${selectedStateMeta.name}.`,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setDiscoverStatus({
        stateCode: selectedStateMeta.code,
        isError: true,
        message: err?.message || 'Unable to reach live discovery endpoint.',
      });
    } finally {
      setIsDiscovering(false);
    }
  };

  return (
    <section className="plum-card rounded-2xl overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[rgba(182,154,232,0.18)] bg-[#21182F]/90 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
            <Globe2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#F3F1FA]">
                India Tourism Discovery Registry
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30">
                {statesCount} STATES · {utsCount} UTs
              </span>
            </div>
            <p className="text-xs text-[#BCB5CE] mt-0.5">
              {allDestinations.length} destinations indexed ·{' '}
              <span className="text-[#C7F36B] font-mono">{verifiedTotal} verified</span>
              {unverifiedTotal > 0 && (
                <>
                  {' '}
                  · <span className="text-amber-300 font-mono">{unverifiedTotal} live unverified</span>
                </>
              )}
              {selectedStateMeta ? ` · Viewing ${selectedStateMeta.name}` : ' · All India'}
            </p>
          </div>
        </div>

        {/* Live Discovery Action (when a state/UT is selected) */}
        <div className="flex flex-wrap items-center gap-2">
          {selectedStateMeta && onAddLiveDestinations && (
            <button
              type="button"
              onClick={handleDiscoverMoreLive}
              disabled={isDiscovering}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#2B203D] border border-[rgba(182,154,232,0.3)] text-[#C7F36B] hover:border-[#C7F36B] transition-colors disabled:opacity-60"
            >
              {isDiscovering ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Radar className="w-3.5 h-3.5" />
              )}
              <span>
                {isDiscovering ? 'Discovering...' : `Discover More Live (${selectedStateMeta.code})`}
              </span>
            </button>
          )}
          {selectedStateMeta && onFocusMapState && (
            <button
              type="button"
              onClick={() => onFocusMapState(selectedStateMeta.code)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#342749] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] hover:border-[#C7F36B] transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-[#B69AE8]" />
              <span>Zoom Map</span>
            </button>
          )}
        </div>
      </div>

      {/* Live discovery status banner */}
      {discoverStatus && discoverStatus.stateCode === selectedStateCode && (
        <div
          className={`px-6 py-2 text-xs border-b border-[rgba(182,154,232,0.15)] flex items-center justify-between gap-2 ${
            discoverStatus.isError
              ? 'bg-amber-950/40 text-amber-200'
              : 'bg-[#1D1629] text-[#BCB5CE]'
          }`}
        >
          <span>{discoverStatus.message}</span>
          <button
            type="button"
            onClick={() => setDiscoverStatus(null)}
            className="text-[#8E87A2] hover:text-[#F3F1FA]"
            aria-label="Dismiss discovery message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="px-6 py-4 border-b border-[rgba(182,154,232,0.15)] bg-[#1B1527]/80 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Searchable State / UT Selector */}
          <div ref={dropdownRef} className="relative w-full sm:w-72">
            <button
              type="button"
              onClick={() => setStateDropdownOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#2B203D] border border-[rgba(182,154,232,0.28)] hover:border-[#C7F36B] text-xs text-[#F3F1FA] transition-colors"
              aria-haspopup="listbox"
              aria-expanded={stateDropdownOpen}
            >
              <span className="truncate flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#C7F36B] shrink-0" />
                {selectedStateMeta ? (
                  <span>
                    <strong className="font-semibold">{selectedStateMeta.name}</strong>{' '}
                    <span className="text-[#9A92B0] font-mono text-[10px]">
                      ({selectedStateMeta.code})
                    </span>
                  </span>
                ) : (
                  <span className="font-medium">All India (28 States · 8 UTs)</span>
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#B69AE8] shrink-0" />
            </button>

            {stateDropdownOpen && (
              <div className="absolute top-full left-0 right-0 mt-1.5 rounded-xl bg-[#251D33] border border-[#B69AE8]/35 shadow-2xl z-30 overflow-hidden">
                <div className="p-2 border-b border-[rgba(182,154,232,0.18)] bg-[#1E1629]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8E87A2] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={stateSearch}
                      onChange={(e) => setStateSearch(e.target.value)}
                      placeholder="Filter state, UT, or code..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#2B203D] border border-[rgba(182,154,232,0.22)] focus:border-[#C7F36B] text-xs text-[#F3F1FA] placeholder-[#8E87A2] outline-none"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#3A2E50]/50">
                  <button
                    type="button"
                    onClick={() => handleChooseState('ALL')}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                      selectedStateCode === 'ALL'
                        ? 'bg-[#342749] text-[#C7F36B] font-semibold'
                        : 'text-[#F3F1FA] hover:bg-[#2F2343]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {selectedStateCode === 'ALL' && <Check className="w-3.5 h-3.5" />}
                      All India
                    </span>
                    <span className="text-[10px] font-mono text-[#B69AE8]">
                      {allDestinations.length}
                    </span>
                  </button>

                  {groupedStates.length > 0 && (
                    <div>
                      <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#B69AE8] bg-[#1E1629]">
                        States ({groupedStates.length})
                      </div>
                      {groupedStates.map((s) => (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => handleChooseState(s.code)}
                          className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors ${
                            selectedStateCode === s.code
                              ? 'bg-[#342749] text-[#C7F36B] font-semibold'
                              : 'text-[#F3F1FA] hover:bg-[#2F2343]'
                          }`}
                        >
                          <span className="truncate">
                            {s.name}{' '}
                            <span className="text-[10px] font-mono text-[#8E87A2]">
                              ({s.code})
                            </span>
                          </span>
                          <span className="text-[10px] font-mono text-[#BCB5CE] shrink-0 ml-2">
                            {s.totalCount}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {groupedUTs.length > 0 && (
                    <div>
                      <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#C7F36B] bg-[#1E1629]">
                        Union Territories ({groupedUTs.length})
                      </div>
                      {groupedUTs.map((s) => (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => handleChooseState(s.code)}
                          className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors ${
                            selectedStateCode === s.code
                              ? 'bg-[#342749] text-[#C7F36B] font-semibold'
                              : 'text-[#F3F1FA] hover:bg-[#2F2343]'
                          }`}
                        >
                          <span className="truncate">
                            {s.name}{' '}
                            <span className="text-[10px] font-mono text-[#8E87A2]">
                              ({s.code})
                            </span>
                          </span>
                          <span className="text-[10px] font-mono text-[#BCB5CE] shrink-0 ml-2">
                            {s.totalCount}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {groupedStates.length === 0 && groupedUTs.length === 0 && (
                    <div className="px-3 py-4 text-center text-xs text-[#8E87A2]">
                      No state or UT matches &ldquo;{stateSearch}&rdquo;.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {selectedStateCode !== 'ALL' && (
            <button
              type="button"
              onClick={() => handleChooseState('ALL')}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs bg-[#251D33] border border-[rgba(182,154,232,0.22)] text-[#BCB5CE] hover:text-[#F3F1FA] hover:border-[#C7F36B] transition-colors"
              title="Reset to All India"
            >
              <X className="w-3.5 h-3.5" />
              <span>All India</span>
            </button>
          )}

          {/* In-panel Search */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#B69AE8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder="Filter by name, district, alias, waterfall, temple..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#2B203D] border border-[rgba(182,154,232,0.25)] focus:border-[#C7F36B] text-xs text-[#F3F1FA] placeholder-[#8E87A2] outline-none transition-colors"
            />
            {rawSearch && (
              <button
                type="button"
                onClick={() => setRawSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E87A2] hover:text-[#F3F1FA]"
                aria-label="Clear India filter search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Verified Only Toggle */}
          <button
            type="button"
            onClick={() => setVerifiedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              verifiedOnly
                ? 'bg-[#C7F36B]/15 text-[#C7F36B] border-[#C7F36B]/40'
                : 'bg-[#251D33] text-[#BCB5CE] border-[rgba(182,154,232,0.2)] hover:text-[#F3F1FA]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Verified only</span>
          </button>
        </div>

        {/* Category Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {['All', ...INDIA_DISCOVERY_CATEGORIES].map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-[#7655B8] to-[#C7F36B] text-[#111018] shadow-sm'
                    : 'bg-[#251D33] text-[#BCB5CE] border border-[rgba(182,154,232,0.16)] hover:text-[#F3F1FA] hover:border-[#B69AE8]/40'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Grid */}
      <div className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-[#9A92B0]">
          <span aria-live="polite">
            Showing{' '}
            <strong className="text-[#C7F36B] font-mono">{visibleDestinations.length}</strong> of{' '}
            <strong className="text-[#F3F1FA] font-mono">{filteredDestinations.length}</strong>{' '}
            matching destinations
            {selectedStateMeta ? ` in ${selectedStateMeta.name}` : ''}
          </span>
          <span className="font-mono text-[10px]">
            Page {safePage} / {totalPages}
          </span>
        </div>

        {visibleDestinations.length === 0 ? (
          <div className="py-12 text-center rounded-xl bg-[#1B1527]/70 border border-[rgba(182,154,232,0.15)]">
            <p className="text-sm font-semibold text-[#F3F1FA]">No matching Indian destinations</p>
            <p className="text-xs text-[#8E87A2] mt-1">
              Adjust your state, category, or search term to explore all {allDestinations.length}{' '}
              destinations.
            </p>
            <button
              type="button"
              onClick={() => {
                setRawSearch('');
                setSelectedCategory('All');
                setVerifiedOnly(false);
                handleChooseState('ALL');
              }}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#2B203D] border border-[rgba(182,154,232,0.3)] text-[#C7F36B] hover:border-[#C7F36B] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset filters</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleDestinations.map((dest) => {
              const isSelected =
                activeLocation.indiaDestinationId === dest.id ||
                activeLocation.catalogDestinationId === dest.id ||
                (activeLocation.name.toLowerCase() === dest.name.toLowerCase() &&
                  Math.abs(activeLocation.latitude - dest.latitude) < 0.02 &&
                  Math.abs(activeLocation.longitude - dest.longitude) < 0.02);
              const isDup = isDuplicateIndiaDestinationName(dest.name);

              return (
                <div
                  key={dest.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectLocation(indiaDestinationToActiveLocation(dest))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectLocation(indiaDestinationToActiveLocation(dest));
                    }
                  }}
                  className={`p-4 rounded-xl bg-[#21182F]/85 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'border-[#C7F36B] ring-1 ring-[#C7F36B]/50 shadow-lg'
                      : 'border-[rgba(182,154,232,0.2)] hover:border-[#B69AE8]/60 hover:bg-[#261C36]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="text-sm font-bold text-[#F3F1FA] truncate">
                            <HighlightText text={dest.name} query={debouncedSearch} />
                          </h3>
                          {isDup && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-200 border border-amber-300/30 shrink-0">
                              {dest.stateCode}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#9A92B0] truncate mt-0.5">
                          <HighlightText
                            text={[
                              dest.district ? `${dest.district} dist.` : null,
                              dest.state,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                            query={debouncedSearch}
                          />
                        </p>
                      </div>

                      {dest.isVerified ? (
                        <span
                          className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30 shrink-0"
                          title={`Source: ${dest.dataSource}`}
                        >
                          <ShieldCheck className="w-2.5 h-2.5" />
                          Verified
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-200 border border-amber-300/30 shrink-0"
                          title={`Unverified live discovery · ${dest.dataSource}`}
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Unverified
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[#BCB5CE] mt-2 line-clamp-2 leading-relaxed">
                      {dest.description}
                    </p>

                    <div className="flex flex-wrap gap-1 mt-2.5">
                      {dest.category.slice(0, 3).map((cat) => (
                        <span
                          key={cat}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#2B203D] text-[#B69AE8] border border-[rgba(182,154,232,0.18)]"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[rgba(182,154,232,0.12)] flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono text-[#8E87A2]">
                      {dest.latitude.toFixed(3)}°, {dest.longitude.toFixed(3)}°
                      {dest.bestSeason ? ` · ${dest.bestSeason}` : ''}
                    </span>
                    {onOpenCopilot && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectLocation(indiaDestinationToActiveLocation(dest));
                          onOpenCopilot(
                            `Provide live Open-Meteo weather, verified destination profile, travel suitability, and available vs unavailable data for ${dest.name}, ${dest.state}, India.`
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[#C7F36B] hover:underline font-semibold shrink-0"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        Ask AI
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-6 pt-4 border-t border-[rgba(182,154,232,0.15)] flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#251D33] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] hover:border-[#C7F36B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <span className="text-xs font-mono text-[#BCB5CE]">
              Page <strong className="text-[#C7F36B]">{safePage}</strong> of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#251D33] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] hover:border-[#C7F36B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
