import { Brain, Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';
import { COMMON_MISTAKES, EMOTION_OPTIONS } from '../constants/market';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useTradingData } from '../hooks/useTradingData';
import { formatDateIST, formatINR, toISTDateKey } from '../lib/formatters';
import { deleteJournalEntry, upsertJournalEntry } from '../services/journalService';
import type { DailyJournalEntry } from '../types/domain';

export function PsychologyPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { journalEntries, computedTrades, refreshAll } = useTradingData();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DailyJournalEntry | null>(null);
  const [deleting, setDeleting] = useState<DailyJournalEntry | null>(null);

  // Form state
  const [journalDate, setJournalDate] = useState(toISTDateKey());
  const [tradeId, setTradeId] = useState('');
  const [preMarketView, setPreMarketView] = useState('');
  const [entryReasoning, setEntryReasoning] = useState('');
  const [emotionBefore, setEmotionBefore] = useState('Calm & Focused');
  const [confidenceLevel, setConfidenceLevel] = useState('7');
  const [followedPlan, setFollowedPlan] = useState(true);
  const [emotionAfter, setEmotionAfter] = useState('Calm & Focused');
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [disciplineScore, setDisciplineScore] = useState('8');
  const [dailyReflection, setDailyReflection] = useState('');
  const [saving, setSaving] = useState(false);

  const tradeMap = useMemo(
    () => new Map(computedTrades.map((ct) => [ct.trade.id, ct])),
    [computedTrades],
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return journalEntries;
    return journalEntries.filter((j) =>
      [
        j.journal_date,
        j.pre_market_view,
        j.entry_reasoning,
        j.emotion_before,
        j.emotion_after,
        j.lessons_learned,
        j.daily_reflection,
        ...j.mistakes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [journalEntries, search]);

  // Analytical observations (strictly factual correlations)
  const mistakeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of journalEntries) {
      for (const m of j.mistakes) {
        counts.set(m, (counts.get(m) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [journalEntries]);

  const outsidePlanEntries = useMemo(
    () => journalEntries.filter((j) => !j.followed_plan),
    [journalEntries],
  );

  const emotionCorrelation = useMemo(() => {
    const map = new Map<string, { count: number; linkedTrades: number; totalNetPnl: number }>();
    for (const j of journalEntries) {
      const em = j.emotion_before || 'Unspecified';
      const cur = map.get(em) ?? { count: 0, linkedTrades: 0, totalNetPnl: 0 };
      cur.count += 1;
      if (j.trade_id && tradeMap.has(j.trade_id)) {
        cur.linkedTrades += 1;
        cur.totalNetPnl += tradeMap.get(j.trade_id)!.netRealizedPnl;
      }
      map.set(em, cur);
    }
    return Array.from(map.entries()).map(([emotion, stats]) => ({ emotion, ...stats }));
  }, [journalEntries, tradeMap]);

  const disciplineTrend = useMemo(
    () =>
      [...journalEntries]
        .filter((j) => j.discipline_score !== null)
        .sort((a, b) => a.journal_date.localeCompare(b.journal_date))
        .map((j) => ({ date: j.journal_date, score: j.discipline_score })),
    [journalEntries],
  );

  const avgDiscipline = useMemo(() => {
    const scored = journalEntries.filter((j) => j.discipline_score !== null);
    if (scored.length === 0) return null;
    return (
      scored.reduce((s, j) => s + (j.discipline_score ?? 0), 0) / scored.length
    ).toFixed(1);
  }, [journalEntries]);

  const openModal = (entry?: DailyJournalEntry) => {
    if (entry) {
      setEditing(entry);
      setJournalDate(entry.journal_date);
      setTradeId(entry.trade_id ?? '');
      setPreMarketView(entry.pre_market_view ?? '');
      setEntryReasoning(entry.entry_reasoning ?? '');
      setEmotionBefore(entry.emotion_before ?? 'Calm & Focused');
      setConfidenceLevel(entry.confidence_level ? String(entry.confidence_level) : '7');
      setFollowedPlan(entry.followed_plan);
      setEmotionAfter(entry.emotion_after ?? 'Calm & Focused');
      setMistakes(entry.mistakes ?? []);
      setLessonsLearned(entry.lessons_learned ?? '');
      setDisciplineScore(entry.discipline_score ? String(entry.discipline_score) : '8');
      setDailyReflection(entry.daily_reflection ?? '');
    } else {
      setEditing(null);
      setJournalDate(toISTDateKey());
      setTradeId('');
      setPreMarketView('');
      setEntryReasoning('');
      setEmotionBefore('Calm & Focused');
      setConfidenceLevel('7');
      setFollowedPlan(true);
      setEmotionAfter('Calm & Focused');
      setMistakes([]);
      setLessonsLearned('');
      setDisciplineScore('8');
      setDailyReflection('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSaving(true);
    try {
      await upsertJournalEntry(
        user.id,
        {
          journal_date: journalDate,
          trade_id: tradeId || null,
          pre_market_view: preMarketView.trim() || null,
          entry_reasoning: entryReasoning.trim() || null,
          emotion_before: emotionBefore || null,
          confidence_level: confidenceLevel ? Number(confidenceLevel) : null,
          followed_plan: followedPlan,
          emotion_after: emotionAfter || null,
          mistakes,
          lessons_learned: lessonsLearned.trim() || null,
          discipline_score: disciplineScore ? Number(disciplineScore) : null,
          daily_reflection: dailyReflection.trim() || null,
        },
        editing?.id,
      );
      showToast(editing ? 'Entry updated' : 'Journal entry saved', 'success');
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      showToast('Save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Trading Psychology & Discipline Journal</h2>
          <p>
            Record mindset, rule adherence, mistakes, and analytical behavior observations (not
            clinical diagnoses).
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openModal()}>
          <Plus size={16} /> New Psychology Entry
        </button>
      </div>

      <div className="kpi-grid">
        <StatCard label="Total Entries" value={String(journalEntries.length)} />
        <StatCard
          label="Avg Discipline Score"
          value={avgDiscipline ? `${avgDiscipline} / 10` : '—'}
        />
        <StatCard
          label="Outside-Plan Entries"
          value={String(outsidePlanEntries.length)}
          tone={outsidePlanEntries.length > 0 ? 'warning' : 'profit'}
        />
        <StatCard
          label="Most Frequent Mistake"
          value={mistakeCounts[0] ? `${mistakeCounts[0][0]} (${mistakeCounts[0][1]})` : 'None'}
        />
      </div>

      {/* Analytical Reports */}
      <div className="grid-2" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="card-header"><h3>Discipline Score Trend</h3></div>
          <div className="card-body">
            {disciplineTrend.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                Log discipline scores to see trends over time.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={210}>
                <LineChart data={disciplineTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="date" stroke="var(--chart-axis)" fontSize={11} />
                  <YAxis domain={[1, 10]} stroke="var(--chart-axis)" fontSize={11} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="var(--accent-primary)" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>Emotional State vs Linked Trade Performance</h3></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pre-Trade Emotion</th>
                  <th className="num">Entries</th>
                  <th className="num">Linked Trades</th>
                  <th className="num">Net P&L</th>
                </tr>
              </thead>
              <tbody>
                {emotionCorrelation.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No observations recorded yet.
                    </td>
                  </tr>
                ) : (
                  emotionCorrelation.map((row) => (
                    <tr key={row.emotion}>
                      <td>{row.emotion}</td>
                      <td className="num">{row.count}</td>
                      <td className="num">{row.linkedTrades}</td>
                      <td className={`num ${row.totalNetPnl >= 0 ? 'text-profit' : 'text-loss'}`}>
                        {formatINR(row.totalNetPnl, true)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Searchable Journal History */}
      <div className="card">
        <div className="table-toolbar">
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Journal History</h3>
          <div style={{ position: 'relative', minWidth: 240 }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="Search notes, mistakes, lessons..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="card-body">
          {filteredEntries.length === 0 ? (
            <EmptyState
              icon={<Brain size={22} />}
              title="No psychology journal entries"
              description="Document your pre-trade view, emotions, discipline, and lessons learned."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredEntries.map((j) => {
                const linked = j.trade_id ? tradeMap.get(j.trade_id) : null;
                return (
                  <div
                    key={j.id}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{formatDateIST(j.journal_date)}</strong>
                        {linked && (
                          <span className="badge badge-info">
                            {linked.trade.trade_code} ({linked.trade.symbol})
                          </span>
                        )}
                        <span className={`badge ${j.followed_plan ? 'badge-profit' : 'badge-loss'}`}>
                          {j.followed_plan ? 'Followed Plan' : 'Outside Plan'}
                        </span>
                        <span className="badge badge-neutral">
                          Discipline: {j.discipline_score ?? '—'}/10
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn-icon" onClick={() => openModal(j)}>
                          <Edit2 size={14} />
                        </button>
                        <button type="button" className="btn-icon" onClick={() => setDeleting(j)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'grid', gap: 4 }}>
                      <div>
                        <strong>Before:</strong> {j.emotion_before || '—'} (Confidence{' '}
                        {j.confidence_level ?? '—'}/10) · <strong>After:</strong>{' '}
                        {j.emotion_after || '—'}
                      </div>
                      {j.pre_market_view && <div><strong>Pre-market:</strong> {j.pre_market_view}</div>}
                      {j.lessons_learned && <div><strong>Lessons:</strong> {j.lessons_learned}</div>}
                      {j.daily_reflection && <div><strong>Reflection:</strong> {j.daily_reflection}</div>}
                      {j.mistakes.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
                          {j.mistakes.map((m) => (
                            <span key={m} className="badge badge-warning">
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Psychology Entry' : 'New Psychology Entry'}
        size="xl"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="psych-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Entry'}
            </button>
          </>
        }
      >
        <form id="psych-form" onSubmit={(e) => void handleSave(e)}>
          <div className="form-grid-3" style={{ marginBottom: 12 }}>
            <div className="field">
              <label>Date *</label>
              <input
                type="date"
                className="input"
                required
                value={journalDate}
                onChange={(e) => setJournalDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Related Trade (Optional)</label>
              <select className="select" value={tradeId} onChange={(e) => setTradeId(e.target.value)}>
                <option value="">General Daily Entry</option>
                {computedTrades.map((ct) => (
                  <option key={ct.trade.id} value={ct.trade.id}>
                    {ct.trade.trade_code} — {ct.trade.symbol} ({ct.trade.trade_date})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Followed Trading Plan?</label>
              <select
                className="select"
                value={followedPlan ? 'YES' : 'NO'}
                onChange={(e) => setFollowedPlan(e.target.value === 'YES')}
              >
                <option value="YES">Yes — Followed Plan</option>
                <option value="NO">No — Deviated from Plan</option>
              </select>
            </div>

            <div className="field">
              <label>Emotion Before Entry</label>
              <select className="select" value={emotionBefore} onChange={(e) => setEmotionBefore(e.target.value)}>
                {EMOTION_OPTIONS.map((em) => (
                  <option key={em} value={em}>{em}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Confidence (1–10)</label>
              <input
                type="number"
                min="1"
                max="10"
                className="input"
                value={confidenceLevel}
                onChange={(e) => setConfidenceLevel(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Discipline Score (1–10)</label>
              <input
                type="number"
                min="1"
                max="10"
                className="input"
                value={disciplineScore}
                onChange={(e) => setDisciplineScore(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Emotion After Exit</label>
              <select className="select" value={emotionAfter} onChange={(e) => setEmotionAfter(e.target.value)}>
                {EMOTION_OPTIONS.map((em) => (
                  <option key={em} value={em}>{em}</option>
                ))}
              </select>
            </div>

            <div className="field full-span">
              <label>Mistakes Observed</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {COMMON_MISTAKES.map((m) => {
                  const active = mistakes.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() =>
                        setMistakes((prev) =>
                          prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
                        )
                      }
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field full-span">
              <label>Pre-Trade Market View</label>
              <textarea className="textarea" value={preMarketView} onChange={(e) => setPreMarketView(e.target.value)} />
            </div>
            <div className="field full-span">
              <label>Entry Reasoning</label>
              <textarea className="textarea" value={entryReasoning} onChange={(e) => setEntryReasoning(e.target.value)} />
            </div>
            <div className="field full-span">
              <label>Lessons Learned</label>
              <textarea className="textarea" value={lessonsLearned} onChange={(e) => setLessonsLearned(e.target.value)} />
            </div>
            <div className="field full-span">
              <label>Daily Reflection</label>
              <textarea className="textarea" value={dailyReflection} onChange={(e) => setDailyReflection(e.target.value)} />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Psychology Entry"
        message="Delete this journal entry permanently?"
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (!user?.id || !deleting) return;
          await deleteJournalEntry(user.id, deleting.id);
          setDeleting(null);
          showToast('Entry deleted', 'success');
          await refreshAll();
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
