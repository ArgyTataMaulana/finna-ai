/**
 * FINNA.AI - FinnaParser (Natural Language Processing for Single & Multi-Item Transactions)
 * Version: 2.0.0
 */

export class FinnaParser {
  constructor() {
    this.walletKeywords = [
      { name: 'Bank Jago', keywords: ['jago', 'bank jago'] },
      { name: 'BCA', keywords: ['bca', 'bank bca'] },
      { name: 'DANA', keywords: ['dana'] },
      { name: 'GoPay', keywords: ['gopay', 'go-pay'] },
      { name: 'OVO', keywords: ['ovo'] },
      { name: 'ShopeePay', keywords: ['shopeepay', 'spay'] },
      { name: 'Mandiri', keywords: ['mandiri', 'bank mandiri'] },
      { name: 'Cash', keywords: ['cash', 'tunai', 'uang tunai'] }
    ];

    this.categoryKeywords = [
      { category: 'Makanan', keywords: ['makan', 'minum', 'kopi', 'nasi', 'resto', 'go-food', 'gofood', 'grabfood', 'warung', 'snack'] },
      { category: 'Transport', keywords: ['tiket', 'kereta', 'bensin', 'ojek', 'gocar', 'gojek', 'grab', 'parkir', 'tol'] },
      { category: 'Kesehatan', keywords: ['obat', 'salep', 'dokter', 'apotek', 'vitamin', 'klinik'] },
      { category: 'Otomotif', keywords: ['service', 'servis', 'bengkel', 'oli', 'cuci mobil', 'cuci motor'] },
      { category: 'Belanja', keywords: ['tokopedia', 'shopee', 'baju', 'kaos', 'sepatu', 'minimarket', 'indomaret', 'alfa'] },
      { category: 'Tagihan', keywords: ['listrik', 'air', 'wifi', 'pulsa', 'kuota', 'langganan', 'netflix', 'spotify'] },
      { category: 'Gaji/Income', keywords: ['gaji', 'freelance', 'pembayaran', 'transfer', 'dapat', 'inflow', 'proyek'] }
    ];

    this.incomeKeywords = ['dapat', 'gaji', 'inflow', 'pembayaran', 'terima', 'masuk', 'omset'];
  }

  parse(text, currentScope = 'personal') {
    if (!text || typeof text !== 'string') return [];

    // Preprocess: Convert digit suffixes ("145 ribu" -> "145000") and spoken number words ("dua puluh lima ribu" -> "25000")
    const preprocessedText = this.normalizeAmountsInText(text.trim());
    const normalizedText = preprocessedText;
    
    // Check global wallet suffix ("semuanya pakai Bank Jago" or "pakai BCA")
    let globalWallet = null;
    const globalWalletMatch = normalizedText.match(/(?:semuanya|semua)?\s*(?:pakai|via|pake|lewat|ke)\s+([a-zA-Z0-9\s-]+)$/i);
    if (globalWalletMatch) {
      globalWallet = this.detectWallet(globalWalletMatch[1]);
    }

    // Split sentence into segments by comma, 'dan', or 'lalu'
    const segments = normalizedText
      .replace(/(?:semuanya|semua)?\s*(?:pakai|via|pake|lewat|ke)\s+[a-zA-Z0-9\s-]+$/i, '')
      .split(/(?:,|\sdan\s|\slalu\s)+/i)
      .map(s => s.trim())
      .filter(s => s.length > 0);

    const parsedTransactions = [];

    for (const segment of segments) {
      const item = this.parseSegment(segment, globalWallet, currentScope);
      if (item) {
        parsedTransactions.push(item);
      }
    }

    return parsedTransactions;
  }

  parseSegment(segment, defaultWallet, currentScope) {
    // Extract nominal amount (e.g., 145rb, 145.000, 34.200, 50k, 50000)
    const amountData = this.extractAmount(segment);
    if (!amountData || amountData.amount <= 0) return null;

    const amount = amountData.amount;
    const cleanSegment = segment.replace(amountData.rawMatch, '').trim();

    // Detect Transaction Type (in vs out)
    const isIncome = this.incomeKeywords.some(kw => cleanSegment.toLowerCase().includes(kw));
    const type = isIncome ? 'in' : 'out';

    // Detect Wallet
    let wallet = defaultWallet || this.detectWallet(cleanSegment) || 'Cash';

    // Detect Category
    const category = isIncome ? 'Gaji/Income' : (this.detectCategory(cleanSegment) || 'Lain-lain');

    // Clean item name description
    let name = cleanSegment
      .replace(/(?:pakai|via|pake|lewat|ke)\s+[a-zA-Z0-9\s-]+/gi, '')
      .replace(/(?:beli|bayar|dapat)\s+/gi, '')
      .trim();

    if (!name || name.length < 2) {
      name = category !== 'Lain-lain' ? category : 'Transaksi AI';
    }
    name = name.charAt(0).toUpperCase() + name.slice(1);

    return {
      id: `tx_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name,
      amount,
      type,
      category,
      wallet,
      scope: currentScope,
      date: new Date().toISOString().split('T')[0],
      status: 'completed'
    };
  }

  parseNumericToken(numStr) {
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(numStr)) {
      return parseFloat(numStr.replace(/\./g, '').replace(',', '.'));
    }
    return parseFloat(numStr.replace(',', '.'));
  }

  extractAmount(str) {
    // Regex matches: 145rb, 145.000, 34.200, 50k, 50rb, 25000, Rp 100.000, 1.5 juta
    const regex = /(?:rp\.?\s*)?(\d+(?:[\.,]\d+)*)\s*(rb|ribu|k|jt|juta)?/i;
    const match = str.match(regex);
    if (!match) return null;

    let num = this.parseNumericToken(match[1]);
    const unit = (match[2] || '').toLowerCase();

    if (unit === 'rb' || unit === 'ribu' || unit === 'k') {
      num *= 1000;
    } else if (unit === 'jt' || unit === 'juta') {
      num *= 1000000;
    }

    return {
      amount: Math.round(num),
      rawMatch: match[0]
    };
  }

  detectWallet(text) {
    const lower = text.toLowerCase();
    for (const w of this.walletKeywords) {
      if (w.keywords.some(kw => lower.includes(kw))) {
        return w.name;
      }
    }
    return null;
  }

  detectCategory(text) {
    const lower = text.toLowerCase();
    for (const c of this.categoryKeywords) {
      if (c.keywords.some(kw => lower.includes(kw))) {
        return c.category;
      }
    }
    return null;
  }

  /**
   * Preprocesses text to convert nominal formats into clean integer digit strings.
   * Handles:
   * 1. Digit + Unit suffix: "145 ribu" -> "145000", "145rb" -> "145000", "50k" -> "50000", "1.5 juta" -> "1500000"
   * 2. Indonesian spoken words: "seratus empat puluh lima ribu" -> "145000"
   */
  normalizeAmountsInText(text) {
    if (!text) return '';
    let s = text.toLowerCase();

    // 1. Convert digit + unit combinations (e.g. "145 ribu", "145rb", "145 k", "1.5 juta", "50k")
    s = s.replace(/(\d+(?:[\.,]\d+)*)\s*(ribu|rb|k|juta|jt)\b/gi, (match, numStr, unit) => {
      let val = this.parseNumericToken(numStr);
      const u = unit.toLowerCase();
      if (u === 'ribu' || u === 'rb' || u === 'k') {
        val *= 1000;
      } else if (u === 'juta' || u === 'jt') {
        val *= 1000000;
      }
      return Math.round(val).toString();
    });

    // 2. Convert spoken Indonesian number words (e.g. "seratus empat puluh lima ribu")
    s = this.convertSpokenNumbersToDigits(s);

    return s;
  }

  /**
   * Converts Indonesian spoken number words (terbilang) into digit strings.
   * Example: "seratus empat puluh lima ribu" -> "145000"
   */
  convertSpokenNumbersToDigits(text) {
    if (!text) return '';
    let s = text.toLowerCase();

    const numberMap = {
      'nol': 0, 'satu': 1, 'dua': 2, 'tiga': 3, 'empat': 4, 'lima': 5,
      'enam': 6, 'tujuh': 7, 'delapan': 8, 'sembilan': 9, 'sepuluh': 10,
      'sebelas': 11, 'seratus': 100, 'seribu': 1000, 'sejuta': 1000000
    };

    const parsePhrase = (words) => {
      let total = 0;
      let currentGroup = 0;
      let lastUnit = 0;

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (w === 'seratus') {
          currentGroup += 100;
          lastUnit = 0;
        } else if (w === 'seribu') {
          total += 1000;
          currentGroup = 0;
          lastUnit = 0;
        } else if (w === 'sejuta') {
          total += 1000000;
          currentGroup = 0;
          lastUnit = 0;
        } else if (w === 'sepuluh' || w === 'sebelas') {
          currentGroup += numberMap[w];
          lastUnit = 0;
        } else if (w === 'belas') {
          currentGroup += (lastUnit === 0 ? 1 : lastUnit) + 10;
          lastUnit = 0;
        } else if (w === 'puluh') {
          currentGroup += (lastUnit === 0 ? 1 : lastUnit) * 10;
          lastUnit = 0;
        } else if (w === 'ratus') {
          currentGroup += (lastUnit === 0 ? 1 : lastUnit) * 100;
          lastUnit = 0;
        } else if (w === 'ribu') {
          const mult = currentGroup + lastUnit;
          total += (mult === 0 ? 1 : mult) * 1000;
          currentGroup = 0;
          lastUnit = 0;
        } else if (w === 'juta') {
          const mult = currentGroup + lastUnit;
          total += (mult === 0 ? 1 : mult) * 1000000;
          currentGroup = 0;
          lastUnit = 0;
        } else if (numberMap[w] !== undefined) {
          currentGroup += lastUnit;
          lastUnit = numberMap[w];
        }
      }
      return total + currentGroup + lastUnit;
    };

    // Regex matching sequences of Indonesian number words
    const numWordsPattern = /(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|seribu|sejuta|belas|puluh|ratus|ribu|juta)(?:\s+(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|seribu|sejuta|belas|puluh|ratus|ribu|juta))*/gi;

    s = s.replace(numWordsPattern, (match) => {
      const words = match.trim().split(/\s+/);
      const val = parsePhrase(words);
      return val > 0 ? val.toString() : match;
    });

    return s;
  }
}
