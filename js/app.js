/* CATEGORIES и DISHES объявлены в js/data.js — он подключается до этого файла,
   чтобы сайт работал и при открытии index.html напрямую с диска (file://). */

/* ==========================================================================
   Хранилище
   ========================================================================== */

const KEYS = {
  users: 'zd_users',
  session: 'zd_session',
  cart: 'zd_cart',
  orders: 'zd_orders',
  bookings: 'zd_bookings',
  reviews: 'zd_reviews'
};

const store = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* приватный режим — работаем без сохранения */ }
  }
};

const state = {
  cart: store.read(KEYS.cart, { items: {}, promo: '', fulfilment: 'delivery' }),
  view: 'home',
  category: 'all',
  query: '',
  user: null
};

if (!state.cart.items) state.cart.items = {};
if (!state.cart.fulfilment) state.cart.fulfilment = 'delivery';

const DISH_BY_ID = new Map(DISHES.map((d) => [d.id, d]));
const PROMO = 'DRAGON10';
const DELIVERY_FEE = 299;
const FREE_DELIVERY_FROM = 2500;
const MIN_DELIVERY = 1000;
const PICKUP_DISCOUNT = 0.1;

/* ==========================================================================
   Утилиты
   ========================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const money = (n) => new Intl.NumberFormat('ru-RU').format(Math.round(n)) + ' ₽';
const plural = (n, one, few, many) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
};
const escapeHtml = (str) => String(str).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const phoneDigits = (value) => String(value).replace(/\D/g, '');
const isPhone = (value) => {
  const d = phoneDigits(value);
  return d.length >= 10 && d.length <= 15;
};
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[a-zа-я]{2,}$/i.test(String(value).trim());

const priceOf = (dish) => dish.price;

function cartLines() {
  return Object.entries(state.cart.items)
    .map(([id, qty]) => ({ dish: DISH_BY_ID.get(id), qty }))
    .filter((line) => line.dish && line.qty > 0);
}

function cartTotals() {
  const lines = cartLines();
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  const subtotal = lines.reduce((sum, l) => sum + priceOf(l.dish) * l.qty, 0);
  const promoRate = state.cart.promo === PROMO ? 0.1 : 0;
  const pickupRate = state.cart.fulfilment === 'pickup' ? PICKUP_DISCOUNT : 0;
  const discount = Math.round(subtotal * (promoRate + pickupRate));
  const delivery = state.cart.fulfilment === 'pickup'
    ? 0
    : (subtotal - discount >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE);
  const total = Math.max(subtotal - discount, 0) + (subtotal > 0 ? delivery : 0);
  return {
    lines, count, subtotal, discount, delivery, total,
    bonus: Math.round(total * 0.05),
    belowMin: state.cart.fulfilment === 'delivery' && subtotal > 0 && subtotal < MIN_DELIVERY
  };
}

function saveCart() {
  store.write(KEYS.cart, state.cart);
}

/* ==========================================================================
   Тосты
   ========================================================================== */

function toast(message, type = 'ok') {
  const host = $('#toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' toast--error' : '');
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .3s';
    setTimeout(() => el.remove(), 320);
  }, 3200);
}

/* ==========================================================================
   Навигация
   ========================================================================== */

const VIEWS = ['home', 'menu', 'about', 'delivery', 'booking', 'contacts', 'account'];

function setView(name, { push = true } = {}) {
  if (!VIEWS.includes(name)) name = 'home';
  state.view = name;
  document.body.dataset.view = name;

  VIEWS.forEach((view) => {
    const section = document.getElementById('view-' + view);
    if (section) section.hidden = view !== name;
  });

  $$('.nav__link').forEach((btn) => {
    const active = btn.dataset.link === name;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  closeMobileNav();

  if (push && location.hash.slice(1) !== name) {
    try {
      history.pushState(null, '', '#' + name);
    } catch (e) {
      /* file:// — браузер запрещает pushState для origin null */
      location.hash = '#' + name;
    }
  }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  document.title = titleFor(name);

  if (name === 'menu') renderMenu();
  if (name === 'account') renderAccount();
}

function titleFor(name) {
  const map = {
    home: 'Золотой дракон — китайский ресторан в Москве',
    menu: 'Меню — Золотой дракон',
    about: 'О ресторане — Золотой дракон',
    delivery: 'Доставка и оплата — Золотой дракон',
    booking: 'Бронирование — Золотой дракон',
    contacts: 'Контакты — Золотой дракон',
    account: 'Личный кабинет — Золотой дракон'
  };
  return map[name] || map.home;
}

function closeMobileNav() {
  $('#mainNav')?.classList.remove('is-open');
  $('#navToggle')?.setAttribute('aria-expanded', 'false');
}

/* ==========================================================================
   Меню
   ========================================================================== */

function dishCard(dish) {
  const tags = [];
  if (dish.hit) tags.push('<span class="tag tag--gold">Хит</span>');
  if (dish.spicy) tags.push(`<span class="tag tag--red">Остро ${'🌶'.repeat(dish.spicy)}</span>`);
  if (dish.veg) tags.push('<span class="tag tag--veg">Вег</span>');

  return `
    <article class="dish-card">
      <button class="dish-card__media" type="button" data-dish="${dish.id}" aria-label="Подробнее: ${escapeHtml(dish.name)}">
        <img src="${dish.img}" alt="${escapeHtml(dish.name)}" width="1184" height="880" loading="lazy">
        <span class="dish-card__tags">${tags.join('')}</span>
      </button>
      <div class="dish-card__body">
        <span class="dish-card__cn">${dish.cn}</span>
        <h3 class="dish-card__title">${escapeHtml(dish.name)}</h3>
        <p class="dish-card__desc">${escapeHtml(dish.desc)}</p>
        <div class="dish-card__meta">
          <span>${escapeHtml(dish.unit)}</span>
          <span>${dish.kcal} ккал</span>
        </div>
        <div class="dish-card__foot">
          <span class="dish-card__price">${money(dish.price)}</span>
          <button class="add-btn" type="button" data-add="${dish.id}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            В корзину
          </button>
        </div>
      </div>
    </article>`;
}

function renderPopular() {
  const host = $('#popularGrid');
  if (!host) return;
  host.innerHTML = DISHES.filter((d) => d.hit).slice(0, 6).map(dishCard).join('');
}

function renderTabs() {
  const host = $('#menuTabs');
  if (!host) return;
  host.innerHTML = CATEGORIES.map((cat) => {
    const total = cat.id === 'all' ? DISHES.length : DISHES.filter((d) => d.cat === cat.id).length;
    return `<button class="menu-tab${state.category === cat.id ? ' is-active' : ''}" type="button"
      role="tab" aria-selected="${state.category === cat.id}" data-cat="${cat.id}">${cat.label} <span>${total}</span></button>`;
  }).join('');
}

function filteredDishes() {
  const q = state.query.trim().toLowerCase();
  return DISHES.filter((dish) => {
    const inCat = state.category === 'all' || dish.cat === state.category;
    if (!inCat) return false;
    if (!q) return true;
    const haystack = [dish.name, dish.cn, dish.desc, dish.long, ...dish.ingredients].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

function renderMenu() {
  renderTabs();
  const host = $('#menuGrid');
  const empty = $('#menuEmpty');
  const count = $('#menuCount');
  if (!host) return;

  const list = filteredDishes();
  host.innerHTML = list.map(dishCard).join('');
  empty.hidden = list.length > 0;

  const catLabel = CATEGORIES.find((c) => c.id === state.category)?.label || 'Всё меню';
  count.textContent = `${catLabel} · ${list.length} ${plural(list.length, 'блюдо', 'блюда', 'блюд')}`;
}

/* ==========================================================================
   Карточка блюда
   ========================================================================== */

function openDish(id) {
  const dish = DISH_BY_ID.get(id);
  if (!dish) return;

  const tags = [];
  if (dish.hit) tags.push('<span class="tag tag--gold">Хит меню</span>');
  if (dish.spicy) tags.push(`<span class="tag tag--red">Остро ${'🌶'.repeat(dish.spicy)}</span>`);
  if (dish.veg) tags.push('<span class="tag tag--veg">Вегетарианское</span>');

  $('#dishModalContent').innerHTML = `
    <div class="dish-modal">
      <div class="dish-modal__media">
        <img src="${dish.img}" alt="${escapeHtml(dish.name)}" width="1184" height="880">
      </div>
      <div class="dish-modal__body">
        <span class="dish-modal__cn">${dish.cn}</span>
        <h2 id="dishTitle">${escapeHtml(dish.name)}</h2>
        <div class="dish-modal__tags">${tags.join('')}</div>
        <p class="dish-modal__desc">${escapeHtml(dish.long)}</p>
        <dl class="dish-modal__specs">
          <div><dt>Порция</dt><dd>${escapeHtml(dish.unit)}</dd></div>
          <div><dt>Калорийность</dt><dd>${dish.kcal} ккал</dd></div>
          <div><dt>Острота</dt><dd>${dish.spicy ? dish.spicy + ' из 3' : 'не острое'}</dd></div>
        </dl>
        <div>
          <p class="dish-modal__label">Состав</p>
          <p class="dish-modal__desc">${escapeHtml(dish.ingredients.join(', '))}.</p>
        </div>
        <div>
          <p class="dish-modal__label">Аллергены</p>
          <p class="dish-modal__desc">${dish.allergens.length ? escapeHtml(dish.allergens.join(', ')) : 'Не выявлены'}. Блюдо готовится на общей кухне.</p>
        </div>
        <div class="dish-modal__foot">
          <span class="dish-modal__price">${money(dish.price)}</span>
          <button class="btn btn--primary" type="button" data-add="${dish.id}">В корзину</button>
        </div>
      </div>
    </div>`;

  openOverlay('#dishModal');
}

/* ==========================================================================
   Корзина
   ========================================================================== */

function addToCart(id, qty = 1) {
  const dish = DISH_BY_ID.get(id);
  if (!dish) return;
  state.cart.items[id] = (state.cart.items[id] || 0) + qty;
  saveCart();
  renderCart();
  toast(`«${dish.name}» — в корзине`);
}

function changeQty(id, delta) {
  const current = state.cart.items[id] || 0;
  const next = current + delta;
  if (next <= 0) delete state.cart.items[id];
  else state.cart.items[id] = next;
  saveCart();
  renderCart();
}

function renderCart() {
  const badge = $('#cartCount');
  const totals = cartTotals();
  if (badge) {
    badge.textContent = totals.count;
    badge.dataset.empty = totals.count === 0 ? 'true' : 'false';
  }

  const empty = $('#cartEmpty');
  const body = $('#cartBody');
  const success = $('#cartSuccess');
  if (!body) return;

  if (!totals.count) {
    empty.hidden = false;
    body.hidden = true;
    success.hidden = true;
    return;
  }

  empty.hidden = true;
  if (!success.hidden) return;
  body.hidden = false;

  $('#cartItems').innerHTML = totals.lines.map(({ dish, qty }) => `
    <div class="cart-item">
      <img src="${dish.img}" alt="${escapeHtml(dish.name)}" width="74" height="74" loading="lazy">
      <div>
        <p class="cart-item__title">${escapeHtml(dish.name)}</p>
        <p class="cart-item__meta">${escapeHtml(dish.unit)}</p>
        <div class="qty">
          <button type="button" data-minus="${dish.id}" aria-label="Убрать одну порцию">−</button>
          <span>${qty}</span>
          <button type="button" data-plus="${dish.id}" aria-label="Добавить одну порцию">+</button>
        </div>
      </div>
      <div class="cart-item__side">
        <button class="cart-item__remove" type="button" data-remove="${dish.id}" aria-label="Удалить ${escapeHtml(dish.name)}">✕</button>
        <span class="cart-item__price">${money(dish.price * qty)}</span>
      </div>
    </div>`).join('');

  const promoInput = $('#promoInput');
  if (promoInput && state.cart.promo) promoInput.value = state.cart.promo;
  const promoHint = $('#promoHint');
  if (promoHint) {
    promoHint.classList.toggle('is-ok', state.cart.promo === PROMO);
    promoHint.classList.toggle('is-error', false);
    promoHint.textContent = state.cart.promo === PROMO
      ? 'Промокод применён: скидка 10%'
      : 'Скидка 10% по промокоду DRAGON10';
  }

  $$('.segmented__btn').forEach((btn) => {
    const active = btn.dataset.fulfil === state.cart.fulfilment;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
  const addressField = $('#addressField');
  if (addressField) addressField.hidden = state.cart.fulfilment === 'pickup';

  $('#sumSubtotal').textContent = money(totals.subtotal);
  $('#sumDiscountRow').hidden = totals.discount <= 0;
  $('#sumDiscount').textContent = '−' + money(totals.discount);
  $('#sumDeliveryLabel').textContent = state.cart.fulfilment === 'pickup' ? 'Самовывоз' : 'Доставка';
  $('#sumDelivery').textContent = state.cart.fulfilment === 'pickup'
    ? 'бесплатно'
    : (totals.delivery ? money(totals.delivery) : 'бесплатно');
  $('#sumTotal').textContent = money(totals.total);
  $('#sumBonus').textContent = '+' + totals.bonus;

  const minHint = $('#minOrderHint');
  const submit = $('#checkoutSubmit');
  if (minHint) minHint.hidden = !totals.belowMin;
  if (submit) {
    submit.disabled = totals.belowMin;
    submit.textContent = totals.belowMin ? 'Минимальный заказ 1 000 ₽' : `Оформить заказ · ${money(totals.total)}`;
  }
}

function openCart() {
  openOverlay('#cartDrawer');
  renderCart();
}

function applyPromo() {
  const input = $('#promoInput');
  const hint = $('#promoHint');
  const value = (input?.value || '').trim().toUpperCase();

  if (!value) {
    hint.textContent = 'Введите промокод';
    hint.classList.add('is-error');
    return;
  }
  if (value !== PROMO) {
    hint.textContent = 'Такого промокода нет. Попробуйте DRAGON10';
    hint.classList.add('is-error');
    hint.classList.remove('is-ok');
    return;
  }

  state.cart.promo = PROMO;
  saveCart();
  renderCart();
  toast('Промокод применён: −10%');
}

/* ------------------------------------------------------------------ оплата */

function validateField(input) {
  const field = input.closest('.field') || input.closest('.check');
  if (!field) return true;
  let ok = true;
  const value = input.type === 'checkbox' ? input.checked : String(input.value).trim();
  if (input.hasAttribute('required') && !value) ok = false;
  if (ok && input.name === 'email' && !isEmail(value)) ok = false;
  if (ok && input.type === 'tel' && !isPhone(value)) ok = false;
  if (ok && input.name === 'password' && String(value).length < 6) ok = false;
  field.classList.toggle('has-error', !ok);
  return ok;
}

function orderNumber() {
  const year = new Date().getFullYear();
  const n = Math.floor(1000 + Math.random() * 9000);
  return `ZD-${year}-${n}`;
}

function submitCheckout(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const fields = $$('input[required], select[required]', form).filter((el) => !el.closest('[hidden]'));
  const addressInput = form.elements.address;
  const needAddress = state.cart.fulfilment === 'delivery';

  let valid = true;
  fields.forEach((input) => { if (!validateField(input)) valid = false; });
  if (needAddress && !String(addressInput.value).trim()) {
    addressInput.closest('.field').classList.add('has-error');
    valid = false;
  }
  if (!valid) {
    const firstError = $('.has-error input, .has-error textarea, .has-error select', form);
    firstError?.focus();
    toast('Проверьте, пожалуйста, выделенные поля', 'error');
    return;
  }

  const totals = cartTotals();
  const number = orderNumber();
  const order = {
    number,
    date: new Date().toISOString(),
    email: state.user?.email || null,
    customer: data.name,
    phone: data.phone,
    items: totals.lines.map((l) => ({ name: l.dish.name, qty: l.qty, price: l.dish.price })),
    subtotal: totals.subtotal,
    discount: totals.discount,
    delivery: totals.delivery,
    total: totals.total,
    bonus: totals.bonus,
    fulfilment: state.cart.fulfilment,
    address: needAddress ? data.address : 'Самовывоз · Тверская, 12',
    payment: data.payment,
    time: data.time
  };

  const orders = store.read(KEYS.orders, []);
  orders.unshift(order);
  store.write(KEYS.orders, orders);

  const when = data.time && data.time !== 'Ближайшее' ? ` к ${data.time}` : '';
  $('#orderSuccessText').textContent = needAddress
    ? `Курьер приедет${when} — в среднем 45–75 минут. Мы позвоним на ${data.phone}, чтобы подтвердить заказ.`
    : `Заберите заказ${when} на Тверской, 12 через 20–25 минут. Заказ на имя ${data.name}.`;
  $('#orderSuccessCode').textContent = number;

  state.cart.items = {};
  state.cart.promo = '';
  saveCart();
  renderCart();

  $('#cartBody').hidden = true;
  $('#cartEmpty').hidden = true;
  $('#cartSuccess').hidden = false;
  form.reset();
  updateAccountUI();
}

/* ==========================================================================
   Авторизация
   ========================================================================== */

function hashPassword(password) {
  const str = 'zd::' + password;
  if (window.crypto?.subtle) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str))
      .then((buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join(''));
  }
  let hash = 5381;
  for (let i = 0; i < str.length; i++) hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  return Promise.resolve('djb2' + Math.abs(hash).toString(16));
}

function currentSession() {
  const session = store.read(KEYS.session, null);
  if (!session?.email) return null;
  const users = store.read(KEYS.users, []);
  return users.find((u) => u.email === session.email) || null;
}

function switchAuthTab(tab) {
  $$('.auth-tabs__btn').forEach((btn) => {
    const active = btn.dataset.authTab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  $('#loginForm').hidden = tab !== 'login';
  $('#registerForm').hidden = tab !== 'register';
  $('#authTitle').textContent = tab === 'register' ? 'Регистрация' : 'Вход в личный кабинет';
  const errorBox = tab === 'register' ? $('#registerError') : $('#loginError');
  [$('#loginError'), $('#registerError')].forEach((el) => { if (el) el.hidden = true; });
  if (errorBox) errorBox.hidden = true;
}

function openAuth(tab = 'login') {
  switchAuthTab(tab);
  openOverlay('#authModal');
}

function handleLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const error = $('#loginError');
  const email = String(data.email).trim().toLowerCase();

  if (!isEmail(email)) {
    error.textContent = 'Введите корректный адрес почты';
    error.hidden = false;
    return;
  }

  const users = store.read(KEYS.users, []);
  const user = users.find((u) => u.email === email);

  hashPassword(data.password).then((hash) => {
    if (!user || user.hash !== hash) {
      error.textContent = 'Почта или пароль указаны неверно';
      error.hidden = false;
      return;
    }
    store.write(KEYS.session, { email: user.email });
    finishAuth(user);
  });
}

function handleRegister(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const error = $('#registerError');
  const email = String(data.email).trim().toLowerCase();

  const inputs = $$('input[required]', form);
  let valid = true;
  inputs.forEach((input) => { if (!validateField(input)) valid = false; });
  if (!valid) {
    error.textContent = 'Заполните все поля: пароль — минимум 6 символов, телефон — не менее 10 цифр';
    error.hidden = false;
    return;
  }

  const users = store.read(KEYS.users, []);
  if (users.some((u) => u.email === email)) {
    error.textContent = 'Аккаунт с такой почтой уже существует — войдите';
    error.hidden = false;
    return;
  }

  hashPassword(data.password).then((hash) => {
    const user = {
      name: String(data.name).trim(),
      email,
      phone: String(data.phone).trim(),
      hash,
      createdAt: new Date().toISOString(),
      welcome: 300
    };
    users.push(user);
    store.write(KEYS.users, users);
    store.write(KEYS.session, { email });
    finishAuth(user);
    toast('Добро пожаловать! Начислили 300 приветственных бонусов');
  });
}

function finishAuth(user) {
  state.user = user;
  closeOverlay('#authModal');
  $('#loginError').hidden = true;
  $('#registerError').hidden = true;
  $('#loginForm').reset();
  $('#registerForm').reset();
  updateAccountUI();
  setView('account');
  renderAccount();
}

function logout() {
  localStorage.removeItem(KEYS.session);
  state.user = null;
  updateAccountUI();
  renderAccount();
  toast('Вы вышли из аккаунта');
}

function updateAccountUI() {
  state.user = currentSession();
  const label = $('#accountLabel');
  if (label) label.textContent = state.user ? state.user.name.split(' ')[0] : 'Войти';
}

/* ==========================================================================
   Личный кабинет
   ========================================================================== */

function userOrders() {
  if (!state.user) return [];
  return store.read(KEYS.orders, []).filter((o) => o.email === state.user.email);
}

function renderAccount() {
  state.user = currentSession();
  const guest = $('#accountGuest');
  const account = $('#accountUser');
  if (!guest || !account) return;

  if (!state.user) {
    guest.hidden = false;
    account.hidden = true;
    return;
  }

  guest.hidden = true;
  account.hidden = false;

  const user = state.user;
  $('#accountName').textContent = user.name;
  $('#accountAvatar').textContent = (user.name || 'Г').trim().charAt(0).toUpperCase();
  $('#accountPhone').textContent = user.phone || '—';
  $('#accountEmail').textContent = user.email;
  const since = new Date(user.createdAt || Date.now());
  $('#accountSince').textContent = 'С нами с ' + since.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

  const orders = userOrders();
  const lastAddress = orders.find((o) => o.fulfilment === 'delivery' && o.address)?.address;
  $('#accountAddress').textContent = lastAddress || 'не указан';

  const bonus = (user.welcome || 0) + orders.reduce((sum, o) => sum + (o.bonus || 0), 0);
  $('#accountBonus').textContent = bonus;

  const list = $('#ordersList');
  const empty = $('#ordersEmpty');
  empty.hidden = orders.length > 0;

  list.innerHTML = orders.map((order) => {
    const date = new Date(order.date).toLocaleDateString('ru-RU', { day: '2-digit', month: 'long', year: 'numeric' });
    const items = order.items.map((i) => `${escapeHtml(i.name)} × ${i.qty}`).join(', ');
    const mode = order.fulfilment === 'pickup' ? 'Самовывоз' : 'Доставка';
    return `
      <article class="order">
        <div class="order__head">
          <div>
            <p class="order__num">Заказ ${escapeHtml(order.number)}</p>
            <p class="order__date">${date} · ${mode} · ${escapeHtml(order.payment || '')}</p>
          </div>
          <span class="order__status">Выполнен</span>
        </div>
        <p class="order__items">${items}</p>
        <div class="order__foot">
          <span class="order__total">${money(order.total)}</span>
          <button class="btn btn--text order__repeat" type="button" data-repeat='${encodeURIComponent(JSON.stringify(order.items))}'>Повторить заказ →</button>
        </div>
      </article>`;
  }).join('');
}

function repeatOrder(encoded) {
  try {
    const items = JSON.parse(decodeURIComponent(encoded));
    items.forEach((item) => {
      const dish = DISHES.find((d) => d.name === item.name);
      if (dish) state.cart.items[dish.id] = (state.cart.items[dish.id] || 0) + item.qty;
    });
    saveCart();
    renderCart();
    openCart();
  } catch (e) { /* некорректная запись — игнорируем */ }
}

/* ==========================================================================
   Бронирование
   ========================================================================== */

function initBooking() {
  const dateInput = $('#bookingForm')?.elements.date;
  if (!dateInput) return;
  const today = new Date();
  const iso = today.toISOString().slice(0, 10);
  dateInput.min = iso;
  dateInput.value = iso;
}

function submitBooking(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const required = $$('input[required], select[required]', form);
  let valid = true;

  required.forEach((input) => {
    let ok = validateField(input);
    if (ok && input.type === 'date') {
      const chosen = new Date(input.value + 'T12:00:00');
      if (chosen < new Date(new Date().toDateString())) ok = false;
      input.closest('.field').classList.toggle('has-error', !ok);
    }
    if (!ok) valid = false;
  });

  if (!valid) {
    toast('Проверьте имя, телефон, дату и время', 'error');
    return;
  }

  const code = 'БР-' + String(Math.floor(1000 + Math.random() * 9000));
  const bookings = store.read(KEYS.bookings, []);
  bookings.unshift({ code, ...data, createdAt: new Date().toISOString() });
  store.write(KEYS.bookings, bookings);

  const date = new Date(data.date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  $('#bookingSuccessText').textContent =
    `${data.name}, ждём вас ${date} в ${data.time}. Стол на ${data.guests} ${plural(Number(String(data.guests).split('–')[0]) || 1, 'гостя', 'гостей', 'гостей')}. ` +
    `Подтвердим бронь звонком на ${data.phone} в течение 15 минут.`;
  $('#bookingSuccessCode').textContent = code;

  form.hidden = true;
  $('#bookingSuccess').hidden = false;
  $('#bookingSuccess').scrollIntoView({ behavior: 'smooth', block: 'center' });
  form.reset();
  initBooking();
  toast('Бронь создана — ждите звонка');
}

function resetBooking() {
  $('#bookingSuccess').hidden = true;
  $('#bookingForm').hidden = false;
  initBooking();
}

/* ==========================================================================
   Форма обратной связи
   ========================================================================== */

function submitContact(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const required = $$('input[required], textarea[required]', form);
  let valid = true;
  required.forEach((input) => { if (!validateField(input)) valid = false; });

  if (!valid) {
    toast('Заполните имя, контакт и сообщение', 'error');
    return;
  }
  form.reset();
  $$('.has-error', form).forEach((el) => el.classList.remove('has-error'));
  toast('Сообщение отправлено — ответим в течение дня');
}

/* ==========================================================================
   Отзывы
   ========================================================================== */

const REVIEW_MAX = 500;

function reviewList() {
  const list = store.read(KEYS.reviews, []);
  return Array.isArray(list) ? list.filter((item) => item && item.text) : [];
}

function reviewDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function renderReviews() {
  const list = reviewList();
  const host = $('#reviewsList');
  const empty = $('#reviewsEmpty');
  if (!host) return;

  host.innerHTML = list.map((review) => {
    const rating = Math.min(5, Math.max(1, Math.round(Number(review.rating) || 5)));
    return `
      <article class="review">
        <p class="review__stars" aria-label="Оценка ${rating} из 5">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</p>
        <p>«${escapeHtml(review.text)}»</p>
        <footer><strong>${escapeHtml(review.name || 'Гость')}</strong><span>Сайт ресторана · ${reviewDate(review.date)}</span></footer>
      </article>`;
  }).join('');

  if (empty) empty.hidden = list.length > 0;

  const count = list.length;
  const average = count
    ? list.reduce((sum, review) => sum + (Number(review.rating) || 0), 0) / count
    : 0;
  const averageText = count ? average.toFixed(1).replace('.', ',') : '—';
  const countText = count ? `${count} ${plural(count, 'отзыв', 'отзыва', 'отзывов')}` : 'пока нет отзывов';

  const summary = $('#reviewsSummary');
  if (summary) {
    summary.innerHTML = count
      ? `<span>${averageText}</span> из 5 · ${countText}`
      : `<span>${averageText}</span> ${countText}`;
  }

  const heroRating = $('#heroRating');
  if (heroRating) heroRating.textContent = averageText;
  const heroReviews = $('#heroReviews');
  if (heroReviews) heroReviews.textContent = count ? `${countText} на сайте` : countText;
}

function submitReview(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const name = String(data.name || '').trim();
  const text = String(data.text || '').trim().slice(0, REVIEW_MAX);
  const rating = Number(data.rating) || 0;

  const nameOk = name.length >= 2;
  const textOk = text.length >= 10;
  const ratingOk = rating >= 1 && rating <= 5;
  const consentOk = Boolean(form.elements.consent.checked);

  form.elements.name.closest('.field').classList.toggle('has-error', !nameOk);
  form.elements.text.closest('.field').classList.toggle('has-error', !textOk);
  const stars = $('.stars', form);
  if (stars) stars.classList.toggle('has-error', !ratingOk);
  form.elements.consent.closest('.check').classList.toggle('has-error', !consentOk);

  if (!nameOk || !textOk || !ratingOk || !consentOk) {
    toast('Поставьте оценку, укажите имя и отзыв от 10 символов', 'error');
    return;
  }

  const reviews = reviewList();
  reviews.unshift({
    id: 'r-' + Date.now().toString(36),
    name,
    rating,
    text,
    date: new Date().toISOString()
  });
  store.write(KEYS.reviews, reviews);

  form.reset();
  $$('.has-error', form).forEach((el) => el.classList.remove('has-error'));
  renderReviews();
  toast('Спасибо! Отзыв опубликован');
}

/* ==========================================================================
   Оверлеи
   ========================================================================== */

function lockBody() {
  document.body.classList.add('is-locked');
}

function unlockIfIdle() {
  const cartOpen = $('#cartDrawer')?.classList.contains('is-open');
  const modalOpen = $$('.modal.is-open').length > 0;
  if (!cartOpen && !modalOpen) document.body.classList.remove('is-locked');
}

function openOverlay(selector) {
  const el = $(selector);
  if (!el) return;
  el.classList.add('is-open');
  el.setAttribute('aria-hidden', 'false');
  lockBody();
  const focusable = el.querySelector('button, input, select, textarea, [tabindex="0"]');
  setTimeout(() => focusable?.focus({ preventScroll: true }), 60);
}

function closeOverlay(selector) {
  const el = $(selector);
  if (!el) return;
  el.classList.remove('is-open');
  el.setAttribute('aria-hidden', 'true');
  unlockIfIdle();
}

/* ==========================================================================
   События
   ========================================================================== */

document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-link]');
  if (link) {
    event.preventDefault();
    setView(link.dataset.link);
    closeOverlay('#cartDrawer');
    return;
  }

  const add = event.target.closest('[data-add]');
  if (add) {
    event.preventDefault();
    addToCart(add.dataset.add);
    return;
  }

  const dish = event.target.closest('[data-dish]');
  if (dish) {
    openDish(dish.dataset.dish);
    return;
  }

  const plus = event.target.closest('[data-plus]');
  if (plus) { changeQty(plus.dataset.plus, 1); return; }

  const minus = event.target.closest('[data-minus]');
  if (minus) { changeQty(minus.dataset.minus, -1); return; }

  const remove = event.target.closest('[data-remove]');
  if (remove) {
    delete state.cart.items[remove.dataset.remove];
    saveCart();
    renderCart();
    toast('Блюдо удалено из корзины');
    return;
  }

  const cat = event.target.closest('[data-cat]');
  if (cat) {
    state.category = cat.dataset.cat;
    renderMenu();
    return;
  }

  const fulfil = event.target.closest('[data-fulfil]');
  if (fulfil) {
    state.cart.fulfilment = fulfil.dataset.fulfil;
    saveCart();
    renderCart();
    return;
  }

  const authTab = event.target.closest('[data-auth-tab]');
  if (authTab) { switchAuthTab(authTab.dataset.authTab); return; }

  const authOpen = event.target.closest('[data-auth]');
  if (authOpen) { openAuth(authOpen.dataset.auth); return; }

  if (event.target.closest('[data-logout]')) { logout(); return; }

  const repeat = event.target.closest('[data-repeat]');
  if (repeat) { repeatOrder(repeat.dataset.repeat); return; }

  if (event.target.closest('[data-close-cart]')) { closeOverlay('#cartDrawer'); return; }
  if (event.target.closest('[data-close-auth]')) { closeOverlay('#authModal'); return; }
  if (event.target.closest('[data-close-dish]')) { closeOverlay('#dishModal'); return; }

  const privacy = event.target.closest('a[href="#privacy"]');
  if (privacy) {
    event.preventDefault();
    toast('Политика конфиденциальности: hello@golddragon.msk.ru');
  }
});

$('#navToggle')?.addEventListener('click', () => {
  const nav = $('#mainNav');
  const open = nav.classList.toggle('is-open');
  $('#navToggle').setAttribute('aria-expanded', String(open));
});

$('#cartBtn')?.addEventListener('click', openCart);
$('#promoApply')?.addEventListener('click', applyPromo);
$('#promoInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); applyPromo(); }
});

$('#checkoutForm')?.addEventListener('submit', submitCheckout);
$('#loginForm')?.addEventListener('submit', handleLogin);
$('#registerForm')?.addEventListener('submit', handleRegister);
$('#bookingForm')?.addEventListener('submit', submitBooking);
$('#contactForm')?.addEventListener('submit', submitContact);
$('#reviewForm')?.addEventListener('submit', submitReview);
$('#bookingAgain')?.addEventListener('click', resetBooking);

$('#accountBtn')?.addEventListener('click', () => {
  if (currentSession()) setView('account');
  else openAuth('login');
});

$('#resetMenu')?.addEventListener('click', () => {
  state.category = 'all';
  state.query = '';
  $('#menuSearch').value = '';
  renderMenu();
});

$('#menuSearch')?.addEventListener('input', (event) => {
  state.query = event.target.value;
  renderMenu();
});

$('#goToOrders')?.addEventListener('click', () => {
  closeOverlay('#cartDrawer');
  setView('account');
});

$('#copyPromo')?.addEventListener('click', async () => {
  const code = $('#promoCodeLabel')?.textContent?.trim() || PROMO;
  try {
    await navigator.clipboard.writeText(code);
    toast('Промокод скопирован: ' + code);
  } catch (e) {
    toast('Промокод: ' + code);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if ($('#cartDrawer')?.classList.contains('is-open')) closeOverlay('#cartDrawer');
  else if ($('#authModal')?.classList.contains('is-open')) closeOverlay('#authModal');
  else if ($('#dishModal')?.classList.contains('is-open')) closeOverlay('#dishModal');
});

window.addEventListener('popstate', () => {
  const name = location.hash.replace('#', '') || 'home';
  setView(name, { push: false });
});

/* ==========================================================================
   Запуск
   ========================================================================== */

function init() {
  renderPopular();
  renderTabs();
  renderMenu();
  renderCart();
  updateAccountUI();
  initBooking();
  renderReviews();

  const initial = location.hash.replace('#', '');
  setView(VIEWS.includes(initial) ? initial : 'home', { push: false });
}

init();

/* Метка для index.html: скрипты загрузились и приложение запустилось. */
window.__ZD_BOOTED = true;
