const API_URL = 'http://localhost:5000/api';

// ============ HELPERS ============
function getToken() {
  return localStorage.getItem('token');
}

function getEmail() {
  return localStorage.getItem('email');
}

function saveAuth(token, email) {
  localStorage.setItem('token', token);
  localStorage.setItem('email', email);
}

function clearAuth() {
  localStorage.removeItem('token');
  localStorage.removeItem('email');
}

function showMessage(elId, text, type) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = text;
  el.className = 'message ' + type;
  if (type === 'success') {
    setTimeout(() => { el.className = 'message'; }, 4000);
  }
}

function formatMoney(num) {
  return '$' + Number(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

async function apiRequest(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;

  const response = await fetch(API_URL + path, { ...options, headers });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Greška sa serverom');
  }
  return data;
}

// ============ AUTH PAGE ============
function initAuthPage() {
  if (getToken()) {
    window.location.href = 'dashboard.html';
    return;
  }

  const tabs = document.querySelectorAll('.tab');
  const forms = {
    login: document.getElementById('login-form'),
    register: document.getElementById('register-form'),
  };

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      Object.values(forms).forEach(f => f.classList.remove('active'));
      forms[tab.dataset.tab].classList.add('active');
      document.getElementById('auth-message').className = 'message';
    });
  });

  forms.login.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    const password = e.target.password.value;
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      saveAuth(data.token, data.user.email);
      showMessage('auth-message', 'Uspeh! Preusmeravam...', 'success');
      setTimeout(() => { window.location.href = 'dashboard.html'; }, 600);
    } catch (err) {
      showMessage('auth-message', err.message, 'error');
    }
  });

  forms.register.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    const password = e.target.password.value;
    try {
      await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      showMessage('auth-message', 'Registracija uspešna! Sad se prijavi.', 'success');
      document.querySelector('.tab[data-tab="login"]').click();
    } catch (err) {
      showMessage('auth-message', err.message, 'error');
    }
  });
}

// ============ DASHBOARD ============
function initDashboard() {
  if (!getToken()) {
    window.location.href = 'index.html';
    return;
  }

  document.getElementById('user-email').textContent = getEmail() || '';

  document.getElementById('logout-btn').addEventListener('click', () => {
    clearAuth();
    window.location.href = 'index.html';
  });

  document.getElementById('quote-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const symbol = document.getElementById('quote-symbol').value.trim().toUpperCase();
    const resultEl = document.getElementById('quote-result');
    resultEl.className = 'quote-result';
    resultEl.innerHTML = '<p class="empty">Učitavanje...</p>';
    resultEl.classList.add('visible');
    try {
      const data = await apiRequest('/stocks/quote/' + symbol);
      const changeClass = data.change >= 0 ? 'positive' : 'negative';
      const changeSign = data.change >= 0 ? '+' : '';
      resultEl.innerHTML = `
        <div class="symbol">${data.symbol}</div>
        <div class="price">${formatMoney(data.price)}</div>
        <div class="row"><span>Promena</span><span class="${changeClass}">${changeSign}${data.change.toFixed(2)} (${data.changePercent})</span></div>
        <div class="row"><span>Volume</span><span>${data.volume.toLocaleString()}</span></div>
        <div class="row"><span>Poslednje ažuriranje</span><span>${data.lastUpdate}</span></div>
      `;
    } catch (err) {
      resultEl.innerHTML = `<p style="color:var(--danger)">${err.message}</p>`;
    }
  });

  document.getElementById('buy-btn').addEventListener('click', () => trade('buy'));
  document.getElementById('sell-btn').addEventListener('click', () => trade('sell'));

  document.getElementById('refresh-watchlist').addEventListener('click', () => loadWatchlist(true));

  loadPortfolio();
  loadWatchlist(false);
}

function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'upravo';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `pre ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `pre ${hours} h`;
  return `pre ${Math.floor(hours / 24)} dana`;
}

async function loadWatchlist(force) {
  const container = document.getElementById('watchlist-container');
  const updatedEl = document.getElementById('watchlist-updated');
  const refreshBtn = document.getElementById('refresh-watchlist');

  refreshBtn.disabled = true;
  refreshBtn.textContent = '⏳ Učitavanje...';

  try {
    const url = '/stocks/watchlist' + (force ? '?refresh=true' : '');
    const data = await apiRequest(url);
    renderWatchlist(data.stocks);
    updatedEl.textContent = 'Ažurirano ' + timeAgo(data.lastUpdated);

    if (data.apiLimited) {
      updatedEl.textContent += ' (API limit — prikazujem keš)';
      updatedEl.style.color = 'var(--danger)';
    } else {
      updatedEl.style.color = '';
    }
  } catch (err) {
    container.innerHTML = `<p style="color:var(--danger)">Greška: ${err.message}</p>`;
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = '↻ Osveži';
  }
}

function renderWatchlist(stocks) {
  const container = document.getElementById('watchlist-container');
  if (!stocks || stocks.length === 0) {
    container.innerHTML = '<p class="empty">Nema podataka.</p>';
    return;
  }

  let html = `
    <table class="watchlist-table">
      <thead>
        <tr>
          <th>Simbol</th>
          <th class="num">Cena</th>
          <th class="num" title="Razlika u dolarima u odnosu na zatvaranje prethodnog trgovačkog dana">Dnevna promena</th>
          <th class="num" title="Procentualna dnevna promena">%</th>
        </tr>
      </thead>
      <tbody>
  `;

  for (const s of stocks) {
    if (s.error) {
      html += `
        <tr>
          <td><strong>${s.symbol}</strong></td>
          <td colspan="3" style="color:var(--danger)">${s.error}</td>
        </tr>
      `;
      continue;
    }
    const cls = s.change >= 0 ? 'positive' : 'negative';
    const sign = s.change >= 0 ? '+' : '';
    html += `
      <tr class="watchlist-row" data-symbol="${s.symbol}">
        <td data-label="Simbol"><strong>${s.symbol}</strong>${s.stale ? ' <span class="badge">keš</span>' : ''}</td>
        <td class="num" data-label="Cena">${formatMoney(s.price)}</td>
        <td class="num ${cls}" data-label="Promena">${sign}${s.change.toFixed(2)}</td>
        <td class="num ${cls}" data-label="%">${sign}${s.changePercent}</td>
      </tr>
    `;
  }

  html += '</tbody></table>';
  container.innerHTML = html;

  document.querySelectorAll('.watchlist-row').forEach(row => {
    row.addEventListener('click', () => {
      const symbol = row.dataset.symbol;
      document.getElementById('trade-symbol').value = symbol;
      document.getElementById('trade-quantity').focus();
      document.getElementById('trade-symbol').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
}

async function trade(action) {
  const symbol = document.getElementById('trade-symbol').value.trim().toUpperCase();
  const quantity = parseInt(document.getElementById('trade-quantity').value, 10);

  if (!symbol || !quantity || quantity <= 0) {
    showMessage('trade-message', 'Unesi simbol i validnu količinu', 'error');
    return;
  }

  await executeTrade(action, symbol, quantity, true);
}

async function executeTrade(action, symbol, quantity, clearForm = false) {
  try {
    const data = await apiRequest('/portfolio/' + action, {
      method: 'POST',
      body: JSON.stringify({ symbol, quantity }),
    });
    showMessage('trade-message', data.message, 'success');
    if (clearForm) {
      document.getElementById('trade-symbol').value = '';
      document.getElementById('trade-quantity').value = '';
    }
    loadPortfolio();
  } catch (err) {
    showMessage('trade-message', err.message, 'error');
  }
}

async function loadPortfolio() {
  try {
    const data = await apiRequest('/portfolio');
    const p = data.portfolio;

    document.getElementById('total-value').textContent = formatMoney(p.totalValue);
    document.getElementById('cash-balance').textContent = formatMoney(p.cashBalance);
    document.getElementById('stocks-value').textContent = formatMoney(p.stocksValue);

    const container = document.getElementById('positions-container');
    if (!p.positions || p.positions.length === 0) {
      container.innerHTML = '<p class="empty">Još nemaš nijednu akciju. Kupi prvu! 🚀</p>';
      return;
    }

    let html = `
      <table>
        <thead>
          <tr>
            <th>Simbol</th>
            <th class="num">Količina</th>
            <th class="num">Prosečna cena</th>
            <th class="num">Ukupna vrednost</th>
            <th class="actions-col">Akcije</th>
          </tr>
        </thead>
        <tbody>
    `;
    for (const pos of p.positions) {
      html += `
        <tr>
          <td data-label="Simbol"><strong>${pos.symbol}</strong></td>
          <td class="num" data-label="Količina">${pos.quantity}</td>
          <td class="num" data-label="Prosečna cena">${formatMoney(pos.avgBuyPrice)}</td>
          <td class="num" data-label="Ukupna vrednost">${formatMoney(pos.totalValue)}</td>
          <td class="actions-cell" data-label="Akcije">
            <input type="number" class="qty-input" min="1" max="${pos.quantity}" value="1" data-symbol="${pos.symbol}" />
            <button class="btn-success btn-sm" data-action="buy" data-symbol="${pos.symbol}">Kupi</button>
            <button class="btn-danger btn-sm" data-action="sell" data-symbol="${pos.symbol}">Prodaj</button>
          </td>
        </tr>
      `;
    }
    html += '</tbody></table>';
    container.innerHTML = html;

    container.querySelectorAll('button[data-action]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const symbol = btn.dataset.symbol;
        const action = btn.dataset.action;
        const input = container.querySelector(`.qty-input[data-symbol="${symbol}"]`);
        const quantity = parseInt(input.value, 10);
        if (!quantity || quantity <= 0) {
          showMessage('trade-message', 'Unesi validnu količinu', 'error');
          return;
        }
        await executeTrade(action, symbol, quantity);
      });
    });
  } catch (err) {
    if (err.message.toLowerCase().includes('token') || err.message.toLowerCase().includes('auth')) {
      clearAuth();
      window.location.href = 'index.html';
      return;
    }
    document.getElementById('positions-container').innerHTML =
      `<p style="color:var(--danger)">${err.message}</p>`;
  }
}
