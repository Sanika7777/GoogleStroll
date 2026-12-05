import { useEffect, useState } from 'react';
import { api, signInWithGoogle, useAuth } from '../data/api';
import { relativeDay } from '../data/mobile';
import { GoogleSpark } from './icons';

export interface AdminStats {
  users: { total: number; active1d: number; active7d: number; active30d: number };
  reports: { total: number; hazards: number; fixed: number; emailed: number; replied: number };
  liveAlerts: number;
  signupsPerDay: Array<{ date: string; count: number }>;
  auditsPerDay: Array<{ date: string; count: number }>;
  recentUsers: Array<{ name: string; email: string; createdAt: string; lastSeenAt: string; audits: number }>;
}

const CONSOLE = 'https://console.firebase.google.com/project/hackathon-stroll';

/** Single-series daily bars: one hue, 4px rounded tops, 2px gaps, value on hover and in a table below. */
function DailyBars({ title, data }: { title: string; data: AdminStats['auditsPerDay'] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  return (
    <figure className="flex flex-col gap-2 rounded-3xl bg-white p-5 shadow-[0_0_0_1px_#e9eef6]">
      <figcaption className="flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-muted">{total} in 14 days</span>
      </figcaption>
      <div className="flex h-28 items-end gap-[2px] border-b border-hairline" role="img" aria-label={`${title}: ${data.map((d) => `${d.date} ${d.count}`).join(', ')}`}>
        {data.map((d) => (
          <div key={d.date} title={`${d.date}: ${d.count}`} className="group flex h-full flex-1 items-end">
            <span className="w-full rounded-t-[4px] bg-[#4285F4] group-hover:bg-[#0B57D0]" style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count ? 3 : 0 }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-muted"><span>{data[0]?.date.slice(5)}</span><span>today</span></div>
    </figure>
  );
}

/** The signed-in admin's view: stat tiles, daily bars and the user table. */
export function AdminView({ stats }: { stats: AdminStats }) {
  return (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Active today', stats.users.active1d],
              ['Active 7 days', stats.users.active7d],
              ['Active 30 days', stats.users.active30d],
              ['All users', stats.users.total],
              ['Audits', stats.reports.total],
              ['Hazards found', stats.reports.hazards],
              ['Complaints emailed', stats.reports.emailed],
              ['Authority replies', stats.reports.replied],
              ['Hazards fixed', stats.reports.fixed],
              ['Live lift/gate alerts', stats.liveAlerts],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 rounded-3xl bg-white p-4 shadow-[0_0_0_1px_#e9eef6]">
                <span className="text-[32px] font-black leading-none tracking-[-1px]">{value}</span>
                <span className="text-[13px] text-muted">{label}</span>
              </div>
            ))}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <DailyBars title="New sign-ups per day" data={stats.signupsPerDay} />
            <DailyBars title="Audits per day" data={stats.auditsPerDay} />
          </section>

          <section className="overflow-x-auto rounded-3xl bg-white p-5 shadow-[0_0_0_1px_#e9eef6]">
            <h2 className="mb-3 text-[15px] font-semibold">Users, most recently active first</h2>
            <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead className="text-muted">
                <tr><th className="py-2 font-semibold">Name</th><th className="font-semibold">Email</th><th className="font-semibold">Last active</th><th className="font-semibold">Joined</th><th className="text-right font-semibold">Audits</th></tr>
              </thead>
              <tbody>
                {stats.recentUsers.map((u) => (
                  <tr key={u.email + u.createdAt} className="border-t border-hairline">
                    <td className="py-2">{u.name}</td>
                    <td className="font-code text-[12px]">{u.email}</td>
                    <td>{relativeDay(u.lastSeenAt)}</td>
                    <td>{relativeDay(u.createdAt)}</td>
                    <td className="text-right font-code">{u.audits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
  );
}

export function AdminPage() {
  const auth = useAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (auth.status !== 'signedIn') return;
    api<AdminStats>('GET', '/api/admin/stats').then(setStats).catch((e) => setError(e instanceof Error ? e.message : 'Could not load stats.'));
  }, [auth.status]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 bg-surface px-4 py-8 text-ink sm:px-8">
      <header className="flex items-center gap-2">
        <GoogleSpark size={28} />
        <span className="text-[20px] font-bold">Stroll admin</span>
        <a href={`${CONSOLE}/authentication/users`} target="_blank" rel="noopener noreferrer" className="ml-auto text-[14px] font-semibold text-primary">Firebase users</a>
        <a href={`${CONSOLE}/firestore`} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold text-primary">Firestore</a>
      </header>

      {auth.status === 'signedOut' && (
        <button type="button" onClick={() => void signInWithGoogle()} className="h-12 self-start rounded-full bg-primary px-6 text-[15px] font-semibold text-white">Sign in with Google</button>
      )}
      {error && <p role="alert" className="rounded-2xl bg-[#FCE8E6] px-4 py-3 text-[14px] text-[#B3261E]">{error}</p>}
      {auth.status === 'signedIn' && !stats && !error && <div className="shimmer h-40 rounded-3xl" />}

      {stats && <AdminView stats={stats} />}
    </main>
  );
}
