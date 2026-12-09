import { apiGet, apiPost, escapeHtml, state, updateTopbarStatus } from './api.js';
import { renderBrandLogoSvg } from './svg.js';
import {
  openAddFriendModal,
  openCartModal,
  openCreateServerModal,
  openFriendProfileModal,
  openScreenShareModal,
  openSettingsModal,
  renderAvatarWithStatus,
  showToast,
  STATUS_META,
} from './ui.js';
import { renderAuthScreen } from './views/auth.js';
import { renderStoreView, renderGameDetailView } from './views/store.js';
import { renderLibraryView, setLibraryHooks, stopCurrentGameSession } from './views/library.js';
import { renderDmView, renderTextChannelView, renderVoiceChannelView, setCommunityCallbacks } from './views/community.js';

let voiceTimerInterval = null;

function closeDrawers() {
  document.getElementById('server-rail')?.classList.remove('open');
  document.getElementById('nav-panel')?.classList.remove('open');
  document.getElementById('friends-rail')?.classList.remove('open');
  document.getElementById('drawer-backdrop')?.classList.add('hidden');
}

function openNavDrawer() {
  closeDrawers();
  document.getElementById('server-rail')?.classList.add('open');
  document.getElementById('nav-panel')?.classList.add('open');
  document.getElementById('drawer-backdrop')?.classList.remove('hidden');
}

function openFriendsDrawer() {
  closeDrawers();
  document.getElementById('friends-rail')?.classList.add('open');
  document.getElementById('drawer-backdrop')?.classList.remove('hidden');
}

async function refreshWorkspaceData() {
  const [srvData, frData, dmData] = await Promise.all([
    apiGet('api/servers.php'),
    apiGet('api/friends.php'),
    apiGet('api/dms.php'),
  ]);
  state.servers = srvData.servers || [];
  state.friends = frData.friends || [];
  state.dmConversations = dmData.conversations || [];
  state.totalUnreadDms = dmData.total_unread || 0;

  if (state.servers.length > 0 && !state.servers.some((s) => s.id === state.activeServerId)) {
    state.activeServerId = state.servers[0].id;
  }

  // Atualiza participantes de voz do servidor ativo
  if (state.activeServerId) {
    try {
      const chData = await apiGet(`api/channels.php?server_id=${state.activeServerId}`);
      const srv = state.servers.find((s) => s.id === state.activeServerId);
      if (srv) srv.channels = chData.channels || srv.channels;
    } catch {
      // Ignora erro silencioso
    }
  }

  renderServerRail();
  renderNavPanel();
  renderFriendsRail();
}

function renderServerRail() {
  const rail = document.getElementById('server-rail-content');
  if (!rail) return;

  const isHomeActive = state.activeTab !== 'comunidade';

  rail.innerHTML = `
    <div class="server-item ${isHomeActive ? 'active' : ''}">
      <span class="server-pill"></span>
      <button type="button" class="server-btn" id="rail-home-btn" title="Início / Loja ArenaHub">
        ${renderBrandLogoSvg(32)}
      </button>
    </div>
    <div class="server-divider"></div>
    ${state.servers.map((s) => {
      const active = state.activeTab === 'comunidade' && Number(s.id) === Number(state.activeServerId);
      return `
        <div class="server-item ${active ? 'active' : ''}">
          <span class="server-pill"></span>
          <button type="button" class="server-btn rail-server-btn" data-id="${s.id}" title="${escapeHtml(s.name)}" style="background:radial-gradient(circle at 30% 30%, ${escapeHtml(s.icon_color)}44, #1a1527);border-color:${active ? 'var(--silver)' : `${escapeHtml(s.icon_color)}66`};">
            <span>${escapeHtml(s.icon_emoji)}</span>
          </button>
        </div>
      `;
    }).join('')}
    <div class="server-divider"></div>
    <div class="server-item">
      <button type="button" class="server-btn add-btn" id="rail-add-server" title="Criar novo servidor">+</button>
    </div>
  `;

  rail.querySelector('#rail-home-btn')?.addEventListener('click', () => {
    state.activeTab = 'loja';
    window.location.hash = '#/loja';
    closeDrawers();
  });

  rail.querySelectorAll('.rail-server-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const srvId = Number(btn.dataset.id);
      state.activeServerId = srvId;
      state.activeTab = 'comunidade';
      const srv = state.servers.find((s) => s.id === srvId);
      const firstText = srv?.channels?.find((c) => c.type === 'text') || srv?.channels?.[0];
      if (firstText) {
        window.location.hash = firstText.type === 'voice' ? `#/voz/${firstText.id}` : `#/canal/${firstText.id}`;
      } else {
        await refreshWorkspaceData();
      }
      closeDrawers();
    });
  });

  rail.querySelector('#rail-add-server')?.addEventListener('click', () => {
    openCreateServerModal(async (created) => {
      state.activeServerId = created.server_id;
      state.activeTab = 'comunidade';
      await refreshWorkspaceData();
      if (created.first_channel_id) {
        window.location.hash = `#/canal/${created.first_channel_id}`;
      }
    });
  });
}

function renderNavPanel() {
  const tabsEl = document.getElementById('nav-tabs');
  const bodyEl = document.getElementById('nav-body');
  if (!tabsEl || !bodyEl) return;

  tabsEl.innerHTML = `
    <button type="button" class="nav-tab-btn ${state.activeTab === 'loja' ? 'active' : ''}" data-tab="loja">
      <span>🛒</span><span>Loja</span>
    </button>
    <button type="button" class="nav-tab-btn ${state.activeTab === 'biblioteca' ? 'active' : ''}" data-tab="biblioteca">
      <span>🎮</span><span>Biblioteca</span>
    </button>
    <button type="button" class="nav-tab-btn ${state.activeTab === 'comunidade' ? 'active' : ''}" data-tab="comunidade">
      <span>💬</span><span>Comunidade</span>
    </button>
  `;

  tabsEl.querySelectorAll('.nav-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      state.activeTab = tab;
      if (tab === 'loja') {
        window.location.hash = '#/loja';
      } else if (tab === 'biblioteca') {
        window.location.hash = '#/biblioteca';
      } else {
        const srv = state.servers.find((s) => s.id === state.activeServerId) || state.servers[0];
        const ch = srv?.channels?.find((c) => c.type === 'text') || srv?.channels?.[0];
        if (ch) {
          window.location.hash = ch.type === 'voice' ? `#/voz/${ch.id}` : `#/canal/${ch.id}`;
        }
      }
      closeDrawers();
    });
  });

  const hash = window.location.hash || '#/loja';

  if (state.activeTab === 'loja') {
    bodyEl.innerHTML = `
      <div class="nav-section-header">Explorar Loja</div>
      <button type="button" class="nav-link ${hash === '#/loja' ? 'active' : ''}" data-go="#/loja"><span>🏠</span><span>Página Inicial</span></button>
      <button type="button" class="nav-link ${hash === '#/loja/promotions' ? 'active' : ''}" data-go="#/loja/promotions"><span>💸</span><span>Promoções</span></button>
      <button type="button" class="nav-link ${hash === '#/loja/popular' ? 'active' : ''}" data-go="#/loja/popular"><span>🔥</span><span>Mais Populares</span></button>
      <button type="button" class="nav-link ${hash === '#/loja/releases' ? 'active' : ''}" data-go="#/loja/releases"><span>🚀</span><span>Lançamentos</span></button>
      <div class="nav-section-header">Social &amp; Compras</div>
      <button type="button" class="nav-link" id="nav-open-cart"><span>🛒</span><span>Carrinho (${state.cart.length})</span></button>
      <button type="button" class="nav-link ${hash.startsWith('#/dm') ? 'active' : ''}" data-go="#/dms">
        <span>✉️ Mensagens Diretas</span>
        ${state.totalUnreadDms > 0 ? `<span class="badge" style="background:var(--status-dnd);border:none;color:#fff;">${state.totalUnreadDms}</span>` : ''}
      </button>
    `;
  } else if (state.activeTab === 'biblioteca') {
    bodyEl.innerHTML = `
      <div class="nav-section-header">Minha Coleção</div>
      <button type="button" class="nav-link ${hash === '#/biblioteca' ? 'active' : ''}" data-go="#/biblioteca"><span>🎮</span><span>Meus Jogos</span></button>
      <button type="button" class="nav-link ${hash === '#/conquistas' ? 'active' : ''}" data-go="#/conquistas"><span>🏆</span><span>Conquistas</span></button>
      <div class="nav-section-header">Comunicação</div>
      <button type="button" class="nav-link ${hash.startsWith('#/dm') ? 'active' : ''}" data-go="#/dms">
        <span>✉️ Mensagens Diretas</span>
        ${state.totalUnreadDms > 0 ? `<span class="badge" style="background:var(--status-dnd);border:none;color:#fff;">${state.totalUnreadDms}</span>` : ''}
      </button>
    `;
  } else {
    const srv = state.servers.find((s) => s.id === state.activeServerId) || state.servers[0];
    const channels = srv?.channels || [];
    const textChannels = channels.filter((c) => c.type === 'text');
    const voiceChannels = channels.filter((c) => c.type === 'voice');

    bodyEl.innerHTML = `
      <div style="padding:4px 8px 10px;border-bottom:1px solid var(--border-color);margin-bottom:6px;">
        <div style="font-weight:800;font-size:15px;" class="silver-title">${escapeHtml(srv?.icon_emoji || '🎮')} ${escapeHtml(srv?.name || 'Comunidade')}</div>
        <div style="font-size:11px;color:var(--text-secondary);">${srv?.member_count || 1} membros · ${escapeHtml(srv?.description || '')}</div>
      </div>

      <div class="nav-section-header">Canais de Texto</div>
      ${textChannels.map((c) => `
        <button type="button" class="nav-link ${hash === `#/canal/${c.id}` ? 'active' : ''}" data-go="#/canal/${c.id}">
          <span># ${escapeHtml(c.name)}</span>
        </button>
      `).join('')}

      <div class="nav-section-header">Canais de Voz</div>
      ${voiceChannels.map((c) => {
        const activeVoice = Number(state.activeVoice?.channel_id) === Number(c.id);
        const vUsers = activeVoice ? (state.voiceParticipants || []) : (c.voice_users || []);
        return `
          <div>
            <button type="button" class="nav-link ${activeVoice || hash === `#/voz/${c.id}` ? 'active' : ''}" data-go="#/voz/${c.id}">
              <span>🔊 ${escapeHtml(c.name)}</span>
              ${vUsers.length > 0 ? `<span class="badge" style="font-size:10px;">${vUsers.length}</span>` : ''}
            </button>
            ${vUsers.length > 0 ? `
              <div class="channel-voice-users">
                ${vUsers.map((vu) => `
                  <div class="voice-mini-user ${vu.is_speaking && !vu.is_muted ? 'speaking' : ''}">
                    <span>${escapeHtml(vu.avatar_emoji)}</span>
                    <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(vu.display_name)}</span>
                    <span>${vu.is_deafened ? '🔇' : vu.is_muted ? '🎙️' : vu.is_speaking ? '🟢' : ''}</span>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;
      }).join('')}

      <div class="nav-section-header">Privado</div>
      <button type="button" class="nav-link ${hash.startsWith('#/dm') ? 'active' : ''}" data-go="#/dms">
        <span>✉️ Mensagens Diretas</span>
        ${state.totalUnreadDms > 0 ? `<span class="badge" style="background:var(--status-dnd);border:none;color:#fff;">${state.totalUnreadDms}</span>` : ''}
      </button>
    `;
  }

  bodyEl.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.location.hash = btn.dataset.go;
      closeDrawers();
    });
  });

  bodyEl.querySelector('#nav-open-cart')?.addEventListener('click', () => {
    openCartModal(() => handleRoute());
  });

  renderVoiceDockAndFloatingBar();
  renderUserFooter();
}

function renderUserFooter() {
  const footer = document.getElementById('user-footer');
  if (!footer || !state.user) return;
  const u = state.user;
  const statusInfo = STATUS_META[u.status] || STATUS_META.online;
  const subText = u.playing_game_title
    ? `🎮 ${u.playing_game_title}`
    : (u.custom_status || statusInfo.label);

  footer.innerHTML = `
    <div class="user-footer-info" id="user-status-trigger" title="Alterar status">
      ${renderAvatarWithStatus(u, 36)}
      <div class="user-footer-text">
        <div class="user-footer-name">${escapeHtml(u.display_name)}</div>
        <div class="user-footer-sub">${escapeHtml(subText)}</div>
      </div>
    </div>
    <div class="user-footer-actions">
      <button type="button" class="icon-btn ${u.mic_muted ? 'active-danger' : ''}" id="btn-toggle-mic" title="${u.mic_muted ? 'Ativar microfone' : 'Mutar microfone'}">
        ${u.mic_muted ? '🔇' : '🎙️'}
      </button>
      <button type="button" class="icon-btn ${u.deafened ? 'active-danger' : ''}" id="btn-toggle-deafen" title="${u.deafened ? 'Ativar áudio' : 'Ensurdecer (Deafen)'}">
        ${u.deafened ? '🔕' : '🎧'}
      </button>
      <button type="button" class="icon-btn" id="btn-open-settings" title="Configurações">⚙️</button>
    </div>
    <div class="status-popover hidden" id="status-popover">
      ${['online', 'away', 'dnd', 'invisible'].map((st) => `
        <button type="button" class="status-option" data-status="${st}">
          <span class="status-dot ${STATUS_META[st].cls}" style="border:none;"></span>
          <span>${STATUS_META[st].label}</span>
        </button>
      `).join('')}
    </div>
  `;

  const pop = footer.querySelector('#status-popover');
  footer.querySelector('#user-status-trigger')?.addEventListener('click', (e) => {
    e.stopPropagation();
    pop.classList.toggle('hidden');
  });

  footer.querySelectorAll('.status-option').forEach((opt) => {
    opt.addEventListener('click', async () => {
      pop.classList.add('hidden');
      try {
        const res = await apiPost('api/status.php', { status: opt.dataset.status });
        state.user = res.user;
        renderUserFooter();
        showToast('Status atualizado', STATUS_META[opt.dataset.status].label, 'info');
      } catch (err) {
        showToast('Erro', err.message, 'error');
      }
    });
  });

  footer.querySelector('#btn-toggle-mic')?.addEventListener('click', () => toggleMicState());
  footer.querySelector('#btn-toggle-deafen')?.addEventListener('click', () => toggleDeafenState());
  footer.querySelector('#btn-open-settings')?.addEventListener('click', () => {
    openSettingsModal(
      () => {
        renderUserFooter();
        renderFriendsRail();
      },
      async () => {
        await apiPost('api/auth.php', { action: 'logout' });
        disconnectLocalTimers();
        state.user = null;
        state.activeVoice = null;
        showAuthOrWorkspace();
      }
    );
  });
}

async function toggleMicState() {
  if (!state.user) return;
  const nextMuted = state.user.mic_muted ? 0 : 1;
  const nextDeafened = nextMuted === 0 ? 0 : state.user.deafened;
  try {
    const res = await apiPost('api/status.php', { mic_muted: nextMuted, deafened: nextDeafened });
    state.user = res.user;
    renderUserFooter();
    renderVoiceDockAndFloatingBar();
  } catch (err) {
    showToast('Erro', err.message, 'error');
  }
}

async function toggleDeafenState() {
  if (!state.user) return;
  const nextDeaf = state.user.deafened ? 0 : 1;
  const nextMuted = nextDeaf === 1 ? 1 : 0;
  try {
    const res = await apiPost('api/status.php', { mic_muted: nextMuted, deafened: nextDeaf });
    state.user = res.user;
    renderUserFooter();
    renderVoiceDockAndFloatingBar();
  } catch (err) {
    showToast('Erro', err.message, 'error');
  }
}

function renderVoiceDockAndFloatingBar() {
  const dock = document.getElementById('voice-panel-dock');
  const floatBar = document.getElementById('floating-voice-bar');
  if (!dock || !floatBar) return;

  if (!state.activeVoice) {
    dock.classList.add('hidden');
    floatBar.classList.add('hidden');
    if (voiceTimerInterval) {
      clearInterval(voiceTimerInterval);
      voiceTimerInterval = null;
    }
    return;
  }

  dock.classList.remove('hidden');
  dock.innerHTML = `
    <div class="voice-dock-meta">
      <div class="voice-dock-title">🟢 Voz Conectada</div>
      <div class="voice-dock-sub">🔊 ${escapeHtml(state.activeVoice.channel_name)}</div>
    </div>
    <button type="button" class="icon-btn active-danger" id="dock-disconnect-btn" title="Desconectar">📞</button>
  `;
  dock.querySelector('#dock-disconnect-btn')?.addEventListener('click', leaveVoiceChannel);

  const u = state.user;
  const formatElapsed = () => {
    const sec = Math.max(0, Math.floor((Date.now() - state.activeVoice.joinedAt) / 1000));
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  floatBar.classList.remove('hidden');
  floatBar.innerHTML = `
    <span style="font-size:12px;font-weight:700;color:var(--silver-light);">🔊 ${escapeHtml(state.activeVoice.channel_name)}</span>
    <span class="voice-timer" id="voice-call-timer">${formatElapsed()}</span>
    <button type="button" class="icon-btn ${u.mic_muted ? 'active-danger' : 'active-good'}" id="fv-mic" title="Mutar">${u.mic_muted ? '🔇' : '🎙️'}</button>
    <button type="button" class="icon-btn ${u.deafened ? 'active-danger' : ''}" id="fv-deaf" title="Deafen">${u.deafened ? '🔕' : '🎧'}</button>
    <button type="button" class="icon-btn ${state.activeVoice.screenSharing ? 'active-good' : ''}" id="fv-screen" title="Compartilhar tela ao vivo">🖥️</button>
    <button type="button" class="btn btn-sm btn-danger" id="fv-leave">Desconectar</button>
  `;

  if (!voiceTimerInterval) {
    voiceTimerInterval = setInterval(() => {
      const el = document.getElementById('voice-call-timer');
      if (el && state.activeVoice) el.textContent = formatElapsed();
    }, 1000);
  }

  floatBar.querySelector('#fv-mic')?.addEventListener('click', toggleMicState);
  floatBar.querySelector('#fv-deaf')?.addEventListener('click', toggleDeafenState);
  floatBar.querySelector('#fv-leave')?.addEventListener('click', leaveVoiceChannel);
  floatBar.querySelector('#fv-screen')?.addEventListener('click', toggleRealScreenShare);
}

async function stopScreenShareStream() {
  if (state.screenStream) {
    state.screenStream.getTracks().forEach((t) => t.stop());
    state.screenStream = null;
  }
  if (state.activeVoice) {
    state.activeVoice.screenSharing = false;
    renderVoiceDockAndFloatingBar();
    try {
      await apiPost('api/voice.php', {
        action: 'heartbeat',
        is_muted: Boolean(state.user?.mic_muted),
        is_deafened: Boolean(state.user?.deafened),
        is_screen_sharing: false,
        is_speaking: !state.user?.mic_muted,
      });
    } catch {
      // Ignora erro transitorio
    }
  }
  if (window.location.hash.startsWith('#/voz/')) {
    handleRoute();
  }
}

async function toggleRealScreenShare() {
  if (!state.activeVoice) return;
  if (state.screenStream) {
    await stopScreenShareStream();
    showToast('Transmissão encerrada', 'Você parou de compartilhar sua tela.', 'info');
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    showToast('Navegador incompatível', 'Compartilhamento de tela requer HTTPS ou localhost em navegador moderno.', 'error');
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { cursor: 'always' },
      audio: true,
    });
    state.screenStream = stream;
    state.activeVoice.screenSharing = true;

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        stopScreenShareStream();
      };
    }

    renderVoiceDockAndFloatingBar();
    try {
      await apiPost('api/voice.php', {
        action: 'heartbeat',
        is_muted: Boolean(state.user?.mic_muted),
        is_deafened: Boolean(state.user?.deafened),
        is_screen_sharing: true,
        is_speaking: !state.user?.mic_muted,
      });
    } catch {
      // Ignora erro transitorio
    }

    showToast('Tela ao vivo!', 'Transmissão iniciada com sucesso.', 'success');
    if (window.location.hash.startsWith('#/voz/')) {
      handleRoute();
    } else {
      openScreenShareModal(state.activeVoice.channel_name, stopScreenShareStream);
    }
  } catch (err) {
    if (err.name !== 'NotAllowedError') {
      showToast('Erro na transmissão', err.message, 'error');
    } else {
      showToast('Transmissão cancelada', 'Nenhuma tela ou janela foi selecionada.', 'info');
    }
  }
}

async function leaveVoiceChannel() {
  if (state.screenStream) {
    state.screenStream.getTracks().forEach((t) => t.stop());
    state.screenStream = null;
  }
  try {
    await apiPost('api/voice.php', { action: 'leave' });
  } catch {
    // Ignora
  }
  state.activeVoice = null;
  state.voiceParticipants = [];
  renderVoiceDockAndFloatingBar();
  await refreshWorkspaceData();
  showToast('Chamada encerrada', 'Você saiu do canal de voz.', 'info');
  if (window.location.hash.startsWith('#/voz/')) {
    window.location.hash = '#/loja';
  }
}

function renderFriendsRail() {
  const rail = document.getElementById('friends-rail-content');
  if (!rail) return;

  const playing = state.friends.filter((f) => f.playing_game_id && f.status !== 'invisible');
  const online = state.friends.filter((f) => !f.playing_game_id && ['online', 'away', 'dnd'].includes(f.status));
  const offline = state.friends.filter((f) => f.status === 'invisible' || f.status === 'offline');

  const renderGroup = (title, list) => {
    if (list.length === 0) return '';
    return `
      <div class="friend-group-label">${title} — ${list.length}</div>
      ${list.map((f) => `
        <div class="friend-card" data-friend-id="${f.id}">
          <div class="friend-row-top open-friend-profile" data-id="${f.id}">
            ${renderAvatarWithStatus(f, 34)}
            <div class="friend-meta">
              <div class="friend-name">${escapeHtml(f.display_name)}</div>
              <div class="friend-sub ${f.playing_game_title ? 'playing' : ''}">
                ${escapeHtml(f.playing_game_title ? `🎮 ${f.playing_game_title}` : (f.custom_status || STATUS_META[f.status]?.label || 'Offline'))}
              </div>
            </div>
          </div>
          <div class="friend-actions">
            ${f.voice_channel_id ? `
              <button type="button" class="btn btn-sm btn-success join-friend-call" data-ch="${f.voice_channel_id}" data-srv="${f.voice_server_id || 1}" style="padding:3px 8px;font-size:11px;">
                🔊 Entrar na call
              </button>
            ` : ''}
            <button type="button" class="btn btn-sm open-friend-dm" data-id="${f.id}" style="padding:3px 8px;font-size:11px;">
              💬 DM ${f.unread_dm > 0 ? `(${f.unread_dm})` : ''}
            </button>
          </div>
        </div>
      `).join('')}
    `;
  };

  rail.innerHTML = `
    <div class="friends-header">
      <h3 class="silver-title">Amigos (${state.friends.length})</h3>
      <button type="button" class="btn btn-sm btn-primary" id="btn-add-friend" title="Adicionar amigo">+</button>
    </div>
    ${renderGroup('Jogando agora', playing)}
    ${renderGroup('Online', online)}
    ${renderGroup('Offline', offline)}
  `;

  rail.querySelector('#btn-add-friend')?.addEventListener('click', () => {
    openAddFriendModal(() => refreshWorkspaceData());
  });

  rail.querySelectorAll('.open-friend-profile').forEach((row) => {
    row.addEventListener('click', () => {
      const f = state.friends.find((x) => x.id === Number(row.dataset.id));
      if (!f) return;
      openFriendProfileModal(f, {
        onOpenDm: (fid) => {
          closeDrawers();
          window.location.hash = `#/dm/${fid}`;
        },
        onJoinCall: (chId, srvId) => {
          if (srvId) state.activeServerId = srvId;
          state.activeTab = 'comunidade';
          closeDrawers();
          window.location.hash = `#/voz/${chId}`;
        },
      });
    });
  });

  rail.querySelectorAll('.join-friend-call').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeServerId = Number(btn.dataset.srv || 1);
      state.activeTab = 'comunidade';
      closeDrawers();
      window.location.hash = `#/voz/${btn.dataset.ch}`;
    });
  });

  rail.querySelectorAll('.open-friend-dm').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeDrawers();
      window.location.hash = `#/dm/${btn.dataset.id}`;
    });
  });
}

async function handleRoute() {
  if (!state.user) return;
  const main = document.getElementById('app-main');
  const breadcrumb = document.getElementById('topbar-breadcrumb');
  if (!main || !breadcrumb) return;

  main.classList.remove('chat-mode');
  const hash = window.location.hash || '#/loja';
  const parts = hash.replace(/^#\/?/, '').split('/');
  const route = parts[0] || 'loja';
  const param = parts[1] || '';

  if (route === 'loja') {
    state.activeTab = 'loja';
    breadcrumb.innerHTML = '🛒 <span class="silver-title">Loja ArenaHub</span>';
    renderServerRail();
    renderNavPanel();
    await renderStoreView(main, param);
  } else if (route === 'jogo') {
    state.activeTab = 'loja';
    breadcrumb.innerHTML = '🎮 <span class="silver-title">Detalhes do Jogo</span>';
    renderServerRail();
    renderNavPanel();
    await renderGameDetailView(main, Number(param));
  } else if (route === 'biblioteca') {
    state.activeTab = 'biblioteca';
    breadcrumb.innerHTML = '📚 <span class="silver-title">Minha Biblioteca</span>';
    renderServerRail();
    renderNavPanel();
    await renderLibraryView(main, 'games');
  } else if (route === 'conquistas') {
    state.activeTab = 'biblioteca';
    breadcrumb.innerHTML = '🏆 <span class="silver-title">Conquistas</span>';
    renderServerRail();
    renderNavPanel();
    await renderLibraryView(main, 'achievements');
  } else if (route === 'canal') {
    const chId = Number(param);
    const ownerSrv = state.servers.find((s) => s.channels?.some((c) => c.id === chId));
    if (ownerSrv) state.activeServerId = ownerSrv.id;
    const chObj = ownerSrv?.channels?.find((c) => c.id === chId);
    state.activeTab = 'comunidade';
    breadcrumb.innerHTML = `# ${escapeHtml(chObj?.name || 'canal')} ${chObj?.topic ? `<span class="topbar-topic">${escapeHtml(chObj.topic)}</span>` : ''}`;
    renderServerRail();
    renderNavPanel();
    await renderTextChannelView(main, chId);
  } else if (route === 'voz') {
    const chId = Number(param);
    const ownerSrv = state.servers.find((s) => s.channels?.some((c) => c.id === chId));
    if (ownerSrv) state.activeServerId = ownerSrv.id;
    const chObj = ownerSrv?.channels?.find((c) => c.id === chId);
    state.activeTab = 'comunidade';
    breadcrumb.innerHTML = `🔊 <span class="silver-title">${escapeHtml(chObj?.name || 'Canal de Voz')}</span>`;
    renderServerRail();
    renderNavPanel();
    await renderVoiceChannelView(main, chId);
  } else if (route === 'dm' || route === 'dms') {
    breadcrumb.innerHTML = '✉️ <span class="silver-title">Mensagens Diretas</span>';
    renderServerRail();
    renderNavPanel();
    await renderDmView(main, Number(param || 0));
  } else {
    window.location.hash = '#/loja';
  }
}

function startBackgroundHeartbeats() {
  disconnectLocalTimers();

  state.pollTimers.voice = setInterval(async () => {
    if (!state.user || !state.activeVoice) return;
    try {
      const res = await apiPost('api/voice.php', {
        action: 'heartbeat',
        is_muted: Boolean(state.user.mic_muted),
        is_deafened: Boolean(state.user.deafened),
        is_screen_sharing: Boolean(state.activeVoice.screenSharing),
        is_speaking: !state.user.mic_muted && Math.random() > 0.35,
      });
      state.voiceParticipants = res.participants || [];
      renderNavPanel();
    } catch {
      // Silencia
    }
  }, 5000);

  state.pollTimers.global = setInterval(async () => {
    if (!state.user) return;
    try {
      await refreshWorkspaceData();
    } catch {
      // Silencia
    }
  }, 15000);
}

function disconnectLocalTimers() {
  Object.keys(state.pollTimers).forEach((k) => {
    if (state.pollTimers[k]) {
      clearInterval(state.pollTimers[k]);
      state.pollTimers[k] = null;
    }
  });
  if (voiceTimerInterval) {
    clearInterval(voiceTimerInterval);
    voiceTimerInterval = null;
  }
}

async function showAuthOrWorkspace() {
  const authScreen = document.getElementById('auth-screen');
  const shell = document.getElementById('workspace-shell');

  if (!state.user) {
    shell?.classList.add('hidden');
    authScreen?.classList.remove('hidden');
    renderAuthScreen(async (user) => {
      state.user = user;
      await showAuthOrWorkspace();
    });
    return;
  }

  authScreen?.classList.add('hidden');
  shell?.classList.remove('hidden');
  updateTopbarStatus();
  await refreshWorkspaceData();

  try {
    const vData = await apiGet('api/voice.php');
    if (vData.active_voice) {
      state.activeVoice = {
        channel_id: Number(vData.active_voice.channel_id),
        channel_name: vData.active_voice.channel_name,
        server_id: Number(vData.active_voice.server_id),
        joinedAt: Date.now(),
        screenSharing: Boolean(Number(vData.active_voice.is_screen_sharing)),
      };
      state.voiceParticipants = vData.participants || [];
      renderVoiceDockAndFloatingBar();
    }
  } catch {
    // Ignora
  }

  startBackgroundHeartbeats();
  await handleRoute();
}

async function bootstrap() {
  setLibraryHooks({
    onUserChange: () => {
      renderUserFooter();
      renderFriendsRail();
    },
    onSessionEnd: () => {
      if (window.location.hash.startsWith('#/biblioteca') || window.location.hash.startsWith('#/jogo/')) {
        handleRoute();
      }
    },
  });

  setCommunityCallbacks({
    onVoiceUpdated: () => {
      renderNavPanel();
      renderVoiceDockAndFloatingBar();
    },
    onMessagesRead: () => {
      refreshWorkspaceData();
    },
    onToggleScreenShare: toggleRealScreenShare,
  });

  document.getElementById('btn-toggle-nav')?.addEventListener('click', openNavDrawer);
  document.getElementById('btn-toggle-friends')?.addEventListener('click', openFriendsDrawer);
  document.getElementById('drawer-backdrop')?.addEventListener('click', closeDrawers);
  document.getElementById('btn-open-cart')?.addEventListener('click', () => {
    openCartModal(() => handleRoute());
  });
  document.getElementById('btn-active-game')?.addEventListener('click', async () => {
    await stopCurrentGameSession();
    if (window.location.hash === '#/biblioteca') {
      handleRoute();
    }
  });

  document.addEventListener('click', () => {
    document.getElementById('status-popover')?.classList.add('hidden');
  });

  window.addEventListener('hashchange', () => {
    handleRoute();
  });

  try {
    const session = await apiGet('api/auth.php');
    state.csrfToken = session.csrf_token;
    state.user = session.user;
  } catch (err) {
    showToast('Erro de conexão com PHP/MySQL', err.message, 'error');
  }

  await showAuthOrWorkspace();
}

bootstrap();
