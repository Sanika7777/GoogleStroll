import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DeviceFrame } from './components/DeviceFrame.tsx';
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

createRoot(document.getElementById('root')!).render(showFrame ? <DeviceFrame /> : <App />);
