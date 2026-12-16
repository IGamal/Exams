<?php

namespace App\Services;

class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function generateSecret(int $length = 32): string
    {
        $alphabetLength = strlen(self::BASE32_ALPHABET);
        $secret = '';
        for ($i = 0; $i < $length; $i++) {
            $secret .= self::BASE32_ALPHABET[random_int(0, $alphabetLength - 1)];
        }

        return $secret;
    }

    /**
     * @return array<int, string>
     */
    public function generateRecoveryCodes(int $count = 8): array
    {
        $codes = [];
        for ($i = 0; $i < $count; $i++) {
            $partA = strtoupper(bin2hex(random_bytes(2)));
            $partB = strtoupper(bin2hex(random_bytes(2)));
            $codes[] = "{$partA}-{$partB}";
        }

        return $codes;
    }

    public function provisioningUri(string $issuer, string $email, string $secret): string
    {
        $cleanIssuer = preg_replace('/[^A-Za-z0-9 _.-]/', '', $issuer) ?: 'AdaptiveExams';
        $label = rawurlencode("{$cleanIssuer}:{$email}");
        $issuerParam = rawurlencode($cleanIssuer);

        return "otpauth://totp/{$label}?secret={$secret}&issuer={$issuerParam}&algorithm=SHA1&digits=6&period=30";
    }

    public function currentCode(string $secret, ?int $timestamp = null): string
    {
        $timeSlice = (int) floor(($timestamp ?? time()) / 30);

        return $this->totpAtSlice($secret, $timeSlice);
    }

    public function verifyCode(string $secret, string $code, int $window = 1, ?int $timestamp = null): bool
    {
        $normalized = preg_replace('/\s+/', '', trim($code)) ?? '';
        if (! preg_match('/^\d{6}$/', $normalized)) {
            return false;
        }

        $currentSlice = (int) floor(($timestamp ?? time()) / 30);
        for ($offset = -$window; $offset <= $window; $offset++) {
            $expected = $this->totpAtSlice($secret, $currentSlice + $offset);
            if (hash_equals($expected, $normalized)) {
                return true;
            }
        }

        return false;
    }

    private function totpAtSlice(string $secret, int $timeSlice): string
    {
        $secretKey = $this->base32Decode($secret);
        $binaryTime = pack('N*', 0, $timeSlice);
        $hash = hash_hmac('sha1', $binaryTime, $secretKey, true);
        $offset = ord(substr($hash, -1)) & 0x0F;
        $truncated = (
            ((ord($hash[$offset]) & 0x7F) << 24) |
            ((ord($hash[$offset + 1]) & 0xFF) << 16) |
            ((ord($hash[$offset + 2]) & 0xFF) << 8) |
            (ord($hash[$offset + 3]) & 0xFF)
        );

        return str_pad((string) ($truncated % 1000000), 6, '0', STR_PAD_LEFT);
    }

    private function base32Decode(string $secret): string
    {
        $clean = strtoupper(preg_replace('/[^A-Z2-7]/', '', $secret) ?? '');
        $buffer = 0;
        $bitsLeft = 0;
        $output = '';

        $len = strlen($clean);
        for ($i = 0; $i < $len; $i++) {
            $val = strpos(self::BASE32_ALPHABET, $clean[$i]);
            if ($val === false) {
                continue;
            }
            $buffer = ($buffer << 5) | $val;
            $bitsLeft += 5;

            if ($bitsLeft >= 8) {
                $bitsLeft -= 8;
                $output .= chr(($buffer >> $bitsLeft) & 0xFF);
            }
        }

        return $output;
    }
}
