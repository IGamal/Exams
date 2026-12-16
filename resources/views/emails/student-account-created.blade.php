<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Your Student Account Credentials</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
                    <tr>
                        <td style="background-color:#4f46e5;padding:24px 28px;color:#ffffff;">
                            <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">
                                Adaptive Exams Platform
                            </div>
                            <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;">
                                Welcome, {{ $student->name }}
                            </h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px;">
                            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                                <strong>{{ $teacherName }}</strong> has created a student account for you on the Adaptive Exams platform.
                                @if ($groupName)
                                    You have also been added to the <strong>{{ $groupName }}</strong> group.
                                @endif
                            </p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;margin:0 0 20px;">
                                <tr>
                                    <td style="padding:16px 20px;">
                                        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:8px;">
                                            Your Login Credentials
                                        </div>
                                        <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                            <strong>Email:</strong>
                                            <span style="font-family:monospace;">{{ $student->email }}</span>
                                        </div>
                                        <div style="font-size:14px;color:#0f172a;">
                                            <strong>Temporary Password:</strong>
                                            <span style="font-family:monospace;background-color:#e2e8f0;padding:2px 8px;border-radius:6px;">{{ $temporaryPassword }}</span>
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
                                On your first login, you must set a new personal password before accessing your exams. Click the button below to go directly to the password setup page and sign in:
                            </p>

                            <div style="text-align:center;margin:24px 0;">
                                <a href="{{ $changePasswordUrl }}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:10px;">
                                    Set New Password &amp; Sign In
                                </a>
                            </div>

                            <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
                                If the button does not work, copy and paste this link into your browser:<br>
                                <a href="{{ $changePasswordUrl }}" style="color:#4f46e5;">{{ $changePasswordUrl }}</a>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:11px;color:#64748b;">
                            This link expires in 7 days. You can also sign in at {{ url('/login') }} using your email and temporary password, and you will be prompted to set a new password.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
