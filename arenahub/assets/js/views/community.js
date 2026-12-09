import { apiGet, apiPost, escapeHtml, formatTime, state } from '../api.js';
import { renderGameArtSvg } from '../svg.js';
import { openModal, renderAvatarWithStatus, showToast } from '../ui.js';

const QUICK_EMOJIS = ['🔥', '🎮', '⚡', '😂', '👏', '💜', '🚀', '🎯', '⚔️', '🤯', '👑', '🏆'];
const SIMULATED_MEDIA = [
  { title: 'Clutch 1v4 na Estação Orbital', theme: 'violet-cyber' },
  { title: 'Drift Noturno — Recorde da Pista', theme: 'crimson-neon' },
  { title: 'Chefe Derrotado sem Dano', theme: 'aether-gold' },
  { title: 'Base Espacial Concluída', theme: 'deep-space' },
];

let communityCallbacks = {
  onVoiceUpdated: null,
  onMessagesRead: null,
  onToggleScreenShare: null,
};

export function setCommunityCallbacks(cbs) {
  communityCallbacks = { ...communityCallbacks, ...cbs };
}

function clearChatTimer() {
  if (state.pollTimers.chat) {
    clearInterval(state.pollTimers.chat);
    state.pollTimers.chat = null;
  }
}

function renderMessageItem(msg, isDm = false, dmFriend = null) {
  const author = isDm
    ? (msg.sender_id === state.user.id ? state.user : dmFriend)
    : msg;

  return `
    <div class="chat-msg" data-msg-id="${msg.id}">
      ${renderAvatarWithStatus(author, 38)}
      <div class="chat-msg-body">
        <div class="chat-msg-head">
          <span class="chat-author">${escapeHtml(author.display_name)}</span>
          ${author.is_bot ? '<span class="badge-bot">BOT</span>' : ''}
          <span class="chat-time">${formatTime(msg.created_at)}</span>
        </div>
        <div class="chat-text">${escapeHtml(msg.content)}</div>
        ${msg.attachment_title ? `
          <div class="chat-attachment">
            ${renderGameArtSvg(msg.attachment_theme || 'violet-cyber', '📸', msg.attachment_title, 'combat')}
            <div class="chat-attachment-cap">📎 ${escapeHtml(msg.attachment_title)}</div>
          </div>
        ` : ''}
        ${!isDm ? `
          <div class="reactions-row" data-reactions-for="${msg.id}">
            ${renderReactionsHtml(msg.id, msg.reactions || [])}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function renderReactionsHtml(msgId, reactions) {
  const pills = reactions.map((r) => `
    <button type="button" class="reaction-pill ${r.reacted_by_me ? 'active' : ''}" data-msg-id="${msgId}" data-emoji="${escapeHtml(r.emoji)}">
      <span>${escapeHtml(r.emoji)}</span> <span>${r.count}</span>
    </button>
  `).join('');
  return `
    ${pills}
    <button type="button" class="reaction-pill add-quick-react" data-msg-id="${msgId}" title="Reagir">+ 😀</button>
  `;
}

export async function renderTextChannelView(container, channelId) {
  clearChatTimer();
  container.classList.add('chat-mode');
  container.innerHTML = '<div style="padding:24px;color:var(--text-secondary);">Carregando mensagens do canal...</div>';

  let lastMsgId = 0;
  let typingTimeout = null;
  let pendingAttachment = null;

  try {
    const initial = await apiGet(`api/messages.php?channel_id=${channelId}&after_id=0`);
    const { channel, messages, typing_users, members } = initial;

    container.innerHTML = `
      <div class="chat-layout">
        <div class="chat-column">
          <div class="chat-messages" id="chat-messages-box"></div>
          <div class="chat-typing-bar" id="chat-typing-bar"></div>
          <div class="chat-composer-wrap">
            <div id="pending-attach-preview" class="hidden" style="margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;background:var(--bg-card);border:1px solid var(--border-color);border-radius:8px;padding:6px 10px;font-size:12px;">
              <span id="pending-attach-name"></span>
              <button type="button" class="icon-btn" id="clear-attach-btn" style="width:24px;height:24px;">✕</button>
            </div>
            <form class="chat-composer" id="channel-composer-form">
              <button type="button" class="icon-btn" id="btn-sim-upload" title="Enviar captura simulada">🖼️</button>
              <input type="text" id="channel-msg-input" autocomplete="off" placeholder="Conversar em #${escapeHtml(channel.name)} (dica: digite !ajuda ou !sorteio)" />
              <button type="button" class="icon-btn" id="btn-toggle-emoji" title="Emojis">😀</button>
              <button type="submit" class="btn btn-sm btn-primary">Enviar</button>
            </form>
            <div class="emoji-popover hidden" id="emoji-popover">
              ${QUICK_EMOJIS.map((em) => `<button type="button" class="emoji-btn" data-emoji="${em}">${em}</button>`).join('')}
            </div>
          </div>
        </div>

        <aside class="chat-members-col">
          <div class="nav-section-header" style="padding-top:0;">Membros (${members.length})</div>
          ${members.map((m) => `
            <div style="display:flex;align-items:center;gap:8px;padding:6px;border-radius:8px;">
              ${renderAvatarWithStatus(m, 30)}
              <div style="min-width:0;">
                <div style="font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(m.display_name)} ${m.is_bot ? '<span class="badge-bot">BOT</span>' : ''}
                </div>
                <div style="font-size:10.5px;color:var(--text-secondary);">${escapeHtml(m.role)}</div>
              </div>
            </div>
          `).join('')}
        </aside>
      </div>
    `;

    const box = container.querySelector('#chat-messages-box');
    const typingBar = container.querySelector('#chat-typing-bar');
    const msgInput = container.querySelector('#channel-msg-input');
    const emojiPop = container.querySelector('#emoji-popover');

    const updateTypingBar = (users) => {
      if (!users || users.length === 0) {
        typingBar.textContent = '';
      } else if (users.length === 1) {
        typingBar.textContent = `${users[0].display_name} está digitando…`;
      } else {
        typingBar.textContent = `${users.map((u) => u.display_name).join(', ')} estão digitando…`;
      }
    };

    const appendMessages = (list) => {
      if (!list || list.length === 0) return;
      const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 110;
      list.forEach((m) => {
        if (box.querySelector(`[data-msg-id="${m.id}"]`)) return;
        box.insertAdjacentHTML('beforeend', renderMessageItem(m));
        if (m.id > lastMsgId) lastMsgId = m.id;
      });
      bindReactions();
      if (nearBottom || list.length > 3) {
        box.scrollTop = box.scrollHeight;
      }
    };

    const bindReactions = () => {
      box.querySelectorAll('.reaction-pill[data-emoji]').forEach((btn) => {
        btn.onclick = async () => {
          try {
            const out = await apiPost('api/messages.php', {
              action: 'react',
              message_id: Number(btn.dataset.msgId),
              emoji: btn.dataset.emoji,
            });
            const row = box.querySelector(`[data-reactions-for="${out.message_id}"]`);
            if (row) {
              row.innerHTML = renderReactionsHtml(out.message_id, out.reactions);
              bindReactions();
            }
          } catch (err) {
            showToast('Erro ao reagir', err.message, 'error');
          }
        };
      });

      box.querySelectorAll('.add-quick-react').forEach((btn) => {
        btn.onclick = async () => {
          const picked = QUICK_EMOJIS[Math.floor(Math.random() * 5)];
          try {
            const out = await apiPost('api/messages.php', {
              action: 'react',
              message_id: Number(btn.dataset.msgId),
              emoji: picked,
            });
            const row = box.querySelector(`[data-reactions-for="${out.message_id}"]`);
            if (row) {
              row.innerHTML = renderReactionsHtml(out.message_id, out.reactions);
              bindReactions();
            }
          } catch (err) {
            showToast('Erro', err.message, 'error');
          }
        };
      });
    };

    appendMessages(messages);
    updateTypingBar(typing_users);
    box.scrollTop = box.scrollHeight;

    // Polling AJAX a cada 2.5s buscando apenas id > lastMsgId
    state.pollTimers.chat = setInterval(async () => {
      if (!document.body.contains(box)) {
        clearChatTimer();
        return;
      }
      try {
        const poll = await apiGet(`api/messages.php?channel_id=${channelId}&after_id=${lastMsgId}`);
        appendMessages(poll.messages);
        updateTypingBar(poll.typing_users);
        if (poll.reactions_map) {
          Object.entries(poll.reactions_map).forEach(([mid, list]) => {
            const row = box.querySelector(`[data-reactions-for="${mid}"]`);
            if (row) row.innerHTML = renderReactionsHtml(Number(mid), list);
          });
          bindReactions();
        }
      } catch {
        // Silencia falha transitoria de rede durante polling
      }
    }, 2500);

    container.querySelector('#btn-toggle-emoji')?.addEventListener('click', () => {
      emojiPop.classList.toggle('hidden');
    });
    emojiPop.querySelectorAll('.emoji-btn').forEach((eb) => {
      eb.addEventListener('click', () => {
        msgInput.value += eb.dataset.emoji;
        emojiPop.classList.add('hidden');
        msgInput.focus();
      });
    });

    container.querySelector('#btn-sim-upload')?.addEventListener('click', () => {
      openModal('Enviar Captura de Jogo (Simulada)', `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${SIMULATED_MEDIA.map((m, idx) => `
            <div class="game-card sim-media-pick" data-idx="${idx}" style="cursor:pointer;">
              <div class="game-cover">${renderGameArtSvg(m.theme, '📸', m.title, 'combat')}</div>
              <div style="padding:8px;font-size:12px;font-weight:600;">${escapeHtml(m.title)}</div>
            </div>
          `).join('')}
        </div>
      `, (mRoot, close) => {
        mRoot.querySelectorAll('.sim-media-pick').forEach((card) => {
          card.addEventListener('click', () => {
            pendingAttachment = SIMULATED_MEDIA[Number(card.dataset.idx)];
            container.querySelector('#pending-attach-name').textContent = `🖼️ Anexo: ${pendingAttachment.title}`;
            container.querySelector('#pending-attach-preview').classList.remove('hidden');
            close();
          });
        });
      });
    });

    container.querySelector('#clear-attach-btn')?.addEventListener('click', () => {
      pendingAttachment = null;
      container.querySelector('#pending-attach-preview').classList.add('hidden');
    });

    msgInput.addEventListener('input', () => {
      clearTimeout(typingTimeout);
      apiPost('api/messages.php', { action: 'typing', channel_id: channelId }).catch(() => {});
      typingTimeout = setTimeout(() => {
        apiPost('api/messages.php', { action: 'typing', channel_id: 0 }).catch(() => {});
      }, 2800);
    });

    container.querySelector('#channel-composer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = msgInput.value.trim();
      if (!content && !pendingAttachment) return;
      try {
        await apiPost('api/messages.php', {
          action: 'send',
          channel_id: channelId,
          content,
          attachment_title: pendingAttachment?.title || '',
          attachment_theme: pendingAttachment?.theme || '',
        });
        msgInput.value = '';
        pendingAttachment = null;
        container.querySelector('#pending-attach-preview').classList.add('hidden');
        const poll = await apiGet(`api/messages.php?channel_id=${channelId}&after_id=${lastMsgId}`);
        appendMessages(poll.messages);
        updateTypingBar(poll.typing_users);
      } catch (err) {
        showToast('Erro ao enviar mensagem', err.message, 'error');
      }
    });
  } catch (err) {
    container.classList.remove('chat-mode');
    container.innerHTML = `<div class="spec-card"><p style="color:var(--status-dnd);">${escapeHtml(err.message)}</p></div>`;
  }
}

export async function renderVoiceChannelView(container, channelId) {
  clearChatTimer();
  container.classList.remove('chat-mode');
  container.innerHTML = '<div style="padding:24px;color:var(--text-secondary);">Conectando ao canal de voz...</div>';

  try {
    const joined = await apiPost('api/voice.php', { action: 'join', channel_id: channelId });
    state.activeVoice = {
      channel_id: joined.channel.id,
      channel_name: joined.channel.name,
      server_id: joined.channel.server_id,
      joinedAt: Date.now(),
      screenSharing: false,
    };
    state.voiceParticipants = joined.participants || [];
    if (communityCallbacks.onVoiceUpdated) communityCallbacks.onVoiceUpdated();

    showToast(`Conectado em 🔊 ${joined.channel.name}`, 'Áudio simulado ativo (WebRTC como evolução futura).', 'success');

    const drawStage = () => {
      if (!document.body.contains(container)) return;
      const list = state.voiceParticipants || [];
      const existingVideo = container.querySelector('#live-screen-video');
      if (existingVideo && state.screenStream) {
        // Atualiza apenas a grade de participantes para nao interromper o video ao vivo
        const grid = container.querySelector('#voice-stage-grid');
        if (grid) {
          grid.innerHTML = renderVoiceTilesHtml(list);
          return;
        }
      }

      const trackSettings = state.screenStream?.getVideoTracks?.()[0]?.getSettings?.() || {};
      const resLabel = trackSettings.width && trackSettings.height
        ? `${trackSettings.width}×${trackSettings.height}`
        : 'AO VIVO';

      container.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div>
            <h1 class="silver-title" style="margin:0;font-size:26px;">🔊 ${escapeHtml(joined.channel.name)}</h1>
            <div style="font-size:13px;color:var(--text-secondary);">${escapeHtml(joined.channel.topic || 'Canal de voz em tempo real (presença persistida no banco)')}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn-sm ${state.screenStream ? 'btn-danger' : 'btn-primary'}" id="voice-stage-share-btn">
              ${state.screenStream ? '⏹ Parar Transmissão' : '🖥️ Compartilhar Tela'}
            </button>
            <span class="badge badge-discount">🟢 Conectado (${list.length} na call)</span>
          </div>
        </div>

        ${state.screenStream ? `
          <div class="screen-share-stage">
            <div style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border-color);background:rgba(18,15,28,0.8);">
              <span style="font-size:13px;font-weight:700;color:var(--status-online);">🔴 Transmissão de Tela ao Vivo (${escapeHtml(resLabel)})</span>
              <span style="font-size:11px;color:var(--text-secondary);">Captura real via Web Screen Capture API</span>
            </div>
            <video id="live-screen-video" class="screen-share-video" autoplay playsinline muted></video>
          </div>
        ` : ''}

        <div class="voice-stage-grid" id="voice-stage-grid">
          ${renderVoiceTilesHtml(list)}
        </div>

        <div class="spec-card" style="margin-top:24px;">
          <h4 style="margin:0 0 6px;">Sobre o Chat de Voz e Transmissão</h4>
          <p style="margin:0;color:var(--text-secondary);font-size:13px;">
            Sua presença e controles (Mutar, Deafen e Compartilhar Tela ao vivo via <code>getDisplayMedia</code>) são sincronizados no MySQL por heartbeat.
            O anel verde animado indica quem está falando no momento.
          </p>
        </div>
      `;

      const vid = container.querySelector('#live-screen-video');
      if (vid && state.screenStream) {
        vid.srcObject = state.screenStream;
      }
      container.querySelector('#voice-stage-share-btn')?.addEventListener('click', () => {
        if (communityCallbacks.onToggleScreenShare) communityCallbacks.onToggleScreenShare();
      });
    };

    const renderVoiceTilesHtml = (list) => list.map((p) => `
      <div class="voice-tile ${p.is_speaking && !p.is_muted ? 'speaking' : ''}">
        <div class="voice-avatar-ring">
          ${renderAvatarWithStatus(p, 72)}
        </div>
        <div style="font-weight:700;font-size:15px;">${escapeHtml(p.display_name)}</div>
        <div style="font-size:12px;color:${p.is_speaking && !p.is_muted ? 'var(--status-online)' : 'var(--text-secondary)'};">
          ${p.is_deafened ? '🔇 Ensurdecido' : p.is_muted ? '🎙️ Mutado' : p.is_speaking ? '🟢 Falando agora...' : 'Em silêncio'}
        </div>
        ${p.is_screen_sharing ? '<span class="badge">🖥️ Transmitindo tela</span>' : ''}
      </div>
    `).join('');

    drawStage();

    // Atualiza palco quando heartbeat atualizar participantes
    const stageInterval = setInterval(() => {
      if (!document.body.contains(container) || Number(state.activeVoice?.channel_id) !== Number(channelId)) {
        clearInterval(stageInterval);
        return;
      }
      drawStage();
    }, 2500);
  } catch (err) {
    container.innerHTML = `<div class="spec-card"><p style="color:var(--status-dnd);">${escapeHtml(err.message)}</p></div>`;
  }
}

export async function renderDmView(container, friendId = 0) {
  clearChatTimer();
  container.classList.add('chat-mode');

  try {
    const convData = await apiGet('api/dms.php');
    const conversations = convData.conversations || [];
    const targetId = friendId > 0 ? friendId : (conversations[0]?.id || 0);

    if (!targetId) {
      container.classList.remove('chat-mode');
      container.innerHTML = '<div class="spec-card"><p>Você ainda não tem amigos para conversar por DM.</p></div>';
      return;
    }

    const dmData = await apiGet(`api/dms.php?friend_id=${targetId}`);
    const { friend, messages } = dmData;
    if (communityCallbacks.onMessagesRead) communityCallbacks.onMessagesRead();

    let lastDmId = 0;
    let pendingAttach = null;

    container.innerHTML = `
      <div class="chat-layout">
        <div class="chat-column">
          <div style="padding:10px 18px;border-bottom:1px solid var(--border-color);background:rgba(18,15,28,0.6);display:flex;align-items:center;gap:10px;">
            ${renderAvatarWithStatus(friend, 34)}
            <div>
              <div style="font-weight:700;">${escapeHtml(friend.display_name)}</div>
              <div style="font-size:11px;color:var(--text-secondary);">${escapeHtml(friend.playing_game_title ? `Jogando ${friend.playing_game_title}` : (friend.custom_status || `@${friend.username}`))}</div>
            </div>
          </div>

          <div class="chat-messages" id="dm-messages-box"></div>
          <div class="chat-typing-bar" id="dm-typing-bar"></div>

          <div class="chat-composer-wrap">
            <div id="dm-attach-preview" class="hidden" style="margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;background:var(--bg-card);border:1px solid var(--border-color);border-radius:8px;padding:6px 10px;font-size:12px;">
              <span id="dm-attach-name"></span>
              <button type="button" class="icon-btn" id="dm-clear-attach" style="width:24px;height:24px;">✕</button>
            </div>
            <form class="chat-composer" id="dm-composer-form">
              <button type="button" class="icon-btn" id="dm-sim-upload" title="Enviar mídia simulada">🖼️</button>
              <input type="text" id="dm-msg-input" autocomplete="off" placeholder="Mensagem privada para ${escapeHtml(friend.display_name)}..." />
              <button type="button" class="icon-btn" id="dm-toggle-emoji" title="Emojis">😀</button>
              <button type="submit" class="btn btn-sm btn-primary">Enviar</button>
            </form>
            <div class="emoji-popover hidden" id="dm-emoji-popover">
              ${QUICK_EMOJIS.map((em) => `<button type="button" class="emoji-btn" data-emoji="${em}">${em}</button>`).join('')}
            </div>
          </div>
        </div>

        <aside class="chat-members-col">
          <div class="nav-section-header" style="padding-top:0;">Conversas Diretas</div>
          ${conversations.map((c) => `
            <button type="button" class="nav-link ${Number(c.id) === Number(targetId) ? 'active' : ''} open-dm-switch" data-id="${c.id}">
              <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                ${renderAvatarWithStatus(c, 26)}
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.display_name)}</span>
              </span>
              ${c.unread_count > 0 ? `<span class="badge" style="background:var(--status-dnd);border:none;color:#fff;">${c.unread_count}</span>` : ''}
            </button>
          `).join('')}
        </aside>
      </div>
    `;

    const box = container.querySelector('#dm-messages-box');
    const typingBar = container.querySelector('#dm-typing-bar');
    const input = container.querySelector('#dm-msg-input');
    const emojiPop = container.querySelector('#dm-emoji-popover');

    const appendDms = (list) => {
      if (!list || list.length === 0) return;
      list.forEach((m) => {
        if (box.querySelector(`[data-msg-id="${m.id}"]`)) return;
        box.insertAdjacentHTML('beforeend', renderMessageItem(m, true, friend));
        if (m.id > lastDmId) lastDmId = m.id;
      });
      box.scrollTop = box.scrollHeight;
    };

    appendDms(messages);

    state.pollTimers.chat = setInterval(async () => {
      if (!document.body.contains(box)) {
        clearChatTimer();
        return;
      }
      try {
        const poll = await apiGet(`api/dms.php?friend_id=${targetId}&after_id=${lastDmId}`);
        appendDms(poll.messages);
      } catch {
        // Silencia erro transitorio
      }
    }, 2500);

    container.querySelectorAll('.open-dm-switch').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.location.hash = `#/dm/${btn.dataset.id}`;
      });
    });

    container.querySelector('#dm-toggle-emoji')?.addEventListener('click', () => {
      emojiPop.classList.toggle('hidden');
    });
    emojiPop.querySelectorAll('.emoji-btn').forEach((eb) => {
      eb.addEventListener('click', () => {
        input.value += eb.dataset.emoji;
        emojiPop.classList.add('hidden');
        input.focus();
      });
    });

    container.querySelector('#dm-sim-upload')?.addEventListener('click', () => {
      openModal('Enviar Mídia Simulada na DM', `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${SIMULATED_MEDIA.map((m, idx) => `
            <div class="game-card dm-media-pick" data-idx="${idx}" style="cursor:pointer;">
              <div class="game-cover">${renderGameArtSvg(m.theme, '📸', m.title, 'combat')}</div>
              <div style="padding:8px;font-size:12px;font-weight:600;">${escapeHtml(m.title)}</div>
            </div>
          `).join('')}
        </div>
      `, (mRoot, close) => {
        mRoot.querySelectorAll('.dm-media-pick').forEach((card) => {
          card.addEventListener('click', () => {
            pendingAttach = SIMULATED_MEDIA[Number(card.dataset.idx)];
            container.querySelector('#dm-attach-name').textContent = `🖼️ Anexo: ${pendingAttach.title}`;
            container.querySelector('#dm-attach-preview').classList.remove('hidden');
            close();
          });
        });
      });
    });

    container.querySelector('#dm-clear-attach')?.addEventListener('click', () => {
      pendingAttach = null;
      container.querySelector('#dm-attach-preview').classList.add('hidden');
    });

    container.querySelector('#dm-composer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = input.value.trim();
      if (!content && !pendingAttach) return;
      try {
        const res = await apiPost('api/dms.php', {
          action: 'send',
          receiver_id: targetId,
          content,
          attachment_title: pendingAttach?.title || '',
          attachment_theme: pendingAttach?.theme || '',
        });
        input.value = '';
        pendingAttach = null;
        container.querySelector('#dm-attach-preview').classList.add('hidden');

        const poll = await apiGet(`api/dms.php?friend_id=${targetId}&after_id=${lastDmId}`);
        appendDms(poll.messages);

        if (res.should_simulate_reply) {
          typingBar.textContent = `${friend.display_name} está digitando…`;
          setTimeout(async () => {
            try {
              await apiPost('api/dms.php', {
                action: 'simulate_reply',
                friend_id: targetId,
                last_text: content,
              });
              if (document.body.contains(box)) {
                typingBar.textContent = '';
                const p2 = await apiGet(`api/dms.php?friend_id=${targetId}&after_id=${lastDmId}`);
                appendDms(p2.messages);
              }
            } catch {
              if (document.body.contains(typingBar)) typingBar.textContent = '';
            }
          }, 1400);
        }
      } catch (err) {
        showToast('Erro ao enviar DM', err.message, 'error');
      }
    });
  } catch (err) {
    container.classList.remove('chat-mode');
    container.innerHTML = `<div class="spec-card"><p style="color:var(--status-dnd);">${escapeHtml(err.message)}</p></div>`;
  }
}
