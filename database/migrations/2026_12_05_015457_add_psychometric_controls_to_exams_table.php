<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->string('selection_strategy', 24)->default('deterministic')->after('adaptive_mode');
            $table->unsignedTinyInteger('randomesque_k')->default(3)->after('selection_strategy');
            $table->json('content_blueprint')->nullable()->after('randomesque_k');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->dropColumn([
                'selection_strategy',
                'randomesque_k',
                'content_blueprint',
            ]);
        });
    }
};
