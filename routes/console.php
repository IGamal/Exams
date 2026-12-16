<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('exams:finalize-expired')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('exams:send-deadline-reminders')->hourly()->withoutOverlapping();
Schedule::command('system:prune-stale')->weeklyOn(0, '03:00')->withoutOverlapping();
