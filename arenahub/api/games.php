<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $gameId = (int) ($_GET['id'] ?? 0);

    // Detalhes completos de um jogo
    if ($gameId > 0) {
        $stmt = $pdo->prepare(
            "SELECT g.*,
                    ROUND(g.price * (100 - g.discount_percent) / 100, 2) AS final_price,
                    CASE WHEN l.id IS NOT NULL THEN 1 ELSE 0 END AS owned,
                    COALESCE(l.hours_played, 0) AS hours_played,
                    l.last_played_at,
                    COALESCE(l.installed, 0) AS installed
             FROM games g
             LEFT JOIN library l ON l.game_id = g.id AND l.user_id = ?
             WHERE g.id = ?
             LIMIT 1"
        );
        $stmt->execute([$user['id'], $gameId]);
        $game = $stmt->fetch();
        if (!$game) {
            jsonError('Jogo não encontrado.', 404);
        }

        $ssStmt = $pdo->prepare("SELECT id, title, caption, scene_type, palette FROM game_screenshots WHERE game_id = ? ORDER BY sort_order ASC, id ASC");
        $ssStmt->execute([$gameId]);
        $screenshots = $ssStmt->fetchAll();

        $tagStmt = $pdo->prepare("SELECT tag FROM game_tags WHERE game_id = ? ORDER BY id ASC");
        $tagStmt->execute([$gameId]);
        $tags = array_column($tagStmt->fetchAll(), 'tag');

        $revStmt = $pdo->prepare(
            "SELECT r.id, r.user_id, r.rating, r.recommended, r.comment, r.helpful_up, r.helpful_down, r.created_at,
                    u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url
             FROM reviews r
             INNER JOIN users u ON u.id = r.user_id
             WHERE r.game_id = ?
             ORDER BY r.helpful_up DESC, r.created_at DESC"
        );
        $revStmt->execute([$gameId]);
        $reviews = $revStmt->fetchAll();

        $achStmt = $pdo->prepare(
            "SELECT a.*, COALESCE(ua.progress, 0) AS progress, COALESCE(ua.unlocked, 0) AS unlocked, ua.unlocked_at
             FROM achievements a
             LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
             WHERE a.game_id = ?
             ORDER BY a.id ASC"
        );
        $achStmt->execute([$user['id'], $gameId]);
        $achievements = $achStmt->fetchAll();

        $avgRating = 0.0;
        if (count($reviews) > 0) {
            $avgRating = round(array_sum(array_column($reviews, 'rating')) / count($reviews), 1);
        }

        $game['id'] = (int) $game['id'];
        $game['price'] = (float) $game['price'];
        $game['final_price'] = (float) $game['final_price'];
        $game['discount_percent'] = (int) $game['discount_percent'];
        $game['owned'] = (int) $game['owned'] === 1;
        $game['hours_played'] = (float) $game['hours_played'];

        jsonSuccess([
            'game' => $game,
            'screenshots' => $screenshots,
            'tags' => $tags,
            'reviews' => $reviews,
            'avg_rating' => $avgRating,
            'achievements' => $achievements,
        ]);
    }

    // Aba Conquistas globais do usuario
    if (!empty($_GET['achievements'])) {
        $stmt = $pdo->prepare(
            "SELECT a.id, a.game_id, a.title, a.description, a.icon, a.points, a.rarity, a.target_progress,
                    g.title AS game_title, g.cover_theme, g.cover_icon,
                    COALESCE(ua.progress, 0) AS progress,
                    COALESCE(ua.unlocked, 0) AS unlocked,
                    ua.unlocked_at,
                    CASE WHEN l.id IS NOT NULL THEN 1 ELSE 0 END AS owned
             FROM achievements a
             INNER JOIN games g ON g.id = a.game_id
             LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = ?
             LEFT JOIN library l ON l.game_id = a.game_id AND l.user_id = ?
             ORDER BY unlocked DESC, owned DESC, a.points DESC"
        );
        $stmt->execute([$user['id'], $user['id']]);
        $items = $stmt->fetchAll();

        $totalPoints = 0;
        $unlockedCount = 0;
        foreach ($items as &$item) {
            $item['unlocked'] = (int) $item['unlocked'] === 1;
            $item['progress'] = (int) $item['progress'];
            $item['target_progress'] = (int) $item['target_progress'];
            $item['points'] = (int) $item['points'];
            $item['owned'] = (int) $item['owned'] === 1;
            if ($item['unlocked']) {
                $totalPoints += $item['points'];
                $unlockedCount++;
            }
        }

        jsonSuccess([
            'achievements' => $items,
            'summary' => [
                'total' => count($items),
                'unlocked' => $unlockedCount,
                'points' => $totalPoints,
            ],
        ]);
    }

    // Biblioteca do usuario
    if (!empty($_GET['library'])) {
        $stmt = $pdo->prepare(
            "SELECT g.*, l.hours_played, l.last_played_at, l.installed, l.acquired_at,
                    (SELECT COUNT(*) FROM achievements a WHERE a.game_id = g.id) AS total_achievements,
                    (SELECT COUNT(*) FROM user_achievements ua
                     INNER JOIN achievements a2 ON a2.id = ua.achievement_id
                     WHERE a2.game_id = g.id AND ua.user_id = ? AND ua.unlocked = 1) AS unlocked_achievements
             FROM library l
             INNER JOIN games g ON g.id = l.game_id
             WHERE l.user_id = ?
             ORDER BY COALESCE(l.last_played_at, l.acquired_at) DESC"
        );
        $stmt->execute([$user['id'], $user['id']]);
        $games = $stmt->fetchAll();
        foreach ($games as &$g) {
            $g['id'] = (int) $g['id'];
            $g['hours_played'] = (float) $g['hours_played'];
            $g['total_achievements'] = (int) $g['total_achievements'];
            $g['unlocked_achievements'] = (int) $g['unlocked_achievements'];
        }
        jsonSuccess(['games' => $games]);
    }

    // Catalogo da Loja com busca e filtro SQL no servidor
    $q = cleanText($_GET['q'] ?? '', 80);
    $genre = cleanText($_GET['genre'] ?? '', 48);
    $section = cleanText($_GET['section'] ?? '', 32);

    $where = ['1=1'];
    $params = [$user['id']];

    if ($q !== '') {
        $where[] = "(g.title LIKE ? OR g.subtitle LIKE ? OR g.developer LIKE ? OR g.genre LIKE ? OR EXISTS (SELECT 1 FROM game_tags gt WHERE gt.game_id = g.id AND gt.tag LIKE ?))";
        $like = '%' . $q . '%';
        array_push($params, $like, $like, $like, $like, $like);
    }
    if ($genre !== '' && $genre !== 'Todos') {
        $where[] = "g.genre = ?";
        $params[] = $genre;
    }
    if ($section === 'promotions') {
        $where[] = "g.discount_percent > 0";
    } elseif ($section === 'featured') {
        $where[] = "g.is_featured = 1";
    } elseif ($section === 'popular') {
        $where[] = "g.is_popular = 1";
    } elseif ($section === 'recommended') {
        $where[] = "g.is_recommended = 1";
    } elseif ($section === 'releases') {
        $where[] = "g.is_new_release = 1";
    }

    $sql = "SELECT g.*,
                   ROUND(g.price * (100 - g.discount_percent) / 100, 2) AS final_price,
                   CASE WHEN l.id IS NOT NULL THEN 1 ELSE 0 END AS owned,
                   COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.game_id = g.id), 4.5) AS avg_rating
            FROM games g
            LEFT JOIN library l ON l.game_id = g.id AND l.user_id = ?
            WHERE " . implode(' AND ', $where) . "
            ORDER BY g.is_featured DESC, g.discount_percent DESC, g.release_date DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $games = $stmt->fetchAll();

    // Carrega tags em lote
    $tagsMap = [];
    $tagRows = $pdo->query("SELECT game_id, tag FROM game_tags ORDER BY id ASC")->fetchAll();
    foreach ($tagRows as $tr) {
        $tagsMap[(int) $tr['game_id']][] = $tr['tag'];
    }

    foreach ($games as &$g) {
        $g['id'] = (int) $g['id'];
        $g['price'] = (float) $g['price'];
        $g['final_price'] = (float) $g['final_price'];
        $g['discount_percent'] = (int) $g['discount_percent'];
        $g['is_featured'] = (int) $g['is_featured'] === 1;
        $g['is_popular'] = (int) $g['is_popular'] === 1;
        $g['is_recommended'] = (int) $g['is_recommended'] === 1;
        $g['is_new_release'] = (int) $g['is_new_release'] === 1;
        $g['owned'] = (int) $g['owned'] === 1;
        $g['avg_rating'] = (float) $g['avg_rating'];
        $g['tags'] = $tagsMap[$g['id']] ?? [];
    }

    $genresStmt = $pdo->query("SELECT DISTINCT genre FROM games ORDER BY genre ASC");
    $genres = array_column($genresStmt->fetchAll(), 'genre');

    jsonSuccess([
        'games' => $games,
        'genres' => $genres,
    ]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'buy':
        $gameIds = $input['game_ids'] ?? null;
        if (!is_array($gameIds)) {
            $singleId = (int) ($input['game_id'] ?? 0);
            $gameIds = $singleId > 0 ? [$singleId] : [];
        }
        $gameIds = array_values(array_unique(array_filter(array_map('intval', $gameIds), fn($v) => $v > 0)));
        if (count($gameIds) === 0) {
            jsonError('Selecione pelo menos um jogo para comprar.', 422);
        }

        $paymentMethod = cleanText($input['payment_method'] ?? 'Carteira ArenaHub', 40) ?: 'Carteira ArenaHub';

        $pdo->beginTransaction();
        try {
            $purchased = [];
            foreach ($gameIds as $gid) {
                $gStmt = $pdo->prepare(
                    "SELECT id, title, price, discount_percent,
                            ROUND(price * (100 - discount_percent) / 100, 2) AS final_price
                     FROM games WHERE id = ? LIMIT 1"
                );
                $gStmt->execute([$gid]);
                $game = $gStmt->fetch();
                if (!$game) {
                    continue;
                }

                $ownStmt = $pdo->prepare("SELECT id FROM library WHERE user_id = ? AND game_id = ? LIMIT 1");
                $ownStmt->execute([$user['id'], $gid]);
                if ($ownStmt->fetch()) {
                    continue;
                }

                $pdo->prepare(
                    "INSERT INTO purchases (user_id, game_id, price_paid, discount_applied, payment_method)
                     VALUES (?, ?, ?, ?, ?)"
                )->execute([$user['id'], $gid, $game['final_price'], $game['discount_percent'], $paymentMethod]);

                $pdo->prepare(
                    "INSERT INTO library (user_id, game_id, hours_played, installed)
                     VALUES (?, ?, 0.00, 1)"
                )->execute([$user['id'], $gid]);

                $purchased[] = [
                    'id' => (int) $game['id'],
                    'title' => $game['title'],
                    'price_paid' => (float) $game['final_price'],
                ];
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            jsonError('Erro ao finalizar a compra no banco de dados.', 500);
        }

        if (count($purchased) === 0) {
            jsonError('Os jogos selecionados já estão na sua biblioteca.', 409);
        }

        jsonSuccess([
            'purchased' => $purchased,
            'message' => 'Compra concluída! Os jogos foram adicionados à sua biblioteca.',
        ], 201);

    case 'play':
        $gameId = (int) ($input['game_id'] ?? 0);
        $stmt = $pdo->prepare(
            "SELECT g.id, g.title, g.engine_type, g.cover_theme, g.cover_icon
             FROM library l
             INNER JOIN games g ON g.id = l.game_id
             WHERE l.user_id = ? AND l.game_id = ?
             LIMIT 1"
        );
        $stmt->execute([$user['id'], $gameId]);
        $game = $stmt->fetch();
        if (!$game) {
            jsonError('Você precisa possuir este jogo na biblioteca para jogar.', 403);
        }

        $pdo->prepare("UPDATE users SET playing_game_id = ?, last_seen_at = NOW() WHERE id = ?")
            ->execute([$gameId, $user['id']]);
        $pdo->prepare("UPDATE library SET last_played_at = NOW(), hours_played = hours_played + 0.10 WHERE user_id = ? AND game_id = ?")
            ->execute([$user['id'], $gameId]);

        // Verifica conquistas associadas ao jogo ao iniciar
        $unlocked = [];
        $achStmt = $pdo->prepare("SELECT id FROM achievements WHERE game_id = ? ORDER BY id ASC LIMIT 1");
        $achStmt->execute([$gameId]);
        $firstAch = $achStmt->fetchColumn();
        if ($firstAch) {
            $res = unlockAchievementIfNeeded($pdo, $user['id'], (int) $firstAch, 1);
            if ($res) {
                $unlocked[] = $res;
            }
        }

        jsonSuccess([
            'user' => getCurrentUser($pdo),
            'game' => $game,
            'unlocked_achievements' => $unlocked,
        ]);

    case 'stop_play':
        $minutes = max(1, min(600, (int) ($input['minutes'] ?? 5)));
        $hoursToAdd = round($minutes / 60, 2);
        $currentGameId = $user['playing_game_id'];

        if ($currentGameId) {
            $pdo->prepare("UPDATE library SET hours_played = hours_played + ?, last_played_at = NOW() WHERE user_id = ? AND game_id = ?")
                ->execute([$hoursToAdd, $user['id'], $currentGameId]);
        }
        $pdo->prepare("UPDATE users SET playing_game_id = NULL WHERE id = ?")
            ->execute([$user['id']]);

        jsonSuccess([
            'user' => getCurrentUser($pdo),
            'hours_added' => $hoursToAdd,
        ]);

    case 'review':
        $gameId = (int) ($input['game_id'] ?? 0);
        $rating = max(1, min(5, (int) ($input['rating'] ?? 5)));
        $recommended = !empty($input['recommended']) ? 1 : 0;
        $comment = cleanText($input['comment'] ?? '', 1000);

        if ($gameId <= 0 || mb_strlen($comment, 'UTF-8') < 5) {
            jsonError('Escreva uma análise com pelo menos 5 caracteres.', 422);
        }

        $gCheck = $pdo->prepare("SELECT id FROM games WHERE id = ? LIMIT 1");
        $gCheck->execute([$gameId]);
        if (!$gCheck->fetch()) {
            jsonError('Jogo não encontrado.', 404);
        }

        $upsert = $pdo->prepare(
            "INSERT INTO reviews (user_id, game_id, rating, recommended, comment)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE rating = VALUES(rating), recommended = VALUES(recommended), comment = VALUES(comment), created_at = NOW()"
        );
        $upsert->execute([$user['id'], $gameId, $rating, $recommended, $comment]);

        jsonSuccess(['message' => 'Análise publicada com sucesso!']);

    case 'vote_review':
        $reviewId = (int) ($input['review_id'] ?? 0);
        $vote = cleanText($input['vote'] ?? 'up', 8);
        if ($reviewId <= 0 || !in_array($vote, ['up', 'down'], true)) {
            jsonError('Voto inválido.', 422);
        }

        $col = $vote === 'up' ? 'helpful_up' : 'helpful_down';
        $pdo->prepare("UPDATE reviews SET {$col} = {$col} + 1 WHERE id = ?")->execute([$reviewId]);
        $row = $pdo->prepare("SELECT id, helpful_up, helpful_down FROM reviews WHERE id = ?");
        $row->execute([$reviewId]);

        jsonSuccess(['review' => $row->fetch()]);

    default:
        jsonError('Ação inválida em games.', 400);
}
