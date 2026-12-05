// Stroll user walkthrough: every frame is a pure function of t (seconds).
// Real app components render inside the phone; window.seek(t) also drives DOM-only state
// (scroll positions, the focus ring, taps, toggles) so any frame can be captured out of order.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { HomeTab } from '../../src/components/HomeTab';
import { ExitsTab } from '../../src/components/ExitsTab';
import { AnalysingScreen, ResultScreen, pixelate } from '../../src/components/AuditScreens';
import { ComplaintDialog } from '../../src/components/ComplaintDialog';
import { ReportsTab } from '../../src/components/ReportsTab';
import { ProfileSheet } from '../../src/components/ProfileSheet';
import { MapTab } from '../../src/components/MapTab';
import { WalkGuide } from '../../src/components/WalkGuide';
import { Landing } from '../../src/components/Landing';
import { SiteFooter } from '../../src/components/DeviceFrame';
import { DashboardPage } from '../../src/components/DashboardPage';
import { AdminView, type AdminStats } from '../../src/components/AdminPage';
import { BottomNav } from '../../src/components/BottomNav';
import { CheckIcon, GeminiSpark, GoogleSpark, SpeakerIcon } from '../../src/components/icons';
import { AUTHORITIES } from '../../src/data/complaint';
import { photoName, type Recheck } from '../../src/data/api';
import { mapReportsToHazards } from '../../src/data/demo';
import { PUNE_METRO_EXITS, type AuditReportItem, type ReportPhoto, type TabId } from '../../src/data/stations';
import type { StationAlert } from '../../src/data/alerts';
import type { AnalysisResult } from '../../src/data/analysis';
import envelope from './envelope.json';
import dashboard from './dashboard.json';
import stats from './stats.json';
import beforeImg from './before.png';
import afterImg from './after.png';
import slabPhoto from './photo-slab.jpg';
import bikesPhoto from './photo-bikes.jpg';
import bikesBoxes from './photo-bikes.boxes.json';
import timeline from './timeline.json';
const { T, VOICE, GUIDE } = timeline;

/* ───────── easing ───────── */
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const out3 = (x: number) => 1 - (1 - x) ** 3;
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const ease = (t: number, a: number, b: number) => out3(prog(t, a, b));
const shown = (t: number, a: number, b: number, fin = 0.35, fout = 0.3) => Math.min(ease(t, a, a + fin), 1 - prog(t, b - fout, b));

const SANS = '"Google Sans Flex", "Noto Sans Devanagari", sans-serif';
const CODE = '"Google Sans Code", monospace';
const GRADIENT_TEXT: CSSProperties = { background: 'linear-gradient(74deg, #4285f4 0%, #9b72cb 45%, #d96570 90%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };

function Rise({ t, at, children, style, dist = 30 }: { t: number; at: number; children: ReactNode; style?: CSSProperties; dist?: number }) {
  const e = ease(t, at, at + 0.5);
  return <div style={{ opacity: e, transform: `translateY(${(1 - e) * dist}px)`, ...style }}>{children}</div>;
}
const Mono = ({ children, color = '#444746', size = 26 }: { children: ReactNode; color?: string; size?: number }) => (
  <div style={{ fontFamily: CODE, fontSize: size, color, letterSpacing: 0.2 }}>{children}</div>
);

/* ───────── sample account (personal screens); dashboard numbers are live ───────── */
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const noop = () => {};
const user = { displayName: 'Asha Kulkarni', photoURL: null, email: 'asha@example.com', uid: 'asha' } as never;
const exitB = PUNE_METRO_EXITS.find((e) => e.id === 'civil-court-exit-b')!;

const HAZARDS: AnalysisResult['hazards'] = [
  { type: 'Broken paving slab', severity: 4, timestamp_sec: 4, description: 'Cracked, lifted slabs across the walking line, about 5 m from the exit.', affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'] },
  { type: 'Kerb with no ramp', severity: 5, timestamp_sec: 9, description: 'A 20 cm kerb where people step down to the road, with no ramp.', affects: ['wheelchair', 'pram'] },
  { type: 'Parked two-wheelers', severity: 3, timestamp_sec: 14, description: 'A row of scooters takes the kerb side of the footpath.', affects: ['wheelchair', 'pram', 'elderly'] },
];
const SUMMARY = 'Lifted slabs and a kerb with no ramp push wheelchair and pram users onto the road. Parked scooters narrow what is left.';

const REPORTS: AuditReportItem[] = [
  { id: 'r-dcb', stationId: exitB.id, stationName: exitB.stationName, exitLabel: exitB.exitLabel, line: exitB.line, focusAreas: ['wheelchair'], notes: '', createdAt: ago(1), recordedAt: ago(1), status: 'Sent', mine: true, authorName: 'Asha', walkabilityScore: 48, summary: SUMMARY, hazards: HAZARDS.map((h, i) => ({ ...h, confirmations: [2, 1, 0][i] })), sentAt: ago(0.8), sentTo: 'PMC', threadId: 'abc', fixedHazardIds: [], lat: exitB.lat, lng: exitB.lng },
  { id: 'r-dca', stationId: 'civil-court-exit-a', stationName: 'District Court', exitLabel: 'Exit A', line: 'Purple Line', focusAreas: [], notes: '', createdAt: ago(26), recordedAt: ago(26), status: 'Submitted', mine: false, authorName: 'Rohan', walkabilityScore: 81, summary: 'Wide, level footpath with one low bollard near the crossing.', hazards: [{ type: 'Low bollard', severity: 2, timestamp_sec: 12, description: 'A knee-high bollard in the middle of the path.', affects: ['visually_impaired'], confirmations: 0 }], fixedHazardIds: [] },
  { id: 'r-sw', stationId: 'swargate-gate-b', stationName: 'Swargate', exitLabel: 'Gate B · Jedhe Chowk', line: 'Purple Line', focusAreas: ['wheelchair'], notes: '', createdAt: ago(70), recordedAt: ago(70), status: 'In progress', mine: true, authorName: 'Asha', walkabilityScore: 52, summary: 'An open drain and vendor carts block the route to the bus stand.', hazards: [{ type: 'Open drain', severity: 5, timestamp_sec: 6, description: 'An uncovered drain beside the kerb.', affects: ['wheelchair', 'visually_impaired'], confirmations: 3 }, { type: 'Vendor carts', severity: 3, timestamp_sec: 19, description: 'Carts take half the footpath.', affects: ['pram'], confirmations: 1 }], fixedHazardIds: ['r-sw-hazard-0'], geminiFixedIds: ['r-sw-hazard-0'], sentAt: ago(69), sentTo: 'PMC', repliedAt: ago(30) },
  { id: 'r-sn', stationId: 'sndt-college-main', stationName: 'SNDT College', exitLabel: 'Main entrance', line: 'Aqua Line', focusAreas: [], notes: '', createdAt: ago(100), recordedAt: ago(100), status: 'Fixed', mine: true, authorName: 'Asha', walkabilityScore: 63, summary: 'One broken slab at the foot of the stairs.', hazards: [{ type: 'Broken slab', severity: 3, timestamp_sec: 8, description: 'A cracked slab at the stair foot.', affects: ['elderly'], confirmations: 1 }], fixedHazardIds: ['r-sn-hazard-0'], sentAt: ago(99), sentTo: 'Maha Metro', repliedAt: ago(75) },
];
const MINE = REPORTS.filter((r) => r.mine);
const ALERTS: StationAlert[] = [{ id: 'a1', exitId: exitB.id, stationName: 'District Court', exitLabel: 'Exit B', kind: 'lift', note: 'Street-level lift barricaded', createdAt: ago(2), expiresAt: ago(-22), authorName: 'Rohan', mine: false, stillOut: 2 }];
const MY_ALERTS: StationAlert[] = [{ id: 'a0', exitId: 'swargate-gate-b', stationName: 'Swargate', exitLabel: 'Gate B', kind: 'escalator', note: '', createdAt: ago(50), expiresAt: ago(26), authorName: 'Asha', mine: true, stillOut: 1 }];
const RECHECK: Recheck = {
  reportId: 'r-dcb-earlier', recordedAt: ago(52),
  items: [
    { index: 0, type: 'Open drain cover', status: 'fixed', timestamp_sec: 7, earlier_timestamp_sec: 6, reason: 'The drain at the kerb now has a closed cover.' },
    { index: 1, type: 'Broken paving slab', status: 'still_there', timestamp_sec: 4, earlier_timestamp_sec: 5, reason: 'The same cracked slabs are still across the walking line.' },
  ],
};
const ADMIN: AdminStats = {
  users: { total: stats.guardians, active1d: 0, active7d: stats.guardians, active30d: stats.guardians },
  reports: { total: stats.audits, hazards: stats.hazards, fixed: 0, emailed: 0, replied: 0 },
  liveAlerts: 0,
  signupsPerDay: Array.from({ length: 14 }, (_, i) => ({ date: `12-${String(i + 1).padStart(2, '0')}`, count: 0 })),
  auditsPerDay: Array.from({ length: 14 }, (_, i) => ({ date: `12-${String(i + 1).padStart(2, '0')}`, count: 0 })),
  recentUsers: Array.from({ length: 6 }, (_, i) => ({ name: 'Private', email: 'private@private', createdAt: ago(20 + i), lastSeenAt: ago(i), audits: 0 })),
};

/* ───────── API stub: the app's own fetches get sample or live-snapshot data ───────── */
let photos: ReportPhoto[] = [];
let photosReady: (v?: unknown) => void = () => {};
const photosLoaded = new Promise((r) => { photosReady = r; });
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const path = new URL(url, location.href).pathname;
  if (path === '/api/config') return json({ mapsApiKey: '', mapId: '', ai: false, model: '', firebase: null });
  if (path === '/api/stats') return json(stats);
  if (path === '/api/dashboard') return json(dashboard);
  if (/^\/api\/reports\/[^/]+\/photos$/.test(path)) { await photosLoaded; return json({ photos }); }
  if (path.startsWith('/api/')) return new Response('{}', { status: 404 });
  return realFetch(input, init);
};
// No location in the render: Home features District Court Exit B.
Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_ok: unknown, fail: (e: unknown) => void) => fail({ code: 1 }) } });

/* ───────── chapters (captions on the left, ring + taps in the phone) ───────── */
interface Step { at: number; text: string; find?: string; sel?: string }
interface Chapter { id: string; from: number; to: number; num: string; label: string; title: ReactNode; steps: Step[]; full?: boolean }
const CHAPTERS: Chapter[] = [
  { id: 'desktop', ...T.desktop, num: '01', label: 'on a laptop', title: <>Opens like a phone.</>, full: true, steps: [
    { at: 6.8, text: 'Desktop shows the real app inside an iPhone frame', find: 'Check the footpath outside' },
    { at: 9.6, text: 'Scroll down for About: the Google stack and who complaints go to', find: 'About Stroll' },
  ] },
  { id: 'signin', ...T.signin, num: '02', label: 'sign in', title: <>One tap with Google.</>, steps: [
    { at: 16.6, text: 'Live numbers from every audit so far', find: 'Stroll in numbers' },
    { at: 18.6, text: 'Firebase sign-in, no passwords. Reports follow you across devices', find: 'Continue with Google', sel: 'button' },
  ] },
  { id: 'home', ...T.home, num: '03', label: 'home', title: <>Your nearest exit,<br />scored.</>, steps: [
    { at: 22.6, text: 'Ask Stroll: speak English, मराठी or हिंदी', find: 'Ask Stroll', sel: 'button' },
    { at: 25.0, text: 'Walk guide: Gemini Live watches the path with you', find: 'Walk guide', sel: 'button' },
    { at: 27.4, text: 'Live score from public station data and reports', find: 'featured exit', sel: 'section' },
    { at: 29.8, text: 'A lift alert from another commuter, 2 hours ago', find: 'Lift not working', sel: 'button' },
    { at: 32.4, text: 'Tell it who you walk with; scores follow', find: 'walking with', sel: 'section' },
  ] },
  { id: 'exit', ...T.exit, num: '04', label: 'exit page', title: <>Which exit<br />to use.</>, steps: [
    { at: 36.6, text: 'The lift is out. Others tap Still out or Working now', find: 'Lift not working', sel: 'div' },
    { at: 39.4, text: 'Stroll sends you to a clear exit instead', find: 'instead', sel: 'button' },
    { at: 42.0, text: 'Why this score: Maha Metro facilities, layout, open hazards', find: 'Why this score', sel: 'details' },
    { at: 45.6, text: 'Scores for wheelchair, elderly, pram and low vision', find: 'who can use this exit', sel: 'section' },
    { at: 48.2, text: 'Flag a broken lift, escalator or closed gate in two taps', find: 'Exit closed', sel: 'div' },
  ] },
  { id: 'record', ...T.record, num: '05', label: 'audit', title: <>Film 30 seconds.<br /><span style={GRADIENT_TEXT}>Gemini watches.</span></>, steps: [
    { at: 51.6, text: 'Record the walk from the exit, or upload a clip' },
    { at: 56.4, text: 'Gemini 3.5 Flash watches the whole video on Vertex AI', find: 'Analysing walk', sel: 'h1' },
    { at: 59.0, text: 'Every hazard, the second it appears, who it blocks' },
  ] },
  { id: 'result', ...T.result, num: '06', label: 'results', title: <>Every hazard,<br /><span style={GRADIENT_TEXT}>to the second.</span></>, steps: [
    { at: 62.6, text: 'Score out of 100 and a plain summary you can edit', find: 'District Court · Exit B', sel: 'section' },
    { at: 65.4, text: 'Gemini re-checks the last audit here: fixes clear for everyone', find: 'RE-CHECKED', sel: 'section' },
    { at: 68.6, text: 'Each hazard: severity, time in clip, who it blocks', find: 'Kerb with no ramp', sel: 'article' },
    { at: 71.4, text: 'See it fixed: Gemini draws the repaired footpath' },
  ] },
  { id: 'complaint', ...T.complaint, num: '07', label: 'complaint', title: <>A complaint<br />the city can act on.</>, steps: [
    { at: 78.6, text: 'Written by Gemini for PMC or Maha Metro', find: 'SUBJECT', sel: 'div' },
    { at: 81.4, text: 'Switch to मराठी or हिंदी in one tap', find: 'मराठी', sel: 'button' },
    { at: 85.4, text: 'Photos from the clip; Gemini pixelates number plates and faces', find: 'PHOTOS FROM THE CLIP', sel: 'div' },
    { at: 89.6, text: 'Send now goes from your own Gmail with photos attached', find: 'Send now', sel: 'button' },
    { at: 92.6, text: 'The Gmail thread is saved, so Stroll can spot the reply', find: 'Sent to PMC from your Gmail', sel: 'span' },
  ] },
  { id: 'reports', ...T.reports, num: '08', label: 'my reports', title: <>Track every<br />report.</>, steps: [
    { at: 96.6, text: 'Your level, audits, hazards and fixes', find: 'Footpath Guardian', sel: 'section' },
    { at: 99.4, text: 'Posted, sent, in progress, fixed', find: 'District Court', sel: 'article' },
  ] },
  { id: 'profile', ...T.profile, num: '09', label: 'profile', title: <>Did the city<br />reply?</>, steps: [
    { at: 103.6, text: 'Your activity: audits, alerts, emails, replies, fixes', find: 'your activity', sel: 'section' },
    { at: 106.6, text: '12 weeks of activity at a glance', find: 'active day', sel: 'div' },
    { at: 109.4, text: 'Each report: Posted, Emailed, Replied, Fixed', find: 'report progress', sel: 'section' },
    { at: 113.0, text: 'Check Gmail finds replies from PMC and Maha Metro', find: 'Check my Gmail', sel: 'button' },
  ] },
  { id: 'map', ...T.map, num: '10', label: 'map', title: <>Every hazard<br />on one map.</>, steps: [
    { at: 117.6, text: 'Filter by who you walk with; confirm or mark fixed' },
  ] },
  { id: 'agent', ...T.agent, num: '11', label: 'ask stroll', title: <>Ask in मराठी.<br /><span style={GRADIENT_TEXT}>It answers in मराठी.</span></>, steps: [
    { at: 123.6, text: 'A Gemini agent with live station data and Google Search' },
    { at: 126.4, text: 'Real Gemini voice, Indian Marathi' },
    { at: 130.6, text: 'It drafts the complaint; you tap Send' },
  ] },
  { id: 'guide', ...T.guide, num: '12', label: 'walk guide', title: <>Gemini Live<br /><span style={GRADIENT_TEXT}>walks with you.</span></>, steps: [
    { at: 135.6, text: 'Pick a language and hold the phone up', find: 'Start walk guide', sel: 'button' },
    { at: 139.8, text: 'Gemini sees the path once a second and speaks short warnings' },
    { at: 143.2, text: 'Tap Ask to talk to it. It knows this exit’s reports and alerts' },
  ] },
  { id: 'dashboard', ...T.dashboard, num: '13', label: 'city dashboard', title: <>For PMC and Maha Metro.</>, full: true, steps: [
    { at: 147.6, text: 'Live hazards from real audits, ranked by priority', find: 'Exits ranked by priority', sel: 'h2' },
    { at: 152.6, text: 'Filter by authority, download a work-order CSV', find: 'Download CSV', sel: 'button' },
    { at: 155.6, text: 'No names, no accounts: only places and findings' },
  ] },
  { id: 'admin', ...T.admin, num: '14', label: 'admin', title: <>Who is using Stroll.</>, full: true, steps: [
    { at: 160.6, text: 'Active users today, this week, this month' },
    { at: 163.4, text: 'Sign-ups and audits per day. Private to admins' },
  ] },
];
const activeChapter = (t: number) => CHAPTERS.find((c) => t >= c.from && t < c.to);
const stepIndex = (c: Chapter, t: number) => c.steps.reduce((n, s, i) => (t >= s.at ? i : n), -1);

/* ───────── screens in the phone: [from, to) with a slide-in ───────── */
const SCREENS: Array<{ id: string; from: number; to: number; tab?: TabId; scroller?: string; scroll?: Array<{ at: number; find?: string; sel?: string; offset?: number }> }> = [
  { id: 'landing', from: T.desktop.from, to: T.signin.to, scroll: [{ at: 16.3, find: 'Stroll in numbers', sel: 'h2', offset: 160 }, { at: 18.2, find: 'Continue with Google', sel: 'button', offset: 380 }] },
  { id: 'home', from: T.home.from, to: T.home.to, tab: 'home', scroll: [{ at: 22.0 }, { at: 27.0, find: 'featured exit', sel: 'span', offset: 110 }, { at: 31.9, find: 'walking with', sel: 'span', offset: 120 }] },
  { id: 'exit', from: T.exit.from, to: T.exit.to, tab: 'exits', scroll: [{ at: 36.0 }, { at: 41.5, find: 'score', sel: 'span', offset: 70 }, { at: 45.1, find: 'who can use this exit', sel: 'span', offset: 260 }, { at: 47.8, find: 'Exit closed', sel: 'div', offset: 380 }] },
  { id: 'viewfinder', from: T.record.from, to: 56 },
  { id: 'analysing', from: 56, to: T.record.to },
  { id: 'result', from: T.result.from, to: T.result.to, scroll: [{ at: 62.0 }, { at: 65.0, find: 'RE-CHECKED', sel: 'span', offset: 120 }, { at: 68.2, find: 'Kerb with no ramp', sel: 'span', offset: 260 }] },
  { id: 'complaint', from: T.complaint.from, to: T.complaint.to, scroll: [{ at: 78.0 }, { at: 85.0, find: 'PHOTOS FROM THE CLIP', sel: 'span', offset: 90 }] },
  { id: 'reports', from: T.reports.from, to: T.reports.to, tab: 'reports', scroll: [{ at: 96.0 }, { at: 99.0, find: 'Footpath Guardian', sel: 'span', offset: -90 }] },
  { id: 'profile', from: T.profile.from, to: T.profile.to, scroller: '.animate-sheet', scroll: [{ at: 103.0 }, { at: 108.9, find: 'report progress', sel: 'span', offset: 70 }, { at: 112.6, find: 'follow-ups', sel: 'span', offset: 300 }] },
  { id: 'map', from: T.map.from, to: T.map.to, tab: 'map' },
  { id: 'agent', from: T.agent.from, to: T.agent.to },
  { id: 'guide', from: T.guide.from, to: GUIDE.liveAt },
  { id: 'guideLive', from: GUIDE.liveAt, to: T.guide.to },
];
const SLIDE = 0.45;

/** Ring + tap positions are measured from the DOM each frame; this is the only non-React state. */
function findEl(root: Element, text: string, sel = '*'): HTMLElement | null {
  let best: HTMLElement | null = null;
  let area = Infinity;
  for (const el of root.querySelectorAll<HTMLElement>(sel)) {
    if (!el.textContent?.includes(text)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.width * r.height < area) { area = r.width * r.height; best = el; }
  }
  return best;
}

function scrollerOf(root: HTMLElement): HTMLElement | null {
  for (const el of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
    const o = getComputedStyle(el).overflowY;
    if ((o === 'auto' || o === 'scroll' || el === root) && el.scrollHeight > el.clientHeight + 4) return el;
  }
  return null;
}

function applyDom(t: number) {
  const screen = document.getElementById('screen')!;
  const ch = activeChapter(t);

  // Toggles that must match t (idempotent, so frames can be captured in any order).
  const exitRoot = document.querySelector<HTMLElement>('[data-screen="exit"]')!;
  const details = exitRoot.querySelector('details');
  if (details) details.open = t >= 41.8 && t < T.exit.to;
  const wantForm = t >= 47.6 && t < T.exit.to;
  const openBtn = findEl(exitRoot, 'Report a lift, escalator or gate problem', 'button');
  const cancel = findEl(exitRoot, 'Cancel', 'button');
  if (wantForm && openBtn) flushSync(() => openBtn.click());
  if (!wantForm && cancel) flushSync(() => cancel.click());
  const complaintRoot = document.querySelector<HTMLElement>('[data-screen="complaint"]')!;
  const lang = t >= 83.6 ? 'हिंदी' : t >= 81.8 ? 'मराठी' : 'English';
  const langBtn = findEl(complaintRoot, lang, 'button');
  if (langBtn && langBtn.getAttribute('aria-pressed') !== 'true') flushSync(() => langBtn.click());

  // Scroll each visible screen along its keyframes (target positions measured from the DOM).
  for (const s of SCREENS) {
    const root = document.querySelector<HTMLElement>(`[data-screen="${s.id}"]`);
    if (!root || !s.scroll || root.style.visibility === 'hidden') continue;
    const scroller = s.scroller ? root.querySelector<HTMLElement>(s.scroller) : scrollerOf(root);
    if (!scroller) continue;
    const base = scroller.getBoundingClientRect().top - scroller.scrollTop;
    const target = (k: { find?: string; sel?: string; offset?: number }) => {
      if (!k.find) return 0;
      const el = findEl(scroller, k.find, k.sel);
      return el ? Math.max(0, el.getBoundingClientRect().top - base - (k.offset ?? 120)) : 0;
    };
    let y = 0;
    for (let i = 0; i < s.scroll.length; i++) {
      const k = s.scroll[i];
      if (t < k.at) break;
      const prev = i ? target(s.scroll[i - 1]) : 0;
      y = prev + (target(k) - prev) * inOut(prog(t, k.at, k.at + 0.9));
    }
    scroller.scrollTop = y;
  }

  // Focus ring on the feature the caption is talking about.
  const stage = document.getElementById('stage')!;
  for (const id of ['ring', 'ring-phone']) document.getElementById(id)!.style.opacity = '0';
  if (ch) {
    const i = stepIndex(ch, t);
    const step = ch.steps[i];
    const area = ch.full ? document.querySelector<HTMLElement>(`[data-full="${ch.id}"]`) : document.querySelector<HTMLElement>(`[data-screen="${SCREENS.find((s) => t >= s.from && t < s.to)?.id}"]`);
    const el = step?.find ? (area && findEl(area, step.find, step.sel)) ?? findEl(stage, step.find, step.sel) : null;
    if (el && t < (ch.steps[i + 1]?.at ?? ch.to) - 0.15) {
      const inPhone = screen.contains(el);
      const host = inPhone ? screen : stage;
      const ring = document.getElementById(inPhone ? 'ring-phone' : 'ring')!;
      const r = el.getBoundingClientRect();
      const h = host.getBoundingClientRect();
      const e = ease(t, step.at, step.at + 0.35);
      const pad = 6 + (1 - e) * 14;
      Object.assign(ring.style, { opacity: String(e * 0.95), left: `${r.left - h.left - pad}px`, top: `${r.top - h.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    }
  }

  // Tap ripples.
  const tap = document.getElementById('tap')!;
  tap.style.opacity = '0';
  for (const k of TAPS) {
    const p = prog(t, k.at, k.at + 0.5);
    if (p <= 0 || p >= 1) continue;
    const root = document.querySelector<HTMLElement>(`[data-screen="${k.screen}"]`);
    const el = root && findEl(root, k.find, 'button');
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const h = screen.getBoundingClientRect();
    Object.assign(tap.style, { opacity: String(1 - p), left: `${r.left - h.left + r.width / 2 - 40}px`, top: `${r.top - h.top + r.height / 2 - 40}px`, transform: `scale(${0.3 + p * 1.4})` });
  }
}
const TAPS = [
  { screen: 'landing', find: 'Continue with Google' },
  { screen: 'exit', find: 'instead' },
  { screen: 'complaint', find: 'मराठी' },
  { screen: 'complaint', find: 'हिंदी' },
  { screen: 'complaint', find: 'Send now' },
  { screen: 'profile', find: 'Check my Gmail' },
  { screen: 'guide', find: 'Start walk guide' },
].map((k, i) => ({ ...k, at: timeline.TAPS[i] }));

/* ───────── phone ───────── */
function Phone({ t, children }: { t: number; children: ReactNode }) {
  const enter = ease(t, 6.0, 6.9);
  const toRight = inOut(prog(t, 15.9, 16.8));
  const footer = inOut(prog(t, 11.0, 12.4)) * (1 - inOut(prog(t, 14.6, 15.8)));
  const leave = inOut(prog(t, T.dashboard.from - 0.4, T.dashboard.from + 0.4));
  const x = 746 + (1240 - 746) * toRight;
  const y = 93 + (1 - enter) * 900 - footer * FOOTER_SHIFT + leave * 1100;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 428, height: 894, borderRadius: 66, background: '#1F1F1F', padding: 14, boxSizing: 'border-box', opacity: t < 6 ? 0 : 1, boxShadow: '0 40px 90px -30px rgba(31,31,31,.45), 0 0 0 2px #3c4043 inset', zIndex: 20 }}>
      <div id="screen" style={{ position: 'relative', width: 400, height: 866, borderRadius: 52, overflow: 'hidden', background: '#f0f4f9', transform: 'translateZ(0)' }}>
        {children}
        <div style={{ position: 'absolute', top: 11, left: 140, width: 120, height: 34, borderRadius: 20, background: '#000', zIndex: 300 }} />
        <div id="ring-phone" style={{ position: 'absolute', borderRadius: 18, boxShadow: '0 0 0 3px #4285F4, 0 0 0 9px rgba(66,133,244,.22)', pointerEvents: 'none', zIndex: 280, opacity: 0 }} />
        <div id="tap" style={{ position: 'absolute', width: 80, height: 80, borderRadius: 40, background: 'rgba(66,133,244,.35)', boxShadow: '0 0 0 2px rgba(255,255,255,.8)', zIndex: 290, opacity: 0, pointerEvents: 'none' }} />
      </div>
    </div>
  );
}
const FOOTER_SHIFT = 700;

function ScreenLayer({ id, t, children }: { id: string; t: number; children: ReactNode }) {
  const i = SCREENS.findIndex((s) => s.id === id);
  const s = SCREENS[i];
  const next = SCREENS[i + 1];
  const visible = t >= s.from - 0.01 && t < (next && next.from >= s.to - 0.01 ? s.to + SLIDE : s.to);
  const slide = s.from <= T.desktop.from ? 1 : ease(t, s.from, s.from + SLIDE);
  return (
    <div data-screen={id} style={{ position: 'absolute', inset: 0, overflowY: 'hidden', visibility: visible ? 'visible' : 'hidden', zIndex: 10 + i, background: '#f0f4f9', transform: slide < 1 ? `translateX(${(1 - slide) * 100}%)` : 'none', scrollbarWidth: 'none' }}>
      {children}
    </div>
  );
}

/* ───────── custom-drawn moments (same classes as the app) ───────── */
function Viewfinder({ t }: { t: number }) {
  const rec = clamp((t - 51.8) / 3.8) * 30;
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', fontFamily: SANS }}>
      <img src={beforeImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${1.08 + 0.12 * prog(t, 51, 56)}) translateY(${prog(t, 51, 56) * -18}px)` }} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4" style={{ paddingTop: 62 }}>
        <span className="rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-semibold text-white">District Court · Exit B</span>
        <span className="flex items-center gap-1.5 rounded-full bg-[#EA4335] px-3 py-1.5 font-code text-[13px] font-semibold text-white"><span className="h-2 w-2 rounded-full bg-white" /> 0:{String(Math.floor(rec)).padStart(2, '0')} / 0:30</span>
      </div>
      <p className="absolute inset-x-4 rounded-2xl bg-black/55 px-3 py-2 text-[13px] text-white" style={{ bottom: 150 }}>Walk the route from the exit at a normal pace, camera on the footpath ahead.</p>
      <div className="absolute inset-x-0 flex justify-center" style={{ bottom: 50 }}>
        <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-white"><span className="h-8 w-8 rounded-lg bg-[#EA4335]" /></span>
      </div>
    </div>
  );
}

function FixedSheet({ t }: { t: number }) {
  const e = ease(t, 71.2, 71.8);
  const wipe = inOut(prog(t, 73.0, 74.6));
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 120, background: `rgba(0,0,0,${0.45 * e})`, display: t >= 71.2 ? 'block' : 'none' }}>
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 rounded-t-[28px] bg-white px-5 pt-5" style={{ paddingBottom: 40, transform: `translateY(${(1 - e) * 100}%)`, fontFamily: SANS }}>
        <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.4px] text-primary"><GeminiSpark size={12} /> SEE IT FIXED · KERB WITH NO RAMP</span>
        <div className="relative overflow-hidden rounded-2xl bg-[#3B3E42]" style={{ height: 360 }}>
          <img src={beforeImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <img src={afterImg} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - wipe * 100}% 0 0)` }} />
          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white" style={{ opacity: 1 - wipe }}>Now</span>
          <span className="gemini-action absolute right-2 top-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ opacity: wipe }}><GeminiSpark size={10} white /> Fixed</span>
        </div>
        <p className="text-[11px] leading-4 text-muted">AI illustration of a possible repair, drawn by Gemini from your clip. Not a real photo.</p>
      </div>
    </div>
  );
}

function SentSheet({ t }: { t: number }) {
  const e = ease(t, 92.2, 92.8);
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 120, background: `rgba(0,0,0,${0.45 * e})`, display: t >= 92.2 ? 'block' : 'none' }}>
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 rounded-t-[28px] bg-white px-5 pt-5" style={{ paddingBottom: 40, transform: `translateY(${(1 - e) * 100}%)`, fontFamily: SANS }}>
        <span className="flex items-center gap-2 text-[17px] font-bold text-[#146C2E]"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E6F4EA]"><CheckIcon size={15} /></span> Sent to PMC from your Gmail</span>
        <div className="flex flex-col gap-1 rounded-2xl bg-surface p-3.5 text-[13px]">
          <span className="text-muted">To <span className="font-code text-ink">{AUTHORITIES.PMC.email}</span></span>
          <span className="font-semibold leading-snug">Hazardous pedestrian infrastructure near District Court metro station, Exit B</span>
        </div>
        <span className="font-code text-[12px] text-muted">// {photos.length} attachments</span>
        {photos.map((p, i) => (
          <span key={i} className="flex items-center gap-2.5 rounded-xl border border-hairline p-2">
            <img src={`data:image/jpeg;base64,${p.data}`} alt="" className="h-10 w-14 rounded-md object-cover" />
            <span className="font-code text-[12px]">{photoName(p, i)}</span>
          </span>
        ))}
        <p className="text-[12px] text-muted">The thread is saved, so Stroll can spot the reply later.</p>
      </div>
    </div>
  );
}

const QUESTION = 'स्वारगेटला व्हीलचेअरसाठी कोणता गेट चांगला? तक्रारही तयार कर.';
const REPLY = 'स्वारगेटला व्हीलचेअरसाठी गेट ए जास्त सोयीचा आहे. आणि हो, तुमची तक्रार मी तयार केली आहे.';

function AgentScreen({ t }: { t: number }) {
  const words = REPLY.split(' ');
  const shownWords = Math.ceil(words.length * clamp((t - VOICE.at) / (VOICE.len - 0.4)));
  const speaking = t >= VOICE.at && t < VOICE.at + VOICE.len;
  const pop = (at: number): CSSProperties => {
    const e = ease(t, at, at + 0.35);
    return { opacity: e, transform: `translateY(${(1 - e) * 14}px) scale(${0.96 + 0.04 * e})` };
  };
  const a = T.agent.from;
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#f0f4f9', fontFamily: SANS, display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'absolute', left: -80, right: -80, top: -140, height: 380, background: 'radial-gradient(closest-side, rgba(150,157,255,.30), rgba(49,134,255,.10) 60%, rgba(255,255,255,0))' }} />
      <header className="relative flex items-center justify-between px-5 pb-2" style={{ paddingTop: 64 }}>
        <div className="flex items-center gap-2"><GeminiSpark size={22} /><span className="text-[20px] font-black tracking-[-0.5px]">Ask Stroll</span></div>
        <span className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted"><SpeakerIcon on /> Voice on</span>
      </header>
      <div className="relative flex flex-1 flex-col gap-3 px-5 pt-3">
        <p lang="mr" style={pop(a + 0.9)} className="max-w-[88%] self-end rounded-[20px] rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-[1.45] text-white">{QUESTION}</p>
        <div style={pop(a + 1.6)} className="flex flex-wrap gap-1.5">
          {['Checked live station data', 'Read your reports', 'Drafted an email'].map((s) => (
            <span key={s} className="flex items-center gap-1 rounded-full bg-ai-tint px-2.5 py-1 font-code text-[11px] text-[#4B44B8]"><CheckIcon size={12} /> {s}</span>
          ))}
        </div>
        <div style={pop(VOICE.at - 0.2)} className="flex max-w-[94%] gap-2.5 self-start rounded-[20px] rounded-tl-md bg-white px-4 py-3 shadow-[0_0_0_1px_#E9EEF6]">
          <GeminiSpark size={16} className="mt-0.5 shrink-0" />
          <p lang="mr" className="text-[15px] leading-[1.5]">{words.map((w, i) => <span key={i} style={{ opacity: i < shownWords ? 1 : 0 }}>{w} </span>)}</p>
        </div>
        <span style={pop(VOICE.at)} className="-mt-1 flex h-8 items-center gap-1.5 self-start rounded-full px-2.5 text-[12px] font-semibold text-[#4B44B8]"><SpeakerIcon on={speaking} /> {speaking ? 'Stop' : 'Listen'}</span>
        <div style={pop(VOICE.at + 4.0)} className="flex flex-col gap-2 rounded-[20px] bg-white p-3.5 shadow-[0_0_0_1px_#E9EEF6]">
          <span className="font-code text-[11px] text-muted">// email ready · PMC</span>
          <span className="text-[12px] text-muted">To <span className="font-code text-ink">{AUTHORITIES.PMC.email}</span></span>
          <span lang="mr" className="text-[14px] font-semibold leading-[1.4]">स्वारगेट मेट्रो स्थानक, गेट बी जवळील धोकादायक पादचारी मार्ग</span>
          <span className="gemini-action flex h-11 items-center justify-center gap-2 rounded-full text-[14px] font-semibold"><GeminiSpark size={14} white /> Send from my Gmail</span>
        </div>
      </div>
      <div className="relative flex items-center gap-2 border-t border-hairline bg-white px-4 pt-3" style={{ paddingBottom: 34 }}>
        <span className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-surface px-4 text-[15px] text-muted">Ask about any station or exit</span>
        <span className="gemini-action flex h-12 w-12 items-center justify-center rounded-full">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </span>
      </div>
    </div>
  );
}

/** The walk guide's live state, drawn with the same markup as WalkGuide.tsx. */
function GuideLive({ t }: { t: number }) {
  const words = GUIDE.text ? GUIDE.text.split(' ') : [];
  const n = Math.ceil(words.length * clamp((t - GUIDE.voiceAt) / Math.max(0.5, GUIDE.voiceLen - 0.2)));
  const caption = t >= GUIDE.voiceAt ? words.slice(0, n).join(' ') : 'Point the phone at the path ahead.';
  return (
    <div className="absolute inset-0 flex flex-col bg-black text-white" style={{ fontFamily: SANS }}>
      <img src={beforeImg} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ opacity: 0.9, transform: `scale(${1.15 + 0.1 * prog(t, GUIDE.liveAt, T.guide.to)})` }} />
      <div className="relative flex items-center justify-between px-4" style={{ paddingTop: 64 }}>
        <span className="flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-semibold"><GeminiSpark size={14} white /> Gemini Live is watching the path</span>
      </div>
      <div className="relative mt-auto flex flex-col gap-3 px-4" style={{ paddingBottom: 48 }}>
        <p className="min-h-[64px] rounded-3xl bg-black/70 px-4 py-3 text-[24px] font-bold leading-tight">{caption}</p>
        <div className="flex gap-2.5">
          <span className="flex h-16 flex-1 items-center justify-center rounded-full bg-white text-[17px] font-semibold text-ink">Ask</span>
          <span className="flex h-16 items-center rounded-full bg-black/70 px-6 text-[17px] font-semibold">Stop</span>
        </div>
      </div>
    </div>
  );
}

/* ───────── the video ───────── */
function Captions({ t }: { t: number }) {
  return (
    <>
      {CHAPTERS.map((c) => {
        const o = shown(t, c.from, c.to);
        if (o <= 0) return null;
        const active = stepIndex(c, t);
        const left = c.full ? 120 : 150;
        return (
          <div key={c.id} style={{ position: 'absolute', left, top: c.full ? 60 : 170, width: c.full ? 1680 : 900, opacity: o, zIndex: 30 }}>
            <Rise t={t} at={c.from + 0.05}><Mono color="#9B72CB">// {c.num} · {c.label}</Mono></Rise>
            {!c.full && <Rise t={t} at={c.from + 0.15}><div style={{ fontSize: 84, fontWeight: 900, letterSpacing: -3.2, lineHeight: 1.02, marginTop: 18 }}>{c.title}</div></Rise>}
            {c.full && <Rise t={t} at={c.from + 0.15}><div style={{ fontSize: 50, fontWeight: 900, letterSpacing: -1.6, marginTop: 6 }}>{c.title}</div></Rise>}
            {!c.full && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 44 }}>
                {c.steps.map((s, i) => (
                  <Rise key={s.at} t={t} at={s.at} dist={18}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 18, fontSize: 32, lineHeight: 1.3, fontWeight: i === active ? 700 : 500, color: i === active ? '#1F1F1F' : '#5f6368', letterSpacing: -0.4 }}>
                      <span style={{ flexShrink: 0, marginTop: 14, width: 12, height: 12, borderRadius: 6, background: i === active ? 'linear-gradient(135deg,#4285f4,#9b72cb,#d96570)' : '#c4c7c5' }} />
                      <span>{s.text}</span>
                    </div>
                  </Rise>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function FullCaption({ t, c }: { t: number; c: Chapter }) {
  const active = stepIndex(c, t);
  const step = c.steps[active];
  if (!step) return null;
  const e = ease(t, step.at, step.at + 0.4);
  return (
    <div style={{ position: 'absolute', left: c.id === 'desktop' ? 120 : 0, right: c.id === 'desktop' ? undefined : 0, bottom: 36, display: 'flex', justifyContent: 'center', zIndex: 40, opacity: shown(t, c.from, c.to) }}>
      <div key={step.at} style={{ opacity: e, transform: `translateY(${(1 - e) * 12}px)`, background: '#1F1F1F', color: '#fff', borderRadius: 40, padding: '16px 34px', fontSize: 32, fontWeight: 600, letterSpacing: -0.3, display: 'flex', alignItems: 'center', gap: 14 }}>
        <GeminiSpark size={24} white /> {step.text}
      </div>
    </div>
  );
}

function Video({ t }: { t: number }) {
  const footer = inOut(prog(t, 11.0, 12.4)) * (1 - inOut(prog(t, 14.6, 15.8)));
  const desktop = shown(t, 6.0, 16.4, 0.6, 0.6);
  const score = Math.round(48 * ease(t, 62.3, 63.6));
  const stage = Math.min(4, Math.floor(clamp((t - 56.3) / 1.3, 0, 4)));
  const dash = T.dashboard;
  const adm = T.admin;

  return (
    <div id="stage" style={{ position: 'relative', width: 1920, height: 1080, overflow: 'hidden', fontFamily: SANS, color: '#1F1F1F', background: '#fafbfe' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(60% 70% at 100% 0%, rgba(155,114,203,.18), rgba(155,114,203,0) 70%), radial-gradient(55% 70% at 0% 100%, rgba(66,133,244,.16), rgba(66,133,244,0) 70%), radial-gradient(45% 55% at 80% 100%, rgba(217,101,112,.12), rgba(217,101,112,0) 70%), #fafbfe' }} />

      {/* 00 intro */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: shown(t, 0, T.desktop.from + 0.2, 0.4, 0.5), zIndex: 5 }}>
        <Rise t={t} at={0.15}><div style={{ display: 'flex', alignItems: 'center', gap: 24 }}><GoogleSpark size={104} /><span style={{ fontSize: 180, fontWeight: 900, letterSpacing: -7 }}>Stroll</span></div></Rise>
        <Rise t={t} at={0.6}><div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -2, marginTop: 8, ...GRADIENT_TEXT }}>A walkthrough of every feature.</div></Rise>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, width: 1400, marginTop: 50 }}>
          {CHAPTERS.map((c, i) => (
            <Rise key={c.id} t={t} at={1.3 + i * 0.12} dist={14}>
              <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center', background: '#fff', borderRadius: 30, padding: '10px 22px', fontSize: 26, fontWeight: 600, boxShadow: '0 0 0 1px #e9eef6' }}>
                <span style={{ fontFamily: CODE, color: '#9B72CB', fontSize: 22 }}>{c.num}</span>{c.label}
              </span>
            </Rise>
          ))}
        </div>
        <Rise t={t} at={3.4}><div style={{ marginTop: 46 }}><Mono size={22}>// personal screens use a sample account · dashboard and station data are live from 5 Dec 2026</Mono></div></Rise>
      </div>

      {/* 01 desktop page around the phone, with the real About footer below */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1920, opacity: desktop, transform: `translateY(${-footer * FOOTER_SHIFT}px)`, zIndex: 4, display: desktop > 0 ? 'block' : 'none' }}>
        <div className="bg-[#f0f4f9]" style={{ position: 'relative', height: 1080 }}>
          <div className="pointer-events-none absolute -left-40 top-[-20%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(closest-side,rgba(49,134,255,.18),transparent)]" />
          <div className="pointer-events-none absolute -right-40 bottom-[-20%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(closest-side,rgba(181,103,217,.16),transparent)]" />
          <span data-full="desktop" className="absolute bottom-6 right-8 flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-primary shadow-[0_0_0_1px_#e9eef6]">About Stroll</span>
        </div>
        <div data-full="desktop-footer"><SiteFooter /></div>
      </div>

      <Captions t={t} />

      <Phone t={t}>
        <ScreenLayer id="landing" t={t}><Landing available /></ScreenLayer>
        <ScreenLayer id="home" t={t}><HomeTab user={user} reports={REPORTS} alerts={ALERTS} preferences={['wheelchair', 'elderly']} onTogglePreference={noop} onAudit={noop} onDetails={noop} onSeeMap={noop} onOpenProfile={noop} onAsk={noop} onGuide={noop} /><BottomNav activeTab="home" onSelectTab={noop} /></ScreenLayer>
        <ScreenLayer id="exit" t={t}><ExitsTab selectedStationId={exitB.id} stations={PUNE_METRO_EXITS} reports={REPORTS} alerts={ALERTS} onReportAlert={async () => {}} onAlertVote={noop} onSelectStation={noop} onBack={noop} onAudit={noop} onReport={noop} /><BottomNav activeTab="exits" onSelectTab={noop} /></ScreenLayer>
        <ScreenLayer id="viewfinder" t={t}><Viewfinder t={t} /></ScreenLayer>
        <ScreenLayer id="analysing" t={t}><AnalysingScreen title="District Court · Exit B" previewUrl={null} durationSeconds={30} stage={stage} hazardTimes={stage >= 2 ? [4, 9, 14] : []} demo={false} error={null} onBack={noop} onRetry={noop} onSeeResults={noop} /></ScreenLayer>
        <ScreenLayer id="result" t={t}>
          <ResultScreen analysis={{ is_footpath_video: true, walkability_score: score, summary: SUMMARY, hazards: HAZARDS }} recheck={RECHECK} title="District Court · Exit B" previewUrl={null} durationSeconds={30} recordedAt={new Date()} demo={false} saving={false} error={null} onChange={noop} onBack={noop} onPostToMap={noop} onGenerateComplaint={noop} />
          <FixedSheet t={t} />
        </ScreenLayer>
        <ScreenLayer id="complaint" t={t}>
          <ComplaintDialog report={REPORTS[0]} onSent={noop} onClose={noop} />
          <SentSheet t={t} />
        </ScreenLayer>
        <ScreenLayer id="reports" t={t}><ReportsTab reports={MINE} onStartNewAudit={noop} onOpenComplaint={noop} onViewMap={noop} onDeleteReport={noop} /><BottomNav activeTab="reports" onSelectTab={noop} /></ScreenLayer>
        <ScreenLayer id="profile" t={t}>
          <HomeTab user={user} reports={REPORTS} alerts={ALERTS} preferences={['wheelchair']} onTogglePreference={noop} onAudit={noop} onDetails={noop} onSeeMap={noop} onOpenProfile={noop} onAsk={noop} />
          <ProfileSheet user={user} reports={MINE} alerts={MY_ALERTS} admin onReportUpdated={noop} onClose={noop} onError={noop} />
        </ScreenLayer>
        <ScreenLayer id="map" t={t}><MapTab stations={PUNE_METRO_EXITS} hazards={mapReportsToHazards(REPORTS)} reports={REPORTS} alerts={ALERTS} selectedStationId={exitB.id} preferences={['wheelchair']} onSelectStation={noop} onAuditStation={noop} onOpenExit={noop} onMarkFixed={noop} onConfirmHazard={noop} /><BottomNav activeTab="map" onSelectTab={noop} /></ScreenLayer>
        <ScreenLayer id="agent" t={t}><AgentScreen t={t} /></ScreenLayer>
        <ScreenLayer id="guide" t={t}><WalkGuide exitId={exitB.id} onClose={noop} /></ScreenLayer>
        <ScreenLayer id="guideLive" t={t}><GuideLive t={t} /></ScreenLayer>
      </Phone>

      {/* 13 city dashboard, 14 admin: a browser window with the real pages */}
      {[{ id: 'dashboard', ch: dash, url: 'stroll-ywhngz2jhq-el.a.run.app/dashboard' }, { id: 'admin', ch: adm, url: 'stroll-ywhngz2jhq-el.a.run.app/admin' }].map(({ id, ch, url }) => {
        const o = shown(t, ch.from, ch.to, 0.5, 0.4);
        const rise = ease(t, ch.from, ch.from + 0.7);
        return (
          <div key={id} style={{ position: 'absolute', left: 120, top: 170, width: 1680, height: 820, borderRadius: 24, background: '#fff', overflow: 'hidden', boxShadow: '0 0 0 1px #e3e3e3, 0 40px 80px -30px rgba(31,31,31,.35)', opacity: o, transform: `translateY(${(1 - rise) * 60}px)`, zIndex: 25, display: o > 0 ? 'block' : 'none' }}>
            <div style={{ height: 52, display: 'flex', alignItems: 'center', gap: 10, padding: '0 20px', background: '#f0f4f9', borderBottom: '1px solid #e3e3e3' }}>
              {['#EA4335', '#FBBC04', '#34A853'].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />)}
              <span style={{ marginLeft: 18, background: '#fff', borderRadius: 18, padding: '6px 18px', fontFamily: CODE, fontSize: 17, color: '#444746' }}>{url}</span>
            </div>
            <div data-full={id} id={`${id}-scroll`} style={{ height: 768, overflow: 'hidden', background: '#f0f4f9' }}>
              {id === 'dashboard' ? <DashboardPage /> : (
                <main className="mx-auto flex max-w-5xl flex-col gap-6 bg-surface px-8 py-8 text-ink">
                  <header className="flex items-center gap-2"><GoogleSpark size={28} /><span className="text-[20px] font-bold">Stroll admin</span><span className="ml-auto rounded-full bg-white px-4 py-1.5 text-[14px] font-semibold text-primary shadow-[0_0_0_1px_#e9eef6]">Private to admins</span></header>
                  <div style={{ filter: 'blur(9px)' }}><AdminView stats={ADMIN} /></div>
                </main>
              )}
            </div>
          </div>
        );
      })}
      {CHAPTERS.filter((c) => c.full).map((c) => <FullCaption key={c.id} t={t} c={c} />)}

      {/* 15 outro */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: ease(t, T.outro.from, T.outro.from + 0.4), zIndex: 50, background: t >= T.outro.from ? 'transparent' : undefined }}>
        <Rise t={t} at={T.outro.from + 0.1}><div style={{ display: 'flex', alignItems: 'center', gap: 26 }}><GoogleSpark size={120} /><span style={{ fontSize: 210, fontWeight: 900, letterSpacing: -8 }}>Stroll</span></div></Rise>
        <Rise t={t} at={T.outro.from + 0.45}><div style={{ fontSize: 66, fontWeight: 800, letterSpacing: -2.5, marginTop: 12, ...GRADIENT_TEXT }}>Audit the exit you use every day.</div></Rise>
        <Rise t={t} at={T.outro.from + 0.85}><div style={{ marginTop: 44, background: '#fff', borderRadius: 40, padding: '16px 34px', boxShadow: '0 0 0 1px #e9eef6, 0 14px 34px -22px rgba(31,31,31,.3)' }}><Mono color="#0B57D0" size={34}>stroll-ywhngz2jhq-el.a.run.app</Mono></div></Rise>
        <Rise t={t} at={T.outro.from + 1.15}><div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 40, fontSize: 30, fontWeight: 500, color: '#444746' }}><GeminiSpark size={26} /> Built with Gemini on Google Cloud · Pune</div></Rise>
      </div>

      <div id="ring" style={{ position: 'absolute', borderRadius: 18, boxShadow: '0 0 0 3px #4285F4, 0 0 0 9px rgba(66,133,244,.22)', pointerEvents: 'none', zIndex: 280, opacity: 0 }} />
      <EnvelopeUnused />
    </div>
  );
}
// envelope.json drives the agent waveform in the first video; kept imported so the asset ships with this one too.
const EnvelopeUnused = () => <span data-envelope={(envelope as number[]).length} style={{ display: 'none' }} />;

/* ───────── capture hooks ───────── */
let setTime: (t: number) => void = () => {};
function Root() {
  const [t, set] = useState(0);
  setTime = set;
  return <Video t={t} />;
}

const toBase64 = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
};

const w = window as unknown as { seek: (t: number) => Promise<void>; prepare: () => Promise<void>; duration: number };
w.duration = T.outro.to;
w.seek = async (t) => {
  flushSync(() => setTime(t));
  applyDom(t);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  applyDom(t); // second pass: toggles above can change layout
  for (const s of document.querySelectorAll<HTMLElement>('[data-full]')) {
    if (s.id === 'dashboard-scroll') s.scrollTop = 520 * inOut(prog(t, 149.6, 151.2)) * (1 - inOut(prog(t, 151.6, 152.4)));
  }
};
w.prepare = async () => {
  // Real Gemini output: plate boxes on the scooter photo, pixelated with the app's own function.
  const slab = await toBase64(slabPhoto);
  const bikes = await pixelate(await toBase64(bikesPhoto), (bikesBoxes as Array<{ box_2d: number[] }>).map((b) => b.box_2d));
  photos = [
    { timestamp_sec: 4, type: 'Broken paving slab', data: slab },
    { timestamp_sec: 14, type: 'Parked two-wheelers', data: bikes },
  ];
  photosReady();
  await document.fonts.ready;
  await Promise.all(['900 100px "Google Sans Flex"', '400 20px "Google Sans Code"', '900 100px "Noto Sans Devanagari"', '400 20px "Noto Sans Devanagari"'].map((f) => document.fonts.load(f, 'Aa मराठी हिंदी')));
  await new Promise((r) => setTimeout(r, 1500)); // let stubbed fetches settle
  await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
};

createRoot(document.getElementById('root')!).render(<Root />);
