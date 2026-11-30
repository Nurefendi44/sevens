import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import './styles/cards.css';
import './styles/table.css';
import './styles/animations.css';
import App from './App.jsx';
import ErrorBoundary, { persistCrashLog } from './components/ErrorBoundary.jsx';
import { installSafeLocalStorage } from './utils/safeStorage.js';

// Must run before App mounts: prevents `QuotaExceededError` (full localStorage on iOS Safari)
// from crashing the game screen by evicting disposable caches and never throwing on write.
installSafeLocalStorage();

// Record uncaught runtime errors / promise rejections so black-screen reports can be diagnosed
// from the player's device (Local Storage key: `app_last_crash_log`).
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    persistCrashLog('window.error', event?.error || event?.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    persistCrashLog('unhandledrejection', event?.reason);
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* Root boundary: any render crash outside the table now shows a recoverable error card instead of a black screen */}
    <ErrorBoundary name="root" fullScreen>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
