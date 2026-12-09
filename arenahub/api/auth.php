<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

try {
    $pdo = getPDO();
} catch (Throwable $e) {
    jsonError('Erro ao conectar ao banco de dados. Verifique config/db.php e se o MySQL está ativo.', 500);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $user = getCurrentUser($pdo);
    jsonSuccess([
        'authenticated' => $user !== null,
        'user' => $user,
        'csrf_token' => getCsrfToken(),
    ]);
}

// Suporte a upload multipart/form-data de foto de perfil
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !empty($_FILES['avatar'])) {
    verifyCsrfToken($_POST);
    $user = requireAuth($pdo);
    $file = $_FILES['avatar'];

    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        jsonError('Erro no upload da imagem. Verifique o arquivo selecionado.', 422);
    }
    if ((int) ($file['size'] ?? 0) > 3 * 1024 * 1024) {
        jsonError('A foto de perfil deve ter no máximo 3 MB.', 422);
    }

    $tmpPath = (string) ($file['tmp_name'] ?? '');
    if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
        jsonError('Arquivo de upload inválido.', 422);
    }

    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = $finfo ? (string) finfo_file($finfo, $tmpPath) : '';
    if ($finfo) {
        finfo_close($finfo);
    }

    $allowedMimes = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];
    if (!isset($allowedMimes[$mime])) {
        jsonError('Formato não suportado. Use JPG, PNG, WebP ou GIF.', 422);
    }

    $uploadDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'avatars';
    if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
        jsonError('Não foi possível criar a pasta de avatares.', 500);
    }

    $filename = sprintf('avatar_%d_%s.%s', $user['id'], bin2hex(random_bytes(8)), $allowedMimes[$mime]);
    $destPath = $uploadDir . DIRECTORY_SEPARATOR . $filename;
    if (!move_uploaded_file($tmpPath, $destPath)) {
        jsonError('Falha ao salvar a foto de perfil no servidor.', 500);
    }

    // Remove avatar antigo se pertencer ao diretorio local
    if (!empty($user['avatar_url']) && str_starts_with((string) $user['avatar_url'], 'uploads/avatars/')) {
        $oldPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, (string) $user['avatar_url']);
        if (is_file($oldPath)) {
            @unlink($oldPath);
        }
    }

    $relativeUrl = 'uploads/avatars/' . $filename;
    $upd = $pdo->prepare("UPDATE users SET avatar_url = ? WHERE id = ?");
    $upd->execute([$relativeUrl, $user['id']]);

    jsonSuccess([
        'user' => getCurrentUser($pdo),
        'message' => 'Foto de perfil atualizada!',
    ]);
}

$input = requirePostMethod();
$action = cleanText($input['action'] ?? '', 32);

switch ($action) {
    case 'login':
    case 'demo_login':
        if ($action === 'demo_login') {
            $identifier = 'player1';
            $password = 'arenahub123';
        } else {
            $identifier = cleanText($input['identifier'] ?? $input['username'] ?? '', 120);
            $password = (string) ($input['password'] ?? '');
        }

        if ($identifier === '' || $password === '') {
            jsonError('Informe usuário/e-mail e senha.', 422);
        }

        $stmt = $pdo->prepare(
            "SELECT id, username, display_name, email, password_hash
             FROM users
             WHERE (username = ? OR email = ?) AND is_bot = 0
             LIMIT 1"
        );
        $stmt->execute([$identifier, $identifier]);
        $userRow = $stmt->fetch();

        if (!$userRow || !password_verify($password, $userRow['password_hash'])) {
            jsonError('Credenciais inválidas. Confira seu usuário e senha.', 401);
        }

        initSession();
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $userRow['id'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        $upd = $pdo->prepare("UPDATE users SET last_seen_at = NOW() WHERE id = ?");
        $upd->execute([(int) $userRow['id']]);

        jsonSuccess([
            'user' => getCurrentUser($pdo),
            'csrf_token' => $_SESSION['csrf_token'],
        ]);

    case 'register':
        $username = strtolower(cleanText($input['username'] ?? '', 32));
        $displayName = cleanText($input['display_name'] ?? '', 48);
        $email = strtolower(cleanText($input['email'] ?? '', 120));
        $password = (string) ($input['password'] ?? '');
        $avatarEmoji = cleanText($input['avatar_emoji'] ?? '🎮', 16) ?: '🎮';
        $avatarSeed = cleanText($input['avatar_seed'] ?? 'violet-core', 64) ?: 'violet-core';

        if (!preg_match('/^[a-z0-9_]{3,24}$/', $username)) {
            jsonError('O nome de usuário deve ter de 3 a 24 caracteres (letras minúsculas, números ou _).', 422);
        }
        if ($displayName === '') {
            $displayName = $username;
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonError('Informe um endereço de e-mail válido.', 422);
        }
        if (mb_strlen($password, 'UTF-8') < 6) {
            jsonError('A senha deve ter pelo menos 6 caracteres.', 422);
        }

        $check = $pdo->prepare("SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1");
        $check->execute([$username, $email]);
        if ($check->fetch()) {
            jsonError('Nome de usuário ou e-mail já está em uso.', 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);

        $pdo->beginTransaction();
        try {
            $ins = $pdo->prepare(
                "INSERT INTO users (username, display_name, email, password_hash, avatar_seed, avatar_emoji, status, custom_status)
                 VALUES (?, ?, ?, ?, ?, ?, 'online', 'Novo jogador no ArenaHub')"
            );
            $ins->execute([$username, $displayName, $email, $hash, $avatarSeed, $avatarEmoji]);
            $newUserId = (int) $pdo->lastInsertId();

            $pdo->prepare("INSERT IGNORE INTO server_members (server_id, user_id, role) VALUES (1, ?, 'member')")
                ->execute([$newUserId]);
            $pdo->prepare("INSERT IGNORE INTO library (user_id, game_id, hours_played, installed) VALUES (?, 1, 0.00, 1), (?, 2, 0.00, 1), (?, 3, 0.00, 1), (?, 15, 0.00, 1)")
                ->execute([$newUserId, $newUserId, $newUserId, $newUserId]);
            $pdo->prepare("INSERT IGNORE INTO friendships (user_id, friend_id, status) VALUES (?, 2, 'accepted'), (2, ?, 'accepted')")
                ->execute([$newUserId, $newUserId]);

            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            jsonError('Não foi possível criar a conta.', 500);
        }

        initSession();
        session_regenerate_id(true);
        $_SESSION['user_id'] = $newUserId;
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        jsonSuccess([
            'user' => getCurrentUser($pdo),
            'csrf_token' => $_SESSION['csrf_token'],
        ], 201);

    case 'logout':
        $user = getCurrentUser($pdo);
        if ($user) {
            $pdo->prepare("DELETE FROM voice_presence WHERE user_id = ?")->execute([$user['id']]);
            $pdo->prepare("UPDATE users SET playing_game_id = NULL, typing_channel_id = NULL WHERE id = ?")->execute([$user['id']]);
        }
        initSession();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'] ?? '', $params['secure'], $params['httponly']);
        }
        session_destroy();
        initSession();
        jsonSuccess(['csrf_token' => getCsrfToken()]);

    case 'update_profile':
        $user = requireAuth($pdo);
        $displayName = cleanText($input['display_name'] ?? $user['display_name'], 48);
        $avatarEmoji = cleanText($input['avatar_emoji'] ?? $user['avatar_emoji'], 16);
        $avatarSeed = cleanText($input['avatar_seed'] ?? $user['avatar_seed'], 64);
        $customStatus = cleanText($input['custom_status'] ?? $user['custom_status'], 120);

        if (mb_strlen($displayName, 'UTF-8') < 2) {
            jsonError('O nome de exibição precisa ter pelo menos 2 caracteres.', 422);
        }

        $upd = $pdo->prepare(
            "UPDATE users SET display_name = ?, avatar_emoji = ?, avatar_seed = ?, custom_status = ? WHERE id = ?"
        );
        $upd->execute([$displayName, $avatarEmoji, $avatarSeed, $customStatus, $user['id']]);

        jsonSuccess(['user' => getCurrentUser($pdo)]);

    case 'remove_avatar':
        $user = requireAuth($pdo);
        if (!empty($user['avatar_url']) && str_starts_with((string) $user['avatar_url'], 'uploads/avatars/')) {
            $oldPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, (string) $user['avatar_url']);
            if (is_file($oldPath)) {
                @unlink($oldPath);
            }
        }
        $pdo->prepare("UPDATE users SET avatar_url = NULL WHERE id = ?")->execute([$user['id']]);
        jsonSuccess(['user' => getCurrentUser($pdo), 'message' => 'Foto removida.']);

    default:
        jsonError('Ação de autenticação desconhecida.', 400);
}
