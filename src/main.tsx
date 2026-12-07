import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {OfflineIndicator} from './components/OfflineIndicator.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OfflineIndicator />
    <App />
  </StrictMode>,
);

