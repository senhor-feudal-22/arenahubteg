<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/response.php';
require_once __DIR__ . '/csrf.php';

function getCurrentUser(PDO $pdo): ?array
{
    initSession();
    $userId = (int) ($_SESSION['user_id'] ?? 0);
    if ($userId <= 0) {
        return null;
    }

    $stmt = $pdo->prepare(
        "SELECT u.id, u.username, u.display_name, u.email, u.avatar_seed, u.avatar_emoji, u.avatar_url,
                u.status, u.custom_status, u.playing_game_id, u.mic_muted, u.deafened,
                g.title AS playing_game_title
         FROM users u
         LEFT JOIN games g ON g.id = u.playing_game_id
         WHERE u.id = ? AND u.is_bot = 0
         LIMIT 1"
    );
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    if (!$user) {
        unset($_SESSION['user_id']);
        return null;
    }

    // Atualiza last_seen_at de forma leve
    $upd = $pdo->prepare("UPDATE users SET last_seen_at = NOW() WHERE id = ?");
    $upd->execute([$userId]);

    $user['id'] = (int) $user['id'];
    $user['playing_game_id'] = $user['playing_game_id'] !== null ? (int) $user['playing_game_id'] : null;
    $user['mic_muted'] = (int) $user['mic_muted'];
    $user['deafened'] = (int) $user['deafened'];

    return $user;
}

function requireAuth(PDO $pdo): array
{
    $user = getCurrentUser($pdo);
    if (!$user) {
        jsonError('Sessão expirada ou usuário não autenticado.', 401);
    }
    return $user;
}

function requirePostMethod(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonError('Método não permitido.', 405);
    }
    $input = getJsonInput();
    verifyCsrfToken($input);
    return $input;
}

function ensureServerMember(PDO $pdo, int $serverId, int $userId): array
{
    $stmt = $pdo->prepare(
        "SELECT id, role FROM server_members WHERE server_id = ? AND user_id = ? LIMIT 1"
    );
    $stmt->execute([$serverId, $userId]);
    $member = $stmt->fetch();
    if (!$member) {
        jsonError('Você não tem permissão para acessar este servidor.', 403);
    }
    return $member;
}

function ensureChannelAccess(PDO $pdo, int $channelId, int $userId): array
{
    $stmt = $pdo->prepare(
        "SELECT c.id, c.server_id, c.name, c.category, c.type, c.topic, sm.role
         FROM channels c
         INNER JOIN server_members sm ON sm.server_id = c.server_id AND sm.user_id = ?
         WHERE c.id = ?
         LIMIT 1"
    );
    $stmt->execute([$userId, $channelId]);
    $channel = $stmt->fetch();
    if (!$channel) {
        jsonError('Canal não encontrado ou acesso negado.', 403);
    }
    $channel['id'] = (int) $channel['id'];
    $channel['server_id'] = (int) $channel['server_id'];
    return $channel;
}

function unlockAchievementIfNeeded(PDO $pdo, int $userId, int $achievementId, int $increment = 1): ?array
{
    $stmt = $pdo->prepare("SELECT id, title, description, icon, points, rarity, target_progress FROM achievements WHERE id = ?");
    $stmt->execute([$achievementId]);
    $ach = $stmt->fetch();
    if (!$ach) {
        return null;
    }
    $target = max(1, (int) $ach['target_progress']);

    $check = $pdo->prepare("SELECT id, progress, unlocked FROM user_achievements WHERE user_id = ? AND achievement_id = ?");
    $check->execute([$userId, $achievementId]);
    $row = $check->fetch();

    if ($row && (int) $row['unlocked'] === 1) {
        return null;
    }

    $currentProgress = $row ? (int) $row['progress'] : 0;
    $newProgress = min($target, $currentProgress + $increment);
    $nowUnlocked = $newProgress >= $target ? 1 : 0;

    if ($row) {
        $upd = $pdo->prepare(
            "UPDATE user_achievements
             SET progress = ?, unlocked = ?, unlocked_at = CASE WHEN ? = 1 THEN NOW() ELSE NULL END
             WHERE id = ?"
        );
        $upd->execute([$newProgress, $nowUnlocked, $nowUnlocked, (int) $row['id']]);
    } else {
        $ins = $pdo->prepare(
            "INSERT INTO user_achievements (user_id, achievement_id, progress, unlocked, unlocked_at)
             VALUES (?, ?, ?, ?, CASE WHEN ? = 1 THEN NOW() ELSE NULL END)"
        );
        $ins->execute([$userId, $achievementId, $newProgress, $nowUnlocked, $nowUnlocked]);
    }

    if ($nowUnlocked === 1) {
        return [
            'id' => (int) $ach['id'],
            'title' => $ach['title'],
            'icon' => $ach['icon'],
            'points' => (int) $ach['points'],
            'rarity' => $ach['rarity'],
        ];
    }

    return null;
}
