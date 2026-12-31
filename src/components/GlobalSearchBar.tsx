import React, { useState, useRef, useEffect, useId } from 'react';
import { Search, X, MapPin } from 'lucide-react';
import { DestinationEntity } from '../services/destinationService';
import { HighlightText } from './HighlightText';

interface GlobalSearchBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  matches: DestinationEntity[];
  totalCount: number;
  selectedDestinationId: string;
  onSelectDestination: (dest: DestinationEntity) => void;
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  query,
  onQueryChange,
  matches,
  totalCount,
  selectedDestinationId,
  onSelectDestination,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const hasQuery = query.trim().length > 0;

  // Reset highlighted option when matches change
  useEffect(() => {
    setActiveIndex(matches.length > 0 && hasQuery ? 0 : -1);
  }, [matches, hasQuery]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelect = (dest: DestinationEntity) => {
    onSelectDestination(dest);
    onQueryChange(dest.name);
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  };

  const handleClear = () => {
    onQueryChange('');
    setActiveIndex(-1);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      if (matches.length > 0) {
        setActiveIndex((prev) => (prev + 1) % matches.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      if (matches.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? matches.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (matches.length > 0 && (isOpen || hasQuery)) {
        e.preventDefault();
        const target = activeIndex >= 0 && matches[activeIndex] ? matches[activeIndex] : matches[0];
        handleSelect(target);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const showDropdown = isOpen && hasQuery;

  return (
    <div ref={containerRef} className="relative w-full sm:w-auto sm:min-w-[260px] md:min-w-[290px]">
      <div className="relative">
        <Search
          className="w-4 h-4 text-[#B69AE8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search destinations by name, state, country, or category"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            showDropdown && activeIndex >= 0 && matches[activeIndex]
              ? `${listboxId}-opt-${matches[activeIndex].id}`
              : undefined
          }
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (hasQuery) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search destination, state, country, category..."
          className="w-full pl-9 pr-14 py-2 text-xs bg-[#2B203D] border border-[rgba(182,154,232,0.25)] focus:border-[#C7F36B] focus:ring-2 focus:ring-[#C7F36B]/20 rounded-xl text-[#F3F1FA] placeholder-[#8E87A2] outline-none transition-colors"
        />

        {/* Result Count + Clear Button */}
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {hasQuery && (
            <span
              className="text-[10px] font-mono text-[#C7F36B] bg-[#21182F] border border-[rgba(182,154,232,0.2)] px-1.5 py-0.5 rounded"
              aria-live="polite"
              title={`${matches.length} of ${totalCount} destinations match`}
            >
              {matches.length}
            </span>
          )}
          {hasQuery && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear global search"
              title="Clear search"
              className="p-0.5 rounded text-[#8E87A2] hover:text-[#F3F1FA] hover:bg-[#3A2E50] transition-colors focus:outline-none focus:ring-1 focus:ring-[#C7F36B]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Autocomplete Suggestions Dropdown */}
      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Destination search suggestions"
          className="absolute top-full left-0 right-0 mt-1.5 rounded-xl bg-[#251D33] border border-[#B69AE8]/30 shadow-2xl z-40 overflow-hidden"
        >
          <div className="px-3 py-1.5 flex items-center justify-between text-[10px] font-mono bg-[#1E1629] border-b border-[rgba(182,154,232,0.18)] text-[#9A92B0]">
            <span>
              {matches.length === 0
                ? 'No destinations found'
                : `${matches.length} matching ${matches.length === 1 ? 'destination' : 'destinations'}`}
            </span>
            <span className="hidden sm:inline text-[#7D7593]">↑↓ · Enter · Esc</span>
          </div>

          {matches.length === 0 ? (
            <div className="px-4 py-4 text-center text-xs text-[#BCB5CE]">
              <p className="font-medium text-[#F3F1FA]">No destinations found</p>
              <p className="text-[11px] text-[#8E87A2] mt-0.5">
                Try searching by name, state, country, or category (e.g., Kyoto, India, Beaches).
              </p>
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-[#3A2E50]/70">
              {matches.map((dest, index) => {
                const isActive = index === activeIndex;
                const isSelected = dest.id === selectedDestinationId;
                return (
                  <button
                    key={dest.id}
                    id={`${listboxId}-opt-${dest.id}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelect(dest)}
                    className={`w-full px-3 py-2.5 text-left transition-colors flex items-center justify-between gap-2 text-xs ${
                      isActive ? 'bg-[#342749]' : 'hover:bg-[#2F2343]'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <MapPin
                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                          isSelected || dest.isTrending ? 'text-[#C7F36B]' : 'text-[#B69AE8]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F3F1FA] truncate">
                          <HighlightText text={dest.name} query={query} />
                        </div>
                        <div className="text-[11px] text-[#9A92B0] truncate">
                          <HighlightText text={`${dest.state}, ${dest.country}`} query={query} />
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0 gap-0.5">
                      <span className="text-[10px] font-mono text-[#B69AE8]">
                        <HighlightText text={dest.primaryCategory} query={query} />
                      </span>
                      <span className="text-[9px] font-mono text-[#8E87A2]">
                        Rank #{dest.rank}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
