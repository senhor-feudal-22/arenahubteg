-- ArenaHub - Banco de Dados MySQL/MariaDB
-- Compativel com XAMPP (PHP 8+ / MariaDB / MySQL 8+)

CREATE DATABASE IF NOT EXISTS `arenahub`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `arenahub`;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `voice_presence`;
DROP TABLE IF EXISTS `direct_messages`;
DROP TABLE IF EXISTS `message_reactions`;
DROP TABLE IF EXISTS `messages`;
DROP TABLE IF EXISTS `channels`;
DROP TABLE IF EXISTS `server_members`;
DROP TABLE IF EXISTS `servers`;
DROP TABLE IF EXISTS `friendships`;
DROP TABLE IF EXISTS `user_achievements`;
DROP TABLE IF EXISTS `achievements`;
DROP TABLE IF EXISTS `reviews`;
DROP TABLE IF EXISTS `purchases`;
DROP TABLE IF EXISTS `library`;
DROP TABLE IF EXISTS `game_tags`;
DROP TABLE IF EXISTS `game_screenshots`;
DROP TABLE IF EXISTS `games`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------
-- 1. Jogos (com motor jogavel .io real via engine_type)
-- ---------------------------------------------------------
CREATE TABLE `games` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(80) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `subtitle` VARCHAR(180) NOT NULL,
  `synopsis` TEXT NOT NULL,
  `developer` VARCHAR(80) NOT NULL,
  `publisher` VARCHAR(80) NOT NULL,
  `genre` VARCHAR(48) NOT NULL,
  `engine_type` VARCHAR(32) NOT NULL DEFAULT 'slither',
  `release_date` DATE NOT NULL,
  `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `discount_percent` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_popular` TINYINT(1) NOT NULL DEFAULT 0,
  `is_recommended` TINYINT(1) NOT NULL DEFAULT 0,
  `is_new_release` TINYINT(1) NOT NULL DEFAULT 0,
  `cover_theme` VARCHAR(48) NOT NULL DEFAULT 'neon-void',
  `cover_icon` VARCHAR(16) NOT NULL DEFAULT '🎮',
  `req_min_os` VARCHAR(120) NOT NULL,
  `req_min_cpu` VARCHAR(120) NOT NULL,
  `req_min_ram` VARCHAR(64) NOT NULL,
  `req_min_gpu` VARCHAR(120) NOT NULL,
  `req_rec_os` VARCHAR(120) NOT NULL,
  `req_rec_cpu` VARCHAR(120) NOT NULL,
  `req_rec_ram` VARCHAR(64) NOT NULL,
  `req_rec_gpu` VARCHAR(120) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_games_slug` (`slug`),
  KEY `idx_games_genre` (`genre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 2. Usuarios (com suporte a foto de perfil real avatar_url)
-- ---------------------------------------------------------
CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(32) NOT NULL,
  `display_name` VARCHAR(48) NOT NULL,
  `email` VARCHAR(120) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `avatar_seed` VARCHAR(64) NOT NULL DEFAULT 'violet-core',
  `avatar_emoji` VARCHAR(16) NOT NULL DEFAULT '🎮',
  `avatar_url` VARCHAR(255) NULL,
  `status` ENUM('online','away','dnd','invisible') NOT NULL DEFAULT 'online',
  `custom_status` VARCHAR(120) NOT NULL DEFAULT '',
  `playing_game_id` INT UNSIGNED NULL,
  `is_bot` TINYINT(1) NOT NULL DEFAULT 0,
  `mic_muted` TINYINT(1) NOT NULL DEFAULT 0,
  `deafened` TINYINT(1) NOT NULL DEFAULT 0,
  `typing_channel_id` INT UNSIGNED NULL,
  `typing_at` DATETIME NULL,
  `last_seen_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`),
  CONSTRAINT `fk_users_playing_game` FOREIGN KEY (`playing_game_id`) REFERENCES `games` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 3. Screenshots e Tags dos Jogos
-- ---------------------------------------------------------
CREATE TABLE `game_screenshots` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `game_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `caption` VARCHAR(200) NOT NULL,
  `scene_type` VARCHAR(48) NOT NULL DEFAULT 'combat',
  `palette` VARCHAR(48) NOT NULL DEFAULT 'violet',
  `sort_order` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_screenshots_game` (`game_id`),
  CONSTRAINT `fk_screenshots_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `game_tags` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `game_id` INT UNSIGNED NOT NULL,
  `tag` VARCHAR(40) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_game_tag` (`game_id`, `tag`),
  CONSTRAINT `fk_tags_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 4. Biblioteca, Compras, Reviews e Conquistas
-- ---------------------------------------------------------
CREATE TABLE `library` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `game_id` INT UNSIGNED NOT NULL,
  `hours_played` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `last_played_at` DATETIME NULL,
  `installed` TINYINT(1) NOT NULL DEFAULT 1,
  `acquired_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_library_user_game` (`user_id`, `game_id`),
  CONSTRAINT `fk_library_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_library_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchases` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `game_id` INT UNSIGNED NOT NULL,
  `price_paid` DECIMAL(10,2) NOT NULL,
  `discount_applied` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `payment_method` VARCHAR(40) NOT NULL DEFAULT 'Carteira ArenaHub',
  `purchased_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_purchases_user` (`user_id`),
  CONSTRAINT `fk_purchases_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_purchases_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `reviews` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `game_id` INT UNSIGNED NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `recommended` TINYINT(1) NOT NULL DEFAULT 1,
  `comment` TEXT NOT NULL,
  `helpful_up` INT UNSIGNED NOT NULL DEFAULT 0,
  `helpful_down` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_review_user_game` (`user_id`, `game_id`),
  CONSTRAINT `fk_reviews_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reviews_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `achievements` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `game_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `description` VARCHAR(220) NOT NULL,
  `icon` VARCHAR(16) NOT NULL DEFAULT '🏆',
  `points` SMALLINT UNSIGNED NOT NULL DEFAULT 25,
  `rarity` ENUM('Comum','Raro','Épico','Lendário') NOT NULL DEFAULT 'Comum',
  `target_progress` INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_achievements_game` (`game_id`),
  CONSTRAINT `fk_achievements_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_achievements` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `achievement_id` INT UNSIGNED NOT NULL,
  `progress` INT UNSIGNED NOT NULL DEFAULT 0,
  `unlocked` TINYINT(1) NOT NULL DEFAULT 0,
  `unlocked_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_achievement` (`user_id`, `achievement_id`),
  CONSTRAINT `fk_ua_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ua_achievement` FOREIGN KEY (`achievement_id`) REFERENCES `achievements` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- 5. Amizades e Comunidades (Servidores, Canais, Mensagens, Voz, DMs)
-- ---------------------------------------------------------
CREATE TABLE `friendships` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `friend_id` INT UNSIGNED NOT NULL,
  `status` ENUM('pending','accepted','blocked') NOT NULL DEFAULT 'accepted',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_friendship_pair` (`user_id`, `friend_id`),
  CONSTRAINT `fk_friendships_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_friendships_friend` FOREIGN KEY (`friend_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `servers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(80) NOT NULL,
  `description` VARCHAR(240) NOT NULL DEFAULT '',
  `icon_emoji` VARCHAR(16) NOT NULL DEFAULT '🎮',
  `icon_color` VARCHAR(32) NOT NULL DEFAULT '#7c4dff',
  `owner_id` INT UNSIGNED NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_servers_owner` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `server_members` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `server_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `role` ENUM('owner','admin','member') NOT NULL DEFAULT 'member',
  `joined_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_server_member` (`server_id`, `user_id`),
  CONSTRAINT `fk_sm_server` FOREIGN KEY (`server_id`) REFERENCES `servers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sm_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `channels` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `server_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `category` VARCHAR(64) NOT NULL DEFAULT 'Texto',
  `type` ENUM('text','voice') NOT NULL DEFAULT 'text',
  `topic` VARCHAR(200) NOT NULL DEFAULT '',
  `position` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_channels_server` (`server_id`),
  CONSTRAINT `fk_channels_server` FOREIGN KEY (`server_id`) REFERENCES `servers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `messages` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `channel_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `content` TEXT NOT NULL,
  `attachment_title` VARCHAR(120) NULL,
  `attachment_theme` VARCHAR(48) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_messages_channel` (`channel_id`, `id`),
  CONSTRAINT `fk_messages_channel` FOREIGN KEY (`channel_id`) REFERENCES `channels` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_messages_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `message_reactions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `message_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `emoji` VARCHAR(16) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reaction` (`message_id`, `user_id`, `emoji`),
  CONSTRAINT `fk_reactions_message` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reactions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `direct_messages` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sender_id` INT UNSIGNED NOT NULL,
  `receiver_id` INT UNSIGNED NOT NULL,
  `content` TEXT NOT NULL,
  `attachment_title` VARCHAR(120) NULL,
  `attachment_theme` VARCHAR(48) NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_dm_users` (`sender_id`, `receiver_id`, `id`),
  CONSTRAINT `fk_dm_sender` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_dm_receiver` FOREIGN KEY (`receiver_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `voice_presence` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `channel_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `is_muted` TINYINT(1) NOT NULL DEFAULT 0,
  `is_deafened` TINYINT(1) NOT NULL DEFAULT 0,
  `is_speaking` TINYINT(1) NOT NULL DEFAULT 0,
  `is_screen_sharing` TINYINT(1) NOT NULL DEFAULT 0,
  `joined_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_heartbeat` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_voice_presence_user` (`user_id`),
  KEY `idx_voice_channel` (`channel_id`),
  CONSTRAINT `fk_vp_channel` FOREIGN KEY (`channel_id`) REFERENCES `channels` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_vp_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- SEEDS DE EXEMPLO (15 JOGOS .IO JOGAVEIS DE VERDADE)
-- =========================================================

INSERT INTO `games`
(`id`, `slug`, `title`, `subtitle`, `synopsis`, `developer`, `publisher`, `genre`, `engine_type`, `release_date`, `price`, `discount_percent`, `is_featured`, `is_popular`, `is_recommended`, `is_new_release`, `cover_theme`, `cover_icon`, `req_min_os`, `req_min_cpu`, `req_min_ram`, `req_min_gpu`, `req_rec_os`, `req_rec_cpu`, `req_rec_ram`, `req_rec_gpu`)
VALUES
(1, 'slither-neon-io', 'Slither.io Neon', 'Arena de Serpentes Luminosas Multiplayer',
 'Controle uma serpente cibernética em uma arena infinita. Colete orbes brilhantes, corte o caminho dos adversários com turbo e domine o topo do ranking!',
 'ArenaArcade Lab', 'ArenaHub Studios', 'Arcade .io', 'slither', '2026-09-14', 0.00, 0, 1, 1, 1, 1, 'violet-cyber', '🐍',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'WebGL / Canvas 2D',
 'Navegador Moderno', 'Quad Core 2.6 GHz', '4 GB RAM', 'Aceleração por Hardware'),

(2, 'agar-cell-io', 'Agar.io Orbital', 'Absorção Celular e Divisão Tática',
 'Comece como uma pequena célula espacial, absorva nutrientes e células menores, divida-se com Espaço para caçar rivais e fuja dos predadores gigantes.',
 'Orbital Soft', 'ArenaHub Studios', 'Arcade .io', 'agar', '2026-08-02', 0.00, 0, 1, 1, 1, 0, 'emerald-matrix', '🟢',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Quad Core 2.4 GHz', '4 GB RAM', 'Canvas 2D'),

(3, 'mope-wild-io', 'Mope.io Wild Evolution', 'Sobrevivência Animal e Cadeia Alimentar',
 'Evolua de um pequeno Rato até o Dragão Apex! Beba água nos lagos, coma frutinhas, use sprint para escapar de predadores e avance pelos níveis da selva.',
 'WildChain Studio', 'ArenaHub Studios', 'Sobrevivência', 'mope', '2026-10-18', 0.00, 0, 1, 1, 1, 1, 'biolum-teal', '🦊',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Quad Core 2.6 GHz', '4 GB RAM', 'Canvas 2D'),

(4, 'diep-tank-io', 'Diep.io Tank Forge', 'Tanques Vetoriais com Evolução de Canhão',
 'Mire com o mouse, destrua polígonos geométricos para ganhar XP, melhore velocidade, cadência de tiro e derrote tanques rivais na arena.',
 'HexaGrid Studio', 'ArenaHub Studios', 'Ação', 'tank', '2026-06-21', 19.90, 25, 0, 1, 1, 0, 'mech-blue', '🛡️',
 'Navegador Moderno', 'Dual Core 2.2 GHz', '4 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '8 GB RAM', 'Canvas 2D'),

(5, 'nebula-wings-io', 'Nebula Wings.io', 'Combate Espacial 360° em Alta Velocidade',
 'Pilote caças estelares com disparo rápido e dash gravitacional. Colete núcleos de energia e elimine naves inimigas em batalhas frenéticas.',
 'Vortex Forge', 'Starlight Digital', 'FPS', 'shooter', '2026-11-05', 29.90, 35, 0, 1, 1, 1, 'crimson-neon', '🚀',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i5 / Ryzen 5', '8 GB RAM', 'Aceleração por Hardware'),

(6, 'viper-rush-io', 'Viper Rush.io', 'Serpentes Turbo no Setor Cibernético',
 'Variante veloz de Slither com turbo contínuo, pistas neon e bots agressivos buscando o primeiro lugar no placar ao vivo.',
 'BitCraft Co.', 'Indie Spark', 'Arcade .io', 'slither', '2026-03-19', 14.90, 50, 0, 1, 1, 0, 'synth-pink', '⚡',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Quad Core 2.4 GHz', '4 GB RAM', 'Canvas 2D'),

(7, 'blob-fusion-io', 'Blob Fusion.io', 'Arena Bio-Luminosa de Células Gigantes',
 'Divida sua massa estrategicamente para cercar células rivais e alcançar o tamanho máximo na arena bioluminescente.',
 'Lumina Tales', 'Indie Spark', 'Estratégia', 'agar', '2026-11-22', 24.90, 15, 0, 0, 1, 1, 'arcane-purple', '🧬',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D'),

(8, 'apex-beast-io', 'Apex Beast.io', 'Evolução Primitiva na Arena Selvagem',
 'Estilo Mope.io em bioma vulcânico: sobreviva, hidrate-se e evolua até criaturas lendárias enfrentando rivais famintos.',
 'NorthWind Works', 'NorthWind Works', 'Sobrevivência', 'mope', '2025-11-12', 34.90, 30, 0, 1, 0, 0, 'solar-amber', '🐉',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D'),

(9, 'cannon-grid-io', 'Cannon Grid.io', 'Tiro Tático de Tanques em Rede',
 'Batalha de tanques estilo Diep.io com foco em precisão e farm rápido de cristais pentagonais.',
 'CrownLogic', 'CrownLogic', 'Estratégia', 'tank', '2026-07-08', 22.90, 0, 0, 0, 1, 0, 'silver-steel', '🎯',
 'Navegador Moderno', 'Dual Core 2.2 GHz', '4 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i5 / Ryzen 5', '8 GB RAM', 'Canvas 2D'),

(10, 'star-dogfight-io', 'Star Dogfight.io', 'Esquadrão Cósmico em Arena Aberta',
 'Combates espaciais ágeis com lasers duplos, escudos recarregáveis e placar em tempo real.',
 'Skyline Vector', 'Starlight Digital', 'Ação', 'shooter', '2026-05-14', 27.90, 25, 0, 1, 1, 0, 'deep-space', '🛸',
 'Navegador Moderno', 'Dual Core 2.2 GHz', '4 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i5 / Ryzen 5', '8 GB RAM', 'Canvas 2D'),

(11, 'mecha-cannon-io', 'Mecha Cannon.io', 'Arena de Blindados Pesados',
 'Evolua o poder de fogo do seu blindado destruindo núcleos energéticos e rivais em arena fechada.',
 'TitanFrame', 'Pulse Interactive', 'Luta', 'tank', '2026-10-01', 39.90, 10, 0, 1, 0, 1, 'aether-gold', '🤖',
 'Navegador Moderno', 'Dual Core 2.2 GHz', '4 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i5 / Ryzen 5', '8 GB RAM', 'Canvas 2D'),

(12, 'frost-fauna-io', 'Frost Fauna.io', 'Evolução Glacial estilo Mope',
 'Sobreviva na tundra congelada evoluindo sua criatura de raposa ártica até titã polar.',
 'NorthWind Works', 'NorthWind Works', 'Sobrevivência', 'mope', '2026-01-27', 19.90, 45, 0, 0, 1, 0, 'ice-silver', '❄️',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D'),

(13, 'crimson-viper-io', 'Crimson Viper.io', 'Duelo de Serpentes em Neon Escarlate',
 'Intercepte rivais em alta velocidade e absorva toda a energia luminosa da arena.',
 'Apex Torque Lab', 'Pulse Interactive', 'Corrida', 'slither', '2026-09-29', 16.90, 0, 0, 0, 1, 1, 'rally-orange', '🔥',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D'),

(14, 'cosmic-cells-io', 'Cosmic Cells.io', 'Divisão Celular em Gravidade Zero',
 'Cresça sem limites dividindo sua célula na velocidade certa para capturar alvos rápidos.',
 'GlyphStudio', 'Indie Spark', 'Indie', 'agar', '2026-04-11', 12.90, 60, 0, 0, 0, 0, 'starlight-indigo', '✨',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D'),

(15, 'hyper-nova-io', 'Hyper Nova.io', 'Shooter Espacial Gratuito da Comunidade',
 'Entre instantaneamente na arena espacial, desvie de projéteis e alcance o top 1 de eliminações.',
 'Lumina Tales', 'Indie Spark', 'Indie', 'shooter', '2026-11-28', 0.00, 0, 0, 1, 1, 1, 'obsidian-violet', '⚔️',
 'Navegador Moderno', 'Dual Core 2.0 GHz', '2 GB RAM', 'Canvas 2D',
 'Navegador Moderno', 'Core i3 / Ryzen 3', '4 GB RAM', 'Canvas 2D');

-- Usuarios Demo (senha padrao de todos: arenahub123)
INSERT INTO `users`
(`id`, `username`, `display_name`, `email`, `password_hash`, `avatar_seed`, `avatar_emoji`, `avatar_url`, `status`, `custom_status`, `playing_game_id`, `is_bot`, `mic_muted`, `deafened`)
VALUES
(1, 'player1', 'ValkyrieBR', 'player1@arenahub.local', '__DEMO_SEED__', 'violet-core', '🦊', NULL, 'online', 'Buscando squad para Slither.io', NULL, 0, 0, 0),
(2, 'kiravalk', 'KiraValk', 'kira@arenahub.local', '__DEMO_SEED__', 'crimson-pulse', '⚡', NULL, 'online', 'Top 1 no Slither.io Neon', 1, 0, 0, 0),
(3, 'nexuszero', 'NexusZero', 'nexus@arenahub.local', '__DEMO_SEED__', 'silver-blade', '🛡️', NULL, 'online', 'Subindo de nível no Agar.io', 2, 0, 0, 0),
(4, 'lunaspark', 'LunaSpark', 'luna@arenahub.local', '__DEMO_SEED__', 'emerald-wave', '🎧', NULL, 'online', 'Em call no Lobby Principal', NULL, 0, 0, 0),
(5, 'shadowbyte', 'ShadowByte', 'shadow@arenahub.local', '__DEMO_SEED__', 'amber-forge', '🔥', NULL, 'away', 'Evoluindo até Dragão no Mope.io', 3, 0, 1, 0),
(6, 'titanbr', 'TitanBR', 'titan@arenahub.local', '__DEMO_SEED__', 'ice-prism', '🤖', NULL, 'dnd', 'Em torneio de Diep.io', 4, 0, 0, 0),
(7, 'drifterx', 'DrifterX', 'drifter@arenahub.local', '__DEMO_SEED__', 'indigo-star', '🏎️', NULL, 'invisible', 'Offline ontem à noite', NULL, 0, 0, 0),
(8, 'arenabot', 'ArenaBot', 'bot@arenahub.local', '__DEMO_SEED__', 'bot-chrome', '🤖', NULL, 'online', 'Comandos: !ajuda !duo !sorteio', NULL, 1, 0, 0);

INSERT INTO `game_screenshots` (`game_id`, `title`, `caption`, `scene_type`, `palette`, `sort_order`) VALUES
(1, 'Arena Neon Central', 'Disputa por orbes luminosos e eliminações com turbo', 'combat', 'violet-cyber', 1),
(1, 'Ranking ao Vivo', 'Placar em tempo real contra bots inteligentes', 'hud', 'violet-cyber', 2),
(2, 'Divisão Estratégica', 'Ataque rápido dividindo sua célula ao meio', 'world', 'emerald-matrix', 1),
(2, 'Setor de Nutrientes', 'Crescimento acelerado no centro da arena', 'hud', 'emerald-matrix', 2),
(3, 'Lago da Selva', 'Evolua de Rato para Raposa, Lobo e Dragão', 'world', 'biolum-teal', 1),
(3, 'Caçada Apex', 'Use sprint para capturar presas menores', 'boss', 'biolum-teal', 2),
(4, 'Chuva de Polígonos', 'Farm de XP e evolução de atributos do tanque', 'hud', 'mech-blue', 1),
(5, 'Duelo Orbital', 'Lasers e propulsão em arena 360°', 'combat', 'crimson-neon', 1),
(6, 'Turbo Escarlate', 'Alta velocidade com risco calculado', 'combat', 'synth-pink', 1),
(7, 'Fusão Celular', 'Controle preciso com mouse', 'world', 'arcane-purple', 1),
(8, 'Bioma Vulcânico', 'Sobrevivência feroz estilo Mope.io', 'boss', 'solar-amber', 1),
(9, 'Rede Blindada', 'Tiros ricocheteando na arena', 'hud', 'silver-steel', 1),
(10, 'Anéis Estelares', 'Combate espacial contínuo', 'combat', 'deep-space', 1),
(11, 'Coliseu de Tanques', 'Canhões pesados em ação', 'boss', 'aether-gold', 1),
(12, 'Tundra Polar', 'Sobreviva ao frio e evolua', 'world', 'ice-silver', 1),
(13, 'Circuito Neon', 'Cortes fechados em alta velocidade', 'race', 'rally-orange', 1),
(14, 'Órbita Celular', 'Absorção em massa', 'world', 'starlight-indigo', 1),
(15, 'Nebulosa Hyper', 'Tiro espacial frenético', 'combat', 'obsidian-violet', 1);

INSERT INTO `game_tags` (`game_id`, `tag`) VALUES
(1, '.io'), (1, 'Slither'), (1, 'Arena'), (1, 'Gratuito'),
(2, '.io'), (2, 'Agar'), (2, 'Estratégia'), (2, 'Gratuito'),
(3, '.io'), (3, 'Mope'), (3, 'Evolução'), (3, 'Gratuito'),
(4, '.io'), (4, 'Diep'), (4, 'Tanques'),
(5, '.io'), (5, 'Espacial'), (5, 'Ação'),
(6, '.io'), (6, 'Slither'), (6, 'Turbo'),
(7, '.io'), (7, 'Agar'), (7, 'Arcade'),
(8, '.io'), (8, 'Mope'), (8, 'Sobrevivência'),
(9, '.io'), (9, 'Tanques'), (9, 'Tático'),
(10, '.io'), (10, 'Espacial'), (10, 'PvP'),
(11, '.io'), (11, 'Mechas'), (11, 'Arena'),
(12, '.io'), (12, 'Mope'), (12, 'Glacial'),
(13, '.io'), (13, 'Slither'), (13, 'Neon'),
(14, '.io'), (14, 'Agar'), (14, 'Indie'),
(15, '.io'), (15, 'Shooter'), (15, 'Gratuito');

-- Biblioteca inicial do player1 (inclui Slither.io, Agar.io, Mope.io e Hyper Nova.io prontos para jogar!)
INSERT INTO `library` (`user_id`, `game_id`, `hours_played`, `last_played_at`, `installed`) VALUES
(1, 1, 14.50, DATE_SUB(NOW(), INTERVAL 2 HOUR), 1),
(1, 2, 9.20, DATE_SUB(NOW(), INTERVAL 1 DAY), 1),
(1, 3, 11.75, DATE_SUB(NOW(), INTERVAL 5 HOUR), 1),
(1, 15, 4.10, DATE_SUB(NOW(), INTERVAL 2 DAY), 1),
(2, 1, 112.00, NOW(), 1),
(3, 2, 84.30, NOW(), 1),
(4, 15, 31.50, DATE_SUB(NOW(), INTERVAL 6 HOUR), 1),
(5, 3, 64.80, NOW(), 1),
(6, 4, 95.10, NOW(), 1);

INSERT INTO `purchases` (`user_id`, `game_id`, `price_paid`, `discount_applied`, `payment_method`) VALUES
(1, 1, 0.00, 0, 'Gratuito'),
(1, 2, 0.00, 0, 'Gratuito'),
(1, 3, 0.00, 0, 'Gratuito'),
(1, 15, 0.00, 0, 'Gratuito');

INSERT INTO `reviews` (`user_id`, `game_id`, `rating`, `recommended`, `comment`, `helpful_up`, `helpful_down`) VALUES
(2, 1, 5, 1, 'Slither.io Neon roda liso a 60 FPS direto no navegador! Muito viciante pegar o top 1.', 18, 1),
(3, 2, 5, 1, 'A divisão com Espaço e câmera dinâmica no Agar.io Orbital ficou perfeita.', 14, 0),
(5, 3, 5, 1, 'Evoluir do ratinho até o Dragão no Mope.io Wild é bom demais com os amigos na call!', 16, 1),
(6, 4, 5, 1, 'Evoluir o canhão do tanque destruindo os pentágonos é super satisfatório.', 11, 0),
(1, 15, 4, 1, 'Ótimo shooter .io espacial para partidas rápidas.', 7, 0);

INSERT INTO `achievements` (`id`, `game_id`, `title`, `description`, `icon`, `points`, `rarity`, `target_progress`) VALUES
(1, 1, 'Serpente Cibernética', 'Inicie sua primeira partida em Slither.io Neon.', '🐍', 20, 'Comum', 1),
(2, 1, 'Rei da Arena Neon', 'Acumule 10 horas jogando Slither.io Neon.', '👑', 50, 'Raro', 10),
(3, 2, 'Primeira Mitose', 'Entre na arena de Agar.io Orbital.', '🟢', 20, 'Comum', 1),
(4, 3, 'Topo da Cadeia', 'Jogue Mope.io Wild Evolution e comece sua evolução.', '🦊', 30, 'Raro', 1),
(5, 4, 'Artilharia Pesada', 'Inicie uma batalha em Diep.io Tank Forge.', '🛡️', 35, 'Raro', 1),
(6, 5, 'Piloto Estelar', 'Decole em Nebula Wings.io.', '🚀', 35, 'Raro', 1),
(7, 15, 'Supernova', 'Entre na arena gratuita de Hyper Nova.io.', '⚔️', 25, 'Comum', 1);

INSERT INTO `user_achievements` (`user_id`, `achievement_id`, `progress`, `unlocked`, `unlocked_at`) VALUES
(1, 1, 1, 1, DATE_SUB(NOW(), INTERVAL 3 DAY)),
(1, 2, 10, 1, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(1, 3, 1, 1, DATE_SUB(NOW(), INTERVAL 2 DAY)),
(1, 4, 1, 1, DATE_SUB(NOW(), INTERVAL 5 HOUR));

INSERT INTO `friendships` (`user_id`, `friend_id`, `status`) VALUES
(1, 2, 'accepted'), (2, 1, 'accepted'),
(1, 3, 'accepted'), (3, 1, 'accepted'),
(1, 4, 'accepted'), (4, 1, 'accepted'),
(1, 5, 'accepted'), (5, 1, 'accepted'),
(1, 6, 'accepted'), (6, 1, 'accepted'),
(1, 7, 'accepted'), (7, 1, 'accepted');

INSERT INTO `servers` (`id`, `name`, `description`, `icon_emoji`, `icon_color`, `owner_id`) VALUES
(1, 'ArenaHub Oficial', 'Comunidade principal de jogos .io, eventos e calls.', '⚡', '#7c4dff', 1),
(2, 'Liga Slither & Agar', 'Estratégias, recordes de pontuação e duos em jogos .io.', '🐍', '#3ddc84', 2),
(3, 'Selva Mope.io BR', 'Rotas de evolução rápida e grupos em call.', '🦊', '#ffc83d', 5),
(4, 'Esquadrão Diep.io', 'Builds de tanque e campeonatos da arena.', '🛡️', '#ff4d6d', 6);

INSERT INTO `server_members` (`server_id`, `user_id`, `role`) VALUES
(1, 1, 'owner'), (1, 2, 'admin'), (1, 3, 'member'), (1, 4, 'member'), (1, 5, 'member'), (1, 6, 'member'), (1, 8, 'admin'),
(2, 1, 'member'), (2, 2, 'owner'), (2, 3, 'member'), (2, 4, 'member'), (2, 8, 'admin'),
(3, 1, 'member'), (3, 5, 'owner'), (3, 4, 'member'), (3, 8, 'admin'),
(4, 1, 'member'), (4, 6, 'owner'), (4, 2, 'member'), (4, 8, 'admin');

INSERT INTO `channels` (`id`, `server_id`, `name`, `category`, `type`, `topic`, `position`) VALUES
(1, 1, 'geral', 'Texto', 'text', 'Bate-papo geral da comunidade ArenaHub. Digite !ajuda para comandos do ArenaBot.', 1),
(2, 1, 'clipes', 'Texto', 'text', 'Compartilhe seus melhores recordes e capturas de tela!', 2),
(3, 1, 'procurando-duo', 'Texto', 'text', 'Chame amigos para jogar Slither.io, Agar.io e Mope.io.', 3),
(4, 1, 'Lobby Principal', 'Voz', 'voice', 'Sala aberta com transmissão de tela ao vivo', 4),
(5, 1, 'Squad 1', 'Voz', 'voice', 'Canal tático para partidas em equipe', 5),
(6, 1, 'Squad 2', 'Voz', 'voice', 'Canal secundário de voz', 6),

(7, 2, 'geral', 'Texto', 'text', 'Dicas para chegar ao Top 1 no Slither.io e Agar.io.', 1),
(8, 2, 'clipes', 'Texto', 'text', 'Recordes de massa e eliminações.', 2),
(9, 2, 'procurando-duo', 'Texto', 'text', 'Encontre parceiros para dominar a arena.', 3),
(10, 2, 'Lobby Principal', 'Voz', 'voice', 'Lobby geral da Liga .io', 4),
(11, 2, 'Squad 1', 'Voz', 'voice', 'Time Alpha', 5),
(12, 2, 'Squad 2', 'Voz', 'voice', 'Time Beta', 6),

(13, 3, 'geral', 'Texto', 'text', 'Qual animal vocês já alcançaram hoje no Mope.io?', 1),
(14, 3, 'clipes', 'Texto', 'text', 'Evoluções até Dragão.', 2),
(15, 3, 'procurando-duo', 'Texto', 'text', 'Grupos cooperativos na selva.', 3),
(16, 3, 'Lobby Principal', 'Voz', 'voice', 'Call da Selva', 4),
(17, 3, 'Squad 1', 'Voz', 'voice', 'Caçada 1', 5),
(18, 3, 'Squad 2', 'Voz', 'voice', 'Caçada 2', 6),

(19, 4, 'geral', 'Texto', 'text', 'Melhores upgrades de tanque para Diep.io.', 1),
(20, 4, 'clipes', 'Texto', 'text', 'Recordes de pontos na arena.', 2),
(21, 4, 'procurando-duo', 'Texto', 'text', 'Convites para partidas.', 3),
(22, 4, 'Lobby Principal', 'Voz', 'voice', 'Base Blindada', 4),
(23, 4, 'Squad 1', 'Voz', 'voice', 'Esquadrão 1', 5),
(24, 4, 'Squad 2', 'Voz', 'voice', 'Esquadrão 2', 6);

INSERT INTO `messages` (`id`, `channel_id`, `user_id`, `content`, `attachment_title`, `attachment_theme`, `created_at`) VALUES
(1, 1, 8, 'Bem-vindos ao **ArenaHub Oficial**! 🎮 Todos os jogos .io (Slither.io, Agar.io, Mope.io, Diep.io) já estão jogáveis direto na Biblioteca! Use `!ajuda` para comandos.', NULL, NULL, DATE_SUB(NOW(), INTERVAL 45 MINUTE)),
(2, 1, 2, 'Acabei de bater 4.200 pontos no Slither.io Neon! Bora competir quem passa?', NULL, NULL, DATE_SUB(NOW(), INTERVAL 28 MINUTE)),
(3, 1, 4, 'Tô no Lobby Principal! Quem quiser transmitir a tela jogando Mope.io só colar na call.', NULL, NULL, DATE_SUB(NOW(), INTERVAL 22 MINUTE)),
(4, 1, 3, 'Testem o Agar.io Orbital usando Espaço para dividir em cima das células menores!', NULL, NULL, DATE_SUB(NOW(), INTERVAL 12 MINUTE)),
(5, 2, 2, 'Olha esse cerco perfeito que fiz no Slither.io Neon!', 'Recorde: 4.200 pts no Slither.io Neon', 'violet-cyber', DATE_SUB(NOW(), INTERVAL 35 MINUTE)),
(6, 3, 5, 'Buscando duo no Mope.io Wild para evoluir até Dragão!', NULL, NULL, DATE_SUB(NOW(), INTERVAL 10 MINUTE));

INSERT INTO `message_reactions` (`message_id`, `user_id`, `emoji`) VALUES
(1, 2, '🔥'), (1, 3, '🎮'), (1, 4, '💜'),
(2, 4, '🐍'), (2, 1, '🚀'),
(5, 1, '🔥'), (5, 4, '🤯');

INSERT INTO `direct_messages` (`sender_id`, `receiver_id`, `content`, `attachment_title`, `attachment_theme`, `is_read`, `created_at`) VALUES
(2, 1, 'E aí ValkyrieBR! Bora bater meu recorde no Slither.io Neon hoje?', NULL, NULL, 1, DATE_SUB(NOW(), INTERVAL 2 HOUR)),
(1, 2, 'Bora! Já vou abrir na minha biblioteca e entrar na call.', NULL, NULL, 1, DATE_SUB(NOW(), INTERVAL 110 MINUTE)),
(2, 1, 'Fechou, abre a transmissão de tela no Lobby Principal pra gente assistir!', NULL, NULL, 0, DATE_SUB(NOW(), INTERVAL 15 MINUTE)),
(3, 1, 'Já testou o Agar.io Orbital? Tá muito fluido!', NULL, NULL, 0, DATE_SUB(NOW(), INTERVAL 25 MINUTE));

INSERT INTO `voice_presence` (`channel_id`, `user_id`, `is_muted`, `is_deafened`, `is_speaking`, `is_screen_sharing`, `joined_at`, `last_heartbeat`) VALUES
(4, 2, 0, 0, 1, 0, DATE_SUB(NOW(), INTERVAL 8 MINUTE), DATE_ADD(NOW(), INTERVAL 10 MINUTE)),
(4, 4, 0, 0, 0, 0, DATE_SUB(NOW(), INTERVAL 5 MINUTE), DATE_ADD(NOW(), INTERVAL 10 MINUTE)),
(5, 6, 0, 0, 1, 0, DATE_SUB(NOW(), INTERVAL 12 MINUTE), DATE_ADD(NOW(), INTERVAL 10 MINUTE));
