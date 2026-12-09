<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $q = cleanText($_GET['q'] ?? '', 60);

    // Busca novos usuarios para adicionar como amigo
    if ($q !== '') {
        $like = '%' . $q . '%';
        $stmt = $pdo->prepare(
            "SELECT u.id, u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url, u.status, u.custom_status,
                    EXISTS(SELECT 1 FROM friendships f WHERE f.user_id = ? AND f.friend_id = u.id AND f.status = 'accepted') AS is_friend
             FROM users u
             WHERE u.id <> ? AND u.is_bot = 0
               AND (u.username LIKE ? OR u.display_name LIKE ?)
             ORDER BY u.display_name ASC
             LIMIT 12"
        );
        $stmt->execute([$user['id'], $user['id'], $like, $like]);
        $results = $stmt->fetchAll();
        foreach ($results as &$r) {
            $r['id'] = (int) $r['id'];
            $r['is_friend'] = (int) $r['is_friend'] === 1;
        }
        jsonSuccess(['users' => $results]);
    }

    $stmt = $pdo->prepare(
        "SELECT u.id, u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url,
                u.status, u.custom_status, u.playing_game_id,
                g.title AS playing_game_title,
                vp.channel_id AS voice_channel_id,
                c.name AS voice_channel_name,
                c.server_id AS voice_server_id,
                (SELECT COUNT(*) FROM direct_messages dm
                 WHERE dm.sender_id = u.id AND dm.receiver_id = ? AND dm.is_read = 0) AS unread_dm
         FROM friendships f
         INNER JOIN users u ON u.id = f.friend_id
         LEFT JOIN games g ON g.id = u.playing_game_id
         LEFT JOIN voice_presence vp ON vp.user_id = u.id
              AND (u.id IN (2, 4, 6) OR vp.last_heartbeat >= DATE_SUB(NOW(), INTERVAL 45 SECOND))
         LEFT JOIN channels c ON c.id = vp.channel_id
         WHERE f.user_id = ? AND f.status = 'accepted'
         ORDER BY (u.playing_game_id IS NOT NULL) DESC,
                  FIELD(u.status, 'online', 'away', 'dnd', 'invisible'),
                  u.display_name ASC"
    );
    $stmt->execute([$user['id'], $user['id']]);
    $friends = $stmt->fetchAll();

    foreach ($friends as &$fr) {
        $fr['id'] = (int) $fr['id'];
        $fr['playing_game_id'] = $fr['playing_game_id'] !== null ? (int) $fr['playing_game_id'] : null;
        $fr['voice_channel_id'] = $fr['voice_channel_id'] !== null ? (int) $fr['voice_channel_id'] : null;
        $fr['voice_server_id'] = $fr['voice_server_id'] !== null ? (int) $fr['voice_server_id'] : null;
        $fr['unread_dm'] = (int) $fr['unread_dm'];
    }

    jsonSuccess(['friends' => $friends]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'add':
        $friendId = (int) ($input['friend_id'] ?? 0);
        $username = strtolower(cleanText($input['username'] ?? '', 32));

        if ($friendId <= 0 && $username !== '') {
            $uStmt = $pdo->prepare("SELECT id FROM users WHERE username = ? AND is_bot = 0 LIMIT 1");
            $uStmt->execute([$username]);
            $friendId = (int) $uStmt->fetchColumn();
        }

        if ($friendId <= 0 || $friendId === $user['id']) {
            jsonError('Usuário não encontrado para adicionar.', 404);
        }

        $chk = $pdo->prepare("SELECT id, display_name FROM users WHERE id = ? AND is_bot = 0 LIMIT 1");
        $chk->execute([$friendId]);
        $target = $chk->fetch();
        if (!$target) {
            jsonError('Usuário inválido.', 404);
        }

        $pdo->prepare("INSERT IGNORE INTO friendships (user_id, friend_id, status) VALUES (?, ?, 'accepted'), (?, ?, 'accepted')")
            ->execute([$user['id'], $friendId, $friendId, $user['id']]);

        jsonSuccess(['message' => "{$target['display_name']} foi adicionado à sua lista de amigos!"]);

    case 'remove':
        $friendId = (int) ($input['friend_id'] ?? 0);
        $pdo->prepare("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)")
            ->execute([$user['id'], $friendId, $friendId, $user['id']]);
        jsonSuccess(['message' => 'Amigo removido.']);

    default:
        jsonError('Ação inválida em friends.', 400);
}
