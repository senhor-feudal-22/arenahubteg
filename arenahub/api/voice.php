<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

function getVoiceChannelSnapshot(PDO $pdo, int $channelId): array
{
    // Remove presencas reais expiradas (> 45s sem heartbeat), mantendo participantes demo simulados (ids 2, 4, 6)
    $pdo->exec("DELETE FROM voice_presence WHERE user_id NOT IN (2, 4, 6) AND last_heartbeat < DATE_SUB(NOW(), INTERVAL 45 SECOND)");

    $stmt = $pdo->prepare(
        "SELECT vp.channel_id, vp.user_id, vp.is_muted, vp.is_deafened, vp.is_speaking, vp.is_screen_sharing,
                vp.joined_at, u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url, u.status,
                g.title AS playing_game_title
         FROM voice_presence vp
         INNER JOIN users u ON u.id = vp.user_id
         LEFT JOIN games g ON g.id = u.playing_game_id
         WHERE vp.channel_id = ?
         ORDER BY vp.joined_at ASC"
    );
    $stmt->execute([$channelId]);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$r) {
        $r['channel_id'] = (int) $r['channel_id'];
        $r['user_id'] = (int) $r['user_id'];
        $r['is_muted'] = (int) $r['is_muted'] === 1;
        $r['is_deafened'] = (int) $r['is_deafened'] === 1;
        $r['is_speaking'] = (int) $r['is_speaking'] === 1;
        $r['is_screen_sharing'] = (int) $r['is_screen_sharing'] === 1;
    }

    return $rows;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $channelId = (int) ($_GET['channel_id'] ?? 0);
    if ($channelId > 0) {
        $channel = ensureChannelAccess($pdo, $channelId, $user['id']);
        jsonSuccess([
            'channel' => $channel,
            'participants' => getVoiceChannelSnapshot($pdo, $channelId),
        ]);
    }

    // Presenca atual do usuario logado
    $stmt = $pdo->prepare(
        "SELECT vp.*, c.name AS channel_name, c.server_id, s.name AS server_name
         FROM voice_presence vp
         INNER JOIN channels c ON c.id = vp.channel_id
         INNER JOIN servers s ON s.id = c.server_id
         WHERE vp.user_id = ?
         LIMIT 1"
    );
    $stmt->execute([$user['id']]);
    $mine = $stmt->fetch();
    $participants = $mine ? getVoiceChannelSnapshot($pdo, (int) $mine['channel_id']) : [];

    jsonSuccess([
        'active_voice' => $mine ?: null,
        'participants' => $participants,
    ]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'join':
        $channelId = (int) ($input['channel_id'] ?? 0);
        $channel = ensureChannelAccess($pdo, $channelId, $user['id']);
        if ($channel['type'] !== 'voice') {
            jsonError('Selecione um canal de voz válido.', 400);
        }

        $ins = $pdo->prepare(
            "INSERT INTO voice_presence (channel_id, user_id, is_muted, is_deafened, is_speaking, is_screen_sharing, joined_at, last_heartbeat)
             VALUES (?, ?, ?, ?, ?, 0, NOW(), NOW())
             ON DUPLICATE KEY UPDATE
               channel_id = VALUES(channel_id),
               is_muted = VALUES(is_muted),
               is_deafened = VALUES(is_deafened),
               joined_at = NOW(),
               last_heartbeat = NOW()"
        );
        $speaking = $user['mic_muted'] ? 0 : 1;
        $ins->execute([$channelId, $user['id'], $user['mic_muted'], $user['deafened'], $speaking]);

        jsonSuccess([
            'channel' => $channel,
            'participants' => getVoiceChannelSnapshot($pdo, $channelId),
        ]);

    case 'leave':
        $pdo->prepare("DELETE FROM voice_presence WHERE user_id = ?")->execute([$user['id']]);
        jsonSuccess(['message' => 'Desconectado do canal de voz.']);

    case 'heartbeat':
        $isMuted = !empty($input['is_muted']) ? 1 : 0;
        $isDeafened = !empty($input['is_deafened']) ? 1 : 0;
        $isScreenSharing = !empty($input['is_screen_sharing']) ? 1 : 0;
        $isSpeaking = (!$isMuted && !$isDeafened && !empty($input['is_speaking'])) ? 1 : 0;

        $pdo->prepare(
            "UPDATE voice_presence
             SET is_muted = ?, is_deafened = ?, is_speaking = ?, is_screen_sharing = ?, last_heartbeat = NOW()
             WHERE user_id = ?"
        )->execute([$isMuted, $isDeafened, $isSpeaking, $isScreenSharing, $user['id']]);

        // Alterna fala simulada entre participantes demo no mesmo canal
        $cur = $pdo->prepare("SELECT channel_id FROM voice_presence WHERE user_id = ? LIMIT 1");
        $cur->execute([$user['id']]);
        $channelId = (int) $cur->fetchColumn();

        if ($channelId > 0) {
            $pdo->prepare(
                "UPDATE voice_presence
                 SET is_speaking = CASE WHEN RAND() > 0.45 THEN 1 ELSE 0 END,
                     last_heartbeat = DATE_ADD(NOW(), INTERVAL 5 MINUTE)
                 WHERE channel_id = ? AND user_id IN (2, 4, 6)"
            )->execute([$channelId]);
        }

        jsonSuccess([
            'channel_id' => $channelId,
            'participants' => $channelId > 0 ? getVoiceChannelSnapshot($pdo, $channelId) : [],
        ]);

    default:
        jsonError('Ação inválida em voice.', 400);
}
