<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

function fetchChannelReactions(PDO $pdo, array $messageIds, int $currentUserId): array
{
    if (count($messageIds) === 0) {
        return [];
    }
    $placeholders = implode(',', array_fill(0, count($messageIds), '?'));
    $stmt = $pdo->prepare(
        "SELECT message_id, emoji, COUNT(*) AS count,
                MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS reacted_by_me
         FROM message_reactions
         WHERE message_id IN ($placeholders)
         GROUP BY message_id, emoji
         ORDER BY MIN(id) ASC"
    );
    $stmt->execute(array_merge([$currentUserId], $messageIds));
    $grouped = [];
    foreach ($stmt->fetchAll() as $row) {
        $grouped[(int) $row['message_id']][] = [
            'emoji' => $row['emoji'],
            'count' => (int) $row['count'],
            'reacted_by_me' => (int) $row['reacted_by_me'] === 1,
        ];
    }
    return $grouped;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $channelId = (int) ($_GET['channel_id'] ?? 0);
    $afterId = max(0, (int) ($_GET['after_id'] ?? 0));

    $channel = ensureChannelAccess($pdo, $channelId, $user['id']);
    if ($channel['type'] !== 'text') {
        jsonError('Este canal é de voz.', 400);
    }

    $stmt = $pdo->prepare(
        "SELECT m.id, m.channel_id, m.user_id, m.content, m.attachment_title, m.attachment_theme, m.created_at,
                u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url, u.is_bot, u.status
         FROM messages m
         INNER JOIN users u ON u.id = m.user_id
         WHERE m.channel_id = ? AND m.id > ?
         ORDER BY m.id ASC
         LIMIT 80"
    );
    $stmt->execute([$channelId, $afterId]);
    $messages = $stmt->fetchAll();

    // Atualiza reacoes dos ultimos 60 IDs do canal para manter sincronizado no polling
    $recentStmt = $pdo->prepare("SELECT id FROM messages WHERE channel_id = ? ORDER BY id DESC LIMIT 60");
    $recentStmt->execute([$channelId]);
    $recentIds = array_map('intval', array_column($recentStmt->fetchAll(), 'id'));
    $reactionsMap = fetchChannelReactions($pdo, $recentIds, $user['id']);

    foreach ($messages as &$m) {
        $m['id'] = (int) $m['id'];
        $m['channel_id'] = (int) $m['channel_id'];
        $m['user_id'] = (int) $m['user_id'];
        $m['is_bot'] = (int) $m['is_bot'] === 1;
        $m['reactions'] = $reactionsMap[$m['id']] ?? [];
    }

    // Indicador de quem esta digitando no momento
    $typingStmt = $pdo->prepare(
        "SELECT id, display_name
         FROM users
         WHERE typing_channel_id = ?
           AND id <> ?
           AND typing_at >= DATE_SUB(NOW(), INTERVAL 5 SECOND)"
    );
    $typingStmt->execute([$channelId, $user['id']]);
    $typingUsers = $typingStmt->fetchAll();

    // Membros do servidor para barra lateral/mencao
    $memStmt = $pdo->prepare(
        "SELECT u.id, u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url, u.status, u.is_bot, sm.role
         FROM server_members sm
         INNER JOIN users u ON u.id = sm.user_id
         WHERE sm.server_id = ?
         ORDER BY u.is_bot ASC, FIELD(u.status, 'online', 'away', 'dnd', 'invisible'), u.display_name ASC"
    );
    $memStmt->execute([$channel['server_id']]);
    $members = $memStmt->fetchAll();

    jsonSuccess([
        'channel' => $channel,
        'messages' => $messages,
        'reactions_map' => $reactionsMap,
        'typing_users' => $typingUsers,
        'members' => $members,
    ]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'send':
        $channelId = (int) ($input['channel_id'] ?? 0);
        $content = cleanText($input['content'] ?? '', 1500);
        $attachmentTitle = cleanText($input['attachment_title'] ?? '', 120);
        $attachmentTheme = cleanText($input['attachment_theme'] ?? '', 48);

        $channel = ensureChannelAccess($pdo, $channelId, $user['id']);
        if ($channel['type'] !== 'text') {
            jsonError('Não é possível enviar mensagens em canal de voz.', 400);
        }
        if ($content === '' && $attachmentTitle === '') {
            jsonError('Digite uma mensagem ou anexe uma captura.', 422);
        }

        $ins = $pdo->prepare(
            "INSERT INTO messages (channel_id, user_id, content, attachment_title, attachment_theme)
             VALUES (?, ?, ?, ?, ?)"
        );
        $ins->execute([
            $channelId,
            $user['id'],
            $content !== '' ? $content : 'Compartilhou uma captura de jogo:',
            $attachmentTitle !== '' ? $attachmentTitle : null,
            $attachmentTheme !== '' ? $attachmentTheme : null,
        ]);
        $newMsgId = (int) $pdo->lastInsertId();

        // Limpa estado digitando
        $pdo->prepare("UPDATE users SET typing_channel_id = NULL, typing_at = NULL WHERE id = ?")->execute([$user['id']]);

        // Resposta automatica do ArenaBot para comandos ou mencoes
        $lower = mb_strtolower($content, 'UTF-8');
        $botReply = null;
        if (str_starts_with($lower, '!ajuda')) {
            $botReply = "🤖 **Comandos do ArenaBot:** `!duo` (procurar parceiro), `!sorteio` (sortear jogo da noite), `!ping` (latência do servidor) ou mencione `@ArenaBot`.";
        } elseif (str_starts_with($lower, '!duo')) {
            $botReply = "🎯 **Procurando Duo:** {$user['display_name']} está buscando parceiro(a) para jogar! Entre no canal **Lobby Principal** ou clique no perfil ao lado.";
        } elseif (str_starts_with($lower, '!sorteio')) {
            $picks = ['Nebula Strike 🎯', 'Crimson Drift X 🏎️', 'Void Drifters 🚀', 'Chrono Forge ⚔️', 'Pixel Valkyrie ⚡'];
            $chosen = $picks[array_rand($picks)];
            $botReply = "🎲 **Roleta da Squad:** O jogo sorteado para a equipe hoje é **{$chosen}**!";
        } elseif (str_starts_with($lower, '!ping')) {
            $ms = random_int(11, 24);
            $botReply = "📡 **Pong!** Latência da comunidade: `{$ms} ms` — servidores operando em 100%.";
        } elseif (str_contains($lower, '@arenabot') || str_contains($lower, 'arenabot')) {
            $botReply = "⚡ Salve, **{$user['display_name']}**! Tô por aqui monitorando os canais. Digite `!ajuda` para ver meus comandos.";
        }

        if ($botReply !== null) {
            $pdo->prepare("INSERT INTO messages (channel_id, user_id, content) VALUES (?, 8, ?)")
                ->execute([$channelId, $botReply]);
        }

        jsonSuccess(['message_id' => $newMsgId], 201);

    case 'react':
        $messageId = (int) ($input['message_id'] ?? 0);
        $emoji = cleanText($input['emoji'] ?? '', 16);
        if ($messageId <= 0 || $emoji === '') {
            jsonError('Mensagem ou emoji inválido.', 422);
        }

        $mStmt = $pdo->prepare("SELECT channel_id FROM messages WHERE id = ? LIMIT 1");
        $mStmt->execute([$messageId]);
        $channelId = (int) $mStmt->fetchColumn();
        if ($channelId <= 0) {
            jsonError('Mensagem não encontrada.', 404);
        }
        ensureChannelAccess($pdo, $channelId, $user['id']);

        $chk = $pdo->prepare("SELECT id FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?");
        $chk->execute([$messageId, $user['id'], $emoji]);
        $existingId = $chk->fetchColumn();

        if ($existingId) {
            $pdo->prepare("DELETE FROM message_reactions WHERE id = ?")->execute([(int) $existingId]);
        } else {
            $pdo->prepare("INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)")
                ->execute([$messageId, $user['id'], $emoji]);
        }

        $reactions = fetchChannelReactions($pdo, [$messageId], $user['id']);
        jsonSuccess([
            'message_id' => $messageId,
            'reactions' => $reactions[$messageId] ?? [],
        ]);

    case 'typing':
        $channelId = (int) ($input['channel_id'] ?? 0);
        if ($channelId > 0) {
            ensureChannelAccess($pdo, $channelId, $user['id']);
            $pdo->prepare("UPDATE users SET typing_channel_id = ?, typing_at = NOW() WHERE id = ?")
                ->execute([$channelId, $user['id']]);
        } else {
            $pdo->prepare("UPDATE users SET typing_channel_id = NULL, typing_at = NULL WHERE id = ?")
                ->execute([$user['id']]);
        }
        jsonSuccess();

    default:
        jsonError('Ação inválida em messages.', 400);
}
