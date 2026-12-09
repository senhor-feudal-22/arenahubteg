<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $friendId = (int) ($_GET['friend_id'] ?? 0);

    if ($friendId <= 0) {
        // Lista conversas recentes com contagem de nao lidas
        $stmt = $pdo->prepare(
            "SELECT u.id, u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url, u.status, u.custom_status, u.is_bot,
                    (SELECT COUNT(*) FROM direct_messages dm
                     WHERE dm.sender_id = u.id AND dm.receiver_id = ? AND dm.is_read = 0) AS unread_count,
                    (SELECT dm2.content FROM direct_messages dm2
                     WHERE (dm2.sender_id = u.id AND dm2.receiver_id = ?)
                        OR (dm2.sender_id = ? AND dm2.receiver_id = u.id)
                     ORDER BY dm2.id DESC LIMIT 1) AS last_message,
                    (SELECT dm3.created_at FROM direct_messages dm3
                     WHERE (dm3.sender_id = u.id AND dm3.receiver_id = ?)
                        OR (dm3.sender_id = ? AND dm3.receiver_id = u.id)
                     ORDER BY dm3.id DESC LIMIT 1) AS last_message_at
             FROM users u
             WHERE u.id <> ?
               AND (
                   EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = ? AND f.friend_id = u.id AND f.status = 'accepted')
                   OR EXISTS (SELECT 1 FROM direct_messages dm4
                              WHERE (dm4.sender_id = u.id AND dm4.receiver_id = ?)
                                 OR (dm4.sender_id = ? AND dm4.receiver_id = u.id))
               )
             ORDER BY unread_count DESC, last_message_at DESC, u.display_name ASC"
        );
        $uid = $user['id'];
        $stmt->execute([$uid, $uid, $uid, $uid, $uid, $uid, $uid, $uid, $uid]);
        $conversations = $stmt->fetchAll();
        $totalUnread = 0;
        foreach ($conversations as &$c) {
            $c['id'] = (int) $c['id'];
            $c['unread_count'] = (int) $c['unread_count'];
            $c['is_bot'] = (int) $c['is_bot'] === 1;
            $totalUnread += $c['unread_count'];
        }
        jsonSuccess([
            'conversations' => $conversations,
            'total_unread' => $totalUnread,
        ]);
    }

    // Conversa especifica com friendId
    $fStmt = $pdo->prepare(
        "SELECT u.id, u.username, u.display_name, u.avatar_seed, u.avatar_emoji, u.avatar_url, u.status, u.custom_status, u.is_bot,
                g.title AS playing_game_title
         FROM users u
         LEFT JOIN games g ON g.id = u.playing_game_id
         WHERE u.id = ? LIMIT 1"
    );
    $fStmt->execute([$friendId]);
    $friend = $fStmt->fetch();
    if (!$friend) {
        jsonError('Usuário não encontrado.', 404);
    }

    $afterId = max(0, (int) ($_GET['after_id'] ?? 0));
    $msgStmt = $pdo->prepare(
        "SELECT dm.id, dm.sender_id, dm.receiver_id, dm.content, dm.attachment_title, dm.attachment_theme, dm.is_read, dm.created_at
         FROM direct_messages dm
         WHERE ((dm.sender_id = ? AND dm.receiver_id = ?) OR (dm.sender_id = ? AND dm.receiver_id = ?))
           AND dm.id > ?
         ORDER BY dm.id ASC
         LIMIT 100"
    );
    $msgStmt->execute([$user['id'], $friendId, $friendId, $user['id'], $afterId]);
    $messages = $msgStmt->fetchAll();

    // Marca mensagens recebidas como lidas
    $pdo->prepare("UPDATE direct_messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0")
        ->execute([$friendId, $user['id']]);

    foreach ($messages as &$m) {
        $m['id'] = (int) $m['id'];
        $m['sender_id'] = (int) $m['sender_id'];
        $m['receiver_id'] = (int) $m['receiver_id'];
        $m['is_read'] = (int) $m['is_read'] === 1;
    }

    jsonSuccess([
        'friend' => $friend,
        'messages' => $messages,
    ]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'send':
        $receiverId = (int) ($input['receiver_id'] ?? 0);
        $content = cleanText($input['content'] ?? '', 1500);
        $attachmentTitle = cleanText($input['attachment_title'] ?? '', 120);
        $attachmentTheme = cleanText($input['attachment_theme'] ?? '', 48);

        if ($receiverId <= 0 || $receiverId === $user['id']) {
            jsonError('Destinatário inválido.', 422);
        }
        if ($content === '' && $attachmentTitle === '') {
            jsonError('Escreva uma mensagem ou selecione uma mídia.', 422);
        }

        $chk = $pdo->prepare("SELECT id, status, is_bot FROM users WHERE id = ? LIMIT 1");
        $chk->execute([$receiverId]);
        $target = $chk->fetch();
        if (!$target) {
            jsonError('Destinatário não encontrado.', 404);
        }

        $ins = $pdo->prepare(
            "INSERT INTO direct_messages (sender_id, receiver_id, content, attachment_title, attachment_theme, is_read)
             VALUES (?, ?, ?, ?, ?, 0)"
        );
        $ins->execute([
            $user['id'],
            $receiverId,
            $content !== '' ? $content : 'Enviou uma captura de tela:',
            $attachmentTitle !== '' ? $attachmentTitle : null,
            $attachmentTheme !== '' ? $attachmentTheme : null,
        ]);

        jsonSuccess([
            'message_id' => (int) $pdo->lastInsertId(),
            'should_simulate_reply' => ($target['status'] !== 'invisible' && $receiverId <= 8),
        ], 201);

    case 'simulate_reply':
        $friendId = (int) ($input['friend_id'] ?? 0);
        $lastText = mb_strtolower(cleanText($input['last_text'] ?? '', 300), 'UTF-8');

        $chk = $pdo->prepare("SELECT id, display_name, status, playing_game_id FROM users WHERE id = ? AND id <= 8 AND id <> ? LIMIT 1");
        $chk->execute([$friendId, $user['id']]);
        $friend = $chk->fetch();
        if (!$friend || $friend['status'] === 'invisible') {
            jsonSuccess(['replied' => false]);
        }

        if (str_contains($lastText, 'call') || str_contains($lastText, 'voz') || str_contains($lastText, 'entrar')) {
            $reply = 'Bora! Já tô no canal de voz, só clicar em "Entrar na call" na barra de amigos 🎧';
        } elseif (str_contains($lastText, 'jogar') || str_contains($lastText, 'bora') || str_contains($lastText, 'duo')) {
            $reply = 'Fechou demais! Tô só ajustando minha loadout aqui, me dá 1 minuto 🚀';
        } elseif (str_contains($lastText, 'oi') || str_contains($lastText, 'olá') || str_contains($lastText, 'salve') || str_contains($lastText, 'e ai')) {
            $reply = "Salve {$user['display_name']}! Tudo certo por aí? Vamos puxar uma partida hoje?";
        } else {
            $pool = [
                'Boa! Curti a ideia 🔥',
                'Tô dentro, só chamar quando estiver pronto!',
                'Acabei de ver sua mensagem aqui, bora combinar no Lobby Principal!',
                'Top demais! Depois olha as promoções novas na loja 👀',
            ];
            $reply = $pool[array_rand($pool)];
        }

        $pdo->prepare(
            "INSERT INTO direct_messages (sender_id, receiver_id, content, is_read)
             VALUES (?, ?, ?, 1)"
        )->execute([$friendId, $user['id'], $reply]);

        jsonSuccess(['replied' => true]);

    default:
        jsonError('Ação inválida em dms.', 400);
}
