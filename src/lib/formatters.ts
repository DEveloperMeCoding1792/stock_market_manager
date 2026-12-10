import type { DateRangeFilterValue, DateRangePreset } from '../types/domain';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 2,
});

const indianNumberFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatINR(value: number | null | undefined, showSign = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const absFormatted = inrFormatter.format(Math.abs(value));
  if (value < 0) return `-${absFormatted}`;
  if (showSign && value > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function formatINRCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return inrCompactFormatter.format(value);
}

export function formatIndianNumber(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatPct(value: number | null | undefined, decimals = 2, showSign = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = showSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

/**
 * Formats ISO date or timestamp in IST (Asia/Kolkata).
 */
export function formatDateIST(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeIST(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Returns YYYY-MM-DD in IST timezone.
 */
export function toISTDateKey(input: string | Date = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Returns Indian Financial Year label (e.g. "FY 2026-27") for a YYYY-MM-DD date.
 */
export function getIndianFinancialYear(dateStr: string, fyStartMonth = 4): string {
  const [yStr, mStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return 'FY Unknown';
  const fyStartYear = month >= fyStartMonth ? year : year - 1;
  const nextShort = String((fyStartYear + 1) % 100).padStart(2, '0');
  return `FY ${fyStartYear}-${nextShort}`;
}

export function getDateRangeForPreset(
  preset: DateRangePreset,
  referenceDate: Date = new Date(),
  fyStartMonth = 4,
): DateRangeFilterValue {
  const todayStr = toISTDateKey(referenceDate);
  const [y, m, d] = todayStr.split('-').map(Number);

  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (yr: number, mo: number, dy: number) => `${yr}-${pad(mo)}-${pad(dy)}`;

  switch (preset) {
    case 'TODAY':
      return { preset, startDate: todayStr, endDate: todayStr };
    case 'THIS_WEEK': {
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayOfWeek = dt.getUTCDay(); // 0 Sun..6 Sat
      const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const mon = new Date(dt);
      mon.setUTCDate(dt.getUTCDate() + diffToMon);
      return {
        preset,
        startDate: mon.toISOString().slice(0, 10),
        endDate: todayStr,
      };
    }
    case 'THIS_MONTH':
      return { preset, startDate: fmt(y, m, 1), endDate: todayStr };
    case 'LAST_MONTH': {
      const prevMonth = m === 1 ? 12 : m - 1;
      const prevYear = m === 1 ? y - 1 : y;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      return {
        preset,
        startDate: fmt(prevYear, prevMonth, 1),
        endDate: fmt(prevYear, prevMonth, lastDay),
      };
    }
    case 'CURRENT_FY': {
      const startYear = m >= fyStartMonth ? y : y - 1;
      const endYear = startYear + 1;
      const endMonth = fyStartMonth === 1 ? 12 : fyStartMonth - 1;
      const endDay = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
      return {
        preset,
        startDate: fmt(startYear, fyStartMonth, 1),
        endDate: fmt(endYear, endMonth, endDay),
      };
    }
    case 'PREVIOUS_FY': {
      const currentStartYear = m >= fyStartMonth ? y : y - 1;
      const startYear = currentStartYear - 1;
      const endYear = startYear + 1;
      const endMonth = fyStartMonth === 1 ? 12 : fyStartMonth - 1;
      const endDay = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
      return {
        preset,
        startDate: fmt(startYear, fyStartMonth, 1),
        endDate: fmt(endYear, endMonth, endDay),
      };
    }
    case 'CALENDAR_YEAR':
      return { preset, startDate: fmt(y, 1, 1), endDate: fmt(y, 12, 31) };
    case 'ALL_TIME':
      return { preset, startDate: '2000-01-01', endDate: '2099-12-31' };
    case 'CUSTOM':
    default:
      return { preset: 'CUSTOM', startDate: fmt(y, m, 1), endDate: todayStr };
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export { indianNumberFormatter };
