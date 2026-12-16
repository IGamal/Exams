import { Link, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    BarChart2,
    BookOpen,
    Crown,
    FilePenLine,
    Flag,
    FlaskConical,
    FolderKanban,
    Layers,
    Plus,
    Radio,
    Settings,
    Shield,
    SlidersHorizontal,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { useSidebarDrawer } from '../../Layouts/AppLayout';

export default function TeacherSidebar({
    activeSection,
    onSelectSection,
    counts = {},
    onNewExam,
    examContext = null,
    activeExamTab = null,
    onSelectExamTab = null,
    children,
}) {
    const { t, isRtl } = usePreferences();
    const { auth } = usePage().props;
    const isAdmin = Boolean(auth?.user?.is_admin);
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
            id: 'workspace',
            title: t('teacher.section_workspace'),
            items: [
                {
                    id: 'overview',
                    label: t('teacher.nav_overview'),
                    icon: Activity,
                },
                {
                    id: 'results',
                    label: t('teacher.nav_results'),
                    icon: BarChart2,
                    badge: counts.attempts ?? 0,
                },
                {
                    id: 'live',
                    label: t('teacher.nav_live'),
                    icon: Radio,
                    badge: counts.live ?? 0,
                },
            ],
        },
        {
            id: 'authoring',
            title: t('teacher.section_authoring'),
            items: [
                {
                    id: 'exams',
                    label: t('teacher.nav_exams'),
                    icon: BookOpen,
                    badge: counts.exams ?? 0,
                },
                {
                    id: 'questions',
                    label: t('teacher.nav_qbank'),
                    icon: Layers,
                    badge: counts.questions ?? 0,
                },
                {
                    id: 'grading',
                    label: t('teacher.nav_grading'),
                    icon: FilePenLine,
                    badge: counts.pending_grading ?? 0,
                    badgeTone: (counts.pending_grading ?? 0) > 0 ? 'warning' : 'neutral',
                },
                {
                    id: 'diagnostics',
                    label: t('teacher.nav_diagnostics'),
                    icon: SlidersHorizontal,
                    badge: counts.flagged ?? 0,
                    badgeTone: (counts.flagged ?? 0) > 0 ? 'warning' : 'neutral',
                },
                {
                    id: 'reports',
                    label: t('teacher.nav_reports'),
                    icon: Flag,
                    badge: counts.open_reports ?? 0,
                    badgeTone: (counts.open_reports ?? 0) > 0 ? 'warning' : 'neutral',
                },
            ],
        },
        {
            id: 'teaching',
            title: t('teacher.section_teaching'),
            items: [
                {
                    id: 'groups',
                    label: t('groups.title'),
                    icon: FolderKanban,
                    badge: counts.groups ?? 0,
                    href: '/teacher/groups',
                },
                {
                    id: 'students',
                    label: t('teacher.nav_students'),
                    icon: Users,
                    badge: counts.students ?? 0,
                    href: '/teacher/students',
                },
                {
                    id: 'pro',
                    label: t('teacher.nav_pro_suite'),
                    icon: Crown,
                    href: '/teacher/pro',
                },
            ],
        },
        ...(isAdmin
            ? [
                  {
                      id: 'administration',
                      title: t('teacher.section_admin'),
                      items: [
                          {
                              id: 'admin-panel',
                              label: t('nav.admin'),
                              icon: Shield,
                              href: '/admin',
                          },
                      ],
                  },
              ]
            : []),
    ];

    const examItems = examContext
        ? [
              {
                  id: 'overview',
                  label: t('detail.tab_overview'),
                  icon: Activity,
              },
              {
                  id: 'questions',
                  label: t('detail.tab_questions', { count: examContext.questionsCount ?? 0 }),
                  icon: Layers,
              },
              {
                  id: 'author',
                  label: examContext.isEditingQuestion
                      ? t('detail.tab_author_edit')
                      : t('detail.tab_author_new'),
                  icon: Plus,
              },
              {
                  id: 'attempts',
                  label: t('detail.tab_attempts', { count: examContext.attemptsCount ?? 0 }),
                  icon: Users,
              },
              {
                  id: 'settings',
                  label: t('detail.tab_settings'),
                  icon: Settings,
              },
          ]
        : [];

    const renderNavContent = () => (
        <div className="flex flex-col h-full justify-between gap-6">
            <div className="space-y-6">
                {/* Sidebar Header Card */}
                <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-3">
                    <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                            <FlaskConical className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {t('teacher.title')}
                            </div>
                            <div className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate">
                                {t('teacher.sidebar_subtitle')}
                            </div>
                        </div>
                    </div>

                    <Link
                        href="/teacher/exams/create"
                        onClick={() => setMobileOpen(false)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {t('teacher.new_exam')}
                    </Link>
                </div>

                {/* Contextual Current Exam Section (when inside Studio/ExamDetail) */}
                {examContext && (
                    <div className="space-y-1.5">
                        <div className="px-3 flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                {t('teacher.section_current_exam')}
                            </span>
                        </div>
                        <div className="px-3 pb-1 text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {examContext.title}
                        </div>
                        <div className="space-y-1">
                            {examItems.map((item) => {
                                const Icon = item.icon;
                                const isActive = activeExamTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => {
                                            setMobileOpen(false);
                                            onSelectExamTab?.(item.id);
                                        }}
                                        className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                            isActive
                                                ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <Icon className="h-4 w-4 shrink-0" />
                                            <span className="truncate">{item.label}</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Grouped Console Sections */}
                {sections.map((section) => (
                    <div key={section.id} className="space-y-1.5">
                        <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            {section.title}
                        </div>
                        <nav className="space-y-1">
                            {section.items.map((item) => {
                                const Icon = item.icon;
                                const isActive = !examContext && activeSection === item.id;

                                const badgeClasses =
                                    item.badgeTone === 'warning'
                                        ? isActive
                                            ? 'bg-amber-400/25 text-amber-100'
                                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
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
                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold font-mono shrink-0 ${badgeClasses}`}
                                            >
                                                {item.badgeTone === 'warning' && (item.badge ?? 0) > 0 && (
                                                    <AlertTriangle className="h-2.5 w-2.5" />
                                                )}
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
                                        href={item.id === 'overview' ? '/teacher' : `/teacher/${item.id}`}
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

            {/* Footer Link inside Sidebar */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <Link
                    href="/subscription"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
                >
                    <span className="flex items-center gap-2">
                        <Crown className="h-3.5 w-3.5 text-amber-500" />
                        <span>{t('nav.plans')}</span>
                    </span>
                    <span className="rtl:rotate-180">→</span>
                </Link>
                <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                    <span>{t('nav.catalog')}</span>
                    <span className="rtl:rotate-180">→</span>
                </Link>
            </div>
        </div>
    );

    return (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8 print:max-w-none print:p-0">
            {/* Mobile Drawer (opened by the three-lines button next to the website name) */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden print:hidden">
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
                                {t('teacher.sidebar_sections')}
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
            <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start print:block">
                <aside className="hidden lg:block w-68 shrink-0 sticky top-22 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm print:hidden">
                    {renderNavContent()}
                </aside>

                <div className="flex-1 min-w-0 w-full space-y-6 print:space-y-0">{children}</div>
            </div>
        </div>
    );
}
