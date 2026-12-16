<?php

namespace Database\Seeders;

use App\Models\AiUsageLog;
use App\Models\AttemptAnswer;
use App\Models\AttemptProctorSnapshot;
use App\Models\AttemptViolation;
use App\Models\AuditLog;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\ExamEnrollment;
use App\Models\ExamStudentAccommodation;
use App\Models\ExamVoucher;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\LoginHistory;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\SiteSetting;
use App\Models\SocialAccount;
use App\Models\StudentMistakeReview;
use App\Models\StudentStudyGoal;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Models\TeacherApiToken;
use App\Models\TeacherBranding;
use App\Models\TeacherWebhook;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\AdaptiveEngineService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::updateOrCreate(
            ['email' => 'admin@exams.test'],
            [
                'name' => 'Alex Mercer',
                'password' => Hash::make('password'),
                'role' => 'admin',
                'admin_subrole' => 'super_admin',
                'headline' => 'Platform Administrator',
                'email_verified_at' => now(),
            ]
        );

        $instructor = User::updateOrCreate(
            ['email' => 'instructor@exams.test'],
            [
                'name' => 'Dr. Elena Rostova',
                'password' => Hash::make('password'),
                'role' => 'instructor',
                'headline' => 'Psychometrics & Engineering Lead',
                'email_verified_at' => now(),
            ]
        );

        $student = User::updateOrCreate(
            ['email' => 'student@exams.test'],
            [
                'name' => 'Maya Lin',
                'password' => Hash::make('password'),
                'role' => 'student',
                'headline' => 'Senior Software Candidate',
                'email_verified_at' => now(),
            ]
        );

        $topics = collect([
            [
                'name' => 'Algorithms & Data Structures',
                'slug' => 'algorithms-data-structures',
                'description' => 'Asymptotic complexity, trees, graphs, dynamic programming, and amortized analysis.',
                'color' => '#4f46e5',
            ],
            [
                'name' => 'Backend & Databases',
                'slug' => 'backend-databases',
                'description' => 'MySQL internals, indexing, transaction isolation, Laravel architecture, and caching.',
                'color' => '#0891b2',
            ],
            [
                'name' => 'Distributed Systems',
                'slug' => 'distributed-systems',
                'description' => 'Consensus protocols, replication, partitioning, and fault tolerance.',
                'color' => '#059669',
            ],
            [
                'name' => 'Web Security',
                'slug' => 'web-security',
                'description' => 'Authentication protocols, OWASP mitigations, cryptography, and session security.',
                'color' => '#d97706',
            ],
        ])->mapWithKeys(fn ($t) => [$t['slug'] => Topic::updateOrCreate(['slug' => $t['slug']], $t)]);

        // 1. Algorithms Exam (Diagnostic mode with immediate feedback)
        $algoExam = Exam::updateOrCreate(
            ['slug' => 'algorithms-complexity-diagnostic'],
            [
                'topic_id' => $topics['algorithms-data-structures']->id,
                'creator_id' => $instructor->id,
                'title' => 'Algorithms & Complexity Adaptive Diagnostic',
                'description' => 'Calibrated 3PL IRT diagnostic that dynamically adapts question difficulty from foundational Big-O notation to advanced graph & amortized invariants.',
                'status' => 'published',
                'visibility' => Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => 'irt_3pl',
                'min_questions' => 5,
                'max_questions' => 10,
                'target_se' => 0.560,
                'initial_theta' => 0.000,
                'passing_theta' => 0.250,
                'time_limit_minutes' => 15,
                'starts_at' => now()->subDays(3),
                'closes_at' => now()->addDays(14),
                'max_attempts' => 5,
                'show_feedback_immediately' => true,
                'practice_enabled' => true,
            ]
        );

        $algoQuestions = [
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => -2.10,
                'discrimination' => 1.15,
                'guessing' => 0.25,
                'stem' => 'What is the worst-case time complexity of looking up an element by index in a contiguous dynamic array?',
                'options' => [
                    ['id' => 'a', 'text' => 'O(1)'],
                    ['id' => 'b', 'text' => 'O(log n)'],
                    ['id' => 'c', 'text' => 'O(n)'],
                    ['id' => 'd', 'text' => 'O(n log n)'],
                ],
                'correct_option' => 'a',
                'explanation' => 'Contiguous memory allows computing base_address + index * element_size in constant O(1) time.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => -1.55,
                'discrimination' => 1.25,
                'guessing' => 0.25,
                'stem' => 'Which data structure follows First-In, First-Out (FIFO) ordering and is typically used for Breadth-First Search (BFS)?',
                'options' => [
                    ['id' => 'a', 'text' => 'Stack'],
                    ['id' => 'b', 'text' => 'Queue'],
                    ['id' => 'c', 'text' => 'Max-Heap'],
                    ['id' => 'd', 'text' => 'Trie'],
                ],
                'correct_option' => 'b',
                'explanation' => 'BFS explores vertices level-by-level by enqueuing newly discovered neighbors at the back and dequeuing from the front.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => -1.05,
                'discrimination' => 1.30,
                'guessing' => 0.25,
                'stem' => 'Binary search requires the input collection to satisfy which precondition?',
                'options' => [
                    ['id' => 'a', 'text' => 'All elements must be unique integers'],
                    ['id' => 'b', 'text' => 'Elements must be sorted according to the search predicate'],
                    ['id' => 'c', 'text' => 'The collection length must be a power of two'],
                    ['id' => 'd', 'text' => 'The collection must be stored as a singly linked list'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Binary search eliminates half the search space each step by relying on monotonic ordering and random-access indexing.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => -0.55,
                'discrimination' => 1.40,
                'guessing' => 0.25,
                'stem' => 'Which tree traversal visits nodes in non-decreasing order when applied to a valid Binary Search Tree (BST)?',
                'options' => [
                    ['id' => 'a', 'text' => 'Pre-order (Root, Left, Right)'],
                    ['id' => 'b', 'text' => 'In-order (Left, Root, Right)'],
                    ['id' => 'c', 'text' => 'Post-order (Left, Right, Root)'],
                    ['id' => 'd', 'text' => 'Level-order (BFS)'],
                ],
                'correct_option' => 'b',
                'explanation' => 'In a BST, all left-subtree keys are <= root <= right-subtree keys, so Left -> Root -> Right yields sorted order.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => -0.10,
                'discrimination' => 1.50,
                'guessing' => 0.25,
                'stem' => 'Building a binary heap in-place from an unsorted array of n elements using Floyd’s bottom-up heapify takes what time?',
                'options' => [
                    ['id' => 'a', 'text' => 'O(n)'],
                    ['id' => 'b', 'text' => 'O(n log n)'],
                    ['id' => 'c', 'text' => 'O(log n)'],
                    ['id' => 'd', 'text' => 'O(n^2)'],
                ],
                'correct_option' => 'a',
                'explanation' => 'Most nodes are near the leaves and sift down very few levels; the geometric sum of work converges to O(n).',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 0.30,
                'discrimination' => 1.60,
                'guessing' => 0.22,
                'stem' => 'Why does standard Dijkstra’s shortest-path algorithm fail when a graph contains negative-weight edges?',
                'options' => [
                    ['id' => 'a', 'text' => 'Priority queues cannot store negative numbers'],
                    ['id' => 'b', 'text' => 'It assumes once a vertex is popped, its shortest distance is final and cannot be improved later'],
                    ['id' => 'c', 'text' => 'Adjacency lists cannot represent negative weights'],
                    ['id' => 'd', 'text' => 'It enters an infinite loop even on acyclic graphs'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Dijkstra’s greedy invariant relies on non-negative edge weights guaranteeing path lengths never decrease as paths extend.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 0.75,
                'discrimination' => 1.65,
                'guessing' => 0.20,
                'stem' => 'What is the worst-case time complexity of Quicksort when choosing the first element as pivot on an already sorted array, versus randomized pivot selection (expected)?',
                'options' => [
                    ['id' => 'a', 'text' => 'O(n log n) worst-case, O(n) expected'],
                    ['id' => 'b', 'text' => 'O(n^2) worst-case, O(n log n) expected'],
                    ['id' => 'c', 'text' => 'O(n^2) worst-case, O(n^2) expected'],
                    ['id' => 'd', 'text' => 'O(n log n) worst-case, O(n log n) expected'],
                ],
                'correct_option' => 'b',
                'explanation' => 'First-element pivot on sorted input creates 0 vs n-1 partitions giving O(n^2), whereas randomized pivot yields O(n log n) expected time.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 1.15,
                'discrimination' => 1.75,
                'guessing' => 0.20,
                'stem' => 'Using Disjoint Set Union (Union-Find) with both path compression and union by rank, what is the amortized time per operation over m operations on n elements?',
                'options' => [
                    ['id' => 'a', 'text' => 'O(log n)'],
                    ['id' => 'b', 'text' => 'O(log* n) strictly slower than O(1) only'],
                    ['id' => 'c', 'text' => 'O(alpha(n)), where alpha is the inverse Ackermann function'],
                    ['id' => 'd', 'text' => 'O(sqrt(n))'],
                ],
                'correct_option' => 'c',
                'explanation' => 'Tarjan proved that path compression + union by rank achieves O(alpha(n)) amortized time per operation, effectively <= 5 for any realistic n.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 1.55,
                'discrimination' => 1.80,
                'guessing' => 0.18,
                'stem' => 'You need range-sum queries and single-element updates on a mutable array of size n, both in O(log n) time with O(n) space and minimal constant overhead. Which structure is ideal?',
                'options' => [
                    ['id' => 'a', 'text' => 'Prefix-sum array'],
                    ['id' => 'b', 'text' => 'Fenwick Tree (Binary Indexed Tree)'],
                    ['id' => 'c', 'text' => 'Sparse Table'],
                    ['id' => 'd', 'text' => 'Skip List'],
                ],
                'correct_option' => 'b',
                'explanation' => 'A Fenwick tree supports invertible range queries and point updates in O(log n) using just a flat array of size n+1.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 1.95,
                'discrimination' => 1.90,
                'guessing' => 0.15,
                'stem' => 'In Longest Increasing Subsequence (LIS) solved in O(n log n) via patience sorting (maintaining tails[]), what does tails[k] represent?',
                'options' => [
                    ['id' => 'a', 'text' => 'The largest possible ending value of an increasing subsequence of length k+1'],
                    ['id' => 'b', 'text' => 'The smallest possible ending value of all increasing subsequences of length k+1 seen so far'],
                    ['id' => 'c', 'text' => 'The exact elements of the optimal LIS in reverse order'],
                    ['id' => 'd', 'text' => 'The count of increasing subsequences of length k+1'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Keeping the smallest tail for each subsequence length maximizes future extension opportunities and keeps tails[] sorted for binary search.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 2.35,
                'discrimination' => 1.95,
                'guessing' => 0.15,
                'stem' => 'When applying Knuth’s optimization to interval DP dp[i][j] = min_{i<=k<j}(dp[i][k] + dp[k+1][j]) + cost(i,j), which two properties of cost(i,j) are sufficient to reduce time from O(n^3) to O(n^2)?',
                'options' => [
                    ['id' => 'a', 'text' => 'Commutativity and positive definiteness'],
                    ['id' => 'b', 'text' => 'Monotonicity on interval inclusion and the Quadrangle Inequality'],
                    ['id' => 'c', 'text' => 'Submodularity and strict convexity in k'],
                    ['id' => 'd', 'text' => 'Lipschitz continuity and triangle inequality'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Monotonicity and the Quadrangle Inequality imply opt[i][j-1] <= opt[i][j] <= opt[i+1][j], bounding total split checks to O(n^2).',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'difficulty' => 0.05,
                'discrimination' => 1.35,
                'guessing' => 0.25,
                'stem' => 'Which graph representation is most space-efficient for a sparse graph with V = 100,000 vertices and E = 250,000 edges?',
                'options' => [
                    ['id' => 'a', 'text' => 'Adjacency Matrix'],
                    ['id' => 'b', 'text' => 'Adjacency List'],
                    ['id' => 'c', 'text' => 'Incidence Matrix'],
                    ['id' => 'd', 'text' => 'Distance Matrix'],
                ],
                'correct_option' => 'b',
                'explanation' => 'An adjacency list uses O(V + E) space (~350k entries), whereas an adjacency matrix requires O(V^2) = 10^10 entries.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'question_type' => 'multi_select',
                'difficulty' => 0.35,
                'discrimination' => 1.50,
                'guessing' => 0.15,
                'stem' => 'Inspect the snippet below. Which TWO statements accurately describe its worst-case behavior?',
                'code_snippet' => "function findPairSum(array \$nums, int \$target): bool {\n    \$seen = [];\n    foreach (\$nums as \$value) {\n        if (isset(\$seen[\$target - \$value])) {\n            return true;\n        }\n        \$seen[\$value] = true;\n    }\n    return false;\n}",
                'options' => [
                    ['id' => 'a', 'text' => 'Average lookup & insert time gives O(n) total runtime'],
                    ['id' => 'b', 'text' => 'Uses O(1) auxiliary space'],
                    ['id' => 'c', 'text' => 'Uses O(n) extra memory for the hash set'],
                    ['id' => 'd', 'text' => 'Requires sorting the array first in O(n log n)'],
                ],
                'correct_option' => 'a,c',
                'explanation' => 'A hash set trades O(n) space for O(1) expected complement lookup without sorting.',
            ],
            [
                'topic' => 'algorithms-data-structures',
                'question_type' => 'true_false',
                'difficulty' => -0.90,
                'discrimination' => 1.25,
                'guessing' => 0.50,
                'stem' => 'True or False: In a min-heap of size n, extracting the minimum element takes O(log n) worst-case time.',
                'options' => [
                    ['id' => 'a', 'text' => 'True'],
                    ['id' => 'b', 'text' => 'False'],
                ],
                'correct_option' => 'a',
                'explanation' => 'Swapping the root with the last leaf and sifting down restores the heap invariant in O(log n).',
            ],
        ];

        foreach ($algoQuestions as $q) {
            Question::updateOrCreate(
                ['exam_id' => $algoExam->id, 'stem' => $q['stem']],
                [
                    'topic_id' => $topics[$q['topic']]->id,
                    'question_type' => $q['question_type'] ?? 'mcq',
                    'code_snippet' => $q['code_snippet'] ?? null,
                    'options' => $q['options'],
                    'correct_option' => $q['correct_option'],
                    'explanation' => $q['explanation'],
                    'difficulty' => $q['difficulty'],
                    'discrimination' => $q['discrimination'],
                    'guessing' => $q['guessing'],
                    'is_active' => true,
                ]
            );
        }

        // 2. Laravel & MySQL Backend Engineering Exam (Formal Assessment mode)
        $backendExam = Exam::updateOrCreate(
            ['slug' => 'laravel-mysql-backend-certification'],
            [
                'topic_id' => $topics['backend-databases']->id,
                'creator_id' => $instructor->id,
                'title' => 'Laravel, MySQL & Backend Architecture Certification',
                'description' => 'Formal adaptive certification covering InnoDB indexing, transaction locking, Eloquent query optimization, queue idempotency, and production Laravel patterns.',
                'status' => 'published',
                'adaptive_mode' => 'irt_3pl',
                'min_questions' => 6,
                'max_questions' => 12,
                'target_se' => 0.540,
                'initial_theta' => 0.000,
                'passing_theta' => 0.300,
                'time_limit_minutes' => 20,
                'starts_at' => now()->subDay(),
                'closes_at' => now()->addDays(21),
                'max_attempts' => 3,
                'show_feedback_immediately' => false,
            ]
        );

        $backendQuestions = [
            [
                'topic' => 'backend-databases',
                'difficulty' => -1.85,
                'discrimination' => 1.15,
                'guessing' => 0.25,
                'stem' => 'In Laravel Eloquent, which method solves the N+1 query problem when loading related models for a collection of parent records?',
                'options' => [
                    ['id' => 'a', 'text' => 'Model::with("relation")->get()'],
                    ['id' => 'b', 'text' => 'Model::lazy()->get()'],
                    ['id' => 'c', 'text' => 'Model::cursor()->all()'],
                    ['id' => 'd', 'text' => 'Model::select("*")->get()'],
                ],
                'correct_option' => 'a',
                'explanation' => 'Eager loading with `with()` fetches all related records in a single IN(...) query instead of one query per parent model.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => -1.25,
                'discrimination' => 1.30,
                'guessing' => 0.25,
                'stem' => 'Which HTTP status code is most appropriate when a REST API endpoint rejects a request due to validation errors on the submitted JSON payload?',
                'options' => [
                    ['id' => 'a', 'text' => '401 Unauthorized'],
                    ['id' => 'b', 'text' => '404 Not Found'],
                    ['id' => 'c', 'text' => '422 Unprocessable Content'],
                    ['id' => 'd', 'text' => '500 Internal Server Error'],
                ],
                'correct_option' => 'c',
                'explanation' => 'Laravel validation returns 422 Unprocessable Content to indicate well-formed syntax that failed semantic/validation rules.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => -0.75,
                'discrimination' => 1.40,
                'guessing' => 0.25,
                'stem' => 'Given a composite MySQL InnoDB index on (tenant_id, status, created_at), which WHERE clause can use the leftmost prefix of the index effectively?',
                'options' => [
                    ['id' => 'a', 'text' => 'WHERE status = "paid" AND created_at > "2026-01-01"'],
                    ['id' => 'b', 'text' => 'WHERE tenant_id = 42 AND status = "paid"'],
                    ['id' => 'c', 'text' => 'WHERE created_at > "2026-01-01"'],
                    ['id' => 'd', 'text' => 'WHERE YEAR(created_at) = 2026'],
                ],
                'correct_option' => 'b',
                'explanation' => 'B-Tree composite indexes require a contiguous leftmost prefix starting from `tenant_id`.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => -0.25,
                'discrimination' => 1.45,
                'guessing' => 0.25,
                'stem' => 'When dispatching a queued job inside a database transaction in Laravel, what happens if the queue worker picks up the job before the transaction commits?',
                'options' => [
                    ['id' => 'a', 'text' => 'Laravel automatically pauses all queue workers during transactions'],
                    ['id' => 'b', 'text' => 'The worker may fail to find uncommitted rows unless afterCommit() is used'],
                    ['id' => 'c', 'text' => 'MySQL throws a deadlock immediately'],
                    ['id' => 'd', 'text' => 'The job payload is automatically rolled back inside Redis'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Using `->afterCommit()` (or `ShouldQueueAfterCommit`) delays dispatching until the enclosing DB transaction commits.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => 0.20,
                'discrimination' => 1.55,
                'guessing' => 0.22,
                'stem' => 'In MySQL InnoDB, why do secondary indexes store the primary key value at leaf nodes instead of physical row pointers?',
                'options' => [
                    ['id' => 'a', 'text' => 'To prevent secondary indexes from being used in JOINs'],
                    ['id' => 'b', 'text' => 'Because InnoDB clusters table rows inside the primary key B+Tree, so page splits would invalidate physical pointers'],
                    ['id' => 'c', 'text' => 'Because MySQL does not support integer primary keys'],
                    ['id' => 'd', 'text' => 'To force full table scans on every SELECT'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Row movement during clustered B+Tree page splits does not require updating secondary index pointers when they reference the logical primary key.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => 0.65,
                'discrimination' => 1.65,
                'guessing' => 0.20,
                'stem' => 'You need to atomically claim the next pending attempt row in Laravel without two concurrent requests modifying the same record. Which pattern prevents the race condition?',
                'options' => [
                    ['id' => 'a', 'text' => 'Read the row with first(), check status in PHP, then call save()'],
                    ['id' => 'b', 'text' => 'Wrap the read in DB::transaction() with ->lockForUpdate()'],
                    ['id' => 'c', 'text' => 'Use Cache::remember() around the Eloquent query'],
                    ['id' => 'd', 'text' => 'Use withoutGlobalScopes() on the query'],
                ],
                'correct_option' => 'b',
                'explanation' => '`SELECT ... FOR UPDATE` inside a transaction acquires an exclusive row lock so concurrent transactions wait until commit.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => 1.05,
                'discrimination' => 1.75,
                'guessing' => 0.20,
                'stem' => 'Why does offset pagination (`OFFSET 500000 LIMIT 20`) degrade on large MySQL tables compared to cursor/keyset pagination?',
                'options' => [
                    ['id' => 'a', 'text' => 'OFFSET disables the query optimizer completely'],
                    ['id' => 'b', 'text' => 'MySQL must still scan and discard the first 500,000 index/table entries before returning 20 rows'],
                    ['id' => 'c', 'text' => 'OFFSET locks the entire table in exclusive mode'],
                    ['id' => 'd', 'text' => 'LIMIT cannot be combined with ORDER BY in InnoDB'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Keyset pagination (`WHERE id > last_id LIMIT 20`) seeks directly via the B-Tree in O(log n) instead of scanning discarded rows.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => 1.45,
                'discrimination' => 1.80,
                'guessing' => 0.18,
                'stem' => 'Under InnoDB’s default REPEATABLE READ isolation level, what is the purpose of Next-Key Locks (record lock + gap lock)?',
                'options' => [
                    ['id' => 'a', 'text' => 'To compress redo logs before checkpointing'],
                    ['id' => 'b', 'text' => 'To prevent phantom reads during locking reads (`FOR UPDATE` / `LOCK IN SHARE MODE`)'],
                    ['id' => 'c', 'text' => 'To bypass MVCC snapshots on SELECT queries'],
                    ['id' => 'd', 'text' => 'To allow dirty reads across concurrent sessions'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Gap locks prevent other transactions from inserting new rows into scanned index ranges, eliminating phantom rows for locking reads.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => 1.90,
                'discrimination' => 1.90,
                'guessing' => 0.15,
                'stem' => 'A MySQL index on `(user_id, created_at)` is scanned with `WHERE user_id = 9 ORDER BY created_at DESC LIMIT 10` selecting only `id, created_at`. What EXPLAIN extra note confirms zero table-row lookups occurred?',
                'options' => [
                    ['id' => 'a', 'text' => 'Using filesort'],
                    ['id' => 'b', 'text' => 'Using temporary'],
                    ['id' => 'c', 'text' => 'Using index'],
                    ['id' => 'd', 'text' => 'Using join buffer'],
                ],
                'correct_option' => 'c',
                'explanation' => '`Using index` indicates a covering index scan because InnoDB secondary indexes already contain `user_id`, `created_at`, and the PK `id`.',
            ],
            [
                'topic' => 'backend-databases',
                'difficulty' => 2.25,
                'discrimination' => 1.95,
                'guessing' => 0.15,
                'stem' => 'During zero-downtime deployment on a 200M-row MySQL table, you need to remove an unused column without breaking running app containers. Which rollout sequence is safest?',
                'options' => [
                    ['id' => 'a', 'text' => 'Run DROP COLUMN first, then deploy code that stops reading it'],
                    ['id' => 'b', 'text' => 'Deploy code that stops reading/writing the column (and set nullable if needed), verify no queries reference it, then DROP COLUMN using ALGORITHM=INSTANT/INPLACE'],
                    ['id' => 'c', 'text' => 'Rename the column first and rely on Eloquent mutators'],
                    ['id' => 'd', 'text' => 'Truncate the table during rolling restart'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Old application containers will throw SQL column-not-found errors if the column is dropped before code stops referencing it.',
            ],
            [
                'topic' => 'web-security',
                'difficulty' => 0.45,
                'discrimination' => 1.50,
                'guessing' => 0.25,
                'stem' => 'How does Laravel protect stateful web routes from Cross-Site Request Forgery (CSRF) attacks?',
                'options' => [
                    ['id' => 'a', 'text' => 'By encrypting all GET URLs with Base64'],
                    ['id' => 'b', 'text' => 'By verifying a per-session cryptographic CSRF token on state-changing requests alongside SameSite cookies'],
                    ['id' => 'c', 'text' => 'By disabling HTTPS redirects'],
                    ['id' => 'd', 'text' => 'By hashing the User-Agent header'],
                ],
                'correct_option' => 'b',
                'explanation' => 'An attacker origin cannot read the victim’s session CSRF token, so `VerifyCsrfToken` rejects forged cross-origin POST/PUT/DELETE requests.',
            ],
            [
                'topic' => 'web-security',
                'difficulty' => 0.90,
                'discrimination' => 1.60,
                'guessing' => 0.20,
                'stem' => 'Why is using `DB::raw("... $userInput ...")` vulnerable even when wrapped inside an Eloquent query builder chain?',
                'options' => [
                    ['id' => 'a', 'text' => 'Because `DB::raw` disables MySQL indexes'],
                    ['id' => 'b', 'text' => 'Because `DB::raw` interpolates raw SQL verbatim without PDO parameter binding'],
                    ['id' => 'c', 'text' => 'Because PDO only supports SQLite'],
                    ['id' => 'd', 'text' => 'Because Eloquent ignores `where` clauses after `DB::raw`'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Always pass untrusted values as parameter bindings (`selectRaw("...", [$val])`) rather than string-interpolated `DB::raw`.',
            ],
        ];

        foreach ($backendQuestions as $q) {
            Question::updateOrCreate(
                ['exam_id' => $backendExam->id, 'stem' => $q['stem']],
                [
                    'topic_id' => $topics[$q['topic']]->id,
                    'options' => $q['options'],
                    'correct_option' => $q['correct_option'],
                    'explanation' => $q['explanation'],
                    'difficulty' => $q['difficulty'],
                    'discrimination' => $q['discrimination'],
                    'guessing' => $q['guessing'],
                    'is_active' => true,
                ]
            );
        }

        // 3. Distributed Systems & Web Security Exam (2PL Adaptive)
        $distExam = Exam::updateOrCreate(
            ['slug' => 'distributed-systems-security-readiness'],
            [
                'topic_id' => $topics['distributed-systems']->id,
                'creator_id' => $admin->id,
                'title' => 'Distributed Systems & Security Readiness',
                'description' => 'Cross-domain 2PL IRT adaptive exam spanning consensus, replication, consistent hashing, OAuth2 PKCE, and cryptographic authentication.',
                'status' => 'published',
                'adaptive_mode' => 'irt_2pl',
                'min_questions' => 5,
                'max_questions' => 10,
                'target_se' => 0.520,
                'initial_theta' => 0.000,
                'passing_theta' => 0.150,
                'time_limit_minutes' => 15,
                'show_feedback_immediately' => true,
            ]
        );

        $distQuestions = [
            [
                'topic' => 'distributed-systems',
                'difficulty' => -1.70,
                'discrimination' => 1.20,
                'guessing' => 0.00,
                'stem' => 'According to the CAP theorem, during a network partition (P), a distributed datastore must choose between which two guarantees?',
                'options' => [
                    ['id' => 'a', 'text' => 'Compression (C) and Availability (A)'],
                    ['id' => 'b', 'text' => 'Linearizable Consistency (C) and Availability (A)'],
                    ['id' => 'c', 'text' => 'Concurrency (C) and Atomicity (A)'],
                    ['id' => 'd', 'text' => 'Caching (C) and Authentication (A)'],
                ],
                'correct_option' => 'b',
                'explanation' => 'When a partition occurs, nodes must either reject writes/reads to preserve linearizability (CP) or serve potentially stale responses (AP).',
            ],
            [
                'topic' => 'web-security',
                'difficulty' => -1.10,
                'discrimination' => 1.25,
                'guessing' => 0.00,
                'stem' => 'Why should user passwords be stored using slow, salted adaptive hashes like Argon2id or bcrypt instead of SHA-256?',
                'options' => [
                    ['id' => 'a', 'text' => 'SHA-256 is reversible with a public key'],
                    ['id' => 'b', 'text' => 'SHA-256 is extremely fast on GPUs, enabling billions of brute-force guesses per second'],
                    ['id' => 'c', 'text' => 'Argon2id produces shorter database strings'],
                    ['id' => 'd', 'text' => 'bcrypt automatically encrypts the entire database'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Password KDFs add unique salts and tunable memory/CPU cost to make offline brute-force attacks prohibitively expensive.',
            ],
            [
                'topic' => 'distributed-systems',
                'difficulty' => -0.45,
                'discrimination' => 1.45,
                'guessing' => 0.00,
                'stem' => 'What problem does Consistent Hashing with virtual nodes solve compared to `hash(key) % N` when scaling cache nodes from N to N+1?',
                'options' => [
                    ['id' => 'a', 'text' => 'It eliminates network latency completely'],
                    ['id' => 'b', 'text' => 'Only ~1/(N+1) of keys need to be remapped instead of nearly all keys'],
                    ['id' => 'c', 'text' => 'It guarantees zero cache misses after node crashes'],
                    ['id' => 'd', 'text' => 'It converts eventual consistency into strict serializability'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Consistent hashing places nodes and keys on a hash ring so adding/removing a node only affects adjacent ring segments.',
            ],
            [
                'topic' => 'web-security',
                'difficulty' => 0.15,
                'discrimination' => 1.50,
                'guessing' => 0.00,
                'stem' => 'In OAuth 2.0 Authorization Code flow for public clients (SPAs / mobile apps), what does PKCE (Proof Key for Code Exchange) prevent?',
                'options' => [
                    ['id' => 'a', 'text' => 'SQL injection against the token database'],
                    ['id' => 'b', 'text' => 'Authorization code interception attacks where a malicious app exchanges a stolen code without the original code_verifier'],
                    ['id' => 'c', 'text' => 'Expired TLS certificates'],
                    ['id' => 'd', 'text' => 'DNS cache poisoning'],
                ],
                'correct_option' => 'b',
                'explanation' => 'The client sends `code_challenge = hash(code_verifier)` initially and must prove possession of `code_verifier` at the token endpoint.',
            ],
            [
                'topic' => 'distributed-systems',
                'difficulty' => 0.65,
                'discrimination' => 1.65,
                'guessing' => 0.00,
                'stem' => 'In a Raft consensus cluster of 5 nodes, what is the maximum number of node failures the cluster can tolerate while still committing new log entries?',
                'options' => [
                    ['id' => 'a', 'text' => '1 node'],
                    ['id' => 'b', 'text' => '2 nodes'],
                    ['id' => 'c', 'text' => '3 nodes'],
                    ['id' => 'd', 'text' => '4 nodes'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Raft requires a majority quorum of floor(5/2) + 1 = 3 healthy nodes, so it tolerates up to 2 failures.',
            ],
            [
                'topic' => 'web-security',
                'difficulty' => 1.10,
                'discrimination' => 1.70,
                'guessing' => 0.00,
                'stem' => 'Why should an application never accept `alg: "none"` or blindly trust the `alg` header when verifying a JWT?',
                'options' => [
                    ['id' => 'a', 'text' => 'Because JWTs only support AES-128'],
                    ['id' => 'b', 'text' => 'An attacker could forge unsigned tokens (`alg: none`) or trigger key-confusion (RS256 public key used as HS256 HMAC secret)'],
                    ['id' => 'c', 'text' => 'Because `alg` is only used for gzip compression'],
                    ['id' => 'd', 'text' => 'Because browsers block JWTs with an `alg` claim'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Verifiers must enforce an explicit server-side allowlist of expected algorithms and key types.',
            ],
            [
                'topic' => 'distributed-systems',
                'difficulty' => 1.55,
                'discrimination' => 1.80,
                'guessing' => 0.00,
                'stem' => 'Why are monotonic fencing tokens required alongside distributed leases (e.g. ZooKeeper/etcd locks) when writing to a shared storage service?',
                'options' => [
                    ['id' => 'a', 'text' => 'To compress TCP packets'],
                    ['id' => 'b', 'text' => 'A client paused by a long GC or network delay might wake up after lease expiry and overwrite newer writes unless storage rejects stale tokens'],
                    ['id' => 'c', 'text' => 'To synchronize NTP clocks within 1 microsecond'],
                    ['id' => 'd', 'text' => 'To encrypt storage blocks at rest'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Without server-side validation of monotonically increasing fencing tokens, an expired lock holder can cause split-brain corruption.',
            ],
            [
                'topic' => 'distributed-systems',
                'difficulty' => 2.10,
                'discrimination' => 1.90,
                'guessing' => 0.00,
                'stem' => 'In Dynamo-style quorum replication with N replicas, write quorum W, and read quorum R, what condition guarantees overlapping quorums (and what subtle edge case still allows stale reads without read-repair/anti-entropy)?',
                'options' => [
                    ['id' => 'a', 'text' => 'W + R > N guarantees overlap, though sloppy quorums or concurrent partial writes can still expose stale/divergent versions'],
                    ['id' => 'b', 'text' => 'W * R = N guarantees strict serializability in all network topologies'],
                    ['id' => 'c', 'text' => 'W + R < N guarantees strong consistency'],
                    ['id' => 'd', 'text' => 'W = 1, R = 1 guarantees linearizability'],
                ],
                'correct_option' => 'a',
                'explanation' => 'W + R > N ensures at least one node in the read quorum saw the latest write, unless sloppy quorums or concurrent writes intervene.',
            ],
            [
                'topic' => 'web-security',
                'difficulty' => 1.75,
                'discrimination' => 1.75,
                'guessing' => 0.00,
                'stem' => 'When implementing webhook signature verification (`X-Signature: HMAC-SHA256`), why use `hash_equals()` instead of `===`?',
                'options' => [
                    ['id' => 'a', 'text' => '`===` fails on uppercase hex strings'],
                    ['id' => 'b', 'text' => '`hash_equals()` runs in constant time to prevent timing side-channel attacks that leak signature bytes'],
                    ['id' => 'c', 'text' => '`hash_equals()` automatically computes SHA-256'],
                    ['id' => 'd', 'text' => '`===` allocates unbounded memory'],
                ],
                'correct_option' => 'b',
                'explanation' => 'Standard string comparison short-circuits on the first mismatching byte, creating a measurable timing side channel.',
            ],
            [
                'topic' => 'distributed-systems',
                'difficulty' => 0.35,
                'discrimination' => 1.45,
                'guessing' => 0.00,
                'stem' => 'What is the Outbox Pattern used for in microservice or event-driven architectures?',
                'options' => [
                    ['id' => 'a', 'text' => 'Caching HTML templates in localStorage'],
                    ['id' => 'b', 'text' => 'Atomically persisting domain state and domain events in the same DB transaction before publishing to a message broker'],
                    ['id' => 'c', 'text' => 'Sharding Redis keys across availability zones'],
                    ['id' => 'd', 'text' => 'Compressing gRPC protobuf payloads'],
                ],
                'correct_option' => 'b',
                'explanation' => 'The Outbox pattern avoids dual-write inconsistency between database commits and external broker publishes.',
            ],
        ];

        foreach ($distQuestions as $q) {
            Question::updateOrCreate(
                ['exam_id' => $distExam->id, 'stem' => $q['stem']],
                [
                    'topic_id' => $topics[$q['topic']]->id,
                    'options' => $q['options'],
                    'correct_option' => $q['correct_option'],
                    'explanation' => $q['explanation'],
                    'difficulty' => $q['difficulty'],
                    'discrimination' => $q['discrimination'],
                    'guessing' => $q['guessing'],
                    'is_active' => true,
                ]
            );
        }

        // Seed 1 completed adaptive attempt for the demo student so Results & Charts are immediately populated
        if (ExamAttempt::where('user_id', $student->id)->where('exam_id', $algoExam->id)->count() === 0) {
            $engine = app(AdaptiveEngineService::class);

            $attempt = ExamAttempt::create([
                'exam_id' => $algoExam->id,
                'user_id' => $student->id,
                'status' => 'in_progress',
                'current_theta' => 0.000,
                'current_se' => 1.000,
                'started_at' => now()->subMinutes(9),
                'expires_at' => now()->addMinutes(6),
            ]);

            // Simulate a realistic candidate around true ability theta = +1.15
            $simulatedPattern = [true, true, false, true, true, true, false];
            foreach ($simulatedPattern as $stepIdx => $shouldAnswerCorrectly) {
                $nextQ = $engine->selectNextQuestion($attempt);
                if (! $nextQ) {
                    break;
                }

                $wrongOption = collect($nextQ->options)
                    ->pluck('id')
                    ->first(fn ($id) => $id !== $nextQ->correct_option) ?? 'a';

                $chosen = $shouldAnswerCorrectly ? $nextQ->correct_option : $wrongOption;

                $result = $engine->submitAnswer($attempt, $nextQ, $chosen, 22 + ($stepIdx * 5));
                $attempt = $result['attempt'];
                if ($result['completed']) {
                    break;
                }
            }

            if ($attempt->isInProgress()) {
                $engine->finalizeAttempt($attempt, 'precision_reached');
            }

            $attempt->update([
                'instructor_feedback' => 'Strong grasp of asymptotic complexity and graph representations. Focus next on dynamic programming state transitions under time pressure.',
                'instructor_feedback_at' => now()->subHours(3),
            ]);
        }

        // Seed default SiteSetting via factory
        if (SiteSetting::query()->count() === 0) {
            SiteSetting::factory()->create();
        }

        // Seed additional realistic records using factories for every model
        if (User::query()->count() < 15) {
            $extraTeachers = User::factory()->instructor()->count(4)->create();
            $extraStudents = User::factory()->student()->count(10)->create();
            User::factory()->student()->suspended()->count(2)->create();

            $extraTopics = Topic::factory()->count(4)->create();
            $allTopics = $topics->values()->merge($extraTopics);
            $allTeachers = collect([$instructor])->merge($extraTeachers);

            $statuses = ['published', 'published', 'draft', 'archived', 'published', 'draft'];
            foreach ($statuses as $idx => $status) {
                $topic = $allTopics[$idx % $allTopics->count()];
                $creator = $allTeachers[$idx % $allTeachers->count()];

                $factoryExam = Exam::factory()->create([
                    'topic_id' => $topic->id,
                    'creator_id' => $creator->id,
                    'status' => $status,
                ]);

                $bank = Question::factory()->count(10)->create([
                    'exam_id' => $factoryExam->id,
                    'topic_id' => $topic->id,
                ]);

                if ($status === 'published') {
                    foreach ($extraStudents->take(4) as $candidate) {
                        $attemptRecord = ExamAttempt::factory()->create([
                            'exam_id' => $factoryExam->id,
                            'user_id' => $candidate->id,
                        ]);

                        $steps = min($attemptRecord->questions_answered, $bank->count());
                        foreach ($bank->take($steps)->values() as $stepIndex => $qItem) {
                            AttemptAnswer::factory()->create([
                                'attempt_id' => $attemptRecord->id,
                                'question_id' => $qItem->id,
                                'step_number' => $stepIndex + 1,
                                'item_difficulty' => $qItem->difficulty,
                            ]);
                        }
                    }
                }
            }
        }

        // Seed realistic SocialAccount records via factory
        if (SocialAccount::query()->count() === 0) {
            $providers = ['google', 'facebook', 'x'];
            User::query()->take(12)->get()->each(function (User $u, int $index) use ($providers): void {
                SocialAccount::factory()->create([
                    'user_id' => $u->id,
                    'provider' => $providers[$index % 3],
                    'provider_email' => $u->email,
                ]);
            });
        }

        // Seed realistic Instructor-owned Groups, GroupMemberships, ExamAssignments, and ExamAttempts via factories
        $studentPool = User::query()->where('role', 'student')->where('is_active', true)->get();

        if (Group::query()->count() === 0) {
            $csGroup = Group::factory()->create([
                'name' => 'Algorithms & Complexity — Fall Cohort',
                'code' => 'ALG-2026',
                'description' => 'Core algorithms & first-year CS cohort for foundational adaptive IRT diagnostics.',
                'color' => '#4f46e5',
                'teacher_id' => $instructor->id,
                'is_active' => true,
            ]);

            $backendGroup = Group::factory()->create([
                'name' => 'Backend Engineering Track',
                'code' => 'BE-2026',
                'description' => 'Database systems, Laravel architecture, InnoDB performance, and API reliability track.',
                'color' => '#0891b2',
                'teacher_id' => $instructor->id,
                'is_active' => true,
            ]);

            $extraGroups = Group::factory()->count(2)->create([
                'teacher_id' => $instructor->id,
            ]);

            foreach ($studentPool->take(8) as $member) {
                GroupMembership::factory()->create([
                    'group_id' => $csGroup->id,
                    'user_id' => $member->id,
                ]);
            }

            foreach ($studentPool->slice(2, 6) as $member) {
                GroupMembership::factory()->create([
                    'group_id' => $backendGroup->id,
                    'user_id' => $member->id,
                ]);
            }

            foreach ($extraGroups as $grp) {
                foreach ($studentPool->take(3) as $member) {
                    GroupMembership::factory()->create([
                        'group_id' => $grp->id,
                        'user_id' => $member->id,
                    ]);
                }
            }

            ExamAssignment::factory()->create([
                'group_id' => $csGroup->id,
                'exam_id' => $algoExam->id,
                'assigned_by' => $instructor->id,
                'due_at' => now()->addDays(7),
                'notes' => 'Baseline adaptive diagnostic — aim for ability θ ≥ 0.25.',
            ]);

            ExamAssignment::factory()->create([
                'group_id' => $backendGroup->id,
                'exam_id' => $backendExam->id,
                'assigned_by' => $instructor->id,
                'due_at' => now()->addDays(10),
                'notes' => 'Formal backend certification attempt.',
            ]);

            // Also seed realistic teacher-created students pending first login via UserFactory
            $invitedStudents = User::factory()->student()->mustChangePassword()->count(2)->create([
                'created_by_teacher_id' => $instructor->id,
            ]);
            foreach ($invitedStudents as $invited) {
                GroupMembership::factory()->create([
                    'group_id' => $csGroup->id,
                    'user_id' => $invited->id,
                ]);
            }

            // Also seed realistic completed attempts on the instructor's main exams so cohort analytics & item diagnostics are populated
            $algoBank = $algoExam->questions()->get();
            foreach ($studentPool->where('id', '!=', $student->id)->take(6) as $candidate) {
                $attemptRecord = ExamAttempt::factory()->create([
                    'exam_id' => $algoExam->id,
                    'user_id' => $candidate->id,
                ]);

                $steps = min($attemptRecord->questions_answered, $algoBank->count());
                foreach ($algoBank->take($steps)->values() as $stepIndex => $qItem) {
                    AttemptAnswer::factory()->create([
                        'attempt_id' => $attemptRecord->id,
                        'question_id' => $qItem->id,
                        'step_number' => $stepIndex + 1,
                        'item_difficulty' => $qItem->difficulty,
                    ]);
                    $qItem->increment('exposure_count');
                }
            }

            // Seed one active in-progress session so the Live Sessions console demonstrates live monitoring
            $liveCandidate = $studentPool->where('id', '!=', $student->id)->skip(6)->first();
            if ($liveCandidate && $algoBank->count() >= 2) {
                $liveAttempt = ExamAttempt::factory()->inProgress()->create([
                    'exam_id' => $algoExam->id,
                    'user_id' => $liveCandidate->id,
                    'current_theta' => 0.420,
                    'current_se' => 0.890,
                    'questions_answered' => 2,
                    'correct_count' => 1,
                    'started_at' => now()->subMinutes(4),
                    'expires_at' => now()->addMinutes(11),
                ]);

                foreach ($algoBank->take(2)->values() as $stepIdx => $qItem) {
                    AttemptAnswer::factory()->create([
                        'attempt_id' => $liveAttempt->id,
                        'question_id' => $qItem->id,
                        'step_number' => $stepIdx + 1,
                        'item_difficulty' => $qItem->difficulty,
                        'is_correct' => $stepIdx === 0,
                    ]);
                    $qItem->increment('exposure_count');
                }
            }
        }

        // Generate a playable sample WAV clip on public storage for audio-prompt questions
        $audioRelPath = 'question-audio/sample-listening.wav';
        if (! Storage::disk('public')->exists($audioRelPath)) {
            $sampleRate = 8000;
            $durationSeconds = 1;
            $numSamples = $sampleRate * $durationSeconds;
            $pcm = '';
            for ($i = 0; $i < $numSamples; $i++) {
                $freq = $i < ($numSamples / 2) ? 440.0 : 587.33;
                $sample = (int) round(8000 * sin(2 * M_PI * $freq * ($i / $sampleRate)));
                $pcm .= pack('v', $sample & 0xFFFF);
            }
            $dataSize = strlen($pcm);
            $wavHeader = 'RIFF'
                .pack('V', 36 + $dataSize)
                .'WAVE'
                .'fmt '
                .pack('V', 16)
                .pack('v', 1)
                .pack('v', 1)
                .pack('V', $sampleRate)
                .pack('V', $sampleRate * 2)
                .pack('v', 2)
                .pack('v', 16)
                .'data'
                .pack('V', $dataSize);
            Storage::disk('public')->put($audioRelPath, $wavHeader.$pcm);
        }

        // Seed Exam 3: Proctored, PIN-locked (2026), Shuffled Options, Deferred Results & Rich STEM Types
        $proctoredExam = Exam::updateOrCreate(
            ['slug' => 'proctored-stem-pin-assessment'],
            [
                'topic_id' => $topics['algorithms-data-structures']->id,
                'creator_id' => $instructor->id,
                'title' => 'STEM Proctored & PIN Assessment',
                'description' => 'Full security showcase exam: requires Access PIN (2026), enforces fullscreen proctoring (max 3 violations), shuffles options per attempt, includes LaTeX math, audio prompt, numeric/ordering/matching items, and locks detailed results until closing.',
                'status' => 'published',
                'adaptive_mode' => 'irt_3pl',
                'min_questions' => 4,
                'max_questions' => 6,
                'target_se' => 0.420,
                'initial_theta' => 0.000,
                'passing_theta' => 0.250,
                'time_limit_minutes' => 20,
                'starts_at' => now()->subDay(),
                'closes_at' => now()->addDays(7),
                'max_attempts' => 5,
                'show_feedback_immediately' => false,
                'shuffle_options' => true,
                'proctoring_enabled' => true,
                'require_fullscreen' => true,
                'max_violations' => 3,
                'access_pin' => '2026',
                'hide_results_until_close' => true,
            ]
        );

        // Seed Exam 4: Open Rich Types & KaTeX Sandbox (No PIN, immediate feedback unlocked)
        $richSandboxExam = Exam::updateOrCreate(
            ['slug' => 'interactive-rich-types-sandbox'],
            [
                'topic_id' => $topics['backend-databases']->id,
                'creator_id' => $instructor->id,
                'title' => 'Interactive Rich Types & Math Lab',
                'description' => 'Open adaptive assessment demonstrating LaTeX math formulas, syntax-highlighted code snippets, audio prompt clips, numeric tolerance, short answer, ordering, and pair matching with instant answer review.',
                'status' => 'published',
                'visibility' => Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => 'irt_3pl',
                'min_questions' => 5,
                'max_questions' => 6,
                'target_se' => 0.380,
                'initial_theta' => 0.000,
                'passing_theta' => 0.000,
                'time_limit_minutes' => 20,
                'starts_at' => now()->subDay(),
                'closes_at' => now()->addDays(14),
                'max_attempts' => 10,
                'show_feedback_immediately' => true,
                'practice_enabled' => true,
                'shuffle_options' => true,
                'proctoring_enabled' => false,
                'require_fullscreen' => false,
                'max_violations' => null,
                'access_pin' => null,
                'hide_results_until_close' => false,
            ]
        );

        $showcaseItems = [
            [
                'question_type' => 'mcq',
                'topic_id' => $topics['algorithms-data-structures']->id,
                'stem' => 'Evaluate the closed-form sum $$\sum_{k=1}^{n} k$$ used when analyzing nested triangular loops, where $n = 10$ gives $55$:',
                'code_snippet' => "function triangleSum(n) {\n  let total = 0;\n  for (let i = 1; i <= n; i++) total += i;\n  return total;\n}",
                'audio_path' => $audioRelPath,
                'options' => [
                    ['id' => 'a', 'text' => '$\frac{n(n+1)}{2}$'],
                    ['id' => 'b', 'text' => '$n^2 \log n$'],
                    ['id' => 'c', 'text' => '$\frac{n(n-1)}{4}$'],
                    ['id' => 'd', 'text' => '$2^n - 1$'],
                ],
                'answer_config' => null,
                'correct_option' => 'a',
                'hint' => 'Pair the first and last terms: 1 + n, 2 + (n - 1), and count how many pairs exist.',
                'explanation' => 'Gauss\'s arithmetic series formula equals $\frac{n(n+1)}{2}$.',
                'difficulty' => -0.60,
                'discrimination' => 1.45,
                'guessing' => 0.20,
            ],
            [
                'question_type' => 'numeric',
                'topic_id' => $topics['algorithms-data-structures']->id,
                'stem' => 'In the 2-parameter logistic model $P(\theta) = \frac{1}{1 + e^{-a(\theta - b)}}$, when candidate ability $\theta = b$ (for example $b = 1.5$), what probability $P(\theta)$ of a correct response does the model predict?',
                'code_snippet' => null,
                'audio_path' => null,
                'options' => [],
                'answer_config' => [
                    'expected_number' => 0.5,
                    'tolerance' => 0.01,
                    'unit' => 'prob',
                ],
                'correct_option' => '0.5',
                'hint' => 'Substitute theta - b = 0 into e^(-a * 0) = e^0 = 1.',
                'explanation' => 'When $\theta = b$, the exponent is $0$, so $P(\theta) = \frac{1}{1 + e^0} = 0.5$.',
                'difficulty' => -0.10,
                'discrimination' => 1.55,
                'guessing' => 0.0,
            ],
            [
                'question_type' => 'short_answer',
                'topic_id' => $topics['web-security']->id,
                'stem' => 'Which stateless application-layer protocol is used over TLS on port 443 to serve encrypted web requests (abbreviation accepted)?',
                'code_snippet' => null,
                'audio_path' => null,
                'options' => [],
                'answer_config' => [
                    'accepted_answers' => ['HTTPS', 'HTTP over TLS', 'Hypertext Transfer Protocol Secure'],
                    'case_sensitive' => false,
                ],
                'correct_option' => 'HTTPS',
                'hint' => 'Add the letter S (Secure) to the standard web protocol HTTP.',
                'explanation' => 'HTTPS (Hypertext Transfer Protocol Secure) wraps HTTP traffic inside TLS on port 443.',
                'difficulty' => 0.15,
                'discrimination' => 1.35,
                'guessing' => 0.0,
            ],
            [
                'question_type' => 'ordering',
                'topic_id' => $topics['distributed-systems']->id,
                'stem' => 'Order the typical lifecycle phases of an adaptive CAT (Computerized Adaptive Testing) item step from start to finish:',
                'code_snippet' => null,
                'audio_path' => null,
                'options' => [
                    ['id' => '1', 'text' => 'Select next item maximizing Fisher information at current $\hat{\theta}$'],
                    ['id' => '2', 'text' => 'Record candidate response and compute correctness'],
                    ['id' => '3', 'text' => 'Update ability posterior $\hat{\theta}$ and standard error $SE(\hat{\theta})$ via EAP'],
                    ['id' => '4', 'text' => 'Evaluate precision and max-question stopping rules'],
                ],
                'answer_config' => null,
                'correct_option' => '1,2,3,4',
                'hint' => 'Start by choosing the next item, then grade the answer, update theta, and finally check if the test should end.',
                'explanation' => 'Each adaptive cycle picks the maximally informative item, scores the response, updates EAP theta/SE, and checks stopping rules.',
                'difficulty' => 0.45,
                'discrimination' => 1.50,
                'guessing' => 0.05,
            ],
            [
                'question_type' => 'matching',
                'topic_id' => $topics['backend-databases']->id,
                'stem' => 'Match each algorithm or protocol with its primary characteristic or Big-O bound:',
                'code_snippet' => null,
                'audio_path' => null,
                'options' => [
                    ['id' => '1', 'text' => 'Binary Search on sorted array'],
                    ['id' => '2', 'text' => 'Hash Table average lookup'],
                    ['id' => '3', 'text' => 'Merge Sort worst-case time'],
                ],
                'answer_config' => [
                    'pairs' => [
                        ['id' => '1', 'left' => 'Binary Search on sorted array', 'right_id' => 'r1', 'right' => '$O(\log n)$'],
                        ['id' => '2', 'left' => 'Hash Table average lookup', 'right_id' => 'r2', 'right' => '$O(1)$'],
                        ['id' => '3', 'left' => 'Merge Sort worst-case time', 'right_id' => 'r3', 'right' => '$O(n \log n)$'],
                    ],
                ],
                'correct_option' => '1:r1,2:r2,3:r3',
                'hint' => 'Halving takes logarithmic time; direct hashing averages constant time; divide-and-conquer sorting takes linearithmic time.',
                'explanation' => 'Binary search halves the interval ($O(\log n)$), hash tables average $O(1)$, and merge sort runs in $O(n \log n)$.',
                'difficulty' => 0.70,
                'discrimination' => 1.60,
                'guessing' => 0.08,
            ],
            [
                'question_type' => 'mcq',
                'topic_id' => $topics['web-security']->id,
                'stem' => 'Review the SQL query builder snippet below. Why is parameter binding strictly safer than raw string interpolation?',
                'code_snippet' => "DB::select('SELECT id, email FROM users WHERE email = ?', [\$email]);",
                'audio_path' => null,
                'options' => [
                    ['id' => 'a', 'text' => 'The database driver separates SQL syntax from bound parameter data, preventing SQL injection'],
                    ['id' => 'b', 'text' => 'It automatically encrypts all database rows using AES-256'],
                    ['id' => 'c', 'text' => 'It bypasses database indexes to speed up table scans'],
                    ['id' => 'd', 'text' => 'It disables authentication checks on read replicas'],
                ],
                'answer_config' => null,
                'correct_option' => 'a',
                'hint' => 'Think about how prepared statements distinguish executable SQL commands from data values.',
                'explanation' => 'Prepared statements transmit SQL structure and parameter values separately so user input cannot alter query logic.',
                'difficulty' => -0.35,
                'discrimination' => 1.30,
                'guessing' => 0.25,
            ],
        ];

        foreach ([$proctoredExam, $richSandboxExam] as $targetExam) {
            foreach ($showcaseItems as $itemData) {
                Question::updateOrCreate(
                    [
                        'exam_id' => $targetExam->id,
                        'stem' => $itemData['stem'],
                    ],
                    [
                        'topic_id' => $itemData['topic_id'],
                        'question_type' => $itemData['question_type'],
                        'code_snippet' => $itemData['code_snippet'],
                        'image_path' => null,
                        'audio_path' => $itemData['audio_path'],
                        'options' => $itemData['options'],
                        'answer_config' => $itemData['answer_config'],
                        'correct_option' => $itemData['correct_option'],
                        'hint' => $itemData['hint'] ?? null,
                        'explanation' => $itemData['explanation'],
                        'difficulty' => $itemData['difficulty'],
                        'discrimination' => $itemData['discrimination'],
                        'guessing' => $itemData['guessing'],
                        'is_active' => true,
                    ]
                );
            }
        }

        // Seed AttemptViolation telemetry records for live/demo visibility
        if (AttemptViolation::query()->count() === 0) {
            $sampleAttempt = ExamAttempt::where('status', 'in_progress')->first()
                ?? ExamAttempt::query()->first();

            if ($sampleAttempt) {
                AttemptViolation::factory()->create([
                    'attempt_id' => $sampleAttempt->id,
                    'type' => 'tab_switch',
                    'details' => 'Visibility changed to hidden for 4s',
                    'occurred_at' => now()->subMinutes(3),
                ]);
                AttemptViolation::factory()->create([
                    'attempt_id' => $sampleAttempt->id,
                    'type' => 'copy_paste',
                    'details' => 'Clipboard shortcut blocked on stem block',
                    'occurred_at' => now()->subMinutes(1),
                ]);
                $sampleAttempt->update([
                    'violations_count' => 2,
                    'last_violation_at' => now()->subMinutes(1),
                    'last_heartbeat_at' => now()->subSeconds(8),
                ]);
            }
        }

        // Seed QuestionReport moderation records for the Teacher Question Reports inbox
        if (QuestionReport::query()->count() === 0) {
            $instructorQuestions = Question::whereIn(
                'exam_id',
                Exam::where('creator_id', $instructor->id)->pluck('id')
            )->take(5)->get();

            foreach ($instructorQuestions as $idx => $repQuestion) {
                if ($idx < 3) {
                    QuestionReport::factory()->create([
                        'question_id' => $repQuestion->id,
                        'exam_id' => $repQuestion->exam_id,
                        'user_id' => $student->id,
                        'status' => 'open',
                    ]);
                } else {
                    QuestionReport::factory()->resolved()->create([
                        'question_id' => $repQuestion->id,
                        'exam_id' => $repQuestion->exam_id,
                        'user_id' => $student->id,
                        'resolved_by' => $instructor->id,
                    ]);
                }
            }
        }

        // Seed named Co-Teacher demo account & collaboration + shared question bank items
        $coTeacher = User::updateOrCreate(
            ['email' => 'coteacher@exams.test'],
            [
                'name' => 'Prof. Omar Tariq',
                'password' => Hash::make('password'),
                'role' => 'instructor',
                'headline' => 'Co-Author & Psychometrics Reviewer',
                'email_verified_at' => now(),
                'is_active' => true,
            ]
        );

        $algoExam->collaborators()->syncWithoutDetaching([
            $coTeacher->id => ['added_by' => $instructor->id, 'role' => 'editor'],
        ]);

        $primaryGroup = Group::query()->where('teacher_id', $instructor->id)->first();
        if ($primaryGroup) {
            $primaryGroup->collaborators()->syncWithoutDetaching([
                $coTeacher->id => ['added_by' => $instructor->id, 'role' => 'co_teacher'],
            ]);
        }

        // Mark sample questions as shared in the Institution Bank
        Question::whereIn('exam_id', [$algoExam->id, $richSandboxExam->id])
            ->orderBy('id')
            ->limit(4)
            ->update(['is_shared' => true]);

        // Seed Verifiable Certificates for passed non-locked completed attempts
        $passedAttempts = ExamAttempt::query()
            ->with('exam:id,hide_results_until_close,closes_at')
            ->where('status', '!=', 'in_progress')
            ->where('passed', true)
            ->get();

        foreach ($passedAttempts as $passedAttempt) {
            if (! $passedAttempt->exam?->hide_results_until_close) {
                Certificate::issueForAttempt($passedAttempt);
            }
        }

        // Ensure demo student has an easily accessible verified certificate even if random pattern missed
        if (Certificate::where('user_id', $student->id)->count() === 0) {
            $studentCompleted = ExamAttempt::where('user_id', $student->id)
                ->where('exam_id', $algoExam->id)
                ->where('status', '!=', 'in_progress')
                ->first();

            if ($studentCompleted) {
                $studentCompleted->update([
                    'passed' => true,
                    'final_score' => max(72.0, (float) ($studentCompleted->final_score ?? 75.0)),
                    'current_theta' => max(0.85, (float) $studentCompleted->current_theta),
                ]);
                Certificate::issueForAttempt($studentCompleted);
            }
        }

        // Seed Admin Audit Log entries
        if (AuditLog::query()->count() === 0) {
            AuditLog::factory()->create([
                'actor_id' => $admin->id,
                'action' => 'user.role_changed',
                'target_type' => 'User',
                'target_id' => $coTeacher->id,
                'target_label' => "{$coTeacher->name} ({$coTeacher->email})",
                'metadata' => ['role_before' => 'student', 'role_after' => 'instructor'],
                'created_at' => now()->subHours(5),
            ]);
            AuditLog::factory()->create([
                'actor_id' => $instructor->id,
                'action' => 'exam.co_teacher_added',
                'target_type' => 'Exam',
                'target_id' => $algoExam->id,
                'target_label' => "{$algoExam->title} -> {$coTeacher->email}",
                'metadata' => ['collaborator_id' => $coTeacher->id],
                'created_at' => now()->subHours(3),
            ]);
            AuditLog::factory()->count(4)->create([
                'actor_id' => $admin->id,
            ]);
        }

        // Seed In-App Notifications for demo student & co-teacher
        if (UserNotification::where('user_id', $student->id)->count() === 0) {
            $studentCert = Certificate::where('user_id', $student->id)->latest('id')->first();

            UserNotification::notifyUser(
                userId: $student->id,
                type: 'exam_assigned',
                titleEn: "New Exam Assigned: {$algoExam->title}",
                titleAr: "تكليف باختبار جديد: {$algoExam->title}",
                bodyEn: 'Dr. Elena Rostova assigned this adaptive assessment to your cohort.',
                bodyAr: 'قامت د. إيلينا روستوفا بتكليف مجموعتك بهذا الاختبار التكيفي.',
                actionUrl: "/exams/{$algoExam->id}/take",
                metadata: ['exam_id' => $algoExam->id],
            );

            UserNotification::notifyUser(
                userId: $student->id,
                type: 'instructor_feedback',
                titleEn: "Instructor Feedback on \"{$algoExam->title}\"",
                titleAr: "ملاحظات جديدة من المعلم حول «{$algoExam->title}»",
                bodyEn: 'Strong grasp of asymptotic complexity and graph representations.',
                bodyAr: 'فهم ممتاز لتعقيد الخوارزميات وتمثيل الرسوم البيانية.',
                actionUrl: $studentCert ? "/attempts/{$studentCert->attempt_id}/results" : '/',
            );

            if ($studentCert) {
                UserNotification::notifyUser(
                    userId: $student->id,
                    type: 'certificate_issued',
                    titleEn: "Certificate Earned: {$studentCert->exam_title}",
                    titleAr: "شهادة إتمام جديدة: {$studentCert->exam_title}",
                    bodyEn: "Verification code {$studentCert->certificate_code} is ready.",
                    bodyAr: "شهادتك برمز التحقق {$studentCert->certificate_code} جاهزة للعرض والمشاركة.",
                    actionUrl: "/certificates/{$studentCert->certificate_code}",
                    metadata: ['certificate_code' => $studentCert->certificate_code],
                );
            }
        }

        if (UserNotification::where('user_id', $coTeacher->id)->count() === 0) {
            UserNotification::notifyUser(
                userId: $coTeacher->id,
                type: 'co_teacher_added',
                titleEn: "Added as Co-Teacher on \"{$algoExam->title}\"",
                titleAr: "تمت إضافتك كمعلم مشارك في «{$algoExam->title}»",
                bodyEn: "{$instructor->name} invited you to co-author and review this exam.",
                bodyAr: "دعاك {$instructor->name} للتعاون وإدارة هذا الاختبار التكيفي.",
                actionUrl: "/studio/exams/{$algoExam->id}",
            );
        }

        // Seed realistic pending teacher applicants & an unverified student for admin approval/verification queues
        if (User::where('teacher_approval_status', 'pending')->count() === 0) {
            User::factory()->pendingTeacher()->create([
                'name' => 'Dr. Layla Mansour',
                'email' => 'pending.teacher@exams.test',
                'headline' => 'Applied Mathematics Lecturer (Pending Review)',
            ]);
            User::factory()->pendingTeacher()->create();
        }

        if (User::whereNull('email_verified_at')->count() === 0) {
            User::factory()->student()->unverified()->create([
                'name' => 'Karim Adel',
                'email' => 'unverified.student@exams.test',
                'headline' => 'New Candidate (Unverified Email)',
            ]);
        }

        // Seed Groups-Only & Unlisted showcase exams + Practice Mode + Student Mistake Bank records
        $groupsOnlyExam = Exam::updateOrCreate(
            ['slug' => 'cohort-midterm-algorithms-private'],
            [
                'topic_id' => $topics['algorithms-data-structures']->id,
                'creator_id' => $instructor->id,
                'title' => 'Fall Cohort Midterm (Groups Only)',
                'description' => 'Private cohort-only adaptive assessment hidden from the public catalog and accessible exclusively to enrolled group members.',
                'status' => 'published',
                'visibility' => Exam::VISIBILITY_GROUPS_ONLY,
                'adaptive_mode' => 'irt_3pl',
                'min_questions' => 4,
                'max_questions' => 8,
                'target_se' => 0.500,
                'initial_theta' => 0.000,
                'passing_theta' => 0.250,
                'time_limit_minutes' => 15,
                'show_feedback_immediately' => true,
                'practice_enabled' => true,
            ]
        );
        if ($groupsOnlyExam->questions()->count() === 0) {
            Question::factory()->withHint('Focus on worst-case bounds and invariant preservation.')->count(6)->create([
                'exam_id' => $groupsOnlyExam->id,
                'topic_id' => $topics['algorithms-data-structures']->id,
            ]);
        }
        $algGroup = Group::where('code', 'ALG-2026')->first();
        if ($algGroup) {
            ExamAssignment::updateOrCreate(
                ['group_id' => $algGroup->id, 'exam_id' => $groupsOnlyExam->id],
                [
                    'assigned_by' => $instructor->id,
                    'due_at' => now()->addDays(5),
                    'notes' => 'Cohort-restricted adaptive midterm.',
                ]
            );
        }

        $unlistedExam = Exam::updateOrCreate(
            ['slug' => 'unlisted-interview-screening-lab'],
            [
                'topic_id' => $topics['web-security']->id,
                'creator_id' => $instructor->id,
                'title' => 'Unlisted Security Screening Lab',
                'description' => 'Link-only assessment excluded from the public catalog; accessible to any candidate who receives the direct URL.',
                'status' => 'published',
                'visibility' => Exam::VISIBILITY_UNLISTED,
                'adaptive_mode' => 'irt_2pl',
                'min_questions' => 4,
                'max_questions' => 8,
                'target_se' => 0.500,
                'initial_theta' => 0.000,
                'passing_theta' => 0.150,
                'time_limit_minutes' => 15,
                'show_feedback_immediately' => true,
                'practice_enabled' => true,
            ]
        );
        if ($unlistedExam->questions()->count() === 0) {
            Question::factory()->withHint('Apply least-privilege and constant-time verification principles.')->count(6)->create([
                'exam_id' => $unlistedExam->id,
                'topic_id' => $topics['web-security']->id,
                'guessing' => 0.0,
            ]);
        }

        // Give demo student additional completed official + practice attempts across domains for Student Hub charts & Mistake Bank
        if (ExamAttempt::where('user_id', $student->id)->where('exam_id', $distExam->id)->doesntExist()) {
            $engine = app(AdaptiveEngineService::class);
            $distAttempt = ExamAttempt::create([
                'exam_id' => $distExam->id,
                'user_id' => $student->id,
                'status' => 'in_progress',
                'is_practice' => false,
                'current_theta' => 0.000,
                'current_se' => 1.000,
                'started_at' => now()->subDays(2)->subMinutes(10),
                'expires_at' => now()->subDays(2)->addMinutes(5),
            ]);

            foreach ([true, false, true, true, false, true] as $idx => $ok) {
                $q = $engine->selectNextQuestion($distAttempt);
                if (! $q) {
                    break;
                }
                $wrong = collect($q->options)->pluck('id')->first(fn ($id) => $id !== $q->correct_option) ?? 'a';
                $res = $engine->submitAnswer($distAttempt, $q, $ok ? $q->correct_option : $wrong, 25 + $idx * 4);
                $distAttempt = $res['attempt'];
                if ($res['completed']) {
                    break;
                }
            }
            if ($distAttempt->isInProgress()) {
                $engine->finalizeAttempt($distAttempt, 'precision_reached');
            }
            $distAttempt->update(['completed_at' => now()->subDays(2)]);
        }

        if (ExamAttempt::where('user_id', $student->id)->where('is_practice', true)->doesntExist()) {
            $engine = app(AdaptiveEngineService::class);
            $practiceAttempt = ExamAttempt::create([
                'exam_id' => $algoExam->id,
                'user_id' => $student->id,
                'status' => 'in_progress',
                'is_practice' => true,
                'current_theta' => 0.000,
                'current_se' => 1.000,
                'started_at' => now()->subHours(6),
                'expires_at' => now()->subHours(5),
            ]);

            foreach ([true, false, true, true, true] as $idx => $ok) {
                $q = $engine->selectNextQuestion($practiceAttempt);
                if (! $q) {
                    break;
                }
                $wrong = collect($q->options)->pluck('id')->first(fn ($id) => $id !== $q->correct_option) ?? 'a';
                $res = $engine->submitAnswer($practiceAttempt, $q, $ok ? $q->correct_option : $wrong, 18 + $idx * 3);
                $practiceAttempt = $res['attempt'];
                if ($res['completed']) {
                    break;
                }
            }
            if ($practiceAttempt->isInProgress()) {
                $engine->finalizeAttempt($practiceAttempt, 'manual_submit');
            }
            $practiceAttempt->update(['completed_at' => now()->subHours(5)]);
        }

        // Populate StudentMistakeReview records via factory for missed questions
        if (StudentMistakeReview::query()->count() === 0) {
            $missedQuestionIds = AttemptAnswer::query()
                ->whereHas('attempt', fn ($q) => $q->where('user_id', $student->id)->where('status', '!=', 'in_progress'))
                ->where('is_correct', false)
                ->pluck('question_id')
                ->unique()
                ->values();

            foreach ($missedQuestionIds as $idx => $qid) {
                StudentMistakeReview::factory()
                    ->when($idx === 0, fn ($f) => $f->mastered(), fn ($f) => $f->pending())
                    ->create([
                        'user_id' => $student->id,
                        'question_id' => $qid,
                        'notes' => $idx === 0
                            ? 'Reviewed proof and edge cases; confident now.'
                            : 'Re-read asymptotic bound & recurrence relation.',
                    ]);
            }
        }

        // =========================================================================
        // Seed Teacher Portal Upgrades: Psychometric Controls, Essay Grading Queue,
        // Student Accommodations, Distractor/Bulk Calibration Data, & AI Summaries
        // =========================================================================

        // 1. Configure Randomesque Top-K & Content Blueprint on $backendExam
        $backendExam->update([
            'selection_strategy' => Exam::SELECTION_RANDOMESQUE,
            'randomesque_k' => 3,
            'content_blueprint' => [
                [
                    'topic_id' => $topics['backend-databases']->id,
                    'weight_percent' => 70,
                    'min_items' => 4,
                    'max_items' => 8,
                ],
                [
                    'topic_id' => $topics['web-security']->id,
                    'weight_percent' => 30,
                    'min_items' => 2,
                    'max_items' => 4,
                ],
            ],
        ]);

        // 2. Showcase Pure Random Subset Exam: 15-question pool displaying 10 random items per student
        $randomPoolExam = Exam::firstOrCreate(
            ['slug' => 'randomized-cs-core-10-of-15'],
            [
                'topic_id' => $topics['algorithms-data-structures']->id,
                'creator_id' => $instructor->id,
                'title' => 'Randomized 10-of-15 CS Core Quiz (Random Subset)',
                'description' => 'Draws 10 distinct random questions out of a 15-question bank for every student, honoring topic blueprint quotas.',
                'status' => 'published',
                'visibility' => Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => 'irt_3pl',
                'selection_strategy' => Exam::SELECTION_RANDOM,
                'randomesque_k' => 3,
                'content_blueprint' => [
                    [
                        'topic_id' => $topics['algorithms-data-structures']->id,
                        'weight_percent' => 60,
                        'min_items' => 5,
                        'max_items' => 7,
                    ],
                    [
                        'topic_id' => $topics['backend-databases']->id,
                        'weight_percent' => 40,
                        'min_items' => 3,
                        'max_items' => 5,
                    ],
                ],
                'min_questions' => 10,
                'max_questions' => 10,
                'target_se' => 0.350,
                'initial_theta' => 0.000,
                'passing_theta' => 0.150,
                'time_limit_minutes' => 20,
                'show_feedback_immediately' => true,
                'practice_enabled' => true,
            ]
        );

        if ($randomPoolExam->questions()->count() < 15) {
            $needed = 15 - $randomPoolExam->questions()->count();
            $algoCount = (int) ceil($needed * 0.6);
            $dbCount = $needed - $algoCount;

            if ($algoCount > 0) {
                Question::factory()->count($algoCount)->create([
                    'exam_id' => $randomPoolExam->id,
                    'topic_id' => $topics['algorithms-data-structures']->id,
                ]);
            }
            if ($dbCount > 0) {
                Question::factory()->count($dbCount)->create([
                    'exam_id' => $randomPoolExam->id,
                    'topic_id' => $topics['backend-databases']->id,
                ]);
            }
        }

        // 3. Seed Essay Questions & Grading Queue (Pending + Graded submissions)
        $essayQuestion1 = Question::firstOrCreate(
            [
                'exam_id' => $algoExam->id,
                'question_type' => 'essay',
                'stem' => 'Compare Dijkstra’s algorithm with Bellman-Ford for shortest paths. Explain when Dijkstra fails, derive both time complexities, and describe a concrete real-world routing scenario.',
            ],
            Question::factory()
                ->essay(
                    maxPoints: 10.0,
                    passThresholdPercent: 60,
                    rubric: "1) Negative-weight edge failure of Dijkstra (3 pts)\n2) Accurate Big-O complexities for both algorithms (4 pts)\n3) Practical routing/network example & negative cycle detection (3 pts)"
                )
                ->raw([
                    'exam_id' => $algoExam->id,
                    'topic_id' => $topics['algorithms-data-structures']->id,
                    'difficulty' => 0.85,
                    'discrimination' => 1.55,
                    'explanation' => 'Dijkstra requires non-negative edge weights because its greedy settlement assumes distances never decrease once popped.',
                ])
        );

        $essayQuestion2 = Question::firstOrCreate(
            [
                'exam_id' => $backendExam->id,
                'question_type' => 'essay',
                'stem' => 'Design a zero-downtime migration strategy for splitting a 100M-row orders table and enforcing idempotency in an asynchronous Laravel payment webhook handler.',
            ],
            Question::factory()
                ->essay(
                    maxPoints: 15.0,
                    passThresholdPercent: 65,
                    rubric: "1) Expand-contract dual-write rollout without locking running containers (5 pts)\n2) Unique idempotency key constraint + DB transaction strategy (5 pts)\n3) Dead-letter/retry handling and observability (5 pts)"
                )
                ->raw([
                    'exam_id' => $backendExam->id,
                    'topic_id' => $topics['backend-databases']->id,
                    'difficulty' => 1.35,
                    'discrimination' => 1.65,
                    'explanation' => 'Use expand-contract schema migrations and unique idempotency keys persisted atomically with order state updates.',
                ])
        );

        if (AttemptAnswer::where('grading_status', 'pending')->doesntExist()) {
            $queueStudents = User::where('role', 'student')->where('is_active', true)->orderBy('id')->take(4)->get();
            foreach ($queueStudents->take(3) as $idx => $qStudent) {
                $targetExam = $idx < 2 ? $algoExam : $backendExam;
                $targetEssay = $idx < 2 ? $essayQuestion1 : $essayQuestion2;
                $maxPts = $targetEssay->essayMaxPoints();

                $essayAttempt = ExamAttempt::factory()->create([
                    'exam_id' => $targetExam->id,
                    'user_id' => $qStudent->id,
                    'status' => 'completed',
                    'is_practice' => false,
                    'questions_answered' => 4,
                    'correct_count' => 2,
                    'current_theta' => 0.35,
                    'current_se' => 0.48,
                    'final_score' => 55.8,
                    'passed' => false,
                ]);

                $sampleEssayText = $idx < 2
                    ? 'Dijkstra’s greedy algorithm achieves O((V + E) log V) using a binary heap, but it fails when graphs contain negative edge weights because once a vertex is finalized its distance is never relaxed again. Bellman-Ford relaxes all edges V - 1 times in O(V * E) time and detects negative cycles on the V-th pass, making it essential in currency arbitrage and distance-vector routing.'
                    : 'To avoid downtime on a large orders table, we follow expand-and-contract: create the new table, dual-write in application code, backfill historical rows in chunked jobs, verify row checksums, switch reads, and later drop the legacy columns. For webhooks, store a unique idempotency_key in a database table inside the same transaction as the payment status transition.';

                AttemptAnswer::factory()->pendingEssay($maxPts, $sampleEssayText)->create([
                    'attempt_id' => $essayAttempt->id,
                    'question_id' => $targetEssay->id,
                    'step_number' => 4,
                    'item_difficulty' => $targetEssay->difficulty,
                    'answered_at' => now()->subMinutes(45 - ($idx * 10)),
                ]);
            }

            // Also seed 1 already-graded essay submission for history comparison
            $gradedStudent = $queueStudents->last() ?? $student;
            $gradedAttempt = ExamAttempt::factory()->create([
                'exam_id' => $algoExam->id,
                'user_id' => $gradedStudent->id,
                'status' => 'completed',
                'is_practice' => false,
                'current_theta' => 1.10,
                'final_score' => 68.3,
                'passed' => true,
            ]);
            AttemptAnswer::factory()->gradedEssay(
                awardedPoints: 9.0,
                maxPoints: 10.0,
                graderId: $instructor->id,
                feedback: 'Clear explanation of greedy invariant violation on negative edges and accurate Big-O bounds.'
            )->create([
                'attempt_id' => $gradedAttempt->id,
                'question_id' => $essayQuestion1->id,
                'step_number' => 5,
                'item_difficulty' => $essayQuestion1->difficulty,
            ]);
        }

        // 4. Seed ExamStudentAccommodation records via factory (including demo student)
        if (ExamStudentAccommodation::query()->count() === 0) {
            ExamStudentAccommodation::factory()->extendedTime(1.5, 10)->withCustomDeadline(14)->create([
                'exam_id' => $algoExam->id,
                'user_id' => $student->id,
                'granted_by' => $instructor->id,
                'extra_attempts' => 2,
                'notes' => 'Approved 1.5x extended time (+10 min) and 2 extra attempts for accessibility accommodation.',
            ]);

            $otherStudents = User::where('role', 'student')
                ->where('id', '!=', $student->id)
                ->take(4)
                ->get();

            foreach ($otherStudents as $idx => $other) {
                $targetEx = $idx % 2 === 0 ? $backendExam : $randomPoolExam;
                ExamStudentAccommodation::factory()->create([
                    'exam_id' => $targetEx->id,
                    'user_id' => $other->id,
                    'granted_by' => $instructor->id,
                ]);
            }
        }

        // 5. Seed a clear miscalibrated item with rich distractor distribution for DiagnosticsTab testing
        $miscalQuestion = Question::where('exam_id', $algoExam->id)
            ->where('question_type', 'mcq')
            ->orderByDesc('difficulty')
            ->first();

        if ($miscalQuestion && $miscalQuestion->attemptAnswers()->count() < 8) {
            $diagStudents = User::where('role', 'student')->take(8)->get();
            foreach ($diagStudents as $dIdx => $dStudent) {
                $diagAttempt = ExamAttempt::factory()->create([
                    'exam_id' => $algoExam->id,
                    'user_id' => $dStudent->id,
                    'status' => 'completed',
                    'is_practice' => false,
                    'current_theta' => round(-0.8 + ($dIdx * 0.35), 2),
                ]);

                // Make 7 of 8 answer correctly on a high-difficulty item (b=+2.2 -> expected ~15%, empirical ~87.5%)
                // and leave option 'd' at 0% to showcase non-functioning distractor detection!
                $isOk = $dIdx !== 0;
                $wrongKey = $miscalQuestion->correct_option === 'a' ? 'b' : 'a';

                AttemptAnswer::factory()->create([
                    'attempt_id' => $diagAttempt->id,
                    'question_id' => $miscalQuestion->id,
                    'step_number' => 1,
                    'selected_option' => $isOk ? $miscalQuestion->correct_option : $wrongKey,
                    'is_correct' => $isOk,
                    'grading_status' => 'auto',
                    'item_difficulty' => $miscalQuestion->difficulty,
                ]);
            }
            $miscalQuestion->update(['exposure_count' => max((int) $miscalQuestion->exposure_count, 16)]);
        }

        // 6. Seed AI Study Summary on demo student's Distributed Systems attempt (leaving Algorithms attempt ready for live generation)
        $distStudentAttempt = ExamAttempt::where('user_id', $student->id)
            ->where('exam_id', $distExam->id)
            ->where('status', '!=', 'in_progress')
            ->first();

        if ($distStudentAttempt && $distStudentAttempt->ai_summary === null) {
            $distStudentAttempt->update([
                'ai_summary' => [
                    'headline' => 'Solid distributed-systems foundation with clear growth opportunity in consensus edge cases.',
                    'summary' => 'You demonstrated strong intuition across CAP theorem, consistent hashing, and cryptographic authentication while dropping accuracy on high-difficulty quorum and fencing-token scenarios.',
                    'strengths' => [
                        'Strong accuracy on Web Security & OAuth2 PKCE items',
                        'Steady pacing across adaptive transitions',
                    ],
                    'focus_areas' => [
                        'Distributed leases & monotonic fencing tokens',
                        'Quorum overlap and sloppy-quorum edge cases',
                    ],
                    'recommendations' => [
                        'Review missed items inside the Student Hub Mistake Bank.',
                        'Trace Raft majority quorum failure bounds on 3, 5, and 7-node clusters.',
                        'Practice an advanced adaptive run focusing on b > +1.25 items.',
                    ],
                    'provider' => 'local_psychometric_coach',
                ],
                'ai_summary_generated_at' => now()->subDay(),
            ]);
        }

        // ------------------------------------------------------------------
        // SECTION 3 (ADMIN PORTAL) SEEDED DATA
        // ------------------------------------------------------------------
        $moderatorAdmin = User::updateOrCreate(
            ['email' => 'moderator@exams.test'],
            [
                'name' => 'Samira Haddad',
                'password' => Hash::make('password'),
                'role' => 'admin',
                'admin_subrole' => 'content_moderator',
                'headline' => 'Academic Content & Question Bank Moderator',
                'email_verified_at' => now(),
                'is_active' => true,
            ]
        );

        $siteSettings = SiteSetting::current();
        $siteSettings->update([
            'ai_enabled' => $siteSettings->ai_enabled ?? true,
            'ai_model' => $siteSettings->ai_model ?: 'gemini-2.5-flash',
            'ai_daily_quota' => $siteSettings->ai_daily_quota ?? 30,
            'ai_monthly_quota' => $siteSettings->ai_monthly_quota ?? 300,
            'certificate_signer_name' => $siteSettings->certificate_signer_name ?: 'Academic Examination Board',
            'certificate_signer_title' => $siteSettings->certificate_signer_title ?: 'Director of Assessment',
            'privacy_en' => $siteSettings->privacy_en ?: SiteSetting::defaultPrivacyEn(),
            'privacy_ar' => $siteSettings->privacy_ar ?: SiteSetting::defaultPrivacyAr(),
            'terms_en' => $siteSettings->terms_en ?: SiteSetting::defaultTermsEn(),
            'terms_ar' => $siteSettings->terms_ar ?: SiteSetting::defaultTermsAr(),
            'faq_json' => is_array($siteSettings->faq_json) && count($siteSettings->faq_json) > 0
                ? $siteSettings->faq_json
                : SiteSetting::defaultFaqs(),
        ]);

        // Ensure previously shared questions are approved, plus seed pending/rejected bank submissions
        Question::query()
            ->where('is_shared', true)
            ->where('shared_status', 'none')
            ->update([
                'shared_status' => 'approved',
                'shared_reviewed_by' => $admin->id,
                'shared_reviewed_at' => now(),
            ]);

        if (Question::query()->where('is_shared', true)->where('shared_status', 'pending')->count() === 0) {
            Question::factory()->create([
                'exam_id' => $algoExam->id,
                'topic_id' => $algoExam->topic_id,
                'question_type' => 'mcq',
                'stem' => 'Which amortized time complexity does Tarjan strongly connected components algorithm achieve on a graph with V vertices and E edges?',
                'is_shared' => true,
                'shared_status' => 'pending',
                'difficulty' => 0.45,
            ]);
            Question::factory()->create([
                'exam_id' => $distExam->id,
                'topic_id' => $distExam->topic_id,
                'question_type' => 'mcq',
                'stem' => 'Why do Raft followers reset their election timer only upon receiving valid AppendEntries RPCs or granting votes?',
                'is_shared' => true,
                'shared_status' => 'pending',
                'difficulty' => 0.85,
            ]);
            Question::factory()->create([
                'exam_id' => $algoExam->id,
                'topic_id' => $algoExam->topic_id,
                'question_type' => 'true_false',
                'stem' => 'Ambiguous item submitted earlier for shared bank review.',
                'is_shared' => true,
                'shared_status' => 'rejected',
                'shared_reviewed_by' => $moderatorAdmin->id,
                'shared_reviewed_at' => now()->subDay(),
                'shared_rejection_reason' => 'Please clarify input constraints and add an explanation before sharing bank-wide.',
                'difficulty' => 0.1,
            ]);
        }

        // Seed AI Usage Logs for AI Governance tab
        if (AiUsageLog::query()->count() < 8) {
            AiUsageLog::factory()->count(8)->create([
                'user_id' => $instructor->id,
                'exam_id' => $algoExam->id,
            ]);
            AiUsageLog::factory()->count(3)->create([
                'user_id' => $student->id,
                'exam_id' => $distExam->id,
                'context' => 'study_summary',
            ]);
        }

        // Seed Login History entries for Admin & Account security telemetry
        if (LoginHistory::query()->count() < 8) {
            foreach ([$admin, $instructor, $student] as $u) {
                LoginHistory::factory()->create([
                    'user_id' => $u->id,
                    'email' => $u->email,
                    'status' => 'success',
                    'ip_address' => '127.0.0.1',
                ]);
            }
            LoginHistory::factory()->count(5)->create([
                'user_id' => $student->id,
                'email' => $student->email,
            ]);
        }

        // Seed SoftDeleted Recycle Bin sample items (idempotent)
        if (User::onlyTrashed()->count() === 0) {
            $trashedUser = User::factory()->student()->create([
                'name' => 'Tariq Mansour (Archived)',
                'email' => 'archived.student@exams.test',
            ]);
            $trashedUser->delete();
        }
        if (Exam::onlyTrashed()->count() === 0) {
            $trashedExam = Exam::factory()->create([
                'creator_id' => $instructor->id,
                'topic_id' => $algoExam->topic_id,
                'title' => 'Legacy Warmup Quiz (Trashed Draft)',
                'status' => 'draft',
            ]);
            $trashedExam->delete();
        }
        if (Question::onlyTrashed()->count() === 0) {
            $trashedQ = Question::factory()->create([
                'exam_id' => $algoExam->id,
                'topic_id' => $algoExam->topic_id,
                'stem' => 'Outdated syllabus sample question (in Recycle Bin).',
            ]);
            $trashedQ->delete();
        }
        if (Group::onlyTrashed()->count() === 0) {
            $trashedGroup = Group::factory()->create([
                'teacher_id' => $instructor->id,
                'name' => 'Spring 2025 Archived Cohort',
                'code' => 'SPR25-OLD',
            ]);
            $trashedGroup->delete();
        }

        // ------------------------------------------------------------------
        // SUBSCRIPTION TIERS & FEATURE CATALOG SEEDED DATA
        // ------------------------------------------------------------------
        $seededTiers = collect([
            [
                'slug' => 'free-starter',
                'name_en' => 'Free Starter',
                'name_ar' => 'الباقة المجانية',
                'description_en' => 'Essential adaptive testing tools to get started with public exams and core analytics.',
                'description_ar' => 'الأدوات الأساسية للاختبارات التكيفية للبدء بإنشاء الاختبارات العامة والمتابعة الأولية.',
                'audience' => 'all',
                'price_monthly' => 0.00,
                'price_yearly' => 0.00,
                'currency' => 'USD',
                'badge_color' => '#64748b',
                'is_pro' => false,
                'is_featured' => false,
                'is_default' => true,
                'is_active' => true,
                'sort_order' => 1,
            ],
            [
                'slug' => 'student-pro',
                'name_en' => 'Student Pro',
                'name_ar' => 'احترافي للطلاب',
                'description_en' => 'Unlimited adaptive practice drills, AI study plans, full Mistake Bank mastery, and verifiable certificates.',
                'description_ar' => 'تدريبات تكيفية غير محدودة، خطط دراسية بالذكاء الاصطناعي، بنك الأخطاء الكامل، وشهادات موثقة.',
                'audience' => 'student',
                'price_monthly' => 9.00,
                'price_yearly' => 84.00,
                'currency' => 'USD',
                'badge_color' => '#0891b2',
                'is_pro' => true,
                'is_featured' => false,
                'is_default' => false,
                'is_active' => true,
                'sort_order' => 2,
            ],
            [
                'slug' => 'teacher-pro',
                'name_en' => 'Teacher Pro',
                'name_ar' => 'احترافي للمعلمين',
                'description_en' => 'Full AI authoring & essay grading, anti-cheat proctoring, 3PL IRT blueprinting, collaborators, and exports.',
                'description_ar' => 'توليد وتصحيح بالذكاء الاصطناعي، مراقبة ذكية ضد الغش، تخطيط 3PL IRT، تعاون المعلمين، وتصدير شامل.',
                'audience' => 'teacher',
                'price_monthly' => 24.00,
                'price_yearly' => 228.00,
                'currency' => 'USD',
                'badge_color' => '#4f46e5',
                'is_pro' => true,
                'is_featured' => true,
                'is_default' => false,
                'is_active' => true,
                'sort_order' => 3,
            ],
            [
                'slug' => 'institution-enterprise',
                'name_en' => 'Institution',
                'name_ar' => 'المؤسسات والأكاديميات',
                'description_en' => 'Unlimited multi-instructor workspace with custom white-label branding, accommodations, and priority AI models.',
                'description_ar' => 'بيئة متكاملة للمدارس والأكاديميات مع تخصيص الهوية البصرية والشهادات ومعدلات ذكاء اصطناعي مفتوحة.',
                'audience' => 'all',
                'price_monthly' => 79.00,
                'price_yearly' => 790.00,
                'currency' => 'USD',
                'badge_color' => '#7c3aed',
                'is_pro' => true,
                'is_featured' => false,
                'is_default' => false,
                'is_active' => true,
                'sort_order' => 4,
            ],
        ])->mapWithKeys(fn (array $tier): array => [
            $tier['slug'] => SubscriptionTier::updateOrCreate(['slug' => $tier['slug']], $tier),
        ]);

        $seededFeatures = collect([
            [
                'key' => 'ai_question_generation',
                'name_en' => 'AI Question Generator (Gemini)',
                'name_ar' => 'توليد الأسئلة بالذكاء الاصطناعي',
                'description_en' => 'Generate calibrated IRT questions automatically from topics or prompts.',
                'description_ar' => 'إنشاء أسئلة معايرة وفق IRT تلقائياً من المواضيع أو الأوامر النصية.',
                'category' => 'ai',
                'value_type' => 'boolean',
                'is_pro_only' => false,
                'sort_order' => 1,
            ],
            [
                'key' => 'ai_document_extraction',
                'name_en' => 'PDF & DOCX Lesson-to-Exam AI Extraction',
                'name_ar' => 'استخراج الأسئلة من ملفات PDF و DOCX',
                'description_en' => 'Upload lesson PDFs or Word documents to automatically synthesize calibrated exam items.',
                'description_ar' => 'رفع ملفات الدروس بصيغة PDF أو DOCX لتحويلها تلقائياً إلى أسئلة اختبارية.',
                'category' => 'ai',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 2,
            ],
            [
                'key' => 'ai_essay_grading',
                'name_en' => 'AI-Assisted Essay Grading',
                'name_ar' => 'التصحيح المساعد للمقالات بالذكاء الاصطناعي',
                'description_en' => 'Receive rubric-aligned score suggestions and constructive feedback for essay responses.',
                'description_ar' => 'اقتراحات درجات وملاحظات فورية للإجابات المقالية وفق معايير التصحيح.',
                'category' => 'ai',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 3,
            ],
            [
                'key' => 'ai_study_summary',
                'name_en' => 'AI Personalized Post-Exam Study Plan',
                'name_ar' => 'خطة دراسية ذكية بعد الاختبار',
                'description_en' => 'Generate an AI diagnostic coaching report with strengths, focus areas, and action steps.',
                'description_ar' => 'توليد تقرير تشخيصي ذكي بنقاط القوة والضعف وخطوات المراجعة الموصى بها.',
                'category' => 'ai',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 4,
            ],
            [
                'key' => 'ai_exam_translator',
                'name_en' => 'One-Click Bilingual Exam Translator (AR / EN)',
                'name_ar' => 'ترجمة الاختبارات الفورية (عربي / إنجليزي)',
                'description_en' => 'Translate complete exams, options, hints, and explanations between Arabic and English.',
                'description_ar' => 'ترجمة الاختبارات بالكامل مع الخيارات والتلميحات والتفسيرات بين العربية والإنجليزية.',
                'category' => 'ai',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 5,
            ],
            [
                'key' => 'proctoring_lockdown',
                'name_en' => 'Anti-Cheat Browser Proctoring',
                'name_ar' => 'المراقبة الذكية ومنع الغش',
                'description_en' => 'Fullscreen enforcement, tab-switch & DevTools violation logging, and auto-termination.',
                'description_ar' => 'فرض وضع ملء الشاشة، رصد تبديل النوافذ والنسخ، والإنهاء التلقائي عند تجاوز المخالفات.',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 6,
            ],
            [
                'key' => 'live_monitor_controls',
                'name_en' => 'Live Session Monitor & Remote Controls',
                'name_ar' => 'المراقبة المباشرة والتحكم بالجلسات',
                'description_en' => 'Track live candidate heartbeats, extend time, unlock sessions, or terminate remotely.',
                'description_ar' => 'متابعة الطلاب مباشرة مع صلاحية تمديد الوقت وفك قفل الجلسة والإنهاء الفوري.',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 7,
            ],
            [
                'key' => 'access_pins_delayed_results',
                'name_en' => 'Exam Access PINs & Delayed Result Release',
                'name_ar' => 'رموز الدخول السرية وإخفاء النتائج حتى الإغلاق',
                'description_en' => 'Protect exams with PIN codes and hold scores/answers until the exam window closes.',
                'description_ar' => 'حماية الاختبارات برمز دخول خاص وتأجيل إظهار الدرجات حتى انتهاء فترة الاختبار.',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 8,
            ],
            [
                'key' => 'student_accommodations',
                'name_en' => 'Per-Student Exam Accommodations',
                'name_ar' => 'استثناءات وتسهيلات فردية للطلاب',
                'description_en' => 'Grant individualized time multipliers, extra minutes, extra attempts, and custom deadlines.',
                'description_ar' => 'منح مضاعفات وقت إضافية ومحاولات إضافية ومواعيد إغلاق مخصصة لكل طالب.',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 9,
            ],
            [
                'key' => 'irt_3pl_blueprinting',
                'name_en' => '3PL IRT, Content Blueprinting & Exposure Control',
                'name_ar' => 'نموذج 3PL ومخطط المحتوى والتحكم بالظهور',
                'description_en' => 'Configure topic quotas/weights and Randomesque Top-K item exposure control.',
                'description_ar' => 'تحديد أوزان وحصص المحاور والتحكم العشوائي بظهور الأسئلة Randomesque Top-K.',
                'category' => 'psychometrics',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 10,
            ],
            [
                'key' => 'diagnostics_auto_calibration',
                'name_en' => 'TIF Curves, Point-Biserial & Auto-Calibration',
                'name_ar' => 'منحنيات المعلومات والمعايرة الإحصائية التلقائية',
                'description_en' => 'Inspect Test Information Function curves, item quality alerts, and one-click bulk calibration.',
                'description_ar' => 'تحليل منحنى معلومات الاختبار ومؤشر التمييز والمعايرة الجماعية التلقائية للأسئلة.',
                'category' => 'psychometrics',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 11,
            ],
            [
                'key' => 'exam_simulator_preview',
                'name_en' => 'Interactive Adaptive Exam Simulator',
                'name_ar' => 'محاكي الاختبار التكيفي التفاعلي',
                'description_en' => 'Test adaptive item selection paths and theta shifts before publishing to students.',
                'description_ar' => 'تجربة مسار اختيار الأسئلة وتغير قيمة ثيتا قبل نشر الاختبار للطلاب.',
                'category' => 'psychometrics',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 12,
            ],
            [
                'key' => 'rich_question_types',
                'name_en' => 'Rich Question Types (Essay, Audio, Ordering, Matching)',
                'name_ar' => 'أنماط الأسئلة المتقدمة (مقالي، صوتي، ترتيب، مطابقة)',
                'description_en' => 'Author essays, audio clips, code snippets, numeric tolerance, ordering, and matching questions.',
                'description_ar' => 'إنشاء أسئلة مقالية ومقاطع صوتية وأكواد برمجية ورقمية وترتيب ومطابقة.',
                'category' => 'authoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 13,
            ],
            [
                'key' => 'exam_group_collaborators',
                'name_en' => 'Co-Authoring & Group Collaborators',
                'name_ar' => 'التأليف التعاوني ومشاركة المجموعات',
                'description_en' => 'Invite co-teachers and teaching assistants to collaborate on exams and student groups.',
                'description_ar' => 'دعوة معلمين مساعدين للتعاون في إعداد الاختبارات وإدارة المجموعات.',
                'category' => 'authoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 14,
            ],
            [
                'key' => 'bulk_import_export_printable',
                'name_en' => 'Bulk CSV Import/Export & Printable Exam Sheets',
                'name_ar' => 'الاستيراد والتصدير الجماعي والنماذج القابلة للطباعة',
                'description_en' => 'Import students/questions via CSV, export results & JSON backups, and print answer keys.',
                'description_ar' => 'استيراد الطلاب والأسئلة بملفات CSV وتصدير النتائج والنسخ الاحتياطية وطباعة النماذج.',
                'category' => 'authoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 15,
            ],
            [
                'key' => 'private_exam_visibility',
                'name_en' => 'Private Groups-Only & Unlisted Exams',
                'name_ar' => 'الاختبارات الخاصة بالمجموعات وغير المدرجة',
                'description_en' => 'Restrict exam access exclusively to assigned groups or private invite links.',
                'description_ar' => 'قصر الوصول للاختبار على المجموعات المكلفة فقط أو عبر روابط دعوة خاصة.',
                'category' => 'authoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 16,
            ],
            [
                'key' => 'verified_certificates',
                'name_en' => 'QR-Verifiable Completion Certificates',
                'name_ar' => 'شهادات إتمام موثقة برمز QR',
                'description_en' => 'Issue tamper-evident digital certificates verifiable on the public verification portal.',
                'description_ar' => 'إصدار شهادات رقمية موثقة قابلة للتحقق الفوري عبر بوابة التحقق العامة.',
                'category' => 'branding',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 17,
            ],
            [
                'key' => 'custom_branding',
                'name_en' => 'Custom Branding & White-Label Certificates',
                'name_ar' => 'تخصيص الهوية البصرية والشهادات الخاصة',
                'description_en' => 'Display your academy logo, custom certificate signature, and branded PDF reports.',
                'description_ar' => 'عرض شعار الأكاديمية وتوقيع الشهادات الخاص وتقارير PDF بهويتك.',
                'category' => 'branding',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 18,
            ],
            [
                'key' => 'enhanced_proctoring',
                'name_en' => 'Webcam Snapshots, IP/Device Drift & Risk Score',
                'name_ar' => 'لقطات الكاميرا ورصد تغير الجهاز ومؤشر المخاطر',
                'description_en' => 'Periodic webcam monitoring, IP/User-Agent drift alerts, and attempt integrity risk scoring.',
                'description_ar' => 'التقاط دوري لصورة الكاميرا ورصد تغير الجهاز والاتصال وحساب مؤشر مخاطر النزاهة.',
                'category' => 'proctoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 19,
            ],
            [
                'key' => 'ai_item_doctor',
                'name_en' => 'AI Item Quality Doctor & Distractor Repair',
                'name_ar' => 'طبيب جودة الأسئلة الذكي وتحسين المشتتات',
                'description_en' => 'Diagnose low discrimination/non-functioning distractors and apply AI-rewritten improvements.',
                'description_ar' => 'تشخيص ضعف التمييز والمشتتات الخاملة واقتراح صياغة محسنة بالذكاء الاصطناعي.',
                'category' => 'ai',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 20,
            ],
            [
                'key' => 'cohort_analytics_pdf',
                'name_en' => 'Cohort Learning-Gain (Δθ) & Branded PDF Cards',
                'name_ar' => 'تقارير مكاسب التعلم Δθ وبطاقات PDF الاحترافية',
                'description_en' => 'Pre/post ability gain tracking, rapid-guessing anomaly detection, and white-label cohort reports.',
                'description_ar' => 'تتبع تحسن القدرة بين الاختبارات ورصد التخمين السريع وتقارير المجموعات المطبوعة.',
                'category' => 'psychometrics',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 21,
            ],
            [
                'key' => 'paid_exam_vouchers',
                'name_en' => 'Paid Exam Access & One-Time Vouchers',
                'name_ar' => 'الاختبارات المدفوعة وقسائم الدخول لمرة واحدة',
                'description_en' => 'Set exam pricing, generate batch voucher codes, track redemptions, and export voucher lists.',
                'description_ar' => 'تسعير الاختبارات وتوليد أكواد القسائم وتتبع استردادها وتصديرها بصيغة CSV.',
                'category' => 'authoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 22,
            ],
            [
                'key' => 'webhooks_api',
                'name_en' => 'LMS Webhooks, Reminders & REST API Keys',
                'name_ar' => 'ربط Webhooks التلقائي وتذكيرات المواعيد ومفاتيح API',
                'description_en' => 'HMAC-signed LMS webhooks, automated 48h/24h/2h exam reminders, Moodle/QTI XML, and API keys.',
                'description_ar' => 'إشعارات Webhook موقعة وتذكيرات الإغلاق التلقائية واستيراد Moodle/QTI XML ومفاتيح API.',
                'category' => 'authoring',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 23,
            ],
            [
                'key' => 'unlimited_practice_mistake_bank',
                'name_en' => 'Unlimited Practice Mode & Full Mistake Bank',
                'name_ar' => 'تدريب تكيفي غير محدود وبنك الأخطاء الكامل',
                'description_en' => 'Unlimited weak-topic adaptive drills, smart hints, mistake mastery tracking, and study notes.',
                'description_ar' => 'جلسات تدريب غير محدودة تركز على نقاط الضعف مع التلميحات وتتبع إتقان الأخطاء والملاحظات.',
                'category' => 'student',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 24,
            ],
            [
                'key' => 'ai_socratic_tutor',
                'name_en' => 'AI Socratic Step-by-Step Mistake Tutor',
                'name_ar' => 'المعلّم السقراطي الذكي لشرح الأخطاء',
                'description_en' => 'Request AI step-by-step coaching and misconception analysis directly on missed items.',
                'description_ar' => 'توجيه خطوة بخطوة وتحليل المفاهيم الخاطئة بالذكاء الاصطناعي لكل سؤال تم الإخفاق فيه.',
                'category' => 'student',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 25,
            ],
            [
                'key' => 'spaced_repetition_drills',
                'name_en' => 'SM-2 Spaced Repetition Queue & Recall Scheduling',
                'name_ar' => 'التكرار المتباعد SM-2 وجدولة المراجعة',
                'description_en' => 'Schedule optimal mistake reviews using SM-2 intervals (Again/Hard/Good/Easy) and due queues.',
                'description_ar' => 'جدولة مراجعات الأخطاء تلقائياً وفق خوارزمية SM-2 لترسيخ الفهم طويل المدى.',
                'category' => 'student',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 26,
            ],
            [
                'key' => 'student_study_planner',
                'name_en' => 'Target θ Readiness Simulator & AI Weekly Study Roadmap',
                'name_ar' => 'محاكي الجاهزية وخطة الدراسة الأسبوعية الذكية',
                'description_en' => 'Simulate target ability θ gaps, set study goals, and generate personalized weekly AI roadmaps.',
                'description_ar' => 'محاكاة الفجوة للوصول للقدرة المستهدفة θ وإنشاء جداول أسبوعية ذكية للتحضير.',
                'category' => 'student',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 27,
            ],
            [
                'key' => 'student_peer_benchmarks',
                'name_en' => 'Cohort Percentile Benchmarks & Transcript PDF',
                'name_ar' => 'الترتيب المئيني بين الأقران والسجل الأكاديمي PDF',
                'description_en' => 'Compare your calibrated θ percentile against peers and export printable official transcripts.',
                'description_ar' => 'مقارنة قدرتك المئينية مقارنة بالأقران وتصدير سجل أكاديمي رسمي قابل للطباعة.',
                'category' => 'student',
                'value_type' => 'boolean',
                'is_pro_only' => true,
                'sort_order' => 28,
            ],
            [
                'key' => 'max_published_exams',
                'name_en' => 'Max Active Published Exams',
                'name_ar' => 'الحد الأقصى للاختبارات المنشورة',
                'description_en' => 'Maximum number of simultaneously published exams (leave blank for Unlimited).',
                'description_ar' => 'الحد الأقصى لعدد الاختبارات المنشورة في وقت واحد (اتركه فارغاً لعدد غير محدود).',
                'category' => 'limits',
                'value_type' => 'limit',
                'is_pro_only' => false,
                'sort_order' => 29,
            ],
            [
                'key' => 'ai_monthly_quota',
                'name_en' => 'Monthly AI Requests Quota',
                'name_ar' => 'حصة طلبات الذكاء الاصطناعي الشهرية',
                'description_en' => 'Number of AI generation, grading, or study plan calls allowed per month.',
                'description_ar' => 'عدد طلبات التوليد والتصحيح والخطط الدراسية بالذكاء الاصطناعي شهرياً.',
                'category' => 'limits',
                'value_type' => 'limit',
                'is_pro_only' => false,
                'sort_order' => 30,
            ],
            [
                'key' => 'max_managed_students',
                'name_en' => 'Max Managed Students',
                'name_ar' => 'الحد الأقصى للطلاب المدارين',
                'description_en' => 'Maximum student seats managed across your groups (blank = Unlimited).',
                'description_ar' => 'أقصى عدد للطلاب ضمن مجموعات المعلم (فارغ = غير محدود).',
                'category' => 'limits',
                'value_type' => 'limit',
                'is_pro_only' => false,
                'sort_order' => 31,
            ],
        ])->mapWithKeys(fn (array $feat): array => [
            $feat['key'] => SubscriptionFeature::updateOrCreate(['key' => $feat['key']], [
                ...$feat,
                'is_active' => true,
            ]),
        ]);

        // Map realistic feature entitlements across all 4 tiers
        $tierMatrix = [
            'free-starter' => [
                'ai_question_generation' => ['enabled' => true, 'limit' => null],
                'max_published_exams' => ['enabled' => true, 'limit' => 3],
                'ai_monthly_quota' => ['enabled' => true, 'limit' => 5],
                'max_managed_students' => ['enabled' => true, 'limit' => 30],
            ],
            'student-pro' => [
                'ai_study_summary' => ['enabled' => true, 'limit' => null],
                'ai_socratic_tutor' => ['enabled' => true, 'limit' => null],
                'spaced_repetition_drills' => ['enabled' => true, 'limit' => null],
                'student_study_planner' => ['enabled' => true, 'limit' => null],
                'student_peer_benchmarks' => ['enabled' => true, 'limit' => null],
                'verified_certificates' => ['enabled' => true, 'limit' => null],
                'unlimited_practice_mistake_bank' => ['enabled' => true, 'limit' => null],
                'ai_monthly_quota' => ['enabled' => true, 'limit' => 150],
            ],
            'teacher-pro' => [
                'ai_question_generation' => ['enabled' => true, 'limit' => null],
                'ai_document_extraction' => ['enabled' => true, 'limit' => null],
                'ai_essay_grading' => ['enabled' => true, 'limit' => null],
                'ai_study_summary' => ['enabled' => true, 'limit' => null],
                'ai_exam_translator' => ['enabled' => true, 'limit' => null],
                'proctoring_lockdown' => ['enabled' => true, 'limit' => null],
                'live_monitor_controls' => ['enabled' => true, 'limit' => null],
                'access_pins_delayed_results' => ['enabled' => true, 'limit' => null],
                'student_accommodations' => ['enabled' => true, 'limit' => null],
                'irt_3pl_blueprinting' => ['enabled' => true, 'limit' => null],
                'diagnostics_auto_calibration' => ['enabled' => true, 'limit' => null],
                'exam_simulator_preview' => ['enabled' => true, 'limit' => null],
                'rich_question_types' => ['enabled' => true, 'limit' => null],
                'exam_group_collaborators' => ['enabled' => true, 'limit' => null],
                'bulk_import_export_printable' => ['enabled' => true, 'limit' => null],
                'private_exam_visibility' => ['enabled' => true, 'limit' => null],
                'verified_certificates' => ['enabled' => true, 'limit' => null],
                'custom_branding' => ['enabled' => true, 'limit' => null],
                'enhanced_proctoring' => ['enabled' => true, 'limit' => null],
                'ai_item_doctor' => ['enabled' => true, 'limit' => null],
                'cohort_analytics_pdf' => ['enabled' => true, 'limit' => null],
                'paid_exam_vouchers' => ['enabled' => true, 'limit' => null],
                'webhooks_api' => ['enabled' => true, 'limit' => null],
                'unlimited_practice_mistake_bank' => ['enabled' => true, 'limit' => null],
                'ai_socratic_tutor' => ['enabled' => true, 'limit' => null],
                'spaced_repetition_drills' => ['enabled' => true, 'limit' => null],
                'student_study_planner' => ['enabled' => true, 'limit' => null],
                'student_peer_benchmarks' => ['enabled' => true, 'limit' => null],
                'max_published_exams' => ['enabled' => true, 'limit' => null],
                'ai_monthly_quota' => ['enabled' => true, 'limit' => 500],
                'max_managed_students' => ['enabled' => true, 'limit' => 500],
            ],
            'institution-enterprise' => [
                'ai_question_generation' => ['enabled' => true, 'limit' => null],
                'ai_document_extraction' => ['enabled' => true, 'limit' => null],
                'ai_essay_grading' => ['enabled' => true, 'limit' => null],
                'ai_study_summary' => ['enabled' => true, 'limit' => null],
                'ai_exam_translator' => ['enabled' => true, 'limit' => null],
                'proctoring_lockdown' => ['enabled' => true, 'limit' => null],
                'live_monitor_controls' => ['enabled' => true, 'limit' => null],
                'access_pins_delayed_results' => ['enabled' => true, 'limit' => null],
                'student_accommodations' => ['enabled' => true, 'limit' => null],
                'irt_3pl_blueprinting' => ['enabled' => true, 'limit' => null],
                'diagnostics_auto_calibration' => ['enabled' => true, 'limit' => null],
                'exam_simulator_preview' => ['enabled' => true, 'limit' => null],
                'rich_question_types' => ['enabled' => true, 'limit' => null],
                'exam_group_collaborators' => ['enabled' => true, 'limit' => null],
                'bulk_import_export_printable' => ['enabled' => true, 'limit' => null],
                'private_exam_visibility' => ['enabled' => true, 'limit' => null],
                'verified_certificates' => ['enabled' => true, 'limit' => null],
                'custom_branding' => ['enabled' => true, 'limit' => null],
                'enhanced_proctoring' => ['enabled' => true, 'limit' => null],
                'ai_item_doctor' => ['enabled' => true, 'limit' => null],
                'cohort_analytics_pdf' => ['enabled' => true, 'limit' => null],
                'paid_exam_vouchers' => ['enabled' => true, 'limit' => null],
                'webhooks_api' => ['enabled' => true, 'limit' => null],
                'unlimited_practice_mistake_bank' => ['enabled' => true, 'limit' => null],
                'ai_socratic_tutor' => ['enabled' => true, 'limit' => null],
                'spaced_repetition_drills' => ['enabled' => true, 'limit' => null],
                'student_study_planner' => ['enabled' => true, 'limit' => null],
                'student_peer_benchmarks' => ['enabled' => true, 'limit' => null],
                'max_published_exams' => ['enabled' => true, 'limit' => null],
                'ai_monthly_quota' => ['enabled' => true, 'limit' => null],
                'max_managed_students' => ['enabled' => true, 'limit' => null],
            ],
        ];

        foreach ($tierMatrix as $tierSlug => $entries) {
            $tierModel = $seededTiers->get($tierSlug);
            if (! $tierModel) {
                continue;
            }
            foreach ($entries as $featureKey => $cfg) {
                $featureModel = $seededFeatures->get($featureKey);
                if (! $featureModel) {
                    continue;
                }
                SubscriptionTierFeature::updateOrCreate(
                    [
                        'subscription_tier_id' => $tierModel->id,
                        'subscription_feature_id' => $featureModel->id,
                    ],
                    [
                        'is_enabled' => $cfg['enabled'],
                        'limit_value' => $cfg['limit'],
                    ]
                );
            }
        }

        // Assign Teacher Pro tier to the primary demo instructor so Pro Teacher & Academy features are showcased
        $teacherProTier = $seededTiers->get('teacher-pro');
        $freeStarterTier = $seededTiers->get('free-starter');
        if ($teacherProTier) {
            $instructor->update([
                'subscription_tier_id' => $teacherProTier->id,
                'subscription_expires_at' => now()->addYear(),
            ]);
        }
        if ($freeStarterTier && ! $student->subscription_tier_id) {
            $student->update(['subscription_tier_id' => $freeStarterTier->id]);
        }

        if ($teacherProTier) {
            SubscriptionPayment::updateOrCreate(
                ['merchant_order_id' => 'SUB-DEMO-TEACHER-PRO-1'],
                [
                    'user_id' => $instructor->id,
                    'subscription_tier_id' => $teacherProTier->id,
                    'billing_cycle' => 'yearly',
                    'amount_cents' => 1140000,
                    'currency' => 'EGP',
                    'status' => 'paid',
                    'provider' => 'paymob',
                    'paymob_order_id' => '219485712',
                    'paymob_transaction_id' => '319485999',
                    'paid_at' => now()->subDays(12),
                ]
            );
        }

        if (SubscriptionPayment::query()->count() < 6) {
            $extraTier = $seededTiers->get('student-pro') ?? $teacherProTier;
            if ($extraTier) {
                SubscriptionPayment::factory()
                    ->count(3)
                    ->for($student, 'user')
                    ->for($extraTier, 'tier')
                    ->create();
                SubscriptionPayment::factory()
                    ->failed()
                    ->count(2)
                    ->for($student, 'user')
                    ->for($extraTier, 'tier')
                    ->create();
            }
        }

        // Ensure sample public assets exist for seeded TeacherBranding and AttemptProctorSnapshot records
        Storage::disk('public')->put(
            'teacher-branding/demo-logo.svg',
            '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40"><rect width="120" height="40" rx="8" fill="#0f766e"/><text x="60" y="25" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">ROSTOVA</text></svg>'
        );
        Storage::disk('public')->put(
            'teacher-branding/demo-signature.svg',
            '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="44" viewBox="0 0 160 44"><path d="M12 32 Q 38 10, 58 28 T 105 22 T 148 18" fill="none" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round"/></svg>'
        );
        $samplePngBinary = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAADklEQVR42mNk+M+ABzAcAIkNAQq3bCAAAAAASUVORK5CYII='
        );
        if (is_string($samplePngBinary)) {
            Storage::disk('public')->put('proctor-snapshots/sample-frame.png', $samplePngBinary);
        }

        TeacherBranding::updateOrCreate(
            ['user_id' => $instructor->id],
            [
                'academy_name' => 'Rostova Psychometrics Academy',
                'academy_tagline' => 'Adaptive Engineering & IRT Assessment Center',
                'brand_color' => '#0f766e',
                'logo_path' => 'teacher-branding/demo-logo.svg',
                'certificate_signature_path' => 'teacher-branding/demo-signature.svg',
                'certificate_signer_name' => 'Dr. Elena Rostova',
                'certificate_signer_title' => 'Director of Psychometric Assessment',
                'report_footer_note' => 'Issued by Rostova Psychometrics Academy — Authenticated Adaptive Record',
                'show_platform_branding' => true,
            ]
        );
        if (TeacherBranding::query()->count() < 3) {
            TeacherBranding::factory()->count(3 - TeacherBranding::query()->count())->create();
        }

        $paidProExam = Exam::updateOrCreate(
            ['slug' => 'pro-certification-mock'],
            [
                'topic_id' => $topics->first()?->id,
                'creator_id' => $instructor->id,
                'title' => 'Pro Engineering Certification Mock (Voucher & Webcam)',
                'description' => 'Full institutional Pro assessment featuring paid voucher access, webcam proctoring, and automated reminders.',
                'status' => 'published',
                'visibility' => Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => 'irt_3pl',
                'selection_strategy' => Exam::SELECTION_RANDOMESQUE,
                'randomesque_k' => 2,
                'min_questions' => 3,
                'max_questions' => 6,
                'target_se' => 0.45,
                'initial_theta' => 0.0,
                'passing_theta' => 0.2,
                'time_limit_minutes' => 25,
                'starts_at' => now()->subDays(3),
                'closes_at' => now()->addHours(20),
                'show_feedback_immediately' => false,
                'practice_enabled' => false,
                'shuffle_options' => true,
                'proctoring_enabled' => true,
                'require_fullscreen' => true,
                'require_webcam' => true,
                'webcam_interval_seconds' => 60,
                'max_violations' => 4,
                'requires_voucher' => true,
                'access_price' => 49.00,
                'access_currency' => 'USD',
                'auto_reminders_enabled' => true,
            ]
        );

        foreach (
            [
                [-1.1, 1.2, 'Which HTTP status code indicates Created after POST?', '200 OK', '201 Created', '204 No Content', '409 Conflict', 'b'],
                [-0.2, 1.4, 'In 3PL IRT, what does parameter $c$ model?', 'Item discrimination', 'Item difficulty', 'Pseudo-guessing lower asymptote', 'Standard error', 'c'],
                [0.4, 1.5, 'Which webhook signature algorithm guarantees payload integrity?', 'HMAC-SHA256', 'ROT13', 'Base64 only', 'Plaintext header', 'a'],
                [1.1, 1.35, 'When computing $\Delta\theta = \theta_{post} - \theta_{pre}$, positive values represent:', 'Ability gain', 'Timer expiration', 'Rapid guessing', 'Session drift', 'a'],
            ] as $idx => [$b, $a, $stem, $oa, $ob, $oc, $od, $ans]
        ) {
            Question::updateOrCreate(
                ['exam_id' => $paidProExam->id, 'stem' => $stem],
                [
                    'topic_id' => $topics->first()?->id,
                    'question_type' => 'mcq',
                    'options' => [
                        ['id' => 'a', 'text' => $oa],
                        ['id' => 'b', 'text' => $ob],
                        ['id' => 'c', 'text' => $oc],
                        ['id' => 'd', 'text' => $od],
                    ],
                    'correct_option' => $ans,
                    'explanation' => 'Calibrated item #'.($idx + 1).' for Pro Certification assessment.',
                    'difficulty' => $b,
                    'discrimination' => $a,
                    'guessing' => 0.25,
                    'is_active' => true,
                ]
            );
        }

        $demoVoucher = ExamVoucher::updateOrCreate(
            ['code' => 'PRO-2026-DEMO'],
            [
                'exam_id' => $paidProExam->id,
                'created_by' => $instructor->id,
                'label' => 'Demo Open Access Pass',
                'max_uses' => 25,
                'uses_count' => 1,
                'price' => 49.00,
                'currency' => 'USD',
                'expires_at' => now()->addMonths(3),
                'is_active' => true,
                'redeemed_by_user_id' => $student->id,
                'redeemed_at' => now()->subDay(),
            ]
        );
        ExamVoucher::updateOrCreate(
            ['code' => 'PRO-2026-ONCE'],
            [
                'exam_id' => $paidProExam->id,
                'created_by' => $instructor->id,
                'label' => 'Single-Seat Scholarship',
                'max_uses' => 1,
                'uses_count' => 0,
                'price' => 0.00,
                'currency' => 'USD',
                'expires_at' => now()->addMonths(3),
                'is_active' => true,
            ]
        );
        if (ExamVoucher::query()->where('exam_id', $paidProExam->id)->count() < 6) {
            ExamVoucher::factory()
                ->count(6 - ExamVoucher::query()->where('exam_id', $paidProExam->id)->count())
                ->create([
                    'exam_id' => $paidProExam->id,
                    'created_by' => $instructor->id,
                ]);
        }

        ExamEnrollment::firstOrCreate(
            [
                'exam_id' => $paidProExam->id,
                'user_id' => $student->id,
            ],
            [
                'voucher_id' => $demoVoucher->id,
                'amount_paid' => 49.00,
                'currency' => 'USD',
                'unlocked_at' => now()->subDay(),
            ]
        );
        if (ExamEnrollment::query()->count() < 4) {
            ExamEnrollment::factory()->count(4 - ExamEnrollment::query()->count())->create();
        }

        $sampleAttempt = ExamAttempt::query()->where('is_practice', false)->latest('id')->first();
        if ($sampleAttempt && AttemptProctorSnapshot::query()->where('attempt_id', $sampleAttempt->id)->count() === 0) {
            AttemptProctorSnapshot::factory()->count(3)->create([
                'attempt_id' => $sampleAttempt->id,
                'image_path' => 'proctor-snapshots/sample-frame.png',
            ]);
            $sampleAttempt->update([
                'initial_ip' => '192.0.2.10',
                'last_ip' => '192.0.2.10',
                'integrity_risk_score' => max((int) ($sampleAttempt->integrity_risk_score ?? 0), 15),
            ]);
        }
        if (AttemptProctorSnapshot::query()->count() < 4) {
            AttemptProctorSnapshot::factory()->count(4 - AttemptProctorSnapshot::query()->count())->create([
                'image_path' => 'proctor-snapshots/sample-frame.png',
            ]);
        }

        TeacherWebhook::updateOrCreate(
            [
                'user_id' => $instructor->id,
                'name' => 'Academy LMS Sync',
            ],
            [
                'url' => 'https://lms.rostova-academy.test/webhooks/adaptive-exams',
                'secret' => 'whsec_demo_rostova_2026_secret',
                'events' => ['attempt.completed', 'certificate.issued', 'voucher.redeemed'],
                'is_active' => true,
            ]
        );
        if (TeacherWebhook::query()->count() < 3) {
            TeacherWebhook::factory()->count(3 - TeacherWebhook::query()->count())->create();
        }

        TeacherApiToken::updateOrCreate(
            [
                'user_id' => $instructor->id,
                'name' => 'LMS Portal Integration',
            ],
            [
                'token_hash' => hash('sha256', 'agy_demo_teacher_token_2026'),
                'token_prefix' => 'agy_demo_tea',
                'abilities' => TeacherApiToken::SUPPORTED_ABILITIES,
                'is_active' => true,
                'expires_at' => now()->addYear(),
            ]
        );
        if (TeacherApiToken::query()->count() < 3) {
            TeacherApiToken::factory()->count(3 - TeacherApiToken::query()->count())->create();
        }

        // Seed Student Pro demo user, study goals (via Factory), and spaced-repetition Mistake Bank records
        $studentProTier = $seededTiers->get('student-pro');
        $proStudent = User::updateOrCreate(
            ['email' => 'prostudent@exams.test'],
            [
                'name' => 'Tariq Mansour',
                'password' => Hash::make('password'),
                'role' => 'student',
                'headline' => 'Pro Student · Senior Systems Candidate',
                'subscription_tier_id' => $studentProTier?->id,
                'subscription_expires_at' => now()->addYear(),
                'email_verified_at' => now(),
            ]
        );

        StudentStudyGoal::updateOrCreate(
            [
                'user_id' => $proStudent->id,
                'title' => 'Algorithms & IRT Senior Mastery Target',
            ],
            [
                'topic_id' => $topics->first()?->id,
                'target_theta' => 1.25,
                'target_score' => 68.8,
                'weekly_hours' => 8,
                'daily_question_goal' => 15,
                'target_exam_date' => now()->addDays(21)->format('Y-m-d'),
                'status' => 'active',
                'notes' => 'Prioritize graph traversal complexity and 3PL guessing asymptote drills.',
                'ai_roadmap' => [
                    'provider' => 'local_study_planner',
                    'summary' => 'Roadmap for Algorithms & IRT Senior Mastery Target: 8 hrs/week structured to reach θ = 1.25.',
                    'readiness_note' => 'Structured weekly drills prioritizing sub-75% mastery domains and SM-2 retention.',
                    'priority_topics' => [$topics->first()?->name ?? 'Algorithms & Data Structures'],
                    'weekly_plan' => [
                        [
                            'week' => 1,
                            'focus' => 'Clear Mistake Bank & Reinforce Core Concepts',
                            'tasks' => [
                                'Review pending SM-2 due mistakes using AI Socratic Tutor.',
                                'Complete 15 targeted daily items at medium difficulty.',
                            ],
                        ],
                        [
                            'week' => 2,
                            'focus' => 'Adaptive Weak-Domain Escalation Drills',
                            'tasks' => [
                                'Launch custom practice drills filtered to hard items.',
                                'Maintain balanced accuracy above 78%.',
                            ],
                        ],
                    ],
                ],
                'ai_roadmap_generated_at' => now(),
            ]
        );
        if (StudentStudyGoal::query()->count() < 4) {
            StudentStudyGoal::factory()->count(4 - StudentStudyGoal::query()->count())->create();
        }
        if (StudentMistakeReview::query()->count() < 4) {
            StudentMistakeReview::factory()->count(4 - StudentMistakeReview::query()->count())->create();
        }
    }
}
