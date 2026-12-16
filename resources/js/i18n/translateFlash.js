/**
 * Client-side localization layer for backend Laravel session flash strings when UI locale is Arabic.
 * Keeps English strings untouched while presenting Arabic users with native flash alerts.
 */
const EXACT_AR = {
    'Your profile has been updated. Please verify your new email address.':
        'تم تحديث ملفك الشخصي. يرجى تأكيد عنوان بريدك الإلكتروني الجديد.',
    'Your account profile has been updated.': 'تم تحديث بيانات ملفك الشخصي بنجاح.',
    'Your password has been updated.': 'تم تحديث كلمة المرور الخاصة بك بنجاح.',
    'Profile picture removed.': 'تمت إزالة الصورة الشخصية.',
    'Two-factor authentication key generated. Scan the QR code and confirm with a 6-digit code.':
        'تم إنشاء مفتاح المصادقة الثنائية. امسح رمز QR وأكّده برمز مكون من 6 أرقام.',
    'Two-factor authentication enabled. Save your recovery codes in a safe place.':
        'تم تفعيل المصادقة الثنائية. احفظ رموز الاسترداد في مكان آمن.',
    'Two-factor authentication has been disabled.': 'تم تعطيل المصادقة الثنائية.',
    'User account created.': 'تم إنشاء حساب المستخدم.',
    'You cannot remove your own admin role or suspend your own account.':
        'لا يمكنك إزالة صلاحية المدير أو تعليق حسابك الشخصي.',
    'User updated.': 'تم تحديث بيانات المستخدم.',
    'You cannot delete your own active admin account.': 'لا يمكنك حذف حساب المدير النشط الخاص بك.',
    'User deleted.': 'تم حذف المستخدم.',
    'Topic domain created.': 'تم إنشاء المجال العلمي.',
    'Topic domain updated.': 'تم تحديث المجال العلمي.',
    'Topic domain deleted.': 'تم حذف المجال العلمي.',
    'Exam status updated.': 'تم تحديث حالة الاختبار.',
    'Exam removed from platform.': 'تمت إزالة الاختبار من المنصة.',
    'Website settings saved.': 'تم حفظ إعدادات الموقع.',
    'No active recipients matched the selected audience.':
        'لا يوجد مستخدمون نشطون يطابقون الفئة المحددة.',
    'Question report status updated.': 'تم تحديث حالة بلاغ السؤال.',
    'Only active in-progress sessions can be extended.':
        'يمكن تمديد الجلسات النشطة الجارية فقط.',
    'Only active in-progress sessions can be unlocked.':
        'يمكن فك قفل الجلسات النشطة الجارية فقط.',
    'You cannot force-logout your own active session.':
        'لا يمكنك إنهاء جلستك النشطة الحالية.',
    'No eligible users selected for this action.':
        'لم يتم تحديد مستخدمين مؤهلين لهذا الإجراء.',
    'Cannot reject an administrator account.': 'لا يمكن رفض حساب مسؤول.',
    'AI governance & quota settings updated.': 'تم تحديث إعدادات حوكمة الذكاء الاصطناعي والحصص.',
    'Shared question approved and published to the verified bank.':
        'تمت الموافقة على السؤال المشترك ونشره في البنك المعتمد.',
    'Shared question marked as rejected.': 'تم رفض السؤال المشترك.',
    'Cannot permanently delete your own account.': 'لا يمكنك حذف حسابك نهائياً.',
    'Failed job record not found.': 'تعذر العثور على سجل المهمة الفاشلة.',
    'Subscription feature matrix saved.': 'تم حفظ مصفوفة مزايا الباقات.',
    'New registrations are currently disabled by the administrator.':
        'تم تعطيل التسجيل الجديد حالياً من قِبل الإدارة.',
    'No active group found with that join code.': 'لم يتم العثور على مجموعة نشطة برمز الانضمام هذا.',
    'Your email address has been verified.': 'تم تأكيد عنوان بريدك الإلكتروني بنجاح.',
    'A fresh verification link has been sent to your email address.':
        'تم إرسال رابط تأكيد جديد إلى بريدك الإلكتروني.',
    'Please verify your email address before taking an exam.':
        'يرجى تأكيد بريدك الإلكتروني قبل بدء الاختبار.',
    'Please verify your email address before taking a practice session.':
        'يرجى تأكيد بريدك الإلكتروني قبل بدء جلسة التدريب.',
    'That question was already submitted.': 'تم إرسال إجابة هذا السؤال مسبقاً.',
    'Thank you. Your report has been sent to the instructor for review.':
        'شكراً لك. تم إرسال بلاغك إلى المحاضر للمراجعة.',
    'Your password is already configured. Please sign in.':
        'تم إعداد كلمة المرور مسبقاً. يرجى تسجيل الدخول.',
    'Your password setup session expired. Please sign in again.':
        'انتهت جلسة إعداد كلمة المرور. يرجى تسجيل الدخول مجدداً.',
    'Your new password has been saved and you are now signed in.':
        'تم حفظ كلمة المرور الجديدة وتم تسجيل دخولك بنجاح.',
    'Your password has been reset. You can now sign in with your new password.':
        'تمت إعادة تعيين كلمة المرور. يمكنك الآن تسجيل الدخول بكلمتك الجديدة.',
    'Welcome to Adaptive Exams!': 'مرحباً بك في منصة الاختبارات التكيفية!',
    'Study note saved.': 'تم حفظ الملاحظة الدراسية.',
    'Practice mode is not enabled on the selected exam.':
        'وضع التدريب غير مفعّل في الاختبار المحدد.',
    'The selected exam does not have any active calibrated questions yet.':
        'لا يحتوي الاختبار المحدد على أسئلة معايرة نشطة بعد.',
    'Study goal deleted.': 'تم حذف الهدف الدراسي.',
    'Personalized AI study roadmap generated.': 'تم توليد خطة الدراسة الأسبوعية بالذكاء الاصطناعي.',
    'Exam duplicated as draft with all calibrated questions.':
        'تم نسخ الاختبار كمسودة مع جميع الأسئلة المعايرة.',
    'Exam configuration updated.': 'تم تحديث إعدادات الاختبار.',
    'Select a valid student account for this accommodation.':
        'اختر حساب طالب صالح لهذه التسهيلات.',
    'Student accommodation removed.': 'تمت إزالة التسهيلات الخاصة بالطالب.',
    'Exam deleted.': 'تم حذف الاختبار.',
    'Calibrated question added to bank.': 'تمت إضافة السؤال المعاير إلى البنك.',
    'Question updated.': 'تم تحديث السؤال.',
    'Instructor feedback saved.': 'تم حفظ ملاحظات المحاضر.',
    'Instructor feedback cleared.': 'تم مسح ملاحظات المحاضر.',
    'Question removed.': 'تم حذف السؤال.',
    'Group created.': 'تم إنشاء المجموعة.',
    'Group updated.': 'تم تحديث المجموعة.',
    'Group deleted.': 'تم حذف المجموعة.',
    'No user found matching that selection.': 'لم يتم العثور على مستخدم يطابق هذا الاختيار.',
    'Exam assignment removed.': 'تمت إزالة تعيين الاختبار.',
    'Select another active teacher/instructor to collaborate on this exam.':
        'اختر محاضراً نشطاً آخر للتعاون على هذا الاختبار.',
    'Select another active teacher/instructor to co-manage this group.':
        'اختر محاضراً نشطاً آخر للمشاركة في إدارة هذه المجموعة.',
    'Question removed from the shared institution bank.':
        'تمت إزالة السؤال من البنك المؤسسي المشترك.',
    'White-label academy branding updated.': 'تم تحديث هوية الأكاديمية الخاصة.',
    'Voucher activated.': 'تم تفعيل القسيمة.',
    'Voucher revoked.': 'تم إلغاء القسيمة.',
    'Voucher deleted.': 'تم حذف القسيمة.',
    'Webhook enabled.': 'تم تفعيل رابط Webhook.',
    'Webhook paused.': 'تم إيقاف رابط Webhook مؤقتاً.',
    'Webhook endpoint removed.': 'تمت إزالة نقطة نهاية Webhook.',
    'REST API token created. Copy it now — it will not be shown again.':
        'تم إنشاء رمز REST API. انسخه الآن — لن يتم عرضه مرة أخرى.',
    'REST API token revoked.': 'تم إلغاء رمز REST API.',
    'Subscription reverted to the Free plan.': 'تمت إعادة الاشتراك إلى الباقة المجانية.',
    'Paymob signature verification failed.': 'فشل التحقق من توقيع Paymob الأمني.',
    'Your Paymob payment is pending confirmation. Your plan will activate as soon as it clears.': 'عملية الدفع عبر Paymob قيد المراجعة. سيتم تفعيل باقتك فور التأكيد.',
    'Paymob payment was declined or cancelled.': 'تم رفض عملية الدفع أو إلغاؤها في Paymob.',
};

const PATTERN_AR = [
    [/^Certificate (.+) has been revoked\.$/, (m) => `تم إلغاء الشهادة ${m[1]}.`],
    [/^Certificate (.+) has been restored\.$/, (m) => `تمت استعادة الشهادة ${m[1]}.`],
    [/^Broadcast notification sent to (\d+) recipient\(s\)\.$/, (m) => `تم إرسال الإشعار العام إلى ${m[1]} مستلم.`],
    [/^Extended session #(\d+) by (\d+) minutes\.$/, (m) => `تم تمديد الجلسة رقم #${m[1]} بمقدار ${m[2]} دقيقة.`],
    [/^Finalized live exam session #(\d+)\.$/, (m) => `تم إنهاء الجلسة الحية رقم #${m[1]}.`],
    [/^Cleared active device lock for session #(\d+)\./, (m) => `تم فك قفل الجهاز النشط للجلسة رقم #${m[1]}.`],
    [/^Verified email address for (.+)\.$/, (m) => `تم تأكيد البريد الإلكتروني للمستخدم ${m[1]}.`],
    [/^Verification link sent to (.+)\.$/, (m) => `تم إرسال رابط التأكيد إلى ${m[1]}.`],
    [/^Terminated all active sessions for (.+)\.$/, (m) => `تم إنهاء جميع الجلسات النشطة للمستخدم ${m[1]}.`],
    [/^Approved (.+) as an instructor\.$/, (m) => `تمت الموافقة على ${m[1]} كمحاضر.`],
    [/^Declined instructor request for (.+)\.$/, (m) => `تم رفض طلب المحاضر للمستخدم ${m[1]}.`],
    [/^Restored (.+) record #(\d+) from Recycle Bin\.$/, (m) => `تمت استعادة السجل #${m[2]} من سلة المحذوفات.`],
    [/^Permanently removed (.+) record #(\d+)\.$/, (m) => `تم حذف السجل #${m[2]} نهائياً.`],
    [/^Subscription tier "(.+)" created\.$/, (m) => `تم إنشاء باقة الاشتراك "${m[1]}".`],
    [/^Subscription tier "(.+)" updated\.$/, (m) => `تم تحديث باقة الاشتراك "${m[1]}".`],
    [/^Subscription tier "(.+)" deleted\.$/, (m) => `تم حذف باقة الاشتراك "${m[1]}".`],
    [/^Feature "(.+)" added to the catalog\.$/, (m) => `تمت إضافة الميزة "${m[1]}" إلى الدليل.`],
    [/^Feature "(.+)" updated\.$/, (m) => `تم تحديث الميزة "${m[1]}".`],
    [/^Feature "(.+)" removed from the catalog\.$/, (m) => `تمت إزالة الميزة "${m[1]}" من الدليل.`],
    [/^Joined group "(.+)"\.$/, (m) => `تم الانضمام إلى المجموعة "${m[1]}".`],
    [/^Study goal "(.+)" created\.$/, (m) => `تم إنشاء الهدف الدراسي "${m[1]}".`],
    [/^Study goal "(.+)" updated\.$/, (m) => `تم تحديث الهدف الدراسي "${m[1]}".`],
    [/^Approved and added (\d+) AI-generated question\(s\) to the exam\.$/, (m) => `تمت الموافقة وإضافة ${m[1]} سؤال مُولّد بالذكاء الاصطناعي إلى الاختبار.`],
    [/^(\d+) calibrated questions imported into (.+)\.$/, (m) => `تم استيراد ${m[1]} سؤال معاير إلى ${m[2]}.`],
    [/^(\d+) calibrated question\(s\) imported from your Question Bank\.$/, (m) => `تم استيراد ${m[1]} سؤال معاير من بنك الأسئلة.`],
    [/^Generated (\d+) exam access voucher\(s\)\.$/, (m) => `تم إنشاء ${m[1]} قسيمة دخول للاختبار.`],
    [/^Webhook "(.+)" created\.$/, (m) => `تم إنشاء رابط Webhook "${m[1]}".`],
    [/^Webhook ping succeeded \(HTTP (\d+)\)\.$/, (m) => `نجح اختبار Webhook (رمز HTTP ${m[1]}).`],
    [/^Webhook ping failed: (.+)$/, (m) => `فشل اختبار Webhook: ${m[1]}`],
    [/^Subscription updated to (.+)\.$/, (m) => `تم تحديث اشتراكك إلى باقة ${m[1]}.`],
    [/^Paymob payment confirmed\. Subscription updated to (.+)\.$/, (m) => `تم تأكيد الدفع عبر Paymob وتفعيل باقة ${m[1]}.`],
];

export function translateFlashMessage(message, locale = 'en') {
    if (!message || typeof message !== 'string') {
        return message;
    }

    if (locale !== 'ar') {
        return message;
    }

    const trimmed = message.trim();
    if (EXACT_AR[trimmed]) {
        return EXACT_AR[trimmed];
    }

    for (const [regex, formatter] of PATTERN_AR) {
        const match = trimmed.match(regex);
        if (match) {
            return formatter(match);
        }
    }

    return message;
}
