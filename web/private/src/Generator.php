<?php
declare(strict_types=1);

namespace TF;

/**
 * Builds a workout from fixed rules. Nothing here is random: the same
 * profile, gym and training history always produce the same session, and
 * every choice comes with a short plain-language reason.
 */
final class Generator
{
    public const SPLIT_DAYS = [
        'full' => ['full'],
        'upper_lower' => ['upper', 'lower'],
        'ppl' => ['push', 'pull', 'legs'],
    ];

    public const DAY_LABELS = [
        'full' => 'Full body', 'upper' => 'Upper body', 'lower' => 'Lower body',
        'push' => 'Push', 'pull' => 'Pull', 'legs' => 'Legs', 'custom' => 'Custom', 'fitbod' => 'Fitbod import',
    ];

    /**
     * Each day is a list of slots: [slot key, acceptable movement patterns in
     * order of preference, muscle the slot is for, required?]. Required slots
     * are filled first, in order. Optional slots fill the remaining time,
     * starting with the muscle that has had the least work this week.
     */
    public const TEMPLATES = [
        'push' => [
            ['press', ['horizontal_push'], 'chest', true],
            ['overhead', ['vertical_push'], 'shoulders', true],
            ['incline', ['incline_push', 'chest_fly'], 'chest', true],
            ['triceps', ['triceps'], 'triceps', true],
            ['raise', ['lateral_raise'], 'shoulders', false],
            ['fly', ['chest_fly', 'horizontal_push'], 'chest', false],
            ['triceps2', ['triceps'], 'triceps', false],
        ],
        'pull' => [
            ['pulldown', ['vertical_pull'], 'lats', true],
            ['row', ['horizontal_pull'], 'upper_back', true],
            ['curl', ['biceps'], 'biceps', true],
            ['reardelt', ['rear_delt'], 'upper_back', false],
            ['row2', ['horizontal_pull', 'vertical_pull'], 'lats', false],
            ['curl2', ['biceps'], 'biceps', false],
            ['core', ['core'], 'abs', false],
        ],
        'legs' => [
            ['squat', ['squat'], 'quads', true],
            ['hinge', ['hinge'], 'hamstrings', true],
            ['single', ['lunge', 'hip_thrust'], 'glutes', true],
            ['legcurl', ['knee_flexion'], 'hamstrings', false],
            ['legext', ['knee_extension'], 'quads', false],
            ['calf', ['calf'], 'calves', false],
            ['core', ['core'], 'abs', false],
        ],
        'upper' => [
            ['press', ['horizontal_push'], 'chest', true],
            ['row', ['horizontal_pull'], 'upper_back', true],
            ['overhead', ['vertical_push'], 'shoulders', true],
            ['pulldown', ['vertical_pull'], 'lats', true],
            ['curl', ['biceps'], 'biceps', false],
            ['triceps', ['triceps'], 'triceps', false],
            ['raise', ['lateral_raise'], 'shoulders', false],
            ['reardelt', ['rear_delt'], 'upper_back', false],
        ],
        'lower' => [
            ['squat', ['squat'], 'quads', true],
            ['hinge', ['hinge'], 'hamstrings', true],
            ['single', ['lunge', 'hip_thrust'], 'glutes', true],
            ['legcurl', ['knee_flexion'], 'hamstrings', false],
            ['calf', ['calf'], 'calves', false],
            ['core', ['core'], 'abs', false],
            ['legext', ['knee_extension'], 'quads', false],
            ['thrust', ['hip_thrust'], 'glutes', false],
        ],
        'full' => [
            ['squat', ['squat'], 'quads', true],
            ['press', ['horizontal_push'], 'chest', true],
            ['row', ['horizontal_pull', 'vertical_pull'], 'upper_back', true],
            ['hinge', ['hinge'], 'hamstrings', false],
            ['overhead', ['vertical_push'], 'shoulders', false],
            ['pulldown', ['vertical_pull'], 'lats', false],
            ['core', ['core'], 'abs', false],
            ['curl', ['biceps'], 'biceps', false],
            ['triceps', ['triceps'], 'triceps', false],
            ['calf', ['calf'], 'calves', false],
        ],
    ];

    /** goal => [compound reps, accessory reps, compound rest s, accessory rest s] */
    public const GOALS = [
        'strength' => [[4, 6], [8, 12], 180, 120],
        'muscle' => [[6, 10], [10, 15], 120, 75],
        'general' => [[8, 12], [12, 15], 90, 60],
        'endurance' => [[12, 15], [15, 20], 60, 45],
        // Other goals (#192).
        'starter' => [[6, 8], [8, 10], 90, 60],         // Get started: fewer reps, at most 2 sets, simpler lifts
        'weight_loss' => [[12, 15], [15, 20], 45, 30],  // Reduce bodyweight: higher reps, faster pace
        'powerlifting' => [[3, 5], [6, 10], 210, 120],  // Squat, bench and deadlift, heavy
    ];

    /** Variety (#211): how much generated workouts rotate their exercises. */
    public const VARIETY = ['steady' => 'Steady', 'mixed' => 'Mixed', 'varied' => 'Varied'];

    /** Varied (#211): a main lift rotates once it has led this many sessions of its workout type in a row. */
    public const ANCHOR_RUN = 3;

    /** When each exercise was last done, as a timestamp, over all history (#211). */
    private function lastDone(int $uid): array
    {
        $out = [];
        foreach ($this->db->all(
            "SELECT we.exercise_id, MAX(w.started_at) AS t FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id
             WHERE we.user_id=? AND w.status='completed' GROUP BY we.exercise_id",
            [$uid]
        ) as $r) {
            $out[(int) $r['exercise_id']] = strtotime($r['t'] . ' UTC');
        }
        return $out;
    }

    /** Whether an exercise was in each of the last ANCHOR_RUN finished workouts of this type (#211). */
    private function anchorRun(int $uid, string $dayType, int $exerciseId): bool
    {
        $ids = array_column($this->db->all(
            "SELECT id FROM workouts WHERE user_id=? AND status='completed' AND day_type=? ORDER BY started_at DESC LIMIT " . self::ANCHOR_RUN,
            [$uid, $dayType]
        ), 'id');
        if (count($ids) < self::ANCHOR_RUN) {
            return false;
        }
        foreach ($ids as $id) {
            if (!$this->db->val('SELECT 1 FROM workout_exercises WHERE workout_id=? AND exercise_id=?', [$id, $exerciseId])) {
                return false;
            }
        }
        return true;
    }

    /** Get started (#192): at most this many working sets per lift. */
    public const STARTER_MAX_SETS = 2;

    /** Get started (#192): equipment kinds of the beginner lifts below. Barbells and kettlebells wait. */
    public const STARTER_KINDS = ['machine', 'cable', 'dumbbell', 'bodyweight', 'band'];

    /** Get started: at most this many lifts in a session, so a first workout stays short. */
    public const STARTER_MAX_LIFTS = 5;

    /**
     * Get started: the lifts a new lifter can learn on their own, per movement,
     * easiest first (mostly machines, which guide the movement). Anything not
     * listed (pull-ups, hanging leg raises, lunges, one-arm rows, deadlifts...)
     * waits until another goal is chosen. A slot with none of these is left out.
     */
    public const STARTER_LIFTS = [
        'horizontal_push' => ['machine-chest-press', 'dumbbell-bench-press'],
        'incline_push' => ['incline-dumbbell-press'],
        'chest_fly' => ['pec-deck', 'cable-fly', 'dumbbell-fly'],
        'vertical_push' => ['machine-shoulder-press', 'seated-dumbbell-press'],
        'lateral_raise' => ['dumbbell-lateral-raise', 'cable-lateral-raise', 'band-lateral-raise'],
        'triceps' => ['cable-pushdown', 'machine-triceps-extension', 'band-pushdown'],
        'vertical_pull' => ['lat-pulldown', 'assisted-pull-up', 'band-pulldown'],
        'horizontal_pull' => ['seated-cable-row', 'machine-row', 'chest-supported-row', 'band-row'],
        'biceps' => ['dumbbell-curl', 'cable-curl', 'machine-biceps-curl', 'band-curl'],
        'rear_delt' => ['reverse-pec-deck', 'face-pull', 'band-pull-apart'],
        'squat' => ['leg-press', 'goblet-squat', 'bodyweight-squat'],
        'hinge' => ['back-extension', 'cable-pull-through'],
        'lunge' => ['bodyweight-step-up', 'dumbbell-step-up'],
        'hip_thrust' => ['glute-bridge', 'dumbbell-hip-thrust'],
        'knee_flexion' => ['leg-curl', 'lying-leg-curl'],
        'knee_extension' => ['leg-extension'],
        'calf' => ['machine-calf-raise', 'standing-bodyweight-calf-raise', 'dumbbell-calf-raise'],
        'core' => ['dead-bug', 'crunch', 'ab-crunch-machine'],
    ];

    /** Get started: the beginner lifts for a slot, in order of preference across its movements. */
    public static function starterPrefs(array $patterns): array
    {
        $out = [];
        foreach ($patterns as $p) {
            foreach (self::STARTER_LIFTS[$p] ?? [] as $slug) {
                $out[] = $slug;
            }
        }
        return array_values(array_unique($out));
    }

    /**
     * Powerlifting (#192): the competition lift for a slot's movement, then
     * the closest variations when the gym lacks the equipment. Pull days lead
     * with the deadlift; Legs days then use a Romanian deadlift, so a push /
     * pull / legs week has one heavy deadlift.
     */
    public const POWER_LIFTS = [
        'horizontal_push' => ['barbell-bench-press', 'smith-bench-press', 'dumbbell-bench-press'],
        'squat' => ['back-squat', 'front-squat', 'smith-squat', 'goblet-squat'],
        'hinge' => ['deadlift', 'romanian-deadlift', 'kettlebell-suitcase-deadlift', 'dumbbell-rdl'],
    ];
    public const POWER_LEGS_HINGE = ['romanian-deadlift', 'deadlift', 'dumbbell-rdl', 'kettlebell-suitcase-deadlift'];

    /** Whether a lift suits Get started (#192): it is on the beginner list for its movement. */
    public static function starterFriendly(array $ex): bool
    {
        return in_array($ex['slug'] ?? '', self::STARTER_LIFTS[$ex['pattern']] ?? [], true);
    }

    /** Powerlifting's preferred lifts for a slot (#192), most preferred first, or [] if none. */
    public static function powerPrefs(string $dayType, array $patterns): array
    {
        if ($dayType === 'legs' && $patterns[0] === 'hinge') {
            return self::POWER_LEGS_HINGE;
        }
        return self::POWER_LIFTS[$patterns[0]] ?? [];
    }

    /** experience => [compound sets, accessory sets] */
    public const EXPERIENCE = [
        'beginner' => [3, 2],
        'intermediate' => [3, 3],
        'advanced' => [4, 3],
    ];

    private const LB_PER_KG = 2.20462262;

    private Db $db;

    public function __construct(Db $db)
    {
        $this->db = $db;
    }

    public static function gymShape(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'equipment' => json_decode($row['equipment'], true) ?: [],
            'increments' => json_decode($row['increments'], true) ?: [],
        ];
    }

    /** The next day in the user's split after their most recent finished workout. */
    public function nextDayType(int $uid, string $split): string
    {
        $days = self::SPLIT_DAYS[$split] ?? self::SPLIT_DAYS['full'];
        // Look past workouts that are not part of this split (imports, a one-off day of another type).
        $recent = $this->db->all("SELECT day_type FROM workouts WHERE user_id=? AND status='completed' ORDER BY started_at DESC LIMIT 20", [$uid]);
        foreach ($recent as $r) {
            $i = array_search($r['day_type'], $days, true);
            if ($i !== false) {
                return $days[($i + 1) % count($days)];
            }
        }
        return $days[0];
    }

    /** Split names, for the recommendation's reason (#357). */
    public const SPLIT_LABELS = ['full' => 'full body', 'upper_lower' => 'upper/lower', 'ppl' => 'push/pull/legs'];

    /**
     * How recovered a muscle must be (estimated, %) before the recommendation
     * sends someone back to it (#357). Heavy goals and beginners wait longer.
     */
    public const READY = ['strength' => 80, 'powerlifting' => 80, 'starter' => 80, 'muscle' => 70];
    public const READY_DEFAULT = 60;

    /** The muscles a workout type is built around: its required slots, in order. */
    public static function dayMuscles(string $dayType): array
    {
        $out = [];
        foreach (self::TEMPLATES[$dayType] ?? [] as $slot) {
            if ($slot[3] && !in_array($slot[2], $out, true)) {
                $out[] = $slot[2];
            }
        }
        return $out;
    }

    /** "a", "a and b", "a, b and c" */
    private static function listText(array $items): string
    {
        if (count($items) < 2) {
            return implode('', $items);
        }
        $last = array_pop($items);
        return implode(', ', $items) . ' and ' . $last;
    }

    /**
     * The recommended workout type for today (#357), from this person's split,
     * their finished workouts and the estimated recovery of the muscles each
     * day type is built around. Only the day types in their split are
     * considered. The rotation's next day wins when its muscles are recovered
     * enough for the person's goal; otherwise the freshest day in the split.
     * With no finished workouts there is nothing to estimate, and the reason
     * says so.
     *
     * @return array{day_type: string, label: string, reason: string, basis: string}
     *         basis: start (no history), rotation, or recovery
     */
    public function recommend(array $user, ?int $now = null, ?\DateTimeZone $zone = null, ?array $stats = null): array
    {
        $uid = (int) $user['id'];
        $now = $now ?? time();
        $zone = $zone ?? new \DateTimeZone('UTC');
        $split = isset(self::SPLIT_DAYS[$user['split_type'] ?? '']) ? $user['split_type'] : 'full';
        $days = self::SPLIT_DAYS[$split];
        $label = static fn(string $d): string => self::DAY_LABELS[$d];
        $out = static fn(string $d, string $reason, string $basis): array => ['day_type' => $d, 'label' => self::DAY_LABELS[$d], 'reason' => $reason, 'basis' => $basis];

        $recent = $this->db->all("SELECT day_type, started_at FROM workouts WHERE user_id=? AND status='completed' ORDER BY started_at DESC LIMIT 20", [$uid]);
        if (!$recent) {
            return $out($days[0], count($days) > 1
                ? 'No finished workouts yet, so this starts your ' . self::SPLIT_LABELS[$split] . ' split at the beginning.'
                : 'No finished workouts yet, so this starts with a balanced full body session.', 'start');
        }
        $lastSplit = null;
        foreach ($recent as $r) {
            if (in_array($r['day_type'], $days, true)) {
                $lastSplit = $r;
                break;
            }
        }
        $next = $this->nextDayType($uid, $split);
        $when = static function (string $at) use ($now, $zone): string {
            $n = self::daysBetween(strtotime($at . ' UTC'), $now, $zone);
            return $n <= 0 ? 'today' : ($n === 1 ? 'yesterday' : "$n days ago");
        };
        $gap = self::daysBetween(strtotime($recent[0]['started_at'] . ' UTC'), $now, $zone);
        if ($gap >= 7) {
            return $out($next, "Your last workout was $gap days ago, so you should be well rested. " . ($lastSplit && count($days) > 1
                ? $label($next) . ' is next in your rotation.'
                : $label($next) . ' picks up your ' . self::SPLIT_LABELS[$split] . ' split.'), 'rotation');
        }

        $stats = $stats ?? $this->muscleStats($uid, $now);
        $ready = self::READY[$user['goal'] ?? 'muscle'] ?? self::READY_DEFAULT;
        // How recovered each day's main muscles are: the least recovered one counts.
        $score = [];
        foreach ($days as $d) {
            $muscles = self::dayMuscles($d);
            $low = $muscles[0];
            foreach ($muscles as $m) {
                if ($stats[$m]['recovery'] < $stats[$low]['recovery']) {
                    $low = $m;
                }
            }
            $score[$d] = ['pct' => $stats[$low]['recovery'], 'low' => $low, 'names' => self::listText(array_map(fn($m) => strtolower(Catalog::MUSCLES[$m]), $muscles))];
        }
        $fresh = static fn(int $pct): string => $pct >= 100 ? 'fully recovered' : "an estimated $pct% recovered";
        $after = $lastSplit && count($days) > 1 ? ' after ' . $label($lastSplit['day_type']) . ' ' . $when($lastSplit['started_at']) : '';

        if ($score[$next]['pct'] >= $ready) {
            $lead = count($days) > 1
                ? ($lastSplit ? "Next in your rotation$after" : $label($next) . ' starts your ' . self::SPLIT_LABELS[$split] . ' split')
                : 'Your split is full body';
            return $out($next, "$lead, and your {$score[$next]['names']} are " . $fresh($score[$next]['pct']) . '.', 'rotation');
        }
        $best = $next;
        foreach ($days as $d) {
            if ($score[$d]['pct'] > $score[$best]['pct']) {
                $best = $d;
            }
        }
        $tired = strtolower(Catalog::MUSCLES[$score[$next]['low']]) . ' ' . (in_array($score[$next]['low'], ['chest', 'upper_back', 'lower_back'], true) ? 'is' : 'are');
        $tiredText = "your $tired an estimated {$score[$next]['pct']}% recovered";
        $heavy = ($user['goal'] ?? '') === 'strength' || ($user['goal'] ?? '') === 'powerlifting' ? ' Heavy lifting needs fuller recovery.' : '';
        if ($best !== $next && $score[$best]['pct'] - $score[$next]['pct'] >= 15) {
            return $out($best, $label($next) . " is next in your rotation, but $tiredText. Your {$score[$best]['names']} are " . $fresh($score[$best]['pct']) . ".$heavy", 'recovery');
        }
        // Nothing in the split is much fresher: stay on the rotation and say so.
        return $out($next, (count($days) > 1 ? ($lastSplit ? "Next in your rotation$after" : $label($next) . ' starts your ' . self::SPLIT_LABELS[$split] . ' split') : 'Your split is full body')
            . ", though $tiredText." . (count($days) > 1 ? ' Nothing else in your split is much fresher.' : '') . ($score[$next]['pct'] < 50 ? ' Lifts for tired muscles get a set fewer.' : ''), 'rotation');
    }

    /**
     * Weekly working sets and an estimated recovery percentage per muscle.
     * A set counts fully toward primary muscles and half toward secondary
     * ones. After a session, a muscle is treated as needing 24 hours plus 6
     * hours per effective set (capped at 96) to return to 100%. This is an
     * estimate from logged training only; it knows nothing about sleep,
     * soreness or anything done outside the app.
     */
    public function muscleStats(int $uid, ?int $now = null): array
    {
        $now = $now ?? time();
        $rows = $this->db->all(
            "SELECT w.id, w.started_at, w.completed_at, e.muscles_main, e.muscles_assist
             FROM workout_sets s
             JOIN workout_exercises we ON we.id=s.workout_exercise_id
             JOIN workouts w ON w.id=s.workout_id
             JOIN exercises e ON e.id=we.exercise_id
             WHERE w.user_id=? AND w.status='completed' AND w.started_at>? AND s.done=1 AND s.warmup=0
               AND e.kind NOT IN (" . Db::marks(Catalog::TIMED_KINDS) . ')',
            array_merge([$uid, now_utc($now - 7 * 86400)], Catalog::TIMED_KINDS)
        );
        $weekly = array_fill_keys(array_keys(Catalog::MUSCLES), 0.0);
        $perWorkout = [];
        foreach ($rows as $r) {
            $end = strtotime(($r['completed_at'] ?: $r['started_at']) . ' UTC');
            foreach ((json_decode($r['muscles_main'], true) ?: []) as $m) {
                $weekly[$m] = ($weekly[$m] ?? 0) + 1;
                $perWorkout[$r['id']]['end'] = $end;
                $perWorkout[$r['id']]['m'][$m] = ($perWorkout[$r['id']]['m'][$m] ?? 0) + 1;
            }
            foreach ((json_decode($r['muscles_assist'], true) ?: []) as $m) {
                $weekly[$m] = ($weekly[$m] ?? 0) + 0.5;
                $perWorkout[$r['id']]['end'] = $end;
                $perWorkout[$r['id']]['m'][$m] = ($perWorkout[$r['id']]['m'][$m] ?? 0) + 0.5;
            }
        }
        $fresh = array_fill_keys(array_keys(Catalog::MUSCLES), 100);
        foreach ($perWorkout as $w) {
            $hours = max(0, ($now - $w['end']) / 3600);
            foreach ($w['m'] as $m => $sets) {
                $needed = min(96, 24 + 6 * $sets);
                $pct = (int) round(min(1, $hours / $needed) * 100);
                $fresh[$m] = min($fresh[$m] ?? 100, $pct);
            }
        }
        $out = [];
        foreach (Catalog::MUSCLES as $m => $label) {
            $out[$m] = ['label' => $label, 'weekly_sets' => round($weekly[$m], 1), 'recovery' => $fresh[$m]];
        }
        return $out;
    }

    /**
     * For each muscle (#166): the most recent finished workout in the past 60
     * days that worked it (main or assisting), with the exercises in it that did.
     * Muscles not trained in that time are left out.
     */
    public function muscleLast(int $uid, ?int $now = null): array
    {
        $now = $now ?? time();
        $rows = $this->db->all(
            "SELECT w.id, w.started_at, w.gym_name, w.day_type, e.name, e.muscles_main, e.muscles_assist
             FROM workout_exercises we
             JOIN workouts w ON w.id=we.workout_id
             JOIN exercises e ON e.id=we.exercise_id
             WHERE w.user_id=? AND w.status='completed' AND w.started_at>?
               AND e.kind NOT IN (" . Db::marks(Catalog::TIMED_KINDS) . ")
               AND EXISTS (SELECT 1 FROM workout_sets s WHERE s.workout_exercise_id=we.id AND s.done=1 AND s.warmup=0)
             ORDER BY w.started_at DESC, we.pos",
            array_merge([$uid, now_utc($now - 60 * 86400)], Catalog::TIMED_KINDS)
        );
        $out = [];
        foreach ($rows as $r) {
            $muscles = array_merge(json_decode($r['muscles_main'], true) ?: [], json_decode($r['muscles_assist'], true) ?: []);
            foreach (array_unique($muscles) as $m) {
                if (!isset($out[$m])) {
                    $out[$m] = ['workout_id' => $r['id'], 'date' => to_iso($r['started_at']), 'gym_name' => $r['gym_name'], 'day_type' => $r['day_type'], 'exercises' => []];
                }
                if ($out[$m]['workout_id'] === $r['id'] && !in_array($r['name'], $out[$m]['exercises'], true)) {
                    $out[$m]['exercises'][] = $r['name'];
                }
            }
        }
        return $out;
    }

    /** exercise id => unix time it was last done (finished workouts in the past 45 days). */
    private function recentUse(int $uid, int $now): array
    {
        $out = [];
        $rows = $this->db->all(
            "SELECT we.exercise_id, w.started_at FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id
             WHERE we.user_id=? AND w.status='completed' AND w.started_at>?",
            [$uid, now_utc($now - 45 * 86400)]
        );
        foreach ($rows as $r) {
            $t = strtotime($r['started_at'] . ' UTC');
            $id = (int) $r['exercise_id'];
            if (!isset($out[$id]) || $t > $out[$id]) {
                $out[$id] = $t;
            }
        }
        return $out;
    }

    /** Working sets from the most recent finished session of this exact variant. */
    public function lastPerformance(int $uid, string $variantKey): ?array
    {
        $cands = $this->db->all(
            "SELECT we.id, we.reps_left, w.started_at, w.unit FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id
             WHERE we.user_id=? AND we.variant_key=? AND w.status='completed'
             ORDER BY w.started_at DESC LIMIT 5",
            [$uid, $variantKey]
        );
        foreach ($cands as $c) {
            $sets = $this->db->all('SELECT weight, reps FROM workout_sets WHERE workout_exercise_id=? AND done=1 AND warmup=0 AND reps>0 ORDER BY pos', [$c['id']]);
            if ($sets) {
                return [
                    'date' => to_iso($c['started_at']),
                    'unit' => $c['unit'],
                    'sets' => array_map(static fn($s) => ['weight' => (float) $s['weight'], 'reps' => (int) $s['reps']], $sets),
                    // How it felt (#170): reps left on a typical working set, or null if not rated.
                    'reps_left' => Workouts::repsLeft($c['reps_left'] ?? null),
                ];
            }
        }
        return null;
    }

    public static function fmt(float $w): string
    {
        return rtrim(rtrim(number_format($w, 2, '.', ''), '0'), '.');
    }

    private static function convert(float $w, string $from, string $to, float $inc): float
    {
        if ($from === $to) {
            return $w;
        }
        $w = $from === 'kg' ? $w * self::LB_PER_KG : $w / self::LB_PER_KG;
        $step = $inc > 0 ? $inc : 0.5;
        return round($w / $step) * $step;
    }

    /**
     * Double progression. If every working set last time was at the working
     * weight and reached the top of the rep range, go up one increment and
     * restart at the bottom of the range. Otherwise keep the weight and add
     * reps.
     *
     * A difficulty rating on that session (#170, reps left on a typical working
     * set) adjusts it; 2 or no rating keeps the rules above:
     * - 3 or 4+ left: add load once the target is met (as usual); short of it,
     *   aim for two more reps instead of one.
     * - 0 or 1 left: at the top of the range, repeat it before adding load;
     *   short of it, repeat the reps. Only when a set also fell below the
     *   bottom of the range does the load come down one increment.
     *
     * @return array{weight: ?float, reps: int, action: string, why: string}
     */
    public static function progress(?array $last, int $repMin, int $repMax, float $inc, string $unit): array
    {
        $mid = (int) ceil(($repMin + $repMax) / 2);
        if (!$last || !$last['sets']) {
            return [
                'weight' => null, 'reps' => $mid, 'action' => 'new',
                'why' => "No history for this exact setup yet. Pick a weight you can lift for $mid clean reps with one or two left in the tank.",
            ];
        }
        $sets = [];
        foreach ($last['sets'] as $s) {
            $sets[] = ['weight' => self::convert($s['weight'], $last['unit'], $unit, $inc), 'reps' => $s['reps']];
        }
        // Working weight = the weight used for the most sets (the heavier one on a tie).
        $counts = [];
        foreach ($sets as $s) {
            $k = self::fmt($s['weight']);
            $counts[$k] = ($counts[$k] ?? 0) + 1;
        }
        $top = 0.0;
        $best = 0;
        foreach ($counts as $k => $n) {
            if ($n > $best || ($n === $best && (float) $k > $top)) {
                $best = $n;
                $top = (float) $k;
            }
        }
        $repsList = implode(', ', array_map(static fn($s) => $s['reps'], $sets));
        $allTop = true;
        $minReps = PHP_INT_MAX;
        foreach ($sets as $s) {
            if ($s['weight'] < $top || $s['reps'] < $repMax) {
                $allTop = false;
            }
            $minReps = min($minReps, $s['reps']);
        }
        $range = "$repMin-$repMax";
        $left = $last['reps_left'] ?? null;
        $leftText = $left === null ? '' : ($left >= 4 ? '4 or more reps' : ($left === 1 ? '1 rep' : "$left reps"));
        $easy = $left !== null && $left >= 3;
        $hard = $left !== null && $left <= 1;
        // Short of the top: how many reps to aim for, by how it felt.
        $aim = max($repMin, min($repMax, $minReps + ($easy ? 2 : ($hard ? 0 : 1))));
        if ($top <= 0 || $inc <= 0) {
            // Bodyweight or bands: progress by reps; the app cannot know what "heavier" is here.
            if (!$allTop && ($easy || $hard)) {
                return [
                    'weight' => $top > 0 ? $top : null, 'reps' => $aim, 'action' => 'stay',
                    'why' => "Last time you got $repsList reps with $leftText left. " . ($easy ? "Aim for $aim reps on every set." : "Repeat $aim reps on every set before adding more."),
                ];
            }
            if ($allTop) {
                return [
                    'weight' => $top > 0 ? $top : null, 'reps' => $repMax, 'action' => 'stay',
                    'why' => "Last time you got $repsList reps, the top of $range on every set. Add load if you can (a heavier band, a weight vest or a slower lowering) or keep matching it.",
                ];
            }
            return [
                'weight' => $top > 0 ? $top : null, 'reps' => max($repMin, min($repMax, $minReps + 1)), 'action' => 'stay',
                'why' => "Last time you got $repsList reps. Add reps until every set reaches $repMax.",
            ];
        }
        $w = self::fmt($top);
        if ($allTop && $hard) {
            return [
                'weight' => $top, 'reps' => $repMax, 'action' => 'stay',
                'why' => "Last time you got $repsList reps at $w $unit, the top of $range, but with only $leftText left. Repeat $w $unit for $repMax reps before going up.",
            ];
        }
        if (!$allTop && $hard && $minReps < $repMin && $top - $inc > 0) {
            $lower = $top - $inc;
            return [
                'weight' => $lower, 'reps' => $repMin, 'action' => 'decrease',
                'why' => "Last time you got $repsList reps at $w $unit with $leftText left, below the $range range, so drop to " . self::fmt($lower) . " $unit and build back up.",
            ];
        }
        if (!$allTop && ($easy || $hard)) {
            return [
                'weight' => $top, 'reps' => $aim, 'action' => 'stay',
                'why' => "Last time you got $repsList reps at $w $unit with $leftText left. " . ($easy ? "Stay at $w $unit and aim for $aim reps on every set." : "Stay at $w $unit and repeat $aim reps on every set before adding more."),
            ];
        }
        if ($allTop) {
            $next = $top + $inc;
            return [
                'weight' => $next, 'reps' => $repMin, 'action' => 'increase',
                'why' => "Last time you got $repsList reps at $w $unit, the top of $range on every set" . ($easy ? " with $leftText left" : '') . ", so go up " . self::fmt($inc) . " $unit to " . self::fmt($next) . " $unit.",
            ];
        }
        return [
            'weight' => $top, 'reps' => max($repMin, min($repMax, $minReps + 1)), 'action' => 'stay',
            'why' => "Last time you got $repsList reps at $w $unit. Stay at $w $unit and build toward $repMax reps on every set.",
        ];
    }

    /** How far back, and how many matching ratings, it takes for effort to change a plan (#198). */
    public const EFFORT_DAYS = 28;
    public const EFFORT_SESSIONS = 2;
    public const EFFORT_MAX_SETS = 5;

    /**
     * How recent comparable workouts felt (#198): 'hard' or 'light' when the last
     * two the lifter explicitly rated (same workout type, last 4 weeks) agree,
     * otherwise null. 'light' also needs those sessions to have done all their
     * planned working sets, so an easy rating on a cut-short day doesn't add work.
     * Moderate, mixed or skipped ratings keep the usual rules.
     */
    public function effortTrend(int $uid, string $dayType, int $now): ?string
    {
        if (!isset(self::TEMPLATES[$dayType])) {
            return null; // picked-muscle days differ each time, so there is nothing comparable
        }
        $rows = $this->db->all(
            "SELECT id, effort FROM workouts WHERE user_id=? AND status='completed' AND day_type=? AND effort_rated=1 AND started_at>=?
             ORDER BY started_at DESC LIMIT " . self::EFFORT_SESSIONS,
            [$uid, $dayType, gmdate('Y-m-d H:i:s', $now - self::EFFORT_DAYS * 86400)]
        );
        if (count($rows) < self::EFFORT_SESSIONS) {
            return null;
        }
        $efforts = array_unique(array_column($rows, 'effort'));
        if (count($efforts) !== 1 || !in_array($efforts[0], ['hard', 'light'], true)) {
            return null;
        }
        if ($efforts[0] === 'light') {
            foreach ($rows as $r) {
                $short = $this->db->val(
                    'SELECT COUNT(*) FROM workout_exercises we WHERE we.workout_id=? AND we.target_seconds IS NULL
                       AND (SELECT COUNT(*) FROM workout_sets s WHERE s.workout_exercise_id=we.id AND s.done=1 AND s.warmup=0 AND s.reps>0) < we.target_sets',
                    [$r['id']]
                );
                if ((int) $short > 0) {
                    return null;
                }
            }
        }
        return $efforts[0];
    }

    /** Calendar days from $then to $now in $zone: 1 means yesterday there, whatever the hours. */
    public static function daysBetween(int $then, int $now, \DateTimeZone $zone): int
    {
        $a = (new \DateTimeImmutable('@' . $then))->setTimezone($zone)->setTime(0, 0);
        $b = (new \DateTimeImmutable('@' . $now))->setTimezone($zone)->setTime(0, 0);
        return (int) round(($b->getTimestamp() - $a->getTimestamp()) / 86400);
    }

    /** How many recent sessions of one setup must agree before calling it a stall (#124). */
    public const STALL_SESSIONS = 3;

    /**
     * A stall is about sessions close together. A gap longer than this between
     * two of them, or since the newest, is a break: coming back from it lighter
     * or with fewer reps is not a plateau.
     */
    public const STALL_GAP_DAYS = 21;

    /**
     * Has this lift stalled (#124)? Looks at the last few finished sessions of
     * the same setup (same exercise, and same gym for machines and cables): a
     * stall is the same working weight every time, never reaching the top of
     * the range, and no more reps at that weight in the newest session than in
     * the oldest. Progress anywhere in that run, or a recent "3+ reps left"
     * rating (#170), means it is not stalled. Weighted lifts only. The sessions
     * must be recent and close together (STALL_GAP_DAYS): after a long break
     * there is no stall to report.
     *
     * @return array|null {sessions, weight, reps, repeat: {weight, reps}, lower: {weight, reps}} in $unit
     */
    public function stall(int $uid, string $variantKey, int $repMin, int $repMax, float $inc, string $unit, ?int $now = null): ?array
    {
        if ($inc <= 0) {
            return null;
        }
        $gap = self::STALL_GAP_DAYS * 86400;
        $after = $now ?? time(); // the newest session must be within the gap of now
        $rows = $this->db->all(
            "SELECT we.id, w.unit, w.started_at FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id
             WHERE we.user_id=? AND we.variant_key=? AND w.status='completed'
             ORDER BY w.started_at DESC LIMIT 10",
            [$uid, $variantKey]
        );
        $runs = [];
        foreach ($rows as $r) {
            $sets = $this->db->all('SELECT weight, reps FROM workout_sets WHERE workout_exercise_id=? AND done=1 AND warmup=0 AND reps>0 ORDER BY pos', [$r['id']]);
            if (!$sets) {
                continue;
            }
            $at = strtotime($r['started_at'] . ' UTC');
            if ($after - $at > $gap) {
                break; // a long break before this session: older ones are not part of the run
            }
            $after = $at;
            $conv = array_map(fn($s) => ['weight' => self::convert((float) $s['weight'], $r['unit'], $unit, $inc), 'reps' => (int) $s['reps']], $sets);
            $runs[] = ['sets' => $conv] + self::workingSummary($conv, $repMax);
            if (count($runs) === self::STALL_SESSIONS) {
                break;
            }
        }
        if (count($runs) < self::STALL_SESSIONS) {
            return null;
        }
        $left = $this->db->val('SELECT reps_left FROM workout_exercises WHERE id=?', [$rows[0]['id']]);
        if ($left !== null && $left !== false && (int) $left >= 3) {
            return null;
        }
        $top = $runs[0]['top'];
        foreach ($runs as $run) {
            if ($top <= 0 || abs($run['top'] - $top) > 0.001 || $run['allTop']) {
                return null;
            }
        }
        $newest = $runs[0]['bestReps'];
        $oldest = $runs[count($runs) - 1]['bestReps'];
        if ($newest > $oldest) {
            return null;
        }
        // About 10% lighter, on the gym's increments, and at least one increment down.
        $lower = min($top - $inc, round($top * 0.9 / $inc) * $inc);
        return [
            'sessions' => count($runs),
            'weight' => $top,
            'reps' => $newest,
            'repeat' => ['weight' => $top, 'reps' => max($repMin, min($repMax, $newest))],
            'lower' => $lower > 0 ? ['weight' => $lower, 'reps' => $repMax] : null,
        ];
    }

    /** Working weight (the weight used for most sets, heavier on a tie), best reps at it, and whether every set hit $repMax there. */
    private static function workingSummary(array $sets, int $repMax): array
    {
        $counts = [];
        foreach ($sets as $s) {
            $k = self::fmt($s['weight']);
            $counts[$k] = ($counts[$k] ?? 0) + 1;
        }
        $top = 0.0;
        $best = 0;
        foreach ($counts as $k => $n) {
            if ($n > $best || ($n === $best && (float) $k > $top)) {
                $best = $n;
                $top = (float) $k;
            }
        }
        $bestReps = 0;
        $allTop = true;
        foreach ($sets as $s) {
            if (abs($s['weight'] - $top) < 0.001) {
                $bestReps = max($bestReps, $s['reps']);
            }
            if ($s['weight'] < $top || $s['reps'] < $repMax) {
                $allTop = false;
            }
        }
        return ['top' => $top, 'bestReps' => $bestReps, 'allTop' => $allTop];
    }

    public static function increment(array $gym, string $kind, string $unit): float
    {
        $defaults = Catalog::defaultIncrements($unit);
        $v = $gym['increments'][$kind] ?? $defaults[$kind] ?? 5;
        return is_numeric($v) ? max(0.0, (float) $v) : 5.0;
    }

    /** Sets, reps, rest, suggested weight and last performance for one exercise. */
    /**
     * @param array|null $plan when the sets, rep range and rest come from a shared
     *                         workout instead of this person's goal and experience
     */
    public function block(array $user, array $gym, array $ex, bool $reduceSets = false, ?array $plan = null, bool $bodyweightOnly = false): array
    {
        if ($ex['kind'] === 'stretch') {
            return $this->stretchBlock($gym, $ex);
        }
        if (Catalog::isTimed($ex['kind'])) {
            return $this->cardioBlock((int) $user['id'], $gym, $ex);
        }
        $goal = self::GOALS[$user['goal']] ?? self::GOALS['muscle'];
        $exp = self::EXPERIENCE[$user['experience']] ?? self::EXPERIENCE['intermediate'];
        $compound = $ex['compound'];
        [$repMin, $repMax] = $compound ? $goal[0] : $goal[1];
        $rest = $compound ? $goal[2] : $goal[3];
        $sets = $compound ? $exp[0] : $exp[1];
        if ($user['goal'] === 'starter') {
            $sets = min($sets, self::STARTER_MAX_SETS);
        }
        if ($reduceSets) {
            $sets = max($user['goal'] === 'starter' ? 1 : 2, $sets - 1);
        }
        if ($plan) {
            $sets = (int) $plan['target_sets'];
            $repMin = (int) $plan['rep_min'];
            $repMax = (int) $plan['rep_max'];
            $rest = (int) $plan['rest_seconds'];
        }
        $unit = $user['unit'];
        $variant = Catalog::variantKey($ex['id'], $ex['kind'], $gym['id']);
        $last = $this->lastPerformance((int) $user['id'], $variant);
        $inc = self::increment($gym, $ex['kind'], $unit);
        $p = self::progress($last, $repMin, $repMax, $inc, $unit);
        // A stalled lift (#124) comes with choices; the usual suggestion stays the default.
        $stall = $bodyweightOnly ? null : $this->stall((int) $user['id'], $variant, $repMin, $repMax, $inc, $unit);
        if ($bodyweightOnly) {
            $p = [
                'weight' => null,
                'reps' => $p['reps'],
                'action' => 'stay',
                'why' => 'Do these sets with bodyweight only.',
            ];
        }
        if (!$last && $variant !== (string) $ex['id']
            && $this->db->val('SELECT COUNT(*) FROM workout_exercises WHERE user_id=? AND exercise_id=?', [$user['id'], $ex['id']])) {
            $p['why'] = 'You have done this at another gym, but machines and cable stacks differ, so numbers start fresh here. ' . substr($p['why'], strpos($p['why'], 'Pick'));
        }
        return [
            'exercise_id' => $ex['id'],
            'name' => $ex['name'],
            'kind' => $ex['kind'],
            'pattern' => $ex['pattern'],
            'variant_key' => $variant,
            'target_sets' => $sets,
            'rep_min' => $repMin,
            'rep_max' => $repMax,
            'rest_seconds' => $rest,
            'suggested_weight' => $p['weight'],
            'suggested_reps' => $p['reps'],
            'action' => $p['action'],
            'reason' => $p['why'],
            'previous' => $last,
            'stall' => $stall,
            'minutes' => round(($sets * (45 + $rest) + 90) / 60, 1),
        ];
    }

    /** Default length of a warm-up with no history to go on. */
    public const WARM_UP_SECONDS = 600;

    /** The sets from the most recent finished session of a cardio exercise, at any gym. */
    public function lastCardio(int $uid, int $exerciseId): ?array
    {
        $cands = $this->db->all(
            "SELECT we.id, w.started_at, w.unit FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id
             WHERE we.user_id=? AND we.exercise_id=? AND w.status='completed'
             ORDER BY w.started_at DESC LIMIT 5",
            [$uid, $exerciseId]
        );
        foreach ($cands as $c) {
            $sets = $this->db->all('SELECT duration_s, distance_m, level FROM workout_sets WHERE workout_exercise_id=? AND done=1 AND duration_s>0 ORDER BY pos', [$c['id']]);
            if ($sets) {
                return [
                    'date' => to_iso($c['started_at']),
                    'unit' => $c['unit'],
                    'sets' => array_map(static fn($s) => [
                        'duration_s' => (int) $s['duration_s'],
                        'distance_m' => $s['distance_m'] === null ? null : (float) $s['distance_m'],
                        'level' => $s['level'] === null ? null : (float) $s['level'],
                    ], $sets),
                ];
            }
        }
        return null;
    }

    /**
     * A cardio exercise as one timed set. The target is the time you did last
     * time, to the minute, or WARM_UP_SECONDS the first time.
     */
    public function cardioBlock(int $uid, array $gym, array $ex): array
    {
        $last = $this->lastCardio($uid, $ex['id']);
        $seconds = $last ? array_sum(array_column($last['sets'], 'duration_s')) : 0;
        $target = $seconds > 0 ? max(60, (int) round($seconds / 60) * 60) : self::WARM_UP_SECONDS;
        $min = intdiv($target, 60);
        return [
            'exercise_id' => $ex['id'],
            'name' => $ex['name'],
            'kind' => $ex['kind'],
            'pattern' => $ex['pattern'],
            'variant_key' => Catalog::variantKey($ex['id'], $ex['kind'], $gym['id']),
            'target_sets' => 1,
            'rep_min' => 1,
            'rep_max' => 1,
            'rest_seconds' => 0,
            'target_seconds' => $target,
            'suggested_weight' => null,
            'suggested_reps' => null,
            'action' => 'warm_up',
            'reason' => $last ? "$min minutes, the same as last time." : "$min minutes at an easy pace to get warm before lifting.",
            'previous' => $last,
            'minutes' => $min + 1,
        ];
    }

    /**
     * A stretch (#138) as timed holds: one, or two (left then right) for a
     * stretch done on each side. No weights and no progression.
     */
    public function stretchBlock(array $gym, array $ex): array
    {
        $perSide = !empty($ex['per_side']);
        $holds = $perSide ? 2 : 1;
        $sec = Catalog::STRETCH_SECONDS;
        $dynamic = $ex['pattern'] === 'dynamic_stretch';
        return [
            'exercise_id' => $ex['id'],
            'name' => $ex['name'],
            'kind' => $ex['kind'],
            'pattern' => $ex['pattern'],
            'variant_key' => Catalog::variantKey($ex['id'], $ex['kind'], $gym['id']),
            'target_sets' => $holds,
            'rep_min' => 1,
            'rep_max' => 1,
            'rest_seconds' => 0,
            'target_seconds' => $sec,
            'per_side' => $perSide,
            'suggested_weight' => null,
            'suggested_reps' => null,
            'action' => 'stretch',
            'reason' => $dynamic
                ? "$sec seconds of easy, controlled movement" . ($perSide ? ' on each side' : '') . ', to loosen up before lifting.'
                : "Hold $sec seconds" . ($perSide ? ' on each side' : '') . ', breathing slowly. A gentle stretch, never painful.',
            'previous' => null,
            // Holds plus a little time to get into position.
            'minutes' => round($holds * ($sec + 15) / 60, 2),
        ];
    }

    /**
     * Slots for a custom day of picked muscle groups (#154): a required first
     * lift for each muscle, then a second optional one each, so the time limit
     * trims the extras first. Each slot tries the movement patterns that work
     * that muscle, compound ones first; "other" exercises come last, so a
     * muscle like forearms still gets something.
     *
     * @param string[] $muscles
     */
    public static function customSlots(array $muscles): array
    {
        $first = [];
        $second = [];
        foreach ($muscles as $m) {
            $patterns = [];
            foreach (Catalog::exercises() as $e) {
                if (in_array($m, $e[5], true) && !Catalog::isTimed($e[2]) && !in_array($e[4], ['cardio', 'other'], true)) {
                    $patterns[$e[4]] = in_array($e[4], Catalog::COMPOUND, true) ? 0 : 1;
                }
            }
            asort($patterns);
            $patterns = array_keys($patterns);
            $patterns[] = 'other';
            $first[] = ["m_{$m}_1", $patterns, $m, true];
            $second[] = ["m_{$m}_2", $patterns, $m, false];
        }
        return array_merge($first, $second);
    }

    /**
     * Stretches for a planned workout (#138): the ones that best cover the
     * muscles its lifts work, each a different area. With no lifts planned,
     * the usual first choices.
     *
     * @param array<string, float> $worked muscle => planned sets
     */
    private function pickStretches(array $gym, array $cands, array $worked, int $count): array
    {
        $picked = [];
        $weight = $worked;
        while (count($picked) < $count && $cands) {
            usort($cands, static function ($a, $b) use ($weight) {
                $score = static function ($ex) use ($weight) {
                    $s = 0.0;
                    foreach ($ex['muscles_main'] as $m) {
                        $s += $weight[$m] ?? 0;
                    }
                    foreach ($ex['muscles_assist'] as $m) {
                        $s += 0.25 * ($weight[$m] ?? 0);
                    }
                    return $s;
                };
                return [-$score($a), $a['priority'], $a['name']] <=> [-$score($b), $b['priority'], $b['name']];
            });
            $ex = array_shift($cands);
            // Spread the stretches out: an area already covered counts for little now.
            foreach ($ex['muscles_main'] as $m) {
                if (isset($weight[$m])) {
                    $weight[$m] *= 0.15;
                }
            }
            $picked[] = $this->stretchBlock($gym, $ex);
        }
        return $picked;
    }

    /**
     * The warm-up for a generated workout: a cardio machine the gym has,
     * preferring the one used most recently for a warm-up. Null when the gym
     * has none.
     */
    private function warmUp(array $user, array $gym, array $by, int $lockedId, array $avoid): ?array
    {
        $cands = $by['cardio'] ?? [];
        if (!$cands) {
            return null;
        }
        $byId = array_column($cands, null, 'id');
        if ($lockedId && isset($byId[$lockedId])) {
            return $this->cardioBlock((int) $user['id'], $gym, $byId[$lockedId]) + ['locked' => true];
        }
        $last = [];
        foreach ($this->db->all(
            "SELECT we.exercise_id, MAX(w.started_at) AS at FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id JOIN exercises e ON e.id=we.exercise_id
             WHERE we.user_id=? AND w.status='completed' AND e.pattern='cardio' GROUP BY we.exercise_id",
            [$user['id']]
        ) as $r) {
            $last[(int) $r['exercise_id']] = $r['at'];
        }
        usort($cands, static fn($a, $b) => [isset($avoid[$a['id']]) ? 1 : 0, isset($last[$a['id']]) ? 0 : 1, $last[$b['id']] ?? '', $a['priority'], $a['name']]
            <=> [isset($avoid[$b['id']]) ? 1 : 0, isset($last[$b['id']]) ? 0 : 1, $last[$a['id']] ?? '', $b['priority'], $b['name']]);
        return $this->cardioBlock((int) $user['id'], $gym, $cands[0]) + ['locked' => false];
    }

    /** Exercises the gym's equipment allows, grouped by movement pattern, best pick first. */
    private function available(int $uid, array $gym, bool $bodyweightOnly): array
    {
        $by = [];
        foreach (Catalog::forUser($this->db, $uid) as $ex) {
            if (Catalog::supports($ex, $gym['equipment'], $bodyweightOnly)) {
                $by[$ex['pattern']][] = $ex;
            }
        }
        return $by;
    }

    /**
     * @param array $opts day_type, minutes, locked (slot key => exercise id),
     *                    avoid (exercise ids to steer away from), bodyweight_only,
     *                    warm_up (start with a cardio warm-up), stretches (#138:
     *                    cooldown stretches after lifting, and dynamic stretches
     *                    after the warm-up when warm_up is on too), now (unix time)
     */
    public function generate(array $user, array $gym, array $opts = []): array
    {
        $uid = (int) $user['id'];
        $now = (int) ($opts['now'] ?? time());
        // The lifter's time zone, so "yesterday" means their yesterday.
        try {
            $zone = new \DateTimeZone(is_string($opts['timezone'] ?? null) ? $opts['timezone'] : 'UTC');
        } catch (\Exception $e) {
            $zone = new \DateTimeZone('UTC');
        }
        $minutes = max(15, min(180, (int) ($opts['minutes'] ?? $user['minutes'])));
        $dayType = $opts['day_type'] ?? null;
        // Muscle groups picked by the lifter (#154): a custom day built for just those.
        $muscles = array_values(array_intersect(array_keys(Catalog::MUSCLES), is_array($opts['muscles'] ?? null) ? $opts['muscles'] : []));
        $template = null;
        if ($dayType === 'custom' && $muscles) {
            $template = self::customSlots($muscles);
        }
        $stats = $this->muscleStats($uid, $now);
        // What today calls for (#357): the default when no workout type was picked.
        $recommendation = $this->recommend($user, $now, $zone, $stats);
        if ($template === null && (!is_string($dayType) || !isset(self::TEMPLATES[$dayType]))) {
            $dayType = $recommendation['day_type'];
        }
        $locked = is_array($opts['locked'] ?? null) ? $opts['locked'] : [];
        $avoid = array_flip(array_map('intval', is_array($opts['avoid'] ?? null) ? $opts['avoid'] : []));
        $recent = $this->recentUse($uid, $now);
        $bodyweightOnly = ($opts['bodyweight_only'] ?? false) === true;
        // How the last comparable workouts felt (#198) nudges the number of sets, never weights or reps.
        $effort = $template === null ? $this->effortTrend($uid, $dayType, $now) : null;
        $effortChanged = false;
        $by = $this->available($uid, $gym, $bodyweightOnly);
        $equipmentContext = $bodyweightOnly ? 'without equipment' : 'with the equipment at ' . $gym['name'];
        $byId = [];
        foreach ($by as $list) {
            foreach ($list as $ex) {
                $byId[$ex['id']] = $ex;
            }
        }

        // Required slots keep their order. Optional ones go to recovered muscles
        // first, then to whichever muscle has had the fewest sets this week.
        $goalKey = $user['goal'] ?? 'muscle';
        $slots = $template ?? self::TEMPLATES[$dayType];
        if ($goalKey === 'powerlifting' && $template === null && $dayType === 'pull') {
            // Powerlifting (#192): Pull days lead with the deadlift.
            array_unshift($slots, ['deadlift', ['hinge'], 'hamstrings', true]);
        }
        // Variety (#211): the first required slot for each muscle is an anchor; the rest support it.
        $variety = isset(self::VARIETY[$user['variety'] ?? '']) ? $user['variety'] : 'mixed';
        $anchors = [];
        $anchorMuscles = [];
        foreach ($slots as $slot) {
            if ($slot[3] && !isset($anchorMuscles[$slot[2]])) {
                $anchorMuscles[$slot[2]] = true;
                $anchors[$slot[0]] = true;
            }
        }
        $lastDone = $variety === 'steady' ? [] : $this->lastDone($uid);
        $required = [];
        $optional = [];
        foreach ($slots as $i => $slot) {
            $slot[] = $i;
            if ($slot[3]) {
                $required[] = $slot;
            } else {
                $optional[] = $slot;
            }
        }
        usort($optional, static function ($a, $b) use ($stats) {
            $ta = $stats[$a[2]]['recovery'] < 50 ? 1 : 0;
            $tb = $stats[$b[2]]['recovery'] < 50 ? 1 : 0;
            return [$ta, $stats[$a[2]]['weekly_sets'], $a[4]] <=> [$tb, $stats[$b[2]]['weekly_sets'], $b[4]];
        });

        $chosen = [];
        $blocks = [];
        $skipped = [];
        $total = 0.0;
        $warm = null;
        $stretches = ($opts['stretches'] ?? false) === true;
        $warmUpAsked = ($opts['warm_up'] ?? false) === true;
        // Without a cardio machine (bodyweight only, or a gym with none) the
        // warm-up is dynamic stretches on their own, which need no equipment.
        $noMachine = $bodyweightOnly || empty($by['cardio']);
        $wantDynamic = $warmUpAsked && ($stretches || $noMachine);
        // Leave room for up to three stretches at each end while choosing lifts; the real time is added below.
        $stretchReserve = ($stretches ? 3 : 0) + ($wantDynamic ? 3 : 0);
        $total += $stretchReserve;
        $worked = [];
        if (($opts['warm_up'] ?? false) === true && !$bodyweightOnly) {
            // Regenerate is for different lifts, so it does not rotate the warm-up machine.
            $warm = $this->warmUp($user, $gym, $by, isset($locked['warmup']) ? (int) $locked['warmup'] : 0, []);
            if ($warm) {
                $warm['slot'] = 'warmup';
                $blocks[] = $warm;
                $chosen[$warm['exercise_id']] = true;
                $total += $warm['minutes'];
            }
        }
        foreach (array_merge($required, $optional) as $slot) {
            [$key, $patterns, $muscle, $isRequired] = $slot;
            $onlyMuscle = $template !== null; // a picked muscle slot only takes exercises that work it
            $pick = null;
            $how = 'default';
            $lockId = isset($locked[$key]) ? (int) $locked[$key] : 0;
            if ($lockId && isset($byId[$lockId]) && !isset($chosen[$lockId])) {
                $pick = $byId[$lockId];
                $how = 'locked';
            } else {
                $cands = [];
                // Powerlifting (#192): the competition lift for this slot comes first, whatever else applies.
                // Get started: the easiest beginner lift comes first in the same way, and nothing else is offered.
                $power = $goalKey === 'powerlifting' && $template === null ? array_flip(self::powerPrefs($dayType, $patterns))
                    : ($goalKey === 'starter' ? array_flip(self::starterPrefs($patterns)) : []);
                // Variety (#211): steady slots repeat recent lifts so progression continues; rotating
                // slots prefer the qualifying lift done least recently (never done first).
                $rotate = $variety !== 'steady' && !isset($anchors[$key]);
                $rank = function (array $ex, int $pi, bool $rotate) use ($avoid, $power, $recent, $lastDone): array {
                    return [
                        isset($avoid[$ex['id']]) ? 1 + $avoid[$ex['id']] : 0, // Regenerate (#211): rejected ones last, earliest-rejected first
                        $power ? ($power[$ex['slug'] ?? ''] ?? 99) : 0,
                        $pi,                                                   // preferred movement pattern first
                        $rotate ? 0 : (isset($recent[$ex['id']]) ? 0 : 1),
                        $rotate ? ($lastDone[$ex['id']] ?? 0) : -($recent[$ex['id']] ?? 0),
                        $ex['priority'],
                        $ex['name'],
                        $ex,
                    ];
                };
                foreach ($patterns as $pi => $pattern) {
                    foreach ($by[$pattern] ?? [] as $ex) {
                        if (isset($chosen[$ex['id']]) || ($onlyMuscle && !in_array($muscle, $ex['muscles_main'], true))) {
                            continue;
                        }
                        $cands[] = [$ex, $pi];
                    }
                }
                $cands = array_map(static fn($c) => $rank($c[0], $c[1], $rotate), $cands);
                if ($goalKey === 'starter') {
                    // Get started: beginner lifts only. A slot without one is left out rather than filled with something hard.
                    $cands = array_values(array_filter($cands, static fn($c) => self::starterFriendly($c[7])));
                    if (!$cands) {
                        continue;
                    }
                }
                if ($cands) {
                    $sort = static fn(array &$list) => usort($list, static fn($a, $b) => array_slice($a, 0, 7) <=> array_slice($b, 0, 7));
                    $sort($cands);
                    $pick = $cands[0][7];
                    if (!$rotate && $variety === 'varied' && !$avoid && isset($recent[$pick['id']]) && $this->anchorRun($uid, $dayType, $pick['id'])) {
                        // Varied (#211): this main lift has led its last few sessions, so rotate it too.
                        $cands = array_map(fn($c) => $rank($c[7], (int) $c[2], true), $cands);
                        $sort($cands);
                        if ($cands[0][7]['id'] !== $pick['id'] && !($power && isset($power[$pick['slug'] ?? '']))) {
                            $pick = $cands[0][7];
                            $rotate = true;
                        }
                    }
                    if ($power && isset($power[$pick['slug'] ?? ''])) {
                        $how = $goalKey === 'starter' ? 'starter' : 'power';
                    }
                    if ($how === 'power' || $how === 'starter') {
                        // keeps its goal's reason
                    } elseif ($avoid && isset($avoid[$pick['id']])) {
                        $how = 'cycled';
                    } elseif ($avoid) {
                        $how = 'rotated';
                    } elseif ($rotate) {
                        $how = 'variety';
                    } elseif (isset($recent[$pick['id']])) {
                        $how = 'recent';
                    }
                }
            }
            if (!$pick) {
                if ($isRequired && !$bodyweightOnly) {
                    $skipped[] = 'No ' . strtolower(Catalog::PATTERNS[$patterns[0]]) . " option $equipmentContext.";
                }
                continue;
            }
            $tired = $stats[$muscle]['recovery'] < 50;
            $block = $this->block($user, $gym, $pick, $tired, bodyweightOnly: $bodyweightOnly);
            if ($effort === 'hard' && !$tired && $block['target_sets'] > 2) {
                // Already one set down for recovery? Then not another.
                $block['target_sets']--;
                $effortChanged = true;
            } elseif ($effort === 'light' && $isRequired && $stats[$muscle]['recovery'] >= 80 && $block['target_sets'] < self::EFFORT_MAX_SETS) {
                // Main lifts only, for well-recovered muscles; the time budget below still applies.
                $block['target_sets']++;
                $effortChanged = true;
            }
            $block['minutes'] = round(($block['target_sets'] * (45 + $block['rest_seconds']) + 90) / 60, 1);
            if ($goalKey === 'starter' && $how !== 'locked' && count($blocks) - ($warm ? 1 : 0) >= self::STARTER_MAX_LIFTS) {
                continue; // Get started: a short first workout
            }
            if (count($blocks) - ($warm ? 1 : 0) >= 3 && $total + $block['minutes'] > $minutes) {
                if ($how === 'locked') {
                    // Locked exercises always stay, even if they run the session long.
                } else {
                    continue;
                }
            }
            $label = strtolower(Catalog::PATTERNS[$pick['pattern']]);
            $mLabel = Catalog::MUSCLES[$muscle];
            if ($how === 'locked') {
                $why = 'You locked this in.';
            } elseif ($how === 'starter') {
                $why = 'An easy lift to learn on your own, for getting started.';
            } elseif ($how === 'power') {
                $why = $pick['slug'] === self::powerPrefs($dayType, $patterns)[0]
                    ? 'A competition lift for powerlifting.'
                    : "The closest to the competition lift $equipmentContext.";
            } elseif ($how === 'recent') {
                $days = self::daysBetween($recent[$pick['id']], $now, $zone);
                $when = $days <= 0 ? 'today' : ($days === 1 ? 'yesterday' : "$days days ago");
                $why = "You did this $when, so repeating it keeps your progression moving.";
            } elseif ($how === 'rotated') {
                $why = "A different $label option, as you asked.";
            } elseif ($how === 'cycled') {
                $why = "You've seen every $label option here, so this starts the list again.";
            } elseif ($how === 'variety') {
                $last = $lastDone[$pick['id']] ?? null;
                $days = $last ? self::daysBetween($last, $now, $zone) : null;
                $why = 'Rotated in for variety' . ($days === null ? ': new to you.' : ($days <= 0 ? '.' : ", last done $days day" . ($days === 1 ? '' : 's') . ' ago.'));
            } elseif ($isRequired) {
                $why = "First choice for $label $equipmentContext.";
            } else {
                $why = "Added because $mLabel has had little work this week (" . self::fmt((float) $stats[$muscle]['weekly_sets']) . ' sets).';
            }
            if ($tired) {
                $why .= ' Estimated recovery for ' . strtolower($mLabel) . " is {$stats[$muscle]['recovery']}%, so this gets one set fewer.";
            }
            $block['slot'] = $key;
            $block['locked'] = $how === 'locked';
            $block['reason'] = $why . ' ' . $block['reason'];
            $blocks[] = $block;
            $chosen[$pick['id']] = true;
            $total += $block['minutes'];
            foreach ($pick['muscles_main'] as $m) {
                $worked[$m] = ($worked[$m] ?? 0) + $block['target_sets'];
            }
            foreach ($pick['muscles_assist'] as $m) {
                $worked[$m] = ($worked[$m] ?? 0) + 0.5 * $block['target_sets'];
            }
        }

        // Stretches (#138): cardio warm-up → dynamic stretches → lifting → cooldown stretches.
        // Two or three at each end: three when the lifts work at least three
        // areas hard (3+ planned sets each), two for a narrower or short workout.
        $total -= $stretchReserve;
        $hardAreas = count(array_filter($worked, static fn($sets) => $sets >= 3));
        $perEnd = $minutes > 30 && $hardAreas >= 3 ? 3 : 2;
        $dynamicCount = $wantDynamic ? $perEnd : 0;
        $cooldownCount = $stretches ? $perEnd : 0;
        if ($dynamicCount) {
            $dynamic = $this->pickStretches($gym, $by['dynamic_stretch'] ?? [], $worked, $dynamicCount);
            foreach ($dynamic as $i => &$d) {
                $d['slot'] = 'dynamic' . ($i + 1);
                $d['locked'] = false;
                $total += $d['minutes'];
            }
            unset($d);
            array_splice($blocks, $warm ? 1 : 0, 0, $dynamic);
        }
        if ($cooldownCount) {
            foreach ($this->pickStretches($gym, $by['static_stretch'] ?? [], $worked, $cooldownCount) as $i => $c) {
                $c['slot'] = 'cooldown' . ($i + 1);
                $c['locked'] = false;
                $blocks[] = $c;
                $total += $c['minutes'];
            }
        }

        return [
            'day_type' => $dayType,
            'day_label' => self::DAY_LABELS[$dayType],
            'muscles' => $template !== null ? $muscles : [],
            'gym_id' => $gym['id'],
            'gym_name' => $gym['name'],
            'bodyweight_only' => $bodyweightOnly,
            'warm_up' => $warm !== null || $dynamicCount > 0,
            // Every workout can warm up: on a cardio machine when there is one, otherwise with dynamic stretches.
            'warm_up_available' => true,
            'warm_up_kind' => $noMachine ? 'stretches' : 'cardio',
            'stretches' => $stretches,
            'unit' => $user['unit'],
            'minutes' => $minutes,
            'est_minutes' => (int) round($total),
            'exercises' => $blocks,
            'skipped' => $skipped,
            'recovery' => $stats,
            'recommendation' => $recommendation,
            // Said once for the whole workout when effort ratings changed it (#198).
            'effort_note' => $effortChanged
                ? ($effort === 'hard'
                    ? 'Your recent ' . strtolower(self::DAY_LABELS[$dayType]) . ' workouts felt hard, so this one has fewer sets.'
                    : 'Your recent ' . strtolower(self::DAY_LABELS[$dayType]) . ' workouts felt light, so the main lifts get an extra set.')
                : null,
        ];
    }

    /** Swap candidates: same movement first, then other lifts for the same main muscle. */
    public function alternatives(int $uid, array $gym, int $exerciseId, array $exclude = [], bool $bodyweightOnly = false): array
    {
        $by = $this->available($uid, $gym, $bodyweightOnly);
        $all = Catalog::forUser($this->db, $uid, true);
        $target = null;
        foreach ($all as $ex) {
            if ($ex['id'] === $exerciseId) {
                $target = $ex;
            }
        }
        if (!$target) {
            throw new HttpError(404, 'Exercise not found.');
        }
        $skip = array_flip(array_map('intval', $exclude));
        $skip[$exerciseId] = true;
        $same = [];
        $related = [];
        foreach ($by as $pattern => $list) {
            foreach ($list as $ex) {
                if (isset($skip[$ex['id']])) {
                    continue;
                }
                if ($pattern === $target['pattern'] && $pattern !== 'other') {
                    $same[] = $ex;
                } elseif (Catalog::isTimed($target['kind']) || Catalog::isTimed($ex['kind'])) {
                    continue; // a stretch or cardio only swaps for its own kind
                } elseif ($ex['compound'] === $target['compound'] && array_intersect($ex['muscles_main'], $target['muscles_main'])) {
                    $related[] = $ex;
                }
            }
        }
        $sort = static fn($a, $b) => [$a['priority'], $a['name']] <=> [$b['priority'], $b['name']];
        usort($same, $sort);
        usort($related, $sort);
        $out = [];
        foreach ($same as $ex) {
            $out[] = ['exercise_id' => $ex['id'], 'match' => 'Same movement'];
        }
        foreach ($related as $ex) {
            $out[] = ['exercise_id' => $ex['id'], 'match' => 'Same main muscle'];
        }
        return array_slice($out, 0, 15);
    }
}
