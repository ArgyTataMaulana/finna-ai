/**
 * ============================================================================
 * FINNA.AI - Test Suite P1 + P2: Store.getCalculatedMetrics()
 * Framework : Jest
 * Engineer  : SDET / Tech Lead - FINNA.AI Fintech
 * ============================================================================
 *
 * P1 — Daily Budget Cap Formula:
 *   rawDailyBudget       = floor((monthlyBudgetTotal - totalExpense) / daysRemaining)
 *   dailyBudgetRemaining = max(0, min(totalLiquidAssets, rawDailyBudget))
 *
 *   INVARIANT: dailyBudgetRemaining <= totalLiquidAssets (SELALU)
 *   INVARIANT: dailyBudgetRemaining >= 0               (SELALU)
 *
 * P2 — Emergency Runway Formula (Division-by-Zero):
 *   avgMonthlyExpense    = totalExpense > 0 ? totalExpense : (monthlyBudget * 0.8)
 *   emergencyRunwayMonths = (totalLiquidAssets / max(1, avgMonthlyExpense)).toFixed(1)
 *
 *   GUARD: max(1, ...) mencegah division by zero
 *
 * CELAH BUG YANG DIINVESTIGASI:
 *   P1-A. dailyBudget bisa > liquid balance (uang tidak ada tapi tampil positif) — BUG DILAPORKAN USER
 *   P1-B. budgetRemaining negatif (totalExpense > monthlyBudget)
 *   P1-C. daysRemaining tidak boleh 0 (pembagian dengan nol)
 *   P1-D. totalExpense dari bulan lain ter-ikut dalam kalkulasi bulan ini
 *   P2-A. Division by zero: totalExpense = 0 DAN liquid = 0
 *   P2-B. Division by zero: avgMonthlyExpense = 0 (walau budget ada)
 *   P2-C. emergencyRunwayMonths = "Infinity" (tidak boleh terjadi)
 * ============================================================================
 */

import { jest } from '@jest/globals';

const localStorageMock = (() => {
  let store = {};
  return {
    getItem: (key) => store[key] ?? null,
    setItem: (key, val) => { store[key] = String(val); },
    removeItem: (key) => { delete store[key]; },
    clear: () => { store = {}; }
  };
})();

Object.defineProperty(global, 'localStorage', { value: localStorageMock });
Object.defineProperty(global, 'navigator', { value: { onLine: true }, writable: true });
global.window = { addEventListener: jest.fn() };

import { Store } from '../js/Store.js';

// ===========================================================================
// HELPERS
// ===========================================================================

function createFreshStore({ wallets = [], transactions = [], budget = null } = {}) {
  localStorageMock.clear();
  const store = new Store();
  store.state.wallets = wallets;
  store.state.transactions = transactions;
  store.state.goals = [];
  if (budget) store.state.budget = budget;
  store.notify = jest.fn();
  store.saveWallets = jest.fn();
  store.saveTransactions = jest.fn();
  return store;
}

function makeWallet(balance = 5000000, name = 'Bank Jago') {
  return { WalletID: 'w_1', NamaWallet: name, SaldoSaatIni: balance, Tipe: 'Bank' };
}

// Helper: buat transaksi untuk bulan saat ini
function makeTxThisMonth({ type = 'out', amount = 100000, category = 'Makanan' } = {}) {
  const today = new Date().toISOString().split('T')[0];
  return {
    ID: `tx_${Date.now()}_${Math.random()}`,
    Tanggal: today,
    date: today,
    Tipe: type,
    type: type,
    Nominal: amount,
    amount: amount,
    Kategori: category,
    category: category,
    Wallet: 'Bank Jago',
    Scope: 'personal'
  };
}

// Helper: buat transaksi untuk bulan LALU (bukan bulan ini)
function makeTxLastMonth({ type = 'out', amount = 500000 } = {}) {
  const lastMonth = new Date();
  lastMonth.setMonth(lastMonth.getMonth() - 1);
  const dateStr = lastMonth.toISOString().split('T')[0];
  return {
    ID: `tx_lm_${Date.now()}`,
    Tanggal: dateStr,
    Tipe: type,
    Nominal: amount,
    Kategori: 'Makanan',
    Wallet: 'Bank Jago',
    Scope: 'personal'
  };
}

// ===========================================================================
// P1: DAILY BUDGET CAP
// ===========================================================================

describe('Store.getCalculatedMetrics() — P1: Daily Budget Cap Formula', () => {

  describe('[INVARIANTS] Properti matematika yang HARUS selalu benar', () => {

    test('[TC-301] INVARIANT KRITIS: dailyBudgetRemaining TIDAK BOLEH melebihi totalLiquidAssets', () => {
      // Arrange — saldo hanya 10rb, budget besar
      const store = createFreshStore({
        wallets: [makeWallet(10000)],
        budget: { TargetTotal: 10000000, BulanTahun: new Date().toISOString().slice(0, 7) }
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert — BUG yang dilaporkan user: dailyBudget tidak boleh > saldo nyata
      expect(m.dailyBudgetRemaining).toBeLessThanOrEqual(m.totalLiquidAssets);
      expect(m.dailyBudgetRemaining).toBe(10000); // dibatasi oleh saldo 10rb
    });

    test('[TC-302] INVARIANT: dailyBudgetRemaining HARUS >= 0 (tidak pernah negatif)', () => {
      // Arrange — total expense melebihi budget
      const store = createFreshStore({
        wallets: [makeWallet(0)],
        transactions: [makeTxThisMonth({ amount: 999999999 })], // pengeluaran gila
        budget: { TargetTotal: 100000 }
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert
      expect(m.dailyBudgetRemaining).toBeGreaterThanOrEqual(0);
    });

    test('[TC-303] INVARIANT: totalLiquidAssets = Rp 0 -> dailyBudgetRemaining = Rp 0', () => {
      // Ini adalah bug yang dilaporkan user secara langsung!
      const store = createFreshStore({
        wallets: [makeWallet(0)],  // saldo Rp 0
        budget: { TargetTotal: 6000000 }
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert — sekilas hari ini harus 0 jika saldo 0
      expect(m.dailyBudgetRemaining).toBe(0);
      expect(m.totalLiquidAssets).toBe(0);
    });

    test('[TC-304] daysRemaining HARUS >= 1 (tidak boleh 0 -> division by zero)', () => {
      const store = createFreshStore({ wallets: [makeWallet(5000000)] });
      const m = store.getCalculatedMetrics();
      // daysRemaining = max(1, daysInMonth - today + 1)
      expect(m.daysRemaining).toBeGreaterThanOrEqual(1);
    });
  });

  describe('[POSITIVE] Skenario Normal', () => {

    test('[TC-305] Budget cukup, saldo cukup -> dailyBudget = floor(budgetRemaining/daysRemaining)', () => {
      // Arrange
      const monthlyBudget  = 6000000;
      const totalExpenseMock = 0;
      const liquidBalance  = 10000000; // saldo lebih besar dari budget
      const store = createFreshStore({
        wallets: [makeWallet(liquidBalance)],
        budget: { TargetTotal: monthlyBudget }
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert — rawDailyBudget = floor(6jt / daysRemaining), dicap oleh liquid
      const expectedRaw = Math.floor(monthlyBudget / m.daysRemaining);
      expect(m.dailyBudgetRemaining).toBe(Math.min(liquidBalance, expectedRaw));
    });

    test('[TC-306] totalIncome HANYA menghitung transaksi tipe "in" bulan ini', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet(10000000)],
        transactions: [
          makeTxThisMonth({ type: 'in', amount: 7500000, category: 'Gaji/Income' }),
          makeTxThisMonth({ type: 'out', amount: 500000 }),
          makeTxLastMonth({ type: 'in', amount: 999999 }) // bulan lalu: tidak boleh ikut
        ]
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert
      expect(m.totalIncome).toBe(7500000); // hanya income bulan ini
    });

    test('[TC-307] totalExpense HANYA menghitung transaksi tipe "out" bulan ini', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet(5000000)],
        transactions: [
          makeTxThisMonth({ type: 'out', amount: 200000 }),
          makeTxThisMonth({ type: 'out', amount: 300000 }),
          makeTxLastMonth({ type: 'out', amount: 999999 }), // bulan lalu: tidak boleh ikut
          makeTxThisMonth({ type: 'in', amount: 100000 })   // income: tidak masuk expense
        ]
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert
      expect(m.totalExpense).toBe(500000); // hanya 200rb + 300rb bulan ini
    });

    test('[TC-308] Transaksi bulan LALU tidak mempengaruhi budget bulan ini', () => {
      const store = createFreshStore({
        wallets: [makeWallet(5000000)],
        transactions: [makeTxLastMonth({ amount: 9999999 })] // pengeluaran besar bulan lalu
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert — bulan ini bersih: totalExpense = 0
      expect(m.totalExpense).toBe(0);
      expect(m.budgetRemaining).toBe(m.monthlyBudgetTotal);
    });

    test('[TC-309] totalLiquidAssets = jumlah saldo SEMUA wallet', () => {
      // Arrange — 3 wallet berbeda
      const store = createFreshStore({
        wallets: [
          { WalletID: 'w_1', NamaWallet: 'Cash', SaldoSaatIni: 500000, Tipe: 'Cash' },
          { WalletID: 'w_2', NamaWallet: 'Bank Jago', SaldoSaatIni: 2500000, Tipe: 'Bank' },
          { WalletID: 'w_3', NamaWallet: 'DANA', SaldoSaatIni: 350000, Tipe: 'E-Wallet' }
        ]
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert: 500rb + 2.5jt + 350rb = 3.350.000
      expect(m.totalLiquidAssets).toBe(3350000);
    });

    test('[TC-310] budgetRemaining TIDAK PERNAH negatif meski pengeluaran > budget', () => {
      // Arrange — pengeluaran 15jt dari budget 6jt
      const store = createFreshStore({
        wallets: [makeWallet(5000000)],
        transactions: [makeTxThisMonth({ amount: 15000000 })],
        budget: { TargetTotal: 6000000 }
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert — max(0, 6jt - 15jt) = max(0, -9jt) = 0
      expect(m.budgetRemaining).toBeGreaterThanOrEqual(0);
    });
  });

  describe('[BREAKDOWN 50/30/20] Pengelompokan Kategori Pengeluaran', () => {

    test('[TC-311] needsSpent menghitung Makanan, Transport, Tagihan, Kesehatan, Otomotif', () => {
      const store = createFreshStore({
        wallets: [makeWallet(10000000)],
        transactions: [
          makeTxThisMonth({ type: 'out', amount: 100000, category: 'Makanan' }),
          makeTxThisMonth({ type: 'out', amount: 50000, category: 'Transport' }),
          makeTxThisMonth({ type: 'out', amount: 75000, category: 'Kesehatan' }),
          makeTxThisMonth({ type: 'out', amount: 999999, category: 'Belanja' }) // masuk wants, bukan needs
        ]
      });

      const m = store.getCalculatedMetrics();
      expect(m.needsSpent).toBe(225000); // 100rb + 50rb + 75rb
    });

    test('[TC-312] wantsSpent menghitung Keinginan, Hiburan, Belanja, Jalan-jalan', () => {
      const store = createFreshStore({
        wallets: [makeWallet(10000000)],
        transactions: [
          makeTxThisMonth({ type: 'out', amount: 200000, category: 'Hiburan' }),
          makeTxThisMonth({ type: 'out', amount: 150000, category: 'Belanja' }),
          makeTxThisMonth({ type: 'out', amount: 100000, category: 'Makanan' }) // ini needs
        ]
      });

      const m = store.getCalculatedMetrics();
      expect(m.wantsSpent).toBe(350000); // 200rb + 150rb
    });

    test('[TC-313] savingsSpent menghitung Tabungan, Investasi, Dana Darurat', () => {
      const store = createFreshStore({
        wallets: [makeWallet(10000000)],
        transactions: [
          makeTxThisMonth({ type: 'out', amount: 1000000, category: 'Tabungan' }),
          makeTxThisMonth({ type: 'out', amount: 500000, category: 'Investasi' }),
          makeTxThisMonth({ type: 'out', amount: 250000, category: 'Dana Darurat' })
        ]
      });

      const m = store.getCalculatedMetrics();
      expect(m.savingsSpent).toBe(1750000);
    });

    test('[TC-314] Kategori "Lain-lain" TIDAK masuk ke needs/wants/savings', () => {
      const store = createFreshStore({
        wallets: [makeWallet(10000000)],
        transactions: [
          makeTxThisMonth({ type: 'out', amount: 999999, category: 'Lain-lain' })
        ]
      });

      const m = store.getCalculatedMetrics();
      expect(m.needsSpent).toBe(0);
      expect(m.wantsSpent).toBe(0);
      expect(m.savingsSpent).toBe(0);
    });
  });
});

// ===========================================================================
// P2: EMERGENCY RUNWAY FORMULA — DIVISION BY ZERO
// ===========================================================================

describe('Store.getCalculatedMetrics() — P2: Emergency Runway (Division-by-Zero Guard)', () => {

  describe('[ZERO GUARDS] Mencegah Infinity / NaN / Crash', () => {

    test('[TC-315] DIVISION BY ZERO: totalExpense=0 & liquid=0 -> runway "0.0" BUKAN "Infinity"', () => {
      const store = createFreshStore({
        wallets: [makeWallet(0)],    // saldo 0
        transactions: []             // tidak ada transaksi
      });

      const m = store.getCalculatedMetrics();

      // Assert — tidak boleh "Infinity" atau NaN
      expect(m.emergencyRunwayMonths).not.toBe('Infinity');
      expect(m.emergencyRunwayMonths).not.toBe('NaN');
      expect(parseFloat(m.emergencyRunwayMonths)).toBe(0);
    });

    test('[TC-316] DIVISION BY ZERO: expense=0 TAPI liquid ada -> pakai fallback (budget*0.8) sebagai denominator', () => {
      // Arrange — liquid 9jt, tidak ada pengeluaran bulan ini, budget 6jt
      const store = createFreshStore({
        wallets: [makeWallet(9000000)],
        transactions: [],  // expense = 0
        budget: { TargetTotal: 6000000 }
      });

      const m = store.getCalculatedMetrics();

      // Assert — fallback: avgMonthlyExpense = 6jt * 0.8 = 4.8jt
      //          runway = 9jt / 4.8jt = 1.875 -> "1.9"
      const runway = parseFloat(m.emergencyRunwayMonths);
      expect(runway).toBeGreaterThan(0);
      expect(runway).not.toBeNaN();
      expect(m.emergencyRunwayMonths).not.toContain('Infinity');
    });

    test('[TC-317] DIVISION BY ZERO: avgMonthlyExpense dipaksa minimum max(1,...)', () => {
      // Arrange — skenario ekstrem: tidak ada transaksi, budget default 5jt
      const store = createFreshStore({
        wallets: [],  // tidak ada wallet
        transactions: []
      });

      // Act — tidak boleh crash
      expect(() => store.getCalculatedMetrics()).not.toThrow();
      const m = store.getCalculatedMetrics();

      // Assert — emergencyRunwayMonths adalah string angka yang valid
      expect(typeof m.emergencyRunwayMonths).toBe('string');
      expect(isNaN(parseFloat(m.emergencyRunwayMonths))).toBe(false);
    });

    test('[TC-318] FORMAT: emergencyRunwayMonths selalu berformat 1 desimal (misal "9.9", "1.0")', () => {
      const store = createFreshStore({
        wallets: [makeWallet(9000000)],
        transactions: [makeTxThisMonth({ amount: 3000000 })]
      });

      const m = store.getCalculatedMetrics();

      // Assert — format ".toFixed(1)" -> "3.0" bukan "3" atau "3.00"
      expect(m.emergencyRunwayMonths).toMatch(/^\d+\.\d$/);
    });
  });

  describe('[POSITIVE] Formula Runway Benar', () => {

    test('[TC-319] Runway = liquid / avgMonthlyExpense secara akurat', () => {
      // Arrange — liquid 9jt, pengeluaran bulan ini 3jt
      const store = createFreshStore({
        wallets: [makeWallet(9000000)],
        transactions: [makeTxThisMonth({ amount: 3000000 })]
      });

      // Act
      const m = store.getCalculatedMetrics();

      // Assert — 9jt / 3jt = 3.0
      expect(m.emergencyRunwayMonths).toBe('3.0');
    });

    test('[TC-320] Runway = 0.0 ketika liquid = 0 meski ada pengeluaran', () => {
      const store = createFreshStore({
        wallets: [makeWallet(0)],
        transactions: [makeTxThisMonth({ amount: 3000000 })]
      });

      const m = store.getCalculatedMetrics();
      expect(m.emergencyRunwayMonths).toBe('0.0');
    });

    test('[TC-321] Runway sangat besar (liquid 1 miliar, expense 1jt) -> presisi tidak overflow', () => {
      const store = createFreshStore({
        wallets: [makeWallet(1_000_000_000)],
        transactions: [makeTxThisMonth({ amount: 1000000 })]
      });

      const m = store.getCalculatedMetrics();

      const runway = parseFloat(m.emergencyRunwayMonths);
      expect(runway).toBe(1000.0); // 1 miliar / 1 juta = 1000 bulan
      expect(isNaN(runway)).toBe(false);
      expect(m.emergencyRunwayMonths).not.toContain('Infinity');
    });
  });

  describe('[COMPLETE RETURN OBJECT] Semua field harus terdefinisi', () => {

    test('[TC-322] getCalculatedMetrics() HARUS mengembalikan semua 13 field yang diperlukan UI', () => {
      const store = createFreshStore({ wallets: [makeWallet(5000000)] });
      const m = store.getCalculatedMetrics();

      const requiredFields = [
        'totalIncome', 'totalExpense', 'monthlyBudgetTotal', 'budgetRemaining',
        'dailyBudgetRemaining', 'daysRemaining', 'daysInMonth', 'currentDay',
        'needsSpent', 'wantsSpent', 'savingsSpent',
        'totalLiquidAssets', 'emergencyRunwayMonths'
      ];

      requiredFields.forEach(field => {
        expect(m).toHaveProperty(field);
        expect(m[field]).not.toBeUndefined();
      });
    });

    test('[TC-323] Semua field numerik TIDAK BOLEH NaN atau Infinity', () => {
      const store = createFreshStore({
        wallets: [makeWallet(5000000)],
        transactions: [makeTxThisMonth({ amount: 250000 })]
      });

      const m = store.getCalculatedMetrics();

      const numericFields = [
        'totalIncome', 'totalExpense', 'monthlyBudgetTotal', 'budgetRemaining',
        'dailyBudgetRemaining', 'daysRemaining', 'daysInMonth', 'currentDay',
        'needsSpent', 'wantsSpent', 'savingsSpent', 'totalLiquidAssets'
      ];

      numericFields.forEach(field => {
        const val = Number(m[field]);
        expect(isNaN(val)).toBe(false);
        expect(isFinite(val)).toBe(true);
      });
    });
  });
});
