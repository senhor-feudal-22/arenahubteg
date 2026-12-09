<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $serverId = (int) ($_GET['server_id'] ?? 0);
    if ($serverId <= 0) {
        jsonError('server_id obrigatório.', 422);
    }

    ensureServerMember($pdo, $serverId, $user['id']);

    $stmt = $pdo->prepare(
        "SELECT id, server_id, name, category, type, topic, position
         FROM channels
         WHERE server_id = ?
         ORDER BY position ASC, id ASC"
    );
    $stmt->execute([$serverId]);
    $channels = $stmt->fetchAll();

    // Participantes ativos em voz neste servidor
    $vpStmt = $pdo->prepare(
        "SELECT vp.channel_id, vp.user_id, vp.is_muted, vp.is_deafened, vp.is_speaking, vp.is_screen_sharing,
                u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url
         FROM voice_presence vp
         INNER JOIN channels c ON c.id = vp.channel_id
         INNER JOIN users u ON u.id = vp.user_id
         WHERE c.server_id = ?
           AND (vp.user_id IN (2, 4, 6) OR vp.last_heartbeat >= DATE_SUB(NOW(), INTERVAL 45 SECOND))
         ORDER BY vp.joined_at ASC"
    );
    $vpStmt->execute([$serverId]);
    $voiceParticipants = [];
    foreach ($vpStmt->fetchAll() as $vp) {
        $vp['channel_id'] = (int) $vp['channel_id'];
        $vp['user_id'] = (int) $vp['user_id'];
        $vp['is_muted'] = (int) $vp['is_muted'] === 1;
        $vp['is_deafened'] = (int) $vp['is_deafened'] === 1;
        $vp['is_speaking'] = (int) $vp['is_speaking'] === 1;
        $vp['is_screen_sharing'] = (int) $vp['is_screen_sharing'] === 1;
        $voiceParticipants[$vp['channel_id']][] = $vp;
    }

    foreach ($channels as &$ch) {
        $ch['id'] = (int) $ch['id'];
        $ch['server_id'] = (int) $ch['server_id'];
        $ch['voice_users'] = $voiceParticipants[$ch['id']] ?? [];
    }

    jsonSuccess(['channels' => $channels]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? 'create', 32);

if ($action === 'create') {
    $serverId = (int) ($input['server_id'] ?? 0);
    $name = cleanText($input['name'] ?? '', 64);
    $type = ($input['type'] ?? 'text') === 'voice' ? 'voice' : 'text';
    $category = $type === 'voice' ? 'Voz' : 'Texto';
    $topic = cleanText($input['topic'] ?? '', 180);

    $member = ensureServerMember($pdo, $serverId, $user['id']);
    if (!in_array($member['role'], ['owner', 'admin'], true)) {
        jsonError('Apenas administradores do servidor podem criar canais.', 403);
    }
    if (mb_strlen($name, 'UTF-8') < 2) {
        jsonError('Nome do canal muito curto.', 422);
    }
    if ($type === 'text') {
        $name = strtolower(preg_replace('/\s+/', '-', $name) ?? $name);
    }

    $posStmt = $pdo->prepare("SELECT COALESCE(MAX(position), 0) + 1 FROM channels WHERE server_id = ?");
    $posStmt->execute([$serverId]);
    $pos = (int) $posStmt->fetchColumn();

    $ins = $pdo->prepare(
        "INSERT INTO channels (server_id, name, category, type, topic, position)
         VALUES (?, ?, ?, ?, ?, ?)"
    );
    $ins->execute([$serverId, $name, $category, $type, $topic, $pos]);

    jsonSuccess([
        'channel_id' => (int) $pdo->lastInsertId(),
        'message' => 'Canal criado!',
    ], 201);
}

jsonError('Ação inválida em channels.', 400);
