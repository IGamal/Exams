import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Download, Eye, EyeOff, Printer } from 'lucide-react';
import { useState } from 'react';
import RichTextRenderer from '../../Components/RichTextRenderer';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

function getPrintableMatchingChoices(pairs, questionId) {
    if (!Array.isArray(pairs) || pairs.length <= 1) {
        return pairs || [];
    }
    const items = [...pairs];
    let seed = Number(questionId) || 17;
    for (let i = items.length - 1; i > 0; i -= 1) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const j = seed % (i + 1);
        [items[i], items[j]] = [items[j], items[i]];
    }
    // Guarantee the printed right column isn't in exact 1->A pairs when avoidable.
    const sameOrder = items.every((p, idx) => (p.right_id ?? p.id) === (pairs[idx].right_id ?? pairs[idx].id));
    if (sameOrder && items.length > 1) {
        items.push(items.shift());
    }
    return items;
}

export default function ExamPrintable({ exam, teacherBranding = null, questions = [], generatedAt }) {
    const { t, locale } = usePreferences();
    const [showAnswerKey, setShowAnswerKey] = useState(false);
    const [showIrtMeta, setShowIrtMeta] = useState(false);

    return (
        <AppLayout>
            <Head title={`${exam.title} — ${t('printable.title')}`} />

            <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 space-y-6 print:max-w-none print:p-0">
                {/* Screen-only Action Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm print:hidden">
                    <div className="flex items-center gap-2.5">
                        <Link
                            href={`/studio/exams/${exam.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                            {t('printable.back_to_exam')}
                        </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowAnswerKey((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                                showAnswerKey
                                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                            }`}
                        >
                            {showAnswerKey ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                            {t('printable.toggle_key')}
                        </button>

                        <button
                            type="button"
                            onClick={() => setShowIrtMeta((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                                showIrtMeta
                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                            }`}
                        >
                            {t('printable.toggle_irt')}
                        </button>

                        <a
                            href={`/studio/exams/${exam.id}/export-json`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                        >
                            <Download className="h-3.5 w-3.5" />
                            {t('printable.export_json')}
                        </a>

                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 cursor-pointer"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            {t('printable.print_btn')}
                        </button>
                    </div>
                </div>

                {/* Printable Exam Sheet */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 shadow-sm print:shadow-none print:border-0 print:bg-white print:text-black space-y-8">
                    {teacherBranding && (
                        <div
                            className="flex flex-wrap items-center justify-between gap-4 border-b-2 pb-4"
                            style={{ borderColor: teacherBranding.brand_color || '#4f46e5' }}
                        >
                            <div className="flex items-center gap-3">
                                {teacherBranding.logo_url && (
                                    <img
                                        src={teacherBranding.logo_url}
                                        alt={teacherBranding.academy_name || exam.title}
                                        className="h-10 max-w-[160px] object-contain"
                                    />
                                )}
                                <div>
                                    {teacherBranding.academy_name && (
                                        <div className="text-sm font-extrabold text-slate-900 dark:text-white print:text-black">
                                            {teacherBranding.academy_name}
                                        </div>
                                    )}
                                    {teacherBranding.academy_tagline && (
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 print:text-slate-700">
                                            {teacherBranding.academy_tagline}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                    {/* Exam Header */}
                    <div className="border-b-2 border-slate-900 dark:border-slate-300 pb-5 space-y-4 print:border-black">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 print:text-slate-600">
                                    {exam.topic?.name || t('dash.general')}
                                    {showAnswerKey ? ` • ${t('printable.answer_key_badge')}` : ''}
                                </div>
                                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white print:text-black mt-1">
                                    {exam.title}
                                </h1>
                                {exam.description && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300 print:text-slate-700 mt-1.5 max-w-2xl">
                                        {exam.description}
                                    </p>
                                )}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 print:text-black space-y-1 text-end">
                                <div>
                                    <strong>{t('printable.instructor')}:</strong> {exam.creator_name || '—'}
                                </div>
                                <div>
                                    <strong>{t('printable.time_limit')}:</strong> {exam.time_limit_minutes} min
                                </div>
                                <div>
                                    <strong>{t('printable.questions_total')}:</strong> {questions.length}
                                </div>
                            </div>
                        </div>

                        {/* Student Name / ID Blank Header for Paper Mode */}
                        {!showAnswerKey && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 text-xs text-slate-700 dark:text-slate-300 print:text-black">
                                <div className="border-b border-slate-400 pb-1">
                                    <strong>{t('printable.student_name')}:</strong>
                                </div>
                                <div className="border-b border-slate-400 pb-1">
                                    <strong>{t('printable.student_id')}:</strong>
                                </div>
                                <div className="border-b border-slate-400 pb-1">
                                    <strong>{t('printable.date')}:</strong>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Questions List */}
                    <div className="space-y-6">
                        {questions.map((q) => (
                            <div
                                key={q.id}
                                className="break-inside-avoid border-b border-slate-200 dark:border-slate-800 pb-5 last:border-b-0 space-y-3 print:border-slate-300"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-2.5 flex-1">
                                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold print:bg-black print:text-white">
                                            {q.number}
                                        </span>
                                        <div className="text-sm font-semibold text-slate-900 dark:text-white print:text-black leading-relaxed">
                                            <RichTextRenderer text={q.stem} />
                                        </div>
                                    </div>

                                    {showIrtMeta && (
                                        <span
                                            dir="ltr"
                                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-600 dark:text-slate-300 shrink-0 print:border print:border-slate-300 print:bg-white print:text-black"
                                        >
                                            {q.question_type} · b={q.difficulty} · a={q.discrimination}
                                        </span>
                                    )}
                                </div>

                                {q.code_snippet && (
                                    <pre
                                        dir="ltr"
                                        className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs font-mono text-slate-800 dark:text-slate-100 overflow-x-auto print:bg-slate-50 print:text-black print:border print:border-slate-300"
                                    >
                                        {q.code_snippet}
                                    </pre>
                                )}

                                {q.image_url && (
                                    <img
                                        src={q.image_url}
                                        alt=""
                                        className="max-h-52 rounded-lg border border-slate-200 dark:border-slate-700"
                                    />
                                )}

                                {['mcq', 'true_false', 'multi_select'].includes(q.question_type) && (
                                    <div className="grid sm:grid-cols-2 gap-2 ps-8">
                                        {(q.options || []).map((opt) => (
                                            <div
                                                key={opt.id}
                                                className="flex items-start gap-2 text-xs text-slate-800 dark:text-slate-200 print:text-black"
                                            >
                                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-400 text-[10px] font-bold uppercase">
                                                    {opt.id}
                                                </span>
                                                <span className="pt-0.5">
                                                    <RichTextRenderer text={opt.text} inline />
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {q.question_type === 'numeric' && (
                                    <div className="ps-8 text-xs text-slate-600 dark:text-slate-400 print:text-black">
                                        {t('printable.answer_line')}: _______________________{' '}
                                        {q.answer_config?.unit || ''}
                                    </div>
                                )}

                                {q.question_type === 'short_answer' && (
                                    <div className="ps-8 space-y-3 pt-1">
                                        <div className="border-b border-dashed border-slate-400 h-5" />
                                    </div>
                                )}

                                {q.question_type === 'ordering' && (
                                    <div className="ps-8 space-y-1.5">
                                        {(q.options || []).map((opt) => (
                                            <div
                                                key={opt.id}
                                                className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 print:text-black"
                                            >
                                                <span className="inline-block w-7 h-5 border border-slate-400 rounded-xs shrink-0" />
                                                <span>
                                                    <RichTextRenderer text={opt.text} inline />
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {q.question_type === 'matching' && (
                                    <div className="ps-8 grid grid-cols-2 gap-4 text-xs text-slate-800 dark:text-slate-200 print:text-black">
                                        <div className="space-y-1.5">
                                            {(q.answer_config?.pairs || []).map((p, i) => (
                                                <div key={p.id || i}>
                                                    {i + 1}. <RichTextRenderer text={p.left} inline /> → [ ___ ]
                                                </div>
                                            ))}
                                        </div>
                                        <div className="space-y-1.5">
                                            {getPrintableMatchingChoices(q.answer_config?.pairs || [], q.id).map((p, i) => (
                                                <div key={p.right_id || i}>
                                                    {String.fromCharCode(65 + i)}. <RichTextRenderer text={p.right} inline />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {q.question_type === 'essay' && (
                                    <div className="ps-8 space-y-2">
                                        {q.answer_config?.rubric && (
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 print:text-slate-700">
                                                <strong>{t('qtype.essay_rubric_label')}:</strong>{' '}
                                                <RichTextRenderer text={q.answer_config.rubric} inline />
                                            </div>
                                        )}
                                        <div className="space-y-4 pt-2">
                                            {[1, 2, 3, 4].map((line) => (
                                                <div key={line} className="border-b border-slate-300 dark:border-slate-700 h-4 print:border-slate-400" />
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {showAnswerKey && (
                                    <div className="ms-8 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-200 print:bg-slate-50 print:text-black print:border-slate-400 space-y-1">
                                        <div>
                                            <strong>{t('printable.correct_key')}:</strong>{' '}
                                            <RichTextRenderer text={q.correct_display} inline />
                                        </div>
                                        {q.explanation && (
                                            <div className="text-[11px] opacity-90">
                                                <RichTextRenderer text={q.explanation} inline />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 flex items-center justify-between print:border-slate-300">
                        <span>{teacherBranding?.report_footer_note || teacherBranding?.academy_name || exam.title}</span>
                        <span dir="ltr">
                            {generatedAt
                                ? new Date(generatedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')
                                : ''}
                        </span>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
