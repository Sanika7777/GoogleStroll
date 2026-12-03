import { FileText, Map, Video } from 'lucide-react';
import type { TabId } from '../data/stations';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  reportCount: number;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  Icon: typeof Video;
}> = [
  { id: 'record', label: 'Record', Icon: Video },
  { id: 'map', label: 'Map', Icon: Map },
  { id: 'reports', label: 'My Reports', Icon: FileText },
];

export function BottomNav({ activeTab, onSelectTab, reportCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-teal-900/10 bg-white/95 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto grid h-16 max-w-5xl grid-cols-3 items-stretch">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          const displayLabel =
            id === 'reports' && reportCount > 0 ? `${label} (${reportCount})` : label;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[56px] w-full flex-col items-center justify-center gap-1 px-2 transition-colors duration-150 active:bg-teal-50/80 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700 ${
                isActive ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 h-0.5 w-10 rounded-b-full transition-opacity duration-150 ${
                  isActive ? 'bg-teal-600 opacity-100' : 'opacity-0'
                }`}
              />
              <Icon
                size={22}
                strokeWidth={isActive ? 2.4 : 1.8}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap text-[11px] font-semibold tracking-tight tabular-nums">
                {displayLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
