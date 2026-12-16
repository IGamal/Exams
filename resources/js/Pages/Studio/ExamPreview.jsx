import { Head, Link, router } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    CheckCircle2,
    FlaskConical,
    Play,
    RotateCcw,
    Sparkles,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import QuestionResponseInput, {
    buildAnswerSubmission,
    getInitialAnswerValue,
    isQuestionAnswerComplete,
} from '../../Components/QuestionResponseInput';
import QuestionRichContent from '../../Components/QuestionRichContent';
import RichTextRenderer from '../../Components/RichTextRenderer';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function StudioExamPreview({
    exam,
    simulation,
    submittedHistory = [],
    sidebarCounts = {},
}) {
    const { t } = usePreferences();
    const q = simulation?.next_question;
    const [answerValue, setAnswerValue] = useState(() => getInitialAnswerValue(q));
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        setAnswerValue(getInitialAnswerValue(q));
    }, [q?.id, simulation?.questions_answered]);

    const isComplete = isQuestionAnswerComplete(q, answerValue);

    const submitStep = (e) => {
        e.preventDefault();
        if (!q || !isComplete || submitting) return;

        setSubmitting(true);
        const built = buildAnswerSubmission(q, answerValue);
        const nextHistory = [
            ...submittedHistory,
            {
                question_id: q.id,
                selected_option: built.selected_option,
            },
        ];

        router.post(
            `/studio/exams/${exam.id}/preview`,
            { history: nextHistory },
            {
                preserveScroll: true,
                onFinish: () => {
                    setSubmitting(false);
                },
            }
        );
    };

    const resetPreview = () => {
        setAnswerValue(getInitialAnswerValue(q));
        router.get(`/studio/exams/${exam.id}/preview`);
    };

    const feedback = simulation?.last_feedback;

    return (
        <AppLayout>
            <Head title={`${t('preview.title')} · ${exam.title}`} />

            <TeacherSidebar activeSection="exams" counts={sidebarCounts}>
                {/* Header & Dry-Run Banner */}
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <Link
                            href={`/studio/exams/${exam.id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                            {t('preview.back_exam')}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                                <FlaskConical className="h-3.5 w-3.5" />
                                {t('preview.badge')}
                            </span>
                            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                                {exam.title}
                            </h1>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{t('preview.sub')}</p>
                    </div>

                    <button
                        type="button"
                        onClick={resetPreview}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <RotateCcw className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {t('preview.reset')}
                    </button>
                </div>

                {/* Live IRT Telemetry Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="text-[11px] font-semibold uppercase text-slate-400">
                            {t('runner.item_progress')}
                        </div>
                        <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1" dir="ltr">
                            {simulation.questions_answered} / {exam.max_questions}
                        </div>
                        <div className="text-[11px] text-slate-400">
                            {simulation.correct_count} {t('preview.correct_label')}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="text-[11px] font-semibold uppercase text-slate-400">
                            {t('dash.col_theta')}
                        </div>
                        <div className="text-xl font-mono font-extrabold text-indigo-600 dark:text-indigo-400 mt-1" dir="ltr">
                            {simulation.current_theta >= 0
                                ? `+${simulation.current_theta}`
                                : simulation.current_theta}
                        </div>
                        <div className="text-[11px] text-slate-400">{t(`band.${simulation.proficiency_band}`)}</div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="text-[11px] font-semibold uppercase text-slate-400">SE</div>
                        <div className="text-xl font-mono font-extrabold text-slate-900 dark:text-white mt-1" dir="ltr">
                            ±{simulation.current_se}
                        </div>
                        <div className="text-[11px] text-slate-400" dir="ltr">
                            Target ≤ {exam.target_se}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="text-[11px] font-semibold uppercase text-slate-400">
                            {t('preview.selected_item_info')}
                        </div>
                        <div className="text-xl font-mono font-extrabold text-emerald-600 dark:text-emerald-400 mt-1" dir="ltr">
                            {q?.fisher_information !== undefined && q?.fisher_information !== null
                                ? `I=${q.fisher_information}`
                                : '—'}
                        </div>
                        <div className="text-[11px] text-slate-400" dir="ltr">
                            {q ? `b=${q.difficulty} · a=${q.discrimination}` : t('preview.completed_label')}
                        </div>
                    </div>
                </div>

                {/* Previous Item Feedback */}
                {feedback && (
                    <div
                        className={`rounded-2xl border p-4 text-xs space-y-1 ${
                            feedback.is_correct
                                ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                : 'border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                        }`}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                            <span className="inline-flex items-center gap-1.5">
                                {feedback.is_correct ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                    <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                                )}
                                {feedback.is_correct ? t('results.correct') : t('results.incorrect')} (
                                {feedback.correct_display || feedback.correct_option?.toUpperCase()})
                            </span>
                            <span className="font-mono" dir="ltr">
                                θ: {feedback.theta_before} → {feedback.theta_after}
                            </span>
                        </div>
                        {feedback.explanation && <RichTextRenderer text={feedback.explanation} className="opacity-90" />}
                    </div>
                )}

                {/* Active Question or Final Dry-Run Summary */}
                {simulation.completed || !q ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm text-center space-y-4">
                        <Sparkles className="h-10 w-10 text-indigo-600 dark:text-indigo-400 mx-auto" />
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                            {t('preview.finished_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t(`term.${simulation.termination_reason}`)}
                        </p>

                        <div className="inline-flex flex-wrap items-center justify-center gap-6 rounded-2xl bg-slate-50 dark:bg-slate-800/70 px-6 py-4 border border-slate-100 dark:border-slate-800">
                            <div>
                                <div className="text-[11px] uppercase text-slate-400 font-semibold">
                                    {t('dash.col_score')}
                                </div>
                                <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400" dir="ltr">
                                    {simulation.final_score ?? '—'}/100
                                </div>
                            </div>
                            <div>
                                <div className="text-[11px] uppercase text-slate-400 font-semibold">
                                    {t('dash.col_status')}
                                </div>
                                <div
                                    className={`text-sm font-bold mt-1 ${
                                        simulation.passed
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                >
                                    {simulation.passed ? t('dash.passed_badge') : t('results.failed')}
                                </div>
                            </div>
                        </div>

                        <div>
                            <button
                                type="button"
                                onClick={resetPreview}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                                <RotateCcw className="h-4 w-4" />
                                {t('preview.run_again')}
                            </button>
                        </div>
                    </div>
                ) : (
                    <form
                        onSubmit={submitStep}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                                {q.topic && (
                                    <span
                                        className="rounded-full px-2.5 py-0.5 font-semibold"
                                        style={{
                                            backgroundColor: `${q.topic.color}18`,
                                            color: q.topic.color,
                                        }}
                                    >
                                        {q.topic.name}
                                    </span>
                                )}
                                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                                    b={q.difficulty} · a={q.discrimination} · c={q.guessing}
                                </span>
                            </div>
                            <span className="text-slate-400 font-semibold">
                                {t(`difficulty.${q.difficulty_label}`)}
                            </span>
                        </div>

                        <RichTextRenderer
                            text={q.stem}
                            className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed"
                        />

                        <QuestionRichContent
                            imageUrl={q.image_url}
                            audioUrl={q.audio_url}
                            codeSnippet={q.code_snippet}
                        />

                        <QuestionResponseInput
                            question={q}
                            value={answerValue}
                            onChange={setAnswerValue}
                            disabled={submitting}
                        />

                        <div className="flex justify-end pt-2">
                            <button
                                type="submit"
                                disabled={!isComplete || submitting}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                                <Play className="h-4 w-4 fill-current" />
                                {t('preview.submit_step')}
                            </button>
                        </div>
                    </form>
                )}

                {/* Convergence Steps Table */}
                {simulation.trajectory?.length > 1 && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <Activity className="h-3.5 w-3.5 text-indigo-500" />
                            {t('preview.trajectory_title')}
                        </h3>
                        <div className="flex flex-wrap gap-2">
                            {simulation.trajectory.slice(1).map((step) => (
                                <span
                                    key={step.step}
                                    dir="ltr"
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs ${
                                        step.is_correct
                                            ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                            : 'border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                                    }`}
                                >
                                    #{step.step} (b={step.difficulty}) → θ={step.theta} ±{step.se}
                                </span>
                            ))}
                        </div>
                    </div>
                )}
            </TeacherSidebar>
        </AppLayout>
    );
}
