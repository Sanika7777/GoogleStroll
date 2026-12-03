import { Camera, FileText, House, Map, TrainFront } from 'lucide-react';
import type { TabId } from '../data/stations';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const NAV_ITEMS: Array<{ id: Exclude<TabId, 'record'>; label: string; Icon: typeof House }> = [
  { id: 'home', label: 'Home', Icon: House },
  { id: 'map', label: 'Map', Icon: Map },
  { id: 'reports', label: 'Reports', Icon: FileText },
  { id: 'exits', label: 'Exits', Icon: TrainFront },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  const firstItems = NAV_ITEMS.slice(0, 2);
  const lastItems = NAV_ITEMS.slice(2);

  function renderItem({ id, label, Icon }: (typeof NAV_ITEMS)[number]) {
    const active = activeTab === id;
    return (
      <button key={id} type="button" onClick={() => onSelectTab(id)} aria-current={active ? 'page' : undefined} className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[10px] font-medium ${active ? 'text-[#0b57d0]' : 'text-[#5f6368]'} active:bg-[#f1f3f4]`}>
        <span className={`flex h-8 w-14 items-center justify-center rounded-full ${active ? 'bg-[#e8f0fe]' : ''}`}>
          <Icon size={20} strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
        </span>
        <span>{label}</span>
      </button>
    );
  }

  return (
    <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5e8ed] bg-white/95 pb-safe backdrop-blur-md">
      <div className="mx-auto grid h-[72px] max-w-[620px] grid-cols-5 items-center px-2">
        {firstItems.map(renderItem)}
        <button type="button" onClick={() => onSelectTab('record')} aria-label="Record an audit" aria-current={activeTab === 'record' ? 'page' : undefined} className="relative -mt-7 flex min-h-[72px] flex-col items-center justify-center">
          <span className="capture-orbit flex h-[68px] w-[68px] items-center justify-center rounded-full p-[4px] shadow-[0_4px_12px_rgba(31,41,55,.2)]">
            <span className={`flex h-full w-full items-center justify-center rounded-full border-[3px] border-white ${activeTab === 'record' ? 'bg-[#174ea6]' : 'bg-[#0b57d0]'} text-white`}>
              <Camera size={24} strokeWidth={2.2} aria-hidden="true" />
            </span>
          </span>
          <span className="mt-[-1px] text-[10px] font-semibold text-[#0b57d0]">Record</span>
        </button>
        {lastItems.map(renderItem)}
      </div>
    </nav>
  );
}
