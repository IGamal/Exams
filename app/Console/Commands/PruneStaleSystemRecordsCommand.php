<?php

namespace App\Console\Commands;

use App\Models\AiUsageLog;
use App\Models\LoginHistory;
use App\Models\UserNotification;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class PruneStaleSystemRecordsCommand extends Command
{
    protected $signature = 'system:prune-stale {--days=90 : Age threshold in days for read notifications}';

    protected $description = 'Prune old read notifications, aged login history entries, and old AI usage logs.';

    public function handle(): int
    {
        $days = max(7, (int) $this->option('days'));
        $notifCutoff = now()->subDays($days);
        $securityCutoff = now()->subDays(max($days, 180));

        $deletedNotifications = UserNotification::query()
            ->whereNotNull('read_at')
            ->where('read_at', '<', $notifCutoff)
            ->delete();

        $deletedLogins = LoginHistory::query()
            ->where('logged_in_at', '<', $securityCutoff)
            ->delete();

        $deletedAiLogs = AiUsageLog::query()
            ->where('created_at', '<', $securityCutoff)
            ->delete();

        $total = $deletedNotifications + $deletedLogins + $deletedAiLogs;

        Cache::forever('scheduler_last_run:system:prune-stale', [
            'command' => 'system:prune-stale',
            'ran_at' => now()->toIso8601String(),
            'processed' => $total,
            'message' => "Pruned {$deletedNotifications} notification(s), {$deletedLogins} login log(s), and {$deletedAiLogs} AI log(s).",
        ]);

        $this->info("Pruned {$total} stale record(s).");

        return self::SUCCESS;
    }
}
