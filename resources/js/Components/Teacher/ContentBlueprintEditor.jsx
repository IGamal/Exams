import { Layers, Plus, Scale, Trash2 } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function ContentBlueprintEditor({ value = [], onChange, topics = [], maxQuestions = 10 }) {
    const { t } = usePreferences();
    const rows = Array.isArray(value) ? value : [];

    const usedTopicIds = new Set(rows.map((r) => Number(r.topic_id)));
    const availableTopics = topics.filter((tp) => !usedTopicIds.has(Number(tp.id)));

    const totalWeight = rows.reduce((sum, r) => sum + (Number(r.weight_percent) || 0), 0);

    const addRow = () => {
        if (availableTopics.length === 0) return;
        const first = availableTopics[0];
        const remaining = Math.max(0, Math.round((100 - totalWeight) * 10) / 10);
        onChange([
            ...rows,
            {
                topic_id: first.id,
                weight_percent: rows.length === 0 ? 50 : remaining,
                min_items: '',
                max_items: '',
            },
        ]);
    };

    const updateRow = (idx, patch) => {
        onChange(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
    };

    const removeRow = (idx) => {
        onChange(rows.filter((_, i) => i !== idx));
    };

    const distributeEvenly = () => {
        if (rows.length === 0) return;
        const share = Math.floor((100 / rows.length) * 10) / 10;
        const next = rows.map((r, i) => ({
            ...r,
            weight_percent:
                i === rows.length - 1 ? Math.round((100 - share * (rows.length - 1)) * 10) / 10 : share,
        }));
        onChange(next);
    };

    const inputClass =
        'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none';

    return (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {t('blueprint.title')}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('blueprint.subtitle')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {rows.length > 0 && (
                        <>
                            <span
                                dir="ltr"
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold font-mono ${
                                    Math.abs(totalWeight - 100) < 0.5
                                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                        : totalWeight > 100
                                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                }`}
                            >
                                {Math.round(totalWeight * 10) / 10}%
                            </span>
                            <button
                                type="button"
                                onClick={distributeEvenly}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                            >
                                <Scale className="h-3 w-3" />
                                {t('blueprint.even_split')}
                            </button>
                        </>
                    )}
                    {availableTopics.length > 0 && (
                        <button
                            type="button"
                            onClick={addRow}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                        >
                            <Plus className="h-3 w-3" />
                            {t('blueprint.add_topic')}
                        </button>
                    )}
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    {t('blueprint.empty_hint')}
                </div>
            ) : (
                <div className="space-y-2">
                    <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <div className="sm:col-span-5">{t('detail.topic')}</div>
                        <div className="sm:col-span-2">{t('blueprint.weight_pct')}</div>
                        <div className="sm:col-span-2">{t('blueprint.min_items')}</div>
                        <div className="sm:col-span-2">{t('blueprint.max_items')}</div>
                        <div className="sm:col-span-1 text-end" />
                    </div>
                    {rows.map((row, idx) => {
                        const expectedTarget = Math.round(((Number(row.weight_percent) || 0) / 100) * (Number(maxQuestions) || 10) * 10) / 10;
                        return (
                            <div
                                key={`${row.topic_id}-${idx}`}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                            >
                                <div className="sm:col-span-5">
                                    <select
                                        value={row.topic_id}
                                        onChange={(e) => updateRow(idx, { topic_id: Number(e.target.value) })}
                                        className={inputClass}
                                    >
                                        {topics
                                            .filter(
                                                (tp) =>
                                                    Number(tp.id) === Number(row.topic_id) ||
                                                    !usedTopicIds.has(Number(tp.id))
                                            )
                                            .map((tp) => (
                                                <option key={tp.id} value={tp.id}>
                                                    {tp.name}
                                                </option>
                                            ))}
                                    </select>
                                </div>
                                <div className="sm:col-span-2">
                                    <div className="flex items-center gap-1" dir="ltr">
                                        <input
                                            type="number"
                                            min={0}
                                            max={100}
                                            step="1"
                                            value={row.weight_percent}
                                            onChange={(e) => updateRow(idx, { weight_percent: e.target.value })}
                                            className={inputClass}
                                        />
                                        <span className="text-[11px] font-mono text-slate-400">%</span>
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-400 mt-0.5" dir="ltr">
                                        ≈ {expectedTarget} Q
                                    </div>
                                </div>
                                <div className="sm:col-span-2">
                                    <input
                                        type="number"
                                        min={0}
                                        max={80}
                                        dir="ltr"
                                        placeholder={t('blueprint.min_items')}
                                        value={row.min_items ?? ''}
                                        onChange={(e) => updateRow(idx, { min_items: e.target.value })}
                                        className={inputClass}
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <input
                                        type="number"
                                        min={0}
                                        max={80}
                                        dir="ltr"
                                        placeholder={t('blueprint.max_items')}
                                        value={row.max_items ?? ''}
                                        onChange={(e) => updateRow(idx, { max_items: e.target.value })}
                                        className={inputClass}
                                    />
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                    <button
                                        type="button"
                                        onClick={() => removeRow(idx)}
                                        aria-label={t('teacher.delete')}
                                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
