import type { User } from 'firebase/auth';
import { useEffect, useMemo, useState } from 'react';
import { AgentSheet } from './components/AgentSheet';
import { BottomNav } from './components/BottomNav';
import { ComplaintDialog } from './components/ComplaintDialog';
import { ExitsTab } from './components/ExitsTab';
import { HomeTab } from './components/HomeTab';
import { MapTab } from './components/MapTab';
import { ProfileSheet } from './components/ProfileSheet';
import { WalkGuide } from './components/WalkGuide';
import { RecordTab } from './components/RecordTab';
import { ReportsTab } from './components/ReportsTab';
import { api, fetchAlerts, postAlert, voteAlert, type AgentAction } from './data/api';
import type { AlertKind, StationAlert } from './data/alerts';
import { mapReportsToHazards } from './data/demo';
import { PUNE_METRO_EXITS, type AuditReportItem, type TabId } from './data/stations';

function splitHazardId(id: string): { reportId: string; index: number } | null {
  const marker = id.lastIndexOf('-hazard-');
  if (marker < 1) return null;
  const index = Number(id.slice(marker + '-hazard-'.length));
  return Number.isInteger(index) && index >= 0 ? { reportId: id.slice(0, marker), index } : null;
}

export default function App({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [selectedStationId, setSelectedStationId] = useState<string>('civil-court-exit-b');
  const [serverReports, setServerReports] = useState<AuditReportItem[]>([]);
  const [preferences, setPreferences] = useState<string[]>(['wheelchair']);
  const [notice, setNotice] = useState<string | null>(null);
  const [complaintReport, setComplaintReport] = useState<AuditReportItem | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showAgent, setShowAgent] = useState(false);
  const [alerts, setAlerts] = useState<StationAlert[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [guideExit, setGuideExit] = useState<string | null>(null);
  const [myAlerts, setMyAlerts] = useState<StationAlert[]>([]);

  const myReports = useMemo(() => serverReports.filter((r) => r.mine), [serverReports]);
  const mapReports = serverReports; // everyone's reports, newest first
  const hazards = useMemo(() => mapReportsToHazards(mapReports), [mapReports]);

  function fail(error: unknown) {
    setNotice(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
  }

  useEffect(() => {
    api<{ preferences: string[]; admin?: boolean }>('POST', '/api/me').then((me) => { setPreferences(me.preferences); setIsAdmin(Boolean(me.admin)); }).catch(fail);
    api<{ reports: AuditReportItem[] }>('GET', '/api/reports').then((r) => setServerReports(r.reports)).catch(fail);
    fetchAlerts().then((r) => { setAlerts(r.alerts); setMyAlerts(r.myAlerts); }).catch(fail);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(id);
  }, [notice]);

  function replaceReport(report: AuditReportItem) {
    setServerReports((current) => current.map((item) => (item.id === report.id ? report : item)));
  }

  async function handleSaveReport(report: AuditReportItem): Promise<AuditReportItem> {
    const { report: saved } = await api<{ report: AuditReportItem }>('POST', '/api/reports', report);
    setServerReports((current) => [saved, ...current]);
    return saved;
  }

  function handleDeleteReport(id: string) {
    api('DELETE', `/api/reports/${id}`)
      .then(() => setServerReports((current) => current.filter((item) => item.id !== id)))
      .catch(fail);
  }

  function vote(hazardId: string, kind: 'confirm' | 'fixed') {
    const parts = splitHazardId(hazardId);
    const report = parts && mapReports.find((item) => item.id === parts.reportId);
    if (!parts || !report?.hazards?.[parts.index]) return;
    api<{ report: AuditReportItem }>('POST', `/api/reports/${report.id}/hazards/${parts.index}/${kind}`)
      .then(({ report: updated }) => {
        replaceReport(updated);
        if (kind === 'fixed' && !updated.fixedHazardIds?.includes(hazardId)) setNotice('Thanks! It shows as fixed once one more person agrees.');
      })
      .catch(fail);
  }

  function handleComplaintSent(report: AuditReportItem, authority: 'PMC' | 'Maha Metro', threadId?: string) {
    if (!report.mine || (report.status !== 'Submitted' && !threadId)) return;
    api<{ report: AuditReportItem }>('POST', `/api/reports/${report.id}/sent`, { authority, threadId }).then((r) => replaceReport(r.report)).catch(fail);
  }

  // Alerts: replace the one that changed; drop it once it has expired (cleared as working).
  function upsertAlert(alert: StationAlert) {
    const live = alert.expiresAt > new Date().toISOString();
    setAlerts((current) => [...(live ? [alert] : []), ...current.filter((a) => a.id !== alert.id)]);
    if (alert.mine) setMyAlerts((current) => [alert, ...current.filter((a) => a.id !== alert.id)]);
  }
  const reportAlert = (exitId: string, kind: AlertKind, note: string) => postAlert(exitId, kind, note).then(upsertAlert);
  const alertVote = (id: string, vote: 'still' | 'working') => voteAlert(id, vote).then(upsertAlert).catch(fail);

  function handleAgentOpen(action: Extract<AgentAction, { type: 'open' }>) {
    setShowAgent(false);
    if (action.exitId) setSelectedStationId(action.exitId);
    setActiveTab(action.screen === 'exit' ? 'exits' : action.screen);
  }

  function handleAgentEmailSent(reportId: string, threadId: string | undefined, authority: 'PMC' | 'Maha Metro') {
    const report = serverReports.find((r) => r.id === reportId);
    if (report) handleComplaintSent(report, authority, threadId);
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
    const report = mapReports.find((item) => item.stationId === stationId && (item.hazards?.length ?? 0) > 0);
    if (report) return setComplaintReport(report);
    handleAuditStation(stationId);
  }

  function togglePreference(id: string) {
    const next = preferences.includes(id) ? preferences.filter((value) => value !== id) : [...preferences, id];
    setPreferences(next);
    api('PUT', '/api/me', { preferences: next }).catch(fail);
  }

  return (
    <div className="min-h-dvh bg-surface text-ink">
      {notice && activeTab !== 'record' && (
        <p role="status" className="fixed inset-x-4 top-[calc(var(--sat)+8px)] z-[70] rounded-2xl bg-[#FEF7E0] px-4 py-3 text-[13px] leading-5 text-[#7A5900] shadow-[0_2px_6px_rgba(31,31,31,.15)]">{notice}</p>
      )}

      {activeTab === 'home' && (
        <HomeTab
          user={user}
          reports={mapReports}
          alerts={alerts}
          preferences={preferences}
          onTogglePreference={togglePreference}
          onAudit={handleAuditStation}
          onDetails={handleOpenExit}
          onSeeMap={() => setActiveTab('map')}
          onOpenProfile={() => setShowProfile(true)}
          onAsk={() => setShowAgent(true)}
          onGuide={setGuideExit}
        />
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
          reports={mapReports}
          alerts={alerts}
          selectedStationId={selectedStationId}
          preferences={preferences}
          onSelectStation={setSelectedStationId}
          onAuditStation={handleAuditStation}
          onOpenExit={handleOpenExit}
          onMarkFixed={(id) => vote(id, 'fixed')}
          onConfirmHazard={(id) => vote(id, 'confirm')}
        />
      )}
      {activeTab === 'reports' && (
        <ReportsTab
          reports={myReports}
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
          reports={mapReports}
          alerts={alerts}
          onReportAlert={reportAlert}
          onAlertVote={alertVote}
          onSelectStation={setSelectedStationId}
          onBack={() => setActiveTab('home')}
          onAudit={handleAuditStation}
          onReport={handleReportExit}
        />
      )}

      {activeTab !== 'record' && !complaintReport && (
        <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      )}
      {complaintReport && (
        <ComplaintDialog report={complaintReport} onSent={(authority, threadId) => handleComplaintSent(complaintReport, authority, threadId)} onClose={() => setComplaintReport(null)} />
      )}
      {guideExit && <WalkGuide exitId={guideExit} onClose={() => setGuideExit(null)} />}
      {showAgent && <AgentSheet onClose={() => setShowAgent(false)} onOpen={handleAgentOpen} onEmailSent={handleAgentEmailSent} />}
      {showProfile && <ProfileSheet user={user} reports={myReports} alerts={myAlerts} admin={isAdmin} onReportUpdated={replaceReport} onClose={() => setShowProfile(false)} onError={fail} />}
    </div>
  );
}
