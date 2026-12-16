<?php

use App\Http\Controllers\Api\StudioApiController;
use App\Http\Middleware\AuthenticateTeacherApiToken;
use Illuminate\Support\Facades\Route;

Route::prefix('v1/studio')->name('api.studio.')->group(function (): void {
    Route::get('/exams', [StudioApiController::class, 'exams'])
        ->middleware(AuthenticateTeacherApiToken::class.':exams:read')
        ->name('exams');

    Route::get('/exams/{exam}/results', [StudioApiController::class, 'examResults'])
        ->middleware(AuthenticateTeacherApiToken::class.':results:read')
        ->name('exams.results');

    Route::get('/groups', [StudioApiController::class, 'groups'])
        ->middleware(AuthenticateTeacherApiToken::class.':groups:read')
        ->name('groups');

    Route::post('/exams/{exam}/vouchers', [StudioApiController::class, 'createVouchers'])
        ->middleware(AuthenticateTeacherApiToken::class.':vouchers:write')
        ->name('exams.vouchers.store');
});
