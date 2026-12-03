import { Footprints } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { MapTab } from './components/MapTab';
import { RecordTab } from './components/RecordTab';
import { ReportsTab } from './components/ReportsTab';
import { appConfig, buildApiUrl } from './config';
import {
  PUNE_METRO_EXITS,
  type AuditReportItem,
  type TabId,
} from './data/stations';

const STORAGE_KEY = 'paulwaat_reports';

function loadStoredReports(): AuditReportItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('record');
  const [selectedStationId, setSelectedStationId] = useState<string>(
    PUNE_METRO_EXITS[0].id,
  );
  const [reports, setReports] = useState<AuditReportItem[]>(loadStoredReports);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
    } catch {
      // Ignore storage quota or private mode restrictions
    }
  }, [reports]);

  async function handleSaveReport(newReport: AuditReportItem) {
    setReports((prev) => [newReport, ...prev]);

    if (appConfig.apiBaseUrl) {
      try {
        await fetch(buildApiUrl('/audits'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newReport),
        });
      } catch {
        // Keep saved locally as draft when API is unreachable
      }
    }
  }

  function handleDeleteReport(id: string) {
    setReports((prev) => prev.filter((item) => item.id !== id));
  }

  function handleAuditStation(stationId: string) {
    setSelectedStationId(stationId);
    setActiveTab('record');
  }

  return (
    <div className="min-h-screen bg-[#f5faf9] text-slate-900">
      <header className="border-b border-teal-900/10 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Footprints size={18} aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {appConfig.appName}
            </span>
          </div>

          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            {appConfig.city} Metro Exits
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
        {activeTab === 'record' && (
          <RecordTab
            selectedStationId={selectedStationId}
            onSelectStation={setSelectedStationId}
            onSaveReport={handleSaveReport}
            onOpenReports={() => setActiveTab('reports')}
          />
        )}

        {activeTab === 'map' && (
          <MapTab
            selectedStationId={selectedStationId}
            onSelectStation={setSelectedStationId}
            onAuditStation={handleAuditStation}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsTab
            reports={reports}
            onDeleteReport={handleDeleteReport}
            onStartNewAudit={() => setActiveTab('record')}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        reportCount={reports.length}
      />
    </div>
  );
}
