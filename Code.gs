/**
 * FINNA.AI Backend Serverless Script (Google Apps Script)
 * Version: 2.0.0
 * 
 * Features:
 * - Mutex Lock Service for zero race-condition handling on concurrent requests.
 * - Idempotency verification using transaction UUIDs.
 * - Auto-initialization of required sheets: Transaksi, Wallets, Anggaran, Aset_Hutang.
 * - Atomic transaction logging & automatic wallet balance updates.
 * - CORS-enabled JSON API for PWA integration.
 */

const SHEET_TRANSAKSI = "Transaksi";
const SHEET_WALLETS = "Wallets";
const SHEET_ANGGARAN = "Anggaran";
const SHEET_ASET_HUTANG = "Aset_Hutang";

/**
 * Main GET Endpoint - Retrieve dashboard & initial app data
 */
function doGet(e) {
  const lock = LockService.getScriptLock();
  // Wait up to 10 seconds for concurrent locks to release
  if (!lock.tryLock(10000)) {
    return createJsonResponse({ status: "error", message: "Server busy, please try again." });
  }

  try {
    ensureSheetsExist();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    const transactions = getSheetData(ss.getSheetByName(SHEET_TRANSAKSI));
    const wallets = getSheetData(ss.getSheetByName(SHEET_WALLETS));
    const budget = getSheetData(ss.getSheetByName(SHEET_ANGGARAN));
    const assets = getSheetData(ss.getSheetByName(SHEET_ASET_HUTANG));

    return createJsonResponse({
      status: "success",
      data: {
        transactions: transactions,
        wallets: wallets,
        budget: budget.length > 0 ? budget[budget.length - 1] : null,
        assets: assets
      }
    });
  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Main POST Endpoint - Atomic Transaction Write & Action Dispatcher
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return createJsonResponse({ status: "error", message: "Server busy lock timeout." });
  }

  try {
    ensureSheetsExist();
    
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    const action = payload.action;

    if (action === "add_transactions") {
      return handleAddTransactions(payload.items || []);
    } else if (action === "set_budget") {
      return handleSetBudget(payload.budgetData);
    } else if (action === "update_wallet") {
      return handleUpdateWallet(payload.walletData);
    } else if (action === "delete_transaction") {
      return handleDeleteTransaction(payload.transactionId);
    } else {
      return createJsonResponse({ status: "error", message: "Invalid action requested." });
    }
  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Handles adding one or multiple transactions atomically with Idempotency & Wallet update.
 */
function handleAddTransactions(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return createJsonResponse({ status: "error", message: "No transaction items provided." });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const txSheet = ss.getSheetByName(SHEET_TRANSAKSI);
  const walletSheet = ss.getSheetByName(SHEET_WALLETS);

  const existingData = getSheetData(txSheet);
  const existingIds = new Set(existingData.map(r => r.ID));

  const rowsToAppend = [];
  const walletAdjustments = {};

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    
    // Idempotency check: Skip if transaction ID already exists
    if (item.id && existingIds.has(item.id)) {
      continue;
    }

    const txId = item.id || "tx_" + new Date().getTime() + "_" + Math.floor(Math.random() * 1000);
    const timestamp = new Date().toISOString();
    const dateStr = item.date || new Date().toISOString().split("T")[0];
    const name = item.name || "Tanpa Nama";
    const amount = Number(item.amount) || 0;
    const type = item.type === "in" ? "in" : "out"; // 'in' or 'out'
    const category = item.category || "Lain-lain";
    const wallet = item.wallet || "Cash";
    const scope = item.scope === "work" ? "work" : "personal"; // 'personal' or 'work'
    const status = item.status || "completed";

    rowsToAppend.push([
      txId,
      timestamp,
      dateStr,
      name,
      amount,
      type,
      category,
      wallet,
      scope,
      status
    ]);

    // Calculate net change per wallet
    if (!walletAdjustments[wallet]) {
      walletAdjustments[wallet] = 0;
    }
    walletAdjustments[wallet] += (type === "in" ? amount : -amount);
  }

  if (rowsToAppend.length > 0) {
    // Append rows to Transaksi Sheet
    const startRow = txSheet.getLastRow() + 1;
    txSheet.getRange(startRow, 1, rowsToAppend.length, 10).setValues(rowsToAppend);

    // Atomic update of Wallets Sheet
    updateWalletBalances(walletSheet, walletAdjustments);
  }

  return createJsonResponse({
    status: "success",
    message: rowsToAppend.length + " transaksi berhasil disimpan.",
    savedCount: rowsToAppend.length
  });
}

/**
 * Adjusts wallet balances atomically in Wallets sheet.
 */
function updateWalletBalances(walletSheet, adjustments) {
  const data = walletSheet.getDataRange().getValues();
  if (data.length <= 1) return;

  const headers = data[0];
  const nameCol = headers.indexOf("NamaWallet");
  const currentBalCol = headers.indexOf("SaldoSaatIni");

  if (nameCol === -1 || currentBalCol === -1) return;

  for (let r = 1; r < data.length; r++) {
    const wName = data[r][nameCol];
    if (adjustments[wName] !== undefined && adjustments[wName] !== 0) {
      const currentVal = Number(data[r][currentBalCol]) || 0;
      const newVal = currentVal + adjustments[wName];
      walletSheet.getRange(r + 1, currentBalCol + 1).setValue(newVal);
    }
  }
}

/**
 * Sets or updates monthly budget targets in Anggaran Sheet.
 */
function handleSetBudget(bData) {
  if (!bData) return createJsonResponse({ status: "error", message: "Invalid budget payload." });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const bSheet = ss.getSheetByName(SHEET_ANGGARAN);
  
  const monthYear = bData.monthYear || new Date().toISOString().slice(0, 7);
  const needs = Number(bData.needs) || 0;
  const wants = Number(bData.wants) || 0;
  const savings = Number(bData.savings) || 0;
  const total = needs + wants + savings;

  bSheet.appendRow([monthYear, needs, wants, savings, total]);

  return createJsonResponse({ status: "success", message: "Anggaran berhasil diperbarui." });
}

/**
 * Ensures all required sheets and headers exist in the spreadsheet.
 */
function ensureSheetsExist() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const definitions = {
    [SHEET_TRANSAKSI]: ["ID", "Timestamp", "Tanggal", "Nama", "Nominal", "Tipe", "Kategori", "Wallet", "Scope", "Status"],
    [SHEET_WALLETS]: ["WalletID", "NamaWallet", "SaldoAwal", "SaldoSaatIni", "Tipe"],
    [SHEET_ANGGARAN]: ["BulanTahun", "BudgetKebutuhan", "BudgetKeinginan", "BudgetTabungan", "TargetTotal"],
    [SHEET_ASET_HUTANG]: ["ID", "Nama", "Tipe", "Nominal", "JatuhTempo", "Status"]
  };

  for (const sheetName in definitions) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.appendRow(definitions[sheetName]);
      // Format header row bold
      sheet.getRange(1, 1, 1, definitions[sheetName].length).setFontWeight("bold");
    }
  }

  // Populate default wallets if empty
  const wSheet = ss.getSheetByName(SHEET_WALLETS);
  if (wSheet.getLastRow() <= 1) {
    wSheet.appendRow(["w_1", "Cash", 0, 0, "Cash"]);
    wSheet.appendRow(["w_2", "Bank Jago", 0, 0, "Bank"]);
    wSheet.appendRow(["w_3", "BCA", 0, 0, "Bank"]);
    wSheet.appendRow(["w_4", "DANA", 0, 0, "E-Wallet"]);
  }
}

/**
 * Helper to convert sheet range data to array of JS objects
 */
function getSheetData(sheet) {
  if (!sheet) return [];
  const range = sheet.getDataRange();
  const values = range.getValues();
  if (values.length <= 1) return [];

  const headers = values[0];
  const result = [];

  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = row[c];
    }
    result.push(obj);
  }
  return result;
}

/**
 * Helper to generate CORS-enabled JSON Output
 */
function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
