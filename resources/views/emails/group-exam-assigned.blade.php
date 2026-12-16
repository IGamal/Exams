<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Exam Assigned: {{ $exam->title }}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
                    <tr>
                        <td style="background-color:#4f46e5;padding:24px 28px;color:#ffffff;">
                            <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">
                                Adaptive Exams Platform · {{ $group->name }}
                            </div>
                            <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;">
                                New Exam Assigned: {{ $exam->title }}
                            </h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px;">
                            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                                Hello <strong>{{ $student->name }}</strong>,
                            </p>
                            <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                                <strong>{{ $teacherName }}</strong> has assigned the adaptive exam <strong>{{ $exam->title }}</strong> to your group <strong>{{ $group->name }}</strong>.
                            </p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;margin:0 0 22px;">
                                <tr>
                                    <td style="padding:16px 20px;">
                                        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:8px;">
                                            Assignment Details
                                        </div>
                                        <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                            <strong>Exam:</strong> {{ $exam->title }}
                                        </div>
                                        <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                            <strong>Group:</strong> {{ $group->name }}
                                        </div>
                                        @if ($exam->time_limit_minutes > 0)
                                            <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                                <strong>Time Limit:</strong> {{ $exam->time_limit_minutes }} minutes
                                            </div>
                                        @endif
                                        @if ($dueAtLabel)
                                            <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                                <strong>Due Date:</strong> {{ $dueAtLabel }}
                                            </div>
                                        @endif
                                        @if ($notes)
                                            <div style="font-size:13px;margin-top:8px;padding-top:8px;border-top:1px solid #cbd5e1;color:#334155;">
                                                <strong>Instructor Notes:</strong> {{ $notes }}
                                            </div>
                                        @endif
                                    </td>
                                </tr>
                            </table>

                            <div style="text-align:center;margin:24px 0;">
                                <a href="{{ $examUrl }}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 26px;border-radius:10px;">
                                    Take Exam Now
                                </a>
                            </div>

                            <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
                                If the button does not work, copy and paste this link into your browser:<br>
                                <a href="{{ $examUrl }}" style="color:#4f46e5;">{{ $examUrl }}</a>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:11px;color:#64748b;">
                            Sign in with your student account if prompted, and your exam session will begin automatically. You can also access your assigned exams at {{ url('/') }}.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
