import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

const CRASH_LOG_KEY = 'app_last_crash_log';

/**
 * Persist the last crash so it can be inspected later (DevTools → Application → Local Storage),
 * even if the player reloads the page on a phone without a console.
 */
export function persistCrashLog(source, error, extra = '') {
  try {
    const entry = {
      at: new Date().toISOString(),
      source,
      message: String(error?.message || error || 'Unknown error'),
      stack: String(error?.stack || '').slice(0, 2000),
      extra: String(extra || '').slice(0, 2000),
      url: typeof window !== 'undefined' ? window.location.href : '',
      ua: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    };
    const prev = JSON.parse(localStorage.getItem(CRASH_LOG_KEY) || '[]');
    const next = [entry, ...(Array.isArray(prev) ? prev : [])].slice(0, 10);
    localStorage.setItem(CRASH_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

/**
 * Props:
 * - resetKey: when this value changes, the boundary automatically clears its error state
 *   (e.g. a fresh game state arrives from the server → try rendering the table again).
 * - silent: render nothing on error (used around optional modals so they can never blank the app).
 * - fullScreen: use a full viewport fallback (root-level boundary).
 * - name: label stored in the crash log.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, lastResetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.lastResetKey) {
      return { lastResetKey: props.resetKey, hasError: false, error: null, errorInfo: null };
    }
    return null;
  }

  componentDidCatch(error, errorInfo) {
    console.error(`ErrorBoundary[${this.props.name || 'default'}] caught an unhandled error:`, error, errorInfo);
    persistCrashLog(`boundary:${this.props.name || 'default'}`, error, errorInfo?.componentStack);
    this.setState({ errorInfo });
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    try {
      localStorage.removeItem('sevens_cached_room');
      localStorage.removeItem('sevens_room_code');
    } catch {}
    window.location.href = window.location.pathname;
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.silent) return null;

    const btnBase = {
      border: 'none',
      borderRadius: '10px',
      padding: '0.65rem 1.1rem',
      fontWeight: 700,
      fontSize: '0.85rem',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
    };

    return (
      <div
        style={{
          minHeight: this.props.fullScreen ? '100vh' : '80vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 1rem',
          background: '#0f172a',
          color: '#f8fafc',
          textAlign: 'center',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '520px',
            width: '100%',
            background: '#1e293b',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '16px',
            padding: '2rem',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6)',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'rgba(239, 68, 68, 0.15)',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
            }}
          >
            <AlertTriangle size={32} />
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f87171', margin: '0 0 0.5rem' }}>
            Terjadi Kendala Tampilan
          </h2>
          <p style={{ fontSize: '0.875rem', color: '#94a3b8', lineHeight: 1.5, margin: '0 0 1.5rem' }}>
            Aplikasi mendeteksi error pada tampilan permainan. Coba tampilkan ulang meja, muat ulang halaman
            (Anda akan otomatis kembali ke room), atau kembali ke menu utama.
          </p>

          {this.state.error && (
            <div
              style={{
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '0.75rem',
                fontSize: '0.75rem',
                color: '#fca5a5',
                textAlign: 'left',
                maxHeight: '120px',
                overflowY: 'auto',
                fontFamily: 'monospace',
                marginBottom: '1.5rem',
                wordBreak: 'break-word',
              }}
            >
              {this.state.error.toString()}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={this.handleRetry} style={{ ...btnBase, background: '#10b981', color: '#0f172a' }}>
              <RotateCcw size={16} />
              <span>Tampilkan Ulang</span>
            </button>
            <button type="button" onClick={this.handleReload} style={{ ...btnBase, background: '#38bdf8', color: '#0f172a' }}>
              <RotateCcw size={16} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={this.handleReset}
              style={{
                ...btnBase,
                fontWeight: 600,
                background: 'rgba(148, 163, 184, 0.15)',
                color: '#cbd5e1',
                border: '1px solid rgba(148, 163, 184, 0.3)',
              }}
            >
              <Home size={16} />
              <span>Reset &amp; Ke Menu</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
