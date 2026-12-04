import type { TabId } from '../data/stations';
import { ExitsIcon, HomeIcon, MapIcon, ReportsIcon, VideoIcon } from './icons';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const ITEMS = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'map', label: 'Map', Icon: MapIcon },
  { id: 'reports', label: 'Reports', Icon: ReportsIcon },
  { id: 'exits', label: 'Exits', Icon: ExitsIcon },
] as const;

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  const item = ({ id, label, Icon }: (typeof ITEMS)[number]) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={active ? 'page' : undefined}
        className={`flex w-16 flex-col items-center gap-1 text-[12px] ${active ? 'font-semibold text-primary' : 'font-medium text-muted'}`}
      >
        <span className={`flex rounded-2xl px-[18px] py-1 transition-colors ${active ? 'bg-tonal' : ''}`}><Icon /></span>
        {label}
      </button>
    );
  };

  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-white pt-2.5 bottom-bar">
      <div className="mx-auto flex h-[58px] max-w-[480px] items-start justify-around">
        {ITEMS.slice(0, 2).map(item)}
        <button
          type="button"
          onClick={() => onSelectTab('record')}
          aria-label="Capture a walk"
          className="google-ring -mt-[30px] flex h-[68px] w-[68px] items-center justify-center rounded-full shadow-[0_6px_16px_rgba(11,87,208,.3)] transition-transform active:scale-95"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white"><VideoIcon /></span>
          </span>
        </button>
        {ITEMS.slice(2).map(item)}
      </div>
    </nav>
  );
}
