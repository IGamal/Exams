import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    BarChart3,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Eye,
    Flame,
    Loader2,
    SlidersHorizontal,
    Sparkles,
    Stethoscope,
    Wand2,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import ProFeatureGate from '../ProFeatureGate';
import RichTextRenderer from '../RichTextRenderer';
import ItemDiagnosticsScatter from './ItemDiagnosticsScatter';

function getDiagnosticRank(q) {
    const flags = q.diagnostic_flags ?? [];
    if (flags.length === 0) return 0;
    let rank = flags.length * 10;
    if (flags.includes('miscalibrated')) rank += 100;
    if (flags.includes('low_point_biserial')) rank += 50;
    if (flags.includes('low_discrimination')) rank += 20;
    return rank;
}

export default function DiagnosticsTab({ questionBank = [], exams = [] }) {
    const { t, locale } = usePreferences();
    const { auth } = usePage().props;
    const subscriptionFeatures = auth?.user?.subscription?.features ?? {};
    const canAiDoctor =
        subscriptionFeatures.diagnostics_auto_calibration !== false &&
        subscriptionFeatures.ai_item_doctor !== false;
    const [examFilter, setExamFilter] = useState('all');
    const [flagFilter, setFlagFilter] = useState('all');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'desc' });
    const [expandedIds, setExpandedIds] = useState({});
    const [bulkCalibrating, setBulkCalibrating] = useState(false);
    const [doctorState, setDoctorState] = useState({});

    const runAiDoctor = async (q) => {
        if (!canAiDoctor) return;
        setDoctorState((prev) => ({
            ...prev,
            [q.id]: { loading: true, data: prev[q.id]?.data ?? null, error: null },
        }));

        try {
            const csrf =
                typeof document !== 'undefined'
                    ? document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || ''
                    : '';
            const res = await fetch(`/studio/exams/${q.exam_id}/questions/${q.id}/ai-doctor`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': csrf,
                },
                body: JSON.stringify({ locale }),
            });
            const json = await res.json();
            if (!res.ok || !json.ok) {
                setDoctorState((prev) => ({
                    ...prev,
                    [q.id]: {
                        loading: false,
                        data: null,
                        error: json?.message || t('diag.ai_doctor_error'),
                    },
                }));
                return;
            }
            setDoctorState((prev) => ({
                ...prev,
                [q.id]: { loading: false, data: json.diagnosis, error: null },
            }));
        } catch {
            setDoctorState((prev) => ({
                ...prev,
                [q.id]: { loading: false, data: null, error: t('diag.ai_doctor_error') },
            }));
        }
    };

    const applyAiDoctorFix = (q, diagnosis) => {
        if (!diagnosis) return;
        setDoctorState((prev) => ({
            ...prev,
            [q.id]: { ...prev[q.id], applying: true },
        }));
        router.patch(
            `/studio/exams/${q.exam_id}/questions/${q.id}/apply-ai-doctor`,
            {
                stem: diagnosis.improved_stem || q.stem,
                options: Array.isArray(diagnosis.improved_options) ? diagnosis.improved_options : [],
                explanation: diagnosis.improved_explanation ?? q.explanation ?? '',
                hint: diagnosis.improved_hint ?? q.hint ?? '',
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDoctorState((prev) => {
                        const next = { ...prev };
                        delete next[q.id];
                        return next;
                    });
                },
                onFinish: () => {
                    setDoctorState((prev) =>
                        prev[q.id] ? { ...prev, [q.id]: { ...prev[q.id], applying: false } } : prev
                    );
                },
            }
        );
    };

    const toggleExpand = (id) => {
        setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const handleBulkCalibrate = () => {
        if (bulkCalibrating) return;
        setBulkCalibrating(true);
        router.post(
            '/studio/diagnostics/bulk-calibrate',
            {},
            {
                preserveScroll: true,
                onFinish: () => setBulkCalibrating(false),
            }
        );
    };

    const toggleSort = (key, defaultDirection = 'asc') => {
        setSortConfig((prev) => {
            if (prev.key !== key) {
                return { key, direction: defaultDirection };
            }
            if (prev.direction === defaultDirection) {
                return { key, direction: defaultDirection === 'asc' ? 'desc' : 'asc' };
            }
            return { key: null, direction: 'desc' };
        });
    };

    const examFiltered = useMemo(() => {
        return examFilter === 'all'
            ? questionBank
            : questionBank.filter((q) => String(q.exam_id) === examFilter);
    }, [questionBank, examFilter]);

    const summary = useMemo(() => {
        let healthy = 0;
        let lowDisc = 0;
        let highExposure = 0;
        let miscalibrated = 0;

        examFiltered.forEach((q) => {
            if (q.diagnostic_flags.includes('low_discrimination')) lowDisc += 1;
            if (q.diagnostic_flags.includes('high_exposure')) highExposure += 1;
            if (q.diagnostic_flags.includes('miscalibrated')) miscalibrated += 1;
            if (q.diagnostic_flags.length === 0) healthy += 1;
        });

        return { healthy, lowDisc, highExposure, miscalibrated };
    }, [examFiltered]);

    const visibleItems = useMemo(() => {
        const filtered = examFiltered.filter((q) => {
            if (flagFilter === 'all') return true;
            if (flagFilter === 'flagged') return q.diagnostic_flags.length > 0;
            return q.diagnostic_flags.includes(flagFilter);
        });

        if (!sortConfig.key) {
            return filtered;
        }

        const dir = sortConfig.direction === 'asc' ? 1 : -1;

        return [...filtered].sort((a, b) => {
            switch (sortConfig.key) {
                case 'stem':
                    return dir * (a.stem ?? '').localeCompare(b.stem ?? '');
                case 'difficulty':
                    return dir * (Number(a.difficulty ?? 0) - Number(b.difficulty ?? 0));
                case 'empirical_p': {
                    if (a.empirical_p === null && b.empirical_p === null) {
                        return dir * (Number(a.expected_p ?? 0) - Number(b.expected_p ?? 0));
                    }
                    if (a.empirical_p === null) return 1;
                    if (b.empirical_p === null) return -1;
                    return dir * (Number(a.empirical_p) - Number(b.empirical_p));
                }
                case 'exposure': {
                    const expDiff = Number(a.exposure_count ?? 0) - Number(b.exposure_count ?? 0);
                    if (expDiff !== 0) return dir * expDiff;
                    return dir * (Number(a.responses_count ?? 0) - Number(b.responses_count ?? 0));
                }
                case 'point_biserial': {
                    if (a.point_biserial === null && b.point_biserial === null) return 0;
                    if (a.point_biserial === null) return 1;
                    if (b.point_biserial === null) return -1;
                    return dir * (Number(a.point_biserial) - Number(b.point_biserial));
                }
                case 'warnings':
                    return dir * (getDiagnosticRank(a) - getDiagnosticRank(b));
                default:
                    return 0;
            }
        });
    }, [examFiltered, flagFilter, sortConfig]);

    const renderSortHeader = (sortKey, label, defaultDirection = 'asc', extraClass = '', alignClass = 'text-start') => {
        const isActive = sortConfig.key === sortKey;
        const SortIcon = !isActive ? ArrowUpDown : sortConfig.direction === 'asc' ? ArrowUp : ArrowDown;

        return (
            <th
                className={`${alignClass} py-3 whitespace-nowrap ${extraClass}`}
                aria-sort={isActive ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
            >
                <button
                    type="button"
                    onClick={() => toggleSort(sortKey, defaultDirection)}
                    className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                        isActive
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                >
                    <span>{label}</span>
                    <SortIcon className="h-3.5 w-3.5 shrink-0" />
                </button>
            </th>
        );
    };

    const flagBadge = (flag) => {
        const styles = {
            low_discrimination:
                'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
            high_exposure:
                'bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-200/80 dark:border-cyan-800/60',
            miscalibrated:
                'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
            low_point_biserial:
                'bg-fuchsia-50 dark:bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200/80 dark:border-fuchsia-800/60',
            inactive:
                'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        };
        return (
            <span
                key={flag}
                className={`inline-flex items-center whitespace-nowrap rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                    styles[flag] || styles.inactive
                }`}
            >
                {t(`teacher.flag_${flag}`)}
            </span>
        );
    };

    return (
        <div className="space-y-6">
            {/* Exam & Flag Filters */}
            <div className="flex flex-wrap items-center justify-end gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <select
                        value={examFilter}
                        onChange={(e) => setExamFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all_exams')}</option>
                        {exams.map((ex) => (
                            <option key={ex.id} value={String(ex.id)}>
                                {ex.title}
                            </option>
                        ))}
                    </select>

                    <select
                        value={flagFilter}
                        onChange={(e) => setFlagFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all')}</option>
                        <option value="flagged">{t('teacher.diag_flagged_only')}</option>
                        <option value="miscalibrated">{t('teacher.flag_miscalibrated')}</option>
                        <option value="low_point_biserial">{t('teacher.flag_low_point_biserial')}</option>
                        <option value="low_discrimination">{t('teacher.flag_low_discrimination')}</option>
                        <option value="high_exposure">{t('teacher.flag_high_exposure')}</option>
                    </select>

                    {summary.miscalibrated > 0 && (
                        <button
                            type="button"
                            disabled={bulkCalibrating}
                            onClick={handleBulkCalibrate}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            {bulkCalibrating
                                ? t('diag.bulk_calibrating')
                                : t('diag.bulk_calibrate_btn', { count: summary.miscalibrated })}
                        </button>
                    )}
                </div>
            </div>

            {/* Diagnostic Health Cards */}
            {!canAiDoctor && (
                <ProFeatureGate
                    compact
                    allowed={false}
                    title={t('diag.ai_doctor_btn')}
                    description={t('pro.locked_ai_doctor')}
                    planLabel="Teacher Pro"
                >
                    <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-3 text-xs text-slate-700 dark:text-slate-200">
                        AI Item Doctor analyzes empirical discrimination, distractor selection frequency, and rewrites weak distractors automatically.
                    </div>
                </ProFeatureGate>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                        <span>{t('teacher.diag_healthy')}</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                        {summary.healthy}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                        <span>{t('teacher.diag_low_a')}</span>
                        <SlidersHorizontal className="h-4 w-4 text-amber-500" />
                    </div>
                    <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                        {summary.lowDisc}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                        <span>{t('teacher.diag_high_exp')}</span>
                        <Flame className="h-4 w-4 text-cyan-500" />
                    </div>
                    <div className="text-2xl font-extrabold text-cyan-600 dark:text-cyan-400 mt-1">
                        {summary.highExposure}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                        <span>{t('teacher.diag_miscalibrated')}</span>
                        <AlertTriangle className="h-4 w-4 text-rose-500" />
                    </div>
                    <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                        {summary.miscalibrated}
                    </div>
                </div>
            </div>

            {/* Scatter Plot */}
            <ItemDiagnosticsScatter questions={examFiltered} />

            {/* Item Calibration Audit Table */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <tr>
                                {renderSortHeader('stem', t('detail.stem'), 'asc', 'px-4')}
                                {renderSortHeader('difficulty', 'b / a / c', 'asc', 'px-3')}
                                {renderSortHeader('empirical_p', t('teacher.diag_empirical_vs_expected'), 'desc', 'px-3')}
                                {renderSortHeader('point_biserial', 'r_pb', 'asc', 'px-3', 'text-center')}
                                {renderSortHeader('exposure', t('teacher.diag_exposure'), 'desc', 'px-3', 'text-center')}
                                {renderSortHeader('warnings', t('teacher.diag_warnings'), 'desc', 'px-3')}
                                <th className="text-end px-4 py-3 whitespace-nowrap">{t('dash.col_action')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {visibleItems.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                                    >
                                        {t('teacher.qbank_empty')}
                                    </td>
                                </tr>
                            ) : (
                                visibleItems.map((q) => {
                                    const hasDistractors = Array.isArray(q.distractors) && q.distractors.length > 0;
                                    const isExpanded = Boolean(expandedIds[q.id]);
                                    const rpb = q.point_biserial;
                                    const rpbColor =
                                        rpb === null || rpb === undefined
                                            ? 'text-slate-400'
                                            : rpb >= 0.25
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : rpb >= 0.15
                                                ? 'text-amber-600 dark:text-amber-400'
                                                : 'text-rose-600 dark:text-rose-400';

                                    return (
                                        <Fragment key={q.id}>
                                            <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                                <td className="px-4 py-3.5 max-w-[230px]">
                                                    <div
                                                        title={q.stem}
                                                        className="font-semibold text-xs text-slate-900 dark:text-white line-clamp-2"
                                                    >
                                                        <RichTextRenderer text={q.stem} inline />
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 mt-0.5 truncate" title={q.exam?.title}>
                                                        {q.exam?.title}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 font-mono whitespace-nowrap" dir="ltr">
                                                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                                        b = {q.difficulty >= 0 ? `+${q.difficulty}` : q.difficulty}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                                        a={q.discrimination} · c={q.guessing}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 font-mono whitespace-nowrap" dir="ltr">
                                                    {q.empirical_p !== null ? (
                                                        <>
                                                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                                                                {q.empirical_p}%
                                                            </div>
                                                            <div className="text-[10px] text-slate-400 mt-0.5">
                                                                exp {q.expected_p}%
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <div className="text-xs text-slate-400">—</div>
                                                            <div className="text-[10px] text-slate-400 mt-0.5">
                                                                exp {q.expected_p}%
                                                            </div>
                                                        </>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3.5 text-center font-mono whitespace-nowrap" dir="ltr">
                                                    <div className={`text-xs font-extrabold ${rpbColor}`}>
                                                        {rpb !== null && rpb !== undefined
                                                            ? (rpb >= 0 ? `+${rpb.toFixed(2)}` : rpb.toFixed(2))
                                                            : '—'}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                                        {t('diag.rpb_short')}
                                                    </div>
                                                </td>
                                                <td
                                                    className="px-3 py-3.5 text-center text-slate-600 dark:text-slate-300 font-mono whitespace-nowrap"
                                                    dir="ltr"
                                                >
                                                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                                        {q.exposure_count}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                                        {q.responses_count} ans
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5">
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {q.diagnostic_flags.length === 0 ? (
                                                            <span className="inline-flex items-center whitespace-nowrap rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                                {t('teacher.diag_healthy')}
                                                            </span>
                                                        ) : (
                                                            q.diagnostic_flags.map(flagBadge)
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5 text-end whitespace-nowrap">
                                                    <div className="inline-flex flex-col items-end gap-1.5">
                                                        {q.suggested_difficulty !== null &&
                                                            q.suggested_difficulty !== undefined &&
                                                            (q.diagnostic_flags.includes('miscalibrated') ||
                                                                Math.abs(q.suggested_difficulty - q.difficulty) >= 0.25) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        router.patch(
                                                                            `/studio/exams/${q.exam_id}/questions/${q.id}/calibrate`,
                                                                            { difficulty: q.suggested_difficulty },
                                                                            { preserveScroll: true }
                                                                        )
                                                                    }
                                                                    title={t('diag.suggested_b', {
                                                                        b:
                                                                            q.suggested_difficulty >= 0
                                                                                ? `+${q.suggested_difficulty}`
                                                                                : q.suggested_difficulty,
                                                                    })}
                                                                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs hover:bg-indigo-700 dark:hover:bg-indigo-500 transition-colors cursor-pointer"
                                                                >
                                                                    <Wand2 className="h-3 w-3 shrink-0" />
                                                                    <span dir="ltr">
                                                                        {t('diag.apply_b', {
                                                                            b:
                                                                                q.suggested_difficulty >= 0
                                                                                    ? `+${q.suggested_difficulty}`
                                                                                    : q.suggested_difficulty,
                                                                        })}
                                                                    </span>
                                                                </button>
                                                            )}
                                                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={!canAiDoctor || Boolean(doctorState[q.id]?.loading)}
                                                                onClick={() => runAiDoctor(q)}
                                                                title={!canAiDoctor ? t('pro.feature_locked_hint') : undefined}
                                                                className="inline-flex items-center gap-1 rounded-lg border border-violet-200 dark:border-violet-800/70 bg-violet-50 dark:bg-violet-950/40 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 disabled:opacity-50 cursor-pointer"
                                                            >
                                                                {doctorState[q.id]?.loading ? (
                                                                    <Loader2 className="h-3 w-3 animate-spin" />
                                                                ) : (
                                                                    <Stethoscope className="h-3 w-3" />
                                                                )}
                                                                <span>{t('diag.ai_doctor_btn')}</span>
                                                            </button>
                                                            {hasDistractors && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleExpand(q.id)}
                                                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                                                                >
                                                                    <BarChart3 className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                                                                    <span>{t('diag.distractors_btn')}</span>
                                                                    {isExpanded ? (
                                                                        <ChevronUp className="h-3 w-3" />
                                                                    ) : (
                                                                        <ChevronDown className="h-3 w-3" />
                                                                    )}
                                                                </button>
                                                            )}
                                                            <Link
                                                                href={`/studio/exams/${q.exam_id}`}
                                                                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                                                            >
                                                                <Eye className="h-3 w-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                                                <span>{t('teacher.inspect_exam')}</span>
                                                            </Link>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>

                                            {doctorState[q.id] && (doctorState[q.id].data || doctorState[q.id].error) && (
                                                <tr className="bg-violet-50/60 dark:bg-violet-950/20">
                                                    <td colSpan={7} className="px-5 py-4">
                                                        {doctorState[q.id].error ? (
                                                            <div className="flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                                                                <span>{doctorState[q.id].error}</span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setDoctorState((prev) => {
                                                                            const next = { ...prev };
                                                                            delete next[q.id];
                                                                            return next;
                                                                        })
                                                                    }
                                                                    className="text-[11px] font-semibold underline cursor-pointer"
                                                                >
                                                                    {t('teacher.cancel')}
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="space-y-3">
                                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                                    <div className="flex items-center gap-2">
                                                                        <Stethoscope className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                                                                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                                                                            {t('diag.ai_doctor_title')}
                                                                        </span>
                                                                        {doctorState[q.id].data.provider && (
                                                                            <span className="rounded-full bg-violet-100 dark:bg-violet-900/50 px-2 py-0.5 text-[10px] font-mono font-semibold text-violet-700 dark:text-violet-300">
                                                                                {doctorState[q.id].data.provider}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setDoctorState((prev) => {
                                                                                    const next = { ...prev };
                                                                                    delete next[q.id];
                                                                                    return next;
                                                                                })
                                                                            }
                                                                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                                                        >
                                                                            {t('teacher.cancel')}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={Boolean(doctorState[q.id].applying)}
                                                                            onClick={() => applyAiDoctorFix(q, doctorState[q.id].data)}
                                                                            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer"
                                                                        >
                                                                            <Sparkles className="h-3 w-3" />
                                                                            {t('diag.ai_doctor_apply')}
                                                                        </button>
                                                                    </div>
                                                                </div>

                                                                {doctorState[q.id].data.diagnosis_summary && (
                                                                    <p className="text-xs text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-900/60 rounded-xl border border-violet-200/60 dark:border-violet-800/50 px-3 py-2">
                                                                        {doctorState[q.id].data.diagnosis_summary}
                                                                    </p>
                                                                )}

                                                                <div className="grid md:grid-cols-2 gap-3 text-xs">
                                                                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1.5">
                                                                        <div className="text-[10px] font-bold uppercase text-slate-400">
                                                                            {t('diag.ai_doctor_stem')}
                                                                        </div>
                                                                        <div className="font-medium text-slate-900 dark:text-slate-100">
                                                                            {doctorState[q.id].data.improved_stem}
                                                                        </div>
                                                                        {doctorState[q.id].data.improved_explanation && (
                                                                            <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                                                <strong>{t('diag.ai_doctor_explanation')}:</strong>{' '}
                                                                                {doctorState[q.id].data.improved_explanation}
                                                                            </div>
                                                                        )}
                                                                    </div>

                                                                    {Array.isArray(doctorState[q.id].data.improved_options) &&
                                                                        doctorState[q.id].data.improved_options.length > 0 && (
                                                                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1">
                                                                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                                                                    {t('diag.ai_doctor_options')}
                                                                                </div>
                                                                                {doctorState[q.id].data.improved_options.map((opt) => (
                                                                                    <div
                                                                                        key={opt.id}
                                                                                        className="flex items-start gap-2 text-xs text-slate-800 dark:text-slate-200"
                                                                                    >
                                                                                        <span className="font-mono font-bold uppercase text-violet-600 dark:text-violet-400">
                                                                                            {opt.id}.
                                                                                        </span>
                                                                                        <span>{opt.text}</span>
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            )}

                                            {hasDistractors && isExpanded && (
                                                <tr className="bg-slate-50/80 dark:bg-slate-800/30">
                                                    <td colSpan={7} className="px-5 py-4">
                                                        <div className="space-y-2.5">
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                                    {t('diag.distractor_heading')} ({q.responses_count} {t('diag.responses_unit')})
                                                                </span>
                                                                {rpb !== null && rpb !== undefined && (
                                                                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                                                        Point-Biserial r_pb = {rpb >= 0 ? `+${rpb.toFixed(3)}` : rpb.toFixed(3)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="grid sm:grid-cols-2 gap-2.5">
                                                                {q.distractors.map((d) => (
                                                                    <div
                                                                        key={d.id}
                                                                        className={`rounded-xl border p-2.5 space-y-1.5 ${
                                                                            d.is_correct
                                                                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30'
                                                                                : d.non_functioning
                                                                                  ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20'
                                                                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                                                                        }`}
                                                                    >
                                                                        <div className="flex items-center justify-between gap-2">
                                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                                <span
                                                                                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase ${
                                                                                        d.is_correct
                                                                                            ? 'bg-emerald-600 text-white'
                                                                                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                                                                    }`}
                                                                                >
                                                                                    {d.id}
                                                                                </span>
                                                                                <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                                                                                    {d.text}
                                                                                </span>
                                                                            </div>
                                                                            <span
                                                                                dir="ltr"
                                                                                className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0"
                                                                            >
                                                                                {d.percent}% ({d.count})
                                                                            </span>
                                                                        </div>
                                                                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                                                            <div
                                                                                className={`h-full rounded-full ${
                                                                                    d.is_correct
                                                                                        ? 'bg-emerald-500'
                                                                                        : d.non_functioning
                                                                                          ? 'bg-amber-400'
                                                                                          : 'bg-indigo-500'
                                                                                }`}
                                                                                style={{ width: `${Math.min(100, d.percent)}%` }}
                                                                            />
                                                                        </div>
                                                                        {d.non_functioning && (
                                                                            <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                                                                {t('diag.non_functioning_distractor')}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
