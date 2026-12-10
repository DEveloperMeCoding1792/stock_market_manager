import { FileDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { getDateRangeForPreset } from '../lib/formatters';
import {
  buildReportData,
  exportReportFile,
  REPORT_DEFINITIONS,
  type ExportFormat,
  type ReportType,
} from '../services/reportExportService';
import type { DateRangeFilterValue } from '../types/domain';

export function ReportsPage() {
  const { showToast } = useToast();
  const { computedTrades, strategies, journalEntries, userSettings } = useTradingData();

  const fyStartMonth = userSettings?.fy_start_month ?? 4;
  const [dateFilter, setDateFilter] = useState<DateRangeFilterValue>(() =>
    getDateRangeForPreset('ALL_TIME', new Date(), fyStartMonth),
  );
  const [selectedReport, setSelectedReport] = useState<ReportType>('PNL');

  const filteredTrades = useMemo(
    () =>
      computedTrades.filter(
        (ct) =>
          ct.trade.trade_date >= dateFilter.startDate &&
          ct.trade.trade_date <= dateFilter.endDate,
      ),
    [computedTrades, dateFilter],
  );

  const filteredJournal = useMemo(
    () =>
      journalEntries.filter(
        (j) =>
          j.journal_date >= dateFilter.startDate && j.journal_date <= dateFilter.endDate,
      ),
    [journalEntries, dateFilter],
  );

  const reportData = useMemo(
    () =>
      buildReportData(
        selectedReport,
        filteredTrades,
        strategies,
        filteredJournal,
        `Range: ${dateFilter.startDate} to ${dateFilter.endDate}`,
        fyStartMonth,
      ),
    [selectedReport, filteredTrades, strategies, filteredJournal, dateFilter, fyStartMonth],
  );

  const handleExport = async (format: ExportFormat) => {
    const fileBase = `equityledger-${selectedReport.toLowerCase()}-${dateFilter.startDate}`;
    await exportReportFile(reportData, format, fileBase);
    showToast(`Downloaded ${format} report`, 'success', reportData.title);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Reports & Exports</h2>
          <p>
            Download reconciled trading reports in CSV, Excel (XLSX), or PDF formats.
          </p>
        </div>
        <div className="page-actions">
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} fyStartMonth={fyStartMonth} />
        </div>
      </div>

      <div className="grid-3" style={{ marginBottom: 18 }}>
        {REPORT_DEFINITIONS.map((def) => {
          const active = selectedReport === def.type;
          return (
            <button
              key={def.type}
              type="button"
              onClick={() => setSelectedReport(def.type)}
              className="card"
              style={{
                textAlign: 'left',
                padding: 14,
                cursor: 'pointer',
                borderColor: active ? 'var(--accent-primary)' : undefined,
                background: active ? 'var(--accent-soft)' : undefined,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                {def.title}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                {def.description}
              </div>
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h3>{reportData.title}</h3>
            <div className="card-subtitle">
              {reportData.subtitle} · {reportData.rows.length} row(s)
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExport('CSV')}>
              <FileDown size={14} /> Export CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExport('XLSX')}>
              <FileDown size={14} /> Export XLSX
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleExport('PDF')}>
              <FileDown size={14} /> Export PDF
            </button>
          </div>
        </div>

        {reportData.summaryPairs && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 18,
              padding: '10px 18px',
              background: 'var(--bg-elevated)',
              borderBottom: '1px solid var(--border-subtle)',
              fontSize: '0.82rem',
            }}
          >
            {reportData.summaryPairs.map((pair) => (
              <div key={pair.label}>
                <span style={{ color: 'var(--text-muted)' }}>{pair.label}: </span>
                <strong className="mono">{pair.value}</strong>
              </div>
            ))}
          </div>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.headers.length} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No records match the selected date filter.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx}>{cell === '' ? '—' : String(cell)}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
