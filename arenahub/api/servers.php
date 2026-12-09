<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->prepare(
        "SELECT s.id, s.name, s.description, s.icon_emoji, s.icon_color, s.owner_id, sm.role,
                (SELECT COUNT(*) FROM server_members sm2 WHERE sm2.server_id = s.id) AS member_count
         FROM servers s
         INNER JOIN server_members sm ON sm.server_id = s.id AND sm.user_id = ?
         ORDER BY s.id ASC"
    );
    $stmt->execute([$user['id']]);
    $servers = $stmt->fetchAll();

    foreach ($servers as &$srv) {
        $srv['id'] = (int) $srv['id'];
        $srv['owner_id'] = (int) $srv['owner_id'];
        $srv['member_count'] = (int) $srv['member_count'];

        $chStmt = $pdo->prepare(
            "SELECT c.id, c.server_id, c.name, c.category, c.type, c.topic, c.position
             FROM channels c
             WHERE c.server_id = ?
             ORDER BY c.position ASC, c.id ASC"
        );
        $chStmt->execute([$srv['id']]);
        $channels = $chStmt->fetchAll();
        foreach ($channels as &$ch) {
            $ch['id'] = (int) $ch['id'];
            $ch['server_id'] = (int) $ch['server_id'];
        }
        $srv['channels'] = $channels;
    }

    jsonSuccess(['servers' => $servers]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'create':
        $name = cleanText($input['name'] ?? '', 60);
        $description = cleanText($input['description'] ?? 'Comunidade criada no ArenaHub', 200);
        $emoji = cleanText($input['icon_emoji'] ?? '🎮', 16) ?: '🎮';
        $color = cleanText($input['icon_color'] ?? '#7c4dff', 32);

        if (mb_strlen($name, 'UTF-8') < 2) {
            jsonError('O nome do servidor deve ter pelo menos 2 caracteres.', 422);
        }
        if (!preg_match('/^#[0-9a-fA-F]{6}$/', $color)) {
            $color = '#7c4dff';
        }

        $pdo->beginTransaction();
        try {
            $ins = $pdo->prepare(
                "INSERT INTO servers (name, description, icon_emoji, icon_color, owner_id)
                 VALUES (?, ?, ?, ?, ?)"
            );
            $ins->execute([$name, $description, $emoji, $color, $user['id']]);
            $serverId = (int) $pdo->lastInsertId();

            $pdo->prepare("INSERT INTO server_members (server_id, user_id, role) VALUES (?, ?, 'owner')")
                ->execute([$serverId, $user['id']]);
            // Adiciona ArenaBot no novo servidor
            $pdo->prepare("INSERT IGNORE INTO server_members (server_id, user_id, role) VALUES (?, 8, 'admin')")
                ->execute([$serverId]);

            $defaultChannels = [
                ['geral', 'Texto', 'text', 'Bate-papo principal de ' . $name, 1],
                ['clipes', 'Texto', 'text', 'Envie seus melhores clipes e capturas', 2],
                ['procurando-duo', 'Texto', 'text', 'Monte seu duo ou squad aqui', 3],
                ['Lobby Principal', 'Voz', 'voice', 'Canal de voz aberto', 4],
                ['Squad 1', 'Voz', 'voice', 'Sala tática 1', 5],
                ['Squad 2', 'Voz', 'voice', 'Sala tática 2', 6],
            ];
            $chIns = $pdo->prepare(
                "INSERT INTO channels (server_id, name, category, type, topic, position)
                 VALUES (?, ?, ?, ?, ?, ?)"
            );
            $firstChannelId = 0;
            foreach ($defaultChannels as $idx => $dc) {
                $chIns->execute([$serverId, $dc[0], $dc[1], $dc[2], $dc[3], $dc[4]]);
                if ($idx === 0) {
                    $firstChannelId = (int) $pdo->lastInsertId();
                }
            }

            if ($firstChannelId > 0) {
                $pdo->prepare("INSERT INTO messages (channel_id, user_id, content) VALUES (?, 8, ?)")
                    ->execute([$firstChannelId, "Servidor **{$name}** criado! 🎮 Bem-vindos ao canal #geral."]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            jsonError('Erro ao criar servidor.', 500);
        }

        jsonSuccess([
            'server_id' => $serverId,
            'first_channel_id' => $firstChannelId,
            'message' => 'Servidor criado com sucesso!',
        ], 201);

    case 'join':
        $serverId = (int) ($input['server_id'] ?? 0);
        $sStmt = $pdo->prepare("SELECT id, name FROM servers WHERE id = ? LIMIT 1");
        $sStmt->execute([$serverId]);
        $srv = $sStmt->fetch();
        if (!$srv) {
            jsonError('Servidor não encontrado.', 404);
        }

        $pdo->prepare("INSERT IGNORE INTO server_members (server_id, user_id, role) VALUES (?, ?, 'member')")
            ->execute([$serverId, $user['id']]);
        jsonSuccess(['message' => "Você entrou em {$srv['name']}!"]);

    default:
        jsonError('Ação inválida em servers.', 400);
}
