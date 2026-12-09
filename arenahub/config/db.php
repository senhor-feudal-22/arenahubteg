<?php
declare(strict_types=1);

/**
 * Configuracao central de conexao com o banco MySQL/MariaDB (XAMPP).
 * Altere apenas este arquivo ao publicar em producao.
 */
define('DB_HOST', '127.0.0.1');
define('DB_PORT', '3306');
define('DB_NAME', 'arenahub');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_CHARSET', 'utf8mb4');

/**
 * Retorna instancia singleton PDO configurada com prepared statements reais.
 */
function getPDO(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    ensureSeedPasswordHashes($pdo);
    ensureSchemaUpgrades($pdo);

    return $pdo;
}

/**
 * Garante que os usuarios de demonstracao importados via database.sql
 * recebam um hash bcrypt valido via password_hash() no primeiro acesso.
 */
function ensureSeedPasswordHashes(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    try {
        $stmt = $pdo->query("SELECT COUNT(*) FROM users WHERE password_hash = '__DEMO_SEED__'");
        $pending = (int) $stmt->fetchColumn();
        if ($pending > 0) {
            $hash = password_hash('arenahub123', PASSWORD_DEFAULT);
            $upd = $pdo->prepare("UPDATE users SET password_hash = ? WHERE password_hash = '__DEMO_SEED__'");
            $upd->execute([$hash]);
        }
    } catch (Throwable $e) {
        // Ignora caso a tabela ainda nao exista
    }
}

/**
 * Garante compatibilidade caso o usuario ja tenha importado uma versao anterior do database.sql.
 */
function ensureSchemaUpgrades(PDO $pdo): void
{
    static $upgraded = false;
    if ($upgraded) {
        return;
    }
    $upgraded = true;

    try {
        $colAvatar = $pdo->query("SHOW COLUMNS FROM users LIKE 'avatar_url'")->fetch();
        if (!$colAvatar) {
            $pdo->exec("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(255) NULL AFTER avatar_emoji");
        }
        $colEngine = $pdo->query("SHOW COLUMNS FROM games LIKE 'engine_type'")->fetch();
        if (!$colEngine) {
            $pdo->exec("ALTER TABLE games ADD COLUMN engine_type VARCHAR(32) NOT NULL DEFAULT 'slither' AFTER genre");
        }
    } catch (Throwable $e) {
        // Ignora se as tabelas ainda estiverem sendo criadas
    }
}
