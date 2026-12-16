import { Head, Link, usePage } from '@inertiajs/react';
import { BookOpen, FileText, HelpCircle, ShieldCheck } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function StaticPage({ pageKey = 'privacy', legalContent = {} }) {
    const { t, locale } = usePreferences();
    const { siteSettings } = usePage().props;
    const isAr = locale === 'ar';

    const meta = {
        privacy: {
            title: t('legal.privacy_title'),
            icon: ShieldCheck,
            body: isAr ? legalContent.privacy_ar : legalContent.privacy_en,
        },
        terms: {
            title: t('legal.terms_title'),
            icon: FileText,
            body: isAr ? legalContent.terms_ar : legalContent.terms_en,
        },
        faq: {
            title: t('legal.faq_title'),
            icon: HelpCircle,
            items: legalContent.faq_items ?? [],
        },
    }[pageKey] ?? {
        title: t('legal.privacy_title'),
        icon: ShieldCheck,
        body: legalContent.privacy_en,
    };

    const Icon = meta.icon;

    return (
        <AppLayout>
            <Head title={meta.title} />

            <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                            <Icon className="h-5 w-5" />
                        </span>
                        <div>
                            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                {meta.title}
                            </h1>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {isAr ? siteSettings?.site_name_ar : siteSettings?.site_name_en}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                        {[
                            { key: 'privacy', href: '/privacy', label: t('legal.privacy_title') },
                            { key: 'terms', href: '/terms', label: t('legal.terms_title') },
                            { key: 'faq', href: '/faq', label: t('legal.faq_title') },
                        ].map((nav) => (
                            <Link
                                key={nav.key}
                                href={nav.href}
                                className={`rounded-xl px-3 py-1.5 font-semibold transition-colors ${
                                    pageKey === nav.key
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {nav.label}
                            </Link>
                        ))}
                    </div>
                </div>

                {pageKey === 'faq' ? (
                    <div className="space-y-4">
                        {(meta.items ?? []).length === 0 ? (
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                {t('legal.empty')}
                            </div>
                        ) : (
                            meta.items.map((item, idx) => (
                                <div
                                    key={idx}
                                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-2"
                                >
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {isAr ? item.q_ar || item.q_en : item.q_en || item.q_ar}
                                    </h2>
                                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                                        {isAr ? item.a_ar || item.a_en : item.a_en || item.a_ar}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                ) : (
                    <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
                        <div className="text-sm leading-7 text-slate-700 dark:text-slate-200 whitespace-pre-line">
                            {meta.body || t('legal.empty')}
                        </div>
                    </article>
                )}

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <Link href="/" className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{t('nav.catalog')}</span>
                    </Link>
                    {siteSettings?.support_email && (
                        <a
                            href={`mailto:${siteSettings.support_email}`}
                            dir="ltr"
                            className="font-mono hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                            {siteSettings.support_email}
                        </a>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
