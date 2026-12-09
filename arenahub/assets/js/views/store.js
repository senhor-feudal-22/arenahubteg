import { apiGet, apiPost, escapeHtml, formatPrice, saveCart, state } from '../api.js';
import { renderGameArtSvg } from '../svg.js';
import { openCartModal, openLightbox, renderAvatarWithStatus, showToast } from '../ui.js';
import { launchGameSimulation } from './library.js';

function renderPriceHtml(game) {
  if (Number(game.price) <= 0) {
    return '<span class="price-now" style="color:var(--status-online);">Gratuito</span>';
  }
  if (game.discount_percent > 0) {
    return `
      <span class="price-old">${formatPrice(game.price)}</span>
      <span class="price-now">${formatPrice(game.final_price)}</span>
    `;
  }
  return `<span class="price-now">${formatPrice(game.price)}</span>`;
}

function renderGameCard(game) {
  return `
    <article class="game-card" data-game-id="${game.id}">
      <div class="game-cover open-game-detail" data-id="${game.id}">
        ${renderGameArtSvg(game.cover_theme, game.cover_icon, game.title, 'cover')}
        <div class="game-cover-badges">
          <span class="badge">${escapeHtml(game.genre)}</span>
          ${game.discount_percent > 0 ? `<span class="badge badge-discount">-${game.discount_percent}%</span>` : ''}
        </div>
      </div>
      <div class="game-card-body">
        <h3 class="game-card-title open-game-detail" data-id="${game.id}">${escapeHtml(game.title)}</h3>
        <div class="game-card-sub">${escapeHtml(game.subtitle)}</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${(game.tags || []).slice(0, 3).map((t) => `<span class="badge" style="font-size:10px;opacity:0.85;">${escapeHtml(t)}</span>`).join('')}
        </div>
        <div class="game-card-foot">
          <div class="price-box">${renderPriceHtml(game)}</div>
          ${game.owned
            ? `<button type="button" class="btn btn-sm btn-success play-from-store" data-id="${game.id}">▶ Jogar</button>`
            : `<button type="button" class="btn btn-sm btn-primary add-to-cart-btn" data-id="${game.id}">+ Carrinho</button>`}
        </div>
      </div>
    </article>
  `;
}

export async function renderStoreView(container, initialSection = '') {
  if (state.pollTimers.hero) {
    clearInterval(state.pollTimers.hero);
    state.pollTimers.hero = null;
  }

  let searchQuery = '';
  let activeGenre = 'Todos';
  let activeSection = initialSection;
  let allGenres = [];
  let heroIndex = 0;

  const loadCatalog = async () => {
    const params = new URLSearchParams();
    if (searchQuery) params.set('q', searchQuery);
    if (activeGenre && activeGenre !== 'Todos') params.set('genre', activeGenre);
    if (activeSection) params.set('section', activeSection);

    const data = await apiGet(`api/games.php?${params.toString()}`);
    if (allGenres.length === 0) allGenres = data.genres || [];
    return data.games || [];
  };

  const renderPage = async () => {
    container.innerHTML = '<div style="padding:30px;color:var(--text-secondary);">Carregando catálogo da Loja ArenaHub...</div>';
    try {
      const games = await loadCatalog();
      const featured = games.filter((g) => g.is_featured);
      const heroList = featured.length > 0 ? featured : games.slice(0, 3);
      if (heroIndex >= heroList.length) heroIndex = 0;

      const popular = games.filter((g) => g.is_popular);
      const recommended = games.filter((g) => g.is_recommended);
      const promotions = games.filter((g) => g.discount_percent > 0);
      const releases = games.filter((g) => g.is_new_release);
      const isFiltering = Boolean(searchQuery || (activeGenre && activeGenre !== 'Todos') || activeSection);

      container.innerHTML = `
        <div class="store-toolbar">
          <div class="search-box">
            <span class="search-box-icon">🔍</span>
            <input type="search" id="store-search" class="form-control" placeholder="Buscar jogos, tags, gêneros ou estúdios..." value="${escapeHtml(searchQuery)}" />
          </div>
          <select id="store-section-select" class="form-control" style="width:auto;min-width:165px;">
            <option value="">Todas as seções</option>
            <option value="featured" ${activeSection === 'featured' ? 'selected' : ''}>Destaques</option>
            <option value="popular" ${activeSection === 'popular' ? 'selected' : ''}>Populares</option>
            <option value="recommended" ${activeSection === 'recommended' ? 'selected' : ''}>Recomendados</option>
            <option value="promotions" ${activeSection === 'promotions' ? 'selected' : ''}>Promoções</option>
            <option value="releases" ${activeSection === 'releases' ? 'selected' : ''}>Lançamentos</option>
          </select>
        </div>

        <div class="genre-chips">
          <button type="button" class="chip ${activeGenre === 'Todos' ? 'active' : ''}" data-genre="Todos">Todos</button>
          ${allGenres.map((g) => `<button type="button" class="chip ${activeGenre === g ? 'active' : ''}" data-genre="${escapeHtml(g)}">${escapeHtml(g)}</button>`).join('')}
        </div>

        ${!isFiltering && heroList.length > 0 ? `<div id="hero-banner-slot"></div>` : ''}

        ${isFiltering ? `
          <div class="section-head">
            <h2 class="silver-title">Resultados (${games.length})</h2>
            <button type="button" class="btn btn-sm" id="clear-store-filters">Limpar filtros</button>
          </div>
          ${games.length === 0
            ? '<div class="spec-card"><p style="margin:0;color:var(--text-secondary);">Nenhum jogo encontrado para os filtros atuais.</p></div>'
            : `<div class="games-grid">${games.map(renderGameCard).join('')}</div>`}
        ` : `
          <div class="section-head">
            <h2 class="silver-title">🔥 Populares no ArenaHub</h2>
            <span style="font-size:12px;color:var(--text-secondary);">Arraste ou role para explorar</span>
          </div>
          <div class="carousel-row">${popular.map(renderGameCard).join('')}</div>

          <div class="section-head">
            <h2 class="silver-title">💸 Promoções em Destaque</h2>
          </div>
          <div class="games-grid">${promotions.map(renderGameCard).join('')}</div>

          <div class="section-head">
            <h2 class="silver-title">✨ Recomendados para Você</h2>
          </div>
          <div class="games-grid">${recommended.map(renderGameCard).join('')}</div>

          <div class="section-head">
            <h2 class="silver-title">🚀 Lançamentos Recentes</h2>
          </div>
          <div class="games-grid">${releases.map(renderGameCard).join('')}</div>
        `}
      `;

      const renderHero = () => {
        const slot = container.querySelector('#hero-banner-slot');
        if (!slot || heroList.length === 0) return;
        const g = heroList[heroIndex];
        slot.innerHTML = `
          <div class="hero-banner">
            <div class="hero-visual">
              ${renderGameArtSvg(g.cover_theme, g.cover_icon, g.title, 'world')}
              <div class="hero-controls">
                ${heroList.map((_, idx) => `<button type="button" class="hero-dot ${idx === heroIndex ? 'active' : ''}" data-idx="${idx}" aria-label="Slide ${idx + 1}"></button>`).join('')}
              </div>
            </div>
            <div class="hero-info">
              <div>
                <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                  <span class="badge">⭐ Destaque ArenaHub</span>
                  <span class="badge">${escapeHtml(g.genre)}</span>
                  ${g.discount_percent > 0 ? `<span class="badge badge-discount">-${g.discount_percent}% OFF</span>` : ''}
                </div>
                <h2 class="silver-title" style="margin:0 0 8px;font-size:28px;">${escapeHtml(g.title)}</h2>
                <p style="margin:0 0 12px;color:var(--silver);font-size:13.5px;">${escapeHtml(g.synopsis)}</p>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                <div class="price-box">${renderPriceHtml(g)}</div>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn open-game-detail" data-id="${g.id}">Ver Detalhes</button>
                  ${g.owned
                    ? `<button type="button" class="btn btn-success play-from-store" data-id="${g.id}">▶ Jogar Agora</button>`
                    : `<button type="button" class="btn btn-primary buy-now-hero" data-id="${g.id}">Comprar</button>`}
                </div>
              </div>
            </div>
          </div>
        `;

        slot.querySelectorAll('.hero-dot').forEach((d) => {
          d.addEventListener('click', () => {
            heroIndex = Number(d.dataset.idx);
            renderHero();
          });
        });
        slot.querySelector('.open-game-detail')?.addEventListener('click', () => {
          window.location.hash = `#/jogo/${g.id}`;
        });
        slot.querySelector('.buy-now-hero')?.addEventListener('click', () => addToCartAndOpen(g));
        slot.querySelector('.play-from-store')?.addEventListener('click', () => launchGameSimulation(g.id, g.title, g));
      };

      const addToCartAndOpen = (game) => {
        if (!state.cart.some((c) => Number(c.id) === Number(game.id))) {
          state.cart.push(game);
          saveCart();
        }
        openCartModal(() => renderPage());
      };

      if (!isFiltering && heroList.length > 0) {
        renderHero();
        state.pollTimers.hero = setInterval(() => {
          if (!document.body.contains(container) || !container.querySelector('#hero-banner-slot')) {
            clearInterval(state.pollTimers.hero);
            state.pollTimers.hero = null;
            return;
          }
          heroIndex = (heroIndex + 1) % heroList.length;
          renderHero();
        }, 5500);
      }

      // Event listeners
      const searchInput = container.querySelector('#store-search');
      let searchDebounce = null;
      searchInput?.addEventListener('input', () => {
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          searchQuery = searchInput.value.trim();
          renderPage();
        }, 280);
      });

      container.querySelector('#store-section-select')?.addEventListener('change', (e) => {
        activeSection = e.target.value;
        renderPage();
      });

      container.querySelectorAll('.chip[data-genre]').forEach((chip) => {
        chip.addEventListener('click', () => {
          activeGenre = chip.dataset.genre;
          renderPage();
        });
      });

      container.querySelector('#clear-store-filters')?.addEventListener('click', () => {
        searchQuery = '';
        activeGenre = 'Todos';
        activeSection = '';
        renderPage();
      });

      container.querySelectorAll('.open-game-detail').forEach((el) => {
        el.addEventListener('click', () => {
          window.location.hash = `#/jogo/${el.dataset.id}`;
        });
      });

      container.querySelectorAll('.add-to-cart-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const gid = Number(btn.dataset.id);
          const game = games.find((x) => Number(x.id) === gid);
          if (!game) return;
          if (!state.cart.some((c) => Number(c.id) === gid)) {
            state.cart.push(game);
            saveCart();
            showToast('Adicionado ao carrinho', game.title, 'info');
          } else {
            openCartModal(() => renderPage());
          }
        });
      });

      container.querySelectorAll('.play-from-store').forEach((btn) => {
        btn.addEventListener('click', () => {
          const gid = Number(btn.dataset.id);
          const game = games.find((x) => Number(x.id) === gid);
          if (game) launchGameSimulation(game.id, game.title, game);
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="spec-card"><p style="color:var(--status-dnd);">Erro ao carregar loja: ${escapeHtml(err.message)}</p></div>`;
    }
  };

  await renderPage();
}

export async function renderGameDetailView(container, gameId) {
  container.innerHTML = '<div style="padding:30px;color:var(--text-secondary);">Carregando detalhes do jogo...</div>';
  try {
    const data = await apiGet(`api/games.php?id=${gameId}`);
    const { game, screenshots, tags, reviews, avg_rating, achievements } = data;

    container.innerHTML = `
      <div style="margin-bottom:14px;">
        <button type="button" class="btn btn-sm" id="back-to-store">← Voltar para a Loja</button>
      </div>

      <div class="game-detail-hero">
        <div>
          <div style="border-radius:12px;overflow:hidden;border:1px solid var(--border-color);margin-bottom:12px;">
            ${renderGameArtSvg(game.cover_theme, game.cover_icon, game.title, 'world')}
          </div>
          <div class="gallery-grid">
            ${screenshots.map((ss) => `
              <div class="gallery-thumb" data-title="${escapeHtml(ss.title)}" data-caption="${escapeHtml(ss.caption)}" data-theme="${escapeHtml(ss.palette)}" data-scene="${escapeHtml(ss.scene_type)}">
                ${renderGameArtSvg(ss.palette, game.cover_icon, ss.title, ss.scene_type)}
              </div>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge">${escapeHtml(game.genre)}</span>
              <span class="badge">⭐ ${avg_rating || '4.5'}</span>
              ${game.discount_percent > 0 ? `<span class="badge badge-discount">-${game.discount_percent}%</span>` : ''}
              ${game.owned ? '<span class="badge badge-owned">Na Biblioteca</span>' : ''}
            </div>
            <h1 class="silver-title" style="margin:0 0 6px;font-size:28px;">${escapeHtml(game.title)}</h1>
            <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">
              ${escapeHtml(game.developer)} · Publicado por ${escapeHtml(game.publisher)} · Lançamento: ${escapeHtml(game.release_date)}
            </div>
            <p style="margin:0 0 14px;color:var(--text-primary);">${escapeHtml(game.synopsis)}</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${tags.map((t) => `<span class="badge">${escapeHtml(t)}</span>`).join('')}
            </div>
          </div>

          <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:12px;padding:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div class="price-box">${renderPriceHtml(game)}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${game.owned ? `
                  <button type="button" class="btn btn-success" id="detail-play-btn">▶ Jogar (${game.hours_played.toFixed(1)}h)</button>
                ` : `
                  <button type="button" class="btn" id="detail-add-cart">+ Carrinho</button>
                  <button type="button" class="btn btn-primary" id="detail-buy-now">Comprar &amp; Instalar</button>
                `}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="specs-grid">
        <div class="spec-card">
          <h3 class="silver-title" style="margin:0 0 8px;">Requisitos Mínimos</h3>
          <ul class="spec-list">
            <li><span>SO</span><strong>${escapeHtml(game.req_min_os)}</strong></li>
            <li><span>Processador</span><strong>${escapeHtml(game.req_min_cpu)}</strong></li>
            <li><span>Memória</span><strong>${escapeHtml(game.req_min_ram)}</strong></li>
            <li><span>Placa de Vídeo</span><strong>${escapeHtml(game.req_min_gpu)}</strong></li>
          </ul>
        </div>
        <div class="spec-card">
          <h3 class="silver-title" style="margin:0 0 8px;">Requisitos Recomendados</h3>
          <ul class="spec-list">
            <li><span>SO</span><strong>${escapeHtml(game.req_rec_os)}</strong></li>
            <li><span>Processador</span><strong>${escapeHtml(game.req_rec_cpu)}</strong></li>
            <li><span>Memória</span><strong>${escapeHtml(game.req_rec_ram)}</strong></li>
            <li><span>Placa de Vídeo</span><strong>${escapeHtml(game.req_rec_gpu)}</strong></li>
          </ul>
        </div>
      </div>

      ${achievements.length > 0 ? `
        <div class="section-head"><h2 class="silver-title">🏆 Conquistas do Jogo (${achievements.length})</h2></div>
        <div class="games-grid" style="margin-bottom:24px;">
          ${achievements.map((a) => `
            <div class="ach-card" style="opacity:${a.unlocked ? 1 : 0.72};">
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
                <span style="font-size:24px;">${escapeHtml(a.icon)}</span>
                <div>
                  <div style="font-weight:700;">${escapeHtml(a.title)}</div>
                  <div style="font-size:11px;color:var(--text-secondary);">${escapeHtml(a.rarity)} · ${a.points} pts</div>
                </div>
              </div>
              <div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(a.description)}</div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="section-head">
        <h2 class="silver-title">💬 Análises dos Jogadores (${reviews.length})</h2>
      </div>

      <div class="review-card" style="margin-bottom:16px;">
        <h4 style="margin:0 0 10px;">Escrever Análise</h4>
        <form id="review-form">
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
            <select id="rev-rating" class="form-control" style="width:auto;">
              <option value="5">⭐⭐⭐⭐⭐ (5/5)</option>
              <option value="4">⭐⭐⭐⭐ (4/5)</option>
              <option value="3">⭐⭐⭐ (3/5)</option>
              <option value="2">⭐⭐ (2/5)</option>
              <option value="1">⭐ (1/5)</option>
            </select>
            <select id="rev-rec" class="form-control" style="width:auto;">
              <option value="1">👍 Recomendo</option>
              <option value="0">👎 Não recomendo</option>
            </select>
          </div>
          <textarea id="rev-comment" class="form-control" rows="3" required minlength="5" placeholder="Conte sua experiência com jogabilidade, desempenho e multiplayer..."></textarea>
          <div style="margin-top:10px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">Publicar Análise</button>
          </div>
        </form>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;">
        ${reviews.length === 0 ? '<div class="review-card"><p style="margin:0;color:var(--text-secondary);">Ainda não há análises. Seja o primeiro a avaliar!</p></div>' : ''}
        ${reviews.map((r) => `
          <div class="review-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;">
                ${renderAvatarWithStatus({ ...r, status: 'online' }, 26)}
                <strong>${escapeHtml(r.display_name)}</strong>
                <span class="badge">${Number(r.recommended) === 1 ? '👍 Recomenda' : '👎 Não recomenda'}</span>
                <span style="color:var(--status-away);font-size:12px;">${'★'.repeat(Number(r.rating))}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-sm vote-rev-btn" data-id="${r.id}" data-vote="up">👍 <span>${r.helpful_up}</span></button>
                <button type="button" class="btn btn-sm vote-rev-btn" data-id="${r.id}" data-vote="down">👎 <span>${r.helpful_down}</span></button>
              </div>
            </div>
            <p style="margin:0;color:var(--silver);">${escapeHtml(r.comment)}</p>
          </div>
        `).join('')}
      </div>
    `;

    container.querySelector('#back-to-store')?.addEventListener('click', () => {
      window.location.hash = '#/loja';
    });

    container.querySelectorAll('.gallery-thumb').forEach((th) => {
      th.addEventListener('click', () => {
        openLightbox(th.dataset.title, th.dataset.caption, th.dataset.theme, game.cover_icon, th.dataset.scene);
      });
    });

    container.querySelector('#detail-add-cart')?.addEventListener('click', () => {
      if (!state.cart.some((c) => Number(c.id) === Number(game.id))) {
        state.cart.push(game);
        saveCart();
        showToast('Adicionado ao carrinho', game.title, 'info');
      } else {
        openCartModal(() => renderGameDetailView(container, gameId));
      }
    });

    container.querySelector('#detail-buy-now')?.addEventListener('click', () => {
      if (!state.cart.some((c) => Number(c.id) === Number(game.id))) {
        state.cart.push(game);
        saveCart();
      }
      openCartModal(() => renderGameDetailView(container, gameId));
    });

    container.querySelector('#detail-play-btn')?.addEventListener('click', () => {
      launchGameSimulation(game.id, game.title, game);
    });

    container.querySelector('#review-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiPost('api/games.php', {
          action: 'review',
          game_id: game.id,
          rating: Number(container.querySelector('#rev-rating').value),
          recommended: Number(container.querySelector('#rev-rec').value) === 1,
          comment: container.querySelector('#rev-comment').value.trim(),
        });
        showToast('Análise publicada!', 'Obrigado pelo feedback.', 'success');
        renderGameDetailView(container, gameId);
      } catch (err) {
        showToast('Erro', err.message, 'error');
      }
    });

    container.querySelectorAll('.vote-rev-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const out = await apiPost('api/games.php', {
            action: 'vote_review',
            review_id: Number(btn.dataset.id),
            vote: btn.dataset.vote,
          });
          if (out.review) {
            const card = btn.closest('.review-card');
            card.querySelector('[data-vote="up"] span').textContent = out.review.helpful_up;
            card.querySelector('[data-vote="down"] span').textContent = out.review.helpful_down;
          }
        } catch (err) {
          showToast('Erro ao votar', err.message, 'error');
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="spec-card"><p style="color:var(--status-dnd);">${escapeHtml(err.message)}</p></div>`;
  }
}
