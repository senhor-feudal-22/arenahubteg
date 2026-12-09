<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/auth.php';

$pdo = getPDO();
$user = requireAuth($pdo);
$input = requirePostMethod();

$allowedStatuses = ['online', 'away', 'dnd', 'invisible'];
$status = isset($input['status']) ? cleanText($input['status'], 20) : $user['status'];
if (!in_array($status, $allowedStatuses, true)) {
    jsonError('Status inválido.', 422);
}

$customStatus = isset($input['custom_status']) ? cleanText($input['custom_status'], 120) : $user['custom_status'];
$micMuted = isset($input['mic_muted']) ? (!empty($input['mic_muted']) ? 1 : 0) : $user['mic_muted'];
$deafened = isset($input['deafened']) ? (!empty($input['deafened']) ? 1 : 0) : $user['deafened'];

if ($deafened === 1) {
    $micMuted = 1;
}

$pdo->prepare(
    "UPDATE users SET status = ?, custom_status = ?, mic_muted = ?, deafened = ?, last_seen_at = NOW() WHERE id = ?"
)->execute([$status, $customStatus, $micMuted, $deafened, $user['id']]);

// Sincroniza mic/deafen caso esteja em call de voz
$pdo->prepare("UPDATE voice_presence SET is_muted = ?, is_deafened = ?, is_speaking = CASE WHEN ? = 1 THEN 0 ELSE is_speaking END WHERE user_id = ?")
    ->execute([$micMuted, $deafened, $micMuted, $user['id']]);

jsonSuccess([
    'user' => getCurrentUser($pdo),
]);
