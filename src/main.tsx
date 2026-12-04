import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DeviceFrame } from './components/DeviceFrame.tsx';
import { GoogleSpark } from './components/icons.tsx';
import { Landing } from './components/Landing.tsx';
import { useAuth } from './data/api.ts';
import './index.css';

const params = new URLSearchParams(window.location.search);
const inDevice = params.has('device');
if (inDevice) document.documentElement.classList.add('in-device');

// Desktop browsers get the app inside an iPhone frame; phones and tablets get it full screen.
// `?bare` opens the app full-width on desktop for debugging.
const showFrame =
  !inDevice &&
  !params.has('bare') &&
  window.matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches;

function Root() {
  const auth = useAuth();
  if (auth.status === 'loading') {
    return <div className="flex min-h-dvh items-center justify-center bg-surface"><GoogleSpark size={40} /></div>;
  }
  if (auth.status !== 'signedIn') return <Landing available={auth.status === 'signedOut'} />;
  return <App key={auth.user.uid} user={auth.user} />;
}

// Stroll is phone-only: on desktop, landing, sign-in and app all run inside the iPhone frame.
createRoot(document.getElementById('root')!).render(showFrame ? <DeviceFrame /> : <Root />);
