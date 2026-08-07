/**
 * FINNA.AI - ApiClient (Google Apps Script API Integration & Offline Queue Sync)
 * Version: 2.0.0
 */

export class ApiClient {
  constructor(store) {
    this.store = store;
    this.STORAGE_KEY_QUEUE = 'finna_offline_queue';
    this.initAutoSync();
  }

  getScriptUrl() {
    return this.store.state.scriptUrl;
  }

  initAutoSync() {
    window.addEventListener('online', () => {
      this.flushOfflineQueue();
    });
  }

  // Fetch Dashboard Data from Google Apps Script Web App
  async fetchDashboardData() {
    const url = this.getScriptUrl();
    if (!url) return null;

    try {
      this.store.state.isSyncing = true;
      this.store.notify();

      const response = await fetch(url, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const result = await response.json();
      if (result.status === 'success' && result.data) {
        this.store.setInitialData(result.data);
      }
      return result;
    } catch (err) {
      console.warn('ApiClient: Failed to fetch online data. Using local cache.', err);
      return null;
    } finally {
      this.store.state.isSyncing = false;
      this.store.notify();
    }
  }

  // Add Transactions with Offline Queue Fallback
  async syncAddTransactions(txList) {
    const url = this.getScriptUrl();

    if (!navigator.onLine || !url) {
      this.enqueueOffline({ action: 'add_transactions', items: txList });
      return { status: 'offline', message: 'Transaksi disimpan di antrean offline lokal.' };
    }

    try {
      this.store.state.isSyncing = true;
      this.store.notify();

      const payload = {
        action: 'add_transactions',
        items: txList
      };

      // Note: Google Apps Script Web App requires mode: 'no-cors' or text/plain POST payload to bypass CORS Preflight
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      return result;
    } catch (err) {
      console.warn('ApiClient: Failed to send transaction online. Queuing offline.', err);
      this.enqueueOffline({ action: 'add_transactions', items: txList });
      return { status: 'queued', message: 'Koneksi terganggu. Transaksi akan disinkronkan saat online.' };
    } finally {
      this.store.state.isSyncing = false;
      this.store.notify();
    }
  }

  enqueueOffline(task) {
    const queue = this.getOfflineQueue();
    queue.push(task);
    localStorage.setItem(this.STORAGE_KEY_QUEUE, JSON.stringify(queue));
  }

  getOfflineQueue() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY_QUEUE)) || [];
    } catch {
      return [];
    }
  }

  async flushOfflineQueue() {
    const queue = this.getOfflineQueue();
    if (queue.length === 0 || !this.getScriptUrl()) return;

    console.log(`ApiClient: Flushing ${queue.length} offline tasks...`);
    const remainingQueue = [];

    for (const task of queue) {
      try {
        const response = await fetch(this.getScriptUrl(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(task)
        });
        const res = await response.json();
        if (res.status !== 'success') {
          remainingQueue.push(task);
        }
      } catch (err) {
        remainingQueue.push(task);
      }
    }

    localStorage.setItem(this.STORAGE_KEY_QUEUE, JSON.stringify(remainingQueue));
    if (remainingQueue.length < queue.length) {
      // Refresh dashboard after successful sync
      this.fetchDashboardData();
    }
  }
}
