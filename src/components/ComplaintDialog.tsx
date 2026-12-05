import { useEffect, useState } from 'react';
import { draftComplaintWithGemini, fetchReportPhotos, sendWithGmail, useConfig, type ComplaintDraft } from '../data/api';
import { AUTHORITIES, complaintBody, type Authority } from '../data/complaint';
import { AFFECTED_GROUP_LABELS, type AffectedGroup } from '../data/analysis';
import { PUNE_METRO_EXITS, type AuditReportItem, type ReportPhoto } from '../data/stations';
import { AutoText, BackIcon, CopyIcon, GeminiSpark, formatClip, formatWhen, severity } from './icons';

interface ComplaintDialogProps {
  report: AuditReportItem;
  /** threadId is set when it went through Gmail, so replies can be checked later. */
  onSent: (authority: Authority, threadId?: string) => void;
  onClose: () => void;
  initialLang?: Lang;
}

type Lang = 'en' | 'mr' | 'hi';
type Recipient = Authority;

const LANGS: Array<[Lang, string]> = [['en', 'English'], ['mr', 'मराठी'], ['hi', 'हिंदी']];

function templateDraft(report: AuditReportItem, lang: Lang): ComplaintDraft {
  const hazards = report.hazards ?? [];
  const groups = [...new Set(hazards.flatMap((h) => h.affects))] as AffectedGroup[];
  const where = `${report.stationName} metro station, ${report.exitLabel.split(' · ')[0]}`;
  if (lang === 'mr') {
    return {
      subject: `${report.stationName} मेट्रो स्थानक, ${report.exitLabel.split(' · ')[0]} जवळील धोकादायक पादचारी मार्ग`,
      impact: `या निर्गमनाजवळ ${hazards.length} अडथळे नोंदवले आहेत. यामुळे व्हीलचेअर वापरकर्ते, वृद्ध आणि प्रॅम असलेल्या पालकांना रहदारीतून रस्त्यावर चालावे लागते.`,
      action: 'नोंदवलेले अडथळे दूर करून ३० दिवसांत सलग, सुरक्षित आणि अडथळामुक्त पादचारी मार्ग उपलब्ध करून द्यावा.',
    };
  }
  if (lang === 'hi') {
    return {
      subject: `${report.stationName} मेट्रो स्टेशन, ${report.exitLabel.split(' · ')[0]} के पास खतरनाक पैदल मार्ग`,
      impact: `इस निकास के पास ${hazards.length} बाधाएँ दर्ज की गई हैं। इससे व्हीलचेयर उपयोगकर्ताओं, बुज़ुर्गों और प्रैम वाले माता-पिता को चलते ट्रैफ़िक के बीच सड़क पर चलना पड़ता है।`,
      action: 'दर्ज बाधाओं को ठीक करें और 30 दिनों में निरंतर, सुरक्षित और बाधा-मुक्त पैदल मार्ग बहाल करें।',
    };
  }
  const named = hazards.slice(0, 2).map((h) => h.type.toLowerCase()).join(' and ');
  const who = groups.length ? groups.map((g) => AFFECTED_GROUP_LABELS[g].toLowerCase()).join(', ') : 'pedestrians';
  return {
    subject: `Hazardous pedestrian infrastructure near ${where}`,
    impact: hazards.length ? `The ${named} force ${who} onto the road beside moving traffic.` : report.summary ?? 'The footpath near this exit is difficult to use safely.',
    action: 'Repair the reported hazards and restore a continuous, step-free footpath within 30 days.',
  };
}

export function ComplaintDialog({ report, onSent, onClose, initialLang = 'en' }: ComplaintDialogProps) {
  const config = useConfig();
  const [lang, setLang] = useState<Lang>(initialLang);
  const [recipient, setRecipient] = useState<Recipient>(report.recipient ?? 'PMC');
  const [drafts, setDrafts] = useState<Partial<Record<Lang, ComplaintDraft>>>({});
  const [loading, setLoading] = useState(false);
  const [byGemini, setByGemini] = useState<Partial<Record<Lang, boolean>>>({});
  const [toast, setToast] = useState('');
  const [sending, setSending] = useState(false);
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const draft = drafts[lang] ?? templateDraft(report, lang);

  useEffect(() => {
    if (!config?.ai || drafts[lang] || (report.hazards?.length ?? 0) === 0) return;
    let cancelled = false;
    setLoading(true);
    draftComplaintWithGemini(report, lang, AUTHORITIES[recipient].full)
      .then((result) => {
        if (cancelled) return;
        setDrafts((d) => ({ ...d, [lang]: result }));
        setByGemini((g) => ({ ...g, [lang]: true }));
      })
      .catch(() => !cancelled && setToast('Gemini is busy. Showing an editable template.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // Re-draft only when the language changes; recipient is a header line, not content.
  }, [config?.ai, lang]);

  useEffect(() => {
    fetchReportPhotos(report.id).then(setPhotos).catch(() => setPhotos([]));
  }, [report.id]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const edit = (patch: Partial<ComplaintDraft>) => setDrafts((d) => ({ ...d, [lang]: { ...draft, ...patch } }));
  const station = PUNE_METRO_EXITS.find((s) => s.id === report.stationId);
  const lat = report.lat ?? station?.lat;
  const lng = report.lng ?? station?.lng;
  const recorded = new Date(report.recordedAt ?? report.createdAt);
  const recordedText = Number.isNaN(recorded.getTime()) ? report.createdAt : formatWhen(recorded, true);
  const geminiLabel = byGemini[lang] ? 'WRITTEN BY GEMINI · TAP TO EDIT' : 'TAP TO EDIT';

  const plainText = () => complaintBody(report, draft, recipient, recordedText);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${draft.subject}\n\n${plainText()}`);
      setToast('Copied to clipboard');
    } catch {
      setToast('Copy is blocked in this browser');
    }
  }

  function openMailApp() {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const to = AUTHORITIES[recipient].email;
    // Phones: mailto opens the Gmail app (or default mail app). Desktop: Gmail web compose.
    const url = touch
      ? `mailto:${to}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(plainText())}`
      : `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(plainText())}`;
    onSent(recipient);
    window.open(url, touch ? '_self' : '_blank', 'noopener');
  }

  // Sends straight from the user's own Gmail (they grant send-only access once).
  async function sendNow() {
    setSending(true);
    try {
      const threadId = await sendWithGmail(AUTHORITIES[recipient].email, draft.subject, plainText(), photos);
      onSent(recipient, threadId);
      setToast(`Sent to ${recipient} from your Gmail`);
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not send. Try “Mail app”.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="complaint-title" className="fixed inset-0 z-[60] overflow-y-auto bg-surface">
      <div className="flex flex-col gap-3 px-5 pb-[calc(var(--sab)+110px)] pt-[calc(var(--sat)+2px)]">
        <header className="no-print flex items-center justify-between pt-2">
          <button type="button" onClick={onClose} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-white"><BackIcon /></button>
          <h1 id="complaint-title" className="text-[16px] font-semibold">Complaint draft</h1>
          <button type="button" onClick={() => void copy()} aria-label="Copy complaint" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-white"><CopyIcon /></button>
        </header>

        <div className="no-print flex items-center justify-between gap-2">
          <div className="flex gap-1 rounded-[22px] bg-hairline p-1">
            {LANGS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                lang={id}
                onClick={() => setLang(id)}
                aria-pressed={lang === id}
                className={`h-9 rounded-full px-3 text-[13px] font-semibold ${lang === id ? 'bg-white text-primary shadow-[0_1px_3px_rgba(31,31,31,.15)]' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative flex h-9 items-center rounded-full border border-outline bg-white pl-3 pr-2 text-[13px] font-semibold">
            To: {recipient} ▾
            <select aria-label="Recipient" value={recipient} onChange={(e) => setRecipient(e.target.value as Recipient)} className="absolute inset-0 opacity-0">
              <option value="PMC">PMC</option>
              <option value="Maha Metro">Maha Metro</option>
            </select>
          </label>
        </div>

        <article id="complaint-print-root" lang={lang} className="flex flex-col gap-2.5 rounded-[20px] bg-white p-[18px] shadow-[0_1px_3px_rgba(31,31,31,.1)]">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold tracking-[0.4px] text-muted">TO</span>
            <span className="text-[13px]">{AUTHORITIES[recipient].full}</span>
            <span className="font-code text-[12px] text-muted">{AUTHORITIES[recipient].email} · {AUTHORITIES[recipient].phone}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold tracking-[0.4px] text-muted">SUBJECT</span>
            {loading && !drafts[lang] ? <span className="shimmer h-9 rounded-lg" /> : (
              <AutoText label="Subject" value={draft.subject} onChange={(subject) => edit({ subject })} className="text-[14px] font-semibold leading-[1.35]" />
            )}
          </div>
          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-0.5">
              <span className="text-[11px] font-semibold tracking-[0.4px] text-muted">LOCATION</span>
              <span className="font-code text-[12px]">{lat && lng ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'Not recorded'}</span>
            </div>
            <div className="flex flex-1 flex-col gap-0.5">
              <span className="text-[11px] font-semibold tracking-[0.4px] text-muted">RECORDED</span>
              <span className="text-[12px]">{recordedText}</span>
            </div>
          </div>

          {(report.hazards?.length ?? 0) > 0 && (
            <div className="overflow-hidden rounded-xl border border-hairline">
              <div className="grid grid-cols-[24px_1fr_44px_40px] gap-1.5 bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted"><span>No.</span><span>Hazard</span><span>Sev.</span><span>Clip</span></div>
              {report.hazards!.map((h, i) => (
                <div key={`${h.type}-${i}`} className={`grid grid-cols-[24px_1fr_44px_40px] gap-1.5 px-2.5 py-1.5 text-[12px] ${i ? 'border-t border-hairline' : ''}`}>
                  <span>{i + 1}</span>
                  <span>{h.type}</span>
                  <span className="font-semibold" style={{ color: severity(h.severity).text }}>{h.severity}/5</span>
                  <span className="font-code">{formatClip(h.timestamp_sec)}</span>
                </div>
              ))}
            </div>
          )}

          {photos.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold tracking-[0.4px] text-muted">PHOTOS FROM THE CLIP · {photos.length} ATTACHED</span>
              <div className="grid grid-cols-2 gap-1.5">
                {photos.map((p) => (
                  <figure key={p.timestamp_sec} className="relative overflow-hidden rounded-xl bg-[#3B3E42]">
                    <img src={`data:image/jpeg;base64,${p.data}`} alt={`${p.type} at ${formatClip(p.timestamp_sec)} in the clip`} className="aspect-[4/3] w-full object-cover" />
                    <figcaption className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-[11px] text-white">{p.type} · {formatClip(p.timestamp_sec)}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          )}

          {(['impact', 'action'] as const).map((key) => (
            <div key={key} className="flex flex-col gap-1 rounded-xl bg-ai-tint px-3 py-2.5 shadow-[inset_0_0_0_1px_#D9D6FF]">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.4px] text-primary">
                <GeminiSpark size={12} />
                {key === 'impact' ? `IMPACT · ${geminiLabel}` : 'REQUESTED ACTION'}
              </span>
              {loading && !drafts[lang] ? <span className="shimmer h-10 rounded-lg" /> : (
                <AutoText label={key === 'impact' ? 'Impact' : 'Requested action'} value={draft[key]} onChange={(v) => edit({ [key]: v })} className="text-[13px] leading-[1.45]" />
              )}
            </div>
          ))}
        </article>
        <p className="no-print px-1 text-[11px] leading-4 text-muted">Nothing is sent until you tap Send now. It goes from your own Gmail (Stroll asks once for send-only access and can’t read your mail).{photos.length > 0 && ' Photos attach with Send now; Mail app can’t carry them, so attach the PDF instead.'}</p>
      </div>

      {toast && <p role="status" className="no-print fixed inset-x-0 bottom-[calc(max(var(--sab),14px)+84px)] z-10 mx-auto w-max max-w-[90%] rounded-full bg-ink px-4 py-2.5 text-[13px] text-white">{toast}</p>}

      <div className="no-print fixed inset-x-0 bottom-0 flex gap-2.5 border-t border-hairline bg-white px-5 pt-3.5 bottom-bar">
        <button type="button" onClick={() => window.print()} className="h-[52px] rounded-full border border-outline px-4 text-[14px] font-semibold text-primary">PDF</button>
        <button type="button" onClick={openMailApp} className="h-[52px] rounded-full border border-outline px-4 text-[14px] font-semibold text-primary">Mail app</button>
        <button type="button" onClick={() => void sendNow()} disabled={sending} className="gemini-action flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:opacity-60">
          <GeminiSpark size={16} white /> {sending ? 'Sending…' : 'Send now'}
        </button>
      </div>
    </div>
  );
}
