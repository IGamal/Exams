import { usePage } from '@inertiajs/react';
import { Activity } from 'lucide-react';
import { usePreferences } from '../Contexts/PreferencesContext';

export function PrintSectionHeading({ title, subtitle = null }) {
    return (
        <div className="border-b border-slate-300 pb-1.5 mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">{title}</h2>
            {subtitle && <span className="text-[11px] text-slate-500">{subtitle}</span>}
        </div>
    );
}

export function PrintKpiGrid({ items = [] }) {
    return (
        <div className="grid grid-cols-4 gap-3 print-avoid-break">
            {items.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-slate-300 bg-slate-50 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {item.label}
                    </div>
                    <div
                        className={`text-lg font-extrabold mt-0.5 ${item.toneClass || 'text-slate-900'}`}
                        dir={item.ltr ? 'ltr' : undefined}
                    >
                        {item.value}
                    </div>
                    {item.sub && (
                        <div className="text-[10px] text-slate-500 mt-0.5" dir={item.subLtr ? 'ltr' : undefined}>
                            {item.sub}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

export function PrintStatusBadge({ tone = 'neutral', label }) {
    const styles = {
        pass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
        fail: 'border-rose-300 bg-rose-50 text-rose-800',
        progress: 'border-amber-300 bg-amber-50 text-amber-800',
        neutral: 'border-slate-300 bg-slate-100 text-slate-700',
    };

    return (
        <span
            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                styles[tone] || styles.neutral
            }`}
        >
            {label}
        </span>
    );
}

export default function PrintReportShell({
    reportType,
    title,
    subtitle = null,
    meta = [],
    teacherBranding = null,
    children,
}) {
    const { locale, t } = usePreferences();
    const { siteSettings } = usePage().props;

    const siteName =
        locale === 'ar'
            ? siteSettings?.site_name_ar || 'منصة الاختبارات التكيفية'
            : siteSettings?.site_name_en || 'Adaptive Exams';

    const headerName = teacherBranding?.academy_name || siteName;
    const headerTagline = teacherBranding?.academy_tagline || t('footer.tagline');
    const accentColor = teacherBranding?.brand_color || '#4f46e5';
    const footerLabel = teacherBranding?.report_footer_note || headerName;

    const generatedAt = new Date().toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });

    return (
        <div className="hidden print:block text-slate-900 bg-white space-y-5 text-xs leading-normal">
            {/* Official Document Letterhead */}
            <header
                className="border-b-2 pb-3 flex items-start justify-between gap-4 print-avoid-break"
                style={{ borderColor: accentColor }}
            >
                <div className="flex items-center gap-2.5">
                    {teacherBranding?.logo_url ? (
                        <img
                            src={teacherBranding.logo_url}
                            alt={headerName}
                            className="h-10 max-w-[140px] object-contain shrink-0"
                        />
                    ) : (
                        <div
                            className="h-9 w-9 rounded-xl text-white flex items-center justify-center shrink-0"
                            style={{ backgroundColor: accentColor }}
                        >
                            <Activity className="h-5 w-5" />
                        </div>
                    )}
                    <div>
                        <div className="text-sm font-extrabold text-slate-900">{headerName}</div>
                        <div className="text-[10px] font-medium text-slate-500">{headerTagline}</div>
                    </div>
                </div>

                <div className="text-end shrink-0">
                    <div
                        className="inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                        style={{
                            borderColor: accentColor,
                            color: accentColor,
                            backgroundColor: '#f8fafc',
                        }}
                    >
                        {reportType}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1" dir="ltr">
                        {t('report.generated_at')}: {generatedAt}
                    </div>
                </div>
            </header>

            {/* Title & Structured Metadata Strip */}
            <div className="rounded-xl border border-slate-300 bg-slate-50/80 p-4 space-y-2.5 print-avoid-break">
                <div>
                    <h2 className="text-xl font-extrabold text-slate-900 leading-tight">{title}</h2>
                    {subtitle && <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>}
                </div>

                {meta.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1.5 pt-2 border-t border-slate-200 text-[11px]">
                        {meta.map((entry, idx) => (
                            <div key={idx} className="flex items-baseline gap-1.5 min-w-0">
                                <span className="font-bold text-slate-500 shrink-0">{entry.label}:</span>
                                <span
                                    className="font-semibold text-slate-900 truncate"
                                    dir={entry.ltr ? 'ltr' : undefined}
                                >
                                    {entry.value}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Structured Report Sections */}
            <div className="space-y-5">{children}</div>

            {/* Print Document Footer */}
            <footer className="border-t border-slate-300 pt-2.5 flex items-center justify-between text-[10px] text-slate-500 print-avoid-break">
                <span>{footerLabel}</span>
                <span dir="ltr">{generatedAt}</span>
            </footer>
        </div>
    );
}
