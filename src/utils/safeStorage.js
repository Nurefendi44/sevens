/**
 * Safe localStorage guard.
 *
 * iOS Safari (and private tabs) only allow ~5 MB of localStorage per origin. When it is full,
 * `localStorage.setItem` throws `QuotaExceededError`. Several React effects write to storage
 * (cached room/game state, avatar cache, scoreboard, chat history), so a single failed write
 * used to crash the whole game screen.
 *
 * `installSafeLocalStorage()` patches `Storage.prototype.setItem` so that a quota error:
 *   1. frees space by evicting disposable caches (oldest/least important first),
 *   2. retries the write once more,
 *   3. never throws to the caller (the write is just skipped if it still does not fit).
 */

// Keys / prefixes that are pure caches and safe to delete, in eviction order.
const DISPOSABLE_PREFIXES = [
  'poker_rec_match_', // per-match dedupe flags (grow forever)
  'poker_last_recorded_match_',
  'app_last_crash_log',
  'sevens_known_avatars', // base64 photo cache (largest)
  'royal_cards_global_lobby_chat_v1',
  'royal_cards_pm_history_v1_',
];

const MAX_REC_MATCH_KEYS = 150;

function isQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014 ||
    /quota/i.test(String(err.message || ''))
  );
}

function listKeys(storage) {
  const keys = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k) keys.push(k);
    }
  } catch {
    // ignore
  }
  return keys;
}

/**
 * Remove disposable cache entries. Returns true if anything was removed.
 * `protectKey` is the key currently being written (never evicted).
 */
export function freeLocalStorageSpace(storage, protectKey = '', removeFn) {
  const remove = removeFn || ((k) => storage.removeItem(k));
  let removed = false;
  const keys = listKeys(storage);

  for (const prefix of DISPOSABLE_PREFIXES) {
    const matches = keys.filter((k) => k !== protectKey && k.startsWith(prefix));
    if (matches.length === 0) continue;
    matches.forEach((k) => {
      try {
        remove(k);
        removed = true;
      } catch {
        // ignore
      }
    });
    // Stop after the first group that freed something; caller retries the write.
    if (removed) return true;
  }

  // Last resort: drop the cached room snapshot (it is re-fetched from the server on reconnect).
  if (protectKey !== 'sevens_cached_room' && keys.includes('sevens_cached_room')) {
    try {
      remove('sevens_cached_room');
      return true;
    } catch {
      // ignore
    }
  }
  return removed;
}

/** Trim ever-growing dedupe keys at startup so storage never silently fills up. */
function pruneOnStartup(storage, removeFn) {
  const keys = listKeys(storage);
  const recKeys = keys.filter((k) => k.startsWith('poker_rec_match_'));
  if (recKeys.length > MAX_REC_MATCH_KEYS) {
    recKeys.slice(0, recKeys.length - MAX_REC_MATCH_KEYS).forEach((k) => {
      try {
        removeFn(k);
      } catch {
        // ignore
      }
    });
  }
}

let installed = false;

export function installSafeLocalStorage() {
  if (installed || typeof window === 'undefined' || typeof Storage === 'undefined') return;
  installed = true;

  const proto = Storage.prototype;
  const originalSetItem = proto.setItem;
  const originalRemoveItem = proto.removeItem;

  proto.setItem = function safeSetItem(key, value) {
    try {
      return originalSetItem.call(this, key, value);
    } catch (err) {
      if (!isQuotaError(err)) {
        console.warn('[safeStorage] setItem failed:', key, err);
        return undefined;
      }
      // Evict caches step by step and retry until it fits or nothing is left to evict.
      const remove = (k) => originalRemoveItem.call(this, k);
      for (let attempt = 0; attempt < DISPOSABLE_PREFIXES.length + 1; attempt += 1) {
        const freed = freeLocalStorageSpace(this, key, remove);
        try {
          return originalSetItem.call(this, key, value);
        } catch (retryErr) {
          if (!isQuotaError(retryErr) || !freed) break;
        }
      }
      console.warn(`[safeStorage] Storage penuh, penulisan "${key}" dilewati (${String(value || '').length} chars).`);
      return undefined;
    }
  };

  try {
    pruneOnStartup(window.localStorage, (k) => originalRemoveItem.call(window.localStorage, k));
  } catch {
    // ignore
  }
}
