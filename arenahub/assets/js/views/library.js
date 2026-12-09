import { apiGet, apiPost, escapeHtml, formatRelativeDate, state, updateTopbarStatus } from '../api.js';
import { renderGameArtSvg } from '../svg.js';
import { showToast } from '../ui.js';
import { openPlayableIoGame } from '../games/io-engines.js';

let refreshHooks = { onUserChange: null, onSessionEnd: null };
export function setLibraryHooks(hooks) {
  refreshHooks = { ...refreshHooks, ...hooks };
}

export async function launchGameSimulation(gameId, gameTitle, gameMeta = {}) {
  try {
    const data = await apiPost('api/games.php', { action: 'play', game_id: gameId });
    state.user = data.user;
    updateTopbarStatus();
    if (refreshHooks.onUserChange) refreshHooks.onUserChange();

    (data.unlocked_achievements || []).forEach((ach) => {
      showToast(`Conquista Desbloqueada: ${ach.title}`, `+${ach.points} pts (${ach.rarity})`, 'achievement');
    });

    const fullGame = {
      ...gameMeta,
      ...(data.game || {}),
      id: gameId,
      title: gameTitle,
    };

    openPlayableIoGame(fullGame, async (elapsedMinutes) => {
      await stopCurrentGameSession(elapsedMinutes);
      if (refreshHooks.onSessionEnd) refreshHooks.onSessionEnd();
    });
  } catch (err) {
    showToast('Erro ao iniciar jogo', err.message, 'error');
  }
}

export async function stopCurrentGameSession(minutes = 5) {
  if (!state.user?.playing_game_id) return;
  try {
    const data = await apiPost('api/games.php', { action: 'stop_play', minutes });
    state.user = data.user;
    updateTopbarStatus();
    if (refreshHooks.onUserChange) refreshHooks.onUserChange();
    showToast('Sessão encerrada', `+${data.hours_added}h registradas na sua biblioteca.`, 'info');
  } catch (err) {
    showToast('Erro', err.message, 'error');
  }
}

export async function renderLibraryView(container, mode = 'games') {
  container.innerHTML = '<div style="padding:30px;color:var(--text-secondary);">Carregando biblioteca...</div>';

  try {
    if (mode === 'achievements') {
      const data = await apiGet('api/games.php?achievements=1');
      const { achievements, summary } = data;
      const pct = summary.total > 0 ? Math.round((summary.unlocked / summary.total) * 100) : 0;

      container.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
          <div>
            <h1 class="silver-title" style="margin:0;font-size:26px;">🏆 Conquistas ArenaHub</h1>
            <div style="font-size:13px;color:var(--text-secondary);">${summary.unlocked} de ${summary.total} desbloqueadas · ${summary.points} pontos acumulados</div>
          </div>
          <button type="button" class="btn btn-sm" id="go-lib-games">← Meus Jogos</button>
        </div>

        <div class="spec-card" style="margin-bottom:20px;">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:8px;">
            <span>Progresso Geral</span>
            <strong>${pct}%</strong>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
        </div>

        <div class="games-grid">
          ${achievements.map((a) => {
            const p = Math.min(100, Math.round((a.progress / Math.max(1, a.target_progress)) * 100));
            return `
              <div class="ach-card" style="border-color:${a.unlocked ? 'rgba(255,200,61,0.5)' : 'var(--border-color)'};opacity:${a.unlocked ? 1 : 0.78};">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                  <span class="badge">${escapeHtml(a.game_title)}</span>
                  <span class="badge" style="${a.unlocked ? 'background:rgba(255,200,61,0.18);color:var(--status-away);border-color:rgba(255,200,61,0.45);' : ''}">${a.unlocked ? 'Desbloqueada' : escapeHtml(a.rarity)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                  <span style="font-size:26px;">${escapeHtml(a.icon)}</span>
                  <div>
                    <div style="font-weight:700;">${escapeHtml(a.title)}</div>
                    <div style="font-size:11px;color:var(--text-secondary);">${a.points} pontos</div>
                  </div>
                </div>
                <p style="margin:0 0 10px;font-size:12px;color:var(--silver);">${escapeHtml(a.description)}</p>
                <div class="progress-track"><div class="progress-fill" style="width:${p}%;"></div></div>
                <div style="font-size:11px;color:var(--text-secondary);margin-top:5px;">Progresso: ${a.progress}/${a.target_progress}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      container.querySelector('#go-lib-games')?.addEventListener('click', () => {
        window.location.hash = '#/biblioteca';
      });
      return;
    }

    const data = await apiGet('api/games.php?library=1');
    const games = data.games || [];

    container.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
        <div>
          <h1 class="silver-title" style="margin:0;font-size:26px;">🎮 Minha Biblioteca (${games.length})</h1>
          <div style="font-size:13px;color:var(--text-secondary);">Clique em Jogar para iniciar qualquer jogo .io direto no navegador</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-sm" id="go-ach-tab">🏆 Ver Conquistas</button>
          <button type="button" class="btn btn-sm btn-primary" id="go-store-tab">+ Explorar Loja</button>
        </div>
      </div>

      ${games.length === 0 ? `
        <div class="spec-card">
          <p style="margin:0;color:var(--text-secondary);">Sua biblioteca está vazia. Visite a Loja para adquirir seus primeiros jogos!</p>
        </div>
      ` : `
        <div class="games-grid">
          ${games.map((g) => {
            const isPlaying = Number(state.user?.playing_game_id) === Number(g.id);
            return `
              <article class="game-card">
                <div class="game-cover open-lib-detail" data-id="${g.id}">
                  ${renderGameArtSvg(g.cover_theme, g.cover_icon, g.title, 'cover')}
                  <div class="game-cover-badges">
                    <span class="badge">${escapeHtml(g.genre)}</span>
                    ${isPlaying ? '<span class="badge badge-discount">Em execução</span>' : ''}
                  </div>
                </div>
                <div class="game-card-body">
                  <h3 class="game-card-title open-lib-detail" data-id="${g.id}">${escapeHtml(g.title)}</h3>
                  <div style="font-size:12px;color:var(--text-secondary);">
                    ⏱️ <strong>${Number(g.hours_played).toFixed(1)}h</strong> jogadas · Última sessão: ${formatRelativeDate(g.last_played_at)}
                  </div>
                  <div style="font-size:12px;color:var(--silver);">
                    🏆 Conquistas: ${g.unlocked_achievements}/${g.total_achievements}
                  </div>
                  <div class="game-card-foot">
                    <button type="button" class="btn btn-sm open-lib-detail" data-id="${g.id}">Detalhes</button>
                    ${isPlaying
                      ? `<button type="button" class="btn btn-sm btn-danger stop-play-btn">■ Encerrar</button>`
                      : `<button type="button" class="btn btn-sm btn-success play-lib-btn" data-id="${g.id}">▶ Jogar</button>`}
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;

    container.querySelector('#go-ach-tab')?.addEventListener('click', () => {
      window.location.hash = '#/conquistas';
    });
    container.querySelector('#go-store-tab')?.addEventListener('click', () => {
      window.location.hash = '#/loja';
    });
    container.querySelectorAll('.open-lib-detail').forEach((el) => {
      el.addEventListener('click', () => {
        window.location.hash = `#/jogo/${el.dataset.id}`;
      });
    });
    container.querySelectorAll('.play-lib-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = games.find((x) => Number(x.id) === Number(btn.dataset.id));
        if (g) launchGameSimulation(g.id, g.title, g);
      });
    });
    container.querySelectorAll('.stop-play-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await stopCurrentGameSession(5);
        renderLibraryView(container, 'games');
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="spec-card"><p style="color:var(--status-dnd);">${escapeHtml(err.message)}</p></div>`;
  }
}
