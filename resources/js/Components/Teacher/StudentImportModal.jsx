import { router } from '@inertiajs/react';
import { FileSpreadsheet, Mail, Upload, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';

const SAMPLE_CSV = `name,email,headline
Layla Mansour,layla.mansour@exams.test,CS Sophomore
Karim Nabil,karim.nabil@exams.test,Backend Track
Nour El-Din,nour.eldin@exams.test,Data Engineering`;

function splitCsvLine(line) {
    const out = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            out.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    out.push(current.trim());
    return out;
}

function parseStudentsCsv(rawText) {
    const lines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

    if (lines.length === 0) {
        return { rows: [], error: null };
    }

    const parsed = [];
    const seenEmails = new Set();

    lines.forEach((line, index) => {
        const cols = splitCsvLine(line);
        if (cols.length < 2) return;

        const first = cols[0].toLowerCase();
        const second = cols[1].toLowerCase();
        if (index === 0 && (first === 'name' || second === 'email')) {
            return;
        }

        const name = cols[0]?.trim();
        const email = cols[1]?.trim().toLowerCase();
        const headline = cols[2]?.trim() || '';

        if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return;
        }

        if (seenEmails.has(email)) {
            return;
        }
        seenEmails.add(email);

        parsed.push({ name, email, headline });
    });

    if (parsed.length === 0) {
        return { rows: [], error: 'students.import_err_invalid' };
    }

    return { rows: parsed, error: null };
}

export default function StudentImportModal({ groups = [], onClose }) {
    const { t } = usePreferences();

    const [rawText, setRawText] = useState('');
    const [groupId, setGroupId] = useState(groups[0]?.id ? String(groups[0].id) : '');
    const [sendEmail, setSendEmail] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const parsed = useMemo(() => parseStudentsCsv(rawText), [rawText]);

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            setRawText(String(ev.target?.result ?? ''));
        };
        reader.readAsText(file);
    };

    const submitImport = (e) => {
        e.preventDefault();
        if (parsed.rows.length === 0 || submitting) return;

        setSubmitting(true);
        router.post(
            '/studio/students/import',
            {
                students: parsed.rows,
                group_id: groupId || null,
                send_email: sendEmail,
            },
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
                onSuccess: () => onClose?.(),
            }
        );
    };

    return (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                    <FileSpreadsheet className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('students.import_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('students.import_sub')}</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <form onSubmit={submitImport} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4 items-end">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('students.assign_group')}
                        </label>
                        <select
                            value={groupId}
                            onChange={(e) => setGroupId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                        >
                            <option value="">{t('students.no_group')}</option>
                            {groups.map((grp) => (
                                <option key={grp.id} value={String(grp.id)}>
                                    {grp.name} ({grp.code})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <button
                            type="button"
                            onClick={() => setRawText(SAMPLE_CSV)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            {t('teacher.import_load_sample')}
                        </button>
                        <label className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/30 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer">
                            <Upload className="h-3.5 w-3.5" />
                            {t('teacher.import_choose_file')}
                            <input
                                type="file"
                                accept=".csv,.txt,text/csv"
                                onChange={handleFileUpload}
                                className="hidden"
                            />
                        </label>
                    </div>
                </div>

                <div>
                    <textarea
                        rows={6}
                        dir="ltr"
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        placeholder={SAMPLE_CSV}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    {parsed.error && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{t(parsed.error)}</p>
                    )}
                    {parsed.rows.length > 0 && (
                        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5 inline-flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5" />
                            {t('students.import_ready_count', { count: parsed.rows.length })}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={sendEmail}
                            onChange={(e) => setSendEmail(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                        />
                        <Mail className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>{t('students.send_email_toggle')}</span>
                    </label>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                            {t('teacher.cancel')}
                        </button>
                        <button
                            type="submit"
                            disabled={parsed.rows.length === 0 || submitting}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {t('students.import_submit', { count: parsed.rows.length })}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
