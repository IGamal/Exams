import { router } from '@inertiajs/react';
import { Accessibility, CalendarClock, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function AccommodationsCard({
    mode = 'exam', // 'exam' | 'student'
    exam = null,
    student = null,
    accommodations = [],
    availableStudents = [],
    managedExams = [],
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();

    const [selectedExamId, setSelectedExamId] = useState(
        mode === 'exam' ? String(exam?.id ?? '') : String(managedExams[0]?.id ?? '')
    );
    const [selectedStudentId, setSelectedStudentId] = useState(
        mode === 'student' ? String(student?.id ?? '') : String(availableStudents[0]?.id ?? '')
    );
    const [studentEmail, setStudentEmail] = useState('');
    const [timeMultiplier, setTimeMultiplier] = useState('1.5');
    const [extraMinutes, setExtraMinutes] = useState('0');
    const [extraAttempts, setExtraAttempts] = useState('1');
    const [customClosesAt, setCustomClosesAt] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = (e) => {
        e.preventDefault();
        const targetExamId = mode === 'exam' ? exam?.id : Number(selectedExamId);
        if (!targetExamId || saving) return;

        const payload = {
            time_multiplier: Number(timeMultiplier) || 1.0,
            extra_minutes: Math.max(0, Number(extraMinutes) || 0),
            extra_attempts: Math.max(0, Number(extraAttempts) || 0),
            custom_closes_at: customClosesAt || null,
            notes: notes.trim() || null,
        };

        if (mode === 'student') {
            payload.user_id = student.id;
        } else if (studentEmail.trim() !== '') {
            payload.email = studentEmail.trim();
        } else if (selectedStudentId) {
            payload.user_id = Number(selectedStudentId);
        }

        setSaving(true);
        router.post(`/studio/exams/${targetExamId}/accommodations`, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setStudentEmail('');
                setNotes('');
                setCustomClosesAt('');
            },
            onFinish: () => setSaving(false),
        });
    };

    const handleDelete = async (acc) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('acc.delete_confirm'),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/exams/${acc.exam_id}/accommodations/${acc.id}`, {
                preserveScroll: true,
            });
        }
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-5">
            <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Accessibility className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    {t('acc.title')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('acc.subtitle')}</p>
            </div>

            {/* Grant / Update Form */}
            <form
                onSubmit={handleSubmit}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35 p-4 space-y-3"
            >
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {mode === 'exam' ? (
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('acc.select_student')}
                            </label>
                            {availableStudents.length > 0 ? (
                                <select
                                    value={selectedStudentId}
                                    onChange={(e) => setSelectedStudentId(e.target.value)}
                                    className={inputClass}
                                >
                                    {availableStudents.map((s) => (
                                        <option key={s.id} value={String(s.id)}>
                                            {s.name} ({s.email})
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    type="email"
                                    required
                                    value={studentEmail}
                                    onChange={(e) => setStudentEmail(e.target.value)}
                                    placeholder="student@example.com"
                                    className={inputClass}
                                />
                            )}
                        </div>
                    ) : (
                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('acc.select_exam')}
                            </label>
                            <select
                                value={selectedExamId}
                                onChange={(e) => setSelectedExamId(e.target.value)}
                                className={inputClass}
                                required
                            >
                                {managedExams.map((ex) => (
                                    <option key={ex.id} value={String(ex.id)}>
                                        {ex.title} ({ex.time_limit_minutes}m)
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('acc.time_multiplier')}
                        </label>
                        <select
                            value={timeMultiplier}
                            onChange={(e) => setTimeMultiplier(e.target.value)}
                            className={inputClass}
                        >
                            <option value="1">1.0× ({t('acc.standard_time')})</option>
                            <option value="1.25">1.25× (+25%)</option>
                            <option value="1.5">1.5× (+50%)</option>
                            <option value="2">2.0× (+100%)</option>
                            <option value="3">3.0× (+200%)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('acc.extra_minutes')}
                        </label>
                        <input
                            type="number"
                            min={0}
                            max={240}
                            dir="ltr"
                            value={extraMinutes}
                            onChange={(e) => setExtraMinutes(e.target.value)}
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('acc.extra_attempts')}
                        </label>
                        <input
                            type="number"
                            min={0}
                            max={20}
                            dir="ltr"
                            value={extraAttempts}
                            onChange={(e) => setExtraAttempts(e.target.value)}
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('acc.custom_closes_at')}
                        </label>
                        <input
                            type="datetime-local"
                            dir="ltr"
                            value={customClosesAt}
                            onChange={(e) => setCustomClosesAt(e.target.value)}
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('acc.notes')}
                        </label>
                        <input
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder={t('acc.notes_placeholder')}
                            className={inputClass}
                        />
                    </div>
                </div>

                {mode === 'exam' && availableStudents.length > 0 && (
                    <div>
                        <input
                            type="email"
                            value={studentEmail}
                            onChange={(e) => setStudentEmail(e.target.value)}
                            placeholder={t('acc.or_student_email')}
                            className={inputClass}
                        />
                    </div>
                )}

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={saving || (mode === 'student' && managedExams.length === 0)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {saving ? t('grading.saving') : t('acc.save_btn')}
                    </button>
                </div>
            </form>

            {/* Active Accommodations List */}
            {accommodations.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-4 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    {t('acc.empty')}
                </div>
            ) : (
                <div className="space-y-2.5">
                    {accommodations.map((acc) => (
                        <div
                            key={acc.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 p-3.5"
                        >
                            <div className="space-y-1 min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                    {mode === 'exam'
                                        ? `${acc.student?.name ?? 'Student'} (${acc.student?.email ?? ''})`
                                        : acc.exam_title ?? `Exam #${acc.exam_id}`}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-800/60 px-2.5 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
                                        <Clock className="h-3 w-3" />
                                        <span dir="ltr">
                                            {acc.time_multiplier}×
                                            {acc.extra_minutes > 0 ? ` +${acc.extra_minutes}m` : ''}
                                            {acc.effective_time_limit_minutes
                                                ? ` (${acc.effective_time_limit_minutes}m)`
                                                : ''}
                                        </span>
                                    </span>

                                    {acc.extra_attempts > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                            <Repeat className="h-3 w-3" />
                                            +{acc.extra_attempts} {t('acc.attempts_suffix')}
                                        </span>
                                    )}

                                    {acc.custom_closes_at && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200/70 dark:border-amber-800/60 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                                            <CalendarClock className="h-3 w-3" />
                                            {new Date(acc.custom_closes_at).toLocaleString(
                                                locale === 'ar' ? 'ar-EG' : 'en-US'
                                            )}
                                        </span>
                                    )}
                                </div>
                                {acc.notes && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{acc.notes}</p>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => handleDelete(acc)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
                            >
                                <Trash2 className="h-3 w-3" />
                                {t('teacher.delete')}
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
