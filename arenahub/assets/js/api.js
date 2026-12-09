export const state = {
  user: null,
  csrfToken: document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
  servers: [],
  friends: [],
  dmConversations: [],
  totalUnreadDms: 0,
  activeTab: 'loja', // 'loja' | 'biblioteca' | 'comunidade'
  activeServerId: 1,
  activeChannelId: null,
  activeVoice: null, // { channel_id, channel_name, server_id, server_name, joinedAt, screenSharing }
  screenStream: null,
  voiceParticipants: [],
  cart: JSON.parse(localStorage.getItem('arenahub_cart') || '[]'),
  playSessionTimer: null,
  playSessionSeconds: 0,
  pollTimers: {
    chat: null,
    voice: null,
    global: null,
    hero: null,
  },
};

export function saveCart() {
  localStorage.setItem('arenahub_cart', JSON.stringify(state.cart));
  updateTopbarStatus();
}

export function updateTopbarStatus() {
  const cartBtn = document.getElementById('btn-open-cart');
  const cartCount = document.getElementById('cart-count');
  if (cartBtn && cartCount) {
    cartCount.textContent = String(state.cart.length);
    cartBtn.classList.toggle('hidden', state.cart.length === 0);
  }

  const playPill = document.getElementById('btn-active-game');
  if (playPill) {
    if (state.user && state.user.playing_game_title) {
      playPill.textContent = `🎮 Jogando ${state.user.playing_game_title} (Encerrar)`;
      playPill.classList.remove('hidden');
    } else {
      playPill.classList.add('hidden');
    }
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function formatPrice(value) {
  const num = Number(value || 0);
  if (num <= 0) return 'Gratuito';
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatTime(sqlDate) {
  if (!sqlDate) return '';
  const d = new Date(String(sqlDate).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(sqlDate);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeDate(sqlDate) {
  if (!sqlDate) return 'Nunca jogado';
  const d = new Date(String(sqlDate).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(sqlDate);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export async function apiGet(url) {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const payload = await res.json().catch(() => ({ ok: false, error: 'Resposta inválida do servidor.' }));
  if (!res.ok || !payload.ok) {
    const err = new Error(payload.error || `Erro HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return payload.data;
}

export async function apiPost(url, body = {}) {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-Token': state.csrfToken,
    },
    body: JSON.stringify({ ...body, csrf_token: state.csrfToken }),
  });
  const payload = await res.json().catch(() => ({ ok: false, error: 'Resposta inválida do servidor.' }));
  if (!res.ok || !payload.ok) {
    const err = new Error(payload.error || `Erro HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  if (payload.data && payload.data.csrf_token) {
    state.csrfToken = payload.data.csrf_token;
  }
  return payload.data;
}

export async function apiPostForm(url, formData) {
  formData.append('csrf_token', state.csrfToken);
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'X-CSRF-Token': state.csrfToken,
    },
    body: formData,
  });
  const payload = await res.json().catch(() => ({ ok: false, error: 'Resposta inválida do servidor.' }));
  if (!res.ok || !payload.ok) {
    const err = new Error(payload.error || `Erro HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return payload.data;
}
