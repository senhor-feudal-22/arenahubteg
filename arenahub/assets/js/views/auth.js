import { apiPost } from '../api.js';
import { renderBrandLogoSvg } from '../svg.js';
import { showToast } from '../ui.js';

export function renderAuthScreen(onAuthenticated) {
  const root = document.getElementById('auth-screen');
  if (!root) return;

  let mode = 'login';

  const draw = () => {
    root.innerHTML = `
      <div class="auth-card">
        <div class="auth-brand">
          ${renderBrandLogoSvg(44)}
          <div>
            <h1 class="silver-title">ArenaHub</h1>
            <p>Sua plataforma de jogos, comunidades e voz</p>
          </div>
        </div>

        <div class="auth-tabs">
          <button type="button" class="auth-tab ${mode === 'login' ? 'active' : ''}" data-mode="login">Entrar</button>
          <button type="button" class="auth-tab ${mode === 'register' ? 'active' : ''}" data-mode="register">Criar Conta</button>
        </div>

        ${mode === 'login' ? `
          <form id="auth-login-form">
            <div class="form-group">
              <label for="login-id">Usuário ou E-mail</label>
              <input class="form-control" id="login-id" required placeholder="player1 ou player1@arenahub.local" />
            </div>
            <div class="form-group">
              <label for="login-pass">Senha</label>
              <input class="form-control" id="login-pass" type="password" required placeholder="••••••••" />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Entrar no ArenaHub</button>
          </form>
        ` : `
          <form id="auth-register-form">
            <div class="form-group">
              <label for="reg-user">Nome de usuário (único)</label>
              <input class="form-control" id="reg-user" required pattern="[a-z0-9_]{3,24}" placeholder="ex: cyber_player" />
            </div>
            <div class="form-group">
              <label for="reg-display">Nome de exibição</label>
              <input class="form-control" id="reg-display" required maxlength="48" placeholder="Ex: CyberPlayer" />
            </div>
            <div class="form-group">
              <label for="reg-email">E-mail</label>
              <input class="form-control" id="reg-email" type="email" required placeholder="voce@exemplo.com" />
            </div>
            <div class="form-group">
              <label for="reg-pass">Senha (mínimo 6 caracteres)</label>
              <input class="form-control" id="reg-pass" type="password" required minlength="6" placeholder="••••••••" />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Criar Conta e Entrar</button>
          </form>
        `}

        <div class="demo-box">
          <div style="margin-bottom:8px;">
            <strong>Conta Demo:</strong> usuário <code>player1</code> · senha <code>arenahub123</code>
          </div>
          <button type="button" class="btn btn-sm btn-success" id="btn-demo-login" style="width:100%;">
            ⚡ Entrar instantaneamente como Conta Demo
          </button>
        </div>
      </div>
    `;

    root.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        mode = tab.dataset.mode;
        draw();
      });
    });

    root.querySelector('#btn-demo-login')?.addEventListener('click', async () => {
      try {
        const data = await apiPost('api/auth.php', { action: 'demo_login' });
        showToast('Bem-vindo de volta!', `Conectado como ${data.user.display_name}.`, 'success');
        onAuthenticated(data.user);
      } catch (err) {
        showToast('Erro no login demo', err.message, 'error');
      }
    });

    root.querySelector('#auth-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const data = await apiPost('api/auth.php', {
          action: 'login',
          identifier: root.querySelector('#login-id').value.trim(),
          password: root.querySelector('#login-pass').value,
        });
        showToast('Login realizado!', `Olá, ${data.user.display_name}!`, 'success');
        onAuthenticated(data.user);
      } catch (err) {
        showToast('Falha ao entrar', err.message, 'error');
      }
    });

    root.querySelector('#auth-register-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const data = await apiPost('api/auth.php', {
          action: 'register',
          username: root.querySelector('#reg-user').value.trim().toLowerCase(),
          display_name: root.querySelector('#reg-display').value.trim(),
          email: root.querySelector('#reg-email').value.trim(),
          password: root.querySelector('#reg-pass').value,
        });
        showToast('Conta criada!', 'Bem-vindo ao ArenaHub!', 'success');
        onAuthenticated(data.user);
      } catch (err) {
        showToast('Erro no cadastro', err.message, 'error');
      }
    });
  };

  draw();
}
