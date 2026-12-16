<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaStorage
{
    public static function isLocalPublicPath(?string $path): bool
    {
        if (! is_string($path)) {
            return false;
        }

        $trimmed = trim($path);
        if ($trimmed === '') {
            return false;
        }

        return ! Str::startsWith($trimmed, ['http://', 'https://', 'data:', '//']);
    }

    public static function deletePublicFile(?string $path): void
    {
        if (! self::isLocalPublicPath($path)) {
            return;
        }

        $normalized = ltrim((string) $path, '/');
        if ($normalized !== '') {
            Storage::disk('public')->delete($normalized);
        }
    }

    /**
     * Delete a file on the public disk only when no remaining database record references it.
     *
     * @param  callable(string): bool  $isUnusedCallback
     */
    public static function deletePublicFileIfUnreferenced(?string $path, callable $isUnusedCallback): void
    {
        if (! self::isLocalPublicPath($path)) {
            return;
        }

        $trimmed = trim((string) $path);
        if ($isUnusedCallback($trimmed)) {
            self::deletePublicFile($trimmed);
        }
    }
}
