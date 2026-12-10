import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import type { Exchange, TradeTransaction, TradingStyle, TransactionType } from '../types/domain';

export interface ColumnMapping {
  symbol: string;
  exchange?: string;
  transactionType: string;
  quantity: string;
  price: string;
  executionTime: string;
  tradeDate?: string;
  transactionRef?: string;
  brokerage?: string;
  stt?: string;
  exchangeCharges?: string;
  gst?: string;
  sebiCharges?: string;
  stampDuty?: string;
  otherCharges?: string;
  tradingStyle?: string;
}

export interface ParsedStatementSheet {
  headers: string[];
  rawRows: Record<string, string>[];
  detectedPreset: string;
  suggestedMapping: ColumnMapping;
}

export interface StatementImportRow {
  rowIndex: number;
  symbol: string;
  stockName: string;
  exchange: Exchange;
  tradingStyle: TradingStyle;
  transactionType: TransactionType;
  quantity: number;
  executionPrice: number;
  transactionTime: string;
  transactionRef: string;
  brokerage: number;
  stt: number;
  exchangeCharges: number;
  gst: number;
  sebiCharges: number;
  stampDuty: number;
  otherCharges: number;
  include: boolean;
  warnings: string[];
  errors: string[];
  isDuplicate: boolean;
}

export async function parseStatementFile(
  blob: Blob,
  fileExt: string,
): Promise<ParsedStatementSheet> {
  const ext = fileExt.toLowerCase();
  let headers: string[] = [];
  let rawRows: Record<string, string>[] = [];

  if (ext === 'csv') {
    const text = await blob.text();
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });
    headers = parsed.meta.fields ?? [];
    rawRows = parsed.data.map((row) => {
      const clean: Record<string, string> = {};
      for (const h of headers) {
        clean[h] = row[h] !== undefined && row[h] !== null ? String(row[h]).trim() : '';
      }
      return clean;
    });
  } else if (ext === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const buffer = await blob.arrayBuffer();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error('Excel file contains no worksheets.');
    }

    // Find first non-empty header row (some Indian broker XLSX files have 2-10 metadata lines at top)
    let headerRowIndex = 1;
    worksheet.eachRow((row, rowNumber) => {
      if (headers.length > 0) return;
      const values = row.values as Array<unknown>;
      const nonEmpty = values.slice(1).filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
      if (nonEmpty.length >= 3) {
        const joined = nonEmpty.map((v) => String(v).toLowerCase()).join('|');
        if (
          joined.includes('symbol') ||
          joined.includes('scrip') ||
          joined.includes('stock') ||
          joined.includes('qty') ||
          joined.includes('quantity') ||
          joined.includes('price')
        ) {
          headerRowIndex = rowNumber;
          headers = values.slice(1).map((v, idx) => {
            const s = v !== null && v !== undefined ? String(v).trim() : '';
            return s || `Column_${idx + 1}`;
          });
        }
      }
    });

    if (headers.length === 0) {
      const firstRow = worksheet.getRow(1).values as Array<unknown>;
      headers = firstRow.slice(1).map((v, idx) => String(v ?? `Column_${idx + 1}`).trim());
      headerRowIndex = 1;
    }

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRowIndex) return;
      const values = row.values as Array<unknown>;
      const obj: Record<string, string> = {};
      let hasAny = false;
      headers.forEach((h, idx) => {
        const cell = values[idx + 1];
        let str = '';
        if (cell instanceof Date) {
          str = cell.toISOString();
        } else if (cell && typeof cell === 'object' && 'text' in cell) {
          str = String((cell as { text: string }).text).trim();
        } else if (cell !== null && cell !== undefined) {
          str = String(cell).trim();
        }
        if (str) hasAny = true;
        obj[h] = str;
      });
      if (hasAny) rawRows.push(obj);
    });
  } else {
    throw new Error(`Statement data import only supports CSV and XLSX files (received .${ext}).`);
  }

  if (headers.length === 0 || rawRows.length === 0) {
    throw new Error('No tabular rows were detected in this statement file.');
  }

  const { preset, mapping } = detectBrokerMapping(headers);
  return {
    headers,
    rawRows,
    detectedPreset: preset,
    suggestedMapping: mapping,
  };
}

function findHeader(headers: string[], candidates: string[]): string {
  const normalized = headers.map((h) => ({ raw: h, norm: h.toLowerCase().replace(/[^a-z0-9]/g, '') }));
  for (const cand of candidates) {
    const cNorm = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exact = normalized.find((h) => h.norm === cNorm);
    if (exact) return exact.raw;
  }
  for (const cand of candidates) {
    const cNorm = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const partial = normalized.find((h) => h.norm.includes(cNorm));
    if (partial) return partial.raw;
  }
  return '';
}

export function detectBrokerMapping(headers: string[]): {
  preset: string;
  mapping: ColumnMapping;
} {
  const joined = headers.map((h) => h.toLowerCase()).join(' ');
  let preset = 'Generic CSV/XLSX';
  if (joined.includes('tradingsymbol') || joined.includes('order_execution_time')) {
    preset = 'Zerodha Tradebook';
  } else if (joined.includes('stock name') && joined.includes('execution date')) {
    preset = 'Groww Equity Statement';
  } else if (joined.includes('scrip') && joined.includes('buy/sell')) {
    preset = 'Angel One / Upstox Tradebook';
  }

  const mapping: ColumnMapping = {
    symbol: findHeader(headers, ['tradingsymbol', 'symbol', 'scrip', 'stock_name', 'stockname', 'security']),
    exchange: findHeader(headers, ['exchange', 'exch', 'market']),
    transactionType: findHeader(headers, ['trade_type', 'transaction_type', 'buy_sell', 'buysell', 'type', 'side']),
    quantity: findHeader(headers, ['quantity', 'qty', 'filled_qty', 'shares']),
    price: findHeader(headers, ['price', 'execution_price', 'trade_price', 'avg_price', 'rate']),
    executionTime: findHeader(headers, [
      'order_execution_time',
      'execution_time',
      'transaction_time',
      'trade_date',
      'date',
      'time',
    ]),
    tradeDate: findHeader(headers, ['trade_date', 'date']),
    transactionRef: findHeader(headers, ['trade_id', 'order_id', 'transaction_ref', 'ref', 'trade_no']),
    brokerage: findHeader(headers, ['brokerage', 'brok']),
    stt: findHeader(headers, ['stt', 'securities_transaction_tax']),
    exchangeCharges: findHeader(headers, ['exchange_charges', 'exchange_txn', 'txn_charges']),
    gst: findHeader(headers, ['gst', 'igst', 'cgst_sgst']),
    sebiCharges: findHeader(headers, ['sebi_charges', 'sebi']),
    stampDuty: findHeader(headers, ['stamp_duty', 'stamp']),
    otherCharges: findHeader(headers, ['other_charges', 'dp_charges']),
    tradingStyle: findHeader(headers, ['product', 'trading_style', 'segment']),
  };

  return { preset, mapping };
}

function parseNumberSafe(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDateTimeToISO(val: string | undefined, fallbackDate?: string): string {
  const raw = (val || fallbackDate || '').trim();
  if (!raw) return '';
  // Try standard ISO or JS Date
  const direct = new Date(raw);
  if (!Number.isNaN(direct.getTime())) {
    return direct.toISOString();
  }
  // Try DD-MM-YYYY or DD/MM/YYYY with optional time
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(raw);
  if (m) {
    const [, dd, mm, yyyy, hh = '09', min = '30', ss = '00'] = m;
    const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${hh.padStart(2, '0')}:${min}:${ss}+05:30`;
    const dt = new Date(iso);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  return '';
}

export function buildStatementImportPreview(
  rawRows: Record<string, string>[],
  mapping: ColumnMapping,
  existingTransactions: TradeTransaction[],
  defaultExchange: Exchange = 'NSE',
  defaultStyle: TradingStyle = 'SWING',
): StatementImportRow[] {
  const existingRefs = new Set(
    existingTransactions
      .map((t) => t.transaction_ref?.trim().toUpperCase())
      .filter((r): r is string => Boolean(r)),
  );

  return rawRows.map((row, idx) => {
    const warnings: string[] = [];
    const errors: string[] = [];

    const rawSymbol = (row[mapping.symbol] ?? '').toUpperCase().trim();
    const symbol = rawSymbol.replace(/-EQ$/i, '').replace(/\.NS$|\.BO$/i, '');

    const rawExchange = (mapping.exchange ? row[mapping.exchange] : '')?.toUpperCase() ?? '';
    const exchange: Exchange = rawExchange.includes('BSE')
      ? 'BSE'
      : rawExchange.includes('NSE')
        ? 'NSE'
        : defaultExchange;

    const rawType = (row[mapping.transactionType] ?? '').toUpperCase().trim();
    let transactionType: TransactionType = 'BUY';
    if (rawType === 'B' || rawType === 'BUY') {
      transactionType = 'BUY';
    } else if (rawType === 'S' || rawType === 'SELL') {
      transactionType = 'SELL';
    } else {
      errors.push(`Invalid transaction type "${rawType || 'empty'}" (expected BUY/SELL).`);
    }

    const quantity = Math.round(parseNumberSafe(row[mapping.quantity]));
    if (!quantity || quantity <= 0) {
      errors.push('Quantity must be greater than 0.');
    }

    const executionPrice = parseNumberSafe(row[mapping.price]);
    if (!executionPrice || executionPrice <= 0) {
      errors.push('Execution price must be greater than 0.');
    }

    const isoTime = parseDateTimeToISO(
      row[mapping.executionTime],
      mapping.tradeDate ? row[mapping.tradeDate] : undefined,
    );
    if (!isoTime) {
      errors.push('Could not parse execution date/time.');
    }

    const rawStyle = (mapping.tradingStyle ? row[mapping.tradingStyle] : '')?.toUpperCase() ?? '';
    let tradingStyle: TradingStyle = defaultStyle;
    if (rawStyle.includes('MIS') || rawStyle.includes('INTRA')) {
      tradingStyle = 'INTRADAY';
    } else if (rawStyle.includes('CNC') || rawStyle.includes('DELIVERY')) {
      tradingStyle = 'SWING';
    }

    const transactionRef = (mapping.transactionRef ? row[mapping.transactionRef] : '').trim();

    if (!symbol) errors.push('Stock symbol is missing.');

    // Duplicate detection by transactionRef OR exact (symbol, exchange, type, qty, price, same date)
    let isDuplicate = false;
    if (transactionRef && existingRefs.has(transactionRef.toUpperCase())) {
      isDuplicate = true;
      warnings.push(`Duplicate transaction reference "${transactionRef}" already exists in ledger.`);
    } else if (symbol && isoTime && quantity > 0 && executionPrice > 0) {
      const datePrefix = isoTime.slice(0, 10);
      const fuzzyMatch = existingTransactions.some(
        (t) =>
          t.symbol.toUpperCase() === symbol &&
          t.exchange === exchange &&
          t.transaction_type === transactionType &&
          t.quantity === quantity &&
          Math.abs(t.execution_price - executionPrice) < 0.01 &&
          t.transaction_time.slice(0, 10) === datePrefix,
      );
      if (fuzzyMatch) {
        isDuplicate = true;
        warnings.push('Possible duplicate: matching symbol, date, type, qty, and price found in ledger.');
      }
    }

    return {
      rowIndex: idx + 1,
      symbol,
      stockName: symbol,
      exchange,
      tradingStyle,
      transactionType,
      quantity,
      executionPrice,
      transactionTime: isoTime,
      transactionRef,
      brokerage: parseNumberSafe(mapping.brokerage ? row[mapping.brokerage] : ''),
      stt: parseNumberSafe(mapping.stt ? row[mapping.stt] : ''),
      exchangeCharges: parseNumberSafe(mapping.exchangeCharges ? row[mapping.exchangeCharges] : ''),
      gst: parseNumberSafe(mapping.gst ? row[mapping.gst] : ''),
      sebiCharges: parseNumberSafe(mapping.sebiCharges ? row[mapping.sebiCharges] : ''),
      stampDuty: parseNumberSafe(mapping.stampDuty ? row[mapping.stampDuty] : ''),
      otherCharges: parseNumberSafe(mapping.otherCharges ? row[mapping.otherCharges] : ''),
      include: errors.length === 0 && !isDuplicate,
      warnings,
      errors,
      isDuplicate,
    };
  });
}
