import { router, useForm } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    BookOpen,
    CheckCircle2,
    Clock,
    Crown,
    Download,
    Edit3,
    LogOut,
    Mail,
    MailCheck,
    Plus,
    Save,
    Search,
    Shield,
    ShieldAlert,
    Trash2,
    User,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';
import PaginationControls from './PaginationControls';

export default function UsersManagementTab({
    users = [],
    usersPage = null,
    pendingTeachers: pendingTeachersProp = null,
    groups = [],
    subscriptionTiers = [],
    loginHistories = [],
    filters = {},
    currentUser,
    onNavigate,
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();

    const [userSearch, setUserSearch] = useState(filters.user_q ?? '');
    const [userRoleFilter, setUserRoleFilter] = useState(filters.user_role ?? 'all');
    const [userFrom, setUserFrom] = useState(filters.user_from ?? '');
    const [userTo, setUserTo] = useState(filters.user_to ?? '');
    const [userSort, setUserSort] = useState(filters.user_sort ?? 'id');
    const [userDir, setUserDir] = useState(filters.user_dir ?? 'desc');
    const [showUserForm, setShowUserForm] = useState(false);
    const [editingUser, setEditingUser] = useState(null);

    const [selectedIds, setSelectedIds] = useState([]);
    const [bulkAction, setBulkAction] = useState('activate');
    const [bulkGroupId, setBulkGroupId] = useState(groups[0]?.id ? String(groups[0].id) : '');
    const [busyId, setBusyId] = useState(null);

    const [rejectReasons, setRejectReasons] = useState({});
    const [rejectingUserId, setRejectingUserId] = useState(null);

    const userForm = useForm({
        name: '',
        email: '',
        password: '',
        role: 'student',
        admin_subrole: 'super_admin',
        subscription_tier_id: '',
        subscription_expires_at: '',
        headline: '',
        is_active: true,
        email_verified: true,
        group_ids: [],
    });

    const pendingTeachers = useMemo(
        () => pendingTeachersProp ?? users.filter((u) => u.teacher_approval_status === 'pending'),
        [pendingTeachersProp, users]
    );

    const filteredUsers = useMemo(() => {
        if (usersPage) {
            return usersPage.data ?? [];
        }
        const dir = userDir === 'asc' ? 1 : -1;
        return [...users].sort((a, b) => {
            if (userSort === 'name') {
                return String(a.name ?? '').localeCompare(String(b.name ?? '')) * dir;
            }
            if (userSort === 'role') {
                return String(a.role ?? '').localeCompare(String(b.role ?? '')) * dir;
            }
            if (userSort === 'activity') {
                const actA = (a.created_exams_count ?? 0) + (a.attempts_count ?? 0);
                const actB = (b.created_exams_count ?? 0) + (b.attempts_count ?? 0);
                return (actA - actB || a.id - b.id) * dir;
            }
            if (userSort === 'status') {
                const stA = (a.is_active ? 2 : 0) + (a.email_verified ? 1 : 0);
                const stB = (b.is_active ? 2 : 0) + (b.email_verified ? 1 : 0);
                return (stA - stB || a.id - b.id) * dir;
            }
            return (a.id - b.id) * dir;
        });
    }, [usersPage, users, userSort, userDir]);

    const userSearchTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (userSearchTimerRef.current) {
                clearTimeout(userSearchTimerRef.current);
            }
        };
    }, []);

    const navigateUsers = (overrides = {}) => {
        if (!onNavigate) return;
        onNavigate('users', {
            user_q: userSearch,
            user_role: userRoleFilter,
            user_from: userFrom,
            user_to: userTo,
            user_sort: userSort,
            user_dir: userDir,
            users_page: 1,
            ...overrides,
        });
    };

    const handleUserSearchChange = (value) => {
        setUserSearch(value);
        if (userSearchTimerRef.current) {
            clearTimeout(userSearchTimerRef.current);
        }
        userSearchTimerRef.current = setTimeout(() => {
            navigateUsers({ user_q: value, users_page: 1 });
        }, 250);
    };

    const toggleUserSort = (sortKey, defaultDirection = 'asc') => {
        let nextSort = sortKey;
        let nextDir = defaultDirection;
        if (userSort === sortKey) {
            nextDir = userDir === 'asc' ? 'desc' : 'asc';
        }
        setUserSort(nextSort);
        setUserDir(nextDir);
        navigateUsers({ user_sort: nextSort, user_dir: nextDir, users_page: 1 });
    };

    const renderSortHeader = (sortKey, label, defaultDirection = 'asc', extraClass = 'px-4') => {
        const isActive = userSort === sortKey;
        const SortIcon = !isActive ? ArrowUpDown : userDir === 'asc' ? ArrowUp : ArrowDown;

        return (
            <th
                className={`text-start py-3 whitespace-nowrap ${extraClass}`}
                aria-sort={isActive ? (userDir === 'asc' ? 'ascending' : 'descending') : 'none'}
            >
                <button
                    type="button"
                    onClick={() => toggleUserSort(sortKey, defaultDirection)}
                    className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                        isActive
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                >
                    <span>{label}</span>
                    <SortIcon className="h-3.5 w-3.5 shrink-0" />
                </button>
            </th>
        );
    };

    const resetUserFilters = () => {
        if (userSearchTimerRef.current) {
            clearTimeout(userSearchTimerRef.current);
        }
        setUserSearch('');
        setUserRoleFilter('all');
        setUserFrom('');
        setUserTo('');
        setUserSort('id');
        setUserDir('desc');
        if (onNavigate) {
            onNavigate('users', {
                user_q: '',
                user_role: 'all',
                user_from: '',
                user_to: '',
                user_sort: 'id',
                user_dir: 'desc',
                users_page: 1,
            });
        }
    };

    const exportUsersUrl = useMemo(() => {
        const params = new URLSearchParams();
        if (userSearch.trim()) params.set('user_q', userSearch.trim());
        if (userRoleFilter && userRoleFilter !== 'all') params.set('user_role', userRoleFilter);
        if (userFrom) params.set('user_from', userFrom);
        if (userTo) params.set('user_to', userTo);
        if (userSort && userSort !== 'id') params.set('user_sort', userSort);
        if (userDir && (userSort !== 'id' || userDir !== 'desc')) params.set('user_dir', userDir);
        const qs = params.toString();
        return `/admin/export/users${qs ? `?${qs}` : ''}`;
    }, [userSearch, userRoleFilter, userFrom, userTo, userSort, userDir]);

    const allFilteredSelected =
        filteredUsers.length > 0 && filteredUsers.every((u) => selectedIds.includes(u.id));

    const toggleSelectAll = () => {
        if (allFilteredSelected) {
            const filteredSet = new Set(filteredUsers.map((u) => u.id));
            setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
            return;
        }
        const merged = new Set([...selectedIds, ...filteredUsers.map((u) => u.id)]);
        setSelectedIds(Array.from(merged));
    };

    const toggleSelectUser = (userId) => {
        setSelectedIds((prev) =>
            prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
        );
    };

    const openCreateUser = () => {
        setEditingUser(null);
        userForm.setData({
            name: '',
            email: '',
            password: '',
            role: 'student',
            admin_subrole: 'super_admin',
            subscription_tier_id: '',
            subscription_expires_at: '',
            headline: '',
            is_active: true,
            email_verified: true,
            group_ids: [],
        });
        userForm.clearErrors();
        setShowUserForm(true);
    };

    const openEditUser = (u) => {
        setEditingUser(u);
        userForm.setData({
            name: u.name,
            email: u.email,
            password: '',
            role: u.role === 'teacher' ? 'instructor' : u.role,
            admin_subrole: u.admin_subrole ?? 'super_admin',
            subscription_tier_id: u.subscription_tier_id ? String(u.subscription_tier_id) : '',
            subscription_expires_at: u.subscription_expires_at ? String(u.subscription_expires_at).slice(0, 10) : '',
            headline: u.headline ?? '',
            is_active: Boolean(u.is_active),
            email_verified: Boolean(u.email_verified),
            group_ids: (u.groups ?? []).map((g) => g.id),
        });
        userForm.clearErrors();
        setShowUserForm(true);
    };

    const toggleUserGroup = (groupId) => {
        const current = userForm.data.group_ids ?? [];
        if (current.includes(groupId)) {
            userForm.setData(
                'group_ids',
                current.filter((id) => id !== groupId)
            );
        } else {
            userForm.setData('group_ids', [...current, groupId]);
        }
    };

    const submitUser = (e) => {
        e.preventDefault();
        if (editingUser) {
            userForm.put(`/admin/users/${editingUser.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setShowUserForm(false);
                    setEditingUser(null);
                },
            });
        } else {
            userForm.post('/admin/users', {
                preserveScroll: true,
                onSuccess: () => {
                    setShowUserForm(false);
                    userForm.reset();
                },
            });
        }
    };

    const deleteUser = async (u) => {
        const hasOwnedAssets = (u.created_exams_count ?? 0) > 0 || (u.advised_groups_count ?? 0) > 0;
        const message = hasOwnedAssets
            ? `${t('admin.delete_teacher_warning', {
                  name: u.name,
                  exams: u.created_exams_count ?? 0,
                  groups: u.advised_groups_count ?? 0,
              })}\n\n${t('admin.delete_user_confirm', { name: u.name })}`
            : t('admin.delete_user_confirm', { name: u.name });

        const ok = await confirm({
            title: t('admin.delete_user'),
            message,
            confirmText: t('admin.delete_user'),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/admin/users/${u.id}`, { preserveScroll: true });
        }
    };

    const verifyUserEmail = (u) => {
        setBusyId(`verify-${u.id}`);
        router.post(
            `/admin/users/${u.id}/verify-email`,
            {},
            { preserveScroll: true, onFinish: () => setBusyId(null) }
        );
    };

    const resendVerification = (u) => {
        setBusyId(`resend-${u.id}`);
        router.post(
            `/admin/users/${u.id}/resend-verification`,
            {},
            { preserveScroll: true, onFinish: () => setBusyId(null) }
        );
    };

    const forceLogoutUser = async (u) => {
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('admin.force_logout_confirm', { name: u.name }),
            tone: 'warning',
        });
        if (!ok) {
            return;
        }
        setBusyId(`logout-${u.id}`);
        router.post(
            `/admin/users/${u.id}/force-logout`,
            {},
            { preserveScroll: true, onFinish: () => setBusyId(null) }
        );
    };

    const approveTeacher = (u) => {
        setBusyId(`approve-${u.id}`);
        router.post(
            `/admin/users/${u.id}/approve-teacher`,
            {},
            { preserveScroll: true, onFinish: () => setBusyId(null) }
        );
    };

    const rejectTeacher = (u) => {
        setBusyId(`reject-${u.id}`);
        router.post(
            `/admin/users/${u.id}/reject-teacher`,
            { reason: rejectReasons[u.id] ?? '' },
            {
                preserveScroll: true,
                onSuccess: () => setRejectingUserId(null),
                onFinish: () => setBusyId(null),
            }
        );
    };

    const applyBulkAction = () => {
        if (selectedIds.length === 0) return;
        setBusyId('bulk');
        router.post(
            '/admin/users/bulk',
            {
                action: bulkAction,
                user_ids: selectedIds,
                group_id: bulkAction === 'assign_group' ? bulkGroupId : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setBusyId(null),
            }
        );
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <div className="space-y-4">
            {/* PENDING TEACHER APPROVAL QUEUE */}
            {pendingTeachers.length > 0 && (
                <div className="rounded-2xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/50 dark:bg-sky-950/25 p-5 shadow-sm space-y-3">
                    <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 shrink-0">
                            <Clock className="h-4 w-4" />
                        </span>
                        <div>
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('admin.pending_teachers_title', { count: pendingTeachers.length })}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('admin.pending_teachers_sub')}
                            </p>
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-3">
                        {pendingTeachers.map((applicant) => (
                            <div
                                key={applicant.id}
                                className="min-w-0 rounded-xl border border-sky-200/80 dark:border-sky-800/50 bg-white dark:bg-slate-900 p-4 space-y-3"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                            {applicant.name}
                                        </div>
                                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                                            {applicant.email}
                                        </div>
                                        {applicant.headline && (
                                            <div className="text-[11px] text-slate-400 mt-0.5 break-words">
                                                {applicant.headline}
                                            </div>
                                        )}
                                    </div>
                                    <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200/80 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300 shrink-0">
                                        <Clock className="h-3 w-3 shrink-0" />
                                        {t('admin.badge_pending_teacher')}
                                    </span>
                                </div>

                                {rejectingUserId === applicant.id ? (
                                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                        <input
                                            type="text"
                                            value={rejectReasons[applicant.id] ?? ''}
                                            onChange={(e) =>
                                                setRejectReasons((prev) => ({
                                                    ...prev,
                                                    [applicant.id]: e.target.value,
                                                }))
                                            }
                                            placeholder={t('admin.reject_reason_ph')}
                                            className="flex-1 min-w-[120px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setRejectingUserId(null)}
                                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                        >
                                            {t('teacher.cancel')}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyId === `reject-${applicant.id}`}
                                            onClick={() => rejectTeacher(applicant)}
                                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                                        >
                                            {t('admin.reject_teacher')}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            disabled={busyId === `reject-${applicant.id}`}
                                            onClick={() => setRejectingUserId(applicant.id)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                        >
                                            <XCircle className="h-3.5 w-3.5" />
                                            {t('admin.reject_teacher')}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyId === `approve-${applicant.id}`}
                                            onClick={() => approveTeacher(applicant)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            {t('admin.approve_teacher')}
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* SEARCH, FILTERS, EXPORT & ADD USER */}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    if (userSearchTimerRef.current) {
                        clearTimeout(userSearchTimerRef.current);
                    }
                    navigateUsers();
                }}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-wrap items-end justify-between gap-3"
            >
                <div className="flex flex-wrap items-end gap-2.5 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                        <input
                            type="text"
                            value={userSearch}
                            onChange={(e) => handleUserSearchChange(e.target.value)}
                            placeholder={t('admin.search_users')}
                            className={`${inputClass} ps-9 pe-8`}
                        />
                        {userSearch && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (userSearchTimerRef.current) {
                                        clearTimeout(userSearchTimerRef.current);
                                    }
                                    setUserSearch('');
                                    navigateUsers({ user_q: '', users_page: 1 });
                                }}
                                aria-label={t('admin.filter_reset')}
                                className="absolute end-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>

                    <select
                        value={userRoleFilter}
                        onChange={(e) => {
                            const val = e.target.value;
                            setUserRoleFilter(val);
                            navigateUsers({ user_role: val });
                        }}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('admin.all_roles')}</option>
                        <option value="admin">{t('role.admin')}</option>
                        <option value="instructor">{t('role.instructor')}</option>
                        <option value="student">{t('role.student')}</option>
                        <option value="pending_teachers">{t('admin.filter_pending_teachers')}</option>
                        <option value="unverified">{t('admin.filter_unverified')}</option>
                        <option value="suspended">{t('admin.filter_suspended')}</option>
                    </select>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <input
                            type="date"
                            value={userFrom}
                            onChange={(e) => {
                                const val = e.target.value;
                                setUserFrom(val);
                                navigateUsers({ user_from: val, users_page: 1 });
                            }}
                            aria-label={t('admin.date_from')}
                            title={t('admin.date_from')}
                            className="min-w-0 flex-1 sm:flex-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                        />
                        <span className="text-xs text-slate-400">—</span>
                        <input
                            type="date"
                            value={userTo}
                            onChange={(e) => {
                                const val = e.target.value;
                                setUserTo(val);
                                navigateUsers({ user_to: val, users_page: 1 });
                            }}
                            aria-label={t('admin.date_to')}
                            title={t('admin.date_to')}
                            className="min-w-0 flex-1 sm:flex-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                        />
                    </div>

                    <button
                        type="submit"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                        {t('admin.filter_apply')}
                    </button>

                    {(userSearch || userRoleFilter !== 'all' || userFrom || userTo || userSort !== 'id') && (
                        <button
                            type="button"
                            onClick={resetUserFilters}
                            className="rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                            {t('admin.filter_reset')}
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <a
                        href={exportUsersUrl}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                        <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{t('admin.export_csv')}</span>
                    </a>

                    <button
                        type="button"
                        onClick={openCreateUser}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                    >
                        <Plus className="h-4 w-4" />
                        {t('admin.add_user')}
                    </button>
                </div>
            </form>

            {/* BULK ACTION BAR */}
            {selectedIds.length > 0 && (
                <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                        <Users className="h-4 w-4" />
                        <span>{t('admin.bulk_selected', { count: selectedIds.length })}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={bulkAction}
                            onChange={(e) => setBulkAction(e.target.value)}
                            className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                            <option value="activate">{t('admin.bulk_activate')}</option>
                            <option value="suspend">{t('admin.bulk_suspend')}</option>
                            <option value="verify_email">{t('admin.bulk_verify')}</option>
                            <option value="force_logout">{t('admin.bulk_force_logout')}</option>
                            {groups.length > 0 && (
                                <option value="assign_group">{t('admin.bulk_assign_group')}</option>
                            )}
                        </select>

                        {bulkAction === 'assign_group' && groups.length > 0 && (
                            <select
                                value={bulkGroupId}
                                onChange={(e) => setBulkGroupId(e.target.value)}
                                className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                {groups.map((grp) => (
                                    <option key={grp.id} value={grp.id}>
                                        {grp.name}
                                    </option>
                                ))}
                            </select>
                        )}

                        <button
                            type="button"
                            disabled={busyId === 'bulk'}
                            onClick={applyBulkAction}
                            className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                            {t('admin.bulk_apply')}
                        </button>
                        <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                            {t('admin.bulk_clear')}
                        </button>
                    </div>
                </div>
            )}

            {/* CREATE / EDIT USER FORM */}
            {showUserForm && (
                <form
                    onSubmit={submitUser}
                    className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
                >
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {editingUser ? t('admin.edit_user') : t('admin.add_user')}
                        </h2>
                        <button
                            type="button"
                            onClick={() => setShowUserForm(false)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.full_name')}
                            </label>
                            <input
                                type="text"
                                value={userForm.data.name}
                                onChange={(e) => userForm.setData('name', e.target.value)}
                                className={inputClass}
                                required
                            />
                            {userForm.errors.name && (
                                <p className="text-xs text-rose-600 mt-1">{userForm.errors.name}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.email')}
                            </label>
                            <input
                                type="email"
                                value={userForm.data.email}
                                onChange={(e) => userForm.setData('email', e.target.value)}
                                className={inputClass}
                                required
                            />
                            {userForm.errors.email && (
                                <p className="text-xs text-rose-600 mt-1">{userForm.errors.email}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('admin.col_role')}
                            </label>
                            <select
                                value={userForm.data.role}
                                onChange={(e) => userForm.setData('role', e.target.value)}
                                className={inputClass}
                            >
                                <option value="student">{t('role.student')}</option>
                                <option value="instructor">{t('role.instructor')}</option>
                                <option value="admin">{t('role.admin')}</option>
                            </select>
                        </div>

                        {userForm.data.role === 'admin' && (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.subrole_label')}
                                </label>
                                <select
                                    value={userForm.data.admin_subrole}
                                    onChange={(e) => userForm.setData('admin_subrole', e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="super_admin">{t('admin.subrole_super_admin')}</option>
                                    <option value="content_moderator">{t('admin.subrole_content_moderator')}</option>
                                    <option value="exam_proctor">{t('admin.subrole_exam_proctor')}</option>
                                    <option value="department_head">{t('admin.subrole_department_head')}</option>
                                </select>
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {editingUser ? t('admin.password_optional') : t('auth.password')}
                            </label>
                            <input
                                type="password"
                                value={userForm.data.password}
                                onChange={(e) => userForm.setData('password', e.target.value)}
                                className={inputClass}
                                required={!editingUser}
                            />
                            {userForm.errors.password && (
                                <p className="text-xs text-rose-600 mt-1">{userForm.errors.password}</p>
                            )}
                        </div>

                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.headline_optional')}
                            </label>
                            <input
                                type="text"
                                value={userForm.data.headline}
                                onChange={(e) => userForm.setData('headline', e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        {subscriptionTiers.length > 0 && (
                            <>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                                        <Crown className="h-3.5 w-3.5 text-amber-500" />
                                        {t('admin.user_subscription_tier')}
                                    </label>
                                    <select
                                        value={userForm.data.subscription_tier_id}
                                        onChange={(e) => userForm.setData('subscription_tier_id', e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="">{t('admin.user_tier_default')}</option>
                                        {subscriptionTiers.map((tier) => (
                                            <option key={tier.id} value={String(tier.id)}>
                                                {locale === 'ar' ? tier.name_ar || tier.name_en : tier.name_en}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.user_subscription_expires')}
                                    </label>
                                    <input
                                        type="date"
                                        dir="ltr"
                                        value={userForm.data.subscription_expires_at}
                                        onChange={(e) => userForm.setData('subscription_expires_at', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                            </>
                        )}

                        {groups.length > 0 && (
                            <div className="sm:col-span-2 lg:col-span-3">
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('groups.assign_user_groups')}
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {groups.map((grp) => {
                                        const selected = (userForm.data.group_ids ?? []).includes(grp.id);

                                        return (
                                            <button
                                                key={grp.id}
                                                type="button"
                                                onClick={() => toggleUserGroup(grp.id)}
                                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                                    selected
                                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                                                }`}
                                            >
                                                <span
                                                    className="h-2 w-2 rounded-full"
                                                    style={{
                                                        backgroundColor: selected
                                                            ? '#ffffff'
                                                            : grp.color || '#4f46e5',
                                                    }}
                                                />
                                                {grp.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                        <div className="flex flex-wrap items-center gap-4">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={userForm.data.is_active}
                                    onChange={(e) => userForm.setData('is_active', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                {t('admin.user_active')}
                            </label>

                            {!editingUser && (
                                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={userForm.data.email_verified}
                                        onChange={(e) => userForm.setData('email_verified', e.target.checked)}
                                        className="rounded border-slate-300 text-indigo-600"
                                    />
                                    {t('admin.user_email_verified')}
                                </label>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowUserForm(false)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                                {t('teacher.cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={userForm.processing}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {t('teacher.save_changes')}
                            </button>
                        </div>
                    </div>
                </form>
            )}

            {/* USERS TABLE */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <tr>
                            <th className="px-4 py-3 text-start w-10">
                                <input
                                    type="checkbox"
                                    checked={allFilteredSelected}
                                    onChange={toggleSelectAll}
                                    className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                                    aria-label="Select all users"
                                />
                            </th>
                            {renderSortHeader('name', t('admin.col_user'), 'asc', 'px-4')}
                            {renderSortHeader('role', t('admin.col_role'), 'asc', 'px-4')}
                            {renderSortHeader('activity', t('admin.col_activity'), 'desc', 'px-4')}
                            {renderSortHeader('status', t('admin.col_status'), 'desc', 'px-4')}
                            <th className="text-end px-5 py-3 font-semibold uppercase tracking-wider whitespace-nowrap">
                                {t('admin.col_actions')}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredUsers.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-400">
                                    {t('admin.users_empty')}
                                </td>
                            </tr>
                        ) : (
                            filteredUsers.map((u) => {
                            const isSelected = selectedIds.includes(u.id);
                            return (
                            <tr
                                key={u.id}
                                className={
                                    isSelected
                                        ? 'bg-indigo-50/50 dark:bg-indigo-950/25 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/40'
                                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                                }
                            >
                                <td className="px-4 py-3.5">
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => toggleSelectUser(u.id)}
                                        className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                                        aria-label={`Select ${u.name}`}
                                    />
                                </td>
                                <td className="px-4 py-3.5">
                                    <div className="font-semibold text-slate-900 dark:text-white">{u.name}</div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                                        {u.email}
                                    </div>
                                    {u.headline && (
                                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                            {u.headline}
                                        </div>
                                    )}
                                    {(u.groups ?? []).length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                                            {u.groups.map((g) => (
                                                <span
                                                    key={g.id}
                                                    className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                                                    style={{
                                                        borderColor: `${g.color || '#4f46e5'}35`,
                                                        backgroundColor: `${g.color || '#4f46e5'}12`,
                                                        color: g.color || '#4f46e5',
                                                    }}
                                                >
                                                    <span
                                                        className="h-1.5 w-1.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: g.color || '#4f46e5' }}
                                                    />
                                                    <span className="truncate">{g.name}</span>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </td>
                                <td className="px-4 py-3.5">
                                    <div className="flex flex-col items-start gap-1.5">
                                        <span
                                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                                u.role === 'admin'
                                                    ? 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                    : u.role === 'instructor' || u.role === 'teacher'
                                                      ? 'border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                                      : 'border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                                            }`}
                                        >
                                            {u.role === 'admin' ? (
                                                <Shield className="h-3.5 w-3.5 shrink-0" />
                                            ) : u.role === 'instructor' || u.role === 'teacher' ? (
                                                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                            ) : (
                                                <User className="h-3.5 w-3.5 shrink-0" />
                                            )}
                                            <span>{t(`role.${u.role}`)}</span>
                                        </span>
                                        {u.role === 'admin' && u.admin_subrole && (
                                            <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                                {t(`admin.subrole_${u.admin_subrole}`)}
                                            </span>
                                        )}
                                        {u.two_factor_enabled && (
                                            <span className="inline-flex items-center rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                                2FA
                                            </span>
                                        )}
                                        {u.subscription_tier && (
                                            <span
                                                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold"
                                                style={{
                                                    borderColor: `${u.subscription_tier.badge_color || '#4f46e5'}55`,
                                                    color: u.subscription_tier.badge_color || '#4f46e5',
                                                }}
                                            >
                                                <Crown className="h-2.5 w-2.5 shrink-0" />
                                                <span>
                                                    {locale === 'ar'
                                                        ? u.subscription_tier.name_ar || u.subscription_tier.name_en
                                                        : u.subscription_tier.name_en}
                                                </span>
                                            </span>
                                        )}
                                        {u.teacher_approval_status === 'pending' && (
                                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-200/80 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                                                <Clock className="h-3 w-3 shrink-0" />
                                                <span>{t('admin.badge_pending_teacher')}</span>
                                            </span>
                                        )}
                                        {u.teacher_approval_status === 'rejected' && (
                                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                                <ShieldAlert className="h-3 w-3 shrink-0" />
                                                <span>{t('admin.badge_rejected_teacher')}</span>
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400 font-mono">
                                    <div>
                                        {t('admin.exams_created', { count: u.created_exams_count })} ·{' '}
                                        {t('admin.attempts_taken', { count: u.attempts_count })}
                                    </div>
                                    {(u.advised_groups_count ?? 0) > 0 && (
                                        <div className="text-[11px] text-slate-400">
                                            {t('admin.groups_owned', { count: u.advised_groups_count })}
                                        </div>
                                    )}
                                    {u.active_sessions_count > 0 && (
                                        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 mt-1 font-sans">
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0" />
                                            <span>{t('admin.sessions_count', { count: u.active_sessions_count })}</span>
                                        </span>
                                    )}
                                </td>
                                <td className="px-4 py-3.5">
                                    <div className="flex flex-col items-start gap-1.5">
                                        {u.is_active ? (
                                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                                <span>{t('status.active')}</span>
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                                <XCircle className="h-3.5 w-3.5 shrink-0" />
                                                <span>{t('status.suspended')}</span>
                                            </span>
                                        )}
                                        {u.email_verified ? (
                                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                                <MailCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                                <span>{t('admin.email_verified')}</span>
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                                <Mail className="h-3.5 w-3.5 shrink-0" />
                                                <span>{t('admin.email_unverified')}</span>
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-5 py-3.5 text-end whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                        {!u.email_verified && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={busyId === `verify-${u.id}`}
                                                    onClick={() => verifyUserEmail(u)}
                                                    className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                                    title={t('admin.verify_now')}
                                                >
                                                    <MailCheck className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyId === `resend-${u.id}`}
                                                    onClick={() => resendVerification(u)}
                                                    className="rounded-lg border border-amber-200 dark:border-amber-800/60 p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                                                    title={t('admin.resend_verify')}
                                                >
                                                    <Mail className="h-3.5 w-3.5" />
                                                </button>
                                            </>
                                        )}

                                        {u.id !== currentUser?.id && (
                                            <button
                                                type="button"
                                                disabled={busyId === `logout-${u.id}`}
                                                onClick={() => forceLogoutUser(u)}
                                                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                                title={t('admin.force_logout')}
                                            >
                                                <LogOut className="h-3.5 w-3.5" />
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => openEditUser(u)}
                                            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                            title={t('admin.edit_user')}
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                        </button>

                                        {u.id !== currentUser?.id && (
                                            <button
                                                type="button"
                                                onClick={() => deleteUser(u)}
                                                className="rounded-lg border border-rose-200 dark:border-rose-800/60 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                                title={t('admin.delete_user')}
                                                aria-label={t('admin.delete_user')}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                            );
                        })
                        )}
                    </tbody>
                </table>
                <PaginationControls
                    paginator={usersPage}
                    onPageChange={(page) => navigateUsers({ users_page: page })}
                />
            </div>

            {loginHistories.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('admin.login_history_title')}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.login_history_sub')}
                        </p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <tr>
                                    <th className="text-start px-5 py-2.5">{t('admin.col_user')}</th>
                                    <th className="text-start px-4 py-2.5">IP</th>
                                    <th className="text-start px-4 py-2.5">{t('admin.col_status')}</th>
                                    <th className="text-end px-5 py-2.5">{t('admin.ai_col_time')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loginHistories.map((log) => (
                                    <tr key={log.id}>
                                        <td className="px-5 py-2.5">
                                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                                                {log.user_name ?? 'Guest'}
                                            </div>
                                            <div className="text-[11px] font-mono text-slate-400" dir="ltr">
                                                {log.email}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300" dir="ltr">
                                            {log.ip_address || '—'}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                                    log.status === 'success'
                                                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                        : log.status === 'two_factor_pending'
                                                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                                }`}
                                            >
                                                {t(`security.login_status_${log.status}`) || log.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-2.5 text-end font-mono text-[11px] text-slate-400 whitespace-nowrap" dir="ltr">
                                            {log.logged_in_at
                                                ? new Date(log.logged_in_at).toLocaleString(
                                                      locale === 'ar' ? 'ar-EG' : 'en-US'
                                                  )
                                                : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
