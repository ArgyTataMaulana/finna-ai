/**
 * FINNA.AI - Central Reactive State Store & Financial Calculation Engine
 * Version: 2.0.0
 */

export class Store {
  constructor() {
    const savedWallets = localStorage.getItem('finna_wallets');
    const defaultWallets = [
      { WalletID: 'w_1', NamaWallet: 'Cash', SaldoSaatIni: 500000, Tipe: 'Cash' },
      { WalletID: 'w_2', NamaWallet: 'Bank Jago', SaldoSaatIni: 2500000, Tipe: 'Bank' },
      { WalletID: 'w_3', NamaWallet: 'BCA', SaldoSaatIni: 1500000, Tipe: 'Bank' },
      { WalletID: 'w_4', NamaWallet: 'DANA', SaldoSaatIni: 350000, Tipe: 'E-Wallet' }
    ];

    const savedGoals = localStorage.getItem('finna_goals');
    const defaultGoals = [
      { GoalID: 'g_1', Title: 'Laptop Workstation 💻', TargetAmount: 12000000, CurrentAmount: 4500000, Deadline: '2026-12-31' },
      { GoalID: 'g_2', Title: 'Dana Liburan Akhir Tahun 🏖️', TargetAmount: 5000000, CurrentAmount: 2000000, Deadline: '2026-11-30' }
    ];

    this.state = {
      transactions: JSON.parse(localStorage.getItem('finna_transactions')) || [],
      wallets: savedWallets ? JSON.parse(savedWallets) : defaultWallets,
      goals: savedGoals ? JSON.parse(savedGoals) : defaultGoals,
      budget: JSON.parse(localStorage.getItem('finna_budget')) || {
        BulanTahun: new Date().toISOString().slice(0, 7),
        BudgetKebutuhan: 3000000,
        BudgetKeinginan: 1800000,
        BudgetTabungan: 1200000,
        TargetTotal: 6000000
      },
      assets: [],
      activeScope: 'all', // 'all' | 'personal' | 'work'
      scriptUrl: localStorage.getItem('finna_script_url') || '',
      isSyncing: false,
      isOnline: navigator.onLine
    };

    this.listeners = [];
    this.initNetworkStatus();
  }

  saveWallets() {
    localStorage.setItem('finna_wallets', JSON.stringify(this.state.wallets));
  }

  saveTransactions() {
    localStorage.setItem('finna_transactions', JSON.stringify(this.state.transactions));
  }

  saveGoals() {
    localStorage.setItem('finna_goals', JSON.stringify(this.state.goals));
  }

  addGoal({ title, targetAmount, currentAmount = 0, deadline = '' }) {
    const newGoal = {
      GoalID: `g_${Date.now()}`,
      Title: title.trim(),
      TargetAmount: Number(targetAmount) || 0,
      CurrentAmount: Number(currentAmount) || 0,
      Deadline: deadline
    };
    this.state.goals.push(newGoal);
    this.saveGoals();
    this.notify();
    return newGoal;
  }

  allocateToGoal(goalId, amount, walletName) {
    const goal = this.state.goals.find(g => g.GoalID === goalId);
    const wallet = this.state.wallets.find(w => w.NamaWallet === walletName);
    const numAmount = Number(amount) || 0;

    if (goal && wallet && numAmount > 0) {
      // Overfund Guard: Cap alokasi agar CurrentAmount tidak melebihi TargetAmount
      const remainingCapacity = Math.max(0, (Number(goal.TargetAmount) || 0) - (Number(goal.CurrentAmount) || 0));
      if (remainingCapacity <= 0) {
        throw new Error(`Target "${goal.Title}" sudah 100% tercapai! Tidak perlu tambahan setoran.`);
      }
      
      const effectiveAmount = Math.min(numAmount, remainingCapacity);

      if (Number(wallet.SaldoSaatIni) < effectiveAmount) {
        throw new Error(`Saldo ${walletName} tidak mencukupi (Saldo: Rp ${wallet.SaldoSaatIni.toLocaleString('id-ID')}, Dibutuhkan: Rp ${effectiveAmount.toLocaleString('id-ID')})`);
      }

      wallet.SaldoSaatIni -= effectiveAmount;
      goal.CurrentAmount += effectiveAmount;

      // Record transaction
      this.state.transactions.unshift({
        ID: `tx_goal_${Date.now()}`,
        id: `tx_goal_${Date.now()}`,
        Timestamp: new Date().toISOString(),
        Tanggal: new Date().toISOString().split('T')[0],
        date: new Date().toISOString().split('T')[0],
        Nama: `Tabungan: ${goal.Title}`,
        name: `Tabungan: ${goal.Title}`,
        Nominal: effectiveAmount,
        amount: effectiveAmount,
        Tipe: 'out',
        type: 'out',
        Kategori: 'Tabungan',
        category: 'Tabungan',
        Wallet: walletName,
        wallet: walletName,
        Scope: 'personal',
        scope: 'personal',
        Status: 'completed',
        status: 'completed'
      });

      this.saveGoals();
      this.saveWallets();
      this.saveTransactions();
      this.notify();
      return {
        goal,
        effectiveAmount,
        remainingCapacity,
        wasCapped: numAmount > remainingCapacity,
        isCompleted: goal.CurrentAmount >= goal.TargetAmount
      };
    }
  }

  deleteGoal(goalId, refundWalletName = null) {
    const goal = this.state.goals.find(g => g.GoalID === goalId);
    if (goal) {
      const refundAmount = Number(goal.CurrentAmount) || 0;
      let targetWalletName = refundWalletName;
      
      if (refundAmount > 0) {
        // Find target wallet to refund, or default to the first active wallet
        const targetWallet = this.state.wallets.find(w => w.NamaWallet === refundWalletName) || this.state.wallets[0];
        
        if (targetWallet) {
          targetWalletName = targetWallet.NamaWallet;
          targetWallet.SaldoSaatIni = (Number(targetWallet.SaldoSaatIni) || 0) + refundAmount;
          
          // Record refund inflow transaction
          this.state.transactions.unshift({
            ID: `tx_refund_goal_${Date.now()}`,
            id: `tx_refund_goal_${Date.now()}`,
            Timestamp: new Date().toISOString(),
            Tanggal: new Date().toISOString().split('T')[0],
            date: new Date().toISOString().split('T')[0],
            Nama: `Pengembalian Tabungan: ${goal.Title}`,
            name: `Pengembalian Tabungan: ${goal.Title}`,
            Nominal: refundAmount,
            amount: refundAmount,
            Tipe: 'in',
            type: 'in',
            Kategori: 'Tabungan',
            category: 'Tabungan',
            Wallet: targetWallet.NamaWallet,
            wallet: targetWallet.NamaWallet,
            Scope: 'personal',
            scope: 'personal',
            Status: 'completed',
            status: 'completed'
          });
        }
      }

      this.state.goals = this.state.goals.filter(g => g.GoalID !== goalId);
      this.saveGoals();
      this.saveWallets();
      this.saveTransactions();
      this.notify();
      return { goal, refundAmount, targetWalletName };
    }
  }

  addWallet({ name, balance = 0, type = 'Bank' }) {
    const newWallet = {
      WalletID: `w_${Date.now()}`,
      NamaWallet: name.trim(),
      SaldoSaatIni: Number(balance) || 0,
      Tipe: type
    };
    this.state.wallets.push(newWallet);
    this.saveWallets();
    this.notify();
    return newWallet;
  }

  updateWallet(id, { name, balance, type }) {
    const wallet = this.state.wallets.find(w => w.WalletID === id);
    if (wallet) {
      if (name !== undefined) wallet.NamaWallet = name.trim();
      if (balance !== undefined) wallet.SaldoSaatIni = Number(balance);
      if (type !== undefined) wallet.Tipe = type;
      this.saveWallets();
      this.notify();
    }
    return wallet;
  }

  deleteWallet(id) {
    this.state.wallets = this.state.wallets.filter(w => w.WalletID !== id);
    this.saveWallets();
    this.notify();
  }

  initNetworkStatus() {
    window.addEventListener('online', () => {
      this.state.isOnline = true;
      this.notify();
    });
    window.addEventListener('offline', () => {
      this.state.isOnline = false;
      this.notify();
    });
  }

  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notify() {
    this.listeners.forEach(listener => listener(this.state));
  }

  setScriptUrl(url) {
    this.state.scriptUrl = url;
    localStorage.setItem('finna_script_url', url);
    this.notify();
  }

  setScope(scope) {
    if (['all', 'personal', 'work'].includes(scope)) {
      this.state.activeScope = scope;
      this.notify();
    }
  }

  setInitialData({ transactions = [], wallets = [], budget = null, assets = [] }) {
    if (transactions) this.state.transactions = transactions;
    if (wallets && wallets.length > 0) this.state.wallets = wallets;
    if (budget) this.state.budget = budget;
    if (assets) this.state.assets = assets;
    this.notify();
  }

  addTransactionsLocal(newTxList) {
    const prepared = newTxList.map(tx => ({
      ID: tx.id || `tx_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      Timestamp: new Date().toISOString(),
      Tanggal: tx.date || new Date().toISOString().split('T')[0],
      Nama: tx.name,
      Nominal: Number(tx.amount),
      Tipe: tx.type, // 'in' | 'out'
      Kategori: tx.category || 'Lain-lain',
      Wallet: tx.wallet || 'Cash',
      Scope: tx.scope || 'personal',
      Status: tx.status || 'completed'
    }));

    this.state.transactions = [...prepared, ...this.state.transactions];

    // Adjust local wallet balances immediately (optimistic UI)
    prepared.forEach(tx => {
      const wallet = this.state.wallets.find(w => w.NamaWallet === tx.Wallet);
      if (wallet) {
        const change = tx.Tipe === 'in' ? tx.Nominal : -tx.Nominal;
        wallet.SaldoSaatIni = (Number(wallet.SaldoSaatIni) || 0) + change;
      }
    });

    this.saveTransactions();
    this.saveWallets();
    this.notify();
    return prepared;
  }

  deleteTransaction(id) {
    const tx = this.state.transactions.find(t => t.ID === id || t.id === id);
    if (tx) {
      const amount = Number(tx.Nominal || tx.amount) || 0;
      const walletName = tx.Wallet || tx.wallet;
      const type = tx.Tipe || tx.type;

      // Revert wallet balance
      const wallet = this.state.wallets.find(w => w.NamaWallet === walletName);
      if (wallet) {
        const revertChange = (type === 'in' || type === 'Pemasukan') ? -amount : amount;
        wallet.SaldoSaatIni = (Number(wallet.SaldoSaatIni) || 0) + revertChange;
      }

      this.state.transactions = this.state.transactions.filter(t => t.ID !== id && t.id !== id);
      this.saveTransactions();
      this.saveWallets();
      this.notify();
    }
  }

  updateTransaction(id, updatedData) {
    const tx = this.state.transactions.find(t => t.ID === id || t.id === id);
    if (tx) {
      // Revert old transaction wallet balance
      const oldAmount = Number(tx.Nominal || tx.amount) || 0;
      const oldWalletName = tx.Wallet || tx.wallet;
      const oldType = tx.Tipe || tx.type;

      const oldWallet = this.state.wallets.find(w => w.NamaWallet === oldWalletName);
      if (oldWallet) {
        const revertChange = (oldType === 'in' || oldType === 'Pemasukan') ? -oldAmount : oldAmount;
        oldWallet.SaldoSaatIni = (Number(oldWallet.SaldoSaatIni) || 0) + revertChange;
      }

      // Update tx fields
      if (updatedData.name !== undefined) { tx.Nama = updatedData.name; tx.name = updatedData.name; }
      if (updatedData.amount !== undefined) { tx.Nominal = Number(updatedData.amount); tx.amount = Number(updatedData.amount); }
      if (updatedData.type !== undefined) { tx.Tipe = updatedData.type; tx.type = updatedData.type; }
      if (updatedData.category !== undefined) { tx.Kategori = updatedData.category; tx.category = updatedData.category; }
      if (updatedData.wallet !== undefined) { tx.Wallet = updatedData.wallet; tx.wallet = updatedData.wallet; }
      if (updatedData.scope !== undefined) { tx.Scope = updatedData.scope; tx.scope = updatedData.scope; }

      // Apply new transaction wallet balance
      const newAmount = Number(tx.Nominal || tx.amount) || 0;
      const newWalletName = tx.Wallet || tx.wallet;
      const newType = tx.Tipe || tx.type;

      const newWallet = this.state.wallets.find(w => w.NamaWallet === newWalletName);
      if (newWallet) {
        const applyChange = (newType === 'in' || newType === 'Pemasukan') ? newAmount : -newAmount;
        newWallet.SaldoSaatIni = (Number(newWallet.SaldoSaatIni) || 0) + applyChange;
      }

      this.saveTransactions();
      this.saveWallets();
      this.notify();
    }
  }

  // Filtered transactions by active scope (Personal vs Work)
  getFilteredTransactions() {
    if (this.state.activeScope === 'all') {
      return this.state.transactions;
    }
    return this.state.transactions.filter(tx => tx.Scope === this.state.activeScope);
  }

  // Presisi Logika Keuangan Terverifikasi
  getCalculatedMetrics() {
    const filteredTx = this.getFilteredTransactions();
    const now = new Date();
    const currentMonthStr = now.toISOString().slice(0, 7);

    // Filter current month transactions
    const monthTx = filteredTx.filter(tx => {
      const txMonth = (tx.Tanggal || '').slice(0, 7);
      return txMonth === currentMonthStr;
    });

    const totalIncome = monthTx
      .filter(tx => tx.Tipe === 'in')
      .reduce((sum, tx) => sum + (Number(tx.Nominal) || 0), 0);

    const totalExpense = monthTx
      .filter(tx => tx.Tipe === 'out' || tx.type === 'out')
      .reduce((sum, tx) => sum + (Number(tx.Nominal || tx.amount) || 0), 0);

    // Operational Expenses (Kebutuhan & Keinginan, excluding Tabungan & Investasi)
    const operationalExpense = monthTx
      .filter(tx => (tx.Tipe === 'out' || tx.type === 'out') && !['Tabungan', 'Investasi', 'Dana Darurat'].includes(tx.Kategori || tx.category))
      .reduce((sum, tx) => sum + (Number(tx.Nominal || tx.amount) || 0), 0);

    // Days remaining in month calculation
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const currentDay = now.getDate();
    const daysRemaining = Math.max(1, daysInMonth - currentDay + 1);

    // Total Liquid Assets across all wallets
    const totalLiquidAssets = this.state.wallets.reduce(
      (sum, w) => sum + (Number(w.SaldoSaatIni) || 0),
      0
    );

    const monthlyBudgetTotal = Number(this.state.budget?.TargetTotal) || 6000000;
    const budgetRemaining = Math.max(0, monthlyBudgetTotal - operationalExpense);
    
    // Formula 1: Daily Budget Runway (based on remaining operational budget & liquid cash)
    const rawDailyBudget = Math.floor(budgetRemaining / daysRemaining);
    const dailyBudgetRemaining = Math.max(0, Math.min(totalLiquidAssets, rawDailyBudget));

    // Expense Breakdown 50/30/20 rule
    const needsCategories = ['Kebutuhan', 'Makanan', 'Transport', 'Tagihan', 'Kesehatan', 'Otomotif'];
    const wantsCategories = ['Keinginan', 'Hiburan', 'Belanja', 'Jalan-jalan'];
    const savingsCategories = ['Tabungan', 'Investasi', 'Dana Darurat'];

    let needsSpent = 0;
    let wantsSpent = 0;
    let savingsSpent = 0;

    monthTx.filter(tx => (tx.Tipe === 'out' || tx.type === 'out')).forEach(tx => {
      const amt = Number(tx.Nominal || tx.amount) || 0;
      const cat = tx.Kategori || tx.category || '';
      if (wantsCategories.includes(cat)) {
        wantsSpent += amt;
      } else if (savingsCategories.includes(cat)) {
        savingsSpent += amt;
      } else if (needsCategories.includes(cat)) {
        needsSpent += amt;
      }
    });

    const bNeedsTarget = Number(this.state.budget?.BudgetKebutuhan) || (monthlyBudgetTotal * 0.5);
    const bWantsTarget = Number(this.state.budget?.BudgetKeinginan) || (monthlyBudgetTotal * 0.3);
    const bSavingsTarget = Number(this.state.budget?.BudgetTabungan) || (monthlyBudgetTotal * 0.2);

    // Formula 2: Emergency Fund Runway (in Months)
    const avgMonthlyExpense = totalExpense > 0 ? totalExpense : (monthlyBudgetTotal * 0.8);
    const emergencyRunwayMonths = (totalLiquidAssets / Math.max(1, avgMonthlyExpense)).toFixed(1);

    return {
      totalIncome,
      totalExpense,
      operationalExpense,
      monthlyBudgetTotal,
      budgetRemaining,
      dailyBudgetRemaining,
      daysRemaining,
      daysInMonth,
      currentDay,
      needsSpent,
      wantsSpent,
      savingsSpent,
      bNeedsTarget,
      bWantsTarget,
      bSavingsTarget,
      totalLiquidAssets,
      emergencyRunwayMonths
    };
  }

  resetAllData() {
    this.state.transactions = [];
    this.state.wallets = [
      { WalletID: 'w_1', NamaWallet: 'Cash', SaldoSaatIni: 0, Tipe: 'Cash' },
      { WalletID: 'w_2', NamaWallet: 'Bank', SaldoSaatIni: 0, Tipe: 'Bank' },
      { WalletID: 'w_3', NamaWallet: 'E-Wallet', SaldoSaatIni: 0, Tipe: 'E-Wallet' }
    ];
    this.state.goals = [];
    this.saveTransactions();
    this.saveWallets();
    this.saveGoals();
    this.notify();
  }

  loadDemoData() {
    const today = new Date().toISOString().slice(0, 10);
    this.state.wallets = [
      { WalletID: 'w_demo_1', NamaWallet: 'Cash', SaldoSaatIni: 750000, Tipe: 'Cash' },
      { WalletID: 'w_demo_2', NamaWallet: 'Bank Jago', SaldoSaatIni: 4500000, Tipe: 'Bank' },
      { WalletID: 'w_demo_3', NamaWallet: 'BCA Utama', SaldoSaatIni: 3200000, Tipe: 'Bank' },
      { WalletID: 'w_demo_4', NamaWallet: 'DANA', SaldoSaatIni: 450000, Tipe: 'E-Wallet' }
    ];

    this.state.goals = [
      { GoalID: 'g_demo_1', Title: 'Macbook M3 Pro 💻', TargetAmount: 25000000, CurrentAmount: 12500000, Deadline: '2026-12-31' },
      { GoalID: 'g_demo_2', Title: 'Liburan ke Japan 🗾', TargetAmount: 15000000, CurrentAmount: 6000000, Deadline: '2026-11-15' },
      { GoalID: 'g_demo_3', Title: 'DP Rumah Impian 🏠', TargetAmount: 50000000, CurrentAmount: 18000000, Deadline: '2027-06-30' },
      { GoalID: 'g_demo_4', Title: 'Tiket Konser Music 🎟️', TargetAmount: 3500000, CurrentAmount: 2100000, Deadline: '2026-09-30' }
    ];

    this.state.transactions = [
      { ID: 'tx_demo_1', id: 'tx_demo_1', Tanggal: today, Tipe: 'in', type: 'in', Nama: 'Gaji Freelance UI/UX', name: 'Gaji Freelance UI/UX', Nominal: 7500000, amount: 7500000, Kategori: 'Gaji/Income', category: 'Gaji/Income', Wallet: 'Bank Jago', wallet: 'Bank Jago', Scope: 'work', scope: 'work' },
      { ID: 'tx_demo_2', id: 'tx_demo_2', Tanggal: today, Tipe: 'out', type: 'out', Nama: 'Kopi Skena & Croissant ☕', name: 'Kopi Skena & Croissant ☕', Nominal: 45000, amount: 45000, Kategori: 'Makanan', category: 'Makanan', Wallet: 'DANA', wallet: 'DANA', Scope: 'personal', scope: 'personal' },
      { ID: 'tx_demo_3', id: 'tx_demo_3', Tanggal: today, Tipe: 'out', type: 'out', Nama: 'Bensin & E-Toll 🚗', name: 'Bensin & E-Toll 🚗', Nominal: 150000, amount: 150000, Kategori: 'Transport', category: 'Transport', Wallet: 'Cash', wallet: 'Cash', Scope: 'personal', scope: 'personal' },
      { ID: 'tx_demo_4', id: 'tx_demo_4', Tanggal: today, Tipe: 'out', type: 'out', Nama: 'Belanja Mingguan Supermarket 🛒', name: 'Belanja Mingguan Supermarket 🛒', Nominal: 380000, amount: 380000, Kategori: 'Belanja', category: 'Belanja', Wallet: 'BCA Utama', wallet: 'BCA Utama', Scope: 'personal', scope: 'personal' },
      { ID: 'tx_demo_5', id: 'tx_demo_5', Tanggal: today, Tipe: 'out', type: 'out', Nama: 'Langganan Adobe CC 🎨', name: 'Langganan Adobe CC 🎨', Nominal: 320000, amount: 320000, Kategori: 'Tagihan', category: 'Tagihan', Wallet: 'Bank Jago', wallet: 'Bank Jago', Scope: 'work', scope: 'work' }
    ];

    this.saveWallets();
    this.saveGoals();
    this.saveTransactions();
    this.notify();
  }

  exportTransactionsCSV() {
    const transactions = this.getFilteredTransactions();
    if (transactions.length === 0) {
      throw new Error('Belum ada transaksi untuk diekspor!');
    }

    const headers = ['ID Transaksi', 'Tanggal', 'Nama Catatan', 'Tipe', 'Nominal (Rp)', 'Kategori', 'Wallet', 'Scope'];
    const rows = transactions.map(tx => [
      `"${tx.TransaksiID || ''}"`,
      `"${tx.Tanggal || ''}"`,
      `"${(tx.NamaCatatan || '').replace(/"/g, '""')}"`,
      `"${tx.Tipe === 'in' ? 'Pemasukan' : 'Pengeluaran'}"`,
      tx.Nominal || 0,
      `"${tx.Kategori || ''}"`,
      `"${tx.Wallet || ''}"`,
      `"${tx.Scope || 'personal'}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Laporan_Keuangan_FINNA_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  getCategoryBreakdown() {
    const monthTx = this.getFilteredTransactions().filter(tx => {
      const txMonth = (tx.Tanggal || '').slice(0, 7);
      const currentMonth = new Date().toISOString().slice(0, 7);
      return txMonth === currentMonth && tx.Tipe === 'out';
    });

    const totalExpense = monthTx.reduce((sum, tx) => sum + (Number(tx.Nominal) || 0), 0);
    const categoryTotals = {};

    monthTx.forEach(tx => {
      const cat = tx.Kategori || 'Lain-lain';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + (Number(tx.Nominal) || 0);
    });

    const breakdown = Object.keys(categoryTotals).map(cat => {
      const amount = categoryTotals[cat];
      const percentage = totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0;
      return { category: cat, amount, percentage };
    }).sort((a, b) => b.amount - a.amount);

    return { totalExpense, breakdown };
  }
}
