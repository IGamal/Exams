import { Link, router } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    ExternalLink,
    FilePenLine,
    Loader2,
    Save,
    Search,
    Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { getCsrfHeaders } from '../../utils/csrf';
import RichTextRenderer from '../RichTextRenderer';

function EssayGradingItemCard({ item }) {
    const { t, locale } = usePreferences();
    const maxPts = Number(item.max_points ?? 10);
    const passThreshold = Number(item.question?.pass_threshold_percent ?? 60);

    const [points, setPoints] = useState(
        item.awarded_points !== null && item.awarded_points !== undefined
            ? String(item.awarded_points)
            : ''
    );
    const [feedback, setFeedback] = useState(item.grader_feedback ?? '');
    const [aiLoading, setAiLoading] = useState(false);
    const [aiProvider, setAiProvider] = useState(null);
    const [aiError, setAiError] = useState('');
    const [saving, setSaving] = useState(false);
    const [showSample, setShowSample] = useState(false);

    const wordCount = useMemo(() => {
        const clean = String(item.student_answer || '').trim();
        return clean ? clean.split(/\s+/).length : 0;
    }, [item.student_answer]);

    const numericPts = points === '' ? null : Number(points);
    const pctPreview = numericPts !== null && !Number.isNaN(numericPts) && maxPts > 0
        ? Math.round((numericPts / maxPts) * 100)
        : null;
    const willPass = pctPreview !== null ? pctPreview >= passThreshold : null;

    const handleAiSuggest = async () => {
        if (aiLoading) return;
        setAiLoading(true);
        setAiError('');
        try {
            const res = await fetch(`/studio/grading/${item.id}/ai-suggest`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: getCsrfHeaders(),
                body: JSON.stringify({ language: locale }),
            });
            if (!res.ok) {
                setAiError(t('grading.ai_suggest_failed'));
                return;
            }
            const payload = await res.json();
            if (payload.suggested_points !== undefined) {
                setPoints(String(payload.suggested_points));
            }
            if (payload.feedback) {
                setFeedback(payload.feedback);
            }
            setAiProvider(payload.provider || 'local_rubric_evaluator');
        } catch {
            setAiError(t('grading.ai_suggest_failed'));
        } finally {
            setAiLoading(false);
        }
    };

    const handleSave = (e) => {
        e.preventDefault();
        if (saving || points === '') return;
        setSaving(true);
        router.patch(
            `/studio/grading/${item.id}`,
            {
                awarded_points: Number(points),
                grader_feedback: feedback,
            },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            }
        );
    };

    const isPending = item.grading_status === 'pending';

    return (
        <div
            className={`rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 ${
                isPending
                    ? 'border-amber-200 dark:border-amber-800/60'
                    : 'border-slate-200 dark:border-slate-800'
            }`}
        >
            {/* Header Row */}
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                isPending
                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                    : item.is_correct
                                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            }`}
                        >
                            {isPending ? (
                                <Clock className="h-3 w-3" />
                            ) : (
                                <CheckCircle2 className="h-3 w-3" />
                            )}
                            {isPending ? t('grading.status_pending') : t('grading.status_graded')}
                        </span>

                        {item.exam_title && (
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                {item.exam_title}
                            </span>
                        )}

                        {item.question?.topic && (
                            <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                                style={{
                                    backgroundColor: `${item.question.topic.color}20`,
                                    color: item.question.topic.color,
                                }}
                            >
                                {item.question.topic.name}
                            </span>
                        )}
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {item.student?.name}
                        </span>
                        <span>({item.student?.email})</span>
                        <span>•</span>
                        <span>{t('grading.word_count', { count: wordCount })}</span>
                    </div>
                </div>

                <Link
                    href={`/attempts/${item.attempt_id}/results`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 shrink-0"
                >
                    <span>{t('grading.view_attempt')}</span>
                    <ExternalLink className="h-3 w-3" />
                </Link>
            </div>

            {/* Question Stem */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {t('grading.prompt_label')}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                    <RichTextRenderer text={item.question?.stem || ''} />
                </div>

                {item.question?.rubric && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
                        <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                            {t('qtype.essay_rubric_label')} ({maxPts} {t('grading.pts')} · {t('grading.pass_at', { pct: passThreshold })})
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                            {item.question.rubric}
                        </div>
                    </div>
                )}

                {item.question?.sample_answer && (
                    <div className="pt-1">
                        <button
                            type="button"
                            onClick={() => setShowSample((s) => !s)}
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                            {showSample ? t('grading.hide_sample') : t('grading.show_sample')}
                        </button>
                        {showSample && (
                            <div className="mt-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                                {item.question.sample_answer}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Student Essay Submission */}
            <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-900/60 bg-indigo-50/30 dark:bg-indigo-950/20 p-4 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {t('grading.student_response')}
                </div>
                <div className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                    {item.student_answer || '—'}
                </div>
            </div>

            {/* Grading Form + AI Suggestion */}
            <form onSubmit={handleSave} className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={handleAiSuggest}
                        disabled={aiLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 px-3 py-1.5 text-xs font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 disabled:opacity-60 cursor-pointer"
                    >
                        {aiLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {aiLoading ? t('grading.ai_evaluating') : t('grading.ai_suggest_btn')}
                    </button>

                    {aiProvider && (
                        <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                            {aiProvider === 'gemini' ? t('ai.provider_gemini') : t('grading.provider_local_rubric')}
                        </span>
                    )}
                </div>

                {aiError && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{aiError}</p>}

                <div className="grid sm:grid-cols-12 gap-3 items-start">
                    <div className="sm:col-span-4">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('grading.awarded_points')} (0 – {maxPts})
                        </label>
                        <div className="flex items-center gap-2" dir="ltr">
                            <input
                                type="number"
                                step="0.5"
                                min="0"
                                max={maxPts}
                                required
                                value={points}
                                onChange={(e) => setPoints(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <span className="text-xs font-mono text-slate-400 shrink-0">/ {maxPts}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="text-[10px] font-semibold text-slate-400">
                                {t('grading.quick_rubric')}
                            </span>
                            {[0, 50, 80, 100].map((pct) => {
                                const val = Math.round(((maxPts * pct) / 100) * 2) / 2;
                                return (
                                    <button
                                        key={pct}
                                        type="button"
                                        dir="ltr"
                                        onClick={() => setPoints(String(val))}
                                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
                                    >
                                        {pct}%
                                    </button>
                                );
                            })}
                        </div>
                        {pctPreview !== null && (
                            <div
                                className={`text-[11px] font-bold mt-1 ${
                                    willPass
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                }`}
                            >
                                {pctPreview}% — {willPass ? t('grading.counts_correct') : t('grading.counts_incorrect')}
                            </div>
                        )}
                    </div>

                    <div className="sm:col-span-8">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('grading.feedback_label')}
                        </label>
                        <textarea
                            rows={2}
                            value={feedback}
                            onChange={(e) => setFeedback(e.target.value)}
                            placeholder={t('grading.feedback_placeholder')}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {item.graded_at ? (
                        <span className="text-[11px] text-slate-400">
                            {t('grading.graded_by_meta', {
                                name: item.grader_name || 'Instructor',
                            })}
                        </span>
                    ) : (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                            {t('grading.recalc_hint')}
                        </span>
                    )}

                    <button
                        type="submit"
                        disabled={saving || points === ''}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? t('grading.saving') : t('grading.save_grade_btn')}
                    </button>
                </div>
            </form>
        </div>
    );
}

export default function GradingQueueTab({ gradingQueue = [], exams = [] }) {
    const { t } = usePreferences();
    const [statusFilter, setStatusFilter] = useState('pending');
    const [examFilter, setExamFilter] = useState('all');
    const [search, setSearch] = useState('');

    const counts = useMemo(() => {
        const pending = gradingQueue.filter((i) => i.grading_status === 'pending').length;
        const graded = gradingQueue.filter((i) => i.grading_status === 'graded').length;
        return { total: gradingQueue.length, pending, graded };
    }, [gradingQueue]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return gradingQueue.filter((item) => {
            if (statusFilter !== 'all' && item.grading_status !== statusFilter) return false;
            if (examFilter !== 'all' && String(item.exam_id) !== examFilter) return false;
            if (q) {
                const hay = [
                    item.student?.name,
                    item.student?.email,
                    item.exam_title,
                    item.question?.stem,
                    item.student_answer,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [gradingQueue, statusFilter, examFilter, search]);

    return (
        <div className="space-y-6">
            {/* Heading & Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <FilePenLine className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('grading.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('grading.subtitle')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('grading.search_placeholder')}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ps-8 pe-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                        />
                    </div>

                    <select
                        value={examFilter}
                        onChange={(e) => setExamFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all_exams')}</option>
                        {exams.map((ex) => (
                            <option key={ex.id} value={String(ex.id)}>
                                {ex.title}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
                {[
                    { id: 'pending', label: t('grading.filter_pending'), count: counts.pending },
                    { id: 'graded', label: t('grading.filter_graded'), count: counts.graded },
                    { id: 'all', label: t('teacher.filter_all'), count: counts.total },
                ].map((pill) => {
                    const active = statusFilter === pill.id;
                    return (
                        <button
                            key={pill.id}
                            type="button"
                            onClick={() => setStatusFilter(pill.id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                                active
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                        >
                            <span>{pill.label}</span>
                            <span
                                className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                                    active
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                            >
                                {pill.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Cards */}
            {filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        {t('grading.empty_title')}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('grading.empty_sub')}</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filtered.map((item) => (
                        <EssayGradingItemCard key={item.id} item={item} />
                    ))}
                </div>
            )}
        </div>
    );
}
