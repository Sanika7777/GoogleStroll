import { Camera, Check, CircleStop, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import {
  AUDIT_FOCUS_OPTIONS,
  PUNE_METRO_EXITS,
  type AuditReportItem,
} from '../data/stations';

interface RecordTabProps {
  selectedStationId: string;
  onSelectStation: (stationId: string) => void;
  onSaveReport: (report: AuditReportItem) => void;
  onOpenReports: () => void;
}

export function RecordTab({
  selectedStationId,
  onSelectStation,
  onSaveReport,
  onOpenReports,
}: RecordTabProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [selectedFocusIds, setSelectedFocusIds] = useState<string[]>([
    'footpath-width',
    'crossing-safety',
  ]);
  const [notes, setNotes] = useState('');
  const [lastSavedTitle, setLastSavedTitle] = useState<string | null>(null);

  const selectedStation =
    PUNE_METRO_EXITS.find((s) => s.id === selectedStationId) ?? PUNE_METRO_EXITS[0];

  function toggleFocus(id: string) {
    setSelectedFocusIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleRecordToggle() {
    setLastSavedTitle(null);
    setIsRecording((prev) => !prev);
  }

  function handleSavePlaceholderAudit() {
    const focusLabels = AUDIT_FOCUS_OPTIONS.filter((opt) =>
      selectedFocusIds.includes(opt.id),
    ).map((opt) => opt.label);

    const newReport: AuditReportItem = {
      id: `audit-${Date.now()}`,
      stationId: selectedStation.id,
      stationName: selectedStation.stationName,
      exitLabel: selectedStation.exitLabel,
      line: selectedStation.line,
      focusAreas: focusLabels.length > 0 ? focusLabels : ['General Exit Walk'],
      notes: notes.trim() || 'Placeholder walkability audit saved for review.',
      createdAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: isRecording ? 'Queued' : 'Draft',
    };

    onSaveReport(newReport);
    setIsRecording(false);
    setNotes('');
    setLastSavedTitle(`${selectedStation.stationName} · ${selectedStation.exitLabel}`);
  }

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <p className="text-xs font-semibold text-teal-700">Field Capture</p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
          Record Exit Audit
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Select a Pune Metro exit and start a walkability video or photo pass.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-teal-900/10 bg-white p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {selectedStation.stationName}
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  {selectedStation.exitLabel}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedStation.line} · {selectedStation.neighborhood}
                </p>
              </div>
              <MapPin
                size={20}
                className="mt-0.5 shrink-0 text-teal-700"
                aria-hidden="true"
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="station-exit-select"
                className="mb-2 block text-xs font-semibold text-slate-700"
              >
                Change Metro Exit
              </label>
              <select
                id="station-exit-select"
                value={selectedStation.id}
                onChange={(e) => {
                  onSelectStation(e.target.value);
                  setLastSavedTitle(null);
                }}
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-[#f8fbfb] px-3.5 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                {PUNE_METRO_EXITS.map((exit) => (
                  <option key={exit.id} value={exit.id}>
                    {exit.stationName} — {exit.exitLabel} ({exit.line})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 rounded-xl border border-dashed border-teal-700/25 bg-[#f2f9f8] p-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-700 text-white">
                <Camera size={22} aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900">
                {isRecording
                  ? 'Audit Capture Active (Placeholder)'
                  : 'Camera & AI Audit Viewfinder'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {isRecording
                  ? 'Walk 100 m along the exit footpath, then save your draft report.'
                  : 'Tap Start Audit below to simulate capturing footpath and crossing conditions.'}
              </p>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleRecordToggle}
                className={`flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  isRecording
                    ? 'bg-slate-900 text-white'
                    : 'bg-teal-700 text-white'
                }`}
              >
                {isRecording ? (
                  <>
                    <CircleStop size={19} aria-hidden="true" />
                    <span>Pause Capture</span>
                  </>
                ) : (
                  <>
                    <Camera size={19} aria-hidden="true" />
                    <span>Start Audit</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSavePlaceholderAudit}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-teal-700/25 bg-white px-5 text-sm font-semibold text-teal-800 transition-colors duration-150 active:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                <Plus size={18} aria-hidden="true" />
                <span>Save Draft</span>
              </button>
            </div>

            {lastSavedTitle && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-teal-700/20 bg-teal-50/70 px-4 py-3">
                <p className="text-xs font-medium text-teal-950">
                  Saved audit for {lastSavedTitle}.
                </p>
                <button
                  type="button"
                  onClick={onOpenReports}
                  className="min-h-[44px] shrink-0 px-2 text-xs font-semibold text-teal-800 underline underline-offset-4"
                >
                  View Reports
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-teal-900/10 bg-white p-4 sm:p-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Audit Focus Areas
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tap checks to include in this station exit pass.
            </p>

            <div className="mt-4 space-y-2.5">
              {AUDIT_FOCUS_OPTIONS.map((option) => {
                const checked = selectedFocusIds.includes(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => toggleFocus(option.id)}
                    aria-pressed={checked}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                      checked
                        ? 'border-teal-600 bg-teal-50/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {option.label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {option.description}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                        checked
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check size={14} strokeWidth={2.5} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4">
              <label
                htmlFor="audit-note-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Quick Field Note
              </label>
              <textarea
                id="audit-note-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Note blocked curb ramps, missing signage, or shade..."
                className="w-full rounded-xl border border-slate-200 bg-[#f8fbfb] p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
