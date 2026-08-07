/**
 * FINNA.AI - 1-Click Google Drive & Sheets REST API Integration
 * Version: 2.0.0
 * 
 * Features:
 * - 1-Click OAuth 2.0 Popup Sign-in (Zero Code / Zero Apps Script required for end users)
 * - Auto-creates 'FINNA_AI_Keuangan_Record' in User's Google Drive if it doesn't exist
 * - Direct REST API synchronization to Google Sheets v4
 * - Full privacy: Data stored inside user's personal Google Drive
 */

export class GoogleDriveService {
  constructor(store) {
    this.store = store;
    // Default OAuth Client ID for FINNA.AI Client App
    this.clientId = localStorage.getItem('finna_google_client_id') || '361421043867-sampleclientid.apps.googleusercontent.com';
    this.scopes = 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file';
    this.tokenClient = null;
    this.accessToken = localStorage.getItem('finna_google_access_token') || null;
    this.spreadsheetId = localStorage.getItem('finna_spreadsheet_id') || null;
    this.spreadsheetUrl = localStorage.getItem('finna_spreadsheet_url') || null;
    
    this.initGIS();
  }

  initGIS() {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) {
      this.tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: this.scopes,
        callback: async (tokenResponse) => {
          if (tokenResponse.error) {
            console.error('OAuth Error:', tokenResponse.error);
            if (this.onAuthError) this.onAuthError(tokenResponse.error);
            return;
          }
          this.accessToken = tokenResponse.access_token;
          localStorage.setItem('finna_google_access_token', this.accessToken);
          
          // Provision or connect spreadsheet
          await this.ensureSpreadsheetExists();
          if (this.onAuthSuccess) this.onAuthSuccess(this.spreadsheetUrl);
        }
      });
    }
  }

  setClientId(clientId) {
    if (!clientId) return;
    this.clientId = clientId.trim();
    localStorage.setItem('finna_google_client_id', this.clientId);
    this.initGIS();
  }

  requestToken(onSuccess, onError) {
    this.onAuthSuccess = onSuccess;
    this.onAuthError = onError;

    if (!window.google || !window.google.accounts) {
      if (onError) onError('Google Identity Services SDK belum dimuat. Pastikan terhubung ke internet.');
      return;
    }

    if (!this.tokenClient) {
      this.initGIS();
    }

    if (this.tokenClient) {
      this.tokenClient.requestAccessToken({ prompt: 'consent' });
    } else {
      if (onError) onError('Gagal menginisialisasi Google Auth Client.');
    }
  }

  async ensureSpreadsheetExists() {
    if (this.spreadsheetId) {
      // Verify existing spreadsheet
      try {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}?fields=spreadsheetId,spreadsheetUrl`, {
          headers: { 'Authorization': 'Bearer ' + this.accessToken }
        });
        if (res.ok) {
          const data = await res.json();
          this.spreadsheetUrl = data.spreadsheetUrl;
          localStorage.setItem('finna_spreadsheet_url', this.spreadsheetUrl);
          return this.spreadsheetId;
        }
      } catch (err) {
        console.warn('Existing spreadsheet verification failed, creating new one:', err);
      }
    }

    // Create new formatted FINNA.AI spreadsheet in User's Google Drive
    return await this.createNewSpreadsheet();
  }

  async createNewSpreadsheet() {
    const spreadsheetBody = {
      properties: {
        title: `FINNA.AI Catatan Keuangan (${new Date().getFullYear()})`
      },
      sheets: [
        {
          properties: { title: 'Transaksi' },
          data: [{
            startRow: 0,
            startColumn: 0,
            rowData: [{
              values: [
                { userEnteredValue: { stringValue: 'ID' } },
                { userEnteredValue: { stringValue: 'Tanggal' } },
                { userEnteredValue: { stringValue: 'Nama' } },
                { userEnteredValue: { stringValue: 'Nominal' } },
                { userEnteredValue: { stringValue: 'Tipe' } },
                { userEnteredValue: { stringValue: 'Kategori' } },
                { userEnteredValue: { stringValue: 'Wallet' } },
                { userEnteredValue: { stringValue: 'Scope' } }
              ]
            }]
          }]
        },
        {
          properties: { title: 'Wallets' },
          data: [{
            startRow: 0,
            startColumn: 0,
            rowData: [{
              values: [
                { userEnteredValue: { stringValue: 'WalletID' } },
                { userEnteredValue: { stringValue: 'NamaWallet' } },
                { userEnteredValue: { stringValue: 'SaldoSaatIni' } },
                { userEnteredValue: { stringValue: 'Tipe' } }
              ]
            }]
          }]
        },
        {
          properties: { title: 'Goals' },
          data: [{
            startRow: 0,
            startColumn: 0,
            rowData: [{
              values: [
                { userEnteredValue: { stringValue: 'GoalID' } },
                { userEnteredValue: { stringValue: 'Title' } },
                { userEnteredValue: { stringValue: 'TargetAmount' } },
                { userEnteredValue: { stringValue: 'CurrentAmount' } },
                { userEnteredValue: { stringValue: 'Deadline' } }
              ]
            }]
          }]
        }
      ]
    };

    const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + this.accessToken,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(spreadsheetBody)
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error?.message || 'Gagal membuat Google Spreadsheet baru.');
    }

    const data = await response.json();
    this.spreadsheetId = data.spreadsheetId;
    this.spreadsheetUrl = data.spreadsheetUrl;

    localStorage.setItem('finna_spreadsheet_id', this.spreadsheetId);
    localStorage.setItem('finna_spreadsheet_url', this.spreadsheetUrl);

    // Initial sync of existing state to new spreadsheet
    await this.syncAllData();

    return this.spreadsheetId;
  }

  async syncAllData() {
    if (!this.accessToken || !this.spreadsheetId) return;

    const txList = this.store.state.transactions || [];
    const walletList = this.store.state.wallets || [];
    const goalList = this.store.state.goals || [];

    // Format Transaksi Rows
    const txRows = txList.map(tx => [
      tx.ID || tx.id || '',
      tx.Tanggal || tx.date || '',
      tx.Nama || tx.name || '',
      Number(tx.Nominal || tx.amount) || 0,
      tx.Tipe || tx.type || 'out',
      tx.Kategori || tx.category || 'Lain-lain',
      tx.Wallet || tx.wallet || 'Cash',
      tx.Scope || tx.scope || 'personal'
    ]);

    // Format Wallet Rows
    const walletRows = walletList.map(w => [
      w.WalletID || w.id || '',
      w.NamaWallet || w.name || '',
      Number(w.SaldoSaatIni || w.balance) || 0,
      w.Tipe || w.type || 'Bank'
    ]);

    // Format Goal Rows
    const goalRows = goalList.map(g => [
      g.GoalID || g.id || '',
      g.Title || g.title || '',
      Number(g.TargetAmount) || 0,
      Number(g.CurrentAmount) || 0,
      g.Deadline || ''
    ]);

    const batchRequestBody = {
      valueInputOption: 'USER_ENTERED',
      data: [
        {
          range: 'Transaksi!A2:H',
          values: txRows
        },
        {
          range: 'Wallets!A2:D',
          values: walletRows
        },
        {
          range: 'Goals!A2:E',
          values: goalRows
        }
      ]
    };

    try {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchUpdate`, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + this.accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(batchRequestBody)
      });
    } catch (err) {
      console.warn('Batch update to Google Sheets failed:', err);
    }
  }

  async appendTransaction(tx) {
    if (!this.accessToken || !this.spreadsheetId) return;

    const row = [
      tx.ID || tx.id || '',
      tx.Tanggal || tx.date || '',
      tx.Nama || tx.name || '',
      Number(tx.Nominal || tx.amount) || 0,
      tx.Tipe || tx.type || 'out',
      tx.Kategori || tx.category || 'Lain-lain',
      tx.Wallet || tx.wallet || 'Cash',
      tx.Scope || tx.scope || 'personal'
    ];

    try {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Transaksi!A1:append?valueInputOption=USER_ENTERED`, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + this.accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [row] })
      });
    } catch (err) {
      console.warn('Append transaction to Google Sheets failed:', err);
    }
  }

  isConnected() {
    return !!(this.accessToken && this.spreadsheetId);
  }

  disconnect() {
    this.accessToken = null;
    this.spreadsheetId = null;
    this.spreadsheetUrl = null;
    localStorage.removeItem('finna_google_access_token');
    localStorage.removeItem('finna_spreadsheet_id');
    localStorage.removeItem('finna_spreadsheet_url');
  }
}
