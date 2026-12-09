import { escapeHtml, state } from '../api.js';

const BOT_NAMES = [
  'KiraValk', 'NexusZero', 'ShadowByte', 'LunaSpark', 'TitanBR',
  'DrifterX', 'Vortex99', 'CyberFox', 'OmegaBot', 'PulseBR', 'NovaPrime', 'ZedK',
];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Abre a janela arcade em tela cheia para jogar de verdade qualquer jogo .io.
 * Retorna uma funcao de limpeza e contabiliza segundos reais jogados.
 */
export function openPlayableIoGame(game, onExitSession) {
  const existing = document.getElementById('io-arcade-overlay');
  if (existing) existing.remove();

  const playerName = state.user?.display_name || 'Jogador';
  const engineType = inferEngine(game);
  const startedAt = Date.now();

  const overlay = document.createElement('div');
  overlay.id = 'io-arcade-overlay';
  overlay.className = 'game-arcade-overlay';
  overlay.innerHTML = `
    <div class="game-arcade-bar">
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="font-size:20px;">${escapeHtml(game.cover_icon || '🎮')}</span>
        <strong class="silver-title" style="font-size:18px;">${escapeHtml(game.title)}</strong>
        <span class="badge">${engineLabel(engineType)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        <span style="font-size:12px;color:var(--text-secondary);" id="arcade-controls-hint"></span>
        <span class="voice-timer" id="arcade-session-timer">00:00</span>
        <button type="button" class="btn btn-sm btn-danger" id="arcade-exit-btn">■ Sair e Salvar Sessão</button>
      </div>
    </div>
    <div class="game-arcade-stage">
      <canvas id="arcade-canvas" class="game-arcade-canvas"></canvas>
      <div class="game-hud-panel" id="arcade-hud"></div>
      <div class="game-leaderboard" id="arcade-leaderboard"></div>
      <div class="game-over-banner hidden" id="arcade-gameover">
        <div class="modal-box" style="max-width:380px;text-align:center;">
          <h2 class="silver-title" style="margin:0 0 8px;">Fim de Partida!</h2>
          <p id="arcade-gameover-stats" style="color:var(--silver);margin:0 0 16px;"></p>
          <div style="display:flex;gap:10px;justify-content:center;">
            <button type="button" class="btn btn-primary" id="arcade-retry-btn">🔄 Jogar Novamente</button>
            <button type="button" class="btn btn-danger" id="arcade-quit-btn">Sair</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const canvas = overlay.querySelector('#arcade-canvas');
  const ctx = canvas.getContext('2d');
  const hudEl = overlay.querySelector('#arcade-hud');
  const lbEl = overlay.querySelector('#arcade-leaderboard');
  const hintEl = overlay.querySelector('#arcade-controls-hint');
  const timerEl = overlay.querySelector('#arcade-session-timer');
  const overEl = overlay.querySelector('#arcade-gameover');
  const overStatsEl = overlay.querySelector('#arcade-gameover-stats');

  const resize = () => {
    canvas.width = canvas.clientWidth || window.innerWidth;
    canvas.height = canvas.clientHeight || window.innerHeight - 52;
  };
  resize();
  window.addEventListener('resize', resize);

  let rafId = null;
  let sessionTimerId = null;
  let closed = false;

  const input = {
    mouseX: canvas.width / 2,
    mouseY: canvas.height / 2,
    mouseDown: false,
    keys: new Set(),
    onActionKey: null,
    onSecondaryKey: null,
  };

  const onMouseMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
  };
  const onMouseDown = () => { input.mouseDown = true; };
  const onMouseUp = () => { input.mouseDown = false; };
  const onTouchMove = (e) => {
    if (!e.touches[0]) return;
    const rect = canvas.getBoundingClientRect();
    input.mouseX = e.touches[0].clientX - rect.left;
    input.mouseY = e.touches[0].clientY - rect.top;
  };
  const onKeyDown = (e) => {
    if (e.code === 'Space') e.preventDefault();
    input.keys.add(e.code);
    if (e.code === 'Space' && input.onActionKey) input.onActionKey();
    if (e.code === 'KeyW' && input.onSecondaryKey) input.onSecondaryKey();
    if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) && input.onUpgradeKey) {
      input.onUpgradeKey(Number(e.code.replace('Digit', '')));
    }
  };
  const onKeyUp = (e) => {
    input.keys.delete(e.code);
  };

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  sessionTimerId = setInterval(() => {
    const sec = Math.floor((Date.now() - startedAt) / 1000);
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    timerEl.textContent = `${m}:${s}`;
  }, 1000);

  let engine = createEngine(engineType, playerName, input, canvas, (summaryText) => {
    overStatsEl.textContent = summaryText;
    overEl.classList.remove('hidden');
  });
  hintEl.textContent = engine.hint;

  let lastTs = performance.now();
  const loop = (ts) => {
    if (closed) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    engine.update(dt, canvas, input);
    engine.draw(ctx, canvas);
    hudEl.innerHTML = engine.getHudHtml();
    lbEl.innerHTML = engine.getLeaderboardHtml();
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  const cleanupAndClose = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(rafId);
    clearInterval(sessionTimerId);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    overlay.remove();
    const elapsedMinutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    if (onExitSession) onExitSession(elapsedMinutes);
  };

  overlay.querySelector('#arcade-retry-btn')?.addEventListener('click', () => {
    overEl.classList.add('hidden');
    engine = createEngine(engineType, playerName, input, canvas, (summaryText) => {
      overStatsEl.textContent = summaryText;
      overEl.classList.remove('hidden');
    });
  });
  overlay.querySelector('#arcade-exit-btn')?.addEventListener('click', cleanupAndClose);
  overlay.querySelector('#arcade-quit-btn')?.addEventListener('click', cleanupAndClose);
}

function inferEngine(game) {
  if (game.engine_type) return game.engine_type;
  const slug = String(game.slug || game.title || '').toLowerCase();
  if (slug.includes('agar') || slug.includes('cell') || slug.includes('blob')) return 'agar';
  if (slug.includes('mope') || slug.includes('wild') || slug.includes('beast') || slug.includes('fauna')) return 'mope';
  if (slug.includes('diep') || slug.includes('tank') || slug.includes('cannon')) return 'tank';
  if (slug.includes('wing') || slug.includes('nova') || slug.includes('dogfight')) return 'shooter';
  return 'slither';
}

function engineLabel(type) {
  return {
    slither: 'Slither.io Engine',
    agar: 'Agar.io Engine',
    mope: 'Mope.io Engine',
    tank: 'Diep.io Engine',
    shooter: 'Space .io Engine',
  }[type] || 'Arcade .io';
}

function createEngine(type, playerName, input, canvas, onGameOver) {
  input.onActionKey = null;
  input.onSecondaryKey = null;
  input.onUpgradeKey = null;

  if (type === 'agar') return createAgarEngine(playerName, input, onGameOver);
  if (type === 'mope') return createMopeEngine(playerName, onGameOver);
  if (type === 'tank') return createTankEngine(playerName, input, onGameOver);
  if (type === 'shooter') return createShooterEngine(playerName, onGameOver);
  return createSlitherEngine(playerName, onGameOver);
}

/* =========================================================
   1. SLITHER.IO ENGINE
   ========================================================= */
function createSlitherEngine(playerName, onGameOver) {
  const WORLD = 2400;
  const palette = ['#7c4dff', '#3ddc84', '#ff4d6d', '#ffc83d', '#38bdf8', '#f472b6', '#a78bfa'];
  const pellets = Array.from({ length: 280 }, () => ({
    x: rand(80, WORLD - 80),
    y: rand(80, WORLD - 80),
    val: Math.random() > 0.85 ? 3 : 1,
    color: palette[Math.floor(Math.random() * palette.length)],
  }));

  const makeSnake = (name, isPlayer, color) => {
    const x = isPlayer ? WORLD / 2 : rand(250, WORLD - 250);
    const y = isPlayer ? WORLD / 2 : rand(250, WORLD - 250);
    const len = isPlayer ? 22 : Math.floor(rand(16, 45));
    const angle = rand(0, Math.PI * 2);
    const segs = [];
    for (let i = 0; i < len; i++) {
      segs.push({ x: x - Math.cos(angle) * i * 7, y: y - Math.sin(angle) * i * 7 });
    }
    return {
      name,
      isPlayer,
      color,
      angle,
      targetLen: len,
      segs,
      alive: true,
      boostDrop: 0,
      aiTurnTimer: 0,
    };
  };

  const snakes = [
    makeSnake(playerName, true, '#7c4dff'),
    ...BOT_NAMES.slice(0, 11).map((n, i) => makeSnake(n, false, palette[(i + 1) % palette.length])),
  ];

  const player = snakes[0];
  let camX = WORLD / 2;
  let camY = WORLD / 2;
  let deadNotified = false;

  return {
    hint: 'Mouse: Direção · Clique ou Espaço: Turbo',
    update(dt, canvas, input) {
      if (player.alive) {
        const dx = input.mouseX - canvas.width / 2;
        const dy = input.mouseY - canvas.height / 2;
        if (Math.hypot(dx, dy) > 8) {
          const desired = Math.atan2(dy, dx);
          let diff = desired - player.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          player.angle += clamp(diff, -4.8 * dt, 4.8 * dt);
        }
      }

      for (const s of snakes) {
        if (!s.alive) {
          if (!s.isPlayer && Math.random() < 0.015) {
            Object.assign(s, makeSnake(s.name, false, s.color));
          }
          continue;
        }

        let boosting = false;
        if (s.isPlayer) {
          boosting = (input.mouseDown || input.keys.has('Space')) && s.targetLen > 14;
        } else {
          s.aiTurnTimer -= dt;
          const head = s.segs[0];
          const toCenter = Math.hypot(head.x - WORLD / 2, head.y - WORLD / 2);
          if (toCenter > WORLD * 0.43) {
            s.angle = Math.atan2(WORLD / 2 - head.y, WORLD / 2 - head.x);
          } else if (s.aiTurnTimer <= 0) {
            s.angle += rand(-1.2, 1.2);
            s.aiTurnTimer = rand(0.4, 1.6);
          }
          boosting = s.targetLen > 28 && Math.random() < 0.12;
        }

        const speed = boosting ? 295 : 175;
        const head = s.segs[0];
        const nx = head.x + Math.cos(s.angle) * speed * dt;
        const ny = head.y + Math.sin(s.angle) * speed * dt;

        // Colisao com borda circular da arena
        if (dist(nx, ny, WORLD / 2, WORLD / 2) > WORLD / 2 - 20) {
          killSnake(s);
          continue;
        }

        s.segs.unshift({ x: nx, y: ny });
        while (s.segs.length > Math.floor(s.targetLen)) {
          s.segs.pop();
        }

        if (boosting) {
          s.boostDrop += dt;
          if (s.boostDrop > 0.22) {
            s.boostDrop = 0;
            s.targetLen = Math.max(12, s.targetLen - 0.5);
            const tail = s.segs[s.segs.length - 1];
            pellets.push({ x: tail.x, y: tail.y, val: 1, color: s.color });
          }
        }

        // Come orbes
        for (let i = pellets.length - 1; i >= 0; i--) {
          if (dist(nx, ny, pellets[i].x, pellets[i].y) < 22) {
            s.targetLen += pellets[i].val * 0.65;
            pellets.splice(i, 1);
            if (pellets.length < 280) {
              pellets.push({ x: rand(100, WORLD - 100), y: rand(100, WORLD - 100), val: 1, color: palette[Math.floor(Math.random() * palette.length)] });
            }
          }
        }

        // Colisao cabeca-corpo com outras serpentes
        for (const other of snakes) {
          if (other === s || !other.alive) continue;
          for (let j = 0; j < other.segs.length; j += 2) {
            if (dist(nx, ny, other.segs[j].x, other.segs[j].y) < 15) {
              killSnake(s);
              break;
            }
          }
          if (!s.alive) break;
        }
      }

      if (player.alive) {
        camX = player.segs[0].x;
        camY = player.segs[0].y;
      } else if (!deadNotified) {
        deadNotified = true;
        onGameOver(`Comprimento alcançado: ${Math.floor(player.targetLen * 10)} pts`);
      }

      function killSnake(s) {
        s.alive = false;
        for (let i = 0; i < s.segs.length; i += 2) {
          pellets.push({ x: s.segs[i].x + rand(-8, 8), y: s.segs[i].y + rand(-8, 8), val: 3, color: s.color });
        }
      }
    },
    draw(ctx, canvas) {
      ctx.fillStyle = '#07050d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2 - camX, canvas.height / 2 - camY);

      // Grade de fundo
      ctx.strokeStyle = 'rgba(124, 77, 255, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= WORLD; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD); ctx.stroke();
      }
      for (let y = 0; y <= WORLD; y += 80) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD, y); ctx.stroke();
      }

      // Borda da arena
      ctx.beginPath();
      ctx.arc(WORLD / 2, WORLD / 2, WORLD / 2 - 10, 0, Math.PI * 2);
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Orbes
      for (const p of pellets) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.val > 1 ? 7 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }

      // Serpentes
      for (const s of snakes) {
        if (!s.alive) continue;
        for (let i = s.segs.length - 1; i >= 0; i--) {
          const seg = s.segs[i];
          const r = i === 0 ? 13 : 10.5;
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, r, 0, Math.PI * 2);
          ctx.fillStyle = i % 2 === 0 ? s.color : '#e6e8ef';
          ctx.fill();
        }
        const h = s.segs[0];
        ctx.fillStyle = '#e6e8ef';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.name, h.x, h.y - 18);
      }
      ctx.restore();
    },
    getHudHtml() {
      return `<div><strong>Comprimento:</strong> ${Math.floor(player.targetLen * 10)}</div><div><strong>Status:</strong> ${player.alive ? '🟢 Vivo' : '💀 Eliminado'}</div>`;
    },
    getLeaderboardHtml() {
      const top = [...snakes].filter((s) => s.alive).sort((a, b) => b.targetLen - a.targetLen).slice(0, 5);
      return `<div style="font-weight:700;margin-bottom:4px;color:var(--silver-light);">🏆 Ranking</div>` +
        top.map((s, idx) => `<div style="display:flex;justify-content:space-between;gap:10px;color:${s.isPlayer ? 'var(--status-online)' : 'var(--silver)'};"><span>${idx + 1}. ${escapeHtml(s.name)}</span><strong>${Math.floor(s.targetLen * 10)}</strong></div>`).join('');
    },
  };
}

/* =========================================================
   2. AGAR.IO ENGINE
   ========================================================= */
function createAgarEngine(playerName, input, onGameOver) {
  const WORLD = 2400;
  const colors = ['#7c4dff', '#3ddc84', '#ff4d6d', '#ffc83d', '#38bdf8', '#ec4899'];
  const pellets = Array.from({ length: 320 }, () => ({
    x: rand(60, WORLD - 60),
    y: rand(60, WORLD - 60),
    r: 6,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const bots = BOT_NAMES.slice(0, 12).map((n, i) => ({
    name: n,
    x: rand(150, WORLD - 150),
    y: rand(150, WORLD - 150),
    mass: rand(22, 95),
    color: colors[(i + 1) % colors.length],
    vx: 0,
    vy: 0,
    aiTimer: 0,
  }));

  let playerCells = [{
    x: WORLD / 2,
    y: WORLD / 2,
    mass: 28,
    vx: 0,
    vy: 0,
    mergeAt: 0,
  }];
  let camX = WORLD / 2;
  let camY = WORLD / 2;
  let zoom = 1;
  let deadNotified = false;
  let maxMass = 28;

  const massToRadius = (m) => Math.sqrt(m) * 4.5;

  input.onActionKey = () => {
    if (playerCells.length >= 8) return;
    const newCells = [];
    for (const c of playerCells) {
      if (c.mass >= 36) {
        const half = c.mass / 2;
        c.mass = half;
        c.mergeAt = performance.now() + 7000;
        const angle = Math.atan2(input.mouseY - window.innerHeight / 2, input.mouseX - window.innerWidth / 2);
        newCells.push({
          x: c.x + Math.cos(angle) * massToRadius(half) * 1.4,
          y: c.y + Math.sin(angle) * massToRadius(half) * 1.4,
          mass: half,
          vx: Math.cos(angle) * 420,
          vy: Math.sin(angle) * 420,
          mergeAt: performance.now() + 7000,
        });
      }
    }
    playerCells.push(...newCells);
  };

  input.onSecondaryKey = () => {
    for (const c of playerCells) {
      if (c.mass > 24) {
        c.mass -= 4;
        const angle = Math.atan2(input.mouseY - window.innerHeight / 2, input.mouseX - window.innerWidth / 2);
        pellets.push({
          x: c.x + Math.cos(angle) * (massToRadius(c.mass) + 12),
          y: c.y + Math.sin(angle) * (massToRadius(c.mass) + 12),
          r: 8,
          color: '#7c4dff',
        });
      }
    }
  };

  return {
    hint: 'Mouse: Mover · Espaço: Dividir · W: Ejetar massa',
    update(dt, canvas, inp) {
      if (playerCells.length === 0) {
        if (!deadNotified) {
          deadNotified = true;
          onGameOver(`Massa máxima alcançada: ${Math.floor(maxMass * 10)}`);
        }
        return;
      }

      const now = performance.now();
      const totalMass = playerCells.reduce((acc, c) => acc + c.mass, 0);
      maxMass = Math.max(maxMass, totalMass);

      let cx = 0; let cy = 0;
      for (const c of playerCells) {
        cx += c.x; cy += c.y;
      }
      camX = cx / playerCells.length;
      camY = cy / playerCells.length;
      const targetZoom = clamp(1.15 - Math.log10(totalMass) * 0.25, 0.45, 1.05);
      zoom += (targetZoom - zoom) * 4 * dt;

      for (const c of playerCells) {
        const dx = (inp.mouseX - canvas.width / 2) / zoom;
        const dy = (inp.mouseY - canvas.height / 2) / zoom;
        const angle = Math.atan2(dy, dx);
        const speed = clamp(240 - Math.sqrt(c.mass) * 6, 85, 230);
        if (Math.hypot(dx, dy) > 8) {
          c.x += Math.cos(angle) * speed * dt;
          c.y += Math.sin(angle) * speed * dt;
        }
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vx *= 0.9;
        c.vy *= 0.9;
        c.x = clamp(c.x, 30, WORLD - 30);
        c.y = clamp(c.y, 30, WORLD - 30);

        const r = massToRadius(c.mass);
        for (let i = pellets.length - 1; i >= 0; i--) {
          if (dist(c.x, c.y, pellets[i].x, pellets[i].y) < r + pellets[i].r) {
            c.mass += 1.4;
            pellets.splice(i, 1);
            if (pellets.length < 320) {
              pellets.push({ x: rand(60, WORLD - 60), y: rand(60, WORLD - 60), r: 6, color: colors[Math.floor(Math.random() * colors.length)] });
            }
          }
        }
      }

      // Reagrupamento / colisao entre celulas proprias
      for (let i = 0; i < playerCells.length; i++) {
        for (let j = i + 1; j < playerCells.length; j++) {
          const a = playerCells[i];
          const b = playerCells[j];
          const d = dist(a.x, a.y, b.x, b.y);
          const minDist = massToRadius(a.mass) + massToRadius(b.mass);
          if (now > a.mergeAt && now > b.mergeAt && d < minDist * 0.7) {
            a.mass += b.mass;
            playerCells.splice(j, 1);
            j--;
          }
        }
      }

      // Atualiza bots
      for (const b of bots) {
        b.aiTimer -= dt;
        if (b.aiTimer <= 0) {
          const a = rand(0, Math.PI * 2);
          b.vx = Math.cos(a) * 140;
          b.vy = Math.sin(a) * 140;
          b.aiTimer = rand(0.8, 2.2);
        }
        b.x = clamp(b.x + b.vx * dt, 40, WORLD - 40);
        b.y = clamp(b.y + b.vy * dt, 40, WORLD - 40);

        const br = massToRadius(b.mass);
        for (let i = pellets.length - 1; i >= 0; i--) {
          if (dist(b.x, b.y, pellets[i].x, pellets[i].y) < br) {
            b.mass += 1.3;
            pellets.splice(i, 1);
          }
        }

        // Player vs Bot
        for (let i = playerCells.length - 1; i >= 0; i--) {
          const pc = playerCells[i];
          const pr = massToRadius(pc.mass);
          const d = dist(pc.x, pc.y, b.x, b.y);
          if (d < Math.max(pr, br) * 0.85) {
            if (pc.mass > b.mass * 1.15) {
              pc.mass += b.mass * 0.85;
              b.x = rand(100, WORLD - 100);
              b.y = rand(100, WORLD - 100);
              b.mass = rand(18, 50);
            } else if (b.mass > pc.mass * 1.15) {
              b.mass += pc.mass * 0.85;
              playerCells.splice(i, 1);
            }
          }
        }
      }
    },
    draw(ctx, canvas) {
      ctx.fillStyle = '#090712';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);

      ctx.strokeStyle = 'rgba(192,196,208,0.08)';
      for (let x = 0; x <= WORLD; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD); ctx.stroke();
      }
      for (let y = 0; y <= WORLD; y += 80) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD, y); ctx.stroke();
      }
      ctx.strokeStyle = '#7c4dff';
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, WORLD, WORLD);

      for (const p of pellets) {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color; ctx.fill();
      }

      for (const b of bots) {
        const r = massToRadius(b.mass);
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fillStyle = b.color; ctx.fill();
        ctx.strokeStyle = '#e6e8ef'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(b.name, b.x, b.y + 4);
      }

      for (const c of playerCells) {
        const r = massToRadius(c.mass);
        ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#7c4dff'; ctx.fill();
        ctx.strokeStyle = '#e6e8ef'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(playerName, c.x, c.y + 4);
      }
      ctx.restore();
    },
    getHudHtml() {
      const m = playerCells.reduce((acc, c) => acc + c.mass, 0);
      return `<div><strong>Massa:</strong> ${Math.floor(m * 10)}</div><div><strong>Células:</strong> ${playerCells.length}</div>`;
    },
    getLeaderboardHtml() {
      const playerMass = playerCells.reduce((acc, c) => acc + c.mass, 0);
      const all = [{ name: playerName, mass: playerMass, isPlayer: true }, ...bots];
      all.sort((a, b) => b.mass - a.mass);
      return `<div style="font-weight:700;margin-bottom:4px;color:var(--silver-light);">🏆 Massa</div>` +
        all.slice(0, 5).map((x, i) => `<div style="display:flex;justify-content:space-between;gap:10px;color:${x.isPlayer ? 'var(--status-online)' : 'var(--silver)'};"><span>${i + 1}. ${escapeHtml(x.name)}</span><strong>${Math.floor(x.mass * 10)}</strong></div>`).join('');
    },
  };
}

/* =========================================================
   3. MOPE.IO WILD EVOLUTION ENGINE
   ========================================================= */
function createMopeEngine(playerName, onGameOver) {
  const WORLD = 2200;
  const TIERS = [
    { name: 'Rato', emoji: '🐭', xp: 0, r: 16 },
    { name: 'Coelho', emoji: '🐰', xp: 60, r: 20 },
    { name: 'Raposa', emoji: '🦊', xp: 160, r: 24 },
    { name: 'Lobo', emoji: '🐺', xp: 320, r: 29 },
    { name: 'Urso', emoji: '🐻', xp: 550, r: 34 },
    { name: 'Leão', emoji: '🦁', xp: 850, r: 40 },
    { name: 'Dragão Apex', emoji: '🐉', xp: 1300, r: 48 },
  ];

  const lakes = [
    { x: 550, y: 600, r: 170 },
    { x: 1650, y: 650, r: 190 },
    { x: 1100, y: 1580, r: 210 },
  ];

  const berries = Array.from({ length: 180 }, () => ({
    x: rand(60, WORLD - 60),
    y: rand(60, WORLD - 60),
    xp: Math.random() > 0.8 ? 18 : 8,
    color: Math.random() > 0.5 ? '#ff4d6d' : '#ffc83d',
  }));

  const tierOf = (xp) => {
    let idx = 0;
    for (let i = 0; i < TIERS.length; i++) {
      if (xp >= TIERS[i].xp) idx = i;
    }
    return idx;
  };

  const player = {
    name: playerName,
    x: WORLD / 2,
    y: WORLD / 2,
    xp: 0,
    water: 100,
    alive: true,
    isPlayer: true,
  };

  const bots = BOT_NAMES.slice(0, 10).map((n) => ({
    name: n,
    x: rand(150, WORLD - 150),
    y: rand(150, WORLD - 150),
    xp: rand(10, 480),
    water: 100,
    angle: rand(0, Math.PI * 2),
    aiTimer: 0,
    alive: true,
  }));

  let deadNotified = false;

  return {
    hint: 'Mouse: Mover · Clique ou Espaço: Sprint · Beba nos lagos azuis',
    update(dt, canvas, inp) {
      if (!player.alive) {
        if (!deadNotified) {
          deadNotified = true;
          onGameOver(`Animal alcançado: ${TIERS[tierOf(player.xp)].name} (${Math.floor(player.xp)} XP)`);
        }
        return;
      }

      const sprint = (inp.mouseDown || inp.keys.has('Space')) && player.water > 10;
      const dx = inp.mouseX - canvas.width / 2;
      const dy = inp.mouseY - canvas.height / 2;
      if (Math.hypot(dx, dy) > 8) {
        const ang = Math.atan2(dy, dx);
        const spd = sprint ? 275 : 175;
        player.x = clamp(player.x + Math.cos(ang) * spd * dt, 30, WORLD - 30);
        player.y = clamp(player.y + Math.sin(ang) * spd * dt, 30, WORLD - 30);
      }
      player.water = clamp(player.water - (sprint ? 9 : 1.5) * dt, 0, 100);
      for (const l of lakes) {
        if (dist(player.x, player.y, l.x, l.y) < l.r) {
          player.water = clamp(player.water + 35 * dt, 0, 100);
        }
      }

      const pr = TIERS[tierOf(player.xp)].r;
      for (let i = berries.length - 1; i >= 0; i--) {
        if (dist(player.x, player.y, berries[i].x, berries[i].y) < pr + 8) {
          player.xp += berries[i].xp;
          berries.splice(i, 1);
          berries.push({ x: rand(60, WORLD - 60), y: rand(60, WORLD - 60), xp: 10, color: '#ff4d6d' });
        }
      }

      const pTier = tierOf(player.xp);
      for (const b of bots) {
        b.aiTimer -= dt;
        if (b.aiTimer <= 0) {
          b.angle += rand(-1.3, 1.3);
          b.aiTimer = rand(0.6, 2.0);
        }
        b.x = clamp(b.x + Math.cos(b.angle) * 145 * dt, 40, WORLD - 40);
        b.y = clamp(b.y + Math.sin(b.angle) * 145 * dt, 40, WORLD - 40);

        const bTier = tierOf(b.xp);
        const br = TIERS[bTier].r;
        const d = dist(player.x, player.y, b.x, b.y);
        if (d < pr + br - 6) {
          if (pTier > bTier) {
            player.xp += Math.max(40, b.xp * 0.5);
            b.x = rand(100, WORLD - 100);
            b.y = rand(100, WORLD - 100);
            b.xp = rand(0, 180);
          } else if (bTier > pTier) {
            player.alive = false;
          }
        }
      }
    },
    draw(ctx, canvas) {
      ctx.fillStyle = '#0d1a14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2 - player.x, canvas.height / 2 - player.y);

      ctx.strokeStyle = 'rgba(61, 220, 132, 0.1)';
      for (let x = 0; x <= WORLD; x += 100) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD); ctx.stroke();
      }
      for (let y = 0; y <= WORLD; y += 100) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD, y); ctx.stroke();
      }

      for (const l of lakes) {
        ctx.beginPath(); ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)'; ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.stroke();
      }

      for (const f of berries) {
        ctx.beginPath(); ctx.arc(f.x, f.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = f.color; ctx.fill();
      }

      const pTier = tierOf(player.xp);
      for (const b of bots) {
        const bt = TIERS[tierOf(b.xp)];
        const danger = tierOf(b.xp) > pTier;
        const edible = tierOf(b.xp) < pTier;
        ctx.beginPath(); ctx.arc(b.x, b.y, bt.r, 0, Math.PI * 2);
        ctx.fillStyle = '#1a1527'; ctx.fill();
        ctx.strokeStyle = danger ? '#ff4d6d' : edible ? '#3ddc84' : '#8b8fa3';
        ctx.lineWidth = 3; ctx.stroke();
        ctx.font = `${bt.r}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(bt.emoji, b.x, b.y);
        ctx.font = 'bold 11px Inter, sans-serif'; ctx.fillStyle = '#e6e8ef';
        ctx.fillText(`${b.name} (${bt.name})`, b.x, b.y - bt.r - 10);
      }

      const pt = TIERS[pTier];
      ctx.beginPath(); ctx.arc(player.x, player.y, pt.r, 0, Math.PI * 2);
      ctx.fillStyle = '#251a44'; ctx.fill();
      ctx.strokeStyle = '#7c4dff'; ctx.lineWidth = 4; ctx.stroke();
      ctx.font = `${pt.r}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pt.emoji, player.x, player.y);
      ctx.font = 'bold 12px Inter, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(`${player.name} · ${pt.name}`, player.x, player.y - pt.r - 12);

      ctx.restore();
    },
    getHudHtml() {
      const idx = tierOf(player.xp);
      const next = TIERS[idx + 1];
      return `
        <div><strong>Animal:</strong> ${TIERS[idx].emoji} ${TIERS[idx].name}</div>
        <div><strong>XP:</strong> ${Math.floor(player.xp)}${next ? ` / ${next.xp} (${next.name})` : ' (Máximo!)'}</div>
        <div><strong>💧 Água:</strong> ${Math.floor(player.water)}%</div>
      `;
    },
    getLeaderboardHtml() {
      const all = [player, ...bots].sort((a, b) => b.xp - a.xp).slice(0, 5);
      return `<div style="font-weight:700;margin-bottom:4px;color:var(--silver-light);">🏆 Cadeia Alimentar</div>` +
        all.map((x, i) => `<div style="display:flex;justify-content:space-between;gap:10px;color:${x.isPlayer ? 'var(--status-online)' : 'var(--silver)'};"><span>${i + 1}. ${escapeHtml(x.name)}</span><strong>${Math.floor(x.xp)}</strong></div>`).join('');
    },
  };
}

/* =========================================================
   4. DIEP.IO TANK ENGINE
   ========================================================= */
function createTankEngine(playerName, input, onGameOver) {
  const WORLD = 2000;
  const shapes = Array.from({ length: 65 }, () => spawnShape());
  const bullets = [];
  const player = {
    name: playerName,
    x: WORLD / 2,
    y: WORLD / 2,
    angle: 0,
    hp: 100,
    maxHp: 100,
    xp: 0,
    score: 0,
    fireRate: 0.25,
    damage: 25,
    speed: 220,
    cooldown: 0,
    points: 2,
    alive: true,
    isPlayer: true,
  };
  const enemies = BOT_NAMES.slice(0, 6).map((n) => ({
    name: n,
    x: rand(150, WORLD - 150),
    y: rand(150, WORLD - 150),
    angle: 0,
    hp: 90,
    maxHp: 90,
    score: Math.floor(rand(50, 300)),
    cooldown: rand(0.2, 1),
  }));

  function spawnShape() {
    const roll = Math.random();
    if (roll > 0.8) return { x: rand(80, WORLD - 80), y: rand(80, WORLD - 80), sides: 5, r: 22, hp: 70, xp: 65, color: '#7c4dff' };
    if (roll > 0.45) return { x: rand(80, WORLD - 80), y: rand(80, WORLD - 80), sides: 3, r: 16, hp: 35, xp: 30, color: '#ff4d6d' };
    return { x: rand(80, WORLD - 80), y: rand(80, WORLD - 80), sides: 4, r: 14, hp: 20, xp: 15, color: '#ffc83d' };
  }

  input.onUpgradeKey = (slot) => {
    if (player.points <= 0) return;
    player.points--;
    if (slot === 1) player.speed += 25;
    if (slot === 2) player.fireRate = Math.max(0.09, player.fireRate - 0.03);
    if (slot === 3) player.damage += 8;
    if (slot === 4) { player.maxHp += 25; player.hp += 25; }
  };

  let deadNotified = false;

  return {
    hint: 'WASD: Mover · Mouse: Mirar/Atirar · Teclas 1-4: Upgrades',
    update(dt, canvas, inp) {
      if (!player.alive) {
        if (!deadNotified) {
          deadNotified = true;
          onGameOver(`Pontuação final: ${player.score} pts`);
        }
        return;
      }

      let mx = 0; let my = 0;
      if (inp.keys.has('KeyW') || inp.keys.has('ArrowUp')) my -= 1;
      if (inp.keys.has('KeyS') || inp.keys.has('ArrowDown')) my += 1;
      if (inp.keys.has('KeyA') || inp.keys.has('ArrowLeft')) mx -= 1;
      if (inp.keys.has('KeyD') || inp.keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        player.x = clamp(player.x + (mx / len) * player.speed * dt, 30, WORLD - 30);
        player.y = clamp(player.y + (my / len) * player.speed * dt, 30, WORLD - 30);
      }

      player.angle = Math.atan2(inp.mouseY - canvas.height / 2, inp.mouseX - canvas.width / 2);
      player.cooldown -= dt;
      if ((inp.mouseDown || inp.keys.has('Space')) && player.cooldown <= 0) {
        player.cooldown = player.fireRate;
        bullets.push({
          x: player.x + Math.cos(player.angle) * 28,
          y: player.y + Math.sin(player.angle) * 28,
          vx: Math.cos(player.angle) * 520,
          vy: Math.sin(player.angle) * 520,
          owner: 'player',
          dmg: player.damage,
          life: 1.5,
        });
      }

      // Bots
      for (const e of enemies) {
        e.angle = Math.atan2(player.y - e.y, player.x - e.x);
        const d = dist(player.x, player.y, e.x, e.y);
        if (d > 240 && d < 750) {
          e.x += Math.cos(e.angle) * 115 * dt;
          e.y += Math.sin(e.angle) * 115 * dt;
        }
        e.cooldown -= dt;
        if (d < 540 && e.cooldown <= 0) {
          e.cooldown = 0.85;
          bullets.push({
            x: e.x + Math.cos(e.angle) * 26,
            y: e.y + Math.sin(e.angle) * 26,
            vx: Math.cos(e.angle) * 390,
            vy: Math.sin(e.angle) * 390,
            owner: e.name,
            dmg: 14,
            life: 1.4,
          });
        }
      }

      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0) { bullets.splice(i, 1); continue; }

        if (b.owner === 'player') {
          let hit = false;
          for (let j = shapes.length - 1; j >= 0; j--) {
            if (dist(b.x, b.y, shapes[j].x, shapes[j].y) < shapes[j].r + 6) {
              shapes[j].hp -= b.dmg;
              hit = true;
              if (shapes[j].hp <= 0) {
                player.score += shapes[j].xp;
                player.xp += shapes[j].xp;
                if (player.xp >= 120) { player.xp -= 120; player.points++; }
                shapes.splice(j, 1);
                shapes.push(spawnShape());
              }
              break;
            }
          }
          if (!hit) {
            for (const e of enemies) {
              if (dist(b.x, b.y, e.x, e.y) < 24) {
                e.hp -= b.dmg;
                hit = true;
                if (e.hp <= 0) {
                  player.score += 180;
                  player.points++;
                  e.x = rand(100, WORLD - 100);
                  e.y = rand(100, WORLD - 100);
                  e.hp = e.maxHp;
                }
                break;
              }
            }
          }
          if (hit) bullets.splice(i, 1);
        } else if (dist(b.x, b.y, player.x, player.y) < 24) {
          player.hp -= b.dmg;
          bullets.splice(i, 1);
          if (player.hp <= 0) player.alive = false;
        }
      }
    },
    draw(ctx, canvas) {
      ctx.fillStyle = '#090810';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2 - player.x, canvas.height / 2 - player.y);

      ctx.strokeStyle = 'rgba(192,196,208,0.08)';
      for (let x = 0; x <= WORLD; x += 60) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD); ctx.stroke();
      }
      for (let y = 0; y <= WORLD; y += 60) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD, y); ctx.stroke();
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, WORLD, WORLD);

      for (const s of shapes) {
        ctx.beginPath();
        for (let k = 0; k < s.sides; k++) {
          const a = (k / s.sides) * Math.PI * 2;
          const px = s.x + Math.cos(a) * s.r;
          const py = s.y + Math.sin(a) * s.r;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = s.color;
        ctx.fill();
      }

      for (const b of bullets) {
        ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = b.owner === 'player' ? '#38bdf8' : '#ff4d6d';
        ctx.fill();
      }

      const drawTank = (t, color) => {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.angle);
        ctx.fillStyle = '#8b8fa3';
        ctx.fillRect(4, -7, 26, 14);
        ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill();
        ctx.strokeStyle = '#e6e8ef'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(t.name, t.x, t.y - 28);
      };

      enemies.forEach((e) => drawTank(e, '#ff4d6d'));
      drawTank(player, '#7c4dff');

      ctx.restore();
    },
    getHudHtml() {
      return `
        <div><strong>Pontos:</strong> ${player.score} · <strong>HP:</strong> ${Math.max(0, Math.floor(player.hp))}/${player.maxHp}</div>
        <div><strong>Upgrades (${player.points}):</strong> [1] Vel [2] Cadência [3] Dano [4] HP</div>
      `;
    },
    getLeaderboardHtml() {
      const all = [{ name: player.name, score: player.score, isPlayer: true }, ...enemies];
      all.sort((a, b) => b.score - a.score);
      return `<div style="font-weight:700;margin-bottom:4px;color:var(--silver-light);">🏆 Tanques</div>` +
        all.slice(0, 5).map((x, i) => `<div style="display:flex;justify-content:space-between;gap:10px;color:${x.isPlayer ? 'var(--status-online)' : 'var(--silver)'};"><span>${i + 1}. ${escapeHtml(x.name)}</span><strong>${x.score}</strong></div>`).join('');
    },
  };
}

/* =========================================================
   5. SPACE SHOOTER .IO ENGINE
   ========================================================= */
function createShooterEngine(playerName, onGameOver) {
  const WORLD = 2000;
  const stars = Array.from({ length: 160 }, () => ({ x: rand(0, WORLD), y: rand(0, WORLD), s: rand(1, 3) }));
  const lasers = [];
  const player = { name: playerName, x: WORLD / 2, y: WORLD / 2, angle: 0, hp: 100, kills: 0, cooldown: 0, alive: true, isPlayer: true };
  const bots = BOT_NAMES.slice(0, 7).map((n) => ({ name: n, x: rand(200, WORLD - 200), y: rand(200, WORLD - 200), angle: 0, hp: 70, kills: Math.floor(rand(0, 4)), cooldown: rand(0.4, 1.2) }));
  let deadNotified = false;

  return {
    hint: 'WASD: Voar · Mouse: Mirar e Atirar lasers',
    update(dt, canvas, inp) {
      if (!player.alive) {
        if (!deadNotified) {
          deadNotified = true;
          onGameOver(`Abates espaciais: ${player.kills}`);
        }
        return;
      }

      let mx = 0; let my = 0;
      if (inp.keys.has('KeyW') || inp.keys.has('ArrowUp')) my -= 1;
      if (inp.keys.has('KeyS') || inp.keys.has('ArrowDown')) my += 1;
      if (inp.keys.has('KeyA') || inp.keys.has('ArrowLeft')) mx -= 1;
      if (inp.keys.has('KeyD') || inp.keys.has('ArrowRight')) mx += 1;
      if (mx !== 0 || my !== 0) {
        const l = Math.hypot(mx, my);
        player.x = clamp(player.x + (mx / l) * 260 * dt, 30, WORLD - 30);
        player.y = clamp(player.y + (my / l) * 260 * dt, 30, WORLD - 30);
      }
      player.angle = Math.atan2(inp.mouseY - canvas.height / 2, inp.mouseX - canvas.width / 2);
      player.cooldown -= dt;
      if ((inp.mouseDown || inp.keys.has('Space')) && player.cooldown <= 0) {
        player.cooldown = 0.16;
        lasers.push({ x: player.x, y: player.y, vx: Math.cos(player.angle) * 620, vy: Math.sin(player.angle) * 620, owner: 'player', life: 1.3 });
      }

      for (const b of bots) {
        b.angle = Math.atan2(player.y - b.y, player.x - b.x);
        const d = dist(player.x, player.y, b.x, b.y);
        if (d > 220) {
          b.x = clamp(b.x + Math.cos(b.angle) * 145 * dt, 30, WORLD - 30);
          b.y = clamp(b.y + Math.sin(b.angle) * 145 * dt, 30, WORLD - 30);
        }
        b.cooldown -= dt;
        if (d < 560 && b.cooldown <= 0) {
          b.cooldown = 0.9;
          lasers.push({ x: b.x, y: b.y, vx: Math.cos(b.angle) * 420, vy: Math.sin(b.angle) * 420, owner: b.name, life: 1.3 });
        }
      }

      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.x += l.vx * dt; l.y += l.vy * dt; l.life -= dt;
        if (l.life <= 0) { lasers.splice(i, 1); continue; }
        if (l.owner === 'player') {
          for (const b of bots) {
            if (dist(l.x, l.y, b.x, b.y) < 22) {
              b.hp -= 25;
              lasers.splice(i, 1);
              if (b.hp <= 0) {
                player.kills++;
                player.hp = Math.min(100, player.hp + 15);
                b.x = rand(100, WORLD - 100); b.y = rand(100, WORLD - 100); b.hp = 70;
              }
              break;
            }
          }
        } else if (dist(l.x, l.y, player.x, player.y) < 20) {
          player.hp -= 12;
          lasers.splice(i, 1);
          if (player.hp <= 0) player.alive = false;
        }
      }
    },
    draw(ctx, canvas) {
      ctx.fillStyle = '#06050c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2 - player.x, canvas.height / 2 - player.y);

      ctx.fillStyle = 'rgba(230,232,239,0.55)';
      for (const s of stars) ctx.fillRect(s.x, s.y, s.s, s.s);
      ctx.strokeStyle = '#7c4dff'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, WORLD, WORLD);

      for (const l of lasers) {
        ctx.beginPath(); ctx.arc(l.x, l.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = l.owner === 'player' ? '#3ddc84' : '#ff4d6d';
        ctx.fill();
      }

      const drawShip = (s, color) => {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.beginPath();
        ctx.moveTo(20, 0); ctx.lineTo(-14, -13); ctx.lineTo(-8, 0); ctx.lineTo(-14, 13); ctx.closePath();
        ctx.fillStyle = color; ctx.fill();
        ctx.strokeStyle = '#e6e8ef'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(s.name, s.x, s.y - 22);
      };

      bots.forEach((b) => drawShip(b, '#ff4d6d'));
      drawShip(player, '#7c4dff');

      ctx.restore();
    },
    getHudHtml() {
      return `<div><strong>Abates:</strong> ${player.kills}</div><div><strong>Escudo:</strong> ${Math.max(0, Math.floor(player.hp))}%</div>`;
    },
    getLeaderboardHtml() {
      const all = [{ name: player.name, kills: player.kills, isPlayer: true }, ...bots];
      all.sort((a, b) => b.kills - a.kills);
      return `<div style="font-weight:700;margin-bottom:4px;color:var(--silver-light);">🏆 Pilotos</div>` +
        all.slice(0, 5).map((x, i) => `<div style="display:flex;justify-content:space-between;gap:10px;color:${x.isPlayer ? 'var(--status-online)' : 'var(--silver)'};"><span>${i + 1}. ${escapeHtml(x.name)}</span><strong>${x.kills}</strong></div>`).join('');
    },
  };
}
