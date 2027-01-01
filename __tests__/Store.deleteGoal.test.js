/**
 * ============================================================================
 * FINNA.AI - Test Suite: Store.deleteGoal() + Wallet Refund Logic
 * Framework : Jest
 * Engineer  : SDET / Tech Lead - FINNA.AI Fintech
 * ============================================================================
 *
 * RISK LEVEL  : P0 - Critical
 * COVERAGE    : Positive | Negative | Edge Cases | Financial Math
 *
 * AREAS UNDER TEST:
 *   1. Wallet saldo bertambah tepat sebesar CurrentAmount goal yang dihapus.
 *   2. Goal terhapus dari state.goals setelah dipanggil.
 *   3. Transaksi refund (tipe 'in') terekam di state.transactions.
 *   4. Tidak terjadi double-refund jika dipanggil dua kali (idempotency).
 *   5. Hapus goal dengan CurrentAmount = 0 tidak mengubah saldo wallet.
 *   6. Hapus goal dengan ID tidak dikenal mengembalikan undefined (safe).
 *   7. Refund fallback ke wallet pertama jika refundWalletName tidak ditemukan.
 *   8. Edge: CurrentAmount = float tidak kehilangan desimal.
 *   9. Large amount (1 Miliar) tetap presisi.
 *  10. Negative CurrentAmount (data corrupt) tidak mengurangi saldo wallet.
 *  11. Concurrency: 3 deleteGoal() berurutan tidak corrupt total saldo.
 *  12. Audit trail transaksi refund harus sesuai format.
 * ============================================================================
 */

import { jest } from '@jest/globals';

// Mock localStorage agar Store tidak crash di lingkungan Node.js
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
// HELPERS: Factory functions untuk membuat fixture data yang bersih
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

function makeWallet({ id = 'w_1', name = 'Bank Jago', balance = 5000000, type = 'Bank' } = {}) {
  return { WalletID: id, NamaWallet: name, SaldoSaatIni: balance, Tipe: type };
}

function makeGoal({ id = 'g_1', title = 'Macbook M3', target = 25000000, current = 12500000, deadline = '2026-12-31' } = {}) {
  return { GoalID: id, Title: title, TargetAmount: target, CurrentAmount: current, Deadline: deadline };
}

// ===========================================================================
// TEST SUITE UTAMA
// ===========================================================================

describe('Store.deleteGoal() — P0 Critical: Wallet Refund Financial Logic', () => {

  // =========================================================================
  // KATEGORI 1: POSITIVE TEST CASES
  // =========================================================================
  describe('[POSITIVE] Skenario Normal yang Harus Berhasil', () => {

    test('[TC-001] Saldo wallet HARUS bertambah tepat sebesar CurrentAmount goal', () => {
      const wallet = makeWallet({ balance: 3000000 });
      const goal   = makeGoal({ current: 12500000 });
      const store  = createFreshStore({ wallets: [wallet], goals: [goal] });
      const before = wallet.SaldoSaatIni; // 3.000.000

      store.deleteGoal('g_1', 'Bank Jago');

      const after = store.state.wallets.find(w => w.NamaWallet === 'Bank Jago')?.SaldoSaatIni;
      expect(after).toBe(before + 12500000); // 15.500.000
    });

    test('[TC-002] Goal HARUS terhapus dari state.goals setelah deleteGoal()', () => {
      const store = createFreshStore({
        wallets: [makeWallet()],
        goals: [
          makeGoal({ id: 'g_1' }),
          makeGoal({ id: 'g_2', title: 'Japan Trip', current: 6000000 })
        ]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      expect(store.state.goals).toHaveLength(1);
      expect(store.state.goals[0].GoalID).toBe('g_2');
    });

    test('[TC-003] Transaksi refund tipe "in" HARUS terekam di state.transactions', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: 12500000 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      const refundTx = store.state.transactions[0];
      expect(refundTx).toBeDefined();
      expect(refundTx.Tipe).toBe('in');
      expect(refundTx.type).toBe('in');
      expect(refundTx.Nominal).toBe(12500000);
      expect(refundTx.amount).toBe(12500000);
      expect(refundTx.Wallet).toBe('Bank Jago');
    });

    test('[TC-004] Return value HARUS berisi { goal, refundAmount, targetWalletName }', () => {
      const store = createFreshStore({
        wallets: [makeWallet()],
        goals: [makeGoal({ current: 6000000 })]
      });

      const result = store.deleteGoal('g_1', 'Bank Jago');

      expect(result).toMatchObject({ refundAmount: 6000000, targetWalletName: 'Bank Jago' });
      expect(result.goal.GoalID).toBe('g_1');
    });

    test('[TC-005] saveWallets/saveGoals/saveTransactions/notify() HARUS dipanggil sekali', () => {
      const store = createFreshStore({
        wallets: [makeWallet()],
        goals: [makeGoal({ current: 5000000 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      expect(store.saveWallets).toHaveBeenCalledTimes(1);
      expect(store.saveGoals).toHaveBeenCalledTimes(1);
      expect(store.saveTransactions).toHaveBeenCalledTimes(1);
      expect(store.notify).toHaveBeenCalledTimes(1);
    });
  });

  // =========================================================================
  // KATEGORI 2: NEGATIVE TEST CASES
  // =========================================================================
  describe('[NEGATIVE] Skenario Error yang Harus Ditangani Aman', () => {

    test('[TC-006] ID tidak dikenal HARUS kembalikan undefined tanpa mutasi state', () => {
      const store = createFreshStore({
        wallets: [makeWallet()],
        goals: [makeGoal()]
      });

      const result = store.deleteGoal('g_TIDAK_ADA', 'Bank Jago');

      expect(result).toBeUndefined();
      expect(store.state.goals).toHaveLength(1);
      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
    });

    test('[TC-007] CurrentAmount = 0 TIDAK BOLEH menambah saldo wallet atau membuat tx refund', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: 0 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
      expect(store.state.transactions).toHaveLength(0);
    });

    test('[TC-008] state.wallets KOSONG TIDAK BOLEH crash', () => {
      const store = createFreshStore({
        wallets: [],
        goals: [makeGoal({ current: 10000000 })]
      });

      expect(() => store.deleteGoal('g_1')).not.toThrow();
    });

    test('[TC-009] GoalID null/undefined HARUS kembalikan undefined dengan aman', () => {
      const store = createFreshStore({
        wallets: [makeWallet()],
        goals: [makeGoal()]
      });

      expect(store.deleteGoal(null)).toBeUndefined();
      expect(store.deleteGoal(undefined)).toBeUndefined();
      expect(store.state.goals).toHaveLength(1);
    });
  });

  // =========================================================================
  // KATEGORI 3: EDGE CASES FINANSIAL
  // =========================================================================
  describe('[EDGE CASES] Kasus Ekstrem Finansial', () => {

    test('[TC-010] REFUND FALLBACK: Wallet tidak dikenal -> fallback ke wallets[0]', () => {
      const wallet1 = makeWallet({ id: 'w_1', name: 'Cash', balance: 100000 });
      const wallet2 = makeWallet({ id: 'w_2', name: 'Bank BCA', balance: 2000000 });
      const store   = createFreshStore({
        wallets: [wallet1, wallet2],
        goals: [makeGoal({ current: 500000 })]
      });

      store.deleteGoal('g_1', 'Wallet Tidak Dikenal');

      // Refund masuk ke wallets[0] = Cash
      expect(store.state.wallets[0].SaldoSaatIni).toBe(100000 + 500000);
      expect(store.state.wallets[1].SaldoSaatIni).toBe(2000000); // tidak berubah
    });

    test('[TC-011] DOUBLE REFUND PREVENTION: Panggil dua kali -> saldo hanya bertambah sekali', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 1000000 })],
        goals: [makeGoal({ current: 500000 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');
      store.deleteGoal('g_1', 'Bank Jago'); // panggilan ke-2 harus no-op

      // Saldo hanya +500.000, bukan +1.000.000
      expect(store.state.wallets[0].SaldoSaatIni).toBe(1000000 + 500000);
      expect(store.state.goals).toHaveLength(0);
    });

    test('[TC-012] FLOAT PRECISION: CurrentAmount = 12500.50 tidak kehilangan nilai desimal', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 0 })],
        goals: [makeGoal({ current: 12500.50 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      expect(store.state.wallets[0].SaldoSaatIni).toBeCloseTo(12500.50, 2);
    });

    test('[TC-013] LARGE AMOUNT: Rp 1 Miliar tetap presisi tanpa integer overflow', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 0 })],
        goals: [makeGoal({ current: 1_000_000_000 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      expect(store.state.wallets[0].SaldoSaatIni).toBe(1_000_000_000);
      expect(store.state.transactions[0].Nominal).toBe(1_000_000_000);
    });

    test('[TC-014] CORRUPT DATA: CurrentAmount negatif -> saldo wallet TIDAK berubah', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 5000000 })],
        goals: [makeGoal({ current: -99999 })] // data korup dari localStorage
      });

      store.deleteGoal('g_1', 'Bank Jago');

      expect(store.state.wallets[0].SaldoSaatIni).toBe(5000000);
    });

    test('[TC-015] SEQUENTIAL CONCURRENT: 3 deleteGoal berurutan -> total saldo akumulasi benar', () => {
      const store = createFreshStore({
        wallets: [makeWallet({ balance: 0 })],
        goals: [
          makeGoal({ id: 'g_1', current: 1000000 }),
          makeGoal({ id: 'g_2', current: 2000000 }),
          makeGoal({ id: 'g_3', current: 3000000 })
        ]
      });

      store.deleteGoal('g_1', 'Bank Jago');
      store.deleteGoal('g_2', 'Bank Jago');
      store.deleteGoal('g_3', 'Bank Jago');

      expect(store.state.wallets[0].SaldoSaatIni).toBe(6_000_000);
      expect(store.state.goals).toHaveLength(0);
      expect(store.state.transactions).toHaveLength(3);
    });

    test('[TC-016] AUDIT TRAIL: Nama, Kategori, Scope, Status, Tanggal tx refund sesuai format', () => {
      const store = createFreshStore({
        wallets: [makeWallet()],
        goals: [makeGoal({ title: 'Macbook M3 Pro', current: 12500000 })]
      });

      store.deleteGoal('g_1', 'Bank Jago');

      const tx = store.state.transactions[0];
      expect(tx.Nama).toBe('Pengembalian Tabungan: Macbook M3 Pro');
      expect(tx.name).toBe('Pengembalian Tabungan: Macbook M3 Pro');
      expect(tx.Kategori).toBe('Tabungan');
      expect(tx.Scope).toBe('personal');
      expect(tx.Status).toBe('completed');
      expect(tx.Tanggal).toMatch(/^\d{4}-\d{2}-\d{2}$/); // format YYYY-MM-DD
    });
  });

});
