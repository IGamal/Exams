<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Your Password</title>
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
                                Password Reset Request
                            </h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px;">
                            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                                Hello <strong>{{ $user->name ?? 'Learner' }}</strong>,
                            </p>
                            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
                                We received a request to reset the password for your Adaptive Exams account. Click the button below to choose a new password:
                            </p>

                            <div style="text-align:center;margin:24px 0;">
                                <a href="{{ $resetUrl }}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 26px;border-radius:10px;">
                                    Reset Password
                                </a>
                            </div>

                            <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#475569;">
                                This password reset link expires in <strong>{{ $expireMinutes }} minutes</strong>. If you did not request a password reset, no further action is needed.
                            </p>

                            <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
                                If the button does not work, copy and paste this link into your browser:<br>
                                <a href="{{ $resetUrl }}" style="color:#4f46e5;">{{ $resetUrl }}</a>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:11px;color:#64748b;">
                            Adaptive Exams · Security &amp; Account Recovery
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
