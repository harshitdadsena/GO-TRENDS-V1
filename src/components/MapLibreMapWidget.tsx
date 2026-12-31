import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

// Fix MapLibre GL Web Worker resolution in Vite & iframe environments
maplibregl.setWorkerUrl(workerUrl);
import {
  DestinationEntity,
  DestinationCategory,
  TourismSeason,
} from '../services/destinationService';
import { DestinationWeatherData, fetchOpenMeteoWeather } from '../services/weatherService';
import { computeExplainableTrendScore } from '../services/trendsService';
import { TOURISM_EVENTS } from '../services/eventService';
import { searchDestinationsGeocoding, GeocodingResult } from '../services/geocodingService';
import { fetchOverpassTourismPOIs, OverpassPOI, POICategory } from '../services/overpassService';
import {
  Compass,
  MapPin,
  Sparkles,
  Search,
  List,
  Map as MapIcon,
  Sun,
  Flame,
  CloudSun,
  Mountain,
  Waves,
  Landmark,
  TreePine,
  Church,
  Calendar,
  X,
  ChevronRight,
  TrendingUp,
  Layers,
  Utensils,
  Hotel,
  Eye,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Info,
} from 'lucide-react';

interface MapLibreMapWidgetProps {
  destinations: DestinationEntity[];
  selectedDestination: DestinationEntity;
  onSelectDestination: (dest: DestinationEntity) => void;
  selectedSeason: TourismSeason;
  onSelectSeason: (season: TourismSeason) => void;
  onOpenCopilot: (prompt?: string) => void;
}

export const MapLibreMapWidget: React.FC<MapLibreMapWidgetProps> = ({
  destinations,
  selectedDestination,
  onSelectDestination,
  selectedSeason,
  onSelectSeason,
  onOpenCopilot,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const destinationMarkersRef = useRef<maplibregl.Marker[]>([]);
  const poiMarkersRef = useRef<maplibregl.Marker[]>([]);

  // State
  const [activeCategory, setActiveCategory] = useState<'All' | DestinationCategory>('All');
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [mapDisplayMode, setMapDisplayMode] = useState<'markers' | 'heatmap'>('markers');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [geocodingResults, setGeocodingResults] = useState<GeocodingResult[]>([]);
  const [weatherData, setWeatherData] = useState<DestinationWeatherData | null>(null);
  const [showInfoPanel, setShowInfoPanel] = useState<boolean>(true);
  const [nearbyPOIs, setNearbyPOIs] = useState<OverpassPOI[]>([]);
  const [isLoadingPOIs, setIsLoadingPOIs] = useState<boolean>(false);
  const [activePOIFilter, setActivePOIFilter] = useState<'All' | POICategory>('All');
  const [showPOILayer, setShowPOILayer] = useState<boolean>(true);

  // Fetch real Open-Meteo weather when destination changes
  useEffect(() => {
    let isCancelled = false;
    fetchOpenMeteoWeather(
      selectedDestination.id,
      selectedDestination.latitude,
      selectedDestination.longitude
    ).then((data) => {
      if (!isCancelled) {
        setWeatherData(data);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [selectedDestination]);

  // Fetch real Overpass API & OpenStreetMap POIs when destination changes
  useEffect(() => {
    let isCancelled = false;
    setIsLoadingPOIs(true);

    fetchOverpassTourismPOIs(
      selectedDestination.id,
      selectedDestination.latitude,
      selectedDestination.longitude
    ).then((pois) => {
      if (!isCancelled) {
        setNearbyPOIs(pois);
        setIsLoadingPOIs(false);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [selectedDestination]);

  // Compute explainable trend score
  const trendScoreBreakdown = useMemo(() => {
    return computeExplainableTrendScore(selectedDestination, selectedSeason, weatherData);
  }, [selectedDestination, selectedSeason, weatherData]);

  // Filter destinations by Category and Search
  const filteredDestinations = useMemo(() => {
    return destinations.filter((dest) => {
      const matchesCategory =
        activeCategory === 'All'
          ? true
          : activeCategory === 'Trending Destinations'
          ? dest.isTrending
          : dest.primaryCategory === activeCategory;

      const matchesSearch =
        dest.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dest.state.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dest.country.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [destinations, activeCategory, searchQuery]);

  // Debounced geocoding search for global queries
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 3) {
      setGeocodingResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      const results = await searchDestinationsGeocoding(searchQuery);
      setGeocodingResults(results);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Initialize MapLibre GL with MapTiler or Dark Matter raster style
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Check optional MapTiler API Key from Vite env
    const mapTilerKey = (import.meta as any).env?.VITE_MAPTILER_API_KEY;
    const hasMapTiler = mapTilerKey && mapTilerKey !== 'MY_MAPTILER_API_KEY' && mapTilerKey.length > 5;

    // Style specification: use MapTiler if available, otherwise fast Carto Dark Matter + OpenStreetMap
    const styleSource: string | maplibregl.StyleSpecification = hasMapTiler
      ? `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${mapTilerKey}`
      : {
          version: 8,
          sources: {
            'carto-dark': {
              type: 'raster',
              tiles: [
                'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
                'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
                'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
              ],
              tileSize: 256,
              attribution: '© OpenStreetMap contributors, © CARTO, © MapTiler',
            },
          },
          layers: [
            {
              id: 'carto-dark-base',
              type: 'raster',
              source: 'carto-dark',
              paint: {
                'raster-saturation': 0.15,
                'raster-contrast': 0.25,
              },
            },
          ],
        };

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: styleSource,
      center: [selectedDestination.longitude, selectedDestination.latitude],
      zoom: 3.5,
      minZoom: 1.5,
      maxZoom: 15,
    });

    map.on('load', () => {
      // Add Seasonal Tourism Heatmap Source & Layer
      const geojsonFeatures = destinations.map((d) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [d.longitude, d.latitude],
        },
        properties: {
          id: d.id,
          name: d.name,
          weight: (d.seasonalSuitability[selectedSeason] || 80) / 100,
        },
      }));

      map.addSource('seasonal-heatmap-source', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: geojsonFeatures,
        },
      });

      map.addLayer({
        id: 'seasonal-heatmap-layer',
        type: 'heatmap',
        source: 'seasonal-heatmap-source',
        layout: {
          visibility: 'none',
        },
        paint: {
          'heatmap-weight': ['get', 'weight'],
          'heatmap-intensity': 1.6,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(33, 24, 47, 0)',
            0.2,
            'rgba(118, 85, 184, 0.4)',
            0.5,
            'rgba(182, 154, 232, 0.7)',
            0.8,
            'rgba(199, 243, 107, 0.9)',
            1,
            'rgba(199, 243, 107, 1)',
          ],
          'heatmap-radius': 55,
          'heatmap-opacity': 0.85,
        },
      });
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Seasonal Heatmap Layer when season or display mode changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !map.isStyleLoaded()) return;

    if (map.getSource('seasonal-heatmap-source')) {
      const geojsonFeatures = destinations.map((d) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [d.longitude, d.latitude],
        },
        properties: {
          id: d.id,
          name: d.name,
          weight: (d.seasonalSuitability[selectedSeason] || 80) / 100,
        },
      }));

      (map.getSource('seasonal-heatmap-source') as maplibregl.GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: geojsonFeatures,
      });
    }

    if (map.getLayer('seasonal-heatmap-layer')) {
      map.setLayoutProperty(
        'seasonal-heatmap-layer',
        'visibility',
        mapDisplayMode === 'heatmap' ? 'visible' : 'none'
      );
    }
  }, [selectedSeason, mapDisplayMode, destinations]);

  // Update Destination Node Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    destinationMarkersRef.current.forEach((m) => m.remove());
    destinationMarkersRef.current = [];

    filteredDestinations.forEach((dest) => {
      const isSelected = dest.id === selectedDestination.id;
      const isTrending = dest.isTrending;
      const suitability = dest.seasonalSuitability[selectedSeason] || 80;

      const el = document.createElement('div');
      el.className = 'custom-map-marker-node cursor-pointer';

      el.innerHTML = `
        <div class="relative group flex items-center justify-center">
          ${
            isTrending
              ? `<div class="absolute -inset-2.5 rounded-full bg-[#C7F36B] opacity-40 animate-ping"></div>`
              : ''
          }
          <div class="w-8 h-8 rounded-full flex items-center justify-center shadow-lg transition-transform duration-200 ${
            isSelected ? 'scale-125 ring-2 ring-[#C7F36B]' : 'hover:scale-110'
          }" style="background: ${isTrending ? '#C7F36B' : '#7655B8'}; border: 2px solid ${
        isSelected ? '#FFFFFF' : '#21182F'
      };">
            <span style="color: ${isTrending ? '#111018' : '#FFFFFF'}; font-size: 11px; font-weight: 800; font-family: monospace;">
              ${suitability}
            </span>
          </div>
          <div class="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold tracking-tight shadow-md" style="background: #21182F; border: 1px solid rgba(182,154,232,0.35); color: #F3F1FA;">
            ${dest.name}
          </div>
        </div>
      `;

      el.addEventListener('click', () => {
        onSelectDestination(dest);
        setShowInfoPanel(true);
        map.flyTo({
          center: [dest.longitude, dest.latitude],
          zoom: 7,
          essential: true,
          duration: 1200,
        });
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([dest.longitude, dest.latitude])
        .addTo(map);

      destinationMarkersRef.current.push(marker);
    });
  }, [filteredDestinations, selectedDestination, selectedSeason, onSelectDestination]);

  // Update Overpass API POI Markers around selected destination
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    poiMarkersRef.current.forEach((m) => m.remove());
    poiMarkersRef.current = [];

    if (!showPOILayer || nearbyPOIs.length === 0) return;

    const filteredPOIs = nearbyPOIs.filter((poi) => {
      if (activePOIFilter === 'All') return true;
      return poi.category === activePOIFilter;
    });

    filteredPOIs.forEach((poi) => {
      const el = document.createElement('div');
      el.className = 'poi-marker-badge cursor-pointer';

      let bg = '#7655B8';
      let symbol = '★';

      if (poi.category === 'Museum') {
        bg = '#B69AE8';
        symbol = '🏛';
      } else if (poi.category === 'Heritage Site') {
        bg = '#7655B8';
        symbol = '🏰';
      } else if (poi.category === 'Nature & Wildlife') {
        bg = '#C7F36B';
        symbol = '🌲';
      } else if (poi.category === 'Religious') {
        bg = '#B69AE8';
        symbol = '⛩';
      } else if (poi.category === 'Adventure & Viewpoint') {
        bg = '#C7F36B';
        symbol = '▲';
      } else if (poi.category === 'Hotel & Resort') {
        bg = '#3D2F54';
        symbol = '🏨';
      } else if (poi.category === 'Restaurant & Food') {
        bg = '#543D75';
        symbol = '🍴';
      }

      el.innerHTML = `
        <div class="group relative flex items-center justify-center">
          <div class="w-6 h-6 rounded-md flex items-center justify-center text-[10px] shadow-md border border-white/20 transition-transform group-hover:scale-125" style="background: ${bg}; color: #111018; font-weight: bold;">
            ${symbol}
          </div>
          <div class="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded text-[10px] shadow-lg pointer-events-none z-20" style="background: #251D33; border: 1px solid rgba(182,154,232,0.4); color: #F3F1FA;">
            ${poi.name} <span class="text-[9px] text-[#C7F36B]">(${poi.category})</span>
          </div>
        </div>
      `;

      const popup = new maplibregl.Popup({ offset: 12, closeButton: false }).setHTML(`
        <div style="font-family: system-ui; font-size: 11px;">
          <strong style="color: #F3F1FA; display: block; font-size: 12px; margin-bottom: 2px;">${poi.name}</strong>
          <span style="color: #C7F36B; font-weight: 600;">${poi.category}</span>
          <p style="color: #8E87A2; font-size: 10px; margin-top: 4px;">Source: ${poi.source}</p>
        </div>
      `);

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([poi.longitude, poi.latitude])
        .setPopup(popup)
        .addTo(map);

      poiMarkersRef.current.push(marker);
    });
  }, [nearbyPOIs, showPOILayer, activePOIFilter]);

  // Zoom / Fly functions
  const handleFlyTo = (dest: DestinationEntity) => {
    onSelectDestination(dest);
    setShowInfoPanel(true);
    mapInstanceRef.current?.flyTo({
      center: [dest.longitude, dest.latitude],
      zoom: 7,
      duration: 1200,
    });
  };

  const handleSelectGeocodedLocation = (geo: GeocodingResult) => {
    mapInstanceRef.current?.flyTo({
      center: [geo.longitude, geo.latitude],
      zoom: 8,
      duration: 1500,
    });
    setGeocodingResults([]);
    setSearchQuery(`${geo.name}, ${geo.country}`);
  };

  const handleResetView = () => {
    mapInstanceRef.current?.flyTo({
      center: [selectedDestination.longitude, selectedDestination.latitude],
      zoom: 3.5,
      duration: 1000,
    });
  };

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();

  const categoryList: { id: 'All' | DestinationCategory; label: string; icon: any }[] = [
    { id: 'All', label: 'All Categories', icon: Layers },
    { id: 'Trending Destinations', label: 'Trending', icon: TrendingUp },
    { id: 'Hill Stations', label: 'Hill Stations', icon: Mountain },
    { id: 'Beaches', label: 'Beaches', icon: Waves },
    { id: 'Wildlife', label: 'Wildlife', icon: TreePine },
    { id: 'Heritage Sites', label: 'Heritage', icon: Landmark },
    { id: 'Adventure Tourism', label: 'Adventure', icon: Compass },
    { id: 'Religious Tourism', label: 'Religious', icon: Church },
    { id: 'Festivals and Events', label: 'Festivals', icon: Calendar },
  ];

  const poiFilters: { id: 'All' | POICategory; label: string }[] = [
    { id: 'All', label: 'All POIs' },
    { id: 'Heritage Site', label: 'Heritage' },
    { id: 'Attraction', label: 'Attractions' },
    { id: 'Nature & Wildlife', label: 'Nature' },
    { id: 'Adventure & Viewpoint', label: 'Adventure' },
    { id: 'Religious', label: 'Religious' },
    { id: 'Hotel & Resort', label: 'Hotels' },
    { id: 'Restaurant & Food', label: 'Dining' },
  ];

  return (
    <div className="relative w-full rounded-2xl plum-card overflow-hidden shadow-2xl flex flex-col">
      {/* Top Map Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-[rgba(182,154,232,0.18)] bg-[#21182F]/90 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B]">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[#F3F1FA]">
                Tourism Intelligence Spatial Map
              </h2>
              <span className="text-[10px] font-mono font-bold text-[#C7F36B] bg-[#C7F36B]/15 px-2 py-0.5 rounded border border-[#C7F36B]/30">
                MAPLIBRE · OVERPASS · OPEN-METEO
              </span>
            </div>
            <p className="text-xs text-[#BCB5CE]">
              Real OpenStreetMap attractions & telemetry · {filteredDestinations.length} Hubs active
            </p>
          </div>
        </div>

        {/* Global Destination & Geocoding Search */}
        <div className="relative min-w-[260px] max-w-sm flex-1">
          <Search className="w-4 h-4 text-[#B69AE8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search city, state, or destination..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-[#2B203D] border border-[rgba(182,154,232,0.25)] focus:border-[#C7F36B] rounded-xl text-[#F3F1FA] placeholder-[#8E87A2] outline-none transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setGeocodingResults([]);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E87A2] hover:text-[#F3F1FA]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Autocomplete Geocoding Dropdown */}
          {geocodingResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1.5 rounded-xl bg-[#251D33] border border-[#B69AE8]/30 shadow-2xl z-30 overflow-hidden divide-y divide-[#3A2E50]">
              <div className="px-3 py-1.5 text-[10px] text-[#8E87A2] font-mono bg-[#1E1629]">
                Open-Meteo Global Geocoding Results
              </div>
              {geocodingResults.map((geo) => (
                <button
                  key={geo.id}
                  onClick={() => handleSelectGeocodedLocation(geo)}
                  className="w-full px-3 py-2 text-left hover:bg-[#342749] transition-colors flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#F3F1FA]">{geo.name}</span>
                    <span className="text-[#8E87A2] ml-1.5 text-[11px]">
                      {geo.admin1 ? `${geo.admin1}, ` : ''}{geo.country}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[#C7F36B]">
                    {geo.latitude.toFixed(2)}°, {geo.longitude.toFixed(2)}°
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* View Mode & Heatmap Switcher */}
        <div className="flex items-center gap-2">
          {/* Heatmap Toggle */}
          <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-lg text-xs">
            <button
              onClick={() => setMapDisplayMode('markers')}
              className={`px-3 py-1 font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                mapDisplayMode === 'markers'
                  ? 'bg-[#3A2E50] text-[#C7F36B]'
                  : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              <MapPin className="w-3 h-3" />
              <span>Markers</span>
            </button>
            <button
              onClick={() => setMapDisplayMode('heatmap')}
              className={`px-3 py-1 font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                mapDisplayMode === 'heatmap'
                  ? 'bg-[#3A2E50] text-[#C7F36B]'
                  : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              <Flame className="w-3 h-3 text-[#C7F36B]" />
              <span>Heatmap</span>
            </button>
          </div>

          {/* Map / List View Toggle */}
          <div className="flex items-center p-0.5 bg-[#251D33] border border-[rgba(182,154,232,0.2)] rounded-lg text-xs">
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1 font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                viewMode === 'map' ? 'bg-[#3A2E50] text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              <MapIcon className="w-3 h-3" />
              <span>Map</span>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                viewMode === 'list' ? 'bg-[#3A2E50] text-[#C7F36B]' : 'text-[#8E87A2] hover:text-[#F3F1FA]'
              }`}
            >
              <List className="w-3 h-3" />
              <span>List ({filteredDestinations.length})</span>
            </button>
          </div>

          <button
            onClick={() => setShowInfoPanel(!showInfoPanel)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#302440] border border-[rgba(182,154,232,0.25)] text-[#F3F1FA] hover:border-[#C7F36B]/50 transition-colors"
          >
            {showInfoPanel ? 'Hide Intelligence Panel' : 'Show Intelligence Panel'}
          </button>
        </div>
      </div>

      {/* Seasonal Intelligence Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-2.5 bg-[#1B1527] border-b border-[rgba(182,154,232,0.15)] text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[#8E87A2] font-semibold text-[11px] uppercase tracking-wider font-mono">
            Seasonal Matrix:
          </span>
          <div className="flex items-center gap-1">
            {(['Spring', 'Summer', 'Monsoon', 'Autumn', 'Winter'] as const).map((season) => (
              <button
                key={season}
                onClick={() => onSelectSeason(season)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                  selectedSeason === season
                    ? 'bg-gradient-to-r from-[#7655B8] to-[#C7F36B] text-[#111018] shadow-sm'
                    : 'text-[#8E87A2] hover:text-[#F3F1FA] bg-[#251D33]/60'
                }`}
              >
                {season}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {categoryList.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;

            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap flex items-center gap-1 ${
                  isActive
                    ? 'bg-[#3A2E50] text-[#C7F36B] border border-[#C7F36B]/40 shadow-sm'
                    : 'text-[#8E87A2] hover:text-[#F3F1FA] bg-[#21182F]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Overpass POI Sub-Toolbar (When Map is Active) */}
      {viewMode === 'map' && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-2 bg-[#21182F]/75 border-b border-[rgba(182,154,232,0.1)] text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPOILayer(!showPOILayer)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors flex items-center gap-1.5 ${
                showPOILayer
                  ? 'bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30'
                  : 'bg-[#251D33] text-[#8E87A2]'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Nearby POIs ({nearbyPOIs.length})</span>
            </button>

            {showPOILayer && (
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {poiFilters.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setActivePOIFilter(f.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                      activePOIFilter === f.id
                        ? 'bg-[#3A2E50] text-[#F3F1FA] border border-[#B69AE8]/40'
                        : 'text-[#8E87A2] hover:text-[#F3F1FA]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={handleZoomIn}
              className="p-1 rounded bg-[#251D33] text-[#8E87A2] hover:text-[#F3F1FA]"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleZoomOut}
              className="p-1 rounded bg-[#251D33] text-[#8E87A2] hover:text-[#F3F1FA]"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleResetView}
              className="p-1 rounded bg-[#251D33] text-[#8E87A2] hover:text-[#F3F1FA]"
              title="Reset View"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Map Canvas or List View */}
      <div className="relative w-full h-[520px] lg:h-[580px] bg-[#1E172B] overflow-hidden">
        {viewMode === 'map' ? (
          <div
            ref={mapContainerRef}
            className="w-full h-full custom-dark-purple-map select-none"
          />
        ) : (
          /* List View Mode */
          <div className="w-full h-full overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-[#1B1527]">
            {filteredDestinations.map((dest) => {
              const isSelected = dest.id === selectedDestination.id;
              const suitability = dest.seasonalSuitability[selectedSeason] || 80;

              return (
                <div
                  key={dest.id}
                  onClick={() => handleFlyTo(dest)}
                  className={`p-4 rounded-xl plum-card cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[#C7F36B] ring-1 ring-[#C7F36B]/50'
                      : 'hover:border-[#B69AE8]/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#F3F1FA]">{dest.name}</h4>
                      <p className="text-xs text-[#8E87A2]">{dest.state}, {dest.country}</p>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                        dest.isTrending
                          ? 'bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30'
                          : 'bg-[#B69AE8]/15 text-[#B69AE8] border border-[#B69AE8]/30'
                      }`}
                    >
                      {dest.primaryCategory}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs py-2 border-t border-[rgba(182,154,232,0.15)]">
                    <span className="text-[#8E87A2]">Suitability ({selectedSeason})</span>
                    <span className="font-mono font-bold text-[#C7F36B]">{suitability}/100</span>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[rgba(182,154,232,0.15)]">
                    <span className="text-[#8E87A2]">Search Growth</span>
                    <span className="font-mono font-semibold text-[#B69AE8]">{dest.searchGrowthYoY}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Interactive Map Legend (Bottom-Left) */}
        {viewMode === 'map' && (
          <div className="absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-4 bg-[#21182F]/90 border border-[rgba(182,154,232,0.25)] rounded-xl px-4 py-2.5 backdrop-blur-md shadow-2xl text-xs">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#C7F36B] shadow-[0_0_8px_#C7F36B]" />
              <span className="text-[#F3F1FA] font-semibold">Trending Location</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#7655B8]" />
              <span className="text-[#BCB5CE]">Monitored Destination</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#8E87A2]">
              <span className="w-2.5 h-2.5 rounded bg-[#C7F36B]" />
              <span>Overpass POI</span>
            </div>
            <div className="text-[11px] font-mono text-[#8E87A2]">
              Suitability Matrix: <strong className="text-[#C7F36B]">{selectedSeason}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Polished Destination Information Panel */}
      {showInfoPanel && (
        <div className="border-t border-[rgba(182,154,232,0.2)] bg-[#21182F]/95 backdrop-blur-xl p-6 transition-all duration-300">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-[rgba(182,154,232,0.15)]">
            <div>
              <div className="flex items-center gap-3">
                <h3 className="text-xl font-bold tracking-tight text-[#F3F1FA]">
                  {selectedDestination.name}
                </h3>
                <span className="text-xs text-[#8E87A2]">
                  · {selectedDestination.state}, {selectedDestination.country}
                </span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded font-mono font-bold ${
                    selectedDestination.isTrending
                      ? 'bg-[#C7F36B]/15 text-[#C7F36B] border border-[#C7F36B]/30'
                      : 'bg-[#B69AE8]/15 text-[#B69AE8] border border-[#B69AE8]/30'
                  }`}
                >
                  {selectedDestination.primaryCategory}
                </span>
              </div>
              <p className="text-xs text-[#BCB5CE] mt-1 max-w-2xl">
                {selectedDestination.summary}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() =>
                  onOpenCopilot(
                    `Perform a full tourism trend, Open-Meteo weather suitability audit, and Overpass POI dispersal plan for ${selectedDestination.name}, ${selectedDestination.country}.`
                  )
                }
                className="px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#B69AE8] to-[#C7F36B] text-[#111018] hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-md"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Explore With AI Copilot
              </button>
            </div>
          </div>

          {/* Grid of Weather, Trend Score & Overpass Attractions */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
            {/* 1. Real Open-Meteo Current Weather & 7-Day Forecast */}
            <div className="p-4 rounded-xl plum-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-[#8E87A2] mb-1">
                  <span>Current Weather</span>
                  <span className="text-[10px] font-mono text-[#C7F36B]">
                    {weatherData?.isRealData ? 'Live Open-Meteo' : 'Demo Telemetry'}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-bold font-mono text-[#F3F1FA]">
                    {weatherData?.current.temperature ?? 22}°C
                  </span>
                  <span className="text-xs text-[#C7F36B] font-medium">
                    {weatherData?.current.weatherCondition ?? 'Clear Sky'}
                  </span>
                </div>
                <div className="text-[11px] text-[#8E87A2] mt-2 space-y-0.5">
                  <p>Humidity: <strong className="text-[#F3F1FA]">{weatherData?.current.relativeHumidity ?? 55}%</strong></p>
                  <p>Wind: <strong className="text-[#F3F1FA]">{weatherData?.current.windSpeed ?? 12} km/h</strong></p>
                  <p>Cloud Cover: <strong className="text-[#F3F1FA]">{weatherData?.current.cloudCover ?? 20}%</strong></p>
                </div>
              </div>

              {/* 7-Day Micro Forecast */}
              <div className="mt-3 pt-3 border-t border-[rgba(182,154,232,0.15)]">
                <span className="text-[10px] font-mono text-[#8E87A2] block mb-1">
                  7-Day Forecast (Max / Min)
                </span>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {(weatherData?.daily || []).slice(0, 7).map((d, i) => (
                    <div key={i} className="p-1 rounded bg-[#1B1527] text-[10px]">
                      <span className="text-[#8E87A2] block">{d.date.slice(5)}</span>
                      <span className="font-mono text-[#C7F36B] font-bold block">{d.tempMax}°</span>
                      <span className="font-mono text-[#8E87A2] block">{d.tempMin}°</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 2. Explainable Tourism Trend Score */}
            <div className="p-4 rounded-xl plum-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-[#8E87A2] mb-1">
                  <span>Tourism Trend Score</span>
                  <span className="text-xs font-mono font-bold text-[#C7F36B]">
                    {trendScoreBreakdown.finalTrendScore} / 100
                  </span>
                </div>

                <div className="w-full bg-[#1B1527] h-2 rounded-full overflow-hidden mt-1 mb-3">
                  <div
                    className="h-full bg-gradient-to-r from-[#7655B8] to-[#C7F36B] rounded-full"
                    style={{ width: `${trendScoreBreakdown.finalTrendScore}%` }}
                  />
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#8E87A2]">Google Search Index (30%):</span>
                    <span className="font-mono text-[#F3F1FA]">{trendScoreBreakdown.searchInterestFactor.measuredValue} pts</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8E87A2]">Weather Suitability (25%):</span>
                    <span className="font-mono text-[#C7F36B]">{trendScoreBreakdown.weatherSuitabilityFactor.calculatedIndex} pts</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8E87A2]">Seasonal Alignment (20%):</span>
                    <span className="font-mono text-[#B69AE8]">{trendScoreBreakdown.seasonalDemandFactor.modelPrediction} pts</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8E87A2]">Historical Baseline (15%):</span>
                    <span className="font-mono text-[#F3F1FA]">{trendScoreBreakdown.historicalPatternFactor.measuredBenchmark} pts</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8E87A2]">Event Surge Factor (10%):</span>
                    <span className="font-mono text-[#C7F36B]">{trendScoreBreakdown.eventImpactFactor.eventSurgeFactor} pts</span>
                  </div>
                </div>
              </div>

              <p className="text-[10px] text-[#8E87A2] mt-3 pt-2 border-t border-[rgba(182,154,232,0.15)]">
                Measured from Google Trends & Open-Meteo atmospheric telemetry.
              </p>
            </div>

            {/* 3. Seasonality & Weather Suitability */}
            <div className="p-4 rounded-xl plum-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-[#8E87A2] mb-1">
                  <span>Weather Suitability Index</span>
                  <span className="text-xs font-bold text-[#C7F36B]">
                    {trendScoreBreakdown.weatherSuitabilityFactor.calculatedIndex}/100
                  </span>
                </div>
                <p className="text-xs text-[#BCB5CE] mt-1">
                  {trendScoreBreakdown.weatherSuitabilityFactor.description}
                </p>

                <div className="mt-4 pt-3 border-t border-[rgba(182,154,232,0.15)]">
                  <span className="text-xs text-[#8E87A2] block mb-1">Best Visiting Season</span>
                  <span className="text-sm font-bold text-[#B69AE8]">
                    {selectedDestination.bestSeason} Peak Window
                  </span>
                </div>

                <div className="mt-3">
                  <span className="text-xs text-[#8E87A2] block mb-1">Search Interest Growth</span>
                  <span className="text-sm font-mono font-bold text-[#C7F36B]">
                    {selectedDestination.searchGrowthYoY} YoY
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-[rgba(182,154,232,0.15)] text-[11px] text-[#8E87A2]">
                Ranked <strong className="text-[#F3F1FA]">#{selectedDestination.rank}</strong> in global tourism velocity
              </div>
            </div>

            {/* 4. Real Overpass API & OpenStreetMap Attractions */}
            <div className="p-4 rounded-xl plum-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-[#8E87A2]">Nearby OSM Attractions</span>
                  <span className="text-[10px] font-mono text-[#C7F36B]">
                    {isLoadingPOIs ? 'Querying...' : `${nearbyPOIs.length} Points`}
                  </span>
                </div>

                <ul className="space-y-1.5 text-xs text-[#F3F1FA] max-h-36 overflow-y-auto pr-1">
                  {nearbyPOIs.slice(0, 5).map((poi) => (
                    <li key={poi.id} className="flex items-start gap-1.5 p-1 rounded bg-[#251D33]/70">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] mt-1.5 shrink-0" />
                      <div className="overflow-hidden">
                        <span className="font-semibold block truncate">{poi.name}</span>
                        <span className="text-[10px] text-[#B69AE8] block">{poi.category}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-3 pt-2 border-t border-[rgba(182,154,232,0.15)] text-[10px] text-[#8E87A2] flex items-center justify-between">
                <span>Data: OpenStreetMap / Overpass</span>
                {(() => {
                  const ev = TOURISM_EVENTS.find((e) => e.destinationId === selectedDestination.id);
                  if (ev) {
                    return <span className="text-[#C7F36B] font-semibold">{ev.name}</span>;
                  }
                  return <span>Regular calendar active</span>;
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
