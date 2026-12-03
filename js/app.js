/* ============================================================
   KhetBook — app.js (combined)
   All page scripts merged into a single file so the project
   only needs ONE <script> include instead of many. Order below
   matters: api.js and script.js define shared globals (window.API,
   toast, escapeHtml, toggleForm, mountFarmSwitcher, etc.) that
   every page-specific block after them depends on. Each
   page-specific block is wrapped in its own (function(){...})()
   so it only runs / only matters on the page that has the
   matching DOM elements — every one of them already guards with
   'if (!el) return' before doing anything, so it is safe to load
   this single file on every page.
   ============================================================ */

/* KhetBook — API client + shared UI helpers
   Provides window.API + profile modal + notifications.
   All calls go to ./api/*.php as JSON. */

const API = {
  async _req(url, opts = {}) {
    // Safety net: if a request hangs (e.g. a PHP session file lock held
    // by another concurrent request on the same page), fail loudly after
    // 15s instead of leaving the caller's await stuck forever with no
    // success/error message ever showing.
    /* Logged-out guard: on private pages, wait for the one-time session
       check below. If nobody is logged in the page is sent to the login
       page and NO data request is ever fired (so no 401 errors). */
    if (API._gate && !/api\/(login|register|auth|contact|session)\.php/.test(url)) await API._gate;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetch(url, {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        ...opts,
      });
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Request timed out — please try again.');
      throw new Error('Network error — please check your connection and try again.');
    } finally {
      clearTimeout(timeoutId);
    }
    let data;
    try { data = await res.json(); } catch { data = {}; }
    /* Session ended (logged out / expired): don't show a scary
       "Not authenticated" error — just send the person to the login
       page. Login/register calls themselves are excluded so their own
       "wrong password" messages still show. */
    if (res.status === 401 && !/api\/(login|register|auth)\.php/.test(url)) {
      if (!/(^|\/)(index\.html)?$/.test(location.pathname)) location.replace('index.html');
      const err = new Error('Session ended'); err.silent = true; throw err;
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  get:  (u)      => API._req(u),
  post: (u, b)   => API._req(u, { method: 'POST',   body: JSON.stringify(b || {}) }),
  del:  (u)      => API._req(u, { method: 'DELETE' }),

  login:      (email, password)  => API.post('api/login.php',    { email, password }),
  register:   (data)             => API.post('api/register.php', data),
  logout:     ()                 => API.post('api/logout.php',   {}),
  me:         ()                 => API.get ('api/profile.php'),
  updateMe:   (data)             => API.post('api/profile_update.php', data),

  farms:      ()                 => API.get ('api/farms.php'),
  addFarm:    (data)             => API.post('api/farms.php', data),
  updateFarm: (data)             => API._req('api/farms.php', { method: 'PUT', body: JSON.stringify(data) }),
  deleteFarm: (id)               => API.del (`api/farms.php?id=${id}`),

  crops:      (farmId)           => API.get (`api/crops.php${farmId ? '?farm_id=' + farmId : ''}`),
  addCrop:    (data)             => API.post('api/crops.php', data),
  deleteCrop: (id)               => API.del (`api/crops.php?id=${id}`),
  updateCrop: (data)             => API._req('api/crops.php', { method: 'PUT', body: JSON.stringify(data) }),
  // Used only by the Harvest page to record harvest_on/harvest_quantity/status on an existing crop.
  updateCropHarvest: (data)      => API._req('api/crops.php', { method: 'PUT', body: JSON.stringify(data) }),

  expenses:      (farmId)        => API.get (`api/expenses.php${farmId ? '?farm_id=' + farmId : ''}`),
  addExpense:    (data)          => API.post('api/expenses.php', data),
  deleteExpense: (id)            => API.del (`api/expenses.php?id=${id}`),
  updateExpense: (data)          => API._req('api/expenses.php', { method: 'PUT', body: JSON.stringify(data) }),

  incomes:      (farmId)         => API.get (`api/incomes.php${farmId ? '?farm_id=' + farmId : ''}`),
  addIncome:    (data)           => API.post('api/incomes.php', data),
  deleteIncome: (id)             => API.del (`api/incomes.php?id=${id}`),
  updateIncome: (data)           => API._req('api/incomes.php', { method: 'PUT', body: JSON.stringify(data) }),

  profitLoss:  (year)            => API.get (`api/profit_loss.php${year ? '?year=' + year : ''}`),
  yearlyStats: ()                => API.get ('api/profit_loss.php?yearly=1'),

  /* ── Soil-type based Crop Suggestion (new) ── */
  cropSuggestions:   (farmId)    => API.get (`api/crop_suggestions.php?farm_id=${farmId}`),
  cropReference:     ()          => API.get ('api/crop_reference.php'),

  /* ── Inventory Management (new) ── */
  inventory:         (farmId)    => API.get (`api/inventory.php${farmId ? '?farm_id=' + farmId : ''}`),
  lowStockInventory: ()          => API.get (`api/inventory.php?low_stock=1`),
  addInventoryItem:  (data)      => API.post('api/inventory.php', data),
  updateInventoryItem:(data)     => API._req('api/inventory.php', { method: 'PUT', body: JSON.stringify(data) }),
  deleteInventoryItem:(id)       => API.del (`api/inventory.php?id=${id}`),

  /* ── Labour Tracking (new) ── */
  labour:            (farmId)    => API.get (`api/labour.php${farmId ? '?farm_id=' + farmId : ''}`),
  addLabour:         (data)      => API.post('api/labour.php', data),
  updateLabour:      (data)      => API._req('api/labour.php', { method: 'PUT', body: JSON.stringify(data) }),
  setLabourPaid:     (id, paid_status) => API._req('api/labour.php', { method: 'PUT', body: JSON.stringify({ id, paid_status }) }),
  deleteLabour:      (id)        => API.del (`api/labour.php?id=${id}`),

  /* ── Weather Widget (new) ── */
  weather:           (farmId)    => API.get (`api/weather.php?farm_id=${farmId}`),

  /* ── Market module (new) ── */
  marketPrices:      (params)    => API.get (`api/market.php${params ? '?' + new URLSearchParams(params).toString() : ''}`),
  addMarketPrice:    (data)      => API.post('api/market.php', data),
  updateMarketPrice: (data)      => API._req('api/market.php', { method: 'PUT', body: JSON.stringify(data) }),
  deleteMarketPrice: (id)        => API.del (`api/market.php?id=${id}`),
};
window.API = API;

/* One-time session check for every private page (everything except the
   public landing + contact pages). See API._req above. */
API._gate = /(^|\/)(index\.html|contact\.html)?$/.test(location.pathname)
  ? null
  : fetch('api/session.php', { credentials: 'same-origin' })
      .then(r => r.json())
      .then(d => { if (!d.logged_in) { location.replace('index.html'); return new Promise(() => {}); } })
      .catch(() => {});

/* ── Toast notifications ── */
function toast(msg, type = 'ok') {
  if (/not authenticated|session ended/i.test(String(msg))) return; // handled by redirect to login
  let host = document.getElementById('toast-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-host';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = 'toast toast-' + type;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3500);
}
window.toast = toast;

/* ── Profile modal (static HTML block placed near </body> on every
   page that has a topbar-avatar / sidebar-user / [data-open-profile]
   trigger — see _profile_modal_snippet.html). This function just
   toggles it open and fills in the current user's data. ── */
async function openProfileModal() {
  const modal = document.getElementById('profile-modal');
  if (!modal) {
    console.error('openProfileModal: #profile-modal not found in this page');
    toast('Profile card not available on this page', 'err');
    return;
  }
  modal.style.display = 'flex';
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  document.body.style.overflow = 'hidden';
  try {
    const { user } = await API.me();
    if (!user) throw new Error('No user in response');
    document.getElementById('pm-first').value  = user.first_name || '';
    document.getElementById('pm-last').value   = user.last_name  || '';
    document.getElementById('pm-email').value  = user.email     || '';
    document.getElementById('pm-state').value  = user.state      || '';
    document.getElementById('pm-name').textContent = `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'Complete your profile';
    document.getElementById('pm-sub').textContent  = user.state || 'Farmer';
    document.getElementById('pm-avatar').textContent =
      ((user.first_name?.[0] || '') + (user.last_name?.[0] || '')).toUpperCase() || '🌾';
  } catch (e) {
    console.error('openProfileModal error:', e);
    document.getElementById('pm-name').textContent = 'Guest';
    document.getElementById('pm-sub').textContent  = 'Log in to load your profile';
    toast(e.message || 'Could not load profile', 'err');
  }
}
function closeProfileModal() {
  const m = document.getElementById('profile-modal');
  if (m) m.style.display = 'none';
  document.body.style.overflow = '';
}
async function saveProfile() {
  try {
    await API.updateMe({
      first_name: document.getElementById('pm-first').value.trim(),
      last_name:  document.getElementById('pm-last').value.trim(),
      state:      document.getElementById('pm-state').value.trim(),
    });
    toast('Profile updated');
    closeProfileModal();
  } catch (e) { toast(e.message, 'err'); }
}
window.openProfileModal  = openProfileModal;
window.closeProfileModal = closeProfileModal;
window.saveProfile       = saveProfile;

/* ── Wire the topbar avatar and sidebar user to open the modal ── */
document.addEventListener('click', (e) => {
  const t = e.target.closest('.topbar-avatar, [data-open-profile], .sidebar-user');
  if (t) { e.preventDefault(); openProfileModal(); }
});


/* KhetBook — page interactions
   Auth tabs, generic form toggle, formatters, and thin wrappers
   around the backend for saving crops / expenses / incomes.
   All API calls live in js/api.js (window.API). */

/* ── AUTH TABS ── */
function showTab(tab) {
  const loginForm    = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const tabLogin     = document.getElementById('tab-login');
  const tabRegister  = document.getElementById('tab-register');
  if (!loginForm || !registerForm) return;
  loginForm.style.display    = tab === 'login'    ? 'block' : 'none';
  registerForm.style.display = tab === 'register' ? 'block' : 'none';
  tabLogin.classList.toggle('active',    tab === 'login');
  tabRegister.classList.toggle('active', tab === 'register');
}

/* ── Generic add-form toggle ──
   When a form is being shown (show=true), auto-scroll it into view
   so first-time users don't have to hunt for it further down the
   page — the whole point of clicking "Add X" is to go straight to
   the form. A short delay lets display:block take effect first so
   the browser measures the form's real position before scrolling. */
function toggleForm(id, show) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.display = show ? 'block' : 'none';
  if (show) {
    setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // Nudge focus to the form's first fillable input, if any —
      // helps users on desktop start typing immediately.
      const firstInput = el.querySelector('input:not([type="hidden"]), select, textarea');
      if (firstInput) firstInput.focus({ preventScroll: true });
    }, 50);
  }
}


/* ── Required-field check for Add/Edit forms ──
   Pass [[inputId, "Label"], ...] for the fields that are NOT optional.
   If any is empty: shows one clear toast listing them, outlines the
   empty fields in red, focuses the first one, and returns false so the
   caller can stop before saving anything. Optional fields are simply
   not listed. */
function requireFields(list) {
  let missing = [];
  list.forEach(([id, label]) => {
    const el = document.getElementById(id);
    if (!el) return;
    const empty = String(el.value ?? '').trim() === '';
    el.classList.toggle('field-error', empty);
    if (empty) {
      missing.push(label);
      if (!el.__kbErrBound) {
        el.__kbErrBound = true;
        el.addEventListener('input', () => el.classList.remove('field-error'));
        el.addEventListener('change', () => el.classList.remove('field-error'));
      }
    }
  });
  if (!missing.length) return true;
  toast('Please fill all required fields: ' + missing.join(', '), 'err');
  document.querySelector('.field-error')?.focus({ preventScroll: false });
  return false;
}
window.requireFields = requireFields;

/* ── Scroll back to the top of the page after a successful save ──
   Add/Edit forms live below the fold on most pages, so after saving
   (Crop, Expense, Income, Farm, Inventory, Labour, Harvest…) this
   brings the page back up so the person immediately sees the toast
   confirmation and the updated table/stats, instead of staying
   scrolled down at the now-collapsed form. Called only after an
   actual successful save — not on Cancel. */
function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.scrollToTop = scrollToTop;

/* ── Formatters ── */
function formatShortDate(v) {
  if (!v) return '—';
  const d = new Date(v + 'T00:00:00');
  return isNaN(d) ? v : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
function formatLongDate(v) {
  if (!v) return '—';
  const d = new Date(v + 'T00:00:00');
  return isNaN(d) ? v : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function currency(n) { return '₹' + (Number(n) || 0).toLocaleString('en-IN'); }
function escapeHtml(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }

/* ── Sidebar active-link fix ──
   Some pages had inconsistent hardcoded "active" classes on the
   sidebar, causing the wrong link (or none, or more than one) to
   look highlighted. This runs on every page and forces only the
   nav-item matching the current URL to be colored — rest stay
   plain/gray, consistently everywhere. */
document.addEventListener('DOMContentLoaded', () => {
  const here = location.pathname.split('/').pop() || 'dashboard.html';
  document.querySelectorAll('.nav-item').forEach(a => {
    const href = (a.getAttribute('href') || '').split('/').pop();
    a.classList.toggle('active', href === here);
  });
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('.btn-danger');
  if (b && b.closest('table.data-table') && !b.dataset.id) {
    b.closest('tr')?.remove();
  }
});

/* ── AUTH FORM SUBMIT (index.html) ──
   Two separate forms: Login (email + password) and Register
   (first name, last name, email, password). */
async function handleLogin(ev) {
  ev?.preventDefault();
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) { toast('Enter email & password', 'err'); return; }
  try {
    await API.login(email, password);
    toast('Welcome back!');
    setTimeout(() => (location.href = 'dashboard.html'), 400);
  } catch (e) { toast(e.message, 'err'); }
}
window.handleLogin = handleLogin;

async function handleRegister(ev) {
  ev?.preventDefault();
  const first_name = document.getElementById('register-first-name').value.trim();
  const last_name  = document.getElementById('register-last-name').value.trim();
  const email      = document.getElementById('register-email').value.trim();
  const password   = document.getElementById('register-password').value;
  if (!first_name || !last_name || !email || !password) { toast('Fill in all fields', 'err'); return; }
  if (password.length < 6) { toast('Password must be at least 6 characters', 'err'); return; }
  try {
    await API.register({ first_name, last_name, email, password });
    toast('Account created!');
    setTimeout(() => (location.href = 'dashboard.html'), 400);
  } catch (e) { toast(e.message, 'err'); }
}
window.handleRegister = handleRegister;

async function handleLogout(ev) {
  ev?.preventDefault();
  try { await API.logout(); } catch {}
  location.replace('index.html');   // replace: Back button won't return to a logged-in page
}
window.handleLogout = handleLogout;

/* ── Helper: currently selected farm id (from #active-farm selector) ── */
function activeFarmId() {
  const sel = document.getElementById('active-farm');
  return sel ? Number(sel.value) : 0;
}

/* ── CROPS ── */
async function saveCrop() {
  const body = {
    farm_id:        Number(document.getElementById('crop-farm')?.value) || activeFarmId(),
    name:           document.getElementById('crop-name').value.trim(),
    area_acres:     document.getElementById('crop-area').value,
    planted_on:     document.getElementById('crop-planted').value,
    seed_cost:      document.getElementById('crop-seed-cost').value,
    expected_yield: document.getElementById('crop-yield').value,
    /* A newly added crop always starts as "Growing" — it can only move to
       "Harvesting" / "Sold" once an actual harvest/sale record is logged
       on the Harvest page (see saveHarvestDetails / saveSellingDetails). */
    status:         'Growing',
    notes:          document.getElementById('crop-notes')?.value || '',
  };
  if (!body.farm_id) return toast('Select a farm first', 'err');
  if (!requireFields([['crop-name','Crop Name'],['crop-area','Area'],['crop-planted','Planting Date']])) return;
  try {
    await API.addCrop(body);

    /* ── Auto Seed Expense (crop automation) ──
       If a seed cost was entered, log it as a matching Expense too —
       category "Seed", so the farmer doesn't have to enter the same
       cost twice (once on the crop, once again on Expenses). Uses
       the planting date if given, else today. Best-effort: if this
       fails for any reason, the crop itself is still saved — we
       don't want a hiccup here to block the main save. */
    const seedCost = Number(body.seed_cost) || 0;
    if (seedCost > 0) {
      try {
        await API.addExpense({
          farm_id:     body.farm_id,
          spent_on:    body.planted_on || new Date().toISOString().slice(0, 10),
          category:    'Seed',
          crop:        body.name,
          description: `Seed cost — ${body.name}`,
          amount:      seedCost,
        });
        toast('Crop saved (seed cost auto-logged as an expense)');
      } catch (e) {
        toast('Crop saved — but auto-logging the seed expense failed, add it manually if needed', 'err');
      }
    } else {
      toast('Crop saved');
    }

    toggleForm('add-crop-form', false);

    /* If the crop was filed under a different farm than the one currently
       shown in the topbar, switch the topbar to that farm too — otherwise
       the crop table (which is scoped to the active farm) would refresh
       and the crop you just added would seem to have vanished. */
    const topbarFarm = document.getElementById('active-farm');
    if (topbarFarm && String(topbarFarm.value) !== String(body.farm_id)) {
      topbarFarm.value = body.farm_id;
      localStorage.setItem('active_farm_id', String(body.farm_id));
    }

    if (typeof loadCrops === 'function') loadCrops();
    scrollToTop();
  } catch (e) { toast(e.message, 'err'); }
}

/* ── EXPENSES ── */
async function saveExpense() {
  const body = {
    farm_id:     activeFarmId(),
    spent_on:    document.getElementById('expense-date').value,
    category:    document.getElementById('expense-category').value,
    crop:        document.getElementById('expense-crop').value,
    description: document.getElementById('expense-description').value.trim(),
    amount:      document.getElementById('expense-amount').value,
  };
  if (!body.farm_id) return toast('Select a farm first', 'err');
  if (!requireFields([['expense-date','Date'],['expense-description','Description'],['expense-amount','Amount']])) return;

  /* Optional: expense paid for stock taken from Inventory (e.g. Urea).
     If an item is picked, the used quantity is required and is
     subtracted from that item's stock after the expense is saved. */
  const invId   = Number(document.getElementById('expense-inv-item')?.value) || 0;
  const invItem = invId ? (window.__expInv || []).find(x => x.id === invId) : null;
  let usedQty = 0;
  if (invItem) {
    if (!requireFields([['expense-inv-qty','Quantity Used']])) return;
    usedQty = Number(document.getElementById('expense-inv-qty').value);
    const have = Number(invItem.quantity) || 0;
    if (!(usedQty > 0)) return toast('Quantity Used must be more than 0', 'err');
    if (usedQty > have) return toast(`Only ${have} ${invItem.unit || ''} of ${invItem.item_name} in stock`, 'err');
  }
  try {
    await API.addExpense(body);
    let stockMsg = '';
    if (invItem) {
      const newQty = Math.max(0, (Number(invItem.quantity) || 0) - usedQty);
      try {
        await API.updateInventoryItem({ id: invItem.id, quantity: newQty });
        const low = newQty < Number(invItem.low_stock_threshold ?? 5);
        stockMsg = ` · ${usedQty} ${invItem.unit || ''} ${invItem.item_name} used, ${newQty} left` + (low ? ' — LOW STOCK ⚠️' : '');
      } catch (e) { stockMsg = ' · (expense saved, but stock could not be updated)'; }
    }
    toast('Expense saved' + stockMsg);
    ['expense-inv-item','expense-inv-qty'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    if (typeof mountExpenseInventorySelect === 'function') mountExpenseInventorySelect();
    toggleForm('add-expense-form', false);
    if (typeof loadExpenses === 'function') loadExpenses();
    scrollToTop();
  } catch (e) { toast(e.message, 'err'); }
}


/* ── Expenses form: "Inventory Item Used" dropdown ──
   Lists this farm's inventory (e.g. Urea — 10 bags left). Picking one
   pre-fills Category/Description and shows its unit next to the
   quantity box; saveExpense() then subtracts the used quantity from
   stock, which is what triggers Low Stock. */
async function mountExpenseInventorySelect() {
  const sel = document.getElementById('expense-inv-item');
  if (!sel) return;
  const farmId = activeFarmId();
  const keep = sel.value;
  try {
    const { inventory } = await API.inventory(farmId);
    window.__expInv = (inventory || []).filter(i => i.category !== 'harvest'); // produce isn't a purchased input
  } catch (e) { window.__expInv = []; }
  sel.innerHTML = '<option value="">— Not from stock —</option>' +
    window.__expInv.map(i => `<option value="${i.id}">${escapeHtml(i.item_name)} — ${Number(i.quantity)} ${escapeHtml(i.unit || '')} left</option>`).join('');
  if (keep && window.__expInv.some(i => String(i.id) === keep)) sel.value = keep;
  if (!sel.__bound) {
    sel.__bound = true;
    sel.addEventListener('change', () => {
      const it = window.__expInv.find(x => String(x.id) === sel.value);
      const unit = document.getElementById('expense-inv-unit');
      if (unit) unit.textContent = it ? `(${it.unit || 'units'})` : '';
      if (!it) return;
      const catMap = { seed: 'Seed', fertilizer: 'Fertilizer', pesticide: 'Pesticide' };
      const cat = document.getElementById('expense-category');
      if (cat && catMap[it.category]) { cat.value = catMap[it.category]; cat.dispatchEvent(new Event('change')); }
      const d = document.getElementById('expense-description');
      if (d && !d.value.trim()) d.value = it.item_name;
    });
  }
}
window.mountExpenseInventorySelect = mountExpenseInventorySelect;

/* ── INCOME ── */
async function saveIncome() {
  const qty   = parseFloat(document.getElementById('income-qty').value)   || 0;
  const price = parseFloat(document.getElementById('income-price').value) || 0;
  let   total = parseFloat(document.getElementById('income-total').value) || 0;
  if (!total) total = qty * price;
  const body = {
    farm_id:    activeFarmId(),
    sold_on:    document.getElementById('income-date').value,
    crop:       document.getElementById('income-crop').value,
    quantity:   qty,
    unit_price: price,
    total,
    buyer:      document.getElementById('income-buyer').value.trim(),
  };
  if (!body.farm_id)    return toast('Select a farm first', 'err');
  if (!requireFields([['income-date','Date'],['income-crop','Crop']])) return;
  if (!total)           return toast('Enter quantity & price, or total', 'err');
  try {
    await API.addIncome(body);
    toast('Income saved');
    toggleForm('add-income-form', false);
    if (typeof loadIncomes === 'function') loadIncomes();
    scrollToTop();
  } catch (e) { toast(e.message, 'err'); }
}

/* ── Populate a <select id="active-farm"> in the topbar ── */
async function mountFarmSwitcher() {
  const sel = document.getElementById('active-farm');
  if (!sel) return;
  try {
    const { farms } = await API.farms();
    sel.innerHTML = farms.length
      ? farms.map(f => `<option value="${f.id}">${escapeHtml(f.farm_name)}</option>`).join('')
      : '<option value="">No farms yet</option>';
    const saved = localStorage.getItem('active_farm_id');
    if (saved && farms.some(f => String(f.id) === saved)) sel.value = saved;
    sel.addEventListener('change', () => {
      localStorage.setItem('active_farm_id', sel.value);
      location.reload();
    });
  } catch (e) {
    sel.innerHTML = '<option value="">Log in required</option>';
  }
}
window.mountFarmSwitcher = mountFarmSwitcher;

/* ── Add Crop form: explicit "Farm" select (crops.html only) ──
   Adding a crop used to silently use whichever farm was picked in the
   topbar switcher, which is easy to get wrong if you forget to switch
   farms first. This lets you pick the farm right on the Add Crop form
   itself, defaulting to the current topbar farm, so it's always clear
   which crop belongs to which farm. ── */
async function mountCropFarmSelect() {
  const sel = document.getElementById('crop-farm');
  if (!sel) return;
  try {
    const { farms } = await API.farms();
    sel.innerHTML = farms.length
      ? farms.map(f => `<option value="${f.id}">${escapeHtml(f.farm_name)}</option>`).join('')
      : '<option value="">No farms yet — add one on Farm Details</option>';
    const active = document.getElementById('active-farm')?.value;
    if (active && farms.some(f => String(f.id) === String(active))) sel.value = active;
  } catch (e) {
    sel.innerHTML = '<option value="">Log in required</option>';
  }
}
window.mountCropFarmSelect = mountCropFarmSelect;


/* KhetBook — UI polish layer (animations only, no functional changes)
   - Scroll-reveal for cards/sections
   - Animated number counters (hero stats / dashboard stat cards)
   - Button ripple effect
   - Smooth top-loading progress bar on navigation
   - Sidebar active-link indicator glow
   All of this is purely cosmetic and additive; it never touches
   existing data logic, forms, or API calls. */

(function () {
  /* ---------- 1. Page-load fade ---------- */
  document.documentElement.classList.add('js-ready');

  /* ---------- 2. Top loading bar on link clicks ---------- */
  const bar = document.createElement('div');
  bar.className = 'kb-loadbar';
  document.body.appendChild(bar);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#') || href.startsWith('http') || a.target === '_blank' || a.hasAttribute('onclick')) return;
    bar.classList.add('loading');
  });

  /* ---------- 3. Scroll-reveal ---------- */
  const revealSelectors = [
    '.feature-card', '.stat-card', '.card', '.pl-farm', '.service-card',
    '.benefit-item', '.testimonial-card', '.section-eyebrow', '.section-title',
    '.info-grid', '.form-card', '.report-box'
  ];
  const revealEls = document.querySelectorAll(revealSelectors.join(','));
  revealEls.forEach((el, i) => {
    el.classList.add('reveal-init');
    el.style.setProperty('--reveal-delay', ((i % 8) * 60) + 'ms');
  });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('reveal-in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('reveal-in'));
  }

  /* ---------- 4. Animated counters ---------- */
  function animateCount(el) {
    const raw = el.getAttribute('data-count') || el.textContent;
    const match = raw.match(/-?[\d,]+(\.\d+)?/);
    if (!match) return;
    const target = parseFloat(match[0].replace(/,/g, ''));
    if (isNaN(target)) return;
    const prefix = raw.slice(0, match.index);
    const suffix = raw.slice(match.index + match[0].length);
    const dur = 900;
    const start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(target * eased);
      el.textContent = prefix + val.toLocaleString('en-IN') + suffix;
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = prefix + target.toLocaleString('en-IN') + suffix;
    }
    requestAnimationFrame(step);
  }
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length && 'IntersectionObserver' in window) {
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { animateCount(e.target); cio.unobserve(e.target); }
      });
    }, { threshold: 0.4 });
    counters.forEach((c) => cio.observe(c));
  }

  /* ---------- 5. Button ripple ---------- */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn');
    if (!btn) return;
    const circle = document.createElement('span');
    const d = Math.max(btn.clientWidth, btn.clientHeight);
    const rect = btn.getBoundingClientRect();
    circle.className = 'kb-ripple';
    circle.style.width = circle.style.height = d + 'px';
    circle.style.left = (e.clientX - rect.left - d / 2) + 'px';
    circle.style.top = (e.clientY - rect.top - d / 2) + 'px';
    btn.appendChild(circle);
    setTimeout(() => circle.remove(), 650);
  });

  /* ---------- 6. Navbar shrink-on-scroll (landing pages) ---------- */
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('scrolled', window.scrollY > 12);
    }, { passive: true });
  }

  /* ---------- 7. Mobile sidebar toggle ---------- */
  const sidebar = document.querySelector('.sidebar');
  const topbar = document.querySelector('.topbar');
  if (sidebar && topbar && !document.querySelector('.kb-burger')) {
    const burger = document.createElement('button');
    burger.className = 'kb-burger';
    burger.setAttribute('aria-label', 'Toggle menu');
    burger.innerHTML = '<i class="fa-solid fa-bars"></i>';
    topbar.prepend(burger);
    burger.addEventListener('click', () => sidebar.classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (window.innerWidth <= 900 && sidebar.classList.contains('open') &&
          !sidebar.contains(e.target) && !burger.contains(e.target)) {
        sidebar.classList.remove('open');
      }
    });
  }
})();


/* KhetBook — Dashboard-only enhancements
   Renders charts, crop status, recent activity, weather (placeholder)
   and upcoming tasks using data already available from window.API.
   Does NOT modify api.js, script.js, or any backend call/route.
   Safe to include only on dashboard.html. */

(function () {
  const INR = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN');
  const monthName = (m) => ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m];

  function animateCounter(el, target, prefix = '', suffix = '') {
    const dur = 800, start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = prefix + Math.round(target * eased).toLocaleString('en-IN') + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  window.dbxAnimateCounter = animateCounter;

  /* ---------- Income vs Expense (last 6 months) + Monthly Profit ---------- */
  function renderMonthlyCharts(incomes, expenses) {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ y: d.getFullYear(), m: d.getMonth(), income: 0, expense: 0 });
    }
    const bucket = (dateStr, amount, key) => {
      if (!dateStr) return;
      const d = new Date(dateStr);
      const hit = months.find(mo => mo.y === d.getFullYear() && mo.m === d.getMonth());
      if (hit) hit[key] += Number(amount) || 0;
    };
    incomes.forEach(i => bucket(i.sold_on, i.total, 'income'));
    expenses.forEach(e => bucket(e.spent_on, e.amount, 'expense'));

    const maxVal = Math.max(1, ...months.map(mo => Math.max(mo.income, mo.expense)));
    const ieHost = document.getElementById('dbx-chart-ie');
    if (ieHost) {
      ieHost.innerHTML = months.map((mo, i) => `
        <div class="dbx-bar-col">
          <div class="dbx-bar-pair">
            <div class="dbx-bar income" style="height:${(mo.income/maxVal*100).toFixed(1)}%;animation-delay:${i*60}ms" title="Income: ${INR(mo.income)}"></div>
            <div class="dbx-bar expense" style="height:${(mo.expense/maxVal*100).toFixed(1)}%;animation-delay:${i*60+60}ms" title="Expense: ${INR(mo.expense)}"></div>
          </div>
          <div class="dbx-bar-label">${monthName(mo.m)}</div>
        </div>`).join('');
    }

    const maxProfit = Math.max(1, ...months.map(mo => Math.abs(mo.income - mo.expense)));
    const plHost = document.getElementById('dbx-chart-profit');
    if (plHost) {
      plHost.innerHTML = months.map((mo, i) => {
        const profit = mo.income - mo.expense;
        return `<div class="dbx-bar-col">
          <div class="dbx-bar-pair">
            <div class="dbx-bar profit" style="height:${(Math.abs(profit)/maxProfit*100).toFixed(1)}%;animation-delay:${i*70}ms;opacity:${profit<0?.55:1}" title="${monthName(mo.m)}: ${INR(profit)}"></div>
          </div>
          <div class="dbx-bar-label">${monthName(mo.m)}</div>
        </div>`;
      }).join('');
    }
  }

  /* ---------- Crop distribution donut ---------- */
  const DONUT_COLORS = ['#5A8A3C', '#E8C547', '#8B4513', '#27AE60', '#C0392B', '#7BAD55', '#C9A82B'];
  function renderCropDonut(crops) {
    const host = document.getElementById('dbx-donut-wrap');
    if (!host) return;
    if (!crops.length) {
      host.innerHTML = '<div class="dbx-chart-empty">No crops added yet. <a href="crops.html">Add your first crop →</a></div>';
      return;
    }
    const counts = {};
    crops.forEach(c => { counts[c.name] = (counts[c.name] || 0) + 1; });
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const total = crops.length;
    const r = 54, cx = 70, cy = 70, circumference = 2 * Math.PI * r;
    let offset = 0;
    const segs = entries.map(([name, count], i) => {
      const frac = count / total;
      const dash = frac * circumference;
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${DONUT_COLORS[i % DONUT_COLORS.length]}"
        stroke-width="18" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}"
        transform="rotate(-90 ${cx} ${cy})" stroke-linecap="butt">
        <animate attributeName="stroke-dashoffset" from="${circumference}" to="${-offset}" dur="0.8s" fill="freeze"/>
      </circle>`;
      offset += dash;
      return seg;
    }).join('');
    host.innerHTML = `
      <svg width="140" height="140" viewBox="0 0 140 140">
        ${segs}
        <text x="70" y="65" text-anchor="middle" class="dbx-donut-center-label">${total}</text>
        <text x="70" y="82" text-anchor="middle" style="font-size:10px;fill:var(--muted)">crops</text>
      </svg>
      <div class="dbx-donut-legend">
        ${entries.map(([name, count], i) => `
          <div class="dbx-donut-legend-row">
            <span class="dbx-dot" style="background:${DONUT_COLORS[i % DONUT_COLORS.length]}"></span>
            ${name} <strong>${count}</strong>
          </div>`).join('')}
      </div>`;
  }

  /* ---------- Crop status cards with progress ---------- */
  function renderCropStatus(crops) {
    const host = document.getElementById('dbx-crop-status');
    if (!host) return;
    if (!crops.length) {
      host.innerHTML = '<div class="dbx-chart-empty">No crops yet. <a href="crops.html">Add a crop</a> to see growth progress here.</div>';
      return;
    }
    const today = new Date();
    host.innerHTML = crops.slice(0, 6).map(c => {
      let pct = 10;
      if (c.planted_on && c.harvest_on) {
        const p = new Date(c.planted_on), h = new Date(c.harvest_on);
        const totalDays = (h - p) / 86400000;
        const doneDays = (today - p) / 86400000;
        pct = totalDays > 0 ? Math.min(100, Math.max(2, Math.round((doneDays / totalDays) * 100))) : 50;
      } else if (String(c.status).toLowerCase().includes('harvest')) pct = 100;
      const statusColor = pct >= 100 ? 'var(--gold-dk)' : 'var(--leaf)';
      return `
        <div class="dbx-crop-card">
          <div class="dbx-crop-top">
            <div class="dbx-crop-name"><i class="fa-solid fa-seedling"></i> ${c.name}</div>
            <span class="tag tag-green">${c.status || 'Growing'}</span>
          </div>
          <div class="dbx-crop-meta">${c.area_acres ? c.area_acres + ' acres · ' : ''}${c.planted_on ? 'Planted ' + new Date(c.planted_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'No planting date'}</div>
          <div class="dbx-progress-track"><div class="dbx-progress-fill" style="width:${pct}%;background:${pct>=100?'linear-gradient(90deg,var(--gold),var(--gold-dk))':''}"></div></div>
          <div class="dbx-progress-pct">${pct}% to harvest</div>
        </div>`;
    }).join('');
  }

  /* ---------- Recent activity ---------- */
  function renderActivity(crops, expenses, incomes) {
    const host = document.getElementById('dbx-activity');
    if (!host) return;
    const items = [
      ...crops.map(c => ({ type: 'crop', date: c.planted_on || c.created_at, text: `Crop <strong>${c.name}</strong> added` })),
      ...expenses.map(e => ({ type: 'expense', date: e.spent_on, text: `Expense of <strong>${INR(e.amount)}</strong> logged${e.category ? ' — ' + e.category : ''}` })),
      ...incomes.map(i => ({ type: 'income', date: i.sold_on, text: `Sold ${i.crop || 'produce'} for <strong>${INR(i.total)}</strong>` })),
    ].filter(x => x.date).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);

    if (!items.length) { host.innerHTML = '<div class="dbx-chart-empty">No activity yet.</div>'; return; }

    const icons = { crop: 'fa-seedling', expense: 'fa-arrow-trend-down', income: 'fa-arrow-trend-up' };
    host.innerHTML = items.map((it, i) => `
      <div class="dbx-activity-item" style="animation-delay:${i * 50}ms">
        <div class="dbx-activity-icon ${it.type}"><i class="fa-solid ${icons[it.type]}"></i></div>
        <div>
          <div class="dbx-activity-text">${it.text}</div>
          <div class="dbx-activity-time">${new Date(it.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        </div>
      </div>`).join('');
  }

  /* ---------- Upcoming tasks (derived from crop harvest dates) ---------- */
  function renderTasks(crops) {
    const host = document.getElementById('dbx-tasks');
    if (!host) return;
    const today = new Date();
    const upcoming = crops
      .filter(c => c.harvest_on && new Date(c.harvest_on) >= today)
      .map(c => ({ title: `Harvest ${c.name}`, date: c.harvest_on }))
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 5);

    // Always show a couple of general reminders alongside real harvest dates
    const generic = [
      { title: 'Review this week\'s irrigation schedule', date: null, badge: 'mid' },
      { title: 'Check fertilizer stock before next application', date: null, badge: 'low' },
    ];

    const rows = [
      ...upcoming.map(t => {
        const days = Math.ceil((new Date(t.date) - today) / 86400000);
        const badge = days <= 7 ? 'high' : days <= 21 ? 'mid' : 'low';
        return { title: t.title, sub: new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ` · ${days} day${days === 1 ? '' : 's'} left`, badge };
      }),
      ...(upcoming.length < 3 ? generic.slice(0, 3 - upcoming.length).map(g => ({ title: g.title, sub: 'Recurring reminder', badge: g.badge })) : []),
    ];

    if (!rows.length) { host.innerHTML = '<div class="dbx-chart-empty">No upcoming tasks. Add harvest dates from the Harvest page.</div>'; return; }

    host.innerHTML = rows.map(t => `
      <div class="dbx-task">
        <span class="dbx-task-check"></span>
        <div class="dbx-task-body">
          <div class="dbx-task-title">${t.title}</div>
          <div class="dbx-task-date">${t.sub}</div>
        </div>
        <span class="dbx-task-badge ${t.badge}">${t.badge === 'high' ? 'Urgent' : t.badge === 'mid' ? 'Soon' : 'Later'}</span>
      </div>`).join('');
  }

  /* ---------- Weather widget ----------
     Real weather via api/weather.php (Open-Meteo, no key needed; cached in
     weather_log). Reads the farm directly via API.farms() rather than
     the #active-farm <select> to avoid a race with mountFarmSwitcher()
     populating it. Falls back to a clearly-labelled placeholder if no
     API key is configured yet, or the lookup fails for any reason —
     the rest of the dashboard is unaffected either way. */
  const CONDITION_ICON = {
    clear: 'fa-sun', cloud: 'fa-cloud', rain: 'fa-cloud-rain', drizzle: 'fa-cloud-rain',
    thunderstorm: 'fa-cloud-bolt', snow: 'fa-snowflake', mist: 'fa-smog', haze: 'fa-smog', fog: 'fa-smog',
  };
  function iconForCondition(desc) {
    const key = Object.keys(CONDITION_ICON).find(k => (desc || '').toLowerCase().includes(k));
    return CONDITION_ICON[key] || 'fa-cloud-sun';
  }

  function renderWeatherPlaceholder(host, note) {
    const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const today = days[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
    host.innerHTML = `
      <div class="dbx-weather-top">
        <div>
          <div class="dbx-weather-loc"><i class="fa-solid fa-location-dot"></i> Your Farm Area · ${today}</div>
          <div class="dbx-weather-temp display">29°C</div>
          <div class="dbx-weather-desc">Partly Cloudy · Feels like 31°C</div>
        </div>
        <div class="dbx-weather-icon"><i class="fa-solid fa-cloud-sun"></i></div>
      </div>
      <div class="dbx-weather-grid">
        <div class="dbx-weather-stat"><i class="fa-solid fa-droplet"></i><span>62%</span><small>Humidity</small></div>
        <div class="dbx-weather-stat"><i class="fa-solid fa-wind"></i><span>11 km/h</span><small>Wind</small></div>
        <div class="dbx-weather-stat"><i class="fa-solid fa-cloud-rain"></i><span>20%</span><small>Rain Chance</small></div>
      </div>
      <div class="dbx-weather-note">${note || 'Placeholder data — connect a live weather API for real forecasts.'}</div>`;
  }

  async function renderWeather() {
    const host = document.getElementById('dbx-weather');
    if (!host) return;
    try {
      const { farms } = await API.farms();
      const savedId = localStorage.getItem('active_farm_id');
      const farm = (savedId && farms.find(f => String(f.id) === savedId)) || farms[0];
      if (!farm) { renderWeatherPlaceholder(host, 'Add a farm to see its local weather here.'); return; }

      const res = await API.weather(farm.id);
      if (res.error || !res.weather) {
        renderWeatherPlaceholder(host, res.error || 'Could not load live weather for this farm right now.');
        return;
      }

      const w = res.weather;
      const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
      const today = days[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
      const icon = iconForCondition(w.condition);
      host.innerHTML = `
        <div class="dbx-weather-top">
          <div>
            <div class="dbx-weather-loc"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(farm.farm_name)} · ${today}</div>
            <div class="dbx-weather-temp display">${Math.round(w.temp)}°C</div>
            <div class="dbx-weather-desc">${escapeHtml((w.condition || '').replace(/\b\w/g, c => c.toUpperCase()))}</div>
          </div>
          <div class="dbx-weather-icon"><i class="fa-solid ${icon}"></i></div>
        </div>
        <div class="dbx-weather-grid">
          <div class="dbx-weather-stat"><i class="fa-solid fa-droplet"></i><span>${w.humidity ?? '—'}%</span><small>Humidity</small></div>
          <div class="dbx-weather-stat"><i class="fa-solid fa-wind"></i><span>${w.wind ?? '—'} km/h</span><small>Wind</small></div>
          <div class="dbx-weather-stat"><i class="fa-solid fa-cloud-rain"></i><span>${w.rainfall ?? 0} mm</span><small>Rain (now)</small></div>
        </div>
        <div class="dbx-weather-note">${res.cached ? "Today's cached reading" : 'Live from ' + (res.source || 'weather service')} · updates once per day per farm.</div>`;
    } catch (e) {
      renderWeatherPlaceholder(host);
    }
  }

  /* ---------- Low stock warnings (Inventory module) ---------- */
  async function renderLowStock() {
    const host = document.getElementById('dbx-lowstock-list');
    if (!host) return;
    try {
      const { inventory } = await API.lowStockInventory();
      if (!inventory.length) {
        host.innerHTML = '<div style="color:var(--muted)">All stock levels look healthy. <a href="inventory.html" style="color:var(--forest);font-weight:600">Manage inventory →</a></div>';
        return;
      }
      host.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:12px">` +
        inventory.slice(0, 6).map(i => `
          <div style="display:flex;align-items:center;gap:10px;background:rgba(192,57,43,.06);border:1px solid rgba(192,57,43,.2);border-radius:10px;padding:10px 14px">
            <i class="fa-solid fa-triangle-exclamation" style="color:var(--danger)"></i>
            <div>
              <div style="font-weight:600;font-size:.85rem">${i.item_name}</div>
              <div style="font-size:.75rem;color:var(--muted)">${(+i.quantity)} ${i.unit} left · ${i.farm_name}</div>
            </div>
          </div>`).join('') + `</div>`;
    } catch (e) {
      // Inventory module not migrated yet — hide the card quietly instead of showing an error.
      const card = document.getElementById('dbx-lowstock-card');
      if (card) card.style.display = 'none';
    }
  }

  /* ---------- Ready to Harvest (Crop automation) ----------
     Crops whose status was auto-promoted to 'Ready to Harvest' by
     api/crops.php's GET handler (planted_on + crop_reference average
     duration has passed). Reuses the plain API.crops() call — no new
     endpoint needed, since that auto-update already runs server-side
     on every crops fetch. */
  async function renderReadyToHarvest() {
    const host = document.getElementById('dbx-readyharvest-list');
    if (!host) return;
    try {
      const { crops } = await API.crops();
      const ready = crops.filter(c => c.status === 'Ready to Harvest');
      if (!ready.length) {
        host.innerHTML = '<div style="color:var(--muted)">No crops ready yet. <a href="crops.html" style="color:var(--forest);font-weight:600">View all crops →</a></div>';
        return;
      }
      host.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:12px">` +
        ready.slice(0, 6).map(c => `
          <div style="display:flex;align-items:center;gap:10px;background:rgba(232,197,71,.1);border:1px solid rgba(201,168,43,.3);border-radius:10px;padding:10px 14px">
            <i class="fa-solid fa-wheat-awn" style="color:var(--gold-dk)"></i>
            <div>
              <div style="font-weight:600;font-size:.85rem">${escapeHtml(c.name)}</div>
              <div style="font-size:.75rem;color:var(--muted)">Planted ${formatShortDate(c.planted_on)}</div>
            </div>
          </div>`).join('') + `</div>`;
    } catch (e) {
      const card = document.getElementById('dbx-readyharvest-card');
      if (card) card.style.display = 'none';
    }
  }

  /* ---------- Init: wait for the page's own data fetch, then decorate ---------- */
  async function initDashboardExtras() {
    // Only on the dashboard page — never on index/other pages, where
    // these data calls would just fail with 401 for a logged-out visitor.
    if (!document.getElementById('dbx-crop-status')) return;
    renderWeather();
    renderLowStock();
    renderReadyToHarvest();
    try {
      const [{ crops }, { expenses }, { incomes }] = await Promise.all([
        API.crops(), API.expenses(), API.incomes(),
      ]);
      renderMonthlyCharts(incomes, expenses);
      renderCropDonut(crops);
      renderCropStatus(crops);
      renderActivity(crops, expenses, incomes);
      renderTasks(crops);
    } catch (e) {
      ['dbx-chart-ie','dbx-chart-profit','dbx-crop-status','dbx-activity','dbx-tasks'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '<div class="dbx-chart-empty">Could not load data.</div>';
      });
      const donut = document.getElementById('dbx-donut-wrap');
      if (donut) donut.innerHTML = '<div class="dbx-chart-empty">Could not load data.</div>';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDashboardExtras);
  } else {
    initDashboardExtras();
  }
})();


/* KhetBook — Crop Management page-only enhancements
   Adds client-side search/filter, hero stats, and an empty-state
   illustration on top of the existing crop list. Does NOT touch
   api.js or script.js, and does not change any API call, field,
   or the saveCrop()/deleteCrop() logic already wired in crops.html. */

(function () {
  window.__cropsCache = [];

  const EMPTY_SVG = `
    <svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="100" cy="140" rx="70" ry="10" fill="#EFE9D8"/>
      <path d="M60 130 C60 90 75 60 100 55 C125 60 140 90 140 130 Z" fill="#E6F4DA" stroke="#5A8A3C" stroke-width="2"/>
      <path d="M100 130 L100 60" stroke="#5A8A3C" stroke-width="3" stroke-linecap="round"/>
      <path d="M100 90 C112 82 122 84 128 78" stroke="#5A8A3C" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M100 105 C88 97 78 99 72 93" stroke="#5A8A3C" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="100" cy="55" r="9" fill="#E8C547" stroke="#C9A82B" stroke-width="2"/>
      <path d="M40 128 Q45 108 60 108" stroke="#C9A82B" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>
      <path d="M160 128 Q155 108 140 108" stroke="#C9A82B" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>
    </svg>`;

  function renderHeroStats(crops) {
    const host = document.getElementById('crop-hero-stats');
    if (!host) return;
    const total = crops.length;
    const growing = crops.filter(c => (c.status || 'Growing') === 'Growing').length;
    const harvesting = crops.filter(c => c.status === 'Harvesting').length;
    const sold = crops.filter(c => c.status === 'Sold').length;
    host.innerHTML = `
      <div class="crop-hero-stat"><b>${total}</b><span>Total</span></div>
      <div class="crop-hero-stat"><b>${growing}</b><span>Growing</span></div>
      <div class="crop-hero-stat"><b>${harvesting}</b><span>Harvesting</span></div>
      <div class="crop-hero-stat"><b>${sold}</b><span>Sold</span></div>`;
  }

  function applyFilters() {
    const q = (document.getElementById('crop-search-input')?.value || '').trim().toLowerCase();
    const status = document.getElementById('crop-status-filter')?.value || '';
    const filtered = window.__cropsCache.filter(c => {
      const matchesQ = !q || (c.name || '').toLowerCase().includes(q);
      const matchesStatus = !status || (c.status || 'Growing') === status;
      return matchesQ && matchesStatus;
    });
    if (typeof window.renderCropRows === 'function') window.renderCropRows(filtered);
  }
  window.applyCropFilters = applyFilters;

  document.addEventListener('DOMContentLoaded', () => {
    const searchEl = document.getElementById('crop-search-input');
    const filterEl = document.getElementById('crop-status-filter');
    if (searchEl) searchEl.addEventListener('input', applyFilters);
    if (filterEl) filterEl.addEventListener('change', applyFilters);
  });

  window.__cropsRenderHeroStats = renderHeroStats;
  window.__cropsEmptySVG = EMPTY_SVG;
})();


/* KhetBook — Harvest Management page logic.
   Uses ONLY existing API methods (API.crops, API.addIncome, API.incomes)
   plus the new, additive API.updateCropHarvest() (PUT api/crops.php)
   which was added purely to support this page. No other route,
   table, or page behavior is touched. */

(function () {
/* ── Market prices for the Harvest page's sidebar card ──
   Pulls real, live prices from the same market_prices table the Admin
   Panel manages (api/market.php) — same data source as the full Market
   page. Shows the top few crops by best (highest) admin-set price so
   what a farmer sees here always matches what admin has entered. */
function marketPerKg(m) {
  const perQuintal = /quintal/i.test(m.unit || '');
  return perQuintal ? Number(m.avg_price) / 100 : Number(m.avg_price);
}

async function renderMarketPrices() {
  const host = document.getElementById('market-list');
  if (!host) return;
  host.innerHTML = '<div style="padding:14px;color:var(--muted);font-size:.85rem">Loading market prices…</div>';
  let prices;
  try {
    const { market_prices } = await API.marketPrices({ active_only: 1 });
    // One row per crop — its best (highest) currently-active price.
    const byCrop = {};
    (market_prices || []).forEach(m => {
      const p = marketPerKg(m);
      if (!byCrop[m.crop_name] || p > byCrop[m.crop_name].price) byCrop[m.crop_name] = { crop: m.crop_name, price: p };
    });
    prices = Object.values(byCrop).slice(0, 6);
  } catch (e) {
    host.innerHTML = '<div style="padding:14px;color:var(--muted);font-size:.85rem">Could not load market prices.</div>';
    return;
  }
  if (!prices.length) {
    host.innerHTML = '<div style="padding:14px;color:var(--muted);font-size:.85rem">No market prices yet — added by KhetBook admin.</div>';
    return;
  }
  host.innerHTML = prices.map(m => `
    <div class="market-row">
      <div class="market-crop">
        <span class="market-crop-icon"><i class="fa-solid fa-seedling"></i></span>
        ${escapeHtml(m.crop)}
      </div>
      <div class="market-price">
        <div>₹${m.price.toFixed(2)}/kg</div>
        <button type="button" class="market-use-btn" onclick="useMarketPrice(${m.price})">Use Price</button>
      </div>
    </div>`).join('');
}
window.useMarketPrice = function (price) {
  const el = document.getElementById('sell-price');
  if (el) { el.value = price.toFixed(2); recalcTotal(); toast('Market price applied'); }
};

/* ── Auto-calculate Total Amount ── */
function recalcTotal() {
  const qty = parseFloat(document.getElementById('sell-qty')?.value) || 0;
  const price = parseFloat(document.getElementById('sell-price')?.value) || 0;
  const total = qty * price;
  const totalEl = document.getElementById('sell-total');
  if (totalEl) totalEl.value = total ? total.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '0';
}
window.recalcTotal = recalcTotal;

/* ── Populate "Select Crop" dropdown with only planted/growing crops ── */
async function loadHarvestableCrops() {
  const sel = document.getElementById('harvest-crop-select');
  if (!sel) return;
  const farmId = Number(document.getElementById('active-farm')?.value) || 0;
  try {
    const { crops } = await API.crops(farmId);
    window.__harvestCropsCache = crops;
    const eligible = crops.filter(c => (c.status || 'Growing') !== 'Sold');
    sel.innerHTML = eligible.length
      ? '<option value="">Select a crop…</option>' + eligible.map(c =>
          `<option value="${c.id}" data-name="${escapeHtml(c.name)}">${escapeHtml(c.name)} — ${c.status || 'Growing'}</option>`).join('')
      : '<option value="">No planted crops available</option>';
    populateSellCropSelect(crops);
  } catch (e) { toast(e.message, 'err'); }
}

function populateSellCropSelect(crops) {
  const sel = document.getElementById('sell-crop-select');
  if (!sel) return;
  const harvested = crops.filter(c => c.status === 'Harvesting' || c.status === 'Sold' || Number(c.harvest_quantity) > 0);
  const pool = harvested.length ? harvested : crops;
  sel.innerHTML = pool.length
    ? '<option value="">Select a crop…</option>' + pool.map(c =>
        `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('')
    : '<option value="">No crops available</option>';
}


/* ── Save Harvest Details (Section 1) ── */
async function saveHarvestDetails() {
  const cropId = Number(document.getElementById('harvest-crop-select')?.value) || 0;
  const harvestDate = document.getElementById('harvest-date')?.value;
  const qty = document.getElementById('harvest-qty')?.value;
  if (!cropId) return toast('Select a crop', 'err');
  if (!harvestDate) return toast('Enter harvest date', 'err');
  if (!qty || Number(qty) <= 0) return toast('Enter harvest quantity', 'err');
  try {
    // add_quantity ADDS to what was already harvested for this crop
    const r = await API.updateCropHarvest({ id: cropId, harvest_on: harvestDate, add_quantity: Number(qty), status: 'Harvesting' });
    const cropName = document.getElementById('harvest-crop-select')?.selectedOptions?.[0]?.dataset?.name;
    toast(`Harvest saved: +${Number(qty)} kg — total harvested ${Number(r.harvest_quantity).toLocaleString('en-IN')} kg (kept as unsold stock in Inventory). Click Sell on its row below when you sell.`);
    document.getElementById('harvest-qty').value = '';
    await loadHarvestableCrops();
    await loadHarvestHistory();

    /* ── Auto Income Prompt (crop automation) ──
       Right after a harvest is logged, farmers commonly forget to
       come back later and record the sale (which is what actually
       creates the Income entry). Nudge them straight to it: pre-fill
       the crop in the sale dropdown and smooth-scroll the "Record a
       Sale" card into view, so logging income is a 10-second next
       step instead of a separate visit to this page later. */
    const sellSel = document.getElementById('sell-crop-select');
    if (cropName && sellSel) {
      sellSel.value = cropName;
      // show the new row in the "Recent Harvest & Sales" table (Sold Qty / Price blank until sold)
      const hist = document.getElementById('harvest-history-body');
      if (hist) setTimeout(() => hist.closest('.hvx-card').scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
    }
  } catch (e) { toast(e.message, 'err'); }
}
window.saveHarvestDetails = saveHarvestDetails;

/* ── Record a sale (shared by the "Record a Sale" card and the Sell button on each harvest row) ──
   A sale never creates a second row: the harvest row of that crop simply fills in
   Sold Qty / Price / Total (and becomes "Sold" once everything is sold). */
async function recordSale(farmId, crop, sellDate, qty, price) {
  if (!farmId) throw new Error('Select a farm first');
  if (!crop) throw new Error('Select a crop');
  if (!sellDate) throw new Error('Enter selling date');
  if (!qty || !price) throw new Error('Enter quantity sold and price per kg');
  // You can't sell more than you harvested: check what's still left.
  const cs0 = window.__harvestCropsCache || [];
  const cropRows = cs0.filter(c => c.name === crop && (!farmId || c.farm_id == farmId));
  const harvested = cropRows.reduce((n, c) => n + (Number(c.harvest_quantity) || 0), 0);
  if (harvested > 0) {
    const { incomes: inc0 } = await API.incomes(farmId);
    const already = inc0.filter(i => i.crop === crop).reduce((n, i) => n + (Number(i.quantity) || 0), 0);
    const left = harvested - already;
    if (qty > left) throw new Error(`Only ${Math.max(0, left).toLocaleString('en-IN')} kg of ${crop} left to sell (harvested ${harvested.toLocaleString('en-IN')} kg, already sold ${already.toLocaleString('en-IN')} kg)`);
  }
  await API.addIncome({ farm_id: farmId, crop, quantity: qty, unit_price: price, total: qty * price, sold_on: sellDate });
  // Mark the crop "Sold" only once EVERYTHING harvested has been sold (partial sale stays "Harvesting").
  const match = cropRows.find(c => c.status !== 'Sold' && Number(c.harvest_quantity) > 0)
             || cropRows.find(c => c.status !== 'Sold');
  if (match) {
    try {
      const { incomes } = await API.incomes(farmId);
      const soldTotal = incomes.filter(i => i.crop === crop).reduce((n, i) => n + (Number(i.quantity) || 0), 0);
      if (soldTotal >= Number(match.harvest_quantity || 0) && Number(match.harvest_quantity) > 0)
        await API.updateCropHarvest({ id: match.id, status: 'Sold' });
    } catch {}
  }
  toast('Sale saved — harvest row updated');
  await loadHarvestableCrops();
  await loadHarvestHistory();
}

/* ── Save Selling Details (Record a Sale card) ── */
async function saveSellingDetails() {
  const farmId = Number(document.getElementById('active-farm')?.value) || 0;
  try {
    await recordSale(farmId,
      document.getElementById('sell-crop-select')?.value,
      document.getElementById('sell-date')?.value,
      parseFloat(document.getElementById('sell-qty')?.value) || 0,
      parseFloat(document.getElementById('sell-price')?.value) || 0);
    ['sell-qty', 'sell-price'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    recalcTotal();
    scrollToTop();
  } catch (e) { toast(e.message, 'err'); }
}
window.saveSellingDetails = saveSellingDetails;

/* ── "Sell" button on a harvest row: small popup, saves into that same row ── */
window.sellFromRow = function (cropId) {
  const c = (window.__harvestCropsCache || []).find(x => x.id == cropId); if (!c) return;
  const left = Number(c.__left) || 0;
  if (left <= 0) return toast('Nothing left to sell for this crop', 'err');
  kbEdit({
    title: `Sell — ${c.name} (${left.toLocaleString('en-IN')} kg left)`,
    values: { sold_on: new Date().toISOString().slice(0, 10), qty: left, price: '', total: 0 },
    fields: [
      { k: 'sold_on', l: 'Selling Date', t: 'date' },
      { k: 'qty', l: 'Quantity Sold (kg)', t: 'number' },
      { k: 'price', l: 'Selling Price (₹/kg)', t: 'number' },
      { k: 'total', l: 'Total Amount (₹)', t: 'number', ro: true },
    ],
    onOpen: (ov) => {
      const q = ov.querySelector('#kbe-qty'), p = ov.querySelector('#kbe-price'), t = ov.querySelector('#kbe-total');
      const calc = () => { t.value = ((parseFloat(q.value) || 0) * (parseFloat(p.value) || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 }); };
      q.addEventListener('input', calc); p.addEventListener('input', calc); calc();
    },
    onSave: (b) => recordSale(Number(c.farm_id), c.name, b.sold_on, parseFloat(b.qty) || 0, parseFloat(b.price) || 0),
  });
};

/* ── Recent Harvest & Sales history table ── */
async function loadHarvestHistory() {
  const tb = document.getElementById('harvest-history-body');
  if (!tb) return;
  const farmId = Number(document.getElementById('active-farm')?.value) || 0;
  try {
    const [{ crops }, { incomes }] = await Promise.all([API.crops(farmId), API.incomes(farmId)]);
    const harvested = crops.filter(c => Number(c.harvest_quantity) > 0);
    const rows = harvested.map(c => {
      // add up ALL sales of this crop on THIS farm — they all land in this one row
      const sales = incomes.filter(i => i.crop === c.name && i.farm_id == c.farm_id);
      const soldQty = sales.reduce((n, i) => n + (Number(i.quantity) || 0), 0);
      const total   = sales.reduce((n, i) => n + (Number(i.total) || 0), 0);
      c.__left = Math.max(0, (Number(c.harvest_quantity) || 0) - soldQty);
      return {
        id: c.id, farm: c.farm_name,
        crop: c.name,
        harvestDate: c.harvest_on,
        harvestQty: c.harvest_quantity,
        soldQty: sales.length ? soldQty : null,
        price: sales.length && soldQty ? total / soldQty : null,
        total: sales.length ? total : null,
        left: c.__left,
        status: c.status,
      };
    }).sort((a, b) => new Date(b.harvestDate || 0) - new Date(a.harvestDate || 0));
    window.__harvestCropsCache = crops;

    if (!rows.length) {
      tb.innerHTML = `<tr><td colspan="9" style="padding:0">
        <div class="hvx-empty"><i class="fa-solid fa-wheat-awn"></i>No harvest records yet. Save your first harvest above.</div>
      </td></tr>`;
      return;
    }
    tb.innerHTML = rows.map((r, i) => `
      <tr style="animation-delay:${Math.min(i, 12) * 40}ms">
        <td><div class="hvx-crop-cell"><span class="hvx-crop-icon"><i class="fa-solid fa-seedling"></i></span><strong>${escapeHtml(r.crop)}</strong></div></td>
        <td><span class="tag tag-green"><i class="fa-solid fa-tractor"></i> ${escapeHtml(r.farm || '—')}</span></td>
        <td>${formatShortDate(r.harvestDate)}</td>
        <td>${(+r.harvestQty || 0).toLocaleString('en-IN')} kg</td>
        <td>${r.soldQty ? (+r.soldQty).toLocaleString('en-IN') + ' kg' : '—'}</td>
        <td>${r.price ? '₹' + (+r.price).toFixed(2) : '—'}</td>
        <td>${r.total ? '₹' + (+r.total).toLocaleString('en-IN') : '—'}</td>
        <td><span class="tag ${r.status === 'Sold' ? 'tag-blue' : 'tag-gold'}">${escapeHtml(r.status)}</span></td>
        <td>${r.left > 0
          ? `<button class="btn btn-sm btn-primary" onclick="sellFromRow(${r.id})"><i class="fa-solid fa-hand-holding-dollar"></i> Sell</button>`
          : '<span style="color:var(--muted)">—</span>'}</td>
      </tr>`).join('');
  } catch (e) { toast(e.message, 'err'); }
}

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  renderMarketPrices();
  ['sell-qty', 'sell-price'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', recalcTotal);
  });
});
window.__harvestInit = async function () {
  await loadHarvestableCrops();
  await loadHarvestHistory();
};
})();


/* KhetBook — Expense Management page-only enhancements.
   Adds category icons, stat summary, client-side search/filter,
   category quick-pick chips, and an empty-state illustration on
   top of the existing expense list. Does NOT touch api.js or
   script.js, and does not change saveExpense()/API.deleteExpense()
   logic already wired for this page. */

(function () {
  window.__expensesCache = [];

  const CAT_ICON = {
    Seed: 'fa-seedling', Fertilizer: 'fa-flask', Pesticide: 'fa-spray-can',
    Labor: 'fa-people-carrying-box', Irrigation: 'fa-droplet', Transport: 'fa-truck',
    Equipment: 'fa-tractor', Other: 'fa-ellipsis',
  };
  const CAT_TAG = {
    Seed: 'tag-green', Fertilizer: 'tag-gold', Pesticide: 'tag-red',
    Labor: 'tag-blue', Irrigation: 'tag-green', Transport: 'tag-blue',
    Equipment: 'tag-gold', Other: 'tag-blue',
  };
  window.__expenseCatIcon = (cat) => CAT_ICON[cat] || 'fa-receipt';
  window.__expenseCatTag  = (cat) => CAT_TAG[cat] || 'tag-blue';

  const EMPTY_SVG = `
    <svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="100" cy="140" rx="70" ry="10" fill="#EFE9D8"/>
      <rect x="65" y="55" width="70" height="80" rx="8" fill="#FDF3C5" stroke="#C9A82B" stroke-width="2"/>
      <path d="M75 55 L75 45 Q75 38 82 38 L118 38 Q125 38 125 45 L125 55" fill="none" stroke="#C9A82B" stroke-width="3"/>
      <line x1="78" y1="75" x2="122" y2="75" stroke="#C9A82B" stroke-width="2" opacity=".6"/>
      <line x1="78" y1="88" x2="122" y2="88" stroke="#C9A82B" stroke-width="2" opacity=".6"/>
      <line x1="78" y1="101" x2="105" y2="101" stroke="#C9A82B" stroke-width="2" opacity=".6"/>
      <circle cx="140" cy="115" r="20" fill="#E6F4DA" stroke="#5A8A3C" stroke-width="2"/>
      <path d="M132 115 h16 M140 107 v16" stroke="#5A8A3C" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  window.__expenseEmptySVG = EMPTY_SVG;

  function renderStats(expenses) {
    const host = document.getElementById('expense-stats');
    if (!host) return;
    const total = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const now = new Date();
    const thisMonth = expenses.filter(e => {
      const d = new Date(e.spent_on);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const byCategory = {};
    expenses.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + (Number(e.amount) || 0); });
    const top = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];

    host.innerHTML = `
      <div class="stat-card count">
        <div class="stat-icon"><i class="fa-solid fa-receipt"></i></div>
        <div class="stat-label">Total Records</div>
        <div class="stat-value display">${expenses.length}</div>
        <div class="stat-sub">All logged expenses</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon"><i class="fa-solid fa-arrow-trend-down"></i></div>
        <div class="stat-label">Total Spent</div>
        <div class="stat-value display">₹${total.toLocaleString('en-IN')}</div>
        <div class="stat-sub">Lifetime · this farm</div>
      </div>
      <div class="stat-card month">
        <div class="stat-icon"><i class="fa-solid fa-calendar-days"></i></div>
        <div class="stat-label">This Month</div>
        <div class="stat-value display">₹${thisMonth.toLocaleString('en-IN')}</div>
        <div class="stat-sub">${now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div>
      </div>
      <div class="stat-card top">
        <div class="stat-icon"><i class="fa-solid fa-tags"></i></div>
        <div class="stat-label">Top Category</div>
        <div class="stat-value display" style="font-size:1.15rem">${top ? top[0] : '—'}</div>
        <div class="stat-sub">${top ? '₹' + top[1].toLocaleString('en-IN') + ' spent' : 'No data yet'}</div>
      </div>`;
  }
  window.__expensesRenderStats = renderStats;

  function applyFilters() {
    const q = (document.getElementById('expense-search-input')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('expense-category-filter')?.value || '';
    const filtered = window.__expensesCache.filter(e => {
      const matchesQ = !q || (e.description || '').toLowerCase().includes(q) || (e.crop || '').toLowerCase().includes(q) || (e.farm_name || '').toLowerCase().includes(q);
      const matchesCat = !cat || e.category === cat;
      return matchesQ && matchesCat;
    });
    if (typeof window.renderExpenseRows === 'function') window.renderExpenseRows(filtered);
  }
  window.applyExpenseFilters = applyFilters;

  /* Category quick-pick chips inside the Add Expense form */
  function wireCatChips() {
    const row = document.getElementById('expense-cat-chips');
    const select = document.getElementById('expense-category');
    if (!row || !select) return;
    row.querySelectorAll('.cat-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        select.value = chip.dataset.cat;
        row.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
      });
    });
    select.addEventListener('change', () => {
      row.querySelectorAll('.cat-chip').forEach(c => c.classList.toggle('active', c.dataset.cat === select.value));
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const searchEl = document.getElementById('expense-search-input');
    const filterEl = document.getElementById('expense-category-filter');
    if (searchEl) searchEl.addEventListener('input', applyFilters);
    if (filterEl) filterEl.addEventListener('change', applyFilters);
    wireCatChips();
  });
})();


/* KhetBook — Market module (client page).
   Uses only api/market.php (GET), the new endpoint added for this
   module. Does not touch any other API, table, or page. */

(function () {
window.__marketCache = [];

function marketEmptySVG() {
  return `<i class="fa-solid fa-basket-shopping"></i>`;
}

function fmtMoney(n) { return '₹' + (+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }

function renderMarketCards(rows) {
  const grid = document.getElementById('market-grid');
  if (!grid) return;
  if (!rows.length) {
    grid.innerHTML = `<div class="market-empty">${marketEmptySVG()}<div class="market-empty-title">No prices found</div><div class="market-empty-sub">Try a different crop, market or state filter.</div></div>`;
    return;
  }
  grid.innerHTML = rows.map((r, i) => `
    <div class="market-card" style="animation-delay:${Math.min(i, 14) * 40}ms">
      <img class="market-card-img" src="${r.image_url || 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=400&q=60'}" alt="${escapeHtml(r.crop_name)}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=400&q=60'"/>
      <div class="market-card-body">
        <div class="market-card-top">
          <span class="market-card-crop">${escapeHtml(r.crop_name)}</span>
          <span class="tag tag-green">${escapeHtml(r.state)}</span>
        </div>
        <div class="market-card-loc"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(r.market_name)}</div>
        <div class="market-price-row">
          <div class="market-price-block"><div class="market-price-label">Min</div><div class="market-price-val">${fmtMoney(r.min_price)}</div></div>
          <div class="market-price-block avg"><div class="market-price-label">Avg</div><div class="market-price-val">${fmtMoney(r.avg_price)}</div></div>
          <div class="market-price-block"><div class="market-price-label">Max</div><div class="market-price-val">${fmtMoney(r.max_price)}</div></div>
        </div>
        <div class="market-card-unit">${escapeHtml(r.unit)}</div>
        <div class="market-card-updated">Updated ${formatShortDate(r.updated_at)}</div>
      </div>
    </div>`).join('');
}

function renderMarketTable(rows) {
  const tb = document.getElementById('market-table-body');
  if (!tb) return;
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="7" style="padding:0"><div class="market-empty">${marketEmptySVG()}<div class="market-empty-title">No prices found</div><div class="market-empty-sub">Try a different crop, market or state filter.</div></div></td></tr>`;
    return;
  }
  tb.innerHTML = rows.map((r, i) => `
    <tr style="animation-delay:${Math.min(i, 14) * 40}ms">
      <td><div class="market-crop-cell"><img class="market-crop-thumb" src="${r.image_url || ''}" onerror="this.style.display='none'"/><strong>${escapeHtml(r.crop_name)}</strong></div></td>
      <td>${escapeHtml(r.market_name)}</td>
      <td>${escapeHtml(r.state)}</td>
      <td>${fmtMoney(r.min_price)}</td>
      <td>${fmtMoney(r.max_price)}</td>
      <td style="color:var(--success);font-weight:700">${fmtMoney(r.avg_price)}</td>
      <td>${escapeHtml(r.unit)}</td>
    </tr>`).join('');
}

function applyMarketFilters() {
  const q = (document.getElementById('market-search-input')?.value || '').trim().toLowerCase();
  const market = document.getElementById('market-filter-market')?.value || '';
  const state = document.getElementById('market-filter-state')?.value || '';
  const filtered = window.__marketCache.filter(r => {
    const matchesQ = !q || r.crop_name.toLowerCase().includes(q);
    const matchesMarket = !market || r.market_name === market;
    const matchesState = !state || r.state === state;
    return matchesQ && matchesMarket && matchesState;
  });
  renderMarketCards(filtered);
  renderMarketTable(filtered);
}

function populateMarketFilterOptions(rows) {
  const marketSel = document.getElementById('market-filter-market');
  const stateSel = document.getElementById('market-filter-state');
  if (marketSel) {
    const markets = [...new Set(rows.map(r => r.market_name))].sort();
    marketSel.innerHTML = '<option value="">All Markets</option>' + markets.map(m => `<option>${escapeHtml(m)}</option>`).join('');
  }
  if (stateSel) {
    const states = [...new Set(rows.map(r => r.state))].sort();
    stateSel.innerHTML = '<option value="">All States</option>' + states.map(s => `<option>${escapeHtml(s)}</option>`).join('');
  }
}

function setMarketView(view) {
  document.getElementById('market-grid')?.classList.toggle('hidden', view !== 'cards');
  document.getElementById('market-table-wrap')?.classList.toggle('active', view === 'table');
  document.querySelectorAll('.market-view-toggle button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
}
window.setMarketView = setMarketView;

async function loadMarketPrices() {
  const grid = document.getElementById('market-grid');
  if (grid) grid.innerHTML = '<div class="market-empty"><i class="fa-solid fa-spinner fa-spin"></i><div class="market-empty-title">Loading…</div></div>';
  try {
    const { market_prices } = await API.get('api/market.php?active_only=1');
    window.__marketCache = market_prices;
    populateMarketFilterOptions(market_prices);
    applyMarketFilters();
  } catch (e) {
    toast(e.message, 'err');
    if (grid) grid.innerHTML = `<div class="market-empty"><i class="fa-solid fa-triangle-exclamation"></i><div class="market-empty-title">Could not load market prices</div><div style="color:var(--muted);font-size:.85rem;margin-top:6px">${escapeHtml(e.message || 'Please try again.')}</div></div>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('market-grid')) return; // market page only
  ['market-search-input'].forEach(id => document.getElementById(id)?.addEventListener('input', applyMarketFilters));
  ['market-filter-market', 'market-filter-state'].forEach(id => document.getElementById(id)?.addEventListener('change', applyMarketFilters));
  loadMarketPrices();
});
})();


/* KhetBook — Reports page-only logic.
   Uses ONLY existing, unmodified API methods (API.crops, API.expenses,
   API.incomes, API.farms). All totals are computed the same way the
   backend already does it (SUM(income) - SUM(expenses) = profit), just
   grouped client-side by month/crop for charting. No calculation
   formula is changed, and no new API/route/table is introduced. */

(function () {
  let allExpenses = [];
  let allIncomes = [];
  let allCrops = [];

  const monthName = (m) => ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m];
  const INR = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN');

  function inRange(dateStr, from, to) {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (from && d < new Date(from)) return false;
    if (to && d > new Date(to + 'T23:59:59')) return false;
    return true;
  }

  function currentFilters() {
    return {
      from: document.getElementById('rpt-from')?.value || '',
      to: document.getElementById('rpt-to')?.value || '',
      crop: document.getElementById('rpt-crop')?.value || '',
    };
  }

  function filteredData() {
    const { from, to, crop } = currentFilters();
    const exp = allExpenses.filter(e => inRange(e.spent_on, from, to) && (!crop || e.crop === crop));
    const inc = allIncomes.filter(i => inRange(i.sold_on, from, to) && (!crop || i.crop === crop));
    return { exp, inc };
  }

  /* ── Summary boxes ── */
  function renderSummary(exp, inc) {
    const totalIncome = inc.reduce((s, i) => s + (Number(i.total) || 0), 0);
    const totalExpense = exp.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const profit = totalIncome - totalExpense;
    document.getElementById('rpt-total-income').textContent = INR(totalIncome);
    document.getElementById('rpt-total-expense').textContent = INR(totalExpense);
    const profitEl = document.getElementById('rpt-total-profit');
    profitEl.textContent = (profit < 0 ? '−' : '') + INR(Math.abs(profit));
    profitEl.style.color = profit >= 0 ? 'var(--success)' : 'var(--danger)';
  }

  /* ── Monthly buckets (last 6 months within filtered range, or all-time if range set) ── */
  function monthlyBuckets(exp, inc) {
    const { from, to } = currentFilters();
    let months = [];
    if (from || to) {
      const start = from ? new Date(from) : new Date(Math.min(...[...exp.map(e=>+new Date(e.spent_on)), ...inc.map(i=>+new Date(i.sold_on))].filter(Boolean)) || Date.now());
      const end = to ? new Date(to) : new Date();
      let cur = new Date(start.getFullYear(), start.getMonth(), 1);
      while (cur <= end && months.length < 24) {
        months.push({ y: cur.getFullYear(), m: cur.getMonth(), income: 0, expense: 0 });
        cur.setMonth(cur.getMonth() + 1);
      }
    } else {
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({ y: d.getFullYear(), m: d.getMonth(), income: 0, expense: 0 });
      }
    }
    const bucket = (dateStr, amount, key) => {
      if (!dateStr) return;
      const d = new Date(dateStr);
      const hit = months.find(mo => mo.y === d.getFullYear() && mo.m === d.getMonth());
      if (hit) hit[key] += Number(amount) || 0;
    };
    inc.forEach(i => bucket(i.sold_on, i.total, 'income'));
    exp.forEach(e => bucket(e.spent_on, e.amount, 'expense'));
    return months;
  }

  function renderCharts(months) {
    const maxIE = Math.max(1, ...months.map(mo => Math.max(mo.income, mo.expense)));
    const incHost = document.getElementById('rpt-chart-income');
    const expHost = document.getElementById('rpt-chart-expense');
    if (incHost) incHost.innerHTML = months.map((mo, i) => `
      <div class="rpt-bar-col">
        <div class="rpt-bar income" style="height:${(mo.income/maxIE*100).toFixed(1)}%;animation-delay:${i*50}ms" title="${INR(mo.income)}"></div>
        <div class="rpt-bar-label">${monthName(mo.m)}</div>
      </div>`).join('');
    if (expHost) expHost.innerHTML = months.map((mo, i) => `
      <div class="rpt-bar-col">
        <div class="rpt-bar expense" style="height:${(mo.expense/maxIE*100).toFixed(1)}%;animation-delay:${i*50}ms" title="${INR(mo.expense)}"></div>
        <div class="rpt-bar-label">${monthName(mo.m)}</div>
      </div>`).join('');

    const maxProfit = Math.max(1, ...months.map(mo => Math.abs(mo.income - mo.expense)));
    const plHost = document.getElementById('rpt-chart-profit');
    if (plHost) plHost.innerHTML = months.map((mo, i) => {
      const profit = mo.income - mo.expense;
      return `<div class="rpt-bar-col">
        <div class="rpt-bar profit" style="height:${(Math.abs(profit)/maxProfit*100).toFixed(1)}%;animation-delay:${i*50}ms;opacity:${profit<0?.5:1}" title="${INR(profit)}"></div>
        <div class="rpt-bar-label">${monthName(mo.m)}</div>
      </div>`;
    }).join('');
  }

  /* ── Crop-wise report cards ── */
  const CROP_ICONS = ['fa-wheat-awn','fa-seedling','fa-leaf','fa-carrot'];
  function renderCropCards(exp, inc) {
    const host = document.getElementById('rpt-crop-cards');
    if (!host) return;
    const names = new Set([...exp.map(e => e.crop), ...inc.map(i => i.crop)].filter(Boolean));
    if (!names.size) { host.innerHTML = '<div class="rpt-chart-empty">No crop-linked records in this range.</div>'; return; }
    const rows = [...names].map(name => {
      const income = inc.filter(i => i.crop === name).reduce((s, i) => s + (Number(i.total) || 0), 0);
      const expense = exp.filter(e => e.crop === name).reduce((s, e) => s + (Number(e.amount) || 0), 0);
      return { name, income, expense, profit: income - expense };
    }).sort((a, b) => b.profit - a.profit);

    host.innerHTML = rows.map((r, i) => `
      <div class="rpt-crop-card">
        <div class="rpt-crop-top">
          <span class="rpt-crop-icon"><i class="fa-solid ${CROP_ICONS[i % CROP_ICONS.length]}"></i></span>
          <span class="rpt-crop-name">${escapeHtml(r.name)}</span>
        </div>
        <div class="rpt-crop-line"><span>Income</span><strong style="color:var(--success)">${INR(r.income)}</strong></div>
        <div class="rpt-crop-line"><span>Expenses</span><strong style="color:var(--danger)">${INR(r.expense)}</strong></div>
        <div class="rpt-crop-line total"><span>Net</span><strong style="color:${r.profit>=0?'var(--success)':'var(--danger)'}">${r.profit<0?'−':''}${INR(Math.abs(r.profit))}</strong></div>
      </div>`).join('');
  }

  /* ── Monthly breakdown table ── */
  function renderTable(months) {
    const tb = document.getElementById('rpt-table-body');
    if (!tb) return;
    if (!months.some(mo => mo.income || mo.expense)) {
      tb.innerHTML = '<tr><td colspan="4" style="color:var(--muted);text-align:center;padding:30px 0">No records found for this filter.</td></tr>';
      return;
    }
    let tIncome = 0, tExpense = 0;
    const rows = months.map(mo => {
      const profit = mo.income - mo.expense;
      tIncome += mo.income; tExpense += mo.expense;
      return `<tr>
        <td>${monthName(mo.m)} ${mo.y}</td>
        <td style="color:var(--success)">${INR(mo.income)}</td>
        <td style="color:var(--danger)">${INR(mo.expense)}</td>
        <td style="color:${profit>=0?'var(--success)':'var(--danger)'}">${profit<0?'−':'+'}${INR(Math.abs(profit))}</td>
      </tr>`;
    }).join('');
    const tProfit = tIncome - tExpense;
    tb.innerHTML = rows + `
      <tr class="rpt-total-row">
        <td>Total</td>
        <td style="color:var(--success)">${INR(tIncome)}</td>
        <td style="color:var(--danger)">${INR(tExpense)}</td>
        <td style="color:${tProfit>=0?'var(--success)':'var(--danger)'}">${tProfit<0?'−':'+'}${INR(Math.abs(tProfit))}</td>
      </tr>`;
  }

  function populateCropFilter(crops) {
    const sel = document.getElementById('rpt-crop');
    if (!sel) return;
    const names = [...new Set(crops.map(c => c.name))];
    sel.innerHTML = '<option value="">All Crops</option>' + names.map(n => `<option>${escapeHtml(n)}</option>`).join('');
  }

  function generateReport() {
    const { exp, inc } = filteredData();
    renderSummary(exp, inc);
    const months = monthlyBuckets(exp, inc);
    renderCharts(months);
    renderCropCards(exp, inc);
    renderTable(months);
  }
  window.generateReport = generateReport;

  window.exportReport = function () { window.print(); };

  async function loadReportData() {
    const farmId = Number(document.getElementById('active-farm')?.value) || 0;
    try {
      const [{ expenses }, { incomes }, { crops }] = await Promise.all([
        API.expenses(farmId), API.incomes(farmId), API.crops(farmId),
      ]);
      allExpenses = expenses; allIncomes = incomes; allCrops = crops;
      populateCropFilter(crops);
      generateReport();
    } catch (e) { toast(e.message, 'err'); }
  }
  window.__reportsInit = loadReportData;
})();




/* KhetBook — Inventory Management page logic
   Follows the same pattern as expenses.js: relies on
   window.API, toast, escapeHtml, formatShortDate, toggleForm and
   mountFarmSwitcher already defined in api.js / script.js. */

(function () {
  window.__inventoryCache = [];

  const CAT_ICON = { seed: 'fa-seedling', fertilizer: 'fa-flask', pesticide: 'fa-spray-can', other: 'fa-box', harvest: 'fa-wheat-awn' };
  const CAT_LABEL = { seed: 'Seed', fertilizer: 'Fertilizer', pesticide: 'Pesticide', other: 'Other', harvest: 'Harvest' };

  const EMPTY_SVG = `
    <svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="100" cy="140" rx="70" ry="10" fill="#EFE9D8"/>
      <rect x="55" y="70" width="90" height="55" rx="6" fill="#E6F4DA" stroke="#5A8A3C" stroke-width="2"/>
      <path d="M55 85 L145 85" stroke="#5A8A3C" stroke-width="2"/>
      <path d="M75 70 L75 55 L125 55 L125 70" stroke="#5A8A3C" stroke-width="2" fill="none"/>
    </svg>`;

  function isLow(item) {
    return Number(item.quantity) < Number(item.low_stock_threshold ?? 5);
  }

  function renderStats(items) {
    const host = document.getElementById('inventory-stats');
    if (!host) return;
    const total = items.length;
    const low = items.filter(isLow).length;
    const value = items.reduce((sum, i) => sum + (Number(i.cost) || 0), 0);
    const categories = new Set(items.map(i => i.category)).size;
    const cards = host.querySelectorAll('.stat-card .stat-value');
    if (cards[0]) cards[0].textContent = total;
    if (cards[1]) cards[1].textContent = low;
    if (cards[2]) cards[2].textContent = `₹${value.toLocaleString('en-IN')}`;
    if (cards[3]) cards[3].textContent = categories;
  }

  function renderRows(items) {
    const tb = document.getElementById('inventory-table-body');
    if (!tb) return;
    if (!items.length) {
      tb.innerHTML = `<tr><td colspan="7" style="padding:0">
        <div class="inventory-empty">
          ${EMPTY_SVG}
          <div class="inventory-empty-title">No inventory items found</div>
          <div class="inventory-empty-sub">Try a different search or filter, or add your first item to start tracking farm stock.</div>
          <button class="btn btn-sm btn-primary" onclick="toggleForm('add-inventory-form', true)"><i class="fa-solid fa-plus"></i> Add Item</button>
        </div>
      </td></tr>`;
      return;
    }
    tb.innerHTML = items.map((i, idx) => {
      const low = isLow(i);
      return `
      <tr class="${low ? 'low-stock' : ''}" style="animation-delay:${Math.min(idx, 12) * 40}ms">
        <td>
          <div class="inventory-item-cell">
            <span class="inventory-item-icon"><i class="fa-solid ${CAT_ICON[i.category] || 'fa-box'}"></i></span>
            <span>${escapeHtml(i.item_name)}</span>
            ${low ? '<span class="low-stock-badge"><i class="fa-solid fa-triangle-exclamation"></i>Low</span>' : ''}
          </div>
        </td>
        <td><span class="tag tag-green">${CAT_LABEL[i.category] || 'Other'}</span></td>
        <td class="inventory-qty-text ${low ? 'low' : ''}">${(+i.quantity || 0)} ${escapeHtml(i.unit || '')}</td>
        <td>${i.purchase_date ? formatShortDate(i.purchase_date) : '—'}</td>
        <td>₹${(+i.cost || 0).toLocaleString('en-IN')}</td>
        <td>${escapeHtml(i.farm_name || '—')}</td>
        <td><div class="td-action">
          <button class="btn btn-sm btn-outline" title="Record stock used" onclick="useInventoryItem(${i.id})"><i class="fa-solid fa-minus"></i></button>
          <button class="btn btn-sm btn-outline" onclick="editInventoryItem(${i.id})"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-sm btn-danger" onclick="delInventoryItem(${i.id})"><i class="fa-solid fa-trash"></i></button>
        </div></td>
      </tr>`;
    }).join('');
  }

  function applyFilters() {
    const q = (document.getElementById('inventory-search-input')?.value || '').trim().toLowerCase();
    const category = document.getElementById('inventory-category-filter')?.value || '';
    const filtered = window.__inventoryCache.filter(i => {
      const matchesQ = !q || (i.item_name || '').toLowerCase().includes(q);
      const matchesCat = !category || i.category === category;
      const matchesLow = true;
      return matchesQ && matchesCat && matchesLow;
    });
    renderRows(filtered);
  }
  window.applyInventoryFilters = applyFilters;

  async function loadInventory() {
    const farmId = Number(document.getElementById('active-farm')?.value) || 0;
    try {
      const { inventory } = await API.inventory(farmId);
      window.__inventoryCache = inventory;
      renderStats(inventory);
      applyFilters();
    } catch (e) {
      toast(e.message, 'err');
      const tb = document.getElementById('inventory-table-body');
      if (tb) tb.innerHTML = `<tr><td colspan="7" style="color:var(--danger)">Could not load inventory — ${escapeHtml(e.message || 'please try again.')}</td></tr>`;
    }
  }
  window.loadInventory = loadInventory;

  function resetForm() {
    document.getElementById('inventory-id').value = '';
    document.getElementById('inventory-item-name').value = '';
    document.getElementById('inventory-category').value = 'other';
    document.getElementById('inventory-quantity').value = '';
    document.getElementById('inventory-unit').value = '';
    document.getElementById('inventory-threshold').value = '';
    document.getElementById('inventory-purchase-date').value = '';
    document.getElementById('inventory-cost').value = '';
    document.getElementById('inventory-form-title').innerHTML = '<i class="fa-solid fa-boxes-stacked"></i> New Inventory Item';
  }

  window.cancelInventoryForm = function () {
    resetForm();
    toggleForm('add-inventory-form', false);
  };

  window.editInventoryItem = function (id) {
    const i = window.__inventoryCache.find(x => x.id === id);
    if (!i) return;
    document.getElementById('inventory-id').value = i.id;
    document.getElementById('inventory-item-name').value = i.item_name;
    document.getElementById('inventory-category').value = i.category;
    document.getElementById('inventory-quantity').value = i.quantity;
    document.getElementById('inventory-unit').value = i.unit;
    document.getElementById('inventory-threshold').value = i.low_stock_threshold;
    document.getElementById('inventory-purchase-date').value = (i.purchase_date || '').slice(0, 10);
    document.getElementById('inventory-cost').value = i.cost;
    document.getElementById('inventory-form-title').innerHTML = '<i class="fa-solid fa-pen"></i> Edit Inventory Item';
    toggleForm('add-inventory-form', true);
  };

  window.saveInventoryItem = async function () {
    const farmId = Number(document.getElementById('active-farm')?.value) || 0;
    if (!farmId) { toast('Select a farm first', 'err'); return; }
    const id = document.getElementById('inventory-id').value;
    const payload = {
      farm_id: farmId,
      item_name: document.getElementById('inventory-item-name').value.trim(),
      category: document.getElementById('inventory-category').value,
      quantity: document.getElementById('inventory-quantity').value || 0,
      unit: document.getElementById('inventory-unit').value.trim() || 'kg',
      low_stock_threshold: document.getElementById('inventory-threshold').value || 5,
      purchase_date: document.getElementById('inventory-purchase-date').value || null,
      cost: document.getElementById('inventory-cost').value || 0,
    };
    if (!requireFields([['inventory-item-name','Item Name'],['inventory-quantity','Quantity'],['inventory-unit','Unit']])) return;
    try {
      if (id) { payload.id = Number(id); await API.updateInventoryItem(payload); toast('Item updated'); }
      else { await API.addInventoryItem(payload); toast('Item added'); }
      resetForm();
      toggleForm('add-inventory-form', false);
      loadInventory();
      scrollToTop();
    } catch (e) { toast(e.message, 'err'); }
  };

  window.delInventoryItem = async function (id) {
    if (!confirm('Delete this inventory item?')) return;
    try { await API.deleteInventoryItem(id); toast('Item deleted'); loadInventory(); }
    catch (e) { toast(e.message, 'err'); }
  };

  /* ── Record stock used ──
     "Low Stock" is never something you set by hand — it's always just
     (current Quantity) vs (that item's Low-Stock Alert value), worked
     out live. The piece that was missing was a way to tell KhetBook
     stock actually left the shed: this subtracts a used amount from
     Quantity, so Low Stock updates itself the moment you cross the
     threshold — no separate step needed. */
  window.useInventoryItem = async function (id) {
    const item = window.__inventoryCache.find(x => x.id === id);
    if (!item) return;
    const currentQty = Number(item.quantity) || 0;
    const input = prompt(`How many ${item.unit || 'units'} of "${item.item_name}" did you use?\n(Currently have: ${currentQty} ${item.unit || ''})`, '');
    if (input === null) return; // cancelled
    const used = Number(input);
    if (!used || used <= 0) { toast('Enter how many were used', 'err'); return; }
    if (used > currentQty) { toast(`Only ${currentQty} ${item.unit || 'units'} available — can't use more than that`, 'err'); return; }
    const newQty = Math.max(0, currentQty - used);
    try {
      await API.updateInventoryItem({ id, quantity: newQty });
      const low = newQty < Number(item.low_stock_threshold ?? 5);
      toast(low
        ? `Used ${used} ${item.unit || ''} of ${item.item_name} — now ${newQty} left, marked Low Stock`
        : `Used ${used} ${item.unit || ''} of ${item.item_name} — ${newQty} left`);
      loadInventory();
    } catch (e) { toast(e.message, 'err'); }
  };

  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'inventory-search-input') applyFilters(); });
  document.addEventListener('change', (e) => {
    if (e.target && (e.target.id === 'inventory-category-filter' || e.target.id === 'inventory-lowstock-only')) applyFilters();
  });

  (async function () {
    if (!document.getElementById('inventory-table-body')) return; // only run on inventory.html
    try {
      const { user } = await API.me();
      document.getElementById('sb-user-name').textContent = `${user.first_name} ${user.last_name}`;
      document.getElementById('sb-user-state').textContent = user.state || 'Farmer';
    } catch { location.href = 'index.html'; return; }
    await mountFarmSwitcher();
    loadInventory();
  })();
})();


/* KhetBook — Labour Tracking page logic
   Follows the same pattern as inventory.js: relies on
   window.API, toast, escapeHtml, formatShortDate, toggleForm and
   mountFarmSwitcher already defined in api.js / script.js. */

(function () {
  window.__labourCache = [];

  const EMPTY_SVG = `
    <svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="100" cy="140" rx="70" ry="10" fill="#EFE9D8"/>
      <circle cx="100" cy="70" r="22" fill="#E6F4DA" stroke="#5A8A3C" stroke-width="2"/>
      <path d="M65 125 Q100 90 135 125" fill="#E6F4DA" stroke="#5A8A3C" stroke-width="2"/>
    </svg>`;

  function renderStats(entries) {
    const host = document.getElementById('labour-stats');
    if (!host) return;
    const total = entries.length;
    const totalWages = entries.reduce((sum, l) => sum + (Number(l.wage_amount) || 0), 0);
    const paid = entries.filter(l => l.paid_status === 'paid').reduce((sum, l) => sum + (Number(l.wage_amount) || 0), 0);
    const unpaid = entries.filter(l => l.paid_status === 'unpaid').reduce((sum, l) => sum + (Number(l.wage_amount) || 0), 0);
    const cards = host.querySelectorAll('.stat-card .stat-value');
    if (cards[0]) cards[0].textContent = total;
    if (cards[1]) cards[1].textContent = `₹${totalWages.toLocaleString('en-IN')}`;
    if (cards[2]) cards[2].textContent = `₹${paid.toLocaleString('en-IN')}`;
    if (cards[3]) cards[3].textContent = `₹${unpaid.toLocaleString('en-IN')}`;
  }

  function renderRows(entries) {
    const tb = document.getElementById('labour-table-body');
    if (!tb) return;
    if (!entries.length) {
      tb.innerHTML = `<tr><td colspan="7" style="padding:0">
        <div class="labour-empty">
          ${EMPTY_SVG}
          <div class="labour-empty-title">No labour entries found</div>
          <div class="labour-empty-sub">Try a different search or filter, or log your first day's work to start tracking wages.</div>
          <button class="btn btn-sm btn-primary" onclick="toggleForm('add-labour-form', true)"><i class="fa-solid fa-plus"></i> Add Entry</button>
        </div>
      </td></tr>`;
      return;
    }
    tb.innerHTML = entries.map((l, i) => `
      <tr style="animation-delay:${Math.min(i, 12) * 40}ms">
        <td>${formatShortDate(l.work_date)}</td>
        <td>${escapeHtml(l.worker_name)}</td>
        <td>${escapeHtml(l.work_type)}</td>
        <td>₹${(+l.wage_amount || 0).toLocaleString('en-IN')}</td>
        <td><button class="labour-status-pill ${l.paid_status}" onclick="toggleLabourPaid(${l.id}, '${l.paid_status}')">
          <i class="fa-solid ${l.paid_status === 'paid' ? 'fa-circle-check' : 'fa-clock'}"></i> ${l.paid_status}
        </button></td>
        <td>${escapeHtml(l.farm_name || '—')}</td>
        <td><div class="td-action">
          <button class="btn btn-sm btn-outline" onclick="editLabour(${l.id})"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-sm btn-danger" onclick="delLabour(${l.id})"><i class="fa-solid fa-trash"></i></button>
        </div></td>
      </tr>`).join('');
  }

  function applyFilters() {
    const q = (document.getElementById('labour-search-input')?.value || '').trim().toLowerCase();
    const status = document.getElementById('labour-status-filter')?.value || '';
    const filtered = window.__labourCache.filter(l => {
      const matchesQ = !q || (l.worker_name || '').toLowerCase().includes(q) || (l.work_type || '').toLowerCase().includes(q);
      const matchesStatus = !status || l.paid_status === status;
      return matchesQ && matchesStatus;
    });
    renderRows(filtered);
  }
  window.applyLabourFilters = applyFilters;

  async function loadLabour() {
    const farmId = Number(document.getElementById('active-farm')?.value) || 0;
    try {
      const { labour } = await API.labour(farmId);
      window.__labourCache = labour;
      renderStats(labour);
      applyFilters();
    } catch (e) {
      toast(e.message, 'err');
      const tb = document.getElementById('labour-table-body');
      if (tb) tb.innerHTML = `<tr><td colspan="7" style="color:var(--danger)">Could not load labour entries — ${escapeHtml(e.message || 'please try again.')}</td></tr>`;
    }
  }
  window.loadLabour = loadLabour;

  function resetForm() {
    document.getElementById('labour-id').value = '';
    document.getElementById('labour-worker').value = '';
    document.getElementById('labour-date').value = '';
    document.getElementById('labour-type').value = '';
    document.getElementById('labour-wage').value = '';
    document.getElementById('labour-paid').value = 'unpaid';
    document.getElementById('labour-form-title').innerHTML = '<i class="fa-solid fa-people-group"></i> New Labour Entry';
  }

  window.cancelLabourForm = function () {
    resetForm();
    toggleForm('add-labour-form', false);
  };

  window.editLabour = function (id) {
    const l = window.__labourCache.find(x => x.id === id);
    if (!l) return;
    document.getElementById('labour-id').value = l.id;
    document.getElementById('labour-worker').value = l.worker_name;
    document.getElementById('labour-date').value = (l.work_date || '').slice(0, 10);
    document.getElementById('labour-type').value = l.work_type;
    document.getElementById('labour-wage').value = l.wage_amount;
    document.getElementById('labour-paid').value = l.paid_status;
    document.getElementById('labour-form-title').innerHTML = '<i class="fa-solid fa-pen"></i> Edit Labour Entry';
    toggleForm('add-labour-form', true);
  };

  window.saveLabour = async function () {
    const farmId = Number(document.getElementById('active-farm')?.value) || 0;
    if (!farmId) { toast('Select a farm first', 'err'); return; }
    const id = document.getElementById('labour-id').value;
    const payload = {
      farm_id: farmId,
      worker_name: document.getElementById('labour-worker').value.trim(),
      work_date: document.getElementById('labour-date').value,
      work_type: document.getElementById('labour-type').value.trim(),
      wage_amount: document.getElementById('labour-wage').value || 0,
      paid_status: document.getElementById('labour-paid').value,
    };
    if (!requireFields([['labour-worker','Worker Name'],['labour-date','Date'],['labour-type','Work Type'],['labour-wage','Wage']])) return;
    try {
      if (id) { payload.id = Number(id); await API.updateLabour(payload); toast('Entry updated'); }
      else { await API.addLabour(payload); toast('Entry added'); }
      resetForm();
      toggleForm('add-labour-form', false);
      loadLabour();
      scrollToTop();
    } catch (e) { toast(e.message, 'err'); }
  };

  window.toggleLabourPaid = async function (id, current) {
    try {
      await API.setLabourPaid(id, current === 'paid' ? 'unpaid' : 'paid');
      loadLabour();
    } catch (e) { toast(e.message, 'err'); }
  };

  window.delLabour = async function (id) {
    if (!confirm('Delete this labour entry?')) return;
    try { await API.deleteLabour(id); toast('Entry deleted'); loadLabour(); }
    catch (e) { toast(e.message, 'err'); }
  };

  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'labour-search-input') applyFilters(); });
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'labour-status-filter') applyFilters(); });

  (async function () {
    if (!document.getElementById('labour-table-body')) return; // only run on labour.html
    try {
      const { user } = await API.me();
      document.getElementById('sb-user-name').textContent = `${user.first_name} ${user.last_name}`;
      document.getElementById('sb-user-state').textContent = user.state || 'Farmer';
    } catch { location.href = 'index.html'; return; }
    await mountFarmSwitcher();
    loadLabour();
  })();
})();


/* If a page is restored from the browser's back/forward cache after
   logout, reload it so it re-checks the session instead of showing
   stale data + "Not authenticated" errors. */
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });


/* ── Generic "Edit record" popup (used by Crops, Expenses, Income) ──
   kbEdit({ title, fields:[{k,l,t:'text|number|date|select|textarea',opts,w}], values, onSave:async(body)=>{} }) */
window.kbEdit = function (cfg) {
  const old = document.getElementById('kb-edit-overlay'); if (old) old.remove();
  const ov = document.createElement('div');
  ov.id = 'kb-edit-overlay';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(20,30,20,.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px';
  const inp = f => {
    const v = cfg.values[f.k] == null ? '' : cfg.values[f.k];
    if (f.t === 'select') return `<select class="form-input" id="kbe-${f.k}">${f.opts.map(o => `<option ${o == v ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}</select>`;
    if (f.t === 'textarea') return `<textarea class="form-input" id="kbe-${f.k}" rows="2">${escapeHtml(v)}</textarea>`;
    return `<input class="form-input" id="kbe-${f.k}" type="${f.t || 'text'}" ${f.ro ? 'readonly style="background:#f1efe6;font-weight:700"' : ''} ${f.t === 'number' ? 'step="any"' : ''} value="${escapeHtml(String(v).slice(0, f.t === 'date' ? 10 : 500))}"/>`;
  };
  ov.innerHTML = `<div style="background:#fff;border-radius:16px;width:100%;max-width:560px;max-height:92vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.3)">
    <div style="padding:16px 22px;background:var(--green,#2d5a2d);color:#fff;border-radius:16px 16px 0 0;display:flex;justify-content:space-between;align-items:center">
      <strong style="font-size:1.1rem"><i class="fa-solid fa-pen"></i> ${escapeHtml(cfg.title)}</strong>
      <button type="button" id="kbe-x" style="background:none;border:0;color:#fff;font-size:1.6rem;cursor:pointer;line-height:1">&times;</button></div>
    <div style="padding:20px 22px"><div class="form-grid-2">${cfg.fields.map(f =>
      `<div class="form-group" ${f.w === 'full' ? 'style="grid-column:1/-1"' : ''}><label class="form-label">${escapeHtml(f.l)}</label>${inp(f)}</div>`).join('')}</div>
      <div class="form-actions" style="margin-top:14px"><button class="btn btn-primary" id="kbe-save">Save Changes</button>
      <button class="btn btn-outline" id="kbe-cancel">Cancel</button></div></div></div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#kbe-x').onclick = ov.querySelector('#kbe-cancel').onclick = close;
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  if (cfg.onOpen) cfg.onOpen(ov);
  ov.querySelector('#kbe-save').onclick = async () => {
    const body = {};
    cfg.fields.forEach(f => body[f.k] = document.getElementById('kbe-' + f.k).value);
    try { await cfg.onSave(body); close(); } catch (e) { toast(e.message, 'err'); }
  };
};
