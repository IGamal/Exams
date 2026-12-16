<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\AdminSubscriptionController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CertificateController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EmailVerificationController;
use App\Http\Controllers\ExamAttemptController;
use App\Http\Controllers\FirstLoginPasswordController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PasswordResetController;
use App\Http\Controllers\SocialAuthController;
use App\Http\Controllers\StudentHubController;
use App\Http\Controllers\StudentProController;
use App\Http\Controllers\StudioController;
use App\Http\Controllers\StudioProController;
use App\Http\Controllers\SubscriptionController;
use Illuminate\Support\Facades\Route;

Route::get('/', [DashboardController::class, 'index'])->name('home');
Route::get('/privacy', fn () => app(DashboardController::class)->legalPage('privacy'))->name('legal.privacy');
Route::get('/terms', fn () => app(DashboardController::class)->legalPage('terms'))->name('legal.terms');
Route::get('/faq', fn () => app(DashboardController::class)->legalPage('faq'))->name('legal.faq');
Route::get('/verify', [CertificateController::class, 'verifyPage'])->name('certificates.verify');
Route::get('/certificates/{certificate:certificate_code}', [CertificateController::class, 'show'])->name('certificates.show');
Route::get('/pricing', [SubscriptionController::class, 'index'])->name('pricing');
Route::get('/subscription', [SubscriptionController::class, 'index'])->name('subscription.index');
Route::get('/subscription/paymob/callback', [SubscriptionController::class, 'paymobCallback'])->name('subscription.paymob.callback');
Route::post('/webhooks/paymob', [SubscriptionController::class, 'paymobWebhook'])->name('subscription.paymob.webhook');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.store');
    Route::get('/two-factor-challenge', [AuthController::class, 'showTwoFactorChallenge'])->name('two-factor.login');
    Route::post('/two-factor-challenge', [AuthController::class, 'verifyTwoFactorChallenge'])->name('two-factor.verify');
    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->name('register.store');

    Route::get('/forgot-password', [PasswordResetController::class, 'showForgotForm'])->name('password.request');
    Route::post('/forgot-password', [PasswordResetController::class, 'sendResetLink'])
        ->middleware('throttle:6,1')
        ->name('password.email');
    Route::get('/reset-password/{token}', [PasswordResetController::class, 'showResetForm'])->name('password.reset');
    Route::post('/reset-password', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:6,1')
        ->name('password.update');

    Route::get('/auth/{provider}/redirect', [SocialAuthController::class, 'redirect'])
        ->whereIn('provider', ['google', 'facebook', 'x'])
        ->name('social.redirect');
    Route::get('/auth/{provider}/callback', [SocialAuthController::class, 'callback'])
        ->whereIn('provider', ['google', 'facebook', 'x'])
        ->name('social.callback');
});

Route::get('/first-login/password', [FirstLoginPasswordController::class, 'show'])->name('first-login.password.show');
Route::post('/first-login/password', [FirstLoginPasswordController::class, 'update'])->name('first-login.password.update');

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/email/verify', [EmailVerificationController::class, 'notice'])->name('verification.notice');
    Route::get('/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])
        ->middleware(['signed', 'throttle:6,1'])
        ->name('verification.verify');
    Route::post('/email/verification-notification', [EmailVerificationController::class, 'resend'])
        ->middleware('throttle:6,1')
        ->name('verification.send');

    Route::get('/account', [AccountController::class, 'edit'])->name('account.edit');
    Route::post('/account/profile', [AccountController::class, 'updateProfile'])->name('account.profile.update');
    Route::put('/account/password', [AccountController::class, 'updatePassword'])->name('account.password.update');
    Route::delete('/account/avatar', [AccountController::class, 'destroyAvatar'])->name('account.avatar.destroy');
    Route::post('/account/two-factor/setup', [AccountController::class, 'setupTwoFactor'])->name('account.two-factor.setup');
    Route::post('/account/two-factor/confirm', [AccountController::class, 'confirmTwoFactor'])->name('account.two-factor.confirm');
    Route::delete('/account/two-factor', [AccountController::class, 'disableTwoFactor'])->name('account.two-factor.disable');

    Route::post('/subscription/subscribe', [SubscriptionController::class, 'subscribe'])->name('subscription.subscribe');
    Route::post('/subscription/cancel', [SubscriptionController::class, 'cancel'])->name('subscription.cancel');

    Route::post('/notifications/{notification}/read', [NotificationController::class, 'markRead'])->name('notifications.read');
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead'])->name('notifications.read-all');

    Route::get('/student', [StudentHubController::class, 'index'])->name('student.index');
    Route::get('/student/pro', fn () => redirect()->route('student.section', ['tab' => 'planner']))->name('student.pro');
    Route::get('/student/{tab}', [StudentHubController::class, 'index'])
        ->whereIn('tab', ['overview', 'attempts', 'certificates', 'mistakes', 'planner'])
        ->name('student.section');
    Route::post('/student/mistakes/{question}/toggle-mastered', [StudentHubController::class, 'toggleMistakeMastered'])->name('student.mistakes.toggle');
    Route::patch('/student/mistakes/{question}/notes', [StudentHubController::class, 'updateMistakeNotes'])->name('student.mistakes.notes');
    Route::post('/student/mistakes/{question}/ai-tutor', [StudentProController::class, 'askAiTutor'])->name('student.mistakes.ai-tutor');
    Route::post('/student/mistakes/{question}/review-rating', [StudentProController::class, 'submitSpacedRepetitionReview'])->name('student.mistakes.review-rating');
    Route::post('/student/practice/custom', [StudentProController::class, 'startTargetedPractice'])->name('student.practice.custom');
    Route::post('/student/study-goals', [StudentProController::class, 'storeStudyGoal'])->name('student.study-goals.store');
    Route::patch('/student/study-goals/{goal}', [StudentProController::class, 'updateStudyGoal'])->name('student.study-goals.update');
    Route::delete('/student/study-goals/{goal}', [StudentProController::class, 'destroyStudyGoal'])->name('student.study-goals.destroy');
    Route::post('/student/study-goals/{goal}/generate-roadmap', [StudentProController::class, 'generateStudyRoadmap'])->name('student.study-goals.roadmap');

    Route::get('/exams/{exam}/take', [ExamAttemptController::class, 'start'])->name('exams.take');
    Route::post('/exams/{exam}/start', [ExamAttemptController::class, 'start'])->name('exams.start');
    Route::get('/attempts/{attempt}', [ExamAttemptController::class, 'show'])->name('attempts.show');
    Route::post('/attempts/{attempt}/answer', [ExamAttemptController::class, 'answer'])->name('attempts.answer');
    Route::post('/attempts/{attempt}/heartbeat', [ExamAttemptController::class, 'heartbeat'])->name('attempts.heartbeat');
    Route::post('/attempts/{attempt}/violation', [ExamAttemptController::class, 'recordViolation'])->name('attempts.violation');
    Route::post('/attempts/{attempt}/proctor-snapshot', [ExamAttemptController::class, 'uploadProctorSnapshot'])->name('attempts.proctor-snapshot');
    Route::post('/attempts/{attempt}/report-question', [ExamAttemptController::class, 'reportQuestion'])->name('attempts.report-question');
    Route::post('/attempts/{attempt}/finish', [ExamAttemptController::class, 'finish'])->name('attempts.finish');
    Route::get('/attempts/{attempt}/results', [ExamAttemptController::class, 'results'])->name('attempts.results');
    Route::post('/attempts/{attempt}/ai-summary', [ExamAttemptController::class, 'generateAiSummary'])->name('attempts.ai-summary');

    Route::get('/teacher', [StudioController::class, 'index'])->name('teacher.index');
    Route::get('/teacher/exams/create', [StudioController::class, 'createExam'])->name('teacher.exams.create');
    Route::get('/teacher/students', [StudioController::class, 'students'])->name('teacher.students.index');
    Route::get('/teacher/students/{student}', [StudioController::class, 'showStudent'])->name('teacher.students.show');
    Route::get('/teacher/groups', [StudioController::class, 'groups'])->name('teacher.groups.index');
    Route::get('/teacher/groups/{group}', [StudioController::class, 'showGroup'])->name('teacher.groups.show');
    Route::get('/teacher/{tab}', [StudioController::class, 'index'])
        ->whereIn('tab', ['overview', 'results', 'live', 'exams', 'questions', 'reports', 'diagnostics', 'grading', 'pro'])
        ->name('teacher.section');
    Route::post('/groups/join', [DashboardController::class, 'joinGroup'])->name('groups.join');

    Route::prefix('studio')->name('studio.')->group(function () {
        Route::get('/', [StudioController::class, 'index'])->name('index');
        Route::get('/exams/create', fn () => redirect()->route('teacher.exams.create'))->name('exams.create');
        Route::post('/exams/ai-generate', [StudioController::class, 'aiGenerateDrafts'])->name('exams.ai-generate');
        Route::post('/exams', [StudioController::class, 'storeExam'])->name('exams.store');
        Route::get('/exams/{exam}', [StudioController::class, 'showExam'])->name('exams.show');
        Route::get('/exams/{exam}/printable', [StudioController::class, 'printableExam'])->name('exams.printable');
        Route::get('/exams/{exam}/export-json', [StudioController::class, 'exportExamJson'])->name('exams.export-json');
        Route::match(['get', 'post'], '/exams/{exam}/preview', [StudioController::class, 'previewExam'])->name('exams.preview');
        Route::put('/exams/{exam}', [StudioController::class, 'updateExam'])->name('exams.update');
        Route::patch('/exams/{exam}/status', [StudioController::class, 'updateExamStatus'])->name('exams.status');
        Route::post('/exams/{exam}/duplicate', [StudioController::class, 'duplicateExam'])->name('exams.duplicate');
        Route::delete('/exams/{exam}', [StudioController::class, 'destroyExam'])->name('exams.destroy');
        Route::post('/exams/{exam}/collaborators', [StudioController::class, 'addExamCollaborator'])->name('exams.collaborators.store');
        Route::delete('/exams/{exam}/collaborators/{user}', [StudioController::class, 'removeExamCollaborator'])->name('exams.collaborators.destroy');
        Route::post('/exams/{exam}/accommodations', [StudioController::class, 'storeExamAccommodation'])->name('exams.accommodations.store');
        Route::delete('/exams/{exam}/accommodations/{accommodation}', [StudioController::class, 'destroyExamAccommodation'])->name('exams.accommodations.destroy');

        Route::post('/diagnostics/bulk-calibrate', [StudioController::class, 'bulkCalibrateQuestions'])->name('diagnostics.bulk-calibrate');
        Route::post('/grading/{answer}/ai-suggest', [StudioController::class, 'aiSuggestEssayGrade'])->name('grading.ai-suggest');
        Route::patch('/grading/{answer}', [StudioController::class, 'gradeEssayAnswer'])->name('grading.grade');

        Route::post('/exams/{exam}/questions', [StudioController::class, 'storeQuestion'])->name('questions.store');
        Route::post('/exams/{exam}/questions/attach-bank', [StudioController::class, 'attachBankQuestions'])->name('questions.attach-bank');
        Route::post('/exams/{exam}/questions/import', [StudioController::class, 'importQuestions'])->name('questions.import');
        Route::post('/exams/{exam}/ai-generate', [StudioController::class, 'aiGenerateQuestions'])->name('questions.ai-generate');
        Route::post('/exams/{exam}/ai-approve', [StudioController::class, 'aiApproveQuestions'])->name('questions.ai-approve');
        Route::patch('/questions/{question}/toggle-shared', [StudioController::class, 'toggleQuestionShared'])->name('questions.toggle-shared');
        Route::put('/exams/{exam}/questions/{question}', [StudioController::class, 'updateQuestion'])->name('questions.update');
        Route::patch('/exams/{exam}/questions/{question}/calibrate', [StudioController::class, 'calibrateQuestion'])->name('questions.calibrate');
        Route::delete('/exams/{exam}/questions/{question}', [StudioController::class, 'destroyQuestion'])->name('questions.destroy');

        Route::patch('/reports/{report}', [StudioController::class, 'resolveQuestionReport'])->name('reports.resolve');

        Route::get('/attempts/export', [StudioController::class, 'exportAttempts'])->name('attempts.export');
        Route::patch('/attempts/{attempt}/feedback', [StudioController::class, 'saveAttemptFeedback'])->name('attempts.feedback');
        Route::post('/attempts/{attempt}/extend', [StudioController::class, 'extendAttempt'])->name('attempts.extend');
        Route::post('/attempts/{attempt}/terminate', [StudioController::class, 'terminateAttempt'])->name('attempts.terminate');
        Route::post('/attempts/{attempt}/unlock-session', [StudioController::class, 'unlockAttemptSession'])->name('attempts.unlock');

        Route::post('/students', [StudioController::class, 'storeStudent'])->name('students.store');
        Route::post('/students/import', [StudioController::class, 'importStudents'])->name('students.import');
        Route::post('/students/{student}/resend-invite', [StudioController::class, 'resendStudentInvite'])->name('students.resend');

        Route::post('/groups', [StudioController::class, 'storeGroup'])->name('groups.store');
        Route::put('/groups/{group}', [StudioController::class, 'updateGroup'])->name('groups.update');
        Route::delete('/groups/{group}', [StudioController::class, 'destroyGroup'])->name('groups.destroy');
        Route::post('/groups/{group}/members', [StudioController::class, 'addGroupMember'])->name('groups.members.store');
        Route::delete('/groups/{group}/members/{user}', [StudioController::class, 'removeGroupMember'])->name('groups.members.destroy');
        Route::post('/groups/{group}/collaborators', [StudioController::class, 'addGroupCollaborator'])->name('groups.collaborators.store');
        Route::delete('/groups/{group}/collaborators/{user}', [StudioController::class, 'removeGroupCollaborator'])->name('groups.collaborators.destroy');
        Route::post('/groups/{group}/assignments', [StudioController::class, 'storeGroupAssignment'])->name('groups.assignments.store');
        Route::post('/groups/{group}/assignments/{assignment}/remind', [StudioController::class, 'remindGroupExamPending'])->name('groups.assignments.remind');
        Route::delete('/groups/{group}/assignments/{assignment}', [StudioController::class, 'destroyGroupAssignment'])->name('groups.assignments.destroy');

        // Pro Teachers & Academies Suite
        Route::post('/pro/branding', [StudioProController::class, 'updateBranding'])->name('pro.branding.update');
        Route::post('/exams/{exam}/translate', [StudioProController::class, 'translateExam'])->name('pro.exams.translate');
        Route::post('/exams/{exam}/questions/{question}/ai-doctor', [StudioProController::class, 'aiItemDoctor'])->name('pro.questions.ai-doctor');
        Route::patch('/exams/{exam}/questions/{question}/apply-ai-doctor', [StudioProController::class, 'applyAiItemDoctor'])->name('pro.questions.apply-ai-doctor');
        Route::post('/exams/{exam}/vouchers', [StudioProController::class, 'storeVouchers'])->name('pro.vouchers.store');
        Route::get('/exams/{exam}/vouchers/export', [StudioProController::class, 'exportVouchers'])->name('pro.vouchers.export');
        Route::patch('/exams/{exam}/vouchers/{voucher}/toggle', [StudioProController::class, 'toggleVoucher'])->name('pro.vouchers.toggle');
        Route::delete('/exams/{exam}/vouchers/{voucher}', [StudioProController::class, 'destroyVoucher'])->name('pro.vouchers.destroy');
        Route::post('/pro/webhooks', [StudioProController::class, 'storeWebhook'])->name('pro.webhooks.store');
        Route::patch('/pro/webhooks/{webhook}/toggle', [StudioProController::class, 'toggleWebhook'])->name('pro.webhooks.toggle');
        Route::post('/pro/webhooks/{webhook}/ping', [StudioProController::class, 'pingWebhook'])->name('pro.webhooks.ping');
        Route::delete('/pro/webhooks/{webhook}', [StudioProController::class, 'destroyWebhook'])->name('pro.webhooks.destroy');
        Route::post('/pro/api-tokens', [StudioProController::class, 'storeApiToken'])->name('pro.tokens.store');
        Route::delete('/pro/api-tokens/{token}', [StudioProController::class, 'destroyApiToken'])->name('pro.tokens.destroy');
    });

    Route::prefix('admin')->name('admin.')->group(function () {
        Route::get('/', [AdminController::class, 'index'])->name('index');
        Route::get('/{tab}', [AdminController::class, 'index'])
            ->whereIn('tab', ['overview', 'users', 'groups', 'notifications', 'topics', 'exams', 'attempts', 'certificates', 'moderation', 'ai_governance', 'subscriptions', 'trash', 'audit', 'system', 'settings'])
            ->name('section');

        Route::get('/export/users', [AdminController::class, 'exportUsers'])->name('export.users');
        Route::get('/export/attempts', [AdminController::class, 'exportAttempts'])->name('export.attempts');
        Route::get('/export/audit-logs', [AdminController::class, 'exportAuditLogs'])->name('export.audit');

        Route::post('/system/test-ai', [AdminController::class, 'testAiStatus'])->name('system.test-ai');
        Route::post('/system/test-smtp', [AdminController::class, 'testSmtpEmail'])->name('system.test-smtp');
        Route::post('/system/run-command', [AdminController::class, 'runSchedulerCommand'])->name('system.run-command');
        Route::post('/system/failed-jobs/retry-all', [AdminController::class, 'retryAllFailedJobs'])->name('system.failed-jobs.retry-all');
        Route::post('/system/failed-jobs/{uuid}/retry', [AdminController::class, 'retryFailedJob'])->name('system.failed-jobs.retry');
        Route::delete('/system/failed-jobs/{uuid}', [AdminController::class, 'forgetFailedJob'])->name('system.failed-jobs.forget');
        Route::delete('/system/failed-jobs', [AdminController::class, 'flushFailedJobs'])->name('system.failed-jobs.flush');

        Route::patch('/ai-governance', [AdminController::class, 'updateAiGovernance'])->name('ai-governance.update');

        Route::prefix('subscriptions')->name('subscriptions.')->group(function () {
            Route::post('/tiers', [AdminSubscriptionController::class, 'storeTier'])->name('tiers.store');
            Route::put('/tiers/{tier}', [AdminSubscriptionController::class, 'updateTier'])->name('tiers.update');
            Route::patch('/tiers/{tier}/toggle', [AdminSubscriptionController::class, 'toggleTierStatus'])->name('tiers.toggle');
            Route::delete('/tiers/{tier}', [AdminSubscriptionController::class, 'destroyTier'])->name('tiers.destroy');

            Route::post('/features', [AdminSubscriptionController::class, 'storeFeature'])->name('features.store');
            Route::put('/features/{feature}', [AdminSubscriptionController::class, 'updateFeature'])->name('features.update');
            Route::patch('/features/{feature}/toggle-pro', [AdminSubscriptionController::class, 'toggleFeaturePro'])->name('features.toggle-pro');
            Route::delete('/features/{feature}', [AdminSubscriptionController::class, 'destroyFeature'])->name('features.destroy');

            Route::post('/matrix', [AdminSubscriptionController::class, 'syncMatrix'])->name('matrix.sync');
        });
        Route::patch('/shared-bank/{question}/approve', [AdminController::class, 'approveSharedQuestion'])->name('shared-bank.approve');
        Route::patch('/shared-bank/{question}/reject', [AdminController::class, 'rejectSharedQuestion'])->name('shared-bank.reject');
        Route::post('/trash/{type}/{id}/restore', [AdminController::class, 'restoreTrashItem'])
            ->whereIn('type', ['users', 'exams', 'questions', 'groups'])
            ->name('trash.restore');
        Route::delete('/trash/{type}/{id}/force', [AdminController::class, 'forceDeleteTrashItem'])
            ->whereIn('type', ['users', 'exams', 'questions', 'groups'])
            ->name('trash.force');

        Route::post('/users', [AdminController::class, 'storeUser'])->name('users.store');
        Route::post('/users/bulk', [AdminController::class, 'bulkUsers'])->name('users.bulk');
        Route::put('/users/{user}', [AdminController::class, 'updateUser'])->name('users.update');
        Route::delete('/users/{user}', [AdminController::class, 'destroyUser'])->name('users.destroy');
        Route::post('/users/{user}/verify-email', [AdminController::class, 'verifyUserEmail'])->name('users.verify-email');
        Route::post('/users/{user}/resend-verification', [AdminController::class, 'resendUserVerification'])->name('users.resend-verification');
        Route::post('/users/{user}/force-logout', [AdminController::class, 'forceLogoutUser'])->name('users.force-logout');
        Route::post('/users/{user}/approve-teacher', [AdminController::class, 'approveTeacher'])->name('users.approve-teacher');
        Route::post('/users/{user}/reject-teacher', [AdminController::class, 'rejectTeacher'])->name('users.reject-teacher');

        Route::post('/topics', [AdminController::class, 'storeTopic'])->name('topics.store');
        Route::put('/topics/{topic}', [AdminController::class, 'updateTopic'])->name('topics.update');
        Route::delete('/topics/{topic}', [AdminController::class, 'destroyTopic'])->name('topics.destroy');

        Route::patch('/exams/{exam}/status', [AdminController::class, 'updateExamStatus'])->name('exams.status');
        Route::patch('/exams/{exam}/transfer-owner', [AdminController::class, 'transferExamOwner'])->name('exams.transfer-owner');
        Route::delete('/exams/{exam}', [AdminController::class, 'destroyExam'])->name('exams.destroy');

        Route::patch('/groups/{group}/transfer-owner', [AdminController::class, 'transferGroupOwner'])->name('groups.transfer-owner');

        Route::patch('/certificates/{certificate}/revoke', [AdminController::class, 'revokeCertificate'])->name('certificates.revoke');
        Route::patch('/certificates/{certificate}/restore', [AdminController::class, 'restoreCertificate'])->name('certificates.restore');

        Route::post('/notifications/broadcast', [AdminController::class, 'broadcastNotification'])->name('notifications.broadcast');

        Route::patch('/reports/{report}', [AdminController::class, 'resolveQuestionReport'])->name('reports.resolve');
        Route::post('/attempts/{attempt}/extend', [AdminController::class, 'extendAttempt'])->name('attempts.extend');
        Route::post('/attempts/{attempt}/terminate', [AdminController::class, 'terminateAttempt'])->name('attempts.terminate');
        Route::post('/attempts/{attempt}/unlock-session', [AdminController::class, 'unlockAttemptSession'])->name('attempts.unlock');

        Route::match(['put', 'post'], '/settings', [AdminController::class, 'updateSettings'])->name('settings.update');
    });
});
