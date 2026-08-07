/**
 * FINNA.AI - GroqService (Groq Cloud LLaMA 3.3 AI Integration)
 * Version: 2.0.0
 * 
 * Features:
 * - Direct REST API integration with Groq Cloud LPU Inference (groq.com)
 * - Ultra-fast response (<300ms) for Financial Assistant Chat & NLP Parsing
 * - Secure API Key management via localStorage
 * - Automatic Fallback: Local NLP parser if Groq API key is missing or offline
 */

export class GroqService {
  constructor(store) {
    this.store = store;
    this.apiKeyKey = 'finna_groq_api_key';
    this.modelKey = 'finna_groq_model';
    
    // Default model
    this.defaultModel = 'llama-3.3-70b-versatile';
    
    this.apiKey = localStorage.getItem(this.apiKeyKey) || '';
    this.model = localStorage.getItem(this.modelKey) || this.defaultModel;
    this.baseUrl = 'https://api.groq.com/openai/v1/chat/completions';
  }

  getApiKey() {
    return this.apiKey || localStorage.getItem(this.apiKeyKey) || '';
  }

  setApiKey(key) {
    this.apiKey = (key || '').trim();
    localStorage.setItem(this.apiKeyKey, this.apiKey);
  }

  setModel(modelName) {
    this.model = modelName || this.defaultModel;
    localStorage.setItem(this.modelKey, this.model);
  }

  isConfigured() {
    return Boolean(this.getApiKey() && this.getApiKey().startsWith('gsk_'));
  }

  /**
   * Chat completion with Groq AI for Financial Advice & Assistant Answers
   */
  async chat(userPrompt, conversationHistory = [], financialContext = null) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('API Key Groq belum diisi. Masukkan Groq API Key di Pengaturan ⚙️.');
    }

    const systemPrompt = `Kamu adalah FINNA.AI, asisten keuangan pribadi & freelance yang sangat cerdas, ramah, dan to-the-point dalam Bahasa Indonesia.
Tugas utama kamu adalah memberikan saran keuangan presisi, analisis anggaran (50/30/20), dana darurat, dan tips hemat harian.
Gunakan format markdown yang rapi, emoji yang menarik, dan kalimat yang menyemangati pengguna.

${financialContext ? `[RINGKASAN KEUANGAN PENGGUNA SAAT INI]
Total Pemasukan Bulan Ini: Rp ${financialContext.totalIncome?.toLocaleString('id-ID') || 0}
Total Pengeluaran Bulan Ini: Rp ${financialContext.totalExpense?.toLocaleString('id-ID') || 0}
Sisa Skena Budget Harian: Rp ${financialContext.dailyBudget?.toLocaleString('id-ID') || 0}
Total Saldo Liquid (Kas & Bank): Rp ${financialContext.liquidTotal?.toLocaleString('id-ID') || 0}
Jumlah Target Goals: ${financialContext.goalsCount || 0}
` : ''}`;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory.slice(-6),
      { role: 'user', content: userPrompt }
    ];

    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: this.model,
        messages: messages,
        temperature: 0.7,
        max_tokens: 800
      })
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      const msg = errJson.error?.message || `HTTP ${response.status} ${response.statusText}`;
      throw new Error(`Groq API Error: ${msg}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || 'Maaf, Groq AI tidak memberikan respon.';
  }

  /**
   * Advanced Parsing using Groq AI for Natural Language Transaction Strings
   */
  async parseTransactionsWithGroq(inputText, currentScope = 'personal') {
    const apiKey = this.getApiKey();
    if (!apiKey) return null; // Fallback to local parser

    const systemPrompt = `Kamu adalah parser transaksi keuangan cerdas. Tugasmu adalah mengekstrak semua transaksi dari teks pengguna dan mengembalikannya HANYA dalam format JSON Array murni tanpa penjelasan markdown.

Format JSON yang diwajibkan:
[
  {
    "name": "Nama Transaksi (contoh: Nasi Goreng / Gaji Freelance)",
    "amount": nominal_dalam_angka_integer,
    "type": "out" (jika pengeluaran) atau "in" (jika pemasukan),
    "category": "Makanan" | "Transport" | "Kesehatan" | "Belanja" | "Tagihan" | "Otomotif" | "Gaji/Income" | "Lain-lain",
    "wallet": "Bank Jago" | "BCA" | "DANA" | "GoPay" | "OVO" | "ShopeePay" | "Mandiri" | "Cash",
    "scope": "${currentScope}"
  }
]

Aturan:
1. Nominal 150rb -> 150000, 2,5jt -> 2500000, 50k -> 50000.
2. Jika wallet tidak disebutkan, default menjadi "Cash".
3. Kembalikan HANYA JSON array Valid! Jangan sertakan format markdown atau penjelas teks.`;

    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: inputText }
          ],
          temperature: 0.1,
          max_tokens: 500
        })
      });

      if (!response.ok) return null;

      const data = await response.json();
      let rawContent = data.choices[0]?.message?.content?.trim() || '';
      
      // Clean JSON markers if present
      rawContent = rawContent.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();

      const parsed = JSON.parse(rawContent);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item, idx) => ({
          id: `groq_tx_${Date.now()}_${idx}`,
          name: item.name || 'Transaksi AI',
          amount: Math.abs(Number(item.amount)) || 0,
          type: item.type === 'in' ? 'in' : 'out',
          category: item.category || 'Lain-lain',
          wallet: item.wallet || 'Cash',
          scope: item.scope || currentScope,
          date: new Date().toISOString().split('T')[0]
        }));
      }
    } catch (err) {
      console.warn('Groq AI parsing failed, falling back to local NLP parser:', err);
    }
    return null; // Fallback to local regex parser
  }
}
