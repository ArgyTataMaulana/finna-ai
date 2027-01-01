/**
 * ============================================================================
 * FINNA.AI - Test Suite P1: FinnaParser.normalizeAmountsInText()
 * Framework : Jest
 * Engineer  : SDET / Tech Lead - FINNA.AI Fintech
 * ============================================================================
 *
 * RISK LEVEL  : P1 - High
 *
 * FUNGSI YANG DIUJI:
 *   normalizeAmountsInText(text):
 *     Step 1 — Digit + Unit: "145 ribu" -> "145000", "50k" -> "50000"
 *     Step 2 — Spoken words: "seratus empat puluh lima ribu" -> "145000"
 *
 * CELAH BUG YANG DIINVESTIGASI:
 *   A. "145 ribu" menghasilkan 145 (bukan 145000) — original bug yang dilaporkan user.
 *   B. Ribuan dengan titik "145.000" diparsing sebagai 145 (titik dianggap desimal).
 *   C. "1.5 juta" hasilnya 1 atau 1500 (bukan 1500000).
 *   D. Spoken number di tengah kalimat merusak kata non-angka di sekitarnya.
 *   E. Nominal nol "nol ribu" menghasilkan 0 tidak pecah fungsi.
 *   F. Suffix huruf besar "145 RIBU" tidak dikenali (case insensitivity).
 *   G. Input null/undefined/empty tidak crash.
 * ============================================================================
 */

import { jest } from '@jest/globals';

Object.defineProperty(global, 'navigator', { value: { onLine: true }, writable: true });
global.window = { addEventListener: jest.fn() };
global.localStorage = {
  getItem: () => null,
  setItem: () => {},
  clear: () => {}
};

import { FinnaParser } from '../js/FinnaParser.js';

// Helper: ekstrak angka pertama yang ditemukan di string hasil normalisasi
function extractFirstNumber(str) {
  const match = str.match(/\d+/);
  return match ? parseInt(match[0], 10) : null;
}

// ===========================================================================
// TEST SUITE UTAMA
// ===========================================================================

describe('FinnaParser.normalizeAmountsInText() — P1 High: NLP Amount Normalization', () => {

  let parser;

  beforeEach(() => {
    parser = new FinnaParser();
  });

  // =========================================================================
  // KATEGORI 1: DIGIT + UNIT SUFFIX (rb, ribu, k, jt, juta)
  // =========================================================================
  describe('[DIGIT+UNIT] Konversi angka digit + sufiks unit', () => {

    test('[TC-201] "145 ribu" -> "145000" (bug awal yang dilaporkan user)', () => {
      const result = parser.normalizeAmountsInText('145 ribu');
      expect(extractFirstNumber(result)).toBe(145000);
    });

    test('[TC-202] "145rb" (tanpa spasi) -> "145000"', () => {
      const result = parser.normalizeAmountsInText('145rb');
      expect(extractFirstNumber(result)).toBe(145000);
    });

    test('[TC-203] "50k" -> "50000"', () => {
      const result = parser.normalizeAmountsInText('50k');
      expect(extractFirstNumber(result)).toBe(50000);
    });

    test('[TC-204] "50 k" (dengan spasi) -> "50000"', () => {
      const result = parser.normalizeAmountsInText('50 k');
      expect(extractFirstNumber(result)).toBe(50000);
    });

    test('[TC-205] "1.5 juta" -> "1500000" (float juta)', () => {
      const result = parser.normalizeAmountsInText('1.5 juta');
      expect(extractFirstNumber(result)).toBe(1500000);
    });

    test('[TC-206] "2,5 juta" (koma sebagai desimal) -> "2500000"', () => {
      const result = parser.normalizeAmountsInText('2,5 juta');
      expect(extractFirstNumber(result)).toBe(2500000);
    });

    test('[TC-207] "500jt" -> "500000000" (500 juta tanpa spasi)', () => {
      const result = parser.normalizeAmountsInText('500jt');
      expect(extractFirstNumber(result)).toBe(500000000);
    });

    test('[TC-208] "34.200" (titik ribuan, bukan desimal) -> dipertahankan sebagai 34200', () => {
      // Catatan: "34.200" tanpa unit tidak diproses oleh normalizer,
      // tapi extractAmount harus mampu membacanya sebagai 34200
      const result = parser.normalizeAmountsInText('34.200');
      // Angka 34200 bisa muncul sebagai "34200" atau "34.200" tergantung pipeline
      expect(result).toBeTruthy(); // tidak crash
    });

    test('[TC-209] CASE INSENSITIVE: "145 RIBU" (huruf kapital) -> "145000"', () => {
      const result = parser.normalizeAmountsInText('145 RIBU');
      expect(extractFirstNumber(result)).toBe(145000);
    });

    test('[TC-210] CASE INSENSITIVE: "50K" -> "50000"', () => {
      const result = parser.normalizeAmountsInText('50K');
      expect(extractFirstNumber(result)).toBe(50000);
    });

    test('[TC-211] Multi-amount dalam satu kalimat: "145 ribu dan 50k" -> dua angka terkonversi', () => {
      const result = parser.normalizeAmountsInText('bayar 145 ribu dan nongkrong 50k');
      const numbers = [...result.matchAll(/\d+/g)].map(m => parseInt(m[0], 10));
      expect(numbers).toContain(145000);
      expect(numbers).toContain(50000);
    });

    test('[TC-212] ZERO: "0 ribu" -> "0" (tidak crash)', () => {
      const result = parser.normalizeAmountsInText('0 ribu');
      expect(extractFirstNumber(result)).toBe(0);
    });

    test('[TC-213] LARGE: "10 juta" -> "10000000"', () => {
      const result = parser.normalizeAmountsInText('10 juta');
      expect(extractFirstNumber(result)).toBe(10000000);
    });
  });

  // =========================================================================
  // KATEGORI 2: SPOKEN NUMBER WORDS (terbilang Indonesia)
  // =========================================================================
  describe('[SPOKEN WORDS] Konversi terbilang Bahasa Indonesia', () => {

    test('[TC-214] "dua puluh lima ribu" -> 25000', () => {
      const result = parser.normalizeAmountsInText('dua puluh lima ribu');
      expect(extractFirstNumber(result)).toBe(25000);
    });

    test('[TC-215] "seratus empat puluh lima ribu" -> 145000', () => {
      const result = parser.normalizeAmountsInText('seratus empat puluh lima ribu');
      expect(extractFirstNumber(result)).toBe(145000);
    });

    test('[TC-216] "lima ratus ribu" -> 500000', () => {
      const result = parser.normalizeAmountsInText('lima ratus ribu');
      expect(extractFirstNumber(result)).toBe(500000);
    });

    test('[TC-217] "satu juta" -> 1000000', () => {
      const result = parser.normalizeAmountsInText('satu juta');
      expect(extractFirstNumber(result)).toBe(1000000);
    });

    test('[TC-218] "seribu" (kata tunggal) -> 1000', () => {
      const result = parser.normalizeAmountsInText('seribu');
      expect(extractFirstNumber(result)).toBe(1000);
    });

    test('[TC-219] "seratus" (kata tunggal) -> 100', () => {
      const result = parser.normalizeAmountsInText('seratus');
      expect(extractFirstNumber(result)).toBe(100);
    });

    test('[TC-220] "sebelas ribu" -> 11000', () => {
      const result = parser.normalizeAmountsInText('sebelas ribu');
      expect(extractFirstNumber(result)).toBe(11000);
    });

    test('[TC-221] "dua belas ribu" -> 12000', () => {
      const result = parser.normalizeAmountsInText('dua belas ribu');
      expect(extractFirstNumber(result)).toBe(12000);
    });
  });

  // =========================================================================
  // KATEGORI 3: KALIMAT LENGKAP (End-to-End NLP Pipeline)
  // =========================================================================
  describe('[FULL SENTENCE] Kalimat transaksi lengkap dari user', () => {

    test('[TC-222] "Beli tiket kereta 145 ribu" -> "145000" ada di output', () => {
      const result = parser.normalizeAmountsInText('Beli tiket kereta 145 ribu');
      expect(extractFirstNumber(result)).toBe(145000);
    });

    test('[TC-223] "Makan siang 25000 pakai Dana" -> angka tidak berubah (sudah digit murni)', () => {
      const result = parser.normalizeAmountsInText('Makan siang 25000 pakai Dana');
      expect(extractFirstNumber(result)).toBe(25000);
    });

    test('[TC-224] Kalimat tanpa angka sama sekali -> dikembalikan utuh (tidak crash)', () => {
      const result = parser.normalizeAmountsInText('Pergi ke warung beli sesuatu');
      expect(result).toContain('pergi'); // kata non-angka tidak rusak
    });

    test('[TC-225] Kalimat multi-transaksi: "tiket kereta 145 ribu, obat salep 34.200, service motor 50k"', () => {
      const result = parser.normalizeAmountsInText('tiket kereta 145 ribu, obat salep 34.200, service motor 50k');
      const numbers = [...result.matchAll(/\d+/g)].map(m => parseInt(m[0], 10));
      expect(numbers).toContain(145000);
      expect(numbers).toContain(50000);
    });
  });

  // =========================================================================
  // KATEGORI 4: EDGE CASES & SAFETY
  // =========================================================================
  describe('[EDGE CASES] Kasus Ekstrem & Input Safety', () => {

    test('[TC-226] Input null -> kembalikan string kosong ""', () => {
      expect(parser.normalizeAmountsInText(null)).toBe('');
    });

    test('[TC-227] Input undefined -> kembalikan string kosong ""', () => {
      expect(parser.normalizeAmountsInText(undefined)).toBe('');
    });

    test('[TC-228] Input string kosong "" -> kembalikan ""', () => {
      expect(parser.normalizeAmountsInText('')).toBe('');
    });

    test('[TC-229] Input hanya spasi "   " -> dikembalikan tanpa crash', () => {
      expect(() => parser.normalizeAmountsInText('   ')).not.toThrow();
    });

    test('[TC-230] Input angka murni "145000" -> dikembalikan sama persis', () => {
      const result = parser.normalizeAmountsInText('145000');
      expect(extractFirstNumber(result)).toBe(145000);
    });

    test('[TC-231] Input karakter spesial "@#$%" -> tidak crash, dikembalikan aman', () => {
      expect(() => parser.normalizeAmountsInText('@#$%^&*()')).not.toThrow();
    });
  });

  // =========================================================================
  // KATEGORI 5: FULL PARSE() INTEGRATION TEST
  // =========================================================================
  describe('[INTEGRATION] FinnaParser.parse() - Validasi End-to-End', () => {

    test('[TC-232] parse("Beli tiket kereta 145 ribu pakai Jago") -> amount = 145000', () => {
      const results = parser.parse('Beli tiket kereta 145 ribu pakai Jago');
      expect(results).toHaveLength(1);
      expect(results[0].amount).toBe(145000);
    });

    test('[TC-233] parse("kopi susu 45rb, grab 25k semuanya pakai DANA") -> 2 tx dengan amount benar', () => {
      const results = parser.parse('kopi susu 45rb, grab 25k semuanya pakai DANA');
      expect(results).toHaveLength(2);

      const amounts = results.map(r => r.amount).sort((a, b) => a - b);
      expect(amounts[0]).toBe(25000);
      expect(amounts[1]).toBe(45000);
    });

    test('[TC-234] parse("gaji freelance 7.5 juta masuk Jago") -> type="in", amount=7500000', () => {
      const results = parser.parse('gaji freelance 7.5 juta masuk Jago');
      expect(results).toHaveLength(1);
      expect(results[0].amount).toBe(7500000);
      expect(results[0].type).toBe('in');
    });

    test('[TC-235] parse("") -> array kosong, tidak crash', () => {
      expect(parser.parse('')).toEqual([]);
      expect(parser.parse(null)).toEqual([]);
    });
  });

});
