<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use ZipArchive;

class DocumentTextExtractor
{
    /**
     * Extract plain text from an uploaded lesson file (.txt, .md, .csv, .json, .docx, .pdf).
     */
    public function extractFromUploadedFile(UploadedFile $file, int $maxLength = 25000): string
    {
        $extension = strtolower((string) $file->getClientOriginalExtension());
        $path = $file->getRealPath();

        if (! is_string($path) || $path === '' || ! is_readable($path)) {
            return '';
        }

        return $this->extractFromPath($path, $extension, $maxLength);
    }

    /**
     * Extract plain text from a file on disk based on extension.
     */
    public function extractFromPath(string $path, string $extension, int $maxLength = 25000): string
    {
        $ext = strtolower(trim($extension, '. '));

        $raw = match ($ext) {
            'docx' => $this->extractDocx($path),
            'pdf' => $this->extractPdf($path),
            default => (string) @file_get_contents($path),
        };

        $normalized = $this->normalizeText($raw);

        return mb_substr($normalized, 0, max(500, $maxLength));
    }

    /**
     * Pure-PHP DOCX extractor reading word/document.xml inside the OpenXML zip archive.
     */
    public function extractDocx(string $path): string
    {
        if (! class_exists(ZipArchive::class)) {
            return '';
        }

        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            return '';
        }

        $xml = $zip->getFromName('word/document.xml');
        $zip->close();

        if (! is_string($xml) || $xml === '') {
            return '';
        }

        // Preserve logical paragraph and line boundaries before stripping XML tags
        $xml = preg_replace('/<\/w:p>/i', "\n", $xml) ?? $xml;
        $xml = preg_replace('/<w:br[^>]*\/>/i', "\n", $xml) ?? $xml;
        $xml = preg_replace('/<w:tab[^>]*\/>/i', ' ', $xml) ?? $xml;
        $xml = preg_replace('/<\/w:tc>/i', ' | ', $xml) ?? $xml;

        $text = strip_tags($xml);

        return html_entity_decode($text, ENT_QUOTES | ENT_XML1, 'UTF-8');
    }

    /**
     * Pure-PHP PDF text extractor supporting raw and FlateDecode-compressed text streams.
     */
    public function extractPdf(string $path): string
    {
        $content = @file_get_contents($path);
        if (! is_string($content) || $content === '') {
            return '';
        }

        $chunks = [];

        // Extract and inflate every PDF object stream
        if (preg_match_all('/stream\r?\n(.*?)\r?\nendstream/s', $content, $matches)) {
            foreach ($matches[1] as $rawStream) {
                $decoded = $this->inflatePdfStream($rawStream);
                $extracted = $this->extractTextOperatorsFromStream($decoded);
                if ($extracted !== '') {
                    $chunks[] = $extracted;
                }
            }
        }

        // Also check uncompressed direct PDF text operators outside matched streams
        if ($chunks === []) {
            $direct = $this->extractTextOperatorsFromStream($content);
            if ($direct !== '') {
                $chunks[] = $direct;
            }
        }

        return implode("\n", $chunks);
    }

    private function inflatePdfStream(string $stream): string
    {
        $trimmed = ltrim($stream, "\r\n");

        $inflated = @gzuncompress($trimmed);
        if (is_string($inflated) && $inflated !== '') {
            return $inflated;
        }

        $inflated = @gzinflate($trimmed);
        if (is_string($inflated) && $inflated !== '') {
            return $inflated;
        }

        if (strlen($trimmed) > 2) {
            $inflated = @gzinflate(substr($trimmed, 2));
            if (is_string($inflated) && $inflated !== '') {
                return $inflated;
            }
        }

        return $stream;
    }

    private function extractTextOperatorsFromStream(string $data): string
    {
        $lines = [];

        // Focus on BT ... ET text blocks when present
        $blocks = [];
        if (preg_match_all('/BT\b(.*?)\bET/s', $data, $btMatches) && ! empty($btMatches[1])) {
            $blocks = $btMatches[1];
        } else {
            $blocks = [$data];
        }

        foreach ($blocks as $block) {
            $blockParts = [];

            // Match TJ arrays: [(Hello) -12 ( World)] TJ
            if (preg_match_all('/\[(.*?)\]\s*TJ/s', $block, $tjArrays)) {
                foreach ($tjArrays[1] as $arrayBody) {
                    $piece = $this->extractStringsFromPdfExpression($arrayBody);
                    if ($piece !== '') {
                        $blockParts[] = $piece;
                    }
                }
            }

            // Match single Tj / ' / " text show operators
            if (preg_match_all('/\(((?:\\\\.|[^\\\\()])*)\)\s*(?:Tj|\'|")/s', $block, $tjMatches)) {
                foreach ($tjMatches[1] as $rawStr) {
                    $decoded = $this->unescapePdfLiteral($rawStr);
                    if ($decoded !== '') {
                        $blockParts[] = $decoded;
                    }
                }
            }

            // Match hex strings <...> Tj
            if (preg_match_all('/<([0-9A-Fa-f\s]+)>\s*Tj/s', $block, $hexMatches)) {
                foreach ($hexMatches[1] as $hex) {
                    $decoded = $this->decodePdfHexString($hex);
                    if ($decoded !== '') {
                        $blockParts[] = $decoded;
                    }
                }
            }

            if ($blockParts !== []) {
                $lines[] = implode(' ', $blockParts);
            }
        }

        return implode("\n", $lines);
    }

    private function extractStringsFromPdfExpression(string $expression): string
    {
        $result = '';
        if (preg_match_all('/\(((?:\\\\.|[^\\\\()])*)\)|<([0-9A-Fa-f\s]+)>/s', $expression, $matches, PREG_SET_ORDER)) {
            foreach ($matches as $match) {
                if (isset($match[1]) && $match[1] !== '') {
                    $result .= $this->unescapePdfLiteral($match[1]);
                } elseif (isset($match[2]) && $match[2] !== '') {
                    $result .= $this->decodePdfHexString($match[2]);
                }
            }
        }

        return $result;
    }

    private function unescapePdfLiteral(string $value): string
    {
        $decoded = preg_replace_callback('/\\\\([0-7]{1,3}|[nrtbf\\\\()])/', function (array $m): string {
            $token = $m[1];

            return match ($token) {
                'n' => "\n",
                'r' => "\r",
                't' => "\t",
                'b' => "\x08",
                'f' => "\f",
                '\\', '(', ')' => $token,
                default => chr((int) octdec($token)),
            };
        }, $value) ?? $value;

        return $this->ensureUtf8($decoded);
    }

    private function decodePdfHexString(string $hex): string
    {
        $clean = preg_replace('/\s+/', '', $hex) ?? '';
        if ($clean === '') {
            return '';
        }
        if (strlen($clean) % 2 === 1) {
            $clean .= '0';
        }

        $bytes = @hex2bin($clean);
        if (! is_string($bytes) || $bytes === '') {
            return '';
        }

        // UTF-16BE with BOM or common 2-byte Unicode glyphs
        if (str_starts_with($bytes, "\xFE\xFF")) {
            return (string) @mb_convert_encoding(substr($bytes, 2), 'UTF-8', 'UTF-16BE');
        }

        if (strlen($bytes) >= 2 && strlen($bytes) % 2 === 0 && str_contains($bytes, "\x00")) {
            return (string) @mb_convert_encoding($bytes, 'UTF-8', 'UTF-16BE');
        }

        return $this->ensureUtf8($bytes);
    }

    private function ensureUtf8(string $text): string
    {
        if (mb_check_encoding($text, 'UTF-8')) {
            return $text;
        }

        return (string) @mb_convert_encoding($text, 'UTF-8', 'Windows-1252,ISO-8859-1');
    }

    private function normalizeText(string $raw): string
    {
        $utf8 = $this->ensureUtf8($raw);
        // Strip non-printable control bytes except newline and tab
        $clean = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', ' ', $utf8) ?? $utf8;
        $clean = str_replace(["\r\n", "\r"], "\n", $clean);
        $clean = preg_replace('/[ \t]+/u', ' ', $clean) ?? $clean;
        $clean = preg_replace('/\n{3,}/u', "\n\n", $clean) ?? $clean;

        return trim($clean);
    }
}
