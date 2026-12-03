import { ArrowLeft, Copy, ExternalLink, Printer, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AuditReportItem } from '../data/stations';

interface ComplaintDialogProps {
  report: AuditReportItem;
  onClose: () => void;
}

type Language = 'English' | 'मराठी' | 'हिंदी';
type Recipient = 'PMC' | 'Maha Metro';

interface LocalizedDraft {
  subject: string;
  impact: string;
  action: string;
}

function makeDraft(report: AuditReportItem, language: Language): LocalizedDraft {
  const count = report.hazards?.length ?? 0;
  if (language === 'मराठी') {
    return {
      subject: `${report.stationName} ${report.exitLabel} येथील पादचारी मार्गाबाबत विनंती`,
      impact: `${report.stationName} ${report.exitLabel} येथे ${count} अडथळे नोंदवले आहेत. यामुळे व्हीलचेअर वापरणारे, ज्येष्ठ नागरिक, लहान मुलांसह पालक आणि कमी दृष्टी असलेल्या पादचाऱ्यांना अडचण येऊ शकते.`,
      action: 'कृपया या स्थानकाच्या बाहेरच्या पादचारी मार्गाची पाहणी करून सुरक्षित व अडथळामुक्त मार्गासाठी योग्य कार्यवाही करावी.',
    };
  }
  if (language === 'हिंदी') {
    return {
      subject: `${report.stationName} ${report.exitLabel} पर पैदल मार्ग की समस्या`,
      impact: `${report.stationName} ${report.exitLabel} पर ${count} बाधाएँ दर्ज की गई हैं। इससे व्हीलचेयर उपयोगकर्ताओं, बुजुर्गों, बच्चों के साथ चलने वाले अभिभावकों और कम दृष्टि वाले पैदल यात्रियों को कठिनाई हो सकती है।`,
      action: 'कृपया इस स्टेशन के बाहर पैदल मार्ग का निरीक्षण करके सुरक्षित और बाधा-मुक्त रास्ते के लिए उचित कार्रवाई करें।',
    };
  }
  return {
    subject: `Request to address walkability concerns at ${report.stationName}`,
    impact: report.summary || `${count} accessibility concern${count === 1 ? '' : 's'} were noted at ${report.stationName}, ${report.exitLabel}. These may affect wheelchair users, older adults, parents with prams, and pedestrians with low vision.`,
    action: 'Please inspect the reported station exit and take appropriate steps to restore a continuous, safe and accessible pedestrian route.',
  };
}

function labelFor(language: Language, english: string, marathi: string, hindi: string) {
  if (language === 'मराठी') return marathi;
  if (language === 'हिंदी') return hindi;
  return english;
}

export function ComplaintDialog({ report, onClose }: ComplaintDialogProps) {
  const [language, setLanguage] = useState<Language>('English');
  const [recipient, setRecipient] = useState<Recipient>('PMC');
  const [draft, setDraft] = useState<LocalizedDraft>(() => makeDraft(report, 'English'));
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState('');
  const [complainantName, setComplainantName] = useState('');

  const generated = useMemo(() => makeDraft(report, language), [report, language]);
  useEffect(() => setDraft(generated), [generated]);

  const to = recipient === 'PMC' ? 'Pune Municipal Corporation' : 'Maha Metro';
  const time = report.recordedAt ? new Date(report.recordedAt).toLocaleString() : report.createdAt;

  function complaintText() {
    const hazards = (report.hazards ?? []).map((hazard) => `- ${hazard.type} · Severity ${hazard.severity}/5 · Video ${hazard.timestamp_sec}s\n  ${hazard.description}`);
    return [
      `To: ${to}`,
      `Subject: ${draft.subject}`,
      '',
      `Location: ${report.stationName}, ${report.exitLabel} (${report.line})`,
      `Recorded: ${time}`,
      `Evidence: ${report.videoFileName || 'Local audit video'}${report.clipDurationSeconds ? ` · ${Math.round(report.clipDurationSeconds)} sec` : ''}`,
      '',
      'Observed hazards:',
      ...(hazards.length ? hazards : ['- No hazards were recorded.']),
      '',
      `Impact: ${draft.impact}`,
      `Requested action: ${draft.action}`,
      '',
      `Name: ${complainantName || '[Your name]'}`,
    ].join('\n');
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(complaintText());
      setCopied(true);
      setMessage('Complaint copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setMessage('Clipboard access is unavailable. You can select and copy the preview text.');
    }
  }

  function openGmailDraft() {
    const url = new URL('https://mail.google.com/mail/');
    url.searchParams.set('view', 'cm');
    url.searchParams.set('fs', '1');
    url.searchParams.set('to', '');
    url.searchParams.set('su', draft.subject);
    url.searchParams.set('body', complaintText());
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
    setMessage('Gmail compose was requested in a new tab. If blocked, copy the draft instead. The complaint has not been sent.');
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#f0f4f9] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-[max(env(safe-area-inset-top),12px)] text-[#1f1f1f]" role="dialog" aria-modal="true" aria-labelledby="complaint-title">
      <div className="mx-auto max-w-[620px]">
        <header className="no-print flex items-center justify-between">
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#444746]" aria-label="Close complaint editor"><ArrowLeft size={20} aria-hidden="true" /></button>
          <span className="rounded-full bg-[#f3f0ff] px-3 py-1.5 text-[10px] font-semibold text-[#5b4b8a]">EDITABLE DEMO DRAFT</span>
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#444746]" aria-label="Close"><X size={19} aria-hidden="true" /></button>
        </header>

        <section className="no-print mt-3 rounded-[24px] border border-[#e2e7ef] bg-white p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-[#5b4b8a]"><Sparkles size={14} aria-hidden="true" /> Complaint draft based on your audit</p>
          <h1 id="complaint-title" className="mt-1 text-[23px] font-semibold tracking-tight">Review your complaint</h1>
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold text-[#5f6368]">Language</p>
            <div className="grid grid-cols-3 gap-1 rounded-full bg-[#f1f3f4] p-1">
              {(['English', 'मराठी', 'हिंदी'] as const).map((value) => (
                <button key={value} type="button" onClick={() => setLanguage(value)} aria-pressed={language === value} className={`min-h-10 rounded-full text-xs font-semibold ${language === value ? 'bg-white text-[#174ea6] shadow-sm' : 'text-[#5f6368]'}`}>{value}</button>
              ))}
            </div>
          </div>
          <label className="mt-3 block text-xs font-semibold text-[#5f6368]">Recipient
            <select value={recipient} onChange={(event) => setRecipient(event.target.value as Recipient)} className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dadce0] bg-white px-3 text-sm text-[#1f1f1f]">
              <option value="PMC">PMC · Pune Municipal Corporation</option>
              <option value="Maha Metro">Maha Metro</option>
            </select>
          </label>
        </section>

        <article id="complaint-print-root" className="mt-3 rounded-[24px] border border-[#e2e7ef] bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5f6368]">{labelFor(language, 'Draft for', 'प्रति', 'प्रति')}</p>
              <p className="mt-1 text-sm font-semibold">{to}</p>
              <p className="mt-1 text-xs text-[#5f6368]">{report.stationName} · {report.exitLabel} · {report.line}</p>
            </div>
            <span className="rounded-full bg-[#fff4ce] px-2.5 py-1 text-[10px] font-semibold text-[#795900]">{labelFor(language, 'Preview', 'पूर्वावलोकन', 'पूर्वावलोकन')}</span>
          </div>

          <label className="mt-4 block text-xs font-semibold text-[#5f6368]">{labelFor(language, 'To', 'प्रति', 'प्रति')}
            <input readOnly value={to} className="mt-1.5 min-h-10 w-full rounded-xl bg-[#f7f9fc] px-3 text-sm font-normal text-[#444746]" />
          </label>
          <label className="mt-3 block text-xs font-semibold text-[#5f6368]">{labelFor(language, 'Subject', 'विषय', 'विषय')}
            <input aria-label="Complaint subject" maxLength={300} value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dadce0] px-3 text-sm font-normal text-[#1f1f1f] outline-none focus:border-[#0b57d0]" />
          </label>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#f7f9fc] p-3 text-xs">
            <div><p className="text-[10px] font-semibold text-[#5f6368]">LOCATION</p><p className="mt-1 font-medium">{report.stationName} {report.exitLabel}</p></div>
            <div><p className="text-[10px] font-semibold text-[#5f6368]">RECORDED</p><p className="mt-1 font-code">{time}</p></div>
            <div className="col-span-2"><p className="text-[10px] font-semibold text-[#5f6368]">EVIDENCE</p><p className="mt-1 break-all">{report.videoFileName || 'Local audit video'} {report.clipDurationSeconds ? `· ${Math.round(report.clipDurationSeconds)} sec` : ''}</p><p className="mt-1 text-[10px] text-[#747775]">Video remains on this device and is not attached automatically.</p></div>
          </div>

          <section className="mt-4">
            <h2 className="text-sm font-semibold">{labelFor(language, 'Observed hazards', 'नोंदवलेले अडथळे', 'दर्ज बाधाएँ')}</h2>
            {report.hazards?.length ? (
              <div className="mt-2 overflow-x-auto rounded-xl border border-[#e2e7ef]">
                <table className="w-full min-w-[420px] border-collapse text-left text-xs">
                  <thead className="bg-[#f7f9fc] text-[#5f6368]"><tr><th className="p-2.5">Hazard</th><th className="p-2.5">Severity</th><th className="p-2.5">Clip</th><th className="p-2.5">Description</th></tr></thead>
                  <tbody>{report.hazards.map((hazard, index) => <tr key={`${report.id}-${index}`} className="border-t border-[#edf0f4]"><td className="p-2.5 font-medium">{hazard.type}</td><td className="p-2.5">{hazard.severity}/5</td><td className="p-2.5 font-code">{hazard.timestamp_sec}s</td><td className="p-2.5">{hazard.description}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <p className="mt-2 rounded-xl bg-[#f7f9fc] p-3 text-xs text-[#5f6368]">No hazards were recorded in this audit.</p>}
          </section>

          <label className="mt-4 block text-xs font-semibold text-[#5f6368]">{labelFor(language, 'Impact statement', 'परिणाम', 'प्रभाव')}
            <textarea aria-label="Impact statement" rows={4} maxLength={2000} value={draft.impact} onChange={(event) => setDraft({ ...draft, impact: event.target.value })} className="mt-1.5 w-full resize-y rounded-xl border border-[#dadce0] p-3 text-sm font-normal leading-5 text-[#1f1f1f] outline-none focus:border-[#0b57d0]" />
          </label>
          <label className="mt-3 block text-xs font-semibold text-[#5f6368]">{labelFor(language, 'Requested action', 'अपेक्षित कार्यवाही', 'अनुरोधित कार्रवाई')}
            <textarea aria-label="Requested action" rows={3} maxLength={2000} value={draft.action} onChange={(event) => setDraft({ ...draft, action: event.target.value })} className="mt-1.5 w-full resize-y rounded-xl border border-[#dadce0] p-3 text-sm font-normal leading-5 text-[#1f1f1f] outline-none focus:border-[#0b57d0]" />
          </label>
          <label className="no-print mt-3 block text-xs font-semibold text-[#5f6368]">Your name (optional)
            <input value={complainantName} onChange={(event) => setComplainantName(event.target.value)} maxLength={150} className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dadce0] px-3 text-sm font-normal" />
          </label>
          <p className="mt-4 text-[10px] leading-4 text-[#747775]">Demo-generated editable text. This complaint has not been reviewed, emailed, or submitted to any authority.</p>
        </article>

        <div className="no-print mt-3 rounded-[24px] border border-[#e2e7ef] bg-white p-3">
          {message && <p role="status" className="mb-2 rounded-xl bg-[#e8f0fe] px-3 py-2 text-xs text-[#174ea6]">{message}</p>}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => void copyDraft()} className="flex min-h-12 items-center justify-center gap-1 rounded-full border border-[#c4c7c5] px-2 text-[10px] font-semibold text-[#1f1f1f]"><Copy size={14} aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}</button>
            <button type="button" onClick={() => window.print()} className="flex min-h-12 items-center justify-center gap-1 rounded-full border border-[#c4c7c5] px-2 text-[10px] font-semibold text-[#1f1f1f]"><Printer size={14} aria-hidden="true" /> Export PDF</button>
            <button type="button" onClick={openGmailDraft} className="flex min-h-12 items-center justify-center gap-1 rounded-full bg-[#0b57d0] px-2 text-[10px] font-semibold text-white"><ExternalLink size={14} aria-hidden="true" /> Gmail draft</button>
          </div>
        </div>
      </div>
    </div>
  );
}
