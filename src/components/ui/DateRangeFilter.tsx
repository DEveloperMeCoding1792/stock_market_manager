import { getDateRangeForPreset } from '../../lib/formatters';
import type { DateRangeFilterValue, DateRangePreset } from '../../types/domain';

interface DateRangeFilterProps {
  value: DateRangeFilterValue;
  onChange: (next: DateRangeFilterValue) => void;
  fyStartMonth?: number;
}

const PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'ALL_TIME', label: 'All Time' },
  { value: 'TODAY', label: 'Today' },
  { value: 'THIS_WEEK', label: 'This Week' },
  { value: 'THIS_MONTH', label: 'This Month' },
  { value: 'LAST_MONTH', label: 'Last Month' },
  { value: 'CURRENT_FY', label: 'Current FY' },
  { value: 'PREVIOUS_FY', label: 'Previous FY' },
  { value: 'CALENDAR_YEAR', label: 'Calendar Year' },
  { value: 'CUSTOM', label: 'Custom Range' },
];

export function DateRangeFilter({ value, onChange, fyStartMonth = 4 }: DateRangeFilterProps) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <select
        className="select"
        style={{ width: 'auto', minWidth: 150 }}
        aria-label="Date range preset"
        value={value.preset}
        onChange={(e) => {
          const preset = e.target.value as DateRangePreset;
          if (preset === 'CUSTOM') {
            onChange({ ...value, preset: 'CUSTOM' });
          } else {
            onChange(getDateRangeForPreset(preset, new Date(), fyStartMonth));
          }
        }}
      >
        {PRESETS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>

      {value.preset === 'CUSTOM' && (
        <>
          <input
            type="date"
            className="input"
            style={{ width: 'auto' }}
            aria-label="Start date"
            value={value.startDate}
            onChange={(e) => onChange({ ...value, startDate: e.target.value })}
          />
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>to</span>
          <input
            type="date"
            className="input"
            style={{ width: 'auto' }}
            aria-label="End date"
            value={value.endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
          />
        </>
      )}
    </div>
  );
}
