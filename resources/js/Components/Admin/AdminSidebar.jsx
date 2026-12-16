import { Link } from '@inertiajs/react';
import {
    Activity,
    Award,
    BookOpen,
    Cpu,
    Crown,
    ExternalLink,
    FileText,
    GraduationCap,
    History,
    Layers,
    Megaphone,
    Settings,
    Shield,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { useSidebarDrawer } from '../../Layouts/AppLayout';

export default function AdminSidebar({
    activeSection = 'overview',
    onSelectSection = null,
    counts = {},
    children,
}) {
    const { t, isRtl } = usePreferences();
    const drawerCtx = useSidebarDrawer();
    const [localOpen, setLocalOpen] = useState(false);

    const mobileOpen = drawerCtx ? drawerCtx.drawerOpen : localOpen;
    const setMobileOpen = drawerCtx ? drawerCtx.setDrawerOpen : setLocalOpen;

    useEffect(() => {
        if (!drawerCtx) return undefined;
        drawerCtx.setHasCustomDrawer(true);
        return () => {
            drawerCtx.setHasCustomDrawer(false);
            drawerCtx.setDrawerOpen(false);
        };
    }, [drawerCtx?.setHasCustomDrawer, drawerCtx?.setDrawerOpen]);

    const sections = [
        {
            id: 'platform',
            title: t('admin.section_platform'),
            items: [
                {
                    id: 'overview',
                    label: t('admin.tab_overview'),
                    icon: Activity,
                },
            ],
        },
        {
            id: 'people',
            title: t('admin.section_people'),
            items: [
                {
                    id: 'users',
                    label: t('admin.nav_users'),
                    icon: Users,
                    badge: counts.users ?? 0,
                },
                {
                    id: 'groups',
                    label: t('admin.nav_groups'),
                    icon: Layers,
                    badge: counts.groups ?? 0,
                },
                {
                    id: 'notifications',
                    label: t('admin.nav_notifications'),
                    icon: Megaphone,
                },
            ],
        },
        {
            id: 'content',
            title: t('admin.section_content'),
            items: [
                {
                    id: 'topics',
                    label: t('admin.nav_topics'),
                    icon: Layers,
                    badge: counts.topics ?? 0,
                },
                {
                    id: 'exams',
                    label: t('admin.nav_exams'),
                    icon: BookOpen,
                    badge: counts.exams ?? 0,
                },
                {
                    id: 'attempts',
                    label: t('admin.nav_attempts'),
                    icon: FileText,
                    badge: counts.attempts ?? 0,
                },
                {
                    id: 'certificates',
                    label: t('admin.nav_certificates'),
                    icon: Award,
                    badge: counts.certificates ?? 0,
                },
                {
                    id: 'moderation',
                    label: t('admin.nav_moderation'),
                    icon: ShieldAlert,
                    badge: counts.moderation ?? 0,
                },
                {
                    id: 'ai_governance',
                    label: t('admin.nav_ai_governance'),
                    icon: Sparkles,
                },
            ],
        },
        {
            id: 'config',
            title: t('admin.section_config'),
            items: [
                {
                    id: 'subscriptions',
                    label: t('admin.nav_subscriptions'),
                    icon: Crown,
                    badge: counts.subscriptions ?? 0,
                },
                {
                    id: 'audit',
                    label: t('admin.nav_audit'),
                    icon: History,
                    badge: counts.audit_logs ?? 0,
                },
                {
                    id: 'trash',
                    label: t('admin.nav_trash'),
                    icon: Trash2,
                    badge: counts.trash > 0 ? counts.trash : undefined,
                },
                {
                    id: 'system',
                    label: t('admin.nav_system'),
                    icon: Cpu,
                    badge: counts.failed_jobs > 0 ? counts.failed_jobs : undefined,
                    badgeTone: counts.failed_jobs > 0 ? 'danger' : 'neutral',
                },
                {
                    id: 'settings',
                    label: t('admin.tab_settings'),
                    icon: Settings,
                },
            ],
        },
    ];

    const renderNavContent = () => (
        <div className="flex flex-col h-full justify-between gap-5">
            <div className="space-y-5">
                {/* Sidebar Header Card */}
                <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                            <Shield className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {t('admin.title')}
                            </div>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
                                {t('admin.badge')}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Grouped Admin Sections */}
                {sections.map((section) => (
                    <div key={section.id} className="space-y-1">
                        <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            {section.title}
                        </div>
                        <nav className="space-y-0.5">
                            {section.items.map((item) => {
                                const Icon = item.icon;
                                const isActive = activeSection === item.id;

                                const badgeClasses =
                                    item.badgeTone === 'danger'
                                        ? isActive
                                            ? 'bg-rose-400/30 text-white'
                                            : 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                        : isActive
                                          ? 'bg-white/20 text-white'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

                                const inner = (
                                    <>
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <Icon className="h-4 w-4 shrink-0" />
                                            <span className="truncate">{item.label}</span>
                                        </span>
                                        {item.badge !== undefined && (
                                            <span
                                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold font-mono shrink-0 ${badgeClasses}`}
                                            >
                                                {item.badge}
                                            </span>
                                        )}
                                    </>
                                );

                                if (item.href) {
                                    return (
                                        <Link
                                            key={item.id}
                                            href={item.href}
                                            onClick={() => setMobileOpen(false)}
                                            className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                isActive
                                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                                            }`}
                                        >
                                            {inner}
                                        </Link>
                                    );
                                }

                                if (onSelectSection) {
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => {
                                                setMobileOpen(false);
                                                onSelectSection(item.id);
                                            }}
                                            className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                                isActive
                                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                                            }`}
                                        >
                                            {inner}
                                        </button>
                                    );
                                }

                                return (
                                    <Link
                                        key={item.id}
                                        href={`/admin/${item.id}`}
                                        onClick={() => setMobileOpen(false)}
                                        className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                                    >
                                        {inner}
                                    </Link>
                                );
                            })}
                        </nav>
                    </div>
                ))}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <Link
                    href="/teacher"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <span>{t('nav.teacher')}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <Link
                    href="/student"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <span>{t('nav.student_hub')}</span>
                    <GraduationCap className="h-3.5 w-3.5" />
                </Link>
                <Link
                    href="/verify"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <span>{t('nav.verify')}</span>
                    <ShieldCheck className="h-3.5 w-3.5" />
                </Link>
                <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <span>{t('nav.catalog')}</span>
                    <span className="rtl:rotate-180">→</span>
                </Link>
            </div>
        </div>
    );

    return (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
            {/* Mobile Drawer (opened by the three-lines button next to the website name) */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div
                        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
                        onClick={() => setMobileOpen(false)}
                    />
                    <aside
                        className={`fixed inset-y-0 z-10 w-72 max-w-[85vw] h-full overflow-y-auto bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-5 shadow-xl ${
                            isRtl ? 'right-0 border-l' : 'left-0 border-r'
                        }`}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                {t('admin.title')}
                            </span>
                            <button
                                type="button"
                                onClick={() => setMobileOpen(false)}
                                aria-label={t('teacher.close_form')}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {renderNavContent()}
                    </aside>
                </div>
            )}

            {/* Desktop Sidebar + Main Section Workspace */}
            <div className="flex flex-col lg:flex-row gap-6 lg:gap-7 items-start">
                <aside className="hidden lg:block w-64 xl:w-68 shrink-0 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                    {renderNavContent()}
                </aside>

                <div className="flex-1 min-w-0 w-full space-y-6">{children}</div>
            </div>
        </div>
    );
}
