<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Exam Reminder: {{ $exam->title }}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
                    <tr>
                        <td style="background-color:#d97706;padding:24px 28px;color:#ffffff;">
                            <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">
                                Exam Reminder · {{ $group->name }}
                            </div>
                            <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;">
                                Action Needed: {{ $exam->title }}
                            </h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px;">
                            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                                Hello <strong>{{ $student->name }}</strong>,
                            </p>
                            <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                                <strong>{{ $teacherName }}</strong> is reminding you that you have not started your assigned exam <strong>{{ $exam->title }}</strong> for group <strong>{{ $group->name }}</strong> yet.
                            </p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;margin:0 0 22px;">
                                <tr>
                                    <td style="padding:16px 20px;">
                                        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#b45309;margin-bottom:8px;">
                                            Pending Assignment
                                        </div>
                                        <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                            <strong>Exam:</strong> {{ $exam->title }}
                                        </div>
                                        <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                            <strong>Group:</strong> {{ $group->name }}
                                        </div>
                                        @if ($dueAtLabel)
                                            <div style="font-size:14px;margin-bottom:6px;color:#0f172a;">
                                                <strong>Due Date:</strong> {{ $dueAtLabel }}
                                            </div>
                                        @endif
                                        @if ($notes)
                                            <div style="font-size:13px;margin-top:8px;padding-top:8px;border-top:1px solid #fde68a;color:#334155;">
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
                                Direct link:<br>
                                <a href="{{ $examUrl }}" style="color:#4f46e5;">{{ $examUrl }}</a>
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
