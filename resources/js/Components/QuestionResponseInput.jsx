import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../Contexts/PreferencesContext';
import RichTextRenderer from './RichTextRenderer';

const POSITIONAL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function isQuestionAnswerComplete(question, value) {
    if (!question) return false;
    const type = question.question_type || 'mcq';
    const str = String(value ?? '').trim();

    if (type === 'numeric' || type === 'short_answer' || type === 'essay') {
        return str.length > 0;
    }

    if (type === 'ordering') {
        const expectedCount = (question.options ?? []).length;
        const picked = str.split(',').map((s) => s.trim()).filter(Boolean);
        return expectedCount > 0 && picked.length === expectedCount;
    }

    if (type === 'matching') {
        const expectedCount = (question.options ?? []).length;
        const pairs = str.split(',').map((s) => s.trim()).filter(Boolean);
        return expectedCount > 0 && pairs.length === expectedCount;
    }

    return str.split(',').map((s) => s.trim()).filter(Boolean).length > 0;
}

export function buildAnswerSubmission(question, value) {
    const type = question?.question_type || 'mcq';
    const str = String(value ?? '');

    if (type === 'multi_select') {
        const sorted = str
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .sort();
        return {
            selected_option: sorted.join(','),
            selected_options: sorted,
        };
    }

    if (type === 'ordering') {
        const ordered = str
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        return {
            selected_option: ordered.join(','),
        };
    }

    if (type === 'matching') {
        const sortedPairs = str
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .sort();
        return {
            selected_option: sortedPairs.join(','),
        };
    }

    return {
        selected_option: str.trim(),
    };
}

export function getInitialAnswerValue(question) {
    if (!question) return '';
    if (question.question_type === 'ordering') {
        return (question.options ?? []).map((o) => String(o.id)).join(',');
    }
    return '';
}

export default function QuestionResponseInput({
    question,
    value,
    onChange,
    disabled = false,
    textSizeClass = '',
    highContrast = false,
}) {
    const { t } = usePreferences();
    const [dragIndex, setDragIndex] = useState(null);
    const type = question?.question_type || 'mcq';
    const bodyTextSize = textSizeClass || 'text-sm sm:text-base';
    const contrastText = highContrast
        ? 'text-black dark:text-white'
        : 'text-slate-800 dark:text-slate-100';

    if (type === 'numeric') {
        return (
            <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t('qtype.numeric_prompt')}
                </label>
                <div className="flex items-center gap-2.5">
                    <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        disabled={disabled}
                        value={value ?? ''}
                        onChange={(e) => onChange(e.target.value)}
                        placeholder={t('qtype.numeric_placeholder')}
                        className="w-full max-w-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-3 font-mono text-base font-bold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {question.numeric_unit && (
                        <span className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200">
                            {question.numeric_unit}
                        </span>
                    )}
                </div>
            </div>
        );
    }

    if (type === 'short_answer') {
        return (
            <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t('qtype.short_answer_prompt')}
                </label>
                <input
                    type="text"
                    dir="auto"
                    disabled={disabled}
                    value={value ?? ''}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={t('qtype.short_answer_placeholder')}
                    className={`w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-3 ${bodyTextSize} ${
                        highContrast ? 'text-black dark:text-white font-medium' : 'text-slate-900 dark:text-slate-100'
                    } focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20`}
                />
            </div>
        );
    }

    if (type === 'essay') {
        const textVal = String(value ?? '');
        const words = textVal.trim() ? textVal.trim().split(/\s+/).length : 0;

        return (
            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('qtype.essay_prompt')}
                    </label>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                        {question.essay_max_points && (
                            <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 font-semibold text-indigo-600 dark:text-indigo-300">
                                {question.essay_max_points} {t('grading.pts')}
                            </span>
                        )}
                        <span>{t('grading.word_count', { count: words })}</span>
                    </div>
                </div>

                {question.essay_rubric && (
                    <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/25 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
                            {t('qtype.essay_rubric_label')}
                        </div>
                        {question.essay_rubric}
                    </div>
                )}

                <textarea
                    rows={7}
                    dir="auto"
                    disabled={disabled}
                    value={textVal}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={t('qtype.essay_placeholder')}
                    className={`w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-3 ${bodyTextSize} leading-relaxed ${
                        highContrast ? 'text-black dark:text-white' : 'text-slate-900 dark:text-slate-100'
                    } focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20`}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('qtype.essay_manual_notice')}
                </p>
            </div>
        );
    }

    if (type === 'ordering') {
        const rawOptions = question.options ?? [];
        const byId = Object.fromEntries(rawOptions.map((o) => [String(o.id), o]));
        const currentIds = String(value || '')
            .split(',')
            .map((s) => s.trim())
            .filter((id) => Boolean(byId[id]));
        const orderedIds =
            currentIds.length === rawOptions.length
                ? currentIds
                : rawOptions.map((o) => String(o.id));

        const moveItem = (fromIdx, toIdx) => {
            if (disabled || toIdx < 0 || toIdx >= orderedIds.length || fromIdx === toIdx) return;
            const next = [...orderedIds];
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved);
            onChange(next.join(','));
        };

        return (
            <div className="space-y-2.5">
                <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {t('qtype.ordering_hint')}
                </div>
                <div className="space-y-2">
                    {orderedIds.map((id, idx) => {
                        const item = byId[id];
                        if (!item) return null;
                        return (
                            <div
                                key={id}
                                draggable={!disabled}
                                onDragStart={() => setDragIndex(idx)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => {
                                    if (dragIndex !== null) {
                                        moveItem(dragIndex, idx);
                                        setDragIndex(null);
                                    }
                                }}
                                className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-3.5 shadow-2xs"
                            >
                                <GripVertical className="h-4 w-4 text-slate-400 shrink-0 cursor-grab" />
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
                                    {idx + 1}
                                </span>
                                <div className="flex-1 text-sm sm:text-base text-slate-800 dark:text-slate-100">
                                    <RichTextRenderer text={item.text} inline />
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        disabled={disabled || idx === 0}
                                        onClick={() => moveItem(idx, idx - 1)}
                                        aria-label={t('qtype.move_up')}
                                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                                    >
                                        <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={disabled || idx === orderedIds.length - 1}
                                        onClick={() => moveItem(idx, idx + 1)}
                                        aria-label={t('qtype.move_down')}
                                        className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                                    >
                                        <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    if (type === 'matching') {
        const leftItems = question.options ?? [];
        const rightChoices = question.matching_choices ?? [];
        const currentMap = {};
        String(value || '')
            .split(',')
            .map((s) => s.trim())
            .filter((entry) => entry.includes(':'))
            .forEach((entry) => {
                const [leftId, rightId] = entry.split(':');
                currentMap[leftId] = rightId;
            });

        const setMatch = (leftId, rightId) => {
            const nextMap = { ...currentMap };
            if (!rightId) {
                delete nextMap[leftId];
            } else {
                nextMap[leftId] = rightId;
            }
            const serialized = Object.entries(nextMap)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([l, r]) => `${l}:${r}`)
                .join(',');
            onChange(serialized);
        };

        return (
            <div className="space-y-3">
                <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {t('qtype.matching_hint')}
                </div>
                <div className="space-y-2.5">
                    {leftItems.map((left, idx) => (
                        <div
                            key={left.id}
                            className="grid sm:grid-cols-12 gap-3 items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 p-3.5"
                        >
                            <div className="sm:col-span-6 flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-100 dark:bg-indigo-500/20 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                                    {idx + 1}
                                </span>
                                <RichTextRenderer text={left.text} inline />
                            </div>
                            <div className="sm:col-span-6">
                                <select
                                    disabled={disabled}
                                    value={currentMap[String(left.id)] ?? ''}
                                    onChange={(e) => setMatch(String(left.id), e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                >
                                    <option value="">{t('qtype.matching_select')}</option>
                                    {rightChoices.map((choice) => (
                                        <option key={choice.id} value={choice.id}>
                                            {choice.text}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    // Choice questions: mcq, true_false, multi_select
    const isMultiSelect = type === 'multi_select';
    const selectedList = String(value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const toggleOption = (optId) => {
        if (disabled) return;
        if (isMultiSelect) {
            const next = selectedList.includes(optId)
                ? selectedList.filter((id) => id !== optId)
                : [...selectedList, optId];
            onChange([...next].sort().join(','));
        } else {
            onChange(optId);
        }
    };

    return (
        <div className="space-y-3">
            {isMultiSelect && (
                <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {t('qtype.multi_select_hint')}
                </div>
            )}

            <div className="space-y-3">
                {(question.options ?? []).map((opt, idx) => {
                    const isSelected = selectedList.includes(opt.id);
                    const displayLabel = POSITIONAL_LETTERS[idx] ?? opt.id.toUpperCase();

                    return (
                        <button
                            key={opt.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => toggleOption(opt.id)}
                            className={`w-full text-start flex items-start gap-3.5 rounded-xl border p-4 transition-all cursor-pointer ${
                                isSelected
                                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-500/15 ring-2 ring-indigo-600/20'
                                    : highContrast
                                      ? 'border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-950 hover:border-slate-900 dark:hover:border-white'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/70 dark:hover:bg-slate-800'
                            }`}
                        >
                            <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold uppercase transition-colors ${
                                    isSelected
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                            >
                                {isMultiSelect && isSelected ? '✓' : displayLabel}
                            </span>
                            <span className={`${bodyTextSize} ${contrastText} leading-snug pt-0.5 flex-1`}>
                                <RichTextRenderer text={opt.text} inline />
                            </span>
                            <span className="hidden sm:inline text-[10px] font-mono text-slate-400 pt-1">
                                [{idx + 1}]
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
