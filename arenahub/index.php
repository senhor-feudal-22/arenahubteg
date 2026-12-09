<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';

$csrfToken = getCsrfToken();
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ArenaHub — Plataforma Gamer &amp; Comunidades</title>
  <link rel="stylesheet" href="assets/css/style.css" />
  <meta name="csrf-token" content="<?= htmlspecialchars($csrfToken, ENT_QUOTES, 'UTF-8') ?>" />
</head>
<body>
  <div id="app-root">
    <!-- Auth View (exibida quando nao autenticado) -->
    <div id="auth-screen" class="auth-screen hidden"></div>

    <!-- Shell Principal 4 Areas (exibida quando autenticado) -->
    <div id="workspace-shell" class="workspace-shell hidden">
      <div id="drawer-backdrop" class="drawer-backdrop hidden"></div>

      <!-- Area 1: Barra de Servidores (Esquerda) -->
      <aside id="server-rail" class="server-rail" aria-label="Servidores e Comunidades">
        <div id="server-rail-content" class="server-rail-inner"></div>
      </aside>

      <!-- Area 2: Painel de Navegacao -->
      <aside id="nav-panel" class="nav-panel" aria-label="Navegação Principal">
        <div class="nav-tabs" id="nav-tabs"></div>
        <div class="nav-body" id="nav-body"></div>
        <div class="voice-panel-dock hidden" id="voice-panel-dock"></div>
        <footer class="user-footer" id="user-footer"></footer>
      </aside>

      <!-- Area 3: Area Principal -->
      <main class="main-stage" id="main-stage">
        <header class="topbar" id="topbar">
          <div class="topbar-left">
            <button type="button" class="icon-btn mobile-only" id="btn-toggle-nav" title="Abrir navegação" aria-label="Abrir navegação">☰</button>
            <div id="topbar-breadcrumb" class="topbar-breadcrumb"></div>
          </div>
          <div class="topbar-right">
            <button type="button" class="btn-pill btn-cart hidden" id="btn-open-cart" title="Carrinho de compras">
              🛒 <span id="cart-count">0</span>
            </button>
            <button type="button" class="btn-pill btn-playing-pill hidden" id="btn-active-game" title="Jogo em execução"></button>
            <button type="button" class="icon-btn mobile-only-friends" id="btn-toggle-friends" title="Lista de amigos" aria-label="Lista de amigos">👥</button>
          </div>
        </header>

        <section id="app-main" class="app-main" tabindex="-1"></section>

        <!-- Barra Flutuante de Voz -->
        <div id="floating-voice-bar" class="floating-voice-bar hidden"></div>
      </main>

      <!-- Area 4: Barra de Amigos (Direita) -->
      <aside id="friends-rail" class="friends-rail" aria-label="Lista de Amigos">
        <div id="friends-rail-content" class="friends-rail-inner"></div>
      </aside>
    </div>

    <!-- Camadas Globais -->
    <div id="toast-container" class="toast-container" aria-live="polite"></div>
    <div id="modal-root" class="modal-root hidden" role="dialog" aria-modal="true"></div>
    <div id="lightbox-root" class="lightbox-root hidden" role="dialog" aria-modal="true"></div>
  </div>

  <script type="module" src="assets/js/app.js"></script>
</body>
</html>
