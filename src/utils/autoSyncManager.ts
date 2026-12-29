/**
 * GM Agency - Automatic Supabase Background Sync Manager
 *
 * Only runs for authenticated Admin / Admin SHP sessions (never on public landing pages).
 * Uses matching 50,000 limit keys so it shares the in-memory Supabase cache with AdminPanel & AdminShpPanel.
 */

import { dbGetMapsReviews, dbGetShopeeOrders } from '../lib/supabase';

let isAutoSyncing = false;
let lastSyncTimestamp = 0;
let pauseUntilTimestamp = 0;
let autoSyncIntervalId: ReturnType<typeof setInterval> | null = null;
let initialSyncTimerId: ReturnType<typeof setTimeout> | null = null;
let listenersAttached = false;

export const STORAGE_LAST_AUTO_SYNC = 'gm_last_auto_sync_ts';

const AUTO_SYNC_DEBOUNCE_MS = 180000; // 3 minutes minimum between background checks
const AUTO_SYNC_INTERVAL_MS = 300000; // 5 minutes periodic background check

export function pauseAutoSyncFor(ms: number = 20000): void {
  pauseUntilTimestamp = Date.now() + ms;
}

export async function performGlobalAutoSync(force: boolean = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!navigator.onLine) return false;

  const now = Date.now();
  if (!force && now < pauseUntilTimestamp) {
    return false;
  }

  // Debounce: minimum 3 minutes between background sync checks
  if (!force && now - lastSyncTimestamp < AUTO_SYNC_DEBOUNCE_MS) {
    return false;
  }

  if (isAutoSyncing) return false;
  isAutoSyncing = true;

  try {
    // Match the 50,000 limit used by AdminPanel/AdminShpPanel so both share the exact same cache key
    const [mapsData, shopeeData] = await Promise.all([
      dbGetMapsReviews(50000, force).catch(() => []),
      dbGetShopeeOrders(50000, force).catch(() => [])
    ]);

    lastSyncTimestamp = Date.now();
    try {
      localStorage.setItem(STORAGE_LAST_AUTO_SYNC, String(lastSyncTimestamp));
    } catch {}

    // Dispatch real-time events with the fetched dataset to avoid downstream re-fetching
    const eventDetail = {
      mapsData,
      shopeeData,
      totalMaps: mapsData.length,
      totalShopee: shopeeData.length,
      timestamp: lastSyncTimestamp
    };

    window.dispatchEvent(new CustomEvent('gm_supabase_data_synced', { detail: eventDetail }));
    window.dispatchEvent(new CustomEvent('gm_spreadsheet_data_synced', { detail: eventDetail }));

    return true;
  } catch (err) {
    console.warn('Background Supabase sync notice:', err);
  } finally {
    isAutoSyncing = false;
  }

  return false;
}

const handleVisibilityChange = () => {
  if (!document.hidden) {
    void performGlobalAutoSync(false);
  }
};

const handleOnline = () => {
  void performGlobalAutoSync(false);
};

/**
 * Starts conservative background auto-sync for authenticated admin sessions only.
 */
export function initGlobalAutoSync(): void {
  if (typeof window === 'undefined') return;

  if (!listenersAttached) {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    listenersAttached = true;
  }

  if (!initialSyncTimerId) {
    initialSyncTimerId = setTimeout(() => {
      initialSyncTimerId = null;
      void performGlobalAutoSync(false);
    }, 10000);
  }

  if (!autoSyncIntervalId) {
    autoSyncIntervalId = setInterval(() => {
      if (!document.hidden && navigator.onLine) {
        void performGlobalAutoSync(false);
      }
    }, AUTO_SYNC_INTERVAL_MS);
  }
}

/**
 * Stops background auto-sync timers & listeners (used on public pages and after logout).
 */
export function stopGlobalAutoSync(): void {
  if (initialSyncTimerId) {
    clearTimeout(initialSyncTimerId);
    initialSyncTimerId = null;
  }
  if (autoSyncIntervalId) {
    clearInterval(autoSyncIntervalId);
    autoSyncIntervalId = null;
  }
  if (listenersAttached && typeof window !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('online', handleOnline);
    listenersAttached = false;
  }
}
