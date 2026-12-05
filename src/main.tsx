import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AdminPage } from './components/AdminPage.tsx';
import { DashboardPage } from './components/DashboardPage.tsx';
import { DeviceFrame } from './components/DeviceFrame.tsx';
import { GoogleSpark } from './components/icons.tsx';
import { Landing } from './components/Landing.tsx';
import { useAuth } from './data/api.ts';
import './index.css';

const params = new URLSearchParams(window.location.search);
const inDevice = params.has('device');
if (inDevice) document.documentElement.classList.add('in-device');

// Desktop browsers get the app inside an iPhone frame; phones and tablets get it full screen.
// `any-pointer: fine` (a mouse or trackpad exists) rather than `pointer: fine`, because touchscreen
// laptops like a Lenovo Yoga report touch as the primary pointer and lost the frame.
// `?bare` forces full-width, `?frame` forces the frame.
const showFrame =
  !inDevice &&
  !params.has('bare') &&
  (params.has('frame') || window.matchMedia('(min-width: 700px) and (any-pointer: fine)').matches);

function Root() {
  const auth = useAuth();
  if (auth.status === 'loading') {
    return <div className="flex min-h-dvh items-center justify-center bg-surface"><GoogleSpark size={40} /></div>;
  }
  if (auth.status !== 'signedIn') return <Landing available={auth.status === 'signedOut'} />;
  return <App key={auth.user.uid} user={auth.user} />;
}

// Stroll is phone-only: on desktop, landing, sign-in and app all run inside the iPhone frame.
// The two staff pages are the exception: full-width, for laptops at PMC, Maha Metro and us.
const path = window.location.pathname.replace(/\/$/, '');
createRoot(document.getElementById('root')!).render(
  path === '/dashboard' ? <DashboardPage /> : path === '/admin' ? <AdminPage /> : showFrame ? <DeviceFrame /> : <Root />,
);
