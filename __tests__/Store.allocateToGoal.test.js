/**
 * ============================================================================
 * FINNA.AI - Test Suite: Store.allocateToGoal() + Wallet Balance Deduction
 * Framework : Jest
 * Engineer  : SDET / Tech Lead - FINNA.AI Fintech
 * ============================================================================
 *
 * RISK LEVEL  : P0 - Critical
 *
 * CELAH BUG YANG DIINVESTIGASI:
 *   A. Saldo wallet terpotong LEBIH dari yang seharusnya (overdeduction).
 *   B. Goal CurrentAmount bertambah TANPA saldo wallet terpotong (gratis).
 *   C. Saldo wallet bisa menjadi NEGATIF jika guard tidak berfungsi.
 *   D. Memanggil dengan amount = 0 / string / null tidak boleh mutasi apapun.
 *   E. Race condition: 2 alokasi bersamaan bisa membuat saldo menjadi negatif.
 *   F. Transaksi tipe 'out' tidak terekam (uang hilang tanpa jejak).
 *   G. Alokasi melebihi TargetAmount (overfund: CurrentAmount > TargetAmount).
 *
 * MATEMATIKA FINANSIAL:
 *   WalletSaldoSetelah = WalletSaldoSebelum - amount
 *   GoalCurrentSetelah = GoalCurrentSebelum + amount
 *   Invariant HARUS terpenuhi: WalletSaldoSetelah >= 0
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

function createFreshStore({ wallets = [], goals = [], transactions = [] } = {}) {
  localStorageMock.clear();
  const store = new Store();
  store.state.wallets = wallets;
  store.state.goals = goals;
  store.state.transactions = transactions;
  store.saveWallets = jest.fn();
  store.saveGoals = jest.fn();
  store.saveTransactions = jest.fn();
  store.notify = jest.fn();
  return store;
}

function makeWallet({ id = 'w_1', name = 'Bank Jago', balance = 5000000 } = {}) {
  return { WalletID: id, NamaWallet: name, SaldoSaatIni: balance, Tipe: 'Bank' };
}

function makeGoal({ id = 'g_1', title = 'Macbook M3', target = 25000000, current = 0 } = {}) {
  return { GoalID: id, Title: title, TargetAmount: target, CurrentAmount: current, Deadline: '2026-12-31' };
}

// ===========================================================================
// TEST SUITE UTAMA
// ===========================================================================

describe('Store.allocateToGoal() — P0 Critical: Wallet Deduction + Goal Accumulation', () => {

  // =========================================================================
  // KATEGORI 1: POSITIVE TEST CASES
  // =========================================================================
  describe('[POSITIVE] Skenario Normal yang Harus Berhasil', () => {

    test('[TC-101] Saldo wallet HARUS berkurang TEPAT sebesar amount yang dialokasikan', () => {
      // Arrange
      const wallet = makeWallet({ balance: 5000000 });
      const goal   = makeGoal({ current: 0 });
      const store  = createFreshStore({ wallets: [wallet], goals: [goal] });

      // Act
      store.allocateToGoal('g_1', 1000000, 'Bank Jago');

      // Assert — Invariant: 5.000.000 - 1.000.000 = 4.000.000
      expect(store.state.wallets[0].SaldoSaatIni).toBe(4000000);
    });

    test('[TC-102] Goal CurrentAmount HARUS bertambah TEPAT sebesar amount', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: 2000000 })]
      });

      // Act
      store.allocateToGoal('g_1', 1000000, 'Bank Jago');

      // Assert: 2.000.000 + 1.000.000 = 3.000.000
      expect(store.state.goals[0].CurrentAmount).toBe(3000000);
    });

    test('[TC-103] Transaksi tipe "out" HARUS terekam dengan field yang benar', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ title: 'Japan Trip' })]
      });

      // Act
      store.allocateToGoal('g_1', 750000, 'Bank Jago');

      // Assert audit trail
      const tx = store.state.transactions[0];
      expect(tx).toBeDefined();
      expect(tx.Tipe).toBe('out');
      expect(tx.Nominal).toBe(750000);
      expect(tx.Kategori).toBe('Tabungan');
      expect(tx.Wallet).toBe('Bank Jago');
      expect(tx.Nama).toBe('Tabungan: Japan Trip');
      expect(tx.Tanggal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test('[TC-104] Return value HARUS menyertakan goal terbaru dan effectiveAmount', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: 0 })]
      });

      // Act
      const result = store.allocateToGoal('g_1', 500000, 'Bank Jago');

      // Assert — return menyertakan object goal dengan CurrentAmount terbaru dan metadata alokasi
      expect(result).toBeDefined();
      expect(result.goal).toBeDefined();
      expect(result.goal.CurrentAmount).toBe(500000);
      expect(result.goal.GoalID).toBe('g_1');
      expect(result.effectiveAmount).toBe(500000);
      expect(result.wasCapped).toBe(false);
    });

    test('[TC-105] Alokasi TEPAT SAMA dengan saldo wallet (semua uang dihabiskan)', () => {
      // Arrange — saldo 2jt, alokasi tepat 2jt
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 2000000 })],
        goals: [makeGoal({ current: 0 })]
      });

      // Act
      store.allocateToGoal('g_1', 2000000, 'Bank Jago');

      // Assert — saldo tepat Rp 0, tidak negatif
      expect(store.state.wallets[0].SaldoSaatIni).toBe(0);
      expect(store.state.goals[0].CurrentAmount).toBe(2000000);
    });

    test('[TC-106] saveGoals/saveWallets/saveTransactions/notify() dipanggil sekali', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal()]
      });

      // Act
      store.allocateToGoal('g_1', 100000, 'Bank Jago');

      // Assert side-effects
      expect(store.saveGoals).toHaveBeenCalledTimes(1);
      expect(store.saveWallets).toHaveBeenCalledTimes(1);
      expect(store.saveTransactions).toHaveBeenCalledTimes(1);
      expect(store.notify).toHaveBeenCalledTimes(1);
    });
  });

  // =========================================================================
  // KATEGORI 2: NEGATIVE TEST CASES
  // =========================================================================
  describe('[NEGATIVE] Skenario Error yang Harus Ditangani Aman', () => {

    test('[TC-107] GUARD SALDO: Alokasi MELEBIHI saldo HARUS throw Error', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 100000 })],    // Saldo hanya 100rb
        goals: [makeGoal()]
      });

      // Act + Assert — harus lempar error, TIDAK boleh diam-diam memotong saldo
      expect(() => store.allocateToGoal('g_1', 999999, 'Bank Jago')).toThrow();
    });

    test('[TC-108] GUARD SALDO: Setelah throw, saldo wallet TIDAK BOLEH berubah (rollback)', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 100000 })],
        goals: [makeGoal()]
      });

      // Act — diabaikan errornya intentional
      try { store.allocateToGoal('g_1', 999999, 'Bank Jago'); } catch {}

      // Assert — saldo harus tetap seperti semula (tidak ada partial mutation)
      expect(store.state.wallets[0].SaldoSaatIni).toBe(100000);
      expect(store.state.goals[0].CurrentAmount).toBe(0);
    });

    test('[TC-109] amount = 0 TIDAK BOLEH mutasi apapun, return undefined', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: 1000000 })]
      });

      // Act
      const result = store.allocateToGoal('g_1', 0, 'Bank Jago');

      // Assert — tidak ada perubahan
      expect(result).toBeUndefined();
      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
      expect(store.state.goals[0].CurrentAmount).toBe(1000000);
      expect(store.state.transactions).toHaveLength(0);
    });

    test('[TC-110] amount = string "abc" (NaN) TIDAK BOLEH mutasi apapun', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal()]
      });

      // Act
      const result = store.allocateToGoal('g_1', 'abc', 'Bank Jago');

      // Assert
      expect(result).toBeUndefined();
      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
    });

    test('[TC-111] amount = null / undefined TIDAK BOLEH mutasi apapun', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal()]
      });

      // Act
      store.allocateToGoal('g_1', null, 'Bank Jago');
      store.allocateToGoal('g_1', undefined, 'Bank Jago');

      // Assert
      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
      expect(store.state.goals[0].CurrentAmount).toBe(0);
    });

    test('[TC-112] goalId tidak dikenal HARUS return undefined tanpa mutasi wallet', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal()]
      });

      // Act
      const result = store.allocateToGoal('g_TIDAK_ADA', 1000000, 'Bank Jago');

      // Assert
      expect(result).toBeUndefined();
      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
    });

    test('[TC-113] walletName tidak dikenal HARUS return undefined tanpa mutasi goal', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ name: 'Bank Jago' })],
        goals: [makeGoal({ current: 0 })]
      });

      // Act
      const result = store.allocateToGoal('g_1', 1000000, 'Wallet Tidak Ada');

      // Assert
      expect(result).toBeUndefined();
      expect(store.state.goals[0].CurrentAmount).toBe(0);
    });
  });

  // =========================================================================
  // KATEGORI 3: EDGE CASES FINANSIAL
  // =========================================================================
  describe('[EDGE CASES] Kasus Ekstrem Finansial', () => {

    test('[TC-114] ATOMIC INVARIANT: wallet berkurang DAN goal bertambah harus SIMETRIS', () => {
      // Arrange
      const walletBefore = 10000000;
      const goalBefore   = 5000000;
      const allocAmount  = 2500000;

      const store = createFreshStore({
        wallets: [makeWallet({ balance: walletBefore })],
        goals: [makeGoal({ current: goalBefore })]
      });

      // Act
      store.allocateToGoal('g_1', allocAmount, 'Bank Jago');

      // Assert — ATOMIC: delta wallet = -amount, delta goal = +amount
      const walletAfter = store.state.wallets[0].SaldoSaatIni;
      const goalAfter   = store.state.goals[0].CurrentAmount;

      const deltaWallet = walletBefore - walletAfter; // harus = allocAmount
      const deltaGoal   = goalAfter - goalBefore;     // harus = allocAmount

      expect(deltaWallet).toBe(allocAmount);
      expect(deltaGoal).toBe(allocAmount);
      expect(deltaWallet).toBe(deltaGoal); // SIMMETRI FINANSIAL
    });

    test('[TC-115] OVERFUND GUARD: Alokasi melebihi TargetAmount harus dibatasi ke sisa kapasitas', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 50000000 })],
        goals: [makeGoal({ target: 25000000, current: 24000000 })]
      });

      // Act — alokasi 5jt padahal target hanya sisa 1jt
      const result = store.allocateToGoal('g_1', 5000000, 'Bank Jago');

      // Assert — CurrentAmount dibatasi tepat di TargetAmount dan wallet hanya dipotong sebesar sisa kapasitas
      expect(store.state.goals[0].CurrentAmount).toBe(25000000);
      expect(store.state.wallets[0].SaldoSaatIni).toBe(49000000);
      expect(result.effectiveAmount).toBe(1000000);
      expect(result.wasCapped).toBe(true);
      expect(result.isCompleted).toBe(true);
    });

    test('[TC-116] FLOAT PRECISION: amount = 50000.75 harus terpotong presisi dari saldo', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 100000 })],
        goals: [makeGoal({ current: 0 })]
      });

      // Act
      store.allocateToGoal('g_1', 50000.75, 'Bank Jago');

      // Assert
      expect(store.state.wallets[0].SaldoSaatIni).toBeCloseTo(49999.25, 2);
      expect(store.state.goals[0].CurrentAmount).toBeCloseTo(50000.75, 2);
    });

    test('[TC-117] SEQUENTIAL RACE: 3 alokasi berurutan dari 1 wallet tidak corrupt saldo', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 9000000 })],
        goals: [makeGoal({ current: 0 })]
      });

      // Act — 3 alokasi masing-masing 1jt
      store.allocateToGoal('g_1', 1000000, 'Bank Jago');
      store.allocateToGoal('g_1', 1000000, 'Bank Jago');
      store.allocateToGoal('g_1', 1000000, 'Bank Jago');

      // Assert
      expect(store.state.wallets[0].SaldoSaatIni).toBe(6000000); // 9jt - 3jt
      expect(store.state.goals[0].CurrentAmount).toBe(3000000);  // 0 + 3jt
      expect(store.state.transactions).toHaveLength(3);           // 3 tx tercatat
    });

    test('[TC-118] amount = negatif TIDAK BOLEH MENAMBAH saldo wallet', () => {
      // Arrange — simulasi manipulasi input dari sisi user
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: 0 })]
      });

      // Act
      const result = store.allocateToGoal('g_1', -1000000, 'Bank Jago');

      // Assert — numAmount = Number(-1000000) = -1000000 yang < 0, blok `numAmount > 0` aktif
      expect(result).toBeUndefined(); // tidak diproses
      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
    });

    test('[TC-119] amount = Rp 1 Miliar TETAP PRESISI tanpa integer overflow', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 2_000_000_000 })],
        goals: [makeGoal({ current: 0, target: 5_000_000_000 })]
      });

      // Act
      store.allocateToGoal('g_1', 1_000_000_000, 'Bank Jago');

      // Assert
      expect(store.state.wallets[0].SaldoSaatIni).toBe(1_000_000_000);
      expect(store.state.goals[0].CurrentAmount).toBe(1_000_000_000);
    });

    test('[TC-120] SALDO = 0: Alokasi berapapun ke wallet kosong HARUS throw', () => {
      // Arrange
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 0 })],
        goals: [makeGoal()]
      });

      // Act + Assert
      expect(() => store.allocateToGoal('g_1', 1, 'Bank Jago')).toThrow();
      expect(store.state.wallets[0].SaldoSaatIni).toBe(0); // tidak berubah
    });
  });

});
