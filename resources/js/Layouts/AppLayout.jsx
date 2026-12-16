import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertCircle,
    Bell,
    BookOpen,
    CheckCheck,
    CheckCircle2,
    ChevronDown,
    Crown,
    FlaskConical,
    Globe,
    GraduationCap,
    LogOut,
    Megaphone,
    Menu,
    Moon,
    Shield,
    ShieldCheck,
    Sparkles,
    Sun,
    UserCog,
    Wrench,
    X,
} from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../Contexts/FeedbackContext';
import { usePreferences } from '../Contexts/PreferencesContext';
import { ALERT_DISMISS_MS, useAutoDismiss } from '../hooks/useAutoDismiss';
import { translateFlashMessage } from '../i18n/translateFlash';

const SidebarDrawerContext = createContext(null);

export function useSidebarDrawer() {
    return useContext(SidebarDrawerContext);
}

export default function AppLayout({ children }) {
    const page = usePage();
    const { auth, flash, siteSettings, notifications } = page.props;
    const { isDark, toggleTheme, locale, toggleLocale, isRtl, t } = usePreferences();
    const toast = useToast();
    const user = auth?.user;
    const currentUrl =
        typeof window !== 'undefined'
            ? window.location.pathname
            : String(page.url || '/').split('?')[0];

    const [menuOpen, setMenuOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [hasCustomDrawer, setHasCustomDrawer] = useState(false);
    const [flashTick, setFlashTick] = useState(0);
    const [visibleFlash, setVisibleFlash] = useState(() => ({
        success: flash?.success ?? null,
        error: flash?.error ?? null,
    }));
    const menuRef = useRef(null);
    const notifRef = useRef(null);

    useEffect(() => {
        const removeListener = router.on('success', () => {
            setFlashTick((n) => n + 1);
        });
        return () => removeListener();
    }, []);

    useEffect(() => {
        setVisibleFlash({
            success: flash?.success ?? null,
            error: flash?.error ?? null,
        });
    }, [flash?.success, flash?.error, flashTick]);

    useAutoDismiss(
        Boolean(visibleFlash.success),
        () => setVisibleFlash((prev) => ({ ...prev, success: null })),
        ALERT_DISMISS_MS,
        `${flashTick}:${visibleFlash.success ?? ''}`
    );

    useAutoDismiss(
        Boolean(visibleFlash.error),
        () => setVisibleFlash((prev) => ({ ...prev, error: null })),
        ALERT_DISMISS_MS,
        `${flashTick}:${visibleFlash.error ?? ''}`
    );

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setMenuOpen(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setNotifOpen(false);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') {
                setMenuOpen(false);
                setNotifOpen(false);
                setDrawerOpen(false);
            }
        };
        document.addEventListener('pointerdown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('pointerdown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, []);

    const drawerContextValue = useMemo(
        () => ({
            drawerOpen,
            setDrawerOpen,
            hasCustomDrawer,
            setHasCustomDrawer,
        }),
        [drawerOpen, hasCustomDrawer]
    );

    const siteName =
        locale === 'ar'
            ? siteSettings?.site_name_ar || 'منصة الاختبارات التكيفية'
            : siteSettings?.site_name_en || 'Adaptive Exams';

    const announcement =
        locale === 'ar' ? siteSettings?.announcement_ar : siteSettings?.announcement_en;

    const handleLogout = () => {
        setMenuOpen(false);
        setDrawerOpen(false);
        router.post('/logout');
    };

    const renderAvatar = (sizeClass = 'h-7 w-7 text-xs') => (
        <div
            className={`${sizeClass} rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold shrink-0 ring-1 ring-indigo-500/15`}
        >
            {user?.avatar_url ? (
                <img src={user.avatar_url} alt={user.name} className="h-full w-full object-cover" />
            ) : (
                user?.name?.charAt(0)?.toUpperCase() ?? 'U'
            )}
        </div>
    );

    return (
        <SidebarDrawerContext.Provider value={drawerContextValue}>
            <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200 print:min-h-0 print:block print:bg-white print:text-slate-900">
                {siteSettings?.maintenance_mode && (
                    <div className="bg-amber-500/15 dark:bg-amber-500/20 border-b border-amber-500/30 text-amber-900 dark:text-amber-200 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 print:hidden">
                        <Wrench className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('maintenance.banner')}</span>
                    </div>
                )}

                {announcement && (
                    <div className="bg-indigo-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 print:hidden">
                        <Megaphone className="h-3.5 w-3.5 shrink-0" />
                        <span>{announcement}</span>
                    </div>
                )}

                {user && !user.email_verified && !currentUrl.startsWith('/email/verify') && (
                    <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-center gap-3 print:hidden">
                        <span>{t('auth.verify_banner')}</span>
                        <button
                            type="button"
                            onClick={() => router.post('/email/verification-notification', {}, { preserveScroll: true })}
                            className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                            {t('auth.verify_resend_short')}
                        </button>
                    </div>
                )}

                {user && user.teacher_approval_status === 'pending' && (
                    <div className="bg-sky-50 dark:bg-sky-950/60 border-b border-sky-200 dark:border-sky-800/60 text-sky-900 dark:text-sky-200 px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 print:hidden">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                        <span>{t('auth.teacher_pending_banner')}</span>
                    </div>
                )}

                <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md print:hidden">
                    <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
                        <div className="flex items-center gap-2 sm:gap-3 xl:gap-4 min-w-0 flex-1">
                            {/* Three-lines Sidebar Toggle next to website name */}
                            <button
                                type="button"
                                onClick={() => setDrawerOpen((prev) => !prev)}
                                aria-label={t('teacher.sidebar_menu')}
                                title={t('teacher.sidebar_menu')}
                                className="lg:hidden inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
                            >
                                <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
                            </button>

                            <Link href="/" className="flex items-center gap-2 group min-w-0 flex-1 lg:flex-initial">
                                {siteSettings?.logo_url ? (
                                    <img
                                        src={siteSettings.logo_url}
                                        alt={siteName}
                                        className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm shrink-0"
                                    />
                                ) : (
                                    <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-600/20 group-hover:bg-indigo-700 transition-colors shrink-0">
                                        <Activity className="h-4 w-4 sm:h-5 sm:w-5" />
                                    </div>
                                )}
                                <div className="leading-tight flex items-center gap-1.5 min-w-0 flex-1 lg:flex-initial">
                                    <span className="font-bold tracking-tight text-slate-900 dark:text-white text-sm sm:text-base xl:text-lg truncate block lg:max-w-[165px] xl:max-w-[230px]">
                                        {siteName}
                                    </span>
                                    <span className="hidden 2xl:inline-flex items-center rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-600/15 dark:ring-indigo-400/25 shrink-0">
                                        {t('app.badge')}
                                    </span>
                                </div>
                            </Link>

                            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                                <Link
                                    href="/"
                                    className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                        currentUrl === '/'
                                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                                    }`}
                                >
                                    <BookOpen className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
                                    <span>{t('nav.catalog')}</span>
                                </Link>

                                {user && (
                                    <Link
                                        href="/student"
                                        className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                            currentUrl.startsWith('/student')
                                                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                                        }`}
                                    >
                                        <GraduationCap className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
                                        <span>{t('nav.student_hub')}</span>
                                    </Link>
                                )}

                                <Link
                                    href="/verify"
                                    className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                        currentUrl.startsWith('/verify')
                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                                    }`}
                                >
                                    <ShieldCheck className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
                                    <span>{t('nav.verify')}</span>
                                </Link>

                                <Link
                                    href="/subscription"
                                    className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                        currentUrl.startsWith('/subscription') || currentUrl.startsWith('/pricing')
                                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                                    }`}
                                >
                                    <Crown className="h-3.5 w-3.5 xl:h-4 xl:w-4 text-amber-500 shrink-0" />
                                    <span>{t('nav.plans')}</span>
                                </Link>

                                {user?.is_instructor && (
                                    <Link
                                        href="/teacher"
                                        className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                            currentUrl.startsWith('/teacher') || currentUrl.startsWith('/studio')
                                                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                                        }`}
                                    >
                                        <FlaskConical className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
                                        <span>{t('nav.teacher')}</span>
                                    </Link>
                                )}

                                {user?.is_admin && (
                                    <Link
                                        href="/admin"
                                        className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                                            currentUrl.startsWith('/admin')
                                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                                        }`}
                                    >
                                        <Shield className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
                                        <span>{t('nav.admin')}</span>
                                    </Link>
                                )}
                            </nav>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                            {/* Language Toggle */}
                            <button
                                type="button"
                                onClick={toggleLocale}
                                aria-label={t('nav.lang_switch')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                                <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                <span>{t('nav.lang_switch')}</span>
                            </button>

                            {/* Dark / Light Mode Toggle */}
                            <button
                                type="button"
                                onClick={toggleTheme}
                                aria-label={isDark ? t('nav.theme_light') : t('nav.theme_dark')}
                                title={isDark ? t('nav.theme_light') : t('nav.theme_dark')}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
                            >
                                {isDark ? (
                                    <Sun className="h-4 w-4 text-amber-400" />
                                ) : (
                                    <Moon className="h-4 w-4 text-slate-600" />
                                )}
                            </button>

                            {user && (
                                <div className="relative shrink-0" ref={notifRef}>
                                    <button
                                        type="button"
                                        onClick={() => setNotifOpen((prev) => !prev)}
                                        aria-label={t('notif.heading')}
                                        aria-expanded={notifOpen}
                                        className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
                                    >
                                        <Bell className="h-4 w-4" />
                                        {(notifications?.unread_count ?? 0) > 0 && (
                                            <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                                                {notifications.unread_count > 9
                                                    ? '9+'
                                                    : notifications.unread_count}
                                            </span>
                                        )}
                                    </button>

                                    {notifOpen && (
                                        <div className="fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:end-0 sm:mt-2 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
                                            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                                                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                                    <Bell className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                                    {t('notif.heading')}
                                                </span>
                                                {(notifications?.unread_count ?? 0) > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.post(
                                                                '/notifications/read-all',
                                                                {},
                                                                { preserveScroll: true }
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                                    >
                                                        <CheckCheck className="h-3 w-3" />
                                                        {t('notif.mark_all_read')}
                                                    </button>
                                                )}
                                            </div>

                                            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                                                {(notifications?.items ?? []).length === 0 ? (
                                                    <div className="px-4 py-8 text-center text-xs text-slate-400">
                                                        {t('notif.empty')}
                                                    </div>
                                                ) : (
                                                    notifications.items.map((item) => {
                                                        const isUnread = !item.read_at;
                                                        const title =
                                                            locale === 'ar'
                                                                ? item.title_ar
                                                                : item.title_en;
                                                        const body =
                                                            locale === 'ar'
                                                                ? item.body_ar
                                                                : item.body_en;

                                                        return (
                                                            <button
                                                                key={item.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setNotifOpen(false);
                                                                    router.post(
                                                                        `/notifications/${item.id}/read`,
                                                                        {},
                                                                        {
                                                                            preserveScroll: true,
                                                                            onFinish: () => {
                                                                                if (item.action_url) {
                                                                                    router.visit(
                                                                                        item.action_url
                                                                                    );
                                                                                }
                                                                            },
                                                                        }
                                                                    );
                                                                }}
                                                                className={`w-full text-start px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-start gap-2.5 cursor-pointer ${
                                                                    isUnread
                                                                        ? 'bg-indigo-50/40 dark:bg-indigo-950/25'
                                                                        : ''
                                                                }`}
                                                            >
                                                                <span
                                                                    className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                                                                        isUnread
                                                                            ? 'bg-indigo-600'
                                                                            : 'bg-slate-300 dark:bg-slate-700'
                                                                    }`}
                                                                />
                                                                <div className="min-w-0 flex-1 space-y-0.5">
                                                                    <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                                                        {title}
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                                                                        {body}
                                                                    </div>
                                                                    {item.created_at && (
                                                                        <div className="text-[10px] text-slate-400">
                                                                            {new Date(
                                                                                item.created_at
                                                                            ).toLocaleString(
                                                                                locale === 'ar'
                                                                                    ? 'ar-EG'
                                                                                    : 'en-US'
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </button>
                                                        );
                                                    })
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {user ? (
                                <div className="relative shrink-0" ref={menuRef}>
                                    <button
                                        type="button"
                                        onClick={() => setMenuOpen((prev) => !prev)}
                                        aria-expanded={menuOpen}
                                        aria-haspopup="menu"
                                        className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 ps-1 pe-2 sm:ps-1.5 sm:pe-2.5 py-1 transition-colors cursor-pointer"
                                    >
                                        {renderAvatar('h-6 w-6 sm:h-7 sm:w-7 text-xs')}
                                        <div className="hidden sm:flex lg:hidden xl:flex text-xs leading-tight items-center gap-1.5">
                                            <span className="font-semibold text-slate-800 dark:text-slate-100 max-w-[100px] xl:max-w-[125px] truncate">
                                                {user.name}
                                            </span>
                                            <span className="hidden 2xl:inline text-slate-400">·</span>
                                            <span className="hidden 2xl:inline uppercase tracking-wider text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                                {t(`role.${user.role}`)}
                                            </span>
                                        </div>
                                        <ChevronDown
                                            className={`h-3.5 w-3.5 text-slate-500 dark:text-slate-400 transition-transform shrink-0 ${
                                                menuOpen ? 'rotate-180' : ''
                                            }`}
                                        />
                                    </button>

                                    {menuOpen && (
                                        <div
                                            role="menu"
                                            className="absolute end-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-2 z-50"
                                        >
                                            <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
                                                {renderAvatar('h-9 w-9 text-sm')}
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                        {user.name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                                        {user.email}
                                                    </div>
                                                    <span className="inline-block mt-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                                                        {t(`role.${user.role}`)}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="py-1.5 px-1.5 space-y-0.5">
                                                <Link
                                                    href="/account"
                                                    onClick={() => setMenuOpen(false)}
                                                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                        currentUrl.startsWith('/account')
                                                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <UserCog className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                                    <span>{t('nav.edit_account')}</span>
                                                </Link>

                                                <Link
                                                    href="/subscription"
                                                    onClick={() => setMenuOpen(false)}
                                                    className={`flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                        currentUrl.startsWith('/subscription') ||
                                                        currentUrl.startsWith('/pricing')
                                                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <span className="flex items-center gap-2.5">
                                                        <Crown className="h-4 w-4 text-amber-500" />
                                                        <span>{t('nav.plans')}</span>
                                                    </span>
                                                    <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                                                        {user?.subscription?.is_pro ? 'PRO' : 'FREE'}
                                                    </span>
                                                </Link>

                                                <Link
                                                    href="/"
                                                    onClick={() => setMenuOpen(false)}
                                                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                        currentUrl === '/'
                                                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <BookOpen className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                                                    <span>{t('nav.catalog')}</span>
                                                </Link>

                                                <Link
                                                    href="/student"
                                                    onClick={() => setMenuOpen(false)}
                                                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                        currentUrl.startsWith('/student')
                                                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                                    <span>{t('nav.student_hub')}</span>
                                                </Link>

                                                <Link
                                                    href="/verify"
                                                    onClick={() => setMenuOpen(false)}
                                                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                        currentUrl.startsWith('/verify')
                                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                    }`}
                                                >
                                                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                    <span>{t('nav.verify')}</span>
                                                </Link>

                                                {user.is_instructor && (
                                                    <Link
                                                        href="/teacher"
                                                        onClick={() => setMenuOpen(false)}
                                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                            currentUrl.startsWith('/teacher') ||
                                                            currentUrl.startsWith('/studio')
                                                                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        <FlaskConical className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                                        <span>{t('nav.teacher')}</span>
                                                    </Link>
                                                )}

                                                {user.is_admin && (
                                                    <Link
                                                        href="/admin"
                                                        onClick={() => setMenuOpen(false)}
                                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                                            currentUrl.startsWith('/admin')
                                                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                        <span>{t('nav.admin')}</span>
                                                    </Link>
                                                )}
                                            </div>

                                            <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1.5 px-1.5">
                                                <button
                                                    type="button"
                                                    onClick={handleLogout}
                                                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                                >
                                                    <LogOut className="h-4 w-4" />
                                                    <span>{t('nav.sign_out')}</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                                    <Link
                                        href="/login"
                                        className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                                    >
                                        {t('nav.sign_in')}
                                    </Link>
                                    <Link
                                        href="/register"
                                        className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors whitespace-nowrap"
                                    >
                                        <Sparkles className="h-3.5 w-3.5" />
                                        <span>{t('nav.get_started')}</span>
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* Default Mobile Navigation Drawer (when not on a TeacherSidebar page) */}
                {drawerOpen && !hasCustomDrawer && (
                    <div className="fixed inset-0 z-50 lg:hidden">
                        <div
                            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
                            onClick={() => setDrawerOpen(false)}
                        />
                        <aside
                            className={`fixed inset-y-0 z-10 w-72 max-w-[85vw] h-full overflow-y-auto bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-5 shadow-xl flex flex-col justify-between ${
                                isRtl ? 'right-0 border-l' : 'left-0 border-r'
                            }`}
                        >
                            <div className="space-y-5">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                        {siteName}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setDrawerOpen(false)}
                                        aria-label={t('teacher.close_form')}
                                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

                                <nav className="space-y-1">
                                    <Link
                                        href="/"
                                        onClick={() => setDrawerOpen(false)}
                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                            currentUrl === '/'
                                                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <BookOpen className="h-4 w-4 shrink-0" />
                                        <span>{t('nav.catalog')}</span>
                                    </Link>

                                    {user && (
                                        <Link
                                            href="/student"
                                            onClick={() => setDrawerOpen(false)}
                                            className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                                currentUrl.startsWith('/student')
                                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            <GraduationCap className="h-4 w-4 shrink-0" />
                                            <span>{t('nav.student_hub')}</span>
                                        </Link>
                                    )}

                                    <Link
                                        href="/verify"
                                        onClick={() => setDrawerOpen(false)}
                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                            currentUrl.startsWith('/verify')
                                                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <ShieldCheck className="h-4 w-4 shrink-0" />
                                        <span>{t('nav.verify')}</span>
                                    </Link>

                                    <Link
                                        href="/subscription"
                                        onClick={() => setDrawerOpen(false)}
                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                            currentUrl.startsWith('/subscription') || currentUrl.startsWith('/pricing')
                                                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <Crown className="h-4 w-4 text-amber-500 shrink-0" />
                                        <span>{t('nav.plans')}</span>
                                    </Link>

                                    {user?.is_instructor && (
                                        <Link
                                            href="/teacher"
                                            onClick={() => setDrawerOpen(false)}
                                            className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                                currentUrl.startsWith('/teacher') || currentUrl.startsWith('/studio')
                                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            <FlaskConical className="h-4 w-4 shrink-0" />
                                            <span>{t('nav.teacher')}</span>
                                        </Link>
                                    )}

                                    {user?.is_admin && (
                                        <Link
                                            href="/admin"
                                            onClick={() => setDrawerOpen(false)}
                                            className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                                currentUrl.startsWith('/admin')
                                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            <Shield className="h-4 w-4 shrink-0" />
                                            <span>{t('nav.admin')}</span>
                                        </Link>
                                    )}

                                    {user && (
                                        <Link
                                            href="/account"
                                            onClick={() => setDrawerOpen(false)}
                                            className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                                                currentUrl.startsWith('/account')
                                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            <UserCog className="h-4 w-4 shrink-0" />
                                            <span>{t('nav.edit_account')}</span>
                                        </Link>
                                    )}
                                </nav>
                            </div>

                            {user ? (
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-t border-slate-100 dark:border-slate-800 pt-4 cursor-pointer"
                                >
                                    <LogOut className="h-4 w-4" />
                                    <span>{t('nav.sign_out')}</span>
                                </button>
                            ) : (
                                <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                                    <Link
                                        href="/login"
                                        onClick={() => setDrawerOpen(false)}
                                        className="block w-full text-center rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                    >
                                        {t('nav.sign_in')}
                                    </Link>
                                    <Link
                                        href="/register"
                                        onClick={() => setDrawerOpen(false)}
                                        className="block w-full text-center rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"
                                    >
                                        {t('nav.get_started')}
                                    </Link>
                                </div>
                            )}
                        </aside>
                    </div>
                )}

                {(visibleFlash.success || visibleFlash.error || toast.toasts.length > 0) && (
                    <div className="fixed top-20 end-4 start-4 sm:start-auto sm:w-full sm:max-w-md z-50 space-y-2 pointer-events-none print:hidden">
                        {visibleFlash.success && (
                            <div
                                role="alert"
                                className="pointer-events-auto shadow-lg flex items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/95 dark:bg-emerald-950/95 backdrop-blur-sm px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-200"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span>{translateFlashMessage(visibleFlash.success, locale)}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setVisibleFlash((prev) => ({ ...prev, success: null }))}
                                    aria-label={t('confirm.cancel')}
                                    className="text-emerald-600/80 hover:text-emerald-800 dark:text-emerald-400/80 dark:hover:text-emerald-200 shrink-0 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        )}
                        {visibleFlash.error && (
                            <div
                                role="alert"
                                className="pointer-events-auto shadow-lg flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/95 dark:bg-rose-950/95 backdrop-blur-sm px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-200"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                                    <span>{translateFlashMessage(visibleFlash.error, locale)}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setVisibleFlash((prev) => ({ ...prev, error: null }))}
                                    aria-label={t('confirm.cancel')}
                                    className="text-rose-600/80 hover:text-rose-800 dark:text-rose-400/80 dark:hover:text-rose-200 shrink-0 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        )}
                        {toast.toasts.map((item) => (
                            <div
                                key={item.id}
                                role="alert"
                                className={`pointer-events-auto shadow-lg flex items-center justify-between gap-3 rounded-xl border backdrop-blur-sm px-4 py-3 text-sm font-medium ${
                                    item.type === 'error'
                                        ? 'border-rose-200 dark:border-rose-800/60 bg-rose-50/95 dark:bg-rose-950/95 text-rose-800 dark:text-rose-200'
                                        : item.type === 'success'
                                          ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/95 dark:bg-emerald-950/95 text-emerald-800 dark:text-emerald-200'
                                          : 'border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/95 dark:bg-indigo-950/95 text-indigo-800 dark:text-indigo-200'
                                }`}
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    {item.type === 'error' ? (
                                        <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                                    ) : (
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    )}
                                    <span>{translateFlashMessage(item.message, locale)}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => toast.dismissToast(item.id)}
                                    aria-label={t('confirm.cancel')}
                                    className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                <main className="flex-1 pb-8">{children}</main>

                <footer className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm py-4 print:hidden">
                    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                            {siteName}
                        </span>
                        <div className="flex flex-wrap items-center gap-4">
                            <Link href="/privacy" className="hover:text-indigo-600 dark:hover:text-indigo-400">
                                {t('legal.privacy_title')}
                            </Link>
                            <Link href="/terms" className="hover:text-indigo-600 dark:hover:text-indigo-400">
                                {t('legal.terms_title')}
                            </Link>
                            <Link href="/faq" className="hover:text-indigo-600 dark:hover:text-indigo-400">
                                {t('legal.faq_title')}
                            </Link>
                            <Link href="/verify" className="hover:text-indigo-600 dark:hover:text-indigo-400">
                                {t('nav.verify')}
                            </Link>
                        </div>
                    </div>
                </footer>
            </div>
        </SidebarDrawerContext.Provider>
    );
}
