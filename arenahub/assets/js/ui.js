import { apiGet, apiPost, apiPostForm, escapeHtml, formatPrice, saveCart, state } from './api.js';
import { renderAvatarSvg, renderGameArtSvg } from './svg.js';

export const STATUS_META = {
  online: { label: 'Online', cls: 'status-online' },
  away: { label: 'Ausente', cls: 'status-away' },
  dnd: { label: 'Não perturbe', cls: 'status-dnd' },
  invisible: { label: 'Invisível', cls: 'status-offline' },
  offline: { label: 'Offline', cls: 'status-offline' },
};

export function renderAvatarWithStatus(userObj, size = 36) {
  const statusKey = STATUS_META[userObj.status] ? userObj.status : 'offline';
  const avatarVisual = userObj.avatar_url
    ? `<img class="avatar-img" src="${escapeHtml(userObj.avatar_url)}" alt="${escapeHtml(userObj.display_name || 'Avatar')}" width="${size}" height="${size}" style="width:${size}px;height:${size}px;" />`
    : renderAvatarSvg(userObj.avatar_seed, userObj.avatar_emoji, size);
  return `
    <span class="avatar-wrap" style="width:${size}px;height:${size}px;">
      ${avatarVisual}
      <span class="status-dot ${STATUS_META[statusKey].cls}" title="${STATUS_META[statusKey].label}"></span>
    </span>
  `;
}

export function showToast(title, message = '', type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const icon = type === 'achievement' ? '🏆' : type === 'success' ? '✅' : type === 'error' ? '⚠️' : '⚡';
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <div style="font-size:20px;line-height:1;">${icon}</div>
    <div style="flex:1;min-width:0;">
      <div style="font-weight:700;font-size:13px;color:var(--silver-light);">${escapeHtml(title)}</div>
      ${message ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(message)}</div>` : ''}
    </div>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(14px)';
    toast.style.transition = 'all 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, 4200);
}

export function openModal(title, bodyHtml, onMount = null) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-box">
      <div class="modal-header">
        <h3 class="silver-title">${escapeHtml(title)}</h3>
        <button type="button" class="icon-btn" id="modal-close-btn" aria-label="Fechar">✕</button>
      </div>
      <div class="modal-content">${bodyHtml}</div>
    </div>
  `;
  root.classList.remove('hidden');

  const close = () => closeModal();
  root.querySelector('#modal-close-btn')?.addEventListener('click', close);
  root.onclick = (e) => {
    if (e.target === root) close();
  };
  if (typeof onMount === 'function') {
    onMount(root, close);
  }
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
}

export function openLightbox(title, caption, theme, icon, sceneType) {
  const root = document.getElementById('lightbox-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-box" style="max-width:760px;">
      <div class="modal-header">
        <h3 class="silver-title">${escapeHtml(title)}</h3>
        <button type="button" class="icon-btn" id="lb-close">✕</button>
      </div>
      <div style="border-radius:12px;overflow:hidden;border:1px solid var(--border-color);">
        ${renderGameArtSvg(theme, icon, title, sceneType)}
      </div>
      <p style="margin:12px 0 0;color:var(--text-secondary);font-size:13px;">${escapeHtml(caption)}</p>
    </div>
  `;
  root.classList.remove('hidden');
  root.querySelector('#lb-close')?.addEventListener('click', () => {
    root.classList.add('hidden');
    root.innerHTML = '';
  });
  root.onclick = (e) => {
    if (e.target === root) {
      root.classList.add('hidden');
      root.innerHTML = '';
    }
  };
}

export function openCreateServerModal(onCreated) {
  const emojis = ['🎮', '⚡', '🎯', '⚔️', '🏎️', '🚀', '🛡️', '🔥'];
  const colors = ['#7c4dff', '#3ddc84', '#ff4d6d', '#ffc83d', '#3b82f6'];

  openModal('Criar Novo Servidor', `
    <form id="create-server-form">
      <div class="form-group">
        <label for="srv-name">Nome da Comunidade</label>
        <input class="form-control" id="srv-name" required minlength="2" maxlength="60" placeholder="Ex.: Esquadrão Vortex BR" />
      </div>
      <div class="form-group">
        <label for="srv-desc">Descrição</label>
        <input class="form-control" id="srv-desc" maxlength="200" placeholder="Regras, jogos favoritos ou horários da galera" />
      </div>
      <div class="form-group">
        <label>Ícone e Cor</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          ${emojis.map((em, i) => `<button type="button" class="btn btn-sm srv-emoji-pick ${i === 0 ? 'btn-primary' : ''}" data-emoji="${em}">${em}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;">
          ${colors.map((c, i) => `<button type="button" class="srv-color-pick" data-color="${c}" style="width:28px;height:28px;border-radius:50%;border:2px solid ${i === 0 ? '#fff' : 'transparent'};background:${c};"></button>`).join('')}
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" id="cancel-srv">Cancelar</button>
        <button type="submit" class="btn btn-primary">Criar Servidor</button>
      </div>
    </form>
  `, (root, close) => {
    let selectedEmoji = emojis[0];
    let selectedColor = colors[0];

    root.querySelectorAll('.srv-emoji-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.srv-emoji-pick').forEach((b) => b.classList.remove('btn-primary'));
        btn.classList.add('btn-primary');
        selectedEmoji = btn.dataset.emoji;
      });
    });
    root.querySelectorAll('.srv-color-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.srv-color-pick').forEach((b) => { b.style.borderColor = 'transparent'; });
        btn.style.borderColor = '#fff';
        selectedColor = btn.dataset.color;
      });
    });
    root.querySelector('#cancel-srv')?.addEventListener('click', close);
    root.querySelector('#create-server-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = root.querySelector('#srv-name').value.trim();
      const description = root.querySelector('#srv-desc').value.trim();
      try {
        const data = await apiPost('api/servers.php', {
          action: 'create',
          name,
          description,
          icon_emoji: selectedEmoji,
          icon_color: selectedColor,
        });
        close();
        showToast('Servidor criado!', `${name} já possui canais de texto e voz.`, 'success');
        if (onCreated) onCreated(data);
      } catch (err) {
        showToast('Erro ao criar servidor', err.message, 'error');
      }
    });
  });
}

export function openCartModal(onPurchased) {
  if (state.cart.length === 0) {
    openModal('Carrinho de Compras', '<p style="color:var(--text-secondary);">Seu carrinho está vazio. Explore a loja para adicionar jogos!</p>');
    return;
  }

  const total = state.cart.reduce((acc, g) => acc + Number(g.final_price || 0), 0);
  openModal('Confirmar Compra', `
    <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
      ${state.cart.map((g) => `
        <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-card);border:1px solid var(--border-color);padding:10px 12px;border-radius:10px;">
          <div>
            <div style="font-weight:700;">${escapeHtml(g.cover_icon || '🎮')} ${escapeHtml(g.title)}</div>
            <div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(g.genre)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <strong>${formatPrice(g.final_price)}</strong>
            <button type="button" class="icon-btn remove-cart-item" data-id="${g.id}" title="Remover">🗑️</button>
          </div>
        </div>
      `).join('')}
    </div>
    <div class="form-group">
      <label for="pay-method">Método de Pagamento</label>
      <select class="form-control" id="pay-method">
        <option value="Carteira ArenaHub">Carteira ArenaHub</option>
        <option value="Pix Instantâneo">Pix Instantâneo</option>
        <option value="Cartão de Crédito">Cartão de Crédito</option>
      </select>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border-radius:10px;background:rgba(124,77,255,0.12);border:1px solid rgba(124,77,255,0.35);">
      <span>Total da compra</span>
      <strong style="font-size:18px;color:var(--silver-light);">${formatPrice(total)}</strong>
    </div>
    <div id="install-sim-area" class="hidden" style="margin-top:14px;">
      <div style="font-size:12px;margin-bottom:6px;" id="install-sim-label">Processando pagamento e instalando...</div>
      <div class="progress-track"><div class="progress-fill" id="install-sim-bar" style="width:10%;"></div></div>
    </div>
    <div class="modal-actions" id="cart-actions">
      <button type="button" class="btn" id="clear-cart-btn">Limpar</button>
      <button type="button" class="btn btn-primary" id="confirm-buy-btn">Confirmar Compra &amp; Instalar</button>
    </div>
  `, (root, close) => {
    root.querySelectorAll('.remove-cart-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        state.cart = state.cart.filter((item) => Number(item.id) !== id);
        saveCart();
        openCartModal(onPurchased);
      });
    });
    root.querySelector('#clear-cart-btn')?.addEventListener('click', () => {
      state.cart = [];
      saveCart();
      close();
    });
    root.querySelector('#confirm-buy-btn')?.addEventListener('click', async () => {
      const paymentMethod = root.querySelector('#pay-method').value;
      const simArea = root.querySelector('#install-sim-area');
      const simBar = root.querySelector('#install-sim-bar');
      const simLabel = root.querySelector('#install-sim-label');
      const actions = root.querySelector('#cart-actions');
      actions.classList.add('hidden');
      simArea.classList.remove('hidden');

      try {
        simBar.style.width = '38%';
        const data = await apiPost('api/games.php', {
          action: 'buy',
          game_ids: state.cart.map((g) => g.id),
          payment_method: paymentMethod,
        });
        simLabel.textContent = 'Baixando arquivos e verificando integridade...';
        simBar.style.width = '78%';
        setTimeout(() => {
          simBar.style.width = '100%';
          simLabel.textContent = 'Instalação concluída!';
          setTimeout(() => {
            state.cart = [];
            saveCart();
            close();
            showToast('Compra realizada!', `${data.purchased.length} jogo(s) adicionados à Biblioteca.`, 'success');
            if (onPurchased) onPurchased();
          }, 420);
        }, 550);
      } catch (err) {
        actions.classList.remove('hidden');
        simArea.classList.add('hidden');
        showToast('Falha na compra', err.message, 'error');
      }
    });
  });
}

export function openAddFriendModal(onAdded) {
  openModal('Adicionar Amigo', `
    <div class="form-group">
      <label for="friend-search-input">Buscar por nome de usuário ou apelido</label>
      <div style="display:flex;gap:8px;">
        <input class="form-control" id="friend-search-input" placeholder="Ex.: kiravalk, nexuszero, drifterx..." />
        <button type="button" class="btn btn-primary" id="friend-search-btn">Buscar</button>
      </div>
    </div>
    <div id="friend-search-results" style="display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto;">
      <p style="color:var(--text-secondary);font-size:12px;">Digite um termo para encontrar jogadores cadastrados no banco.</p>
    </div>
  `, (root) => {
    const input = root.querySelector('#friend-search-input');
    const resBox = root.querySelector('#friend-search-results');

    const runSearch = async () => {
      const q = input.value.trim();
      if (!q) return;
      try {
        const data = await apiGet(`api/friends.php?q=${encodeURIComponent(q)}`);
        if (data.users.length === 0) {
          resBox.innerHTML = '<p style="color:var(--text-secondary);">Nenhum jogador encontrado.</p>';
          return;
        }
        resBox.innerHTML = data.users.map((u) => `
          <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-card);border:1px solid var(--border-color);padding:10px;border-radius:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${renderAvatarWithStatus(u, 36)}
              <div>
                <div style="font-weight:700;">${escapeHtml(u.display_name)}</div>
                <div style="font-size:11px;color:var(--text-secondary);">@${escapeHtml(u.username)}</div>
              </div>
            </div>
            ${u.is_friend
              ? '<span class="badge badge-owned">Já é amigo</span>'
              : `<button type="button" class="btn btn-sm btn-primary add-friend-confirm" data-id="${u.id}">+ Adicionar</button>`}
          </div>
        `).join('');

        resBox.querySelectorAll('.add-friend-confirm').forEach((btn) => {
          btn.addEventListener('click', async () => {
            try {
              const out = await apiPost('api/friends.php', { action: 'add', friend_id: Number(btn.dataset.id) });
              showToast('Amizade confirmada!', out.message, 'success');
              btn.outerHTML = '<span class="badge badge-owned">Adicionado</span>';
              if (onAdded) onAdded();
            } catch (err) {
              showToast('Erro', err.message, 'error');
            }
          });
        });
      } catch (err) {
        showToast('Erro na busca', err.message, 'error');
      }
    };

    root.querySelector('#friend-search-btn')?.addEventListener('click', runSearch);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSearch();
      }
    });
  });
}

export function openFriendProfileModal(friend, { onOpenDm, onJoinCall }) {
  const statusInfo = STATUS_META[friend.status] || STATUS_META.offline;
  openModal(`Perfil de ${friend.display_name}`, `
    <div style="display:flex;align-items:center;gap:16px;padding:14px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:14px;margin-bottom:14px;">
      ${renderAvatarWithStatus(friend, 64)}
      <div>
        <div style="font-size:20px;font-weight:800;" class="silver-title">${escapeHtml(friend.display_name)}</div>
        <div style="font-size:12px;color:var(--text-secondary);">@${escapeHtml(friend.username)} · ${statusInfo.label}</div>
        ${friend.playing_game_title
          ? `<div style="margin-top:6px;font-size:12px;color:var(--status-online);font-weight:700;">🎮 Jogando ${escapeHtml(friend.playing_game_title)}</div>`
          : friend.custom_status
            ? `<div style="margin-top:6px;font-size:12px;color:var(--silver);">${escapeHtml(friend.custom_status)}</div>`
            : ''}
      </div>
    </div>
    ${friend.voice_channel_id ? `
      <div style="padding:12px;border-radius:10px;background:rgba(61,220,132,0.1);border:1px solid rgba(61,220,132,0.35);margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;">
        <div>
          <div style="font-weight:700;color:var(--status-online);font-size:13px;">🔊 Em call de voz agora</div>
          <div style="font-size:12px;color:var(--text-secondary);">Canal: ${escapeHtml(friend.voice_channel_name || 'Voz')}</div>
        </div>
        <button type="button" class="btn btn-sm btn-success" id="profile-join-call">Entrar na call</button>
      </div>
    ` : ''}
    <div class="modal-actions">
      <button type="button" class="btn btn-primary" id="profile-send-dm">💬 Enviar Mensagem Direta</button>
    </div>
  `, (root, close) => {
    root.querySelector('#profile-send-dm')?.addEventListener('click', () => {
      close();
      if (onOpenDm) onOpenDm(friend.id);
    });
    root.querySelector('#profile-join-call')?.addEventListener('click', () => {
      close();
      if (onJoinCall && friend.voice_channel_id) onJoinCall(friend.voice_channel_id, friend.voice_server_id);
    });
  });
}

export function openSettingsModal(onUpdated, onLogout) {
  const seeds = ['violet-core', 'crimson-pulse', 'silver-blade', 'emerald-wave', 'amber-forge', 'ice-prism'];
  const emojis = ['🦊', '🎮', '⚡', '🛡️', '🎧', '🔥', '🚀', '👾'];

  openModal('Configurações da Conta', `
    <div style="display:flex;align-items:center;gap:14px;padding:12px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:12px;margin-bottom:16px;">
      <div id="settings-avatar-preview">${renderAvatarWithStatus(state.user, 60)}</div>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Foto de Perfil</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <input type="file" id="avatar-file-input" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden" />
          <button type="button" class="btn btn-sm btn-primary" id="btn-pick-avatar">📷 Alterar Foto</button>
          ${state.user.avatar_url ? `<button type="button" class="btn btn-sm btn-danger" id="btn-remove-avatar">Remover Foto</button>` : ''}
        </div>
        <div style="font-size:11px;color:var(--text-secondary);margin-top:4px;">JPG, PNG, WebP ou GIF (máx. 3 MB)</div>
      </div>
    </div>

    <form id="settings-form">
      <div class="form-group">
        <label for="set-display-name">Nome de Exibição</label>
        <input class="form-control" id="set-display-name" required minlength="2" maxlength="48" value="${escapeHtml(state.user.display_name)}" />
      </div>
      <div class="form-group">
        <label for="set-custom-status">Status Customizado</label>
        <input class="form-control" id="set-custom-status" maxlength="120" value="${escapeHtml(state.user.custom_status || '')}" placeholder="O que você está jogando ou procurando?" />
      </div>
      <div class="form-group">
        <label>Emoji do Avatar (usado se não houver foto)</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${emojis.map((em) => `<button type="button" class="btn btn-sm set-emoji-btn ${state.user.avatar_emoji === em ? 'btn-primary' : ''}" data-emoji="${em}">${em}</button>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label>Tema do Avatar</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${seeds.map((sd) => `<button type="button" class="btn btn-sm set-seed-btn ${state.user.avatar_seed === sd ? 'btn-primary' : ''}" data-seed="${sd}">${sd}</button>`).join('')}
        </div>
      </div>
      <div class="modal-actions" style="justify-content:space-between;">
        <button type="button" class="btn btn-danger" id="btn-logout-account">Sair da Conta</button>
        <button type="submit" class="btn btn-primary">Salvar Alterações</button>
      </div>
    </form>
  `, (root, close) => {
    let selectedEmoji = state.user.avatar_emoji;
    let selectedSeed = state.user.avatar_seed;

    const fileInput = root.querySelector('#avatar-file-input');
    root.querySelector('#btn-pick-avatar')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('avatar', file);
      try {
        const res = await apiPostForm('api/auth.php', fd);
        state.user = res.user;
        root.querySelector('#settings-avatar-preview').innerHTML = renderAvatarWithStatus(state.user, 60);
        showToast('Foto atualizada!', 'Sua nova foto de perfil foi salva.', 'success');
        if (onUpdated) onUpdated();
      } catch (err) {
        showToast('Erro no upload', err.message, 'error');
      }
    });

    root.querySelector('#btn-remove-avatar')?.addEventListener('click', async () => {
      try {
        const res = await apiPost('api/auth.php', { action: 'remove_avatar' });
        state.user = res.user;
        root.querySelector('#settings-avatar-preview').innerHTML = renderAvatarWithStatus(state.user, 60);
        showToast('Foto removida', 'Voltando ao avatar estilizado.', 'info');
        if (onUpdated) onUpdated();
      } catch (err) {
        showToast('Erro', err.message, 'error');
      }
    });

    root.querySelectorAll('.set-emoji-btn').forEach((b) => {
      b.addEventListener('click', () => {
        root.querySelectorAll('.set-emoji-btn').forEach((x) => x.classList.remove('btn-primary'));
        b.classList.add('btn-primary');
        selectedEmoji = b.dataset.emoji;
      });
    });
    root.querySelectorAll('.set-seed-btn').forEach((b) => {
      b.addEventListener('click', () => {
        root.querySelectorAll('.set-seed-btn').forEach((x) => x.classList.remove('btn-primary'));
        b.classList.add('btn-primary');
        selectedSeed = b.dataset.seed;
      });
    });
    root.querySelector('#btn-logout-account')?.addEventListener('click', () => {
      close();
      if (onLogout) onLogout();
    });
    root.querySelector('#settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const data = await apiPost('api/auth.php', {
          action: 'update_profile',
          display_name: root.querySelector('#set-display-name').value.trim(),
          custom_status: root.querySelector('#set-custom-status').value.trim(),
          avatar_emoji: selectedEmoji,
          avatar_seed: selectedSeed,
        });
        state.user = data.user;
        close();
        showToast('Perfil atualizado!', 'Suas alterações foram salvas no banco.', 'success');
        if (onUpdated) onUpdated();
      } catch (err) {
        showToast('Erro ao salvar', err.message, 'error');
      }
    });
  });
}

export function openScreenShareModal(channelName, onStopShare = null) {
  openModal(`Transmissão de Tela ao Vivo — ${channelName}`, `
    <div style="border-radius:12px;overflow:hidden;border:1px solid rgba(61,220,132,0.5);margin-bottom:12px;background:#000;">
      <video id="modal-live-screen-video" class="screen-share-video" autoplay playsinline muted></video>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <span style="font-size:12.5px;color:var(--status-online);font-weight:700;" id="modal-stream-info">🔴 Transmitindo tela ao vivo</span>
      <button type="button" class="btn btn-sm btn-danger" id="modal-stop-share-btn">Parar Transmissão</button>
    </div>
  `, (root, close) => {
    const video = root.querySelector('#modal-live-screen-video');
    if (video && state.screenStream) {
      video.srcObject = state.screenStream;
      const track = state.screenStream.getVideoTracks()[0];
      const settings = track?.getSettings?.() || {};
      if (settings.width && settings.height) {
        root.querySelector('#modal-stream-info').textContent = `🔴 AO VIVO · ${settings.width}×${settings.height}`;
      }
    }
    root.querySelector('#modal-stop-share-btn')?.addEventListener('click', () => {
      close();
      if (onStopShare) onStopShare();
    });
  });
}
