<?php

namespace App\Http\Controllers;

use App\Models\Certificate;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class CertificateController extends Controller
{
    public function verifyPage(Request $request): Response
    {
        $code = Str::upper(trim($request->string('code')->toString()));
        $lookupStatus = null;
        $certificatePayload = null;
        $resultsAvailableAt = null;

        if ($code !== '') {
            $certificate = Certificate::query()
                ->where('certificate_code', $code)
                ->with([
                    'exam:id,title,creator_id,topic_id,hide_results_until_close,closes_at',
                    'exam.topic:id,name,color',
                    'exam.creator:id,name',
                    'exam.creator.branding',
                    'attempt:id,questions_answered,correct_count',
                ])
                ->first();

            if (! $certificate) {
                $lookupStatus = 'not_found';
            } elseif ($this->isCertificateLocked($certificate, $request->user())) {
                $lookupStatus = 'locked';
                $resultsAvailableAt = $certificate->exam?->closes_at?->toIso8601String();
                $certificatePayload = [
                    'certificate_code' => $certificate->certificate_code,
                    'exam_title' => $certificate->exam_title,
                    'is_valid' => false,
                ];
            } else {
                $lookupStatus = $certificate->isRevoked() ? 'revoked' : 'valid';
                $certificatePayload = $this->formatCertificate($certificate);
            }
        }

        return Inertia::render('Certificates/Verify', [
            'lookupCode' => $code,
            'lookupStatus' => $lookupStatus,
            'resultsAvailableAt' => $resultsAvailableAt,
            'certificate' => $certificatePayload,
        ]);
    }

    public function show(Request $request, Certificate $certificate): Response
    {
        $certificate->loadMissing([
            'exam:id,title,creator_id,topic_id,hide_results_until_close,closes_at',
            'exam.topic:id,name,color',
            'exam.creator:id,name',
            'exam.creator.branding',
            'attempt:id,questions_answered,correct_count,started_at,completed_at',
        ]);

        if ($this->isCertificateLocked($certificate, $request->user())) {
            return Inertia::render('Certificates/Show', [
                'resultsHidden' => true,
                'resultsAvailableAt' => $certificate->exam?->closes_at?->toIso8601String(),
                'certificate' => [
                    'certificate_code' => $certificate->certificate_code,
                    'exam_title' => $certificate->exam_title,
                    'is_valid' => false,
                ],
            ]);
        }

        return Inertia::render('Certificates/Show', [
            'resultsHidden' => false,
            'resultsAvailableAt' => null,
            'certificate' => $this->formatCertificate($certificate),
        ]);
    }

    private function isCertificateLocked(Certificate $certificate, ?User $user): bool
    {
        $exam = $certificate->exam;

        return $exam !== null
            && $exam->hide_results_until_close
            && $exam->closes_at !== null
            && now()->lt($exam->closes_at)
            && ! $exam->isManagedBy($user);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatCertificate(Certificate $certificate): array
    {
        $exam = $certificate->exam;

        return [
            'id' => $certificate->id,
            'certificate_code' => $certificate->certificate_code,
            'recipient_name' => $certificate->recipient_name,
            'exam_title' => $certificate->exam_title,
            'final_score' => (float) $certificate->final_score,
            'theta' => (float) $certificate->theta,
            'proficiency_band' => $certificate->proficiency_band,
            'issued_at' => $certificate->issued_at?->toIso8601String(),
            'revoked_at' => $certificate->revoked_at?->toIso8601String(),
            'is_valid' => ! $certificate->isRevoked(),
            'verification_url' => route('certificates.show', $certificate->certificate_code),
            'topic' => $exam?->topic,
            'instructor_name' => $exam?->creator?->name,
            'teacher_branding' => $exam?->creator?->branding?->toFrontendPayload(),
            'questions_answered' => $certificate->attempt?->questions_answered,
            'correct_count' => $certificate->attempt?->correct_count,
        ];
    }
}
