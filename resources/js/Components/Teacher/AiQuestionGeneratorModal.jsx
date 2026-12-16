import { router } from '@inertiajs/react';
import { Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AiQuestionGeneratorPanel from './AiQuestionGeneratorPanel';

export default function AiQuestionGeneratorModal({
    examId,
    examTitle = '',
    onClose,
}) {
    const { t } = usePreferences();
    const [approving, setApproving] = useState(false);

    useEffect(() => {
        const handleEscape = (e) => {
            if (e.key === 'Escape' && !approving) {
                onClose?.();
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [approving, onClose]);

    const handleApproveSelected = (chosen) => {
        if (!chosen.length || approving) return;

        setApproving(true);
        router.post(
            `/studio/exams/${examId}/ai-approve`,
            {
                questions: chosen.map((d) => ({
                    question_type: d.question_type,
                    stem: d.stem,
                    option_a: d.option_a,
                    option_b: d.option_b,
                    option_c: d.option_c,
                    option_d: d.option_d,
                    correct_option: d.correct_option,
                    correct_options: Array.isArray(d.correct_options) ? d.correct_options : [],
                    expected_number: d.expected_number === '' ? null : Number(d.expected_number),
                    numeric_tolerance: d.numeric_tolerance === '' ? 0 : Number(d.numeric_tolerance),
                    numeric_unit: d.numeric_unit || null,
                    accepted_answers: d.accepted_answers || null,
                    case_sensitive: Boolean(d.case_sensitive),
                    ordering_items: Array.isArray(d.ordering_items) ? d.ordering_items : [],
                    matching_pairs: Array.isArray(d.matching_pairs) ? d.matching_pairs : [],
                    essay_rubric: d.essay_rubric || null,
                    essay_max_points: d.essay_max_points ? Number(d.essay_max_points) : 10,
                    essay_pass_threshold: d.essay_pass_threshold ? Number(d.essay_pass_threshold) : 60,
                    essay_sample_answer: d.essay_sample_answer || null,
                    explanation: d.explanation || null,
                    difficulty: Number(d.difficulty),
                    discrimination: Number(d.discrimination),
                    guessing: Number(d.guessing),
                    is_shared: Boolean(d.is_shared),
                })),
            },
            {
                preserveScroll: true,
                onSuccess: () => onClose(),
                onFinish: () => setApproving(false),
            }
        );
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={t('ai.modal_title')}
            onClick={(e) => {
                if (e.target === e.currentTarget && !approving) {
                    onClose?.();
                }
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
            <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center">
                            <Sparkles className="h-4 w-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('ai.modal_title')}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {t('ai.modal_sub')}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('teacher.close_form')}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                    <AiQuestionGeneratorPanel
                        endpoint={`/studio/exams/${examId}/ai-generate`}
                        initialTopic={examTitle}
                        requireTopic
                        approving={approving}
                        onApprove={handleApproveSelected}
                        onCancel={onClose}
                    />
                </div>
            </div>
        </div>
    );
}
