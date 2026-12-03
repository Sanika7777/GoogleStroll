import { Footprints } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ComplaintDialog } from './components/ComplaintDialog';
import { DashboardTab } from './components/DashboardTab';
import { ExitsTab } from './components/ExitsTab';
import { HomeTab } from './components/HomeTab';
import { MapTab } from './components/MapTab';
import { RecordTab } from './components/RecordTab';
import { ReportsTab } from './components/ReportsTab';
import { AFFECTED_GROUPS } from './data/analysis';
import { DEMO_REPORTS, mapReportsToHazards } from './data/demo';
import { PUNE_METRO_EXITS, type AuditReportItem, type AuditReportStatus, type TabId } from './data/stations';

const STORAGE_KEY = 'paulwaat_reports';
const PREFERENCES_KEY = 'paulwaat_accessibility_preferences';
const STATUSES: AuditReportStatus[] = ['Draft', 'Queued', 'Submitted', 'Sent', 'Seen', 'In progress', 'Fixed'];

function isAuditReportItem(value: unknown): value is AuditReportItem {
  if (!value || typeof value !== 'object') return false;
  const report = value as Record<string, unknown>;
  const validHazards =
    report.hazards === undefined ||
    (Array.isArray(report.hazards) &&
      report.hazards.every((hazard) => {
        if (!hazard || typeof hazard !== 'object') return false;
        const finding = hazard as Record<string, unknown>;
        return (
          typeof finding.type === 'string' &&
          typeof finding.severity === 'number' &&
          typeof finding.timestamp_sec === 'number' &&
          typeof finding.description === 'string' &&
          Array.isArray(finding.affects) &&
          finding.affects.every((group) => AFFECTED_GROUPS.includes(group as (typeof AFFECTED_GROUPS)[number]))
        );
      }));
  return (
    typeof report.id === 'string' &&
    typeof report.stationId === 'string' &&
    typeof report.stationName === 'string' &&
    typeof report.exitLabel === 'string' &&
    typeof report.line === 'string' &&
    Array.isArray(report.focusAreas) &&
    report.focusAreas.every((area) => typeof area === 'string') &&
    typeof report.notes === 'string' &&
    typeof report.createdAt === 'string' &&
    STATUSES.includes(report.status as AuditReportStatus) &&
    validHazards &&
    (report.fixedHazardIds === undefined ||
      (Array.isArray(report.fixedHazardIds) && report.fixedHazardIds.every((id) => typeof id === 'string'))) &&
    (report.hazardConfirmations === undefined ||
      (typeof report.hazardConfirmations === 'object' && report.hazardConfirmations !== null))
  );
}

function readPreferences(): string[] {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return ['wheelchair'];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : ['wheelchair'];
  } catch {
    return ['wheelchair'];
  }
}

function splitHazardId(id: string): { reportId: string; hazardId: string; index: number } | null {
  const marker = id.lastIndexOf('-hazard-');
  if (marker < 1) return null;
  const index = Number(id.slice(marker + '-hazard-'.length));
  if (!Number.isInteger(index) || index < 0) return null;
  return { reportId: id.slice(0, marker), hazardId: id, index };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [selectedStationId, setSelectedStationId] = useState<string>('civil-court-exit-b');
  const [localReports, setLocalReports] = useState<AuditReportItem[]>([]);
  const [reportsLoaded, setReportsLoaded] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<string[]>(readPreferences);
  const [complaintReport, setComplaintReport] = useState<AuditReportItem | null>(null);

  const reports = useMemo(() => {
    const overrides = new Map(localReports.filter((item) => item.isDemo).map((item) => [item.id, item]));
    const savedSamples = DEMO_REPORTS.map((sample) => overrides.get(sample.id) ?? sample);
    const userReports = localReports.filter((item) => !item.isDemo);
    return [...userReports, ...savedSamples];
  }, [localReports]);
  const hazards = useMemo(() => mapReportsToHazards(reports), [reports]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setLocalReports(parsed.filter(isAuditReportItem));
      }
    } catch {
      setStorageWarning('Browser storage is unavailable; new reports will only remain until this page is closed.');
    } finally {
      setReportsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!reportsLoaded || storageWarning) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(localReports));
    } catch {
      setStorageWarning('Browser storage is full or unavailable; new reports will only remain until this page is closed.');
    }
  }, [localReports, reportsLoaded, storageWarning]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch {
      setStorageWarning('Browser storage is unavailable; accessibility preferences will reset when this page is closed.');
    }
  }, [preferences]);

  async function handleSaveReport(report: AuditReportItem): Promise<AuditReportItem> {
    const saved = { ...report, isDemo: false, status: 'Submitted' as const };
    setLocalReports((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    return saved;
  }

  function handleDeleteReport(id: string) {
    setLocalReports((current) => current.filter((item) => item.id !== id));
  }

  function updateReport(report: AuditReportItem) {
    setLocalReports((current) => [report, ...current.filter((item) => item.id !== report.id)]);
  }

  function handleMarkHazardFixed(id: string) {
    const parts = splitHazardId(id);
    const report = parts && reports.find((item) => item.id === parts.reportId);
    if (!parts || !report || !report.hazards?.[parts.index]) return;
    const fixedHazardIds = [...new Set([...(report.fixedHazardIds ?? []), id])];
    const allFixed = report.hazards.every((_, index) =>
      fixedHazardIds.includes(`${report.id}-hazard-${index}`),
    );
    updateReport({
      ...report,
      fixedHazardIds,
      status: allFixed ? 'Fixed' : 'In progress',
    });
  }

  function handleConfirmHazard(id: string) {
    const parts = splitHazardId(id);
    const report = parts && reports.find((item) => item.id === parts.reportId);
    if (!parts || !report || !report.hazards?.[parts.index]) return;
    updateReport({
      ...report,
      hazardConfirmations: {
        ...report.hazardConfirmations,
        [id]: (report.hazardConfirmations?.[id] ?? report.hazards[parts.index].confirmations ?? 0) + 1,
      },
    });
  }

  function handleAuditStation(stationId: string) {
    setSelectedStationId(stationId);
    setActiveTab('record');
  }

  function handleOpenExit(stationId: string) {
    setSelectedStationId(stationId);
    setActiveTab('exits');
  }

  function handleReportExit(stationId: string) {
    const report = reports.find((item) => item.stationId === stationId && (item.hazards?.length ?? 0) > 0);
    if (report) {
      setComplaintReport(report);
      return;
    }
    handleAuditStation(stationId);
  }

  function togglePreference(id: string) {
    setPreferences((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  return (
    <div className="min-h-[100dvh] bg-[#f0f4f9] text-[#1f1f1f]">
      {activeTab !== 'record' && !complaintReport && (
        <header className="sticky top-0 z-30 border-b border-[#e5e8ed] bg-[#f0f4f9]/95 backdrop-blur-md">
          <div className="mx-auto flex h-[62px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-[15px] bg-[#0b57d0] text-white"><Footprints size={21} aria-hidden="true" /></span>
              <div>
                <p className="font-display text-[17px] font-semibold leading-5 tracking-tight text-[#1f1f1f]">Paulwaat</p>
                <p lang="mr" className="text-[10px] leading-3 text-[#5f6368]">पादचारी मार्ग, सर्वांसाठी</p>
              </div>
            </div>
            <span className="rounded-full border border-[#d6e2f5] bg-white px-3 py-1.5 text-[10px] font-semibold text-[#174ea6]">Demo data</span>
          </div>
        </header>
      )}

      <main className={activeTab === 'record' ? '' : 'mx-auto max-w-6xl px-4 pb-28 pt-3 sm:px-6 sm:pt-5'}>
        {storageWarning && activeTab !== 'record' && (
          <p role="status" className="mx-auto mb-4 max-w-[620px] rounded-xl border border-[#f9ab00]/40 bg-[#fff4ce] px-4 py-3 text-xs leading-5 text-[#6b5200]">{storageWarning}</p>
        )}

        {activeTab === 'home' && (
          <>
            <div className="lg:hidden">
              <HomeTab
                reports={reports}
                preferences={preferences}
                onTogglePreference={togglePreference}
                onAudit={handleAuditStation}
                onDetails={handleOpenExit}
                onSeeMap={() => setActiveTab('map')}
              />
            </div>
            <div className="hidden lg:block">
              <DashboardTab
                reports={reports}
                stations={PUNE_METRO_EXITS}
                onRecord={() => setActiveTab('record')}
                onOpenMap={() => setActiveTab('map')}
                onOpenReports={() => setActiveTab('reports')}
              />
            </div>
          </>
        )}
        {activeTab === 'record' && (
          <RecordTab
            stations={PUNE_METRO_EXITS}
            selectedStationId={selectedStationId}
            preferences={preferences}
            onSelectStation={setSelectedStationId}
            onSaveReport={handleSaveReport}
            onPostToMap={() => setActiveTab('map')}
            onGenerateComplaint={setComplaintReport}
            onClose={() => setActiveTab('home')}
          />
        )}
        {activeTab === 'map' && (
          <MapTab
            stations={PUNE_METRO_EXITS}
            hazards={hazards}
            selectedStationId={selectedStationId}
            preferences={preferences}
            onSelectStation={setSelectedStationId}
            onAuditStation={handleAuditStation}
            onOpenExit={handleOpenExit}
            onMarkFixed={handleMarkHazardFixed}
            onConfirmHazard={handleConfirmHazard}
          />
        )}
        {activeTab === 'reports' && (
          <ReportsTab
            reports={reports}
            onDeleteReport={handleDeleteReport}
            onStartNewAudit={() => setActiveTab('record')}
            onOpenComplaint={setComplaintReport}
            onViewMap={(stationId) => {
              setSelectedStationId(stationId);
              setActiveTab('map');
            }}
          />
        )}
        {activeTab === 'exits' && (
          <ExitsTab
            selectedStationId={selectedStationId}
            stations={PUNE_METRO_EXITS}
            onSelectStation={setSelectedStationId}
            onBack={() => setActiveTab('home')}
            onAudit={handleAuditStation}
            onReport={handleReportExit}
          />
        )}
      </main>

      {activeTab !== 'record' && !complaintReport && (
        <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      )}
      {complaintReport && <ComplaintDialog report={complaintReport} onClose={() => setComplaintReport(null)} />}
    </div>
  );
}
