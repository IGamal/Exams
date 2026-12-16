import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowDown,
    ArrowRight,
    ArrowRightLeft,
    ArrowUp,
    ArrowUpDown,
    Award,
    BookOpen,
    CheckCircle2,
    Clock,
    Cpu,
    Download,
    Edit3,
    ExternalLink,
    FileText,
    Flag,
    Globe,
    History,
    KeyRound,
    Layers,
    LogOut,
    MailCheck,
    Megaphone,
    Plus,
    Radio,
    Save,
    Search,
    Settings,
    Shield,
    Sparkles,
    Trash2,
    UserCheck,
    UserMinus,
    UserPlus,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import AdminSidebar from '../../Components/Admin/AdminSidebar';
import AiGovernanceTab from '../../Components/Admin/AiGovernanceTab';
import BroadcastNotificationsTab from '../../Components/Admin/BroadcastNotificationsTab';
import CertificatesTab from '../../Components/Admin/CertificatesTab';
import GroupsOwnershipTab from '../../Components/Admin/GroupsOwnershipTab';
import ModerationProctoringTab from '../../Components/Admin/ModerationProctoringTab';
import OverviewAnalyticsCharts from '../../Components/Admin/OverviewAnalyticsCharts';
import PaginationControls from '../../Components/Admin/PaginationControls';
import SubscriptionsTab from '../../Components/Admin/SubscriptionsTab';
import SystemHealthTab from '../../Components/Admin/SystemHealthTab';
import TrashTab from '../../Components/Admin/TrashTab';
import UsersManagementTab from '../../Components/Admin/UsersManagementTab';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function AdminIndex({
    initialTab = 'overview',
    kpis,
    users = [],
    usersPage = null,
    pendingTeachers = [],
    groups = [],
    topics = [],
    exams = [],
    examsPage = null,
    recentAttempts = [],
    attemptsPage = null,
    certificates = [],
    questionReports = [],
    sharedBankQueue = [],
    trashItems = {},
    loginHistories = [],
    aiGovernance = {},
    subscriptions = {},
    liveSessions = [],
    recentViolations = [],
    recentBroadcasts = [],
    auditLogs = [],
    auditLogsPage = null,
    analytics = null,
    systemHealth = {},
    filters = {},
    settings,
}) {
    const page = usePage();
    const { auth } = page.props;
    const currentUser = auth?.user;
    const { t, locale } = usePreferences();
    const confirm = useConfirm();

    const [activeTab, setActiveTab] = useState(initialTab);
    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab, page.url]);
    const [auditSearch, setAuditSearch] = useState(filters.audit_q ?? '');
    const [auditCategory, setAuditCategory] = useState(filters.audit_cat ?? 'all');
    const [auditFrom, setAuditFrom] = useState(filters.audit_from ?? '');
    const [auditTo, setAuditTo] = useState(filters.audit_to ?? '');
    const [auditSortKey, setAuditSortKey] = useState('created_at');
    const [auditSortDir, setAuditSortDir] = useState('desc');

    const searchTimersRef = useRef({});

    useEffect(() => {
        return () => {
            Object.values(searchTimersRef.current).forEach((timerId) => {
                if (timerId) clearTimeout(timerId);
            });
        };
    }, []);

    const clearSearchTimer = (key) => {
        if (searchTimersRef.current[key]) {
            clearTimeout(searchTimersRef.current[key]);
            delete searchTimersRef.current[key];
        }
    };

    const scheduleSearch = (key, callback) => {
        clearSearchTimer(key);
        searchTimersRef.current[key] = setTimeout(callback, 250);
    };

    const handleExamSearchChange = (value) => {
        setExamSearch(value);
        scheduleSearch('exams', () => {
            navigateWithFilters('exams', {
                exam_q: value,
                exam_status: examStatusFilter,
                exam_topic_id: examTopicFilter,
                exams_page: 1,
            });
        });
    };

    const handleAttemptSearchChange = (value) => {
        setAttemptSearch(value);
        scheduleSearch('attempts', () => {
            navigateWithFilters('attempts', {
                attempt_q: value,
                attempt_status: attemptStatusFilter,
                attempt_exam_id: attemptExamFilter,
                attempt_passed: attemptPassedFilter,
                attempt_from: attemptFrom,
                attempt_to: attemptTo,
                attempts_page: 1,
            });
        });
    };

    const handleAuditSearchChange = (value) => {
        setAuditSearch(value);
        scheduleSearch('audit', () => {
            navigateWithFilters('audit', {
                audit_q: value,
                audit_cat: auditCategory,
                audit_from: auditFrom,
                audit_to: auditTo,
                audit_page: 1,
            });
        });
    };

    const tabQueryKeys = {
        users: ['user_q', 'user_role', 'user_from', 'user_to', 'user_sort', 'user_dir', 'users_page'],
        exams: ['exam_q', 'exam_status', 'exam_topic_id', 'exams_page'],
        attempts: ['attempt_q', 'attempt_status', 'attempt_exam_id', 'attempt_passed', 'attempt_from', 'attempt_to', 'attempts_page'],
        audit: ['audit_q', 'audit_cat', 'audit_from', 'audit_to', 'audit_page'],
    };

    const navigateWithFilters = (tabId, params = {}) => {
        const allowedKeys = tabQueryKeys[tabId] ?? [];
        const currentParams =
            typeof window !== 'undefined'
                ? Object.fromEntries(new URLSearchParams(window.location.search).entries())
                : {};
        const scopedParams = {};
        allowedKeys.forEach((key) => {
            if (currentParams[key] !== undefined && currentParams[key] !== '') {
                scopedParams[key] = currentParams[key];
            }
        });
        const merged = { ...scopedParams, ...params };
        Object.keys(merged).forEach((key) => {
            if (merged[key] === '' || merged[key] === null || merged[key] === undefined) {
                delete merged[key];
            }
        });
        const targetPath = tabId === 'overview' ? '/admin/overview' : `/admin/${tabId}`;
        router.get(targetPath, merged, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const selectSection = (sectionId) => {
        setActiveTab(sectionId);
        if (typeof window !== 'undefined') {
            const targetPath = sectionId === 'overview' ? '/admin/overview' : `/admin/${sectionId}`;
            const allowedKeys = tabQueryKeys[sectionId] ?? [];
            const currentSearch = new URLSearchParams(window.location.search);
            const nextSearch = new URLSearchParams();
            allowedKeys.forEach((key) => {
                const value = currentSearch.get(key);
                if (value !== null && value !== '') {
                    nextSearch.set(key, value);
                }
            });
            const qs = nextSearch.toString();
            window.history.replaceState({}, '', qs ? `${targetPath}?${qs}` : targetPath);
        }
    };

    const toggleAuditSort = (key) => {
        if (auditSortKey === key) {
            setAuditSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            return;
        }
        setAuditSortKey(key);
        setAuditSortDir(key === 'created_at' ? 'desc' : 'asc');
    };

    // Topics state
    const [showTopicForm, setShowTopicForm] = useState(false);
    const [editingTopic, setEditingTopic] = useState(null);

    const topicForm = useForm({
        name: '',
        slug: '',
        color: '#4f46e5',
        description: '',
    });

    // Exams filter & ownership transfer state
    const [examSearch, setExamSearch] = useState(filters.exam_q ?? '');
    const [examStatusFilter, setExamStatusFilter] = useState(filters.exam_status ?? 'all');
    const [examTopicFilter, setExamTopicFilter] = useState(filters.exam_topic_id ?? '');
    const [transferringExamId, setTransferringExamId] = useState(null);
    const [selectedExamOwnerId, setSelectedExamOwnerId] = useState('');
    const [transferExamBusy, setTransferExamBusy] = useState(false);

    // Attempts filter state
    const [attemptSearch, setAttemptSearch] = useState(filters.attempt_q ?? '');
    const [attemptStatusFilter, setAttemptStatusFilter] = useState(filters.attempt_status ?? 'all');
    const [attemptExamFilter, setAttemptExamFilter] = useState(filters.attempt_exam_id ?? '');
    const [attemptPassedFilter, setAttemptPassedFilter] = useState(filters.attempt_passed ?? 'all');
    const [attemptFrom, setAttemptFrom] = useState(filters.attempt_from ?? '');
    const [attemptTo, setAttemptTo] = useState(filters.attempt_to ?? '');

    // Website settings form
    const settingsForm = useForm({
        site_name_en: settings.site_name_en ?? 'Adaptive Exams',
        site_name_ar: settings.site_name_ar ?? 'منصة الاختبارات التكيفية',
        tagline_en: settings.tagline_en ?? '',
        tagline_ar: settings.tagline_ar ?? '',
        announcement_en: settings.announcement_en ?? '',
        announcement_ar: settings.announcement_ar ?? '',
        default_locale: settings.default_locale ?? 'en',
        default_theme: settings.default_theme ?? 'light',
        allow_registration: Boolean(settings.allow_registration),
        allow_teacher_registration: Boolean(settings.allow_teacher_registration),
        require_teacher_approval: Boolean(settings.require_teacher_approval),
        default_proctoring_enabled: Boolean(settings.default_proctoring_enabled),
        default_require_fullscreen: Boolean(settings.default_require_fullscreen),
        default_max_violations: settings.default_max_violations ?? 3,
        default_time_limit_minutes: settings.default_time_limit_minutes ?? 15,
        default_adaptive_mode: settings.default_adaptive_mode ?? 'irt_3pl',
        maintenance_mode: Boolean(settings.maintenance_mode),
        support_email: settings.support_email ?? '',
        certificate_signer_name: settings.certificate_signer_name ?? '',
        certificate_signer_title: settings.certificate_signer_title ?? '',
        privacy_en: settings.privacy_en ?? '',
        privacy_ar: settings.privacy_ar ?? '',
        terms_en: settings.terms_en ?? '',
        terms_ar: settings.terms_ar ?? '',
        faq_json: Array.isArray(settings.faq_json) ? settings.faq_json : [],
        logo: null,
        favicon: null,
        certificate_signature: null,
        remove_logo: false,
        remove_favicon: false,
        remove_certificate_signature: false,
    });

    const eligibleInstructors = useMemo(
        () =>
            users.filter(
                (u) => u.is_active && (u.role === 'instructor' || u.role === 'teacher' || u.role === 'admin')
            ),
        [users]
    );

    const filteredExams = useMemo(() => {
        if (examsPage) {
            return examsPage.data;
        }
        const q = examSearch.trim().toLowerCase();
        return exams.filter((ex) => {
            const matchesStatus = examStatusFilter === 'all' || ex.status === examStatusFilter;
            const matchesTopic = !examTopicFilter || String(ex.topic?.id ?? '') === String(examTopicFilter);
            const matchesQuery =
                !q ||
                ex.title.toLowerCase().includes(q) ||
                (ex.creator?.name ?? '').toLowerCase().includes(q) ||
                (ex.topic?.name ?? '').toLowerCase().includes(q);
            return matchesStatus && matchesTopic && matchesQuery;
        });
    }, [examsPage, exams, examSearch, examStatusFilter, examTopicFilter]);

    const visibleAttempts = useMemo(
        () => (attemptsPage ? attemptsPage.data : recentAttempts),
        [attemptsPage, recentAttempts]
    );

    const exportAttemptsUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (attemptSearch.trim()) params.set('attempt_q', attemptSearch.trim());
        if (attemptStatusFilter && attemptStatusFilter !== 'all') params.set('attempt_status', attemptStatusFilter);
        if (attemptExamFilter) params.set('attempt_exam_id', attemptExamFilter);
        if (attemptPassedFilter && attemptPassedFilter !== 'all') params.set('attempt_passed', attemptPassedFilter);
        if (attemptFrom) params.set('attempt_from', attemptFrom);
        if (attemptTo) params.set('attempt_to', attemptTo);
        const qs = params.toString();
        return `/admin/export/attempts${qs ? `?${qs}` : ''}`;
    }, [attemptSearch, attemptStatusFilter, attemptExamFilter, attemptPassedFilter, attemptFrom, attemptTo]);

    const exportAuditUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (auditSearch.trim()) params.set('audit_q', auditSearch.trim());
        if (auditCategory && auditCategory !== 'all') params.set('audit_cat', auditCategory);
        if (auditFrom) params.set('audit_from', auditFrom);
        if (auditTo) params.set('audit_to', auditTo);
        const qs = params.toString();
        return `/admin/export/audit-logs${qs ? `?${qs}` : ''}`;
    }, [auditSearch, auditCategory, auditFrom, auditTo]);

    const getAuditActionMeta = (rawAction) => {
        const action = String(rawAction || '');
        if (
            action.endsWith('.deleted') ||
            action.endsWith('_deleted') ||
            action.endsWith('_removed') ||
            action === 'attempt.terminated' ||
            action === 'certificate.revoked' ||
            action === 'user.teacher_rejected' ||
            action === 'user.forced_logout' ||
            action === 'system.jobs_flushed' ||
            action === 'system.job_forgotten'
        ) {
            return {
                Icon:
                    action.endsWith('.deleted') || action.endsWith('_deleted')
                        ? Trash2
                        : action.endsWith('_removed')
                          ? UserMinus
                          : action === 'user.forced_logout'
                            ? LogOut
                            : XCircle,
                cls: 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300',
            };
        }
        if (
            action === 'user.role_changed' ||
            action === 'user.status_changed' ||
            action === 'user.bulk_action' ||
            action === 'user.impersonation_started' ||
            action === 'user.impersonation_ended' ||
            action === 'attempt.session_unlocked'
        ) {
            return {
                Icon:
                    action === 'attempt.session_unlocked'
                        ? KeyRound
                        : action.startsWith('user.impersonation')
                          ? UserCheck
                          : Shield,
                cls: 'border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
            };
        }
        if (
            action === 'settings.updated' ||
            action === 'exam.ownership_transferred' ||
            action === 'group.ownership_transferred' ||
            action.endsWith('.exported_csv') ||
            action.startsWith('subscription.') ||
            action === 'system.ai_tested' ||
            action === 'system.job_retried' ||
            action === 'system.jobs_retried_all'
        ) {
            return {
                Icon:
                    action === 'settings.updated'
                        ? Settings
                        : action.endsWith('.exported_csv')
                          ? Download
                          : action === 'system.ai_tested' || action.startsWith('subscription.')
                            ? Sparkles
                            : action.startsWith('system.')
                              ? Cpu
                              : ArrowRightLeft,
                cls: 'border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
            };
        }
        if (
            action === 'user.created' ||
            action === 'user.email_verified' ||
            action === 'user.teacher_approved' ||
            action.endsWith('_added') ||
            action === 'attempt.extended' ||
            action === 'certificate.restored' ||
            action === 'exam.ai_questions_approved' ||
            action === 'notification.broadcast'
        ) {
            return {
                Icon: action.endsWith('_added')
                    ? UserPlus
                    : action === 'attempt.extended'
                      ? Clock
                      : action === 'exam.ai_questions_approved'
                        ? Sparkles
                        : action === 'notification.broadcast'
                          ? Megaphone
                          : action === 'user.email_verified'
                            ? MailCheck
                            : CheckCircle2,
                cls: 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
            };
        }

        return {
            Icon: Edit3,
            cls: 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
        };
    };

    const filteredAuditLogs = useMemo(() => {
        const baseRows = auditLogsPage
            ? auditLogsPage.data
            : auditLogs.filter((log) => {
                  const q = auditSearch.trim().toLowerCase();
                  const matchesCategory =
                      auditCategory === 'all' || String(log.action || '').startsWith(`${auditCategory}.`);
                  const matchesQuery =
                      !q ||
                      String(log.action || '').toLowerCase().includes(q) ||
                      String(log.target_label || '').toLowerCase().includes(q) ||
                      String(log.actor?.name || '').toLowerCase().includes(q) ||
                      String(log.actor?.email || '').toLowerCase().includes(q);
                  return matchesCategory && matchesQuery;
              });

        const dir = auditSortDir === 'asc' ? 1 : -1;
        return [...baseRows].sort((a, b) => {
            if (auditSortKey === 'created_at') {
                const ta = a.created_at ? Date.parse(a.created_at) : 0;
                const tb = b.created_at ? Date.parse(b.created_at) : 0;
                return (ta - tb || (a.id ?? 0) - (b.id ?? 0)) * dir;
            }
            const getStr = (row) => {
                if (auditSortKey === 'actor') {
                    return String(row.actor?.name || 'System').toLowerCase();
                }
                if (auditSortKey === 'action') {
                    const key = `audit.action_${String(row.action || '').replace(/\./g, '_')}`;
                    return String(t(key) || row.action || '').toLowerCase();
                }
                return String(row.target_label || `${row.target_type || ''} #${row.target_id || ''}`).toLowerCase();
            };
            return getStr(a).localeCompare(getStr(b)) * dir;
        });
    }, [auditLogsPage, auditLogs, auditSearch, auditCategory, auditSortKey, auditSortDir, t]);

    const openCreateTopic = () => {
        setEditingTopic(null);
        topicForm.setData({ name: '', slug: '', color: '#4f46e5', description: '' });
        topicForm.clearErrors();
        setShowTopicForm(true);
    };

    const openEditTopic = (topic) => {
        setEditingTopic(topic);
        topicForm.setData({
            name: topic.name,
            slug: topic.slug,
            color: topic.color || '#4f46e5',
            description: topic.description ?? '',
        });
        topicForm.clearErrors();
        setShowTopicForm(true);
    };

    const submitTopic = (e) => {
        e.preventDefault();
        if (editingTopic) {
            topicForm.put(`/admin/topics/${editingTopic.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setShowTopicForm(false);
                    setEditingTopic(null);
                },
            });
        } else {
            topicForm.post('/admin/topics', {
                preserveScroll: true,
                onSuccess: () => {
                    setShowTopicForm(false);
                    topicForm.reset();
                },
            });
        }
    };

    const deleteTopic = async (topic) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.delete_topic_confirm', { name: topic.name }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/admin/topics/${topic.id}`, { preserveScroll: true });
        }
    };

    const updateExamStatus = (examId, status) => {
        router.patch(`/admin/exams/${examId}/status`, { status }, { preserveScroll: true });
    };

    const deleteExam = async (exam) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.delete_exam_confirm', { title: exam.title }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/admin/exams/${exam.id}`, { preserveScroll: true });
        }
    };

    const openTransferExam = (exam) => {
        setTransferringExamId(exam.id);
        const fallback = eligibleInstructors.find((u) => u.id !== exam.creator?.id);
        setSelectedExamOwnerId(fallback ? String(fallback.id) : String(exam.creator?.id ?? ''));
    };

    const submitTransferExam = (examId) => {
        if (!selectedExamOwnerId) return;
        setTransferExamBusy(true);
        router.patch(
            `/admin/exams/${examId}/transfer-owner`,
            { new_owner_id: Number(selectedExamOwnerId) },
            {
                preserveScroll: true,
                onSuccess: () => setTransferringExamId(null),
                onFinish: () => setTransferExamBusy(false),
            }
        );
    };

    const submitSettings = (e) => {
        e.preventDefault();
        settingsForm.post('/admin/settings', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                settingsForm.setData((prev) => ({
                    ...prev,
                    logo: null,
                    favicon: null,
                    certificate_signature: null,
                    remove_logo: false,
                    remove_favicon: false,
                    remove_certificate_signature: false,
                }));
            },
        });
    };

    const addFaqItem = () => {
        settingsForm.setData('faq_json', [
            ...(settingsForm.data.faq_json ?? []),
            { q_en: '', a_en: '', q_ar: '', a_ar: '' },
        ]);
    };

    const updateFaqItem = (index, field, value) => {
        const next = [...(settingsForm.data.faq_json ?? [])];
        next[index] = { ...(next[index] ?? {}), [field]: value };
        settingsForm.setData('faq_json', next);
    };

    const removeFaqItem = (index) => {
        settingsForm.setData(
            'faq_json',
            (settingsForm.data.faq_json ?? []).filter((_, idx) => idx !== index)
        );
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={t('admin.title')} />

            <AdminSidebar
                activeSection={activeTab}
                onSelectSection={selectSection}
                counts={{
                    users: usersPage?.total ?? users.length,
                    groups: groups.length,
                    topics: topics.length,
                    exams: examsPage?.total ?? exams.length,
                    attempts: attemptsPage?.total ?? kpis.total_attempts ?? recentAttempts.length,
                    certificates: certificates.length,
                    moderation:
                        (kpis.open_reports_count ?? 0) +
                        (kpis.pending_shared_count ?? 0) +
                        (liveSessions.length ?? 0),
                    subscriptions: subscriptions?.tiers?.length ?? 0,
                    audit_logs: auditLogsPage?.total ?? auditLogs.length,
                    trash: kpis.trash_count ?? 0,
                    failed_jobs: systemHealth?.queue?.failed_jobs_count ?? 0,
                }}
            >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-sm">
                    <div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            <Shield className="h-4 w-4" />
                            {t('admin.badge')}
                        </div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {t('admin.heading')}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('admin.sub')}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/teacher/groups"
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            {t('groups.manage_btn', { count: groups.length })}
                        </Link>
                    </div>
                </div>

                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                    <div className="space-y-6">
                        {((kpis.pending_teachers_count ?? 0) > 0 || (kpis.unverified_users_count ?? 0) > 0) && (
                            <div className="rounded-2xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-sky-900 dark:text-sky-200">
                                    {(kpis.pending_teachers_count ?? 0) > 0 && (
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 text-white px-2.5 py-0.5 text-[11px] font-bold">
                                            <Clock className="h-3 w-3" />
                                            {t('admin.pending_teachers_title', {
                                                count: kpis.pending_teachers_count,
                                            })}
                                        </span>
                                    )}
                                    {(kpis.unverified_users_count ?? 0) > 0 && (
                                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                            <MailCheck className="h-3.5 w-3.5" />
                                            {t('admin.filter_unverified')}: {kpis.unverified_users_count}
                                        </span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => selectSection('users')}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                >
                                    <span>{t('admin.nav_users')}</span>
                                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                                </button>
                            </div>
                        )}
                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_users')}
                                    </span>
                                    <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.total_users}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_users_sub', {
                                        admins: kpis.admins_count,
                                        teachers: kpis.teachers_count,
                                        students: kpis.students_count,
                                    })}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_exams')}
                                    </span>
                                    <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                                </div>
                                <div className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.total_exams}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_exams_sub', {
                                        published: kpis.published_exams,
                                        draft: kpis.draft_exams,
                                        archived: kpis.archived_exams,
                                    })}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_questions')}
                                    </span>
                                    <Layers className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                </div>
                                <div className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.total_questions}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_questions_sub', {
                                        active: kpis.active_questions,
                                        topics: kpis.topics_count,
                                    })}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_attempts')}
                                    </span>
                                    <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.total_attempts}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_attempts_sub', {
                                        completed: kpis.completed_attempts,
                                        rate: kpis.pass_rate,
                                    })}
                                </p>
                            </div>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <button
                                type="button"
                                onClick={() => selectSection('certificates')}
                                className="text-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_certs')}
                                    </span>
                                    <Award className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.certificates_count ?? certificates.length}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_certs_sub', {
                                        valid: Math.max(
                                            0,
                                            (kpis.certificates_count ?? certificates.length) -
                                                (kpis.revoked_certificates_count ?? 0)
                                        ),
                                        revoked: kpis.revoked_certificates_count ?? 0,
                                    })}
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => selectSection('moderation')}
                                className="text-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-amber-400 dark:hover:border-amber-600 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_reports')}
                                    </span>
                                    <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.open_reports_count ?? 0}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_reports_sub', {
                                        open: kpis.open_reports_count ?? 0,
                                        total: kpis.total_reports_count ?? questionReports.length,
                                    })}
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => selectSection('moderation')}
                                className="text-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_live')}
                                    </span>
                                    <Radio className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {kpis.in_progress_attempts ?? liveSessions.length}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_live_sub', {
                                        live: kpis.in_progress_attempts ?? liveSessions.length,
                                        violations: kpis.recent_violations_count ?? recentViolations.length,
                                    })}
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => selectSection('notifications')}
                                className="text-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors cursor-pointer"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        {t('admin.kpi_broadcast')}
                                    </span>
                                    <Megaphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
                                    {recentBroadcasts.length}
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    {t('admin.kpi_broadcast_sub')}
                                </p>
                            </button>
                        </div>

                        {analytics && <OverviewAnalyticsCharts analytics={analytics} />}

                        <div className="grid lg:grid-cols-2 gap-6">
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {t('admin.recent_users')}
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => selectSection('users')}
                                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                    >
                                        {t('admin.tab_users', { count: users.length })}
                                    </button>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {users.slice(0, 6).map((u) => (
                                        <div key={u.id} className="px-5 py-3 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                                                    {u.name}
                                                </div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                                                    {u.email}
                                                </div>
                                            </div>
                                            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                                {t(`role.${u.role}`)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {t('admin.recent_attempts')}
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => selectSection('attempts')}
                                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                    >
                                        {t('admin.tab_attempts', { count: kpis.total_attempts ?? recentAttempts.length })}
                                    </button>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {recentAttempts.slice(0, 6).map((a) => (
                                        <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                                                    {a.candidate?.name} · {a.exam?.title}
                                                </div>
                                                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                                    θ={a.current_theta} · {a.questions_answered} items
                                                </div>
                                            </div>
                                            {a.status === 'completed' ? (
                                                <Link
                                                    href={`/attempts/${a.id}/results`}
                                                    className="rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                                                    dir="ltr"
                                                >
                                                    {a.final_score !== null && a.final_score !== undefined ? `${a.final_score}/100` : '—'}
                                                </Link>
                                            ) : (
                                                <span className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                                    {t('status.in_progress')}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* USERS TAB */}
                {activeTab === 'users' && (
                    <UsersManagementTab
                        users={users}
                        usersPage={usersPage}
                        pendingTeachers={pendingTeachers}
                        groups={groups}
                        subscriptionTiers={subscriptions?.tiers ?? []}
                        loginHistories={loginHistories}
                        filters={filters}
                        currentUser={currentUser}
                        onNavigate={navigateWithFilters}
                    />
                )}

                {/* GROUPS & OWNERSHIP TAB */}
                {activeTab === 'groups' && (
                    <GroupsOwnershipTab groups={groups} users={users} />
                )}

                {/* TOPICS TAB */}
                {activeTab === 'topics' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-end">
                            <button
                                type="button"
                                onClick={openCreateTopic}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                                <Plus className="h-4 w-4" />
                                {t('admin.add_topic')}
                            </button>
                        </div>

                        {showTopicForm && (
                            <form
                                onSubmit={submitTopic}
                                className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
                            >
                                <div className="flex items-center justify-between">
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {editingTopic ? t('admin.edit_topic') : t('admin.add_topic')}
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => setShowTopicForm(false)}
                                        aria-label={t('teacher.cancel')}
                                        className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

                                <div className="grid sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('admin.topic_name')}
                                        </label>
                                        <input
                                            type="text"
                                            value={topicForm.data.name}
                                            onChange={(e) => topicForm.setData('name', e.target.value)}
                                            className={inputClass}
                                            required
                                        />
                                        {topicForm.errors.name && (
                                            <p className="text-xs text-rose-600 mt-1">{topicForm.errors.name}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('admin.topic_slug')}
                                        </label>
                                        <input
                                            type="text"
                                            value={topicForm.data.slug}
                                            onChange={(e) => topicForm.setData('slug', e.target.value)}
                                            className={inputClass}
                                        />
                                        {topicForm.errors.slug && (
                                            <p className="text-xs text-rose-600 mt-1">{topicForm.errors.slug}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('admin.topic_color')}
                                        </label>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="color"
                                                value={topicForm.data.color}
                                                onChange={(e) => topicForm.setData('color', e.target.value)}
                                                className="h-9 w-12 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                                            />
                                            <input
                                                type="text"
                                                value={topicForm.data.color}
                                                onChange={(e) => topicForm.setData('color', e.target.value)}
                                                className={`${inputClass} font-mono`}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.topic_desc')}
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={topicForm.data.description}
                                        onChange={(e) => topicForm.setData('description', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>

                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowTopicForm(false)}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                    >
                                        {t('teacher.cancel')}
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={topicForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        {t('teacher.save_changes')}
                                    </button>
                                </div>
                            </form>
                        )}

                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {topics.map((topic) => (
                                <div
                                    key={topic.id}
                                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col justify-between gap-4"
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className="h-3 w-3 rounded-full shrink-0"
                                                    style={{ backgroundColor: topic.color }}
                                                />
                                                <h3 className="font-bold text-slate-900 dark:text-white truncate">
                                                    {topic.name}
                                                </h3>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditTopic(topic)}
                                                    aria-label={t('admin.edit_topic')}
                                                    title={t('admin.edit_topic')}
                                                    className="inline-flex items-center justify-center rounded-lg min-h-[34px] min-w-[34px] p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                                >
                                                    <Edit3 className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteTopic(topic)}
                                                    aria-label={t('teacher.delete')}
                                                    title={t('teacher.delete')}
                                                    className="inline-flex items-center justify-center rounded-lg min-h-[34px] min-w-[34px] p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="font-mono text-[11px] text-slate-400 mt-1">{topic.slug}</div>
                                        {topic.description && (
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 line-clamp-2">
                                                {topic.description}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
                                        <span>{t('admin.exams_created', { count: topic.exams_count })}</span>
                                        <span>{topic.questions_count} Qs</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* EXAMS TAB */}
                {activeTab === 'exams' && (
                    <div className="space-y-4">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                clearSearchTimer('exams');
                                navigateWithFilters('exams', {
                                    exam_q: examSearch,
                                    exam_status: examStatusFilter,
                                    exam_topic_id: examTopicFilter,
                                    exams_page: 1,
                                });
                            }}
                            className="flex flex-wrap items-center gap-3"
                        >
                            <div className="relative flex-1 min-w-[220px] max-w-sm">
                                <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                <input
                                    type="text"
                                    value={examSearch}
                                    onChange={(e) => handleExamSearchChange(e.target.value)}
                                    placeholder={t('admin.search_exams')}
                                    className={`${inputClass} ps-9 pe-8`}
                                />
                                {examSearch && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            clearSearchTimer('exams');
                                            setExamSearch('');
                                            navigateWithFilters('exams', {
                                                exam_q: '',
                                                exam_status: examStatusFilter,
                                                exam_topic_id: examTopicFilter,
                                                exams_page: 1,
                                            });
                                        }}
                                        aria-label={t('admin.filter_reset')}
                                        className="absolute end-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                            <select
                                value={examStatusFilter}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setExamStatusFilter(val);
                                    navigateWithFilters('exams', {
                                        exam_q: examSearch,
                                        exam_status: val,
                                        exam_topic_id: examTopicFilter,
                                        exams_page: 1,
                                    });
                                }}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                <option value="all">{t('teacher.filter_all')}</option>
                                <option value="published">{t('status.published')}</option>
                                <option value="draft">{t('status.draft')}</option>
                                <option value="archived">{t('status.archived')}</option>
                            </select>
                            <select
                                value={examTopicFilter}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setExamTopicFilter(val);
                                    navigateWithFilters('exams', {
                                        exam_q: examSearch,
                                        exam_status: examStatusFilter,
                                        exam_topic_id: val,
                                        exams_page: 1,
                                    });
                                }}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                <option value="">{t('admin.all_topics')}</option>
                                {topics.map((topic) => (
                                    <option key={topic.id} value={String(topic.id)}>
                                        {topic.name}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="submit"
                                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                                {t('admin.filter_apply')}
                            </button>
                            {(examSearch || examStatusFilter !== 'all' || examTopicFilter) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearSearchTimer('exams');
                                        setExamSearch('');
                                        setExamStatusFilter('all');
                                        setExamTopicFilter('');
                                        navigateWithFilters('exams', {
                                            exam_q: '',
                                            exam_status: 'all',
                                            exam_topic_id: '',
                                            exams_page: 1,
                                        });
                                    }}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                    {t('admin.filter_reset')}
                                </button>
                            )}
                        </form>

                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="text-start px-5 py-3">{t('dash.col_exam')}</th>
                                        <th className="text-start px-5 py-3">{t('admin.col_teacher')}</th>
                                        <th className="text-start px-5 py-3">{t('teacher.bank')}</th>
                                        <th className="text-start px-5 py-3">{t('teacher.attempts')}</th>
                                        <th className="text-start px-5 py-3">{t('teacher.status')}</th>
                                        <th className="text-end px-5 py-3">{t('admin.col_actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredExams.map((ex) => (
                                        <tr key={ex.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                            <td className="px-5 py-3.5">
                                                <div className="font-semibold text-slate-900 dark:text-white">
                                                    {ex.title}
                                                </div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                                    {ex.topic?.name ?? t('dash.general')} ·{' '}
                                                    <span className="font-mono uppercase">{ex.adaptive_mode}</span>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                                                {ex.creator?.name ?? '—'}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                                                {ex.active_questions_count}/{ex.questions_count}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                                                {ex.completed_attempts_count}{' '}
                                                {ex.pass_rate !== null ? `(${ex.pass_rate}%)` : ''}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <select
                                                    value={ex.status}
                                                    onChange={(e) => updateExamStatus(ex.id, e.target.value)}
                                                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                                >
                                                    <option value="published">{t('status.published')}</option>
                                                    <option value="draft">{t('status.draft')}</option>
                                                    <option value="archived">{t('status.archived')}</option>
                                                </select>
                                            </td>
                                            <td className="px-5 py-3.5 text-end">
                                                {transferringExamId === ex.id ? (
                                                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                                        <select
                                                            value={selectedExamOwnerId}
                                                            onChange={(e) => setSelectedExamOwnerId(e.target.value)}
                                                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100"
                                                        >
                                                            <option value="">{t('admin.transfer_select_teacher')}</option>
                                                            {eligibleInstructors.map((owner) => (
                                                                <option key={owner.id} value={owner.id}>
                                                                    {owner.name} ({owner.email})
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <button
                                                            type="button"
                                                            disabled={transferExamBusy || !selectedExamOwnerId}
                                                            onClick={() => submitTransferExam(ex.id)}
                                                            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                                        >
                                                            {t('admin.transfer_confirm_btn')}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setTransferringExamId(null)}
                                                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-500 dark:text-slate-300 cursor-pointer"
                                                        >
                                                            {t('teacher.cancel')}
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="inline-flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => openTransferExam(ex)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer"
                                                        >
                                                            <ArrowRightLeft className="h-3 w-3" />
                                                            <span>{t('admin.transfer_owner')}</span>
                                                        </button>
                                                        <Link
                                                            href={`/studio/exams/${ex.id}`}
                                                            className="rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                                                        >
                                                            {t('admin.open_studio')}
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            onClick={() => deleteExam(ex)}
                                                            aria-label={t('teacher.delete_exam')}
                                                            title={t('teacher.delete_exam')}
                                                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 min-h-[34px] min-w-[34px] p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <PaginationControls
                                paginator={examsPage}
                                onPageChange={(page) => navigateWithFilters('exams', { exams_page: page })}
                            />
                        </div>
                    </div>
                )}

                {/* ATTEMPTS TAB */}
                {activeTab === 'attempts' && (
                    <div className="space-y-4">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                clearSearchTimer('attempts');
                                navigateWithFilters('attempts', {
                                    attempt_q: attemptSearch,
                                    attempt_status: attemptStatusFilter,
                                    attempt_exam_id: attemptExamFilter,
                                    attempt_passed: attemptPassedFilter,
                                    attempt_from: attemptFrom,
                                    attempt_to: attemptTo,
                                    attempts_page: 1,
                                });
                            }}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3"
                        >
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="relative flex-1 min-w-[220px]">
                                    <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                    <input
                                        type="text"
                                        value={attemptSearch}
                                        onChange={(e) => handleAttemptSearchChange(e.target.value)}
                                        placeholder={t('admin.search_attempts')}
                                        className={`${inputClass} ps-9 pe-8`}
                                    />
                                    {attemptSearch && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                clearSearchTimer('attempts');
                                                setAttemptSearch('');
                                                navigateWithFilters('attempts', {
                                                    attempt_q: '',
                                                    attempt_status: attemptStatusFilter,
                                                    attempt_exam_id: attemptExamFilter,
                                                    attempt_passed: attemptPassedFilter,
                                                    attempt_from: attemptFrom,
                                                    attempt_to: attemptTo,
                                                    attempts_page: 1,
                                                });
                                            }}
                                            aria-label={t('admin.filter_reset')}
                                            className="absolute end-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                                <select
                                    value={attemptStatusFilter}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setAttemptStatusFilter(val);
                                        navigateWithFilters('attempts', {
                                            attempt_q: attemptSearch,
                                            attempt_status: val,
                                            attempt_exam_id: attemptExamFilter,
                                            attempt_passed: attemptPassedFilter,
                                            attempt_from: attemptFrom,
                                            attempt_to: attemptTo,
                                            attempts_page: 1,
                                        });
                                    }}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                    <option value="all">{t('admin.all_statuses')}</option>
                                    <option value="completed">{t('status.completed')}</option>
                                    <option value="in_progress">{t('status.in_progress')}</option>
                                    <option value="expired">{t('status.expired')}</option>
                                </select>
                                <select
                                    value={attemptExamFilter}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setAttemptExamFilter(val);
                                        navigateWithFilters('attempts', {
                                            attempt_q: attemptSearch,
                                            attempt_status: attemptStatusFilter,
                                            attempt_exam_id: val,
                                            attempt_passed: attemptPassedFilter,
                                            attempt_from: attemptFrom,
                                            attempt_to: attemptTo,
                                            attempts_page: 1,
                                        });
                                    }}
                                    className="w-full sm:w-auto sm:max-w-[220px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                    <option value="">{t('admin.all_exams')}</option>
                                    {exams.map((ex) => (
                                        <option key={ex.id} value={String(ex.id)}>
                                            {ex.title}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={attemptPassedFilter}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setAttemptPassedFilter(val);
                                        navigateWithFilters('attempts', {
                                            attempt_q: attemptSearch,
                                            attempt_status: attemptStatusFilter,
                                            attempt_exam_id: attemptExamFilter,
                                            attempt_passed: val,
                                            attempt_from: attemptFrom,
                                            attempt_to: attemptTo,
                                            attempts_page: 1,
                                        });
                                    }}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                    <option value="all">{t('admin.all_results')}</option>
                                    <option value="passed">{t('admin.result_passed')}</option>
                                    <option value="failed">{t('admin.result_failed')}</option>
                                </select>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <label className="text-slate-500 dark:text-slate-400 font-semibold">
                                        {t('admin.date_from')}
                                    </label>
                                    <input
                                        type="date"
                                        value={attemptFrom}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setAttemptFrom(val);
                                            navigateWithFilters('attempts', {
                                                attempt_q: attemptSearch,
                                                attempt_status: attemptStatusFilter,
                                                attempt_exam_id: attemptExamFilter,
                                                attempt_passed: attemptPassedFilter,
                                                attempt_from: val,
                                                attempt_to: attemptTo,
                                                attempts_page: 1,
                                            });
                                        }}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                                    />
                                    <label className="text-slate-500 dark:text-slate-400 font-semibold">
                                        {t('admin.date_to')}
                                    </label>
                                    <input
                                        type="date"
                                        value={attemptTo}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setAttemptTo(val);
                                            navigateWithFilters('attempts', {
                                                attempt_q: attemptSearch,
                                                attempt_status: attemptStatusFilter,
                                                attempt_exam_id: attemptExamFilter,
                                                attempt_passed: attemptPassedFilter,
                                                attempt_from: attemptFrom,
                                                attempt_to: val,
                                                attempts_page: 1,
                                            });
                                        }}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                                    />
                                    <button
                                        type="submit"
                                        className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                    >
                                        {t('admin.filter_apply')}
                                    </button>
                                    {(attemptSearch ||
                                        attemptStatusFilter !== 'all' ||
                                        attemptExamFilter ||
                                        attemptPassedFilter !== 'all' ||
                                        attemptFrom ||
                                        attemptTo) && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                clearSearchTimer('attempts');
                                                setAttemptSearch('');
                                                setAttemptStatusFilter('all');
                                                setAttemptExamFilter('');
                                                setAttemptPassedFilter('all');
                                                setAttemptFrom('');
                                                setAttemptTo('');
                                                navigateWithFilters('attempts', {
                                                    attempt_q: '',
                                                    attempt_status: 'all',
                                                    attempt_exam_id: '',
                                                    attempt_passed: 'all',
                                                    attempt_from: '',
                                                    attempt_to: '',
                                                    attempts_page: 1,
                                                });
                                            }}
                                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            {t('admin.filter_reset')}
                                        </button>
                                    )}
                                </div>

                                <a
                                    href={exportAttemptsUrl}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    {t('admin.export_csv')}
                                </a>
                            </div>
                        </form>

                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="text-start px-5 py-3">{t('detail.candidate')}</th>
                                        <th className="text-start px-5 py-3">{t('dash.col_exam')}</th>
                                        <th className="text-start px-5 py-3">{t('dash.col_status')}</th>
                                        <th className="text-start px-5 py-3">{t('dash.col_items')}</th>
                                        <th className="text-start px-5 py-3">{t('dash.col_theta')}</th>
                                        <th className="text-start px-5 py-3">{t('dash.col_score')}</th>
                                        <th className="text-end px-5 py-3">{t('dash.col_action')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {visibleAttempts.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="px-5 py-10 text-center text-xs text-slate-400"
                                            >
                                                {t('admin.attempts_empty')}
                                            </td>
                                        </tr>
                                    ) : (
                                        visibleAttempts.map((a) => (
                                            <tr
                                                key={a.id}
                                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                            >
                                                <td className="px-5 py-3.5">
                                                    <div className="font-semibold text-slate-900 dark:text-white">
                                                        {a.candidate?.name}
                                                    </div>
                                                    <div className="text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                                                        {a.candidate?.email}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                                                    {a.exam?.title}
                                                </td>
                                                <td className="px-5 py-3.5">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                                            a.status === 'completed'
                                                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                        }`}
                                                    >
                                                        {t(`status.${a.status}`)}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                                                    {a.correct_count}/{a.questions_answered}
                                                </td>
                                                <td className="px-5 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-200">
                                                    {a.current_theta >= 0 ? `+${a.current_theta}` : a.current_theta} (SE
                                                    ±{a.current_se})
                                                </td>
                                                <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                                                    {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                                </td>
                                                <td className="px-5 py-3.5 text-end">
                                                    {a.status === 'completed' && (
                                                        <Link
                                                            href={`/attempts/${a.id}/results`}
                                                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                        >
                                                            {t('dash.view_report')}
                                                        </Link>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                            <PaginationControls
                                paginator={attemptsPage}
                                onPageChange={(page) => navigateWithFilters('attempts', { attempts_page: page })}
                            />
                        </div>
                    </div>
                )}

                {/* CERTIFICATES TAB */}
                {activeTab === 'certificates' && <CertificatesTab certificates={certificates} />}

                {/* BROADCAST NOTIFICATIONS TAB */}
                {activeTab === 'notifications' && (
                    <BroadcastNotificationsTab
                        users={users}
                        groups={groups}
                        recentBroadcasts={recentBroadcasts}
                    />
                )}

                {/* REPORTS & PROCTORING MODERATION TAB */}
                {activeTab === 'moderation' && (
                    <ModerationProctoringTab
                        questionReports={questionReports}
                        liveSessions={liveSessions}
                        recentViolations={recentViolations}
                        sharedBankQueue={sharedBankQueue}
                    />
                )}

                {/* AI GOVERNANCE & QUOTAS TAB */}
                {activeTab === 'ai_governance' && (
                    <AiGovernanceTab aiGovernance={aiGovernance} />
                )}

                {/* SUBSCRIPTIONS & PRO FEATURES TAB */}
                {activeTab === 'subscriptions' && (
                    <SubscriptionsTab subscriptions={subscriptions} />
                )}

                {/* SITE SETTINGS TAB */}
                {activeTab === 'settings' && (
                    <form
                        onSubmit={submitSettings}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-6"
                    >
                        <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                <Globe className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    {t('admin.settings_title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('admin.settings_sub')}
                                </p>
                            </div>
                        </div>

                        {Object.keys(settingsForm.errors).length > 0 && (
                            <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                <div className="font-bold">{t('admin.settings_errors_banner')}</div>
                                {Object.values(settingsForm.errors).map((err, idx) => (
                                    <div key={idx}>• {err}</div>
                                ))}
                            </div>
                        )}

                        <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.site_name_en')}
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.site_name_en}
                                    onChange={(e) => settingsForm.setData('site_name_en', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.site_name_ar')}
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.site_name_ar}
                                    onChange={(e) => settingsForm.setData('site_name_ar', e.target.value)}
                                    className={inputClass}
                                    dir="rtl"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.tagline_en')}
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.tagline_en}
                                    onChange={(e) => settingsForm.setData('tagline_en', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.tagline_ar')}
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.tagline_ar}
                                    onChange={(e) => settingsForm.setData('tagline_ar', e.target.value)}
                                    className={inputClass}
                                    dir="rtl"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.announcement_en')}
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.announcement_en}
                                    onChange={(e) => settingsForm.setData('announcement_en', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.announcement_ar')}
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.data.announcement_ar}
                                    onChange={(e) => settingsForm.setData('announcement_ar', e.target.value)}
                                    className={inputClass}
                                    dir="rtl"
                                />
                            </div>
                        </div>

                        <div className="grid sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.default_locale')}
                                </label>
                                <select
                                    value={settingsForm.data.default_locale}
                                    onChange={(e) => settingsForm.setData('default_locale', e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="en">English (LTR)</option>
                                    <option value="ar">العربية (RTL)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.default_theme')}
                                </label>
                                <select
                                    value={settingsForm.data.default_theme}
                                    onChange={(e) => settingsForm.setData('default_theme', e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="light">{t('nav.theme_light')}</option>
                                    <option value="dark">{t('nav.theme_dark')}</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.support_email')}
                                </label>
                                <input
                                    type="email"
                                    dir="ltr"
                                    value={settingsForm.data.support_email}
                                    onChange={(e) => settingsForm.setData('support_email', e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.allow_registration}
                                    onChange={(e) => settingsForm.setData('allow_registration', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                {t('admin.allow_registration')}
                            </label>
                            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.allow_teacher_registration}
                                    onChange={(e) =>
                                        settingsForm.setData('allow_teacher_registration', e.target.checked)
                                    }
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                {t('admin.allow_teacher_registration')}
                            </label>
                            {settingsForm.data.allow_teacher_registration && (
                                <div className="ps-6 space-y-1">
                                    <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settingsForm.data.require_teacher_approval}
                                            onChange={(e) =>
                                                settingsForm.setData('require_teacher_approval', e.target.checked)
                                            }
                                            className="rounded border-slate-300 text-indigo-600"
                                        />
                                        {t('admin.require_teacher_approval')}
                                    </label>
                                    <p className="text-[11px] text-slate-400">
                                        {t('admin.require_teacher_approval_hint')}
                                    </p>
                                </div>
                            )}
                            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.maintenance_mode}
                                    onChange={(e) => settingsForm.setData('maintenance_mode', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                {t('admin.maintenance_mode')}
                            </label>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-4">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                    {t('admin.exam_defaults_heading')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('admin.exam_defaults_sub')}
                                </p>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.default_adaptive_mode')}
                                    </label>
                                    <select
                                        value={settingsForm.data.default_adaptive_mode}
                                        onChange={(e) => settingsForm.setData('default_adaptive_mode', e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="irt_3pl">3PL IRT</option>
                                        <option value="irt_2pl">2PL IRT</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.default_time_limit')}
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={300}
                                        value={settingsForm.data.default_time_limit_minutes}
                                        onChange={(e) =>
                                            settingsForm.setData('default_time_limit_minutes', Number(e.target.value) || 15)
                                        }
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.default_max_violations')}
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={25}
                                        value={settingsForm.data.default_max_violations}
                                        onChange={(e) =>
                                            settingsForm.setData('default_max_violations', Number(e.target.value) || 3)
                                        }
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-5 pt-1">
                                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settingsForm.data.default_proctoring_enabled}
                                        onChange={(e) =>
                                            settingsForm.setData('default_proctoring_enabled', e.target.checked)
                                        }
                                        className="rounded border-slate-300 text-indigo-600"
                                    />
                                    {t('admin.default_proctoring')}
                                </label>
                                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={settingsForm.data.default_require_fullscreen}
                                        onChange={(e) =>
                                            settingsForm.setData('default_require_fullscreen', e.target.checked)
                                        }
                                        className="rounded border-slate-300 text-indigo-600"
                                    />
                                    {t('admin.default_fullscreen')}
                                </label>
                            </div>
                        </div>

                        {/* BRAND IDENTITY & CERTIFICATE SIGNATURE */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-4">
                            <div>
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                    {t('admin.brand_heading')}
                                </h3>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {t('admin.brand_sub')}
                                </p>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-4 text-xs">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
                                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                                        {t('admin.brand_logo')}
                                    </div>
                                    {settings.logo_url && !settingsForm.data.remove_logo && (
                                        <img src={settings.logo_url} alt="Logo" className="h-10 w-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => settingsForm.setData('logo', e.target.files?.[0] ?? null)}
                                        className="block w-full text-[11px] text-slate-500 file:me-2 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-950/60 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-indigo-700 dark:file:text-indigo-300"
                                    />
                                    {settings.logo_url && (
                                        <label className="inline-flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={settingsForm.data.remove_logo}
                                                onChange={(e) => settingsForm.setData('remove_logo', e.target.checked)}
                                            />
                                            {t('admin.brand_remove')}
                                        </label>
                                    )}
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
                                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                                        {t('admin.brand_favicon')}
                                    </div>
                                    {settings.favicon_url && !settingsForm.data.remove_favicon && (
                                        <img src={settings.favicon_url} alt="Favicon" className="h-8 w-8 rounded object-contain border border-slate-200 dark:border-slate-700" />
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*,.ico"
                                        onChange={(e) => settingsForm.setData('favicon', e.target.files?.[0] ?? null)}
                                        className="block w-full text-[11px] text-slate-500 file:me-2 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-950/60 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-indigo-700 dark:file:text-indigo-300"
                                    />
                                    {settings.favicon_url && (
                                        <label className="inline-flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={settingsForm.data.remove_favicon}
                                                onChange={(e) => settingsForm.setData('remove_favicon', e.target.checked)}
                                            />
                                            {t('admin.brand_remove')}
                                        </label>
                                    )}
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
                                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                                        {t('admin.brand_signature')}
                                    </div>
                                    {settings.certificate_signature_url && !settingsForm.data.remove_certificate_signature && (
                                        <img src={settings.certificate_signature_url} alt="Signature" className="h-10 max-w-full object-contain bg-white rounded p-1 border border-slate-200" />
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => settingsForm.setData('certificate_signature', e.target.files?.[0] ?? null)}
                                        className="block w-full text-[11px] text-slate-500 file:me-2 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-950/60 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-indigo-700 dark:file:text-indigo-300"
                                    />
                                    {settings.certificate_signature_url && (
                                        <label className="inline-flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={settingsForm.data.remove_certificate_signature}
                                                onChange={(e) => settingsForm.setData('remove_certificate_signature', e.target.checked)}
                                            />
                                            {t('admin.brand_remove')}
                                        </label>
                                    )}
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.cert_signer_name')}
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.certificate_signer_name}
                                        onChange={(e) => settingsForm.setData('certificate_signer_name', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.cert_signer_title')}
                                    </label>
                                    <input
                                        type="text"
                                        value={settingsForm.data.certificate_signer_title}
                                        onChange={(e) => settingsForm.setData('certificate_signer_title', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* STATIC LEGAL & FAQ PAGES CMS */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                        {t('admin.legal_cms_heading')}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {t('admin.legal_cms_sub')}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 text-[11px]">
                                    <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                                        /privacy
                                    </a>
                                    <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                                        /terms
                                    </a>
                                    <a href="/faq" target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                                        /faq
                                    </a>
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.legal_privacy_en')}
                                    </label>
                                    <textarea
                                        rows={4}
                                        dir="ltr"
                                        value={settingsForm.data.privacy_en}
                                        onChange={(e) => settingsForm.setData('privacy_en', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.legal_privacy_ar')}
                                    </label>
                                    <textarea
                                        rows={4}
                                        dir="rtl"
                                        value={settingsForm.data.privacy_ar}
                                        onChange={(e) => settingsForm.setData('privacy_ar', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.legal_terms_en')}
                                    </label>
                                    <textarea
                                        rows={4}
                                        dir="ltr"
                                        value={settingsForm.data.terms_en}
                                        onChange={(e) => settingsForm.setData('terms_en', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.legal_terms_ar')}
                                    </label>
                                    <textarea
                                        rows={4}
                                        dir="rtl"
                                        value={settingsForm.data.terms_ar}
                                        onChange={(e) => settingsForm.setData('terms_ar', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                        {t('admin.legal_faq_items')}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={addFaqItem}
                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                                    >
                                        <Plus className="h-3 w-3" />
                                        {t('admin.legal_faq_add')}
                                    </button>
                                </div>
                                {(settingsForm.data.faq_json ?? []).map((item, idx) => (
                                    <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
                                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                                            <span>#{idx + 1}</span>
                                            <button
                                                type="button"
                                                onClick={() => removeFaqItem(idx)}
                                                className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                            >
                                                {t('admin.brand_remove')}
                                            </button>
                                        </div>
                                        <div className="grid sm:grid-cols-2 gap-2">
                                            <input
                                                type="text"
                                                dir="ltr"
                                                placeholder="Question (EN)"
                                                value={item.q_en ?? ''}
                                                onChange={(e) => updateFaqItem(idx, 'q_en', e.target.value)}
                                                className={inputClass}
                                            />
                                            <input
                                                type="text"
                                                dir="rtl"
                                                placeholder="السؤال (AR)"
                                                value={item.q_ar ?? ''}
                                                onChange={(e) => updateFaqItem(idx, 'q_ar', e.target.value)}
                                                className={inputClass}
                                            />
                                            <textarea
                                                rows={2}
                                                dir="ltr"
                                                placeholder="Answer (EN)"
                                                value={item.a_en ?? ''}
                                                onChange={(e) => updateFaqItem(idx, 'a_en', e.target.value)}
                                                className={inputClass}
                                            />
                                            <textarea
                                                rows={2}
                                                dir="rtl"
                                                placeholder="الإجابة (AR)"
                                                value={item.a_ar ?? ''}
                                                onChange={(e) => updateFaqItem(idx, 'a_ar', e.target.value)}
                                                className={inputClass}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {Object.keys(settingsForm.errors).length > 0 && (
                            <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                <div className="font-bold">{t('admin.settings_errors_banner')}</div>
                                {Object.values(settingsForm.errors).map((err, idx) => (
                                    <div key={idx}>• {err}</div>
                                ))}
                            </div>
                        )}

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={settingsForm.processing}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <Save className="h-4 w-4" />
                                {t('admin.save_settings')}
                            </button>
                        </div>
                    </form>
                )}

                {/* TAB: AUDIT LOG */}
                {activeTab === 'audit' && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <History className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                        {t('audit.title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('audit.sub')}
                                    </p>
                                </div>

                                <a
                                    href={exportAuditUrl}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    {t('admin.export_csv')}
                                </a>
                            </div>

                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    clearSearchTimer('audit');
                                    navigateWithFilters('audit', {
                                        audit_q: auditSearch,
                                        audit_cat: auditCategory,
                                        audit_from: auditFrom,
                                        audit_to: auditTo,
                                        audit_page: 1,
                                    });
                                }}
                                className="flex flex-wrap items-center gap-2"
                            >
                                <div className="relative flex-1 min-w-[200px] max-w-xs">
                                    <Search className="h-3.5 w-3.5 text-slate-400 absolute start-3 top-2.5" />
                                    <input
                                        type="text"
                                        value={auditSearch}
                                        onChange={(e) => handleAuditSearchChange(e.target.value)}
                                        placeholder={t('audit.search_placeholder')}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ps-8 pe-7 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                    />
                                    {auditSearch && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                clearSearchTimer('audit');
                                                setAuditSearch('');
                                                navigateWithFilters('audit', {
                                                    audit_q: '',
                                                    audit_cat: auditCategory,
                                                    audit_from: auditFrom,
                                                    audit_to: auditTo,
                                                    audit_page: 1,
                                                });
                                            }}
                                            aria-label={t('admin.filter_reset')}
                                            className="absolute end-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                                <input
                                    type="date"
                                    value={auditFrom}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setAuditFrom(val);
                                        navigateWithFilters('audit', {
                                            audit_q: auditSearch,
                                            audit_cat: auditCategory,
                                            audit_from: val,
                                            audit_to: auditTo,
                                            audit_page: 1,
                                        });
                                    }}
                                    title={t('admin.date_from')}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                                />
                                <input
                                    type="date"
                                    value={auditTo}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setAuditTo(val);
                                        navigateWithFilters('audit', {
                                            audit_q: auditSearch,
                                            audit_cat: auditCategory,
                                            audit_from: auditFrom,
                                            audit_to: val,
                                            audit_page: 1,
                                        });
                                    }}
                                    title={t('admin.date_to')}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                                />
                                <button
                                    type="submit"
                                    className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                >
                                    {t('admin.filter_apply')}
                                </button>
                                {(auditSearch || auditCategory !== 'all' || auditFrom || auditTo) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            clearSearchTimer('audit');
                                            setAuditSearch('');
                                            setAuditCategory('all');
                                            setAuditFrom('');
                                            setAuditTo('');
                                            navigateWithFilters('audit', {
                                                audit_q: '',
                                                audit_cat: 'all',
                                                audit_from: '',
                                                audit_to: '',
                                                audit_page: 1,
                                            });
                                        }}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                        {t('admin.filter_reset')}
                                    </button>
                                )}
                            </form>

                            <div className="flex flex-wrap items-center gap-1.5">
                                {[
                                    'all',
                                    'user',
                                    'exam',
                                    'group',
                                    'attempt',
                                    'certificate',
                                    'report',
                                    'notification',
                                    'subscription',
                                    'system',
                                    'settings',
                                ].map((cat) => (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => {
                                            setAuditCategory(cat);
                                            navigateWithFilters('audit', {
                                                audit_q: auditSearch,
                                                audit_cat: cat,
                                                audit_from: auditFrom,
                                                audit_to: auditTo,
                                                audit_page: 1,
                                            });
                                        }}
                                        className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                            auditCategory === cat
                                                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                        }`}
                                    >
                                        {t(`audit.cat_${cat}`)}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {filteredAuditLogs.length === 0 ? (
                            <div className="p-10 text-center text-xs text-slate-400">
                                {t('audit.empty')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-50/70 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <tr>
                                            {[
                                                { key: 'created_at', label: t('audit.col_time'), pad: 'px-5' },
                                                { key: 'actor', label: t('audit.col_actor'), pad: 'px-4' },
                                                { key: 'action', label: t('audit.col_action'), pad: 'px-4' },
                                                { key: 'target', label: t('audit.col_target'), pad: 'px-4' },
                                            ].map((col) => {
                                                const active = auditSortKey === col.key;
                                                const SortIcon = !active
                                                    ? ArrowUpDown
                                                    : auditSortDir === 'asc'
                                                      ? ArrowUp
                                                      : ArrowDown;
                                                return (
                                                    <th key={col.key} className={`text-start ${col.pad} py-3 font-semibold`}>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleAuditSort(col.key)}
                                                            className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer transition-colors ${
                                                                active
                                                                    ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                                                                    : 'hover:text-slate-800 dark:hover:text-slate-200'
                                                            }`}
                                                        >
                                                            <span>{col.label}</span>
                                                            <SortIcon className="h-3 w-3 shrink-0" />
                                                        </button>
                                                    </th>
                                                );
                                            })}
                                            <th className="text-start px-4 py-3 font-semibold">{t('audit.col_details')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {filteredAuditLogs.map((log) => {
                                            const { Icon: ActionIcon, cls: actionCls } = getAuditActionMeta(log.action);
                                            const actionLabel =
                                                t(`audit.action_${log.action.replace(/\./g, '_')}`) || log.action;
                                            return (
                                            <tr
                                                key={log.id}
                                                className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                                            >
                                                <td className="px-5 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono text-[11px]">
                                                    {log.created_at
                                                        ? new Date(log.created_at).toLocaleString(
                                                              locale === 'ar' ? 'ar-EG' : 'en-US'
                                                          )
                                                        : '—'}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    {log.actor ? (
                                                        <div>
                                                            <div className="font-semibold text-slate-900 dark:text-white">
                                                                {log.actor.name}
                                                            </div>
                                                            <div className="text-[10px] text-slate-400" dir="ltr">
                                                                {log.actor.email}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">System</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${actionCls}`}
                                                        >
                                                            <ActionIcon className="h-3.5 w-3.5 shrink-0" />
                                                            <span>{actionLabel}</span>
                                                        </span>
                                                        <span className="font-mono text-[10px] text-slate-400 ps-0.5" dir="ltr">
                                                            {log.action}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200 max-w-xs truncate">
                                                    {log.target_label || (log.target_type ? `${log.target_type} #${log.target_id}` : '—')}
                                                </td>
                                                <td className="px-4 py-3 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                                    <div className="flex flex-wrap gap-1">
                                                        {log.metadata &&
                                                            Object.entries(log.metadata).map(([k, v]) => (
                                                                <span
                                                                    key={k}
                                                                    className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5"
                                                                >
                                                                    {k}:{' '}
                                                                    {typeof v === 'object' && v !== null
                                                                        ? JSON.stringify(v)
                                                                        : String(v)}
                                                                </span>
                                                            ))}
                                                        {log.ip_address && (
                                                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5">
                                                                IP: {log.ip_address}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        <PaginationControls
                            paginator={auditLogsPage}
                            onPageChange={(page) => navigateWithFilters('audit', { audit_page: page })}
                        />
                    </section>
                )}

                {/* TAB: RECYCLE BIN / TRASH */}
                {activeTab === 'trash' && <TrashTab trashItems={trashItems} />}

                {/* TAB: SYSTEM HEALTH & AI */}
                {activeTab === 'system' && (
                    <SystemHealthTab
                        systemHealth={systemHealth}
                        onOpenSettings={() => selectSection('settings')}
                    />
                )}
            </AdminSidebar>
        </AppLayout>
    );
}
