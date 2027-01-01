/**
 * FINNA.AI - Main Application Entry Controller
 * Version: 2.0.0
 */

import { Store } from './js/Store.js';
import { ApiClient } from './js/ApiClient.js';
import { FinnaParser } from './js/FinnaParser.js';
import { HeatmapRenderer } from './js/HeatmapRenderer.js';
import { GoogleDriveService } from './js/GoogleDriveService.js';
import { GroqService } from './js/GroqService.js';

class AppController {
  constructor() {
    try {
      this.store = new Store();
      this.apiClient = new ApiClient(this.store);
      this.parser = new FinnaParser();
      this.heatmap = new HeatmapRenderer('heatmap-wrapper');
      this.driveService = new GoogleDriveService(this.store);
      this.groqService = new GroqService(this.store);

      this.pendingParsedTx = [];

      this.initElements();
      this.bindEvents();
      this.initSpeechRecognition();
      this.subscribeStore();

      // Setup global onboarding helpers
      this.setupOnboarding();

      // Initial load
      this.updateUI(this.store.state);
      this.apiClient.fetchDashboardData();
      this.updateGoogleSyncUI();
    } catch (err) {
      console.error('[FINNA.AI] Initialization error:', err);
    }
  }

  setupOnboarding() {
    const onboardingScreen = document.getElementById('onboarding-screen');
    const startBtn = document.getElementById('onboarding-start-btn');

    // Global helpers
    window.showOnboardingScreen = () => {
      if (onboardingScreen) {
        onboardingScreen.style.visibility = 'visible';
        onboardingScreen.style.opacity = '1';
        onboardingScreen.style.pointerEvents = 'auto';
      }
    };

    window.hideOnboardingScreen = () => {
      if (onboardingScreen) {
        onboardingScreen.style.opacity = '0';
        onboardingScreen.style.pointerEvents = 'none';
        setTimeout(() => {
          onboardingScreen.style.visibility = 'hidden';
        }, 400);
      }
    };

    // "Mulai" button on onboarding screen
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        localStorage.setItem('finna_onboarding_done', '1');
        window.hideOnboardingScreen();
        this.updateGoogleSyncUI();
      });
    }

    // Check if first time or after logout (no flag = show onboarding)
    const done = localStorage.getItem('finna_onboarding_done');
    if (!done) {
      window.showOnboardingScreen();
    }
  }

  initElements() {

    this.el = {
      dailyBudgetVal: document.getElementById('daily-budget-val'),
      daysLeftVal: document.getElementById('days-left-val'),
      dailyBudgetProgress: document.getElementById('daily-budget-progress'),
      totalIncomeVal: document.getElementById('total-income-val'),
      totalExpenseVal: document.getElementById('total-expense-val'),
      heroLiquidVal: document.getElementById('hero-liquid-val'),
      vibeEmoji: document.getElementById('vibe-emoji'),
      vibeText: document.getElementById('vibe-text'),
      vibeDesc: document.getElementById('vibe-desc'),
      needsVal: document.getElementById('needs-val'),
      needsBar: document.getElementById('needs-bar'),
      wantsVal: document.getElementById('wants-val'),
      wantsBar: document.getElementById('wants-bar'),
      savingsVal: document.getElementById('savings-val'),
      savingsBar: document.getElementById('savings-bar'),
      runwayMonthsVal: document.getElementById('runway-months-val'),
      liquidAssetsVal: document.getElementById('liquid-assets-val'),
      syncText: document.getElementById('sync-text'),
      chatDrawer: document.getElementById('chat-drawer'),
      chatMessages: document.getElementById('chat-messages'),
      chatInput: document.getElementById('chat-input'),
      sendChatBtn: document.getElementById('send-chat-btn'),
      micBtn: document.getElementById('mic-btn'),
      toggleChatBtn: document.getElementById('toggle-chat-btn'),
      closeChatBtn: document.getElementById('close-chat-btn'),
      confirmModal: document.getElementById('confirm-modal'),
      modalTxList: document.getElementById('modal-tx-list'),
      modalConfirmBtn: document.getElementById('modal-confirm-btn'),
      modalCancelBtn: document.getElementById('modal-cancel-btn'),
      categoryBreakdownContainer: document.getElementById('category-breakdown-container'),
      fabAddBtn: document.getElementById('fab-add-btn'),

      // Modals
      catatanModal: document.getElementById('catatan-modal'),
      catatanModalList: document.getElementById('catatan-modal-list'),
      closeCatatanModalBtn: document.getElementById('close-catatan-modal-btn'),
      addNoteAiBtn: document.getElementById('add-note-ai-btn'),

      walletsModal: document.getElementById('wallets-modal'),
      walletsModalList: document.getElementById('wallets-modal-list'),
      closeWalletsModalBtn: document.getElementById('close-wallets-modal-btn'),

      settingsModal: document.getElementById('settings-modal'),
      closeSettingsModalBtn: document.getElementById('close-settings-modal-btn'),
      scriptUrlInput: document.getElementById('script-url-input'),
      saveSettingsBtn: document.getElementById('save-settings-btn'),

      // Wallet CRUD elements
      openAddWalletBtn: document.getElementById('open-add-wallet-btn'),
      addWalletFormContainer: document.getElementById('add-wallet-form-container'),
      walletFormTitle: document.getElementById('wallet-form-title'),
      walletIdInput: document.getElementById('wallet-id-input'),
      walletNameInput: document.getElementById('wallet-name-input'),
      walletBalanceInput: document.getElementById('wallet-balance-input'),
      walletTypeSelect: document.getElementById('wallet-type-select'),
      saveWalletBtn: document.getElementById('save-wallet-btn'),
      cancelWalletBtn: document.getElementById('cancel-wallet-btn'),
      toastContainer: document.getElementById('toast-container'),

      // Transaction CRUD & Filter elements
      txSearchInput: document.getElementById('tx-search-input'),
      txFilterCategory: document.getElementById('tx-filter-category'),
      editTxFormContainer: document.getElementById('edit-tx-form-container'),
      editTxId: document.getElementById('edit-tx-id'),
      editTxName: document.getElementById('edit-tx-name'),
      editTxAmount: document.getElementById('edit-tx-amount'),
      editTxType: document.getElementById('edit-tx-type'),
      editTxCategory: document.getElementById('edit-tx-category'),
      editTxWallet: document.getElementById('edit-tx-wallet'),
      saveEditTxBtn: document.getElementById('save-edit-tx-btn'),
      cancelEditTxBtn: document.getElementById('cancel-edit-tx-btn'),

      // Goals elements
      goalsListContainer: document.getElementById('goals-list-container'),
      openAddGoalBtn: document.getElementById('open-add-goal-btn'),
      viewAllGoalsBtn: document.getElementById('view-all-goals-btn'),
      goalsCountBadge: document.getElementById('goals-count-badge'),
      allGoalsModal: document.getElementById('all-goals-modal'),
      closeAllGoalsModalBtn: document.getElementById('close-all-goals-modal-btn'),
      allGoalsListContainer: document.getElementById('all-goals-list-container'),
      goalModal: document.getElementById('goal-modal'),
      closeGoalModalBtn: document.getElementById('close-goal-modal-btn'),
      goalTitleInput: document.getElementById('goal-title-input'),
      goalTargetInput: document.getElementById('goal-target-input'),
      goalTargetFormattedPreview: document.getElementById('goal-target-formatted-preview'),
      goalCurrentInput: document.getElementById('goal-current-input'),
      goalCurrentFormattedPreview: document.getElementById('goal-current-formatted-preview'),
      goalDeadlineInput: document.getElementById('goal-deadline-input'),
      saveGoalBtn: document.getElementById('save-goal-btn'),
      cancelGoalBtn: document.getElementById('cancel-goal-btn'),

      allocateGoalModal: document.getElementById('allocate-goal-modal'),
      allocateModalTitle: document.getElementById('allocate-modal-title'),
      allocateFormattedPreview: document.getElementById('allocate-formatted-preview'),
      closeAllocateModalBtn: document.getElementById('close-allocate-modal-btn'),
      allocateGoalId: document.getElementById('allocate-goal-id'),
      allocateAmountInput: document.getElementById('allocate-amount-input'),
      allocateWalletSelect: document.getElementById('allocate-wallet-select'),
      confirmAllocateBtn: document.getElementById('confirm-allocate-btn')
    };
  }

  bindEvents() {
    // Navigation bar click handling (Desktop & Mobile)
    const handleNavClick = (targetNav) => {
      document.querySelectorAll('.nav-item, .bnav-item').forEach(item => {
        if (item.getAttribute('data-nav') === targetNav) {
          item.classList.add('active');
        } else {
          item.classList.remove('active');
        }
      });

      if (targetNav === 'ai-chat') {
        if (this.el.chatDrawer) {
          this.el.chatDrawer.style.display = 'flex';
          this.el.chatDrawer.classList.remove('minimized');
          if (this.el.chatInput) this.el.chatInput.focus();
        }
      } else if (targetNav === 'catatan') {
        this.openCatatanModal();
      } else if (targetNav === 'wallets') {
        this.openWalletsModal();
      } else if (targetNav === 'pengaturan') {
        this.openSettingsModal();
      } else if (targetNav === 'anggaran') {
        document.querySelector('.budget-bar-group')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (targetNav === 'darurat') {
        document.getElementById('runway-months-val')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (targetNav === 'beranda') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    if (this.el.fabAddBtn) {
      this.el.fabAddBtn.addEventListener('click', () => {
        if (this.el.chatDrawer) {
          this.el.chatDrawer.classList.remove('minimized');
          this.el.chatInput.focus();
        }
      });
    }

    if (this.el.heroQuickChatBtn) {
      this.el.heroQuickChatBtn.addEventListener('click', () => {
        if (this.el.chatDrawer) {
          this.el.chatDrawer.classList.remove('minimized');
          this.el.chatInput.focus();
        }
      });
    }

    if (this.el.heroQuickWalletBtn) {
      this.el.heroQuickWalletBtn.addEventListener('click', () => {
        this.openWalletsModal();
      });
    }

    document.querySelectorAll('.nav-item, .bnav-item').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const targetNav = btn.getAttribute('data-nav');
        if (targetNav) handleNavClick(targetNav);
      });
    });

    // Catatan Filter & Search Listeners
    if (this.el.txSearchInput) {
      this.el.txSearchInput.addEventListener('input', () => this.openCatatanModal());
    }
    if (this.el.txFilterCategory) {
      this.el.txFilterCategory.addEventListener('change', () => this.openCatatanModal());
    }

    // Catatan Edit Listeners
    if (this.el.cancelEditTxBtn) {
      this.el.cancelEditTxBtn.addEventListener('click', () => {
        this.el.editTxFormContainer.style.display = 'none';
      });
    }

    if (this.el.saveEditTxBtn) {
      this.el.saveEditTxBtn.addEventListener('click', () => {
        const id = this.el.editTxId.value;
        const name = this.el.editTxName.value.trim();
        const amount = parseFloat(this.el.editTxAmount.value) || 0;
        const type = this.el.editTxType.value;
        const category = this.el.editTxCategory.value;
        const wallet = this.el.editTxWallet.value;

        if (!name || amount <= 0) {
          this.showToast('⚠️ Nama dan nominal transaksi harus diisi dengan benar', 'danger');
          return;
        }

        this.store.updateTransaction(id, { name, amount, type, category, wallet });
        this.showToast(`✅ Catatan "${name}" berhasil diperbarui!`, 'success');
        this.el.editTxFormContainer.style.display = 'none';
        this.openCatatanModal();
      });
    }

    // Goal Modal Listeners
    const updateGoalPreviews = () => {
      const targetVal = parseFloat(this.el.goalTargetInput?.value) || 0;
      const currentVal = parseFloat(this.el.goalCurrentInput?.value) || 0;
      if (this.el.goalTargetFormattedPreview) {
        this.el.goalTargetFormattedPreview.textContent = `Rp ${Math.round(targetVal).toLocaleString('id-ID')}`;
      }
      if (this.el.goalCurrentFormattedPreview) {
        this.el.goalCurrentFormattedPreview.textContent = `Rp ${Math.round(currentVal).toLocaleString('id-ID')}`;
      }
    };

    if (this.el.goalTargetInput) {
      this.el.goalTargetInput.addEventListener('input', updateGoalPreviews);
    }
    if (this.el.goalCurrentInput) {
      this.el.goalCurrentInput.addEventListener('input', updateGoalPreviews);
    }

    document.querySelectorAll('.goal-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-val');
        if (val === 'reset') {
          if (this.el.goalTargetInput) this.el.goalTargetInput.value = '';
        } else {
          const currentVal = parseFloat(this.el.goalTargetInput.value) || 0;
          const addVal = parseFloat(val) || 0;
          if (this.el.goalTargetInput) this.el.goalTargetInput.value = currentVal + addVal;
        }
        updateGoalPreviews();
      });
    });

    if (this.el.viewAllGoalsBtn) {
      this.el.viewAllGoalsBtn.addEventListener('click', () => {
        this.renderAllGoalsModal();
        if (this.el.allGoalsModal) this.el.allGoalsModal.style.display = 'flex';
      });
    }

    if (this.el.closeAllGoalsModalBtn) {
      this.el.closeAllGoalsModalBtn.addEventListener('click', () => {
        if (this.el.allGoalsModal) this.el.allGoalsModal.style.display = 'none';
      });
    }

    if (this.el.openAddGoalBtn) {
      this.el.openAddGoalBtn.addEventListener('click', () => {
        if (this.el.goalTitleInput) this.el.goalTitleInput.value = '';
        if (this.el.goalTargetInput) this.el.goalTargetInput.value = '';
        if (this.el.goalCurrentInput) this.el.goalCurrentInput.value = '0';
        if (this.el.goalDeadlineInput) this.el.goalDeadlineInput.value = '';
        updateGoalPreviews();
        this.el.goalModal.style.display = 'flex';
      });
    }

    if (this.el.closeGoalModalBtn) {
      this.el.closeGoalModalBtn.addEventListener('click', () => {
        this.el.goalModal.style.display = 'none';
      });
    }

    if (this.el.cancelGoalBtn) {
      this.el.cancelGoalBtn.addEventListener('click', () => {
        this.el.goalModal.style.display = 'none';
      });
    }

    if (this.el.saveGoalBtn) {
      this.el.saveGoalBtn.addEventListener('click', () => {
        const title = this.el.goalTitleInput.value.trim();
        const targetAmount = parseFloat(this.el.goalTargetInput.value) || 0;
        const currentAmount = parseFloat(this.el.goalCurrentInput.value) || 0;
        const deadline = this.el.goalDeadlineInput.value;

        if (!title || targetAmount <= 0) {
          this.showToast('⚠️ Nama target dan nominal target harus diisi dengan benar', 'danger');
          return;
        }

        this.store.addGoal({ title, targetAmount, currentAmount, deadline });
        this.showToast(`🎯 Target tabungan "${title}" berhasil dibuat!`, 'success');
        this.el.goalModal.style.display = 'none';
      });
    }

    // Allocate Form Live Preview & Quick Nominal Chips
    const updateAllocatePreview = () => {
      const val = parseFloat(this.el.allocateAmountInput?.value) || 0;
      if (this.el.allocateFormattedPreview) {
        this.el.allocateFormattedPreview.textContent = `Rp ${Math.round(val).toLocaleString('id-ID')}`;
      }
    };

    if (this.el.allocateAmountInput) {
      this.el.allocateAmountInput.addEventListener('input', updateAllocatePreview);
    }

    document.querySelectorAll('.alloc-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-val');
        if (val === 'reset') {
          if (this.el.allocateAmountInput) this.el.allocateAmountInput.value = '';
        } else {
          const currentVal = parseFloat(this.el.allocateAmountInput.value) || 0;
          const addVal = parseFloat(val) || 0;
          if (this.el.allocateAmountInput) this.el.allocateAmountInput.value = currentVal + addVal;
        }
        updateAllocatePreview();
      });
    });

    if (this.el.closeAllocateModalBtn) {
      this.el.closeAllocateModalBtn.addEventListener('click', () => {
        this.el.allocateGoalModal.style.display = 'none';
      });
    }

    if (this.el.confirmAllocateBtn) {
      this.el.confirmAllocateBtn.addEventListener('click', () => {
        const goalId = this.el.allocateGoalId.value;
        const amount = parseFloat(this.el.allocateAmountInput.value) || 0;
        const walletName = this.el.allocateWalletSelect.value;

        if (amount <= 0 || !walletName) {
          this.showToast('⚠️ Masukkan nominal setoran yang valid dan pilih wallet', 'danger');
          return;
        }

        try {
          const res = this.store.allocateToGoal(goalId, amount, walletName);
          const { goal, effectiveAmount, wasCapped, isCompleted } = res;

          if (wasCapped) {
            this.showToast(`💡 Setoran disesuaikan menjadi Rp ${effectiveAmount.toLocaleString('id-ID')} (bukan Rp ${amount.toLocaleString('id-ID')}) karena target "${goal.Title}" hanya butuh Rp ${effectiveAmount.toLocaleString('id-ID')} lagi! Saldo ${walletName} hanya dipotong Rp ${effectiveAmount.toLocaleString('id-ID')}.`, 'info');
          } else if (isCompleted) {
            this.showToast(`🎉 SELAMAT! Target "${goal.Title}" 100% TERCAPAI dengan setoran Rp ${effectiveAmount.toLocaleString('id-ID')} dari ${walletName}! 🏆`, 'success');
          } else {
            this.showToast(`🎉 Setoran Rp ${effectiveAmount.toLocaleString('id-ID')} berhasil dipotong dari ${walletName} untuk target "${goal.Title}"!`, 'success');
          }

          this.el.allocateGoalModal.style.display = 'none';
        } catch (err) {
          this.showToast(`⚠️ ${err.message}`, 'danger');
        }
      });
    }

    // Wallet CRUD Event Listeners
    if (this.el.openAddWalletBtn) {
      this.el.openAddWalletBtn.addEventListener('click', () => {
        this.resetWalletForm();
        this.el.walletFormTitle.textContent = '✨ Tambah Wallet Baru';
        this.el.addWalletFormContainer.style.display = 'flex';
      });
    }

    if (this.el.cancelWalletBtn) {
      this.el.cancelWalletBtn.addEventListener('click', () => {
        this.el.addWalletFormContainer.style.display = 'none';
        this.resetWalletForm();
      });
    }

    if (this.el.saveWalletBtn) {
      this.el.saveWalletBtn.addEventListener('click', () => {
        const name = this.el.walletNameInput.value.trim();
        const balance = parseFloat(this.el.walletBalanceInput.value) || 0;
        const type = this.el.walletTypeSelect.value;
        const editId = this.el.walletIdInput.value;

        if (!name) {
          this.showToast('⚠️ Nama wallet tidak boleh kosong', 'danger');
          return;
        }

        if (editId) {
          this.store.updateWallet(editId, { name, balance, type });
          this.showToast(`✅ Wallet "${name}" berhasil diperbarui!`, 'success');
        } else {
          this.store.addWallet({ name, balance, type });
          this.showToast(`🎉 Wallet "${name}" berhasil ditambahkan!`, 'success');
        }

        this.el.addWalletFormContainer.style.display = 'none';
        this.resetWalletForm();
        this.openWalletsModal();
      });
    }

    // Close Modal Listeners
    if (this.el.closeCatatanModalBtn) {
      this.el.closeCatatanModalBtn.addEventListener('click', () => {
        this.el.catatanModal.style.display = 'none';
      });
    }
    if (this.el.addNoteAiBtn) {
      this.el.addNoteAiBtn.addEventListener('click', () => {
        this.el.catatanModal.style.display = 'none';
        this.el.chatDrawer.classList.remove('minimized');
        this.el.chatInput.focus();
      });
    }

    if (this.el.closeWalletsModalBtn) {
      this.el.closeWalletsModalBtn.addEventListener('click', () => {
        this.el.walletsModal.style.display = 'none';
        this.el.addWalletFormContainer.style.display = 'none';
      });
    }

    if (this.el.closeSettingsModalBtn) {
      this.el.closeSettingsModalBtn.addEventListener('click', () => {
        this.el.settingsModal.style.display = 'none';
      });
    }

    const viewOnboardingBtn = document.getElementById('view-onboarding-btn');
    if (viewOnboardingBtn) {
      viewOnboardingBtn.addEventListener('click', () => {
        localStorage.removeItem('finna_onboarding_done');
        if (this.el.settingsModal) this.el.settingsModal.style.display = 'none';
        if (window.showOnboardingScreen) window.showOnboardingScreen();
      });
    }

    if (this.el.saveSettingsBtn) {
      this.el.saveSettingsBtn.addEventListener('click', () => {
        const url = this.el.scriptUrlInput.value.trim();
        this.store.setScriptUrl(url);
        this.el.settingsModal.style.display = 'none';
        this.addBotMessage(`⚙️ URL Apps Script berhasil disimpan. Memuat ulang data...`);
        this.apiClient.fetchDashboardData();
      });
    }

    // CSV Export & Data Management Handlers
    const handleExportCSV = () => {
      try {
        this.store.exportTransactionsCSV();
        this.showToast('📥 Laporan Keuangan CSV berhasil didownload!', 'success');
      } catch (err) {
        this.showToast(`⚠️ ${err.message}`, 'danger');
      }
    };

    const exportCsvBtn = document.getElementById('export-csv-btn');
    if (exportCsvBtn) exportCsvBtn.addEventListener('click', handleExportCSV);

    const settingsExportCsvBtn = document.getElementById('settings-export-csv-btn');
    if (settingsExportCsvBtn) settingsExportCsvBtn.addEventListener('click', handleExportCSV);

    const loadDemoDataBtn = document.getElementById('load-demo-data-btn');
    if (loadDemoDataBtn) {
      loadDemoDataBtn.addEventListener('click', () => {
        if (confirm('Apakah Anda yakin ingin memuat sampel data demo Finna-AI?')) {
          this.store.loadDemoData();
          this.showToast('⚡ Sampel Data Demo Finna-AI berhasil dimuat!', 'success');
          if (this.el.settingsModal) this.el.settingsModal.style.display = 'none';
        }
      });
    }

    const connectGoogleDriveBtn = document.getElementById('connect-google-drive-btn');
    if (connectGoogleDriveBtn) {
      connectGoogleDriveBtn.addEventListener('click', () => {
        connectGoogleDriveBtn.disabled = true;
        connectGoogleDriveBtn.innerHTML = '<span>⏳</span> <span>Menghubungkan ke Google Drive...</span>';
        
        this.driveService.requestToken(
          (spreadsheetUrl) => {
            connectGoogleDriveBtn.disabled = false;
            connectGoogleDriveBtn.innerHTML = '<span>✅</span> <span>Terhubung ke Google Drive</span>';
            this.showToast('🎉 Berhasil terhubung ke Google Drive! Spreadsheet "FINNA.AI Catatan Keuangan" telah dibuat.', 'success');
            this.updateGoogleSyncUI();
          },
          (error) => {
            connectGoogleDriveBtn.disabled = false;
            connectGoogleDriveBtn.innerHTML = '<span>🔗</span> <span>1-Click Sambungkan Google Drive</span>';
            this.showToast(`⚠️ Gagal terhubung Google Drive: ${error}`, 'danger');
          }
        );
      });
    }

    const resetAllDataBtn = document.getElementById('reset-all-data-btn');
    if (resetAllDataBtn) {
      resetAllDataBtn.addEventListener('click', () => {
        if (confirm('🚨 PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA DATA transaksi, wallet, dan target tabungan menjadi Rp 0 (Clean Slate)?')) {
          this.store.resetAllData();
          this.showToast('🧹 Semua data berhasil dibersihkan! Aplikasi dalam kondisi Rp 0.', 'success');
          if (this.el.settingsModal) this.el.settingsModal.style.display = 'none';
        }
      });
    }

    const handleLogout = () => {
      if (confirm('🚪 Apakah Anda yakin ingin keluar (logout) dari akun?')) {
        if (this.driveService && this.driveService.accessToken) {
          if (window.google && window.google.accounts && window.google.accounts.oauth2) {
            try { window.google.accounts.oauth2.revoke(this.driveService.accessToken); } catch (e) {}
          }
        }
        localStorage.removeItem('finna_google_access_token');
        localStorage.removeItem('finna_spreadsheet_id');
        localStorage.removeItem('finna_spreadsheet_url');
        localStorage.removeItem('finna_onboarding_done');
        if (this.driveService) {
          this.driveService.accessToken = null;
          this.driveService.spreadsheetId = null;
          this.driveService.spreadsheetUrl = null;
        }
        this.showToast('🚪 Anda telah keluar dari akun.', 'info');
        if (this.el.settingsModal) this.el.settingsModal.style.display = 'none';
        // Show onboarding welcome screen
        if (window.showOnboardingScreen) {
          window.showOnboardingScreen();
        }
        this.updateGoogleSyncUI();
      }
    };

    const headerLogoutBtn = document.getElementById('header-logout-btn');
    if (headerLogoutBtn) headerLogoutBtn.addEventListener('click', handleLogout);

    const settingsLogoutBtn = document.getElementById('settings-logout-btn');
    if (settingsLogoutBtn) settingsLogoutBtn.addEventListener('click', handleLogout);

    // Groq AI Key Settings Listeners
    const groqKeyInput = document.getElementById('groq-api-key-input');
    const groqModelSelect = document.getElementById('groq-model-select');
    const saveGroqKeyBtn = document.getElementById('save-groq-key-btn');
    const groqStatusBadge = document.getElementById('groq-status-badge');

    const updateGroqUI = () => {
      if (groqKeyInput) groqKeyInput.value = this.groqService.getApiKey();
      if (groqModelSelect) groqModelSelect.value = this.groqService.model;
      if (groqStatusBadge) {
        if (this.groqService.isConfigured()) {
          groqStatusBadge.textContent = '✅ Active (LLaMA 3.3)';
          groqStatusBadge.style.background = 'rgba(14, 165, 160, 0.2)';
          groqStatusBadge.style.color = 'var(--accent-primary)';
        } else {
          groqStatusBadge.textContent = 'Belum Ada Key';
          groqStatusBadge.style.background = 'rgba(255, 255, 255, 0.08)';
          groqStatusBadge.style.color = 'var(--text-muted)';
        }
      }
    };

    updateGroqUI();

    if (saveGroqKeyBtn) {
      saveGroqKeyBtn.addEventListener('click', () => {
        const key = groqKeyInput ? groqKeyInput.value.trim() : '';
        const model = groqModelSelect ? groqModelSelect.value : 'llama-3.3-70b-versatile';
        this.groqService.setApiKey(key);
        this.groqService.setModel(model);
        updateGroqUI();
        this.showToast('⚡ Groq API Key & Model berhasil disimpan!', 'success');
      });
    }

    // Scope Switcher Buttons (All / Personal / Work)
    document.querySelectorAll('.scope-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.scope-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        const scope = e.target.getAttribute('data-scope');
        this.store.setScope(scope);
      });
    });

    // Chat Overlay Send Button & Enter Key
    if (this.el.sendChatBtn) {
      this.el.sendChatBtn.addEventListener('click', () => this.handleUserMessage());
    }
    if (this.el.chatInput) {
      this.el.chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') this.handleUserMessage();
      });
    }

    // Chat Overlay Toggle & Close
    if (this.el.toggleChatBtn) {
      this.el.toggleChatBtn.addEventListener('click', () => {
        if (this.el.chatDrawer) this.el.chatDrawer.classList.toggle('minimized');
      });
    }

    if (this.el.closeChatBtn) {
      this.el.closeChatBtn.addEventListener('click', () => {
        if (this.el.chatDrawer) this.el.chatDrawer.style.display = 'none';
      });
    }

    // Quick Chips Buttons
    document.querySelectorAll('.chip-btn').forEach(chip => {
      chip.addEventListener('click', (e) => {
        const cmd = e.target.getAttribute('data-cmd');
        this.handleQuickCommand(cmd);
      });
    });

    // Confirmation Modal Actions
    if (this.el.modalCancelBtn) {
      this.el.modalCancelBtn.addEventListener('click', () => {
        if (this.el.confirmModal) this.el.confirmModal.style.display = 'none';
        this.pendingParsedTx = [];
      });
    }

    if (this.el.modalConfirmBtn) {
      this.el.modalConfirmBtn.addEventListener('click', async () => {
        if (this.pendingParsedTx.length > 0) {
          if (this.el.confirmModal) this.el.confirmModal.style.display = 'none';
          
          // Add to local store immediately (Optimistic UI update)
          const savedList = this.store.addTransactionsLocal(this.pendingParsedTx);
          
          this.addBotMessage(`✅ ${savedList.length} transaksi berhasil dicatat! Memperbarui Google Sheets...`);
          
          // Check for any wallet with negative balance
          const deficitWallets = (this.store.state.wallets || []).filter(w => (Number(w.SaldoSaatIni) || 0) < 0);
          if (deficitWallets.length > 0) {
            const walletNames = deficitWallets.map(w => `${w.NamaWallet} (${Number(w.SaldoSaatIni).toLocaleString('id-ID')})`).join(', ');
            this.showToast(`⚠️ Peringatan: Saldo ${walletNames} dalam kondisi minus/defisit! Harap lakukan isi ulang / catat pemasukan.`, 'danger');
          }
          
          // Sync to Google Drive REST API if connected
          if (this.driveService && this.driveService.isConnected()) {
            this.driveService.syncAllData();
            this.addBotMessage(`🎉 Data tersinkronisasi sempurna ke Google Drive Spreadsheet Anda.`);
          } else if (this.apiClient) {
            // Fallback sync to Google Sheets Apps Script API if URL is configured
            const result = await this.apiClient.syncAddTransactions(savedList);
            if (result && result.status === 'success') {
              this.addBotMessage(`🎉 Data tersinkronisasi sempurna ke Google Sheets.`);
            }
          }
          
          this.pendingParsedTx = [];
        }
      });
    }

    // Info Badge ⓘ Tooltip Click Listeners
    document.querySelectorAll('.info-badge-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const title = btn.getAttribute('data-title') || 'Informasi Keuangan';
        const tooltipText = btn.getAttribute('data-tooltip') || 'Penjelasan fungsi kartu.';
        
        this.showToast(`💡 <strong>${title}</strong><br/><span style="font-size:0.82rem; color:var(--text-secondary); line-height:1.4; display:block; margin-top:2px;">${tooltipText}</span>`, 'success');
      });
    });

    // FAB Button Mobile Toggle
    if (this.el.fabAddBtn) {
      this.el.fabAddBtn.addEventListener('click', () => {
        this.el.chatDrawer.classList.remove('minimized');
        this.el.chatInput.focus();
      });
    }
  }

  updateGoogleSyncUI() {
    const statusBadge = document.getElementById('google-sync-status-badge');
    const openLink = document.getElementById('open-spreadsheet-link');
    const connectBtn = document.getElementById('connect-google-drive-btn');

    if (this.driveService && this.driveService.isConnected()) {
      if (statusBadge) {
        statusBadge.textContent = '✅ Terhubung ke Google Drive';
        statusBadge.style.background = 'rgba(14, 165, 160, 0.2)';
        statusBadge.style.color = 'var(--accent-primary)';
      }
      if (openLink) {
        openLink.href = this.driveService.spreadsheetUrl || '#';
        openLink.style.display = 'inline-block';
      }
      if (connectBtn) {
        connectBtn.innerHTML = '<span>✅</span> <span>Terhubung (FINNA.AI Catatan Keuangan)</span>';
      }
    } else {
      if (statusBadge) {
        statusBadge.textContent = 'Belum Terhubung';
        statusBadge.style.background = 'rgba(255, 255, 255, 0.08)';
        statusBadge.style.color = 'var(--text-muted)';
      }
      if (openLink) {
        openLink.style.display = 'none';
      }
    }
  }

  subscribeStore() {
    this.store.subscribe((state) => {
      this.updateUI(state);
      if (this.driveService && this.driveService.isConnected()) {
        this.driveService.syncAllData();
      }
    });
  }

  updateUI(state) {
    const m = this.store.getCalculatedMetrics();

    // Format Currency Helper
    const formatRp = (num) => `Rp ${Math.round(num).toLocaleString('id-ID')}`;

    // Update Hero Card Sekilas Hari Ini & Quick Liquid Summary
    if (this.el.dailyBudgetVal) this.el.dailyBudgetVal.textContent = formatRp(m.dailyBudgetRemaining);
    if (this.el.daysLeftVal) this.el.daysLeftVal.textContent = m.daysRemaining;
    if (this.el.totalIncomeVal) this.el.totalIncomeVal.textContent = formatRp(m.totalIncome);
    if (this.el.totalExpenseVal) this.el.totalExpenseVal.textContent = formatRp(m.totalExpense);
    if (this.el.heroLiquidVal) {
      this.el.heroLiquidVal.textContent = formatRp(m.totalLiquidAssets);
    }

    // Dynamic Gen-Z Financial Status Badge
    if (this.el.vibeEmoji && this.el.vibeText && this.el.vibeDesc) {
      if (m.dailyBudgetRemaining >= 100000) {
        this.el.vibeEmoji.textContent = '😎';
        this.el.vibeText.textContent = 'Skena Saver Approved';
        this.el.vibeDesc.textContent = '"Dompet tebal, ngopi cantik aman, impulsif buy tetap terkontrol! 🔥"';
      } else if (m.dailyBudgetRemaining >= 30000) {
        this.el.vibeEmoji.textContent = '☕';
        this.el.vibeText.textContent = 'Chill & Steady';
        this.el.vibeDesc.textContent = '"Anggaran harian aman, self-reward secukupnya, tabungan terjaga. 🧘‍♂️"';
      } else {
        this.el.vibeEmoji.textContent = '🍜';
        this.el.vibeText.textContent = 'Mode Hemat Activated';
        this.el.vibeDesc.textContent = '"Waktunya ngerem jajan boba & bensin, fokus ke kebutuhan utama! 💪"';
      }
    }

    const opExpense = m.operationalExpense !== undefined ? m.operationalExpense : m.totalExpense;
    const budgetPct = m.monthlyBudgetTotal > 0 
      ? Math.min(100, Math.round((opExpense / m.monthlyBudgetTotal) * 100))
      : 0;
    if (this.el.dailyBudgetProgress) this.el.dailyBudgetProgress.style.width = `${budgetPct}%`;

    // Update 50/30/20 Budget Breakdown
    const bNeedsTarget = m.bNeedsTarget || (m.monthlyBudgetTotal * 0.5);
    const bWantsTarget = m.bWantsTarget || (m.monthlyBudgetTotal * 0.3);
    const bSavingsTarget = m.bSavingsTarget || (m.monthlyBudgetTotal * 0.2);

    if (this.el.needsVal) this.el.needsVal.textContent = `${formatRp(m.needsSpent)} / ${formatRp(bNeedsTarget)}`;
    if (this.el.needsBar) this.el.needsBar.style.width = `${Math.min(100, (m.needsSpent / Math.max(1, bNeedsTarget)) * 100)}%`;

    if (this.el.wantsVal) this.el.wantsVal.textContent = `${formatRp(m.wantsSpent)} / ${formatRp(bWantsTarget)}`;
    if (this.el.wantsBar) this.el.wantsBar.style.width = `${Math.min(100, (m.wantsSpent / Math.max(1, bWantsTarget)) * 100)}%`;

    if (this.el.savingsVal) this.el.savingsVal.textContent = `${formatRp(m.savingsSpent)} / ${formatRp(bSavingsTarget)}`;
    if (this.el.savingsBar) this.el.savingsBar.style.width = `${Math.min(100, (m.savingsSpent / Math.max(1, bSavingsTarget)) * 100)}%`;

    // Update Emergency Fund Runway
    if (this.el.runwayMonthsVal) this.el.runwayMonthsVal.textContent = m.emergencyRunwayMonths;
    if (this.el.liquidAssetsVal) this.el.liquidAssetsVal.textContent = formatRp(m.totalLiquidAssets);

    // Render Goals Widget
    this.renderGoals();

    // Render Category Breakdown Widget
    this.renderCategoryBreakdown();

    // Update Network & Sync Status
    if (state.isSyncing) {
      this.el.syncText.textContent = '● Memuat / Menyimpan Data...';
    } else if (state.isOnline) {
      this.el.syncText.textContent = '● Online (Sheets Sync)';
    } else {
      this.el.syncText.textContent = '● Offline (Mode Antrean Lokal)';
    }

    // Render Heatmap Grid Responsif
    this.heatmap.render(this.store.getFilteredTransactions(), m.dailyBudgetRemaining || 150000);
  }

  renderCategoryBreakdown() {
    if (!this.el.categoryBreakdownContainer) return;
    const { totalExpense, breakdown } = this.store.getCategoryBreakdown();
    this.el.categoryBreakdownContainer.innerHTML = '';

    if (breakdown.length === 0) {
      this.el.categoryBreakdownContainer.innerHTML = `
        <div style="text-align: center; padding: 20px; color: var(--text-muted); font-size: 0.85rem;">
          Belum ada pengeluaran dicatat bulan ini.
        </div>
      `;
      return;
    }

    const catColors = {
      'Makanan': '#0EA5A0',
      'Transport': '#3B82F6',
      'Belanja': '#E8A944',
      'Tagihan': '#D94F4F',
      'Kesehatan': '#7C5CC4',
      'Hiburan': '#D4A96A',
      'Lain-lain': '#6B7280'
    };

    breakdown.forEach(item => {
      const color = catColors[item.category] || 'var(--accent-primary)';
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; flex-direction: column; gap: 4px;';
      row.innerHTML = `
        <div style="display: flex; justify-content: space-between; font-size: 0.8rem;">
          <span><strong>${item.category}</strong> (${item.percentage}%)</span>
          <span style="font-weight: 600; color: #fff;">Rp ${item.amount.toLocaleString('id-ID')}</span>
        </div>
        <div style="height: 6px; background: rgba(255,255,255,0.08); border-radius: 3px; overflow: hidden;">
          <div style="height: 100%; width: ${item.percentage}%; background: ${color}; border-radius: 3px; transition: width 0.4s ease;"></div>
        </div>
      `;
      this.el.categoryBreakdownContainer.appendChild(row);
    });
  }

  createGoalCardElement(g) {
    const card = document.createElement('div');
    card.style.cssText = 'background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;';
    
    const target = Number(g.TargetAmount) || 1;
    const current = Number(g.CurrentAmount) || 0;
    const pct = Math.min(100, Math.round((current / target) * 100));

    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <strong style="font-size: 0.92rem;">${g.Title}</strong>
        <span style="font-size: 0.8rem; font-weight: 700; color: var(--accent-primary);">${pct}%</span>
      </div>
      <div style="font-size: 0.8rem; color: var(--text-muted); display: flex; justify-content: space-between;">
        <span>Terkumpul: <strong style="color:#fff;">Rp ${current.toLocaleString('id-ID')}</strong></span>
        <span>Target: Rp ${target.toLocaleString('id-ID')}</span>
      </div>
      <div style="height: 6px; background: rgba(255,255,255,0.08); border-radius: 3px; overflow: hidden;">
        <div style="height: 100%; width: ${pct}%; background: var(--accent-gradient); border-radius: 3px; transition: width 0.4s ease;"></div>
      </div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
        <div style="font-size: 0.72rem; color: var(--text-muted);">${g.Deadline ? '⏱️ ' + g.Deadline : ''}</div>
        <div style="display: flex; gap: 8px;">
          <button class="btn-primary allocate-btn" data-id="${g.GoalID}" style="font-size: 0.75rem; padding: 4px 10px; border-radius: 6px;">+ Alokasi Tabungan</button>
          <button class="btn-icon-sm delete delete-goal-btn" data-id="${g.GoalID}" title="Hapus Target">🗑️</button>
        </div>
      </div>
    `;

    // Allocate Button Event
    card.querySelector('.allocate-btn').addEventListener('click', () => {
      this.el.allocateGoalId.value = g.GoalID;
      this.el.allocateAmountInput.value = '';
      if (this.el.allocateFormattedPreview) {
        this.el.allocateFormattedPreview.textContent = 'Rp 0';
      }
      const remainingNeeded = Math.max(0, target - current);
      if (this.el.allocateModalTitle) {
        this.el.allocateModalTitle.textContent = `💸 Setor ke "${g.Title}" (Sisa Butuh: Rp ${remainingNeeded.toLocaleString('id-ID')})`;
      }

      this.el.allocateWalletSelect.innerHTML = '';
      (this.store.state.wallets || []).forEach(w => {
        const opt = document.createElement('option');
        opt.value = w.NamaWallet;
        opt.textContent = `${w.NamaWallet} (Saldo: Rp ${Number(w.SaldoSaatIni).toLocaleString('id-ID')})`;
        this.el.allocateWalletSelect.appendChild(opt);
      });

      if (this.el.allGoalsModal) this.el.allGoalsModal.style.display = 'none';
      this.el.allocateGoalModal.style.display = 'flex';
    });

    // Delete Button Event
    card.querySelector('.delete-goal-btn').addEventListener('click', () => {
      const refundNotice = current > 0 
        ? `\n\n💰 Dana terkumpul sebesar Rp ${current.toLocaleString('id-ID')} akan otomatis DIKEMBALIKAN ke saldo Wallet Anda.`
        : '';

      if (confirm(`Apakah Anda yakin ingin menghapus target tabungan "${g.Title}"?${refundNotice}`)) {
        const result = this.store.deleteGoal(g.GoalID);
        if (result && result.refundAmount > 0) {
          this.showToast(`🎉 Target "${g.Title}" dihapus & Rp ${result.refundAmount.toLocaleString('id-ID')} DIKEMBALIKAN ke wallet ${result.targetWalletName}!`, 'success');
        } else {
          this.showToast(`🗑️ Target "${g.Title}" berhasil dihapus`, 'danger');
        }

        if (this.el.allGoalsModal && this.el.allGoalsModal.style.display === 'flex') {
          this.renderAllGoalsModal();
        }
      }
    });

    return card;
  }

  renderGoals() {
    if (!this.el.goalsListContainer) return;
    const goals = this.store.state.goals || [];
    this.el.goalsListContainer.innerHTML = '';

    if (goals.length === 0) {
      if (this.el.viewAllGoalsBtn) this.el.viewAllGoalsBtn.style.display = 'none';
      this.el.goalsListContainer.innerHTML = `
        <div style="text-align: center; padding: 20px; color: var(--text-muted); font-size: 0.85rem;">
          Belum ada target tabungan. Klik <strong>"➕ Buat Target"</strong> untuk menambahkan!
        </div>
      `;
      return;
    }

    // Toggle "Lihat Semua (N)" button
    if (goals.length > 3) {
      if (this.el.viewAllGoalsBtn) this.el.viewAllGoalsBtn.style.display = 'inline-block';
      if (this.el.goalsCountBadge) this.el.goalsCountBadge.textContent = goals.length;
    } else {
      if (this.el.viewAllGoalsBtn) this.el.viewAllGoalsBtn.style.display = 'none';
    }

    // Render Top 3 Goals
    goals.slice(0, 3).forEach(g => {
      this.el.goalsListContainer.appendChild(this.createGoalCardElement(g));
    });
  }

  renderAllGoalsModal() {
    if (!this.el.allGoalsListContainer) return;
    const goals = this.store.state.goals || [];
    this.el.allGoalsListContainer.innerHTML = '';

    goals.forEach(g => {
      this.el.allGoalsListContainer.appendChild(this.createGoalCardElement(g));
    });
  }

  async handleUserMessage() {
    const text = this.el.chatInput.value.trim();
    if (!text) return;

    this.addUserMessage(text);
    this.el.chatInput.value = '';

    const currentScope = this.store.state.activeScope === 'work' ? 'work' : 'personal';

    // 1. Try Groq AI parsing first if configured
    let parsedList = null;
    if (this.groqService.isConfigured()) {
      parsedList = await this.groqService.parseTransactionsWithGroq(text, currentScope);
    }

    // 2. Fallback to fast local NLP FinnaParser
    if (!parsedList || parsedList.length === 0) {
      parsedList = this.parser.parse(text, currentScope);
    }

    if (parsedList && parsedList.length > 0) {
      this.pendingParsedTx = parsedList;
      this.showConfirmationModal(parsedList);
    } else {
      // Financial Advisor Consultation with Groq AI
      if (this.groqService.isConfigured()) {
        const metrics = this.store.getCalculatedMetrics();
        this.addBotMessage('⏳ *Groq LLaMA 3.3 sedang berpikir...*');
        try {
          const aiResponse = await this.groqService.chat(text, [], {
            totalIncome: metrics.totalIncome,
            totalExpense: metrics.totalExpense,
            dailyBudget: metrics.dailyBudgetRemaining,
            liquidTotal: metrics.totalLiquidAssets,
            goalsCount: (this.store.state.goals || []).length
          });
          const msgs = this.el.chatMessages.querySelectorAll('.chat-msg.bot');
          if (msgs.length > 0 && msgs[msgs.length - 1].textContent.includes('sedang berpikir')) {
            msgs[msgs.length - 1].remove();
          }
          this.addBotMessage(aiResponse);
        } catch (err) {
          const msgs = this.el.chatMessages.querySelectorAll('.chat-msg.bot');
          if (msgs.length > 0 && msgs[msgs.length - 1].textContent.includes('sedang berpikir')) {
            msgs[msgs.length - 1].remove();
          }
          this.addBotMessage(`⚠️ Groq AI: ${err.message}`);
        }
      } else {
        this.addBotMessage(`Maaf, saya tidak menemukan nominal transaksi dalam kalimat tersebut. Coba ketik: *"Kopi 25000 pakai BCA"* atau masukkan Groq API Key di Pengaturan ⚙️.`);
      }
    }
  }

  handleQuickCommand(cmd) {
    if (cmd === 'saldo') {
      const m = this.store.getCalculatedMetrics();
      this.addBotMessage(`💳 Total Saldo Liquid saat ini adalah **Rp ${m.totalLiquidAssets.toLocaleString('id-ID')}** di seluruh Wallet.`);
    } else if (cmd === 'hari ini') {
      const m = this.store.getCalculatedMetrics();
      this.addBotMessage(`📊 Sisa Anggaran Harianmu hari ini: **Rp ${m.dailyBudgetRemaining.toLocaleString('id-ID')}** (${m.daysRemaining} hari tersisa bulan ini).`);
    } else if (cmd === 'bulan ini') {
      const m = this.store.getCalculatedMetrics();
      this.addBotMessage(`📆 Rekap Bulan Ini:\n- Pemasukan: Rp ${m.totalIncome.toLocaleString('id-ID')}\n- Pengeluaran: Rp ${m.totalExpense.toLocaleString('id-ID')}`);
    } else if (cmd === 'demo') {
      this.store.loadDemoData();
      this.showToast('⚡ Sampel Data Demo Finna-AI berhasil dimuat!', 'success');
      this.addBotMessage(`⚡ **Sampel Data Demo Finna-AI Berhasil Dimuat!**\n- 4 Wallet Aktif (Bank Jago, BCA Utama, DANA, Cash)\n- 5 Transaksi Sampel (Gaji Freelance, Kopi Skena, Bensin, Belanja, Adobe CC)\n- 4 Target Tabungan (Macbook, Japan, Rumah, Konser)`);
    } else if (cmd === 'help') {
      this.addBotMessage(`❓ **Panduan Chat Finna-Ai:**\n- *Satu Transaksi*: "Makan siang 25000 pakai DANA"\n- *Multi Transaksi*: "Beli tiket kereta 145rb, obat salep 34.200, service mobil 50rb semuanya pakai Bank Jago"`);
    }
  }

  addUserMessage(text) {
    if (!this.el || !this.el.chatMessages) return;
    const msgDiv = document.createElement('div');
    msgDiv.className = 'chat-msg user';
    msgDiv.textContent = text;
    this.el.chatMessages.appendChild(msgDiv);
    this.scrollToBottom();
  }

  addBotMessage(text) {
    if (!this.el || !this.el.chatMessages) return;
    const msgDiv = document.createElement('div');
    msgDiv.className = 'chat-msg bot';
    msgDiv.innerHTML = text.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    this.el.chatMessages.appendChild(msgDiv);
    this.scrollToBottom();
  }

  showConfirmationModal(txList) {
    this.el.modalTxList.innerHTML = '';
    
    const catIcons = {
      'Makanan': '🍱',
      'Transport': '🚗',
      'Kesehatan': '💊',
      'Otomotif': '🔧',
      'Belanja': '🛍️',
      'Tagihan': '⚡',
      'Gaji/Income': '💰',
      'Lain-lain': '📝'
    };

    txList.forEach(tx => {
      const itemCard = document.createElement('div');
      itemCard.className = 'modal-tx-item';
      
      const isIncome = tx.type === 'in';
      const typeSign = isIncome ? '+' : '-';
      const typeBg = isIncome ? 'rgba(14, 165, 160, 0.15)' : 'rgba(239, 68, 68, 0.15)';
      const typeColor = isIncome ? 'var(--accent-primary)' : '#ff5c7c';
      const icon = catIcons[tx.category] || '📝';

      itemCard.innerHTML = `
        <div style="display: flex; align-items: center; gap: 12px;">
          <div style="width: 38px; height: 38px; border-radius: 10px; background: rgba(255,255,255,0.06); display: flex; align-items: center; justify-content: center; font-size: 1.2rem;">
            ${icon}
          </div>
          <div>
            <strong style="font-size:0.92rem; color: #fff; font-weight: 700;">${tx.name}</strong>
            <div style="font-size:0.75rem; color:var(--text-secondary); margin-top: 2px;">
              <span style="background: rgba(255,255,255,0.08); padding: 2px 6px; border-radius: 4px;">${tx.category}</span>
              • ${tx.wallet}
            </div>
          </div>
        </div>
        <div style="font-weight: 800; color: ${typeColor}; background: ${typeBg}; padding: 6px 12px; border-radius: 20px; font-size: 0.9rem; border: 1px solid ${isIncome ? 'var(--border-glow)' : 'rgba(239, 68, 68, 0.3)'};">
          ${typeSign}Rp ${tx.amount.toLocaleString('id-ID')}
        </div>
      `;
      this.el.modalTxList.appendChild(itemCard);
    });

    this.el.confirmModal.style.display = 'flex';
  }

  openCatatanModal() {
    let list = this.store.getFilteredTransactions() || [];
    const searchQuery = (this.el.txSearchInput?.value || '').toLowerCase().trim();
    const categoryFilter = this.el.txFilterCategory?.value || 'all';

    // Apply Search Filter
    if (searchQuery) {
      list = list.filter(tx => {
        const name = (tx.Nama || tx.name || '').toLowerCase();
        const cat = (tx.Kategori || tx.category || '').toLowerCase();
        const wall = (tx.Wallet || tx.wallet || '').toLowerCase();
        return name.includes(searchQuery) || cat.includes(searchQuery) || wall.includes(searchQuery);
      });
    }

    // Apply Category Filter
    if (categoryFilter !== 'all') {
      list = list.filter(tx => (tx.Kategori || tx.category) === categoryFilter);
    }

    this.el.catatanModalList.innerHTML = '';

    if (list.length === 0) {
      this.el.catatanModalList.innerHTML = `
        <div style="text-align: center; padding: 24px 10px; color: var(--text-muted); font-size: 0.88rem;">
          Tidak ada catatan transaksi yang cocok.<br/>Gunakan <strong>Finna-Ai Chat</strong> untuk menambah catatan transaksi baru!
        </div>
      `;
    } else {
      list.forEach(tx => {
        const div = document.createElement('div');
        div.style.cssText = 'background: rgba(255,255,255,0.05); padding: 10px 14px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; border: 1px solid rgba(255,255,255,0.06);';
        
        const isIncome = (tx.type === 'in' || tx.Tipe === 'in' || tx.Tipe === 'Pemasukan');
        const typeSign = isIncome ? '+' : '-';
        const typeColor = isIncome ? 'var(--accent-primary)' : 'var(--accent-danger)';
        const amountNum = Number(tx.amount || tx.Nominal) || 0;
        const txId = tx.ID || tx.id;
        const txName = tx.Nama || tx.name || 'Catatan';
        const txCategory = tx.Kategori || tx.category || 'Umum';
        const txWallet = tx.Wallet || tx.wallet || 'Cash';
        const txDate = tx.Tanggal || 'Hari ini';

        div.innerHTML = `
          <div>
            <strong style="font-size:0.9rem;">${txName}</strong>
            <div style="font-size:0.75rem; color:var(--text-muted);">${txCategory} • ${txWallet} (${txDate})</div>
          </div>
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="font-weight:700; color:${typeColor}; font-size: 0.95rem;">
              ${typeSign}Rp ${amountNum.toLocaleString('id-ID')}
            </div>
            <button class="btn-icon-sm edit-tx-btn" title="Edit Transaksi" data-id="${txId}">✏️</button>
            <button class="btn-icon-sm delete delete-tx-btn" title="Hapus Transaksi" data-id="${txId}">🗑️</button>
          </div>
        `;

        // Edit Button Handler
        div.querySelector('.edit-tx-btn').addEventListener('click', () => {
          this.el.editTxId.value = txId;
          this.el.editTxName.value = txName;
          this.el.editTxAmount.value = amountNum;
          this.el.editTxType.value = isIncome ? 'in' : 'out';
          this.el.editTxCategory.value = txCategory;

          // Populate wallet dropdown
          this.el.editTxWallet.innerHTML = '';
          (this.store.state.wallets || []).forEach(w => {
            const opt = document.createElement('option');
            opt.value = w.NamaWallet;
            opt.textContent = `${w.NamaWallet} (${w.Tipe})`;
            if (w.NamaWallet === txWallet) opt.selected = true;
            this.el.editTxWallet.appendChild(opt);
          });

          this.el.editTxFormContainer.style.display = 'flex';
        });

        // Delete Button Handler
        div.querySelector('.delete-tx-btn').addEventListener('click', () => {
          if (confirm(`Apakah Anda yakin ingin menghapus catatan "${txName}" (Rp ${amountNum.toLocaleString('id-ID')})?`)) {
            this.store.deleteTransaction(txId);
            this.showToast(`🗑️ Catatan "${txName}" berhasil dihapus & saldo wallet dikembalikan`, 'danger');
            this.openCatatanModal();
          }
        });

        this.el.catatanModalList.appendChild(div);
      });
    }

    this.el.catatanModal.style.display = 'flex';
  }

  openWalletsModal() {
    const wallets = this.store.state.wallets || [];
    const metrics = this.store.getCalculatedMetrics();

    const modalTotalLiquidVal = document.getElementById('modal-total-liquid-val');
    const modalWalletCountBadge = document.getElementById('modal-wallet-count-badge');

    if (modalTotalLiquidVal) {
      modalTotalLiquidVal.textContent = `Rp ${Math.round(metrics.totalLiquidAssets).toLocaleString('id-ID')}`;
    }
    if (modalWalletCountBadge) {
      modalWalletCountBadge.textContent = `${wallets.length} Wallet Aktif`;
    }

    this.el.walletsModalList.innerHTML = '';

    if (wallets.length === 0) {
      this.el.walletsModalList.innerHTML = `
        <div style="text-align: center; padding: 20px; color: var(--text-muted); font-size: 0.85rem;">
          Belum ada wallet. Klik <strong>"+ Tambah Wallet Baru"</strong> di bawah!
        </div>
      `;
    }

    const typeIcons = {
      'Cash': '💵',
      'Bank': '💳',
      'E-Wallet': '📱',
      'Investasi': '📈',
      'Lain-lain': '🏦'
    };

    wallets.forEach(w => {
      const div = document.createElement('div');
      div.style.cssText = 'background: rgba(255,255,255,0.05); padding: 12px 16px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; border: 1px solid rgba(255,255,255,0.08);';
      const balance = Number(w.SaldoSaatIni) || 0;
      const isNegative = balance < 0;
      const balanceColor = isNegative ? 'var(--accent-danger)' : 'var(--accent-primary)';
      const defisitBadge = isNegative ? `<span style="font-size:0.65rem; background:rgba(255,77,106,0.2); color:var(--accent-danger); border:1px solid rgba(255,77,106,0.4); padding:2px 6px; border-radius:4px; font-weight:700; margin-left:6px;">⚠️ DEFISIT</span>` : '';
      const icon = typeIcons[w.Tipe] || '💳';

      div.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="font-size: 1.3rem;">${icon}</span>
          <div>
            <strong style="font-size: 0.95rem;">${w.NamaWallet}</strong>${defisitBadge}
            <div style="font-size: 0.75rem; color: var(--text-muted);">${w.Tipe}</div>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 12px;">
          <div style="font-size: 1.05rem; font-weight: 700; color: ${balanceColor};">
            Rp ${balance.toLocaleString('id-ID')}
          </div>
          <button class="btn-icon-sm edit-wallet-btn" title="Edit Wallet" data-id="${w.WalletID}">✏️</button>
          <button class="btn-icon-sm delete delete-wallet-btn" title="Hapus Wallet" data-id="${w.WalletID}">🗑️</button>
        </div>
      `;

      // Event Listener Edit Button
      div.querySelector('.edit-wallet-btn').addEventListener('click', () => {
        this.el.walletIdInput.value = w.WalletID;
        this.el.walletNameInput.value = w.NamaWallet;
        this.el.walletBalanceInput.value = w.SaldoSaatIni;
        this.el.walletTypeSelect.value = w.Tipe;
        this.el.walletFormTitle.textContent = `✏️ Edit Wallet: ${w.NamaWallet}`;
        this.el.addWalletFormContainer.style.display = 'flex';
      });

      // Event Listener Delete Button
      div.querySelector('.delete-wallet-btn').addEventListener('click', () => {
        if (confirm(`Apakah Anda yakin ingin menghapus wallet "${w.NamaWallet}"?`)) {
          this.store.deleteWallet(w.WalletID);
          this.showToast(`🗑️ Wallet "${w.NamaWallet}" berhasil dihapus`, 'danger');
          this.openWalletsModal();
        }
      });

      this.el.walletsModalList.appendChild(div);
    });

    this.el.walletsModal.style.display = 'flex';
  }

  resetWalletForm() {
    if (this.el.walletIdInput) this.el.walletIdInput.value = '';
    if (this.el.walletNameInput) this.el.walletNameInput.value = '';
    if (this.el.walletBalanceInput) this.el.walletBalanceInput.value = '';
    if (this.el.walletTypeSelect) this.el.walletTypeSelect.value = 'Bank';
  }

  showToast(message, type = 'success') {
    if (!this.el.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = message;
    this.el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }

  openSettingsModal() {
    if (this.el.scriptUrlInput) {
      this.el.scriptUrlInput.value = this.store.state.scriptUrl || '';
    }
    this.el.settingsModal.style.display = 'flex';
  }

  initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (this.el.micBtn) {
        this.el.micBtn.addEventListener('click', () => {
          this.showToast('⚠️ Fitur Suara (Speech Recognition) tidak didukung browser ini. Gunakan Google Chrome atau Microsoft Edge.', 'danger');
        });
      }
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.lang = 'id-ID';
    this.recognition.continuous = false;
    this.recognition.interimResults = true;

    this.isListening = false;

    if (this.el.micBtn) {
      this.el.micBtn.addEventListener('click', () => {
        if (this.isListening) {
          this.recognition.stop();
        } else {
          try {
            this.recognition.start();
          } catch (err) {
            console.warn('Speech recognition error:', err);
          }
        }
      });
    }

    this.recognition.onstart = () => {
      this.isListening = true;
      if (this.el.micBtn) this.el.micBtn.classList.add('recording');
      if (this.el.chatInput) this.el.chatInput.placeholder = '🎙️ Mendengarkan... Bicara transaksi sekarang!';
      this.showToast('🎙️ Mendengarkan... Bicara transaksi sekarang (contoh: "Kopi 25rb DANA")', 'success');
    };

    this.recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      if (this.el.chatInput) this.el.chatInput.value = transcript;
    };

    this.recognition.onerror = (event) => {
      console.warn('Speech Recognition error:', event.error);
      this.stopSpeechRecognition();
      if (event.error !== 'no-speech') {
        this.showToast(`⚠️ Fitur Suara: ${event.error}`, 'danger');
      }
    };

    this.recognition.onend = () => {
      this.stopSpeechRecognition();
      if (this.el.chatInput) {
        const text = this.el.chatInput.value.trim();
        if (text.length > 0) {
          this.showToast('🎙️ Suara terdeteksi! Memproses otomatis...', 'success');
          this.handleUserMessage();
        }
      }
    };
  }

  stopSpeechRecognition() {
    this.isListening = false;
    if (this.el.micBtn) this.el.micBtn.classList.remove('recording');
    if (this.el.chatInput) this.el.chatInput.placeholder = 'Ketik atau tekan 🎙️ untuk bicara transaksi...';
  }

  scrollToBottom() {
    if (this.el && this.el.chatMessages) {
      this.el.chatMessages.scrollTop = this.el.chatMessages.scrollHeight;
    }
  }
}

// Initialize Application immediately or on DOMContentLoaded
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    window.app = new AppController();
  });
} else {
  window.app = new AppController();
}
