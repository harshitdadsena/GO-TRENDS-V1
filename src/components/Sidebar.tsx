import React from 'react';
import {
  Compass,
  Activity,
  Calendar,
  CloudSun,
  Layers,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Sparkles,
  Globe2,
} from 'lucide-react';

export type DashboardView =
  | 'overview'
  | 'india'
  | 'map'
  | 'predictive'
  | 'weather'
  | 'festivals';

interface SidebarProps {
  currentView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenCopilot: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  isCollapsed,
  onToggleCollapse,
  onOpenCopilot,
}) => {
  const navItems = [
    { id: 'overview' as const, label: 'Overview Cockpit', icon: Layers },
    { id: 'india' as const, label: 'India Discovery', icon: Globe2 },
    { id: 'map' as const, label: 'Spatial Map', icon: Compass },
    { id: 'predictive' as const, label: 'Predictive Trends', icon: Activity },
    { id: 'weather' as const, label: 'Weather Intelligence', icon: CloudSun },
    { id: 'festivals' as const, label: 'Festivals & Events', icon: Calendar },
  ];

  return (
    <aside
      className={`relative h-screen sticky top-0 bg-[#21182F]/90 backdrop-blur-xl border-r border-[rgba(182,154,232,0.18)] flex flex-col justify-between transition-all duration-300 z-30 shadow-2xl ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-[rgba(182,154,232,0.18)] bg-[#261E38]/50">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#7655B8] to-[#C7F36B] p-0.5 shrink-0 flex items-center justify-center shadow-lg">
              <div className="w-full h-full bg-[#1A1426] rounded-[10px] flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-[#C7F36B]" />
              </div>
            </div>
            {!isCollapsed && (
              <div className="truncate">
                <span className="font-bold tracking-tight text-base text-brand-gradient">
                  GO TRENDS
                </span>
                <span className="block text-[10px] text-[#B69AE8] tracking-wider uppercase font-mono">
                  Tourism Intel
                </span>
              </div>
            )}
          </div>

          <button
            onClick={onToggleCollapse}
            className="p-1 rounded-lg text-[#8E87A2] hover:text-[#F3F1FA] hover:bg-[#342749] transition-colors"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Items (Clean, balanced layout without Anomaly tab) */}
        <nav className="p-3 space-y-1.5 mt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#3A2E50] text-[#C7F36B] border border-[#C7F36B]/40 shadow-md'
                    : 'text-[#BCB5CE] hover:text-[#F3F1FA] hover:bg-[#2B203D]'
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#C7F36B]' : 'text-[#B69AE8]'}`} />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom AI Trigger */}
      <div className="p-3 border-t border-[rgba(182,154,232,0.18)] bg-[#261E38]/40">
        {/* Quick Launch Copilot */}
        <button
          onClick={onOpenCopilot}
          className={`w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#7655B8]/30 via-[#3A2E50] to-[#C7F36B]/20 border border-[rgba(182,154,232,0.3)] hover:border-[#C7F36B] transition-all flex items-center shadow-lg ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
          title="Open AI Copilot"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C7F36B]" />
            {!isCollapsed && (
              <span className="text-xs font-bold text-[#F3F1FA]">Tourism Copilot</span>
            )}
          </div>
          {!isCollapsed && (
            <span className="text-[10px] font-mono text-[#C7F36B] bg-[#1E1629] px-1.5 py-0.5 rounded border border-[#C7F36B]/30">
              ⌘K
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};
