import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function PaginationControls({ paginator, onPageChange }) {
    const { t } = usePreferences();

    if (!paginator || paginator.total === 0) {
        return null;
    }

    const { current_page: current, last_page: last, total, from, to } = paginator;

    if (last <= 1) {
        return (
            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{t('pagination.showing', { from: from ?? 0, to: to ?? 0, total })}</span>
                <span className="font-mono">{t('pagination.page_of', { current, last })}</span>
            </div>
        );
    }

    const pages = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(last, current + 2);
    for (let i = start; i <= end; i += 1) {
        pages.push(i);
    }

    return (
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>{t('pagination.showing', { from: from ?? 0, to: to ?? 0, total })}</span>

            <div className="flex items-center gap-1">
                <button
                    type="button"
                    disabled={current <= 1}
                    onClick={() => onPageChange(current - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                    <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{t('pagination.prev')}</span>
                </button>

                {start > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={() => onPageChange(1)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-mono font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            1
                        </button>
                        {start > 2 && <span className="px-1 text-slate-400">…</span>}
                    </>
                )}

                {pages.map((page) => (
                    <button
                        key={page}
                        type="button"
                        onClick={() => onPageChange(page)}
                        className={`rounded-lg px-2.5 py-1 font-mono font-semibold cursor-pointer transition-colors ${
                            page === current
                                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                    >
                        {page}
                    </button>
                ))}

                {end < last && (
                    <>
                        {end < last - 1 && <span className="px-1 text-slate-400">…</span>}
                        <button
                            type="button"
                            onClick={() => onPageChange(last)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-mono font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            {last}
                        </button>
                    </>
                )}

                <button
                    type="button"
                    disabled={current >= last}
                    onClick={() => onPageChange(current + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                    <span>{t('pagination.next')}</span>
                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </button>
            </div>
        </div>
    );
}
