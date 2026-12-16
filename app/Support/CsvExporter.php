<?php

namespace App\Support;

use Symfony\Component\HttpFoundation\StreamedResponse;

class CsvExporter
{
    /**
     * Neutralize spreadsheet formula injection characters at the beginning of a cell.
     */
    public static function sanitizeCell(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }

    /**
     * Stream a UTF-8 BOM CSV file with automatic formula-injection sanitization.
     *
     * @param  array<int, string>  $headers
     * @param  callable(callable(array<int, string|int|float|null>): void): void  $writer
     */
    public static function download(string $filename, array $headers, callable $writer): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $writer): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            // UTF-8 BOM for Arabic Excel compatibility
            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, $headers);

            $writeRow = static function (array $row) use ($handle): void {
                $sanitized = array_map(
                    static fn (string|int|float|null $cell): string => $cell === null
                        ? ''
                        : self::sanitizeCell((string) $cell),
                    $row
                );

                fputcsv($handle, $sanitized);
            };

            $writer($writeRow);

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
