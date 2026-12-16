<?php

namespace App\Exceptions;

use RuntimeException;

class AiGovernanceException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly int $statusCode = 429,
        public readonly string $reason = 'quota_exceeded',
    ) {
        parent::__construct($message, $statusCode);
    }
}
