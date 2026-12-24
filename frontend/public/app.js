/* =========================================================
   RL SPORT FITNESS — Interactive Storefront Logic (79 Items)
   Currency: Peruvian Soles (S/)
   ========================================================= */

const FREE_SHIPPING_THRESHOLD = typeof FREE_SHIPPING_PEN !== 'undefined' ? FREE_SHIPPING_PEN : 250;
const STORAGE_CART_KEY = 'rl_sport_cart_v2';
const STORAGE_WISH_KEY = 'rl_sport_wish_v2';

function readStoredList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

const state = {
  cart: readStoredList(STORAGE_CART_KEY),
  wishlist: readStoredList(STORAGE_WISH_KEY),
  promoApplied: false,
  announcementIndex: 0,
  announcementPaused: false,
  announcementTimer: null,
  whatsappPhone: '',
  activeMenuTab: 'polos',
  mixTab: 'all',
  catalogFilter: 'all',
  catalogBrand: '',
  catalogSize: 'all',
  catalogSearch: '',
  catalogTitle: 'TODO EL CATÁLOGO',
  sortBy: 'featured',
  selectedProduct: null,
  selectedSize: null
};

/* ---------------- DOM HELPERS ---------------- */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

const formatMoney = (n) => (n === null || n === undefined ? 'Consultar' : `S/ ${Number(n).toFixed(2)}`);

function getDiscountPct(p) {
  if (!p.price || !p.originalPrice || p.originalPrice <= p.price) return 0;
  return Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
}

function getCategoryLabel(catId) {
  const c = CATEGORIES.find((x) => x.id === catId);
  return c ? c.name : catId;
}

function saveState() {
  localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
  localStorage.setItem(STORAGE_WISH_KEY, JSON.stringify(state.wishlist));
  updateBadges();
}

function showToast(htmlMsg) {
  const container = $('#toastContainer');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = htmlMsg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
    el.style.transition = 'all 0.22s ease';
    setTimeout(() => el.remove(), 240);
  }, 2800);
}

/* ---------------- ANNOUNCEMENT BAR ---------------- */
function initAnnouncements() {
  const textEl = $('#announcementText');
  const toggleBtn = $('#announcementToggle');
  const pauseIcon = $('#pauseIcon');
  const playIcon = $('#playIcon');

  const rotate = () => {
    if (state.announcementPaused) return;
    textEl.classList.add('fade');
    setTimeout(() => {
      state.announcementIndex = (state.announcementIndex + 1) % ANNOUNCEMENTS.length;
      textEl.innerHTML = ANNOUNCEMENTS[state.announcementIndex];
      textEl.classList.remove('fade');
    }, 240);
  };

  state.announcementTimer = setInterval(rotate, 4500);

  toggleBtn.addEventListener('click', () => {
    state.announcementPaused = !state.announcementPaused;
    pauseIcon.classList.toggle('hidden', state.announcementPaused);
    playIcon.classList.toggle('hidden', !state.announcementPaused);
    toggleBtn.setAttribute('aria-label', state.announcementPaused ? 'Reanudar anuncios' : 'Pausar anuncios');
  });

  textEl.addEventListener('click', () => {
    openCatalogView({ type: 'cat', value: 'all', title: 'TODO EL CATÁLOGO' });
  });
}

/* ---------------- QUICK CATEGORY BAR ---------------- */
function renderQuickCatBar() {
  const bar = $('#quickCatBar');
  if (!bar) return;

  const chips = CATEGORIES.map((c) => {
    const count = PRODUCTS.filter((p) => p.category === c.id).length;
    return `<button class="quick-cat-chip" type="button" data-jump-sec="sec-${c.id === 'bvds' || c.id === 'shorts' || c.id === 'conjuntos' ? 'combos' : c.id}" data-jump-tab="${c.id}">${c.name} <span>${count}</span></button>`;
  }).join('');

  bar.innerHTML = `${chips}<button class="quick-cat-chip" type="button" data-open-filter="all">Ver Todo <span>${PRODUCTS.length}</span></button>`;

  $$('[data-jump-sec]', bar).forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!$('#homeView').classList.contains('hidden')) {
        const tab = btn.dataset.jumpTab;
        if (['bvds', 'shorts', 'conjuntos'].includes(tab)) {
          renderMixCarousel(tab);
        }
        const target = document.getElementById(btn.dataset.jumpSec);
        if (target) {
          const offset = 126;
          const top = target.getBoundingClientRect().top + window.scrollY - offset;
          window.scrollTo({ top, behavior: 'smooth' });
        }
      } else {
        openCatalogView({ type: 'cat', value: btn.dataset.jumpTab, title: getCategoryLabel(btn.dataset.jumpTab).toUpperCase() });
      }
    });
  });

  $$('[data-open-filter]', bar).forEach((btn) => {
    btn.addEventListener('click', () => {
      openCatalogView({ type: 'cat', value: 'all', title: 'TODO EL CATÁLOGO (79)' });
    });
  });
}

/* ---------------- STICKY HEADER & SEARCH ---------------- */
function initHeader() {
  window.addEventListener('scroll', () => {
    $('#siteHeader').classList.toggle('scrolled', window.scrollY > 12);
  });

  $('#brandLogo').addEventListener('click', (e) => {
    e.preventDefault();
    showHomeView();
  });

  $$('.nav-link').forEach((btn) => {
    btn.addEventListener('click', () => openMegaMenu(btn.dataset.menu));
  });

  $('#mobileMenuBtn').addEventListener('click', () => openMegaMenu('explorar'));

  $('#mobileSearchBtn').addEventListener('click', () => {
    const bar = $('#mobileSearchBar');
    bar.classList.toggle('hidden');
    if (!bar.classList.contains('hidden')) $('#mobileSearchInput').focus();
  });

  const searchInput = $('#searchInput');
  const dropdown = $('#searchDropdown');

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    if (!q) {
      dropdown.classList.add('hidden');
      return;
    }
    const matches = PRODUCTS.filter((p) =>
      `${escapeHtml(p.name)} ${escapeHtml(p.subtitle)} ${p.category} ${escapeHtml(p.description)}`.toLowerCase().includes(q)
    );
    renderSearchDropdown(matches, q);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && searchInput.value.trim()) {
      e.preventDefault();
      dropdown.classList.add('hidden');
      openCatalogView({ type: 'search', value: searchInput.value.trim(), title: `BUSQUEDA: "${searchInput.value.trim().toUpperCase()}"` });
    }
  });

  $('#mobileSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      e.preventDefault();
      $('#mobileSearchBar').classList.add('hidden');
      openCatalogView({ type: 'search', value: e.target.value.trim(), title: `BUSQUEDA: "${e.target.value.trim().toUpperCase()}"` });
    }
  });

  document.addEventListener('click', (e) => {
    if (!$('#searchWrapper').contains(e.target)) dropdown.classList.add('hidden');
  });
}

function renderSearchDropdown(matches, query) {
  const dropdown = $('#searchDropdown');
  if (matches.length === 0) {
    dropdown.innerHTML = `<div class="search-drop-title">Sin resultados para "${escapeHtml(query)}"</div><p style="font-size:12px;color:#ACABAC;margin:4px 4px 6px;">Prueba buscar "Onix", "Batman", "YoungLA", "Calacas" o "BVDs".</p>`;
    dropdown.classList.remove('hidden');
    return;
  }

  const top = matches.slice(0, 6);
  dropdown.innerHTML = `
    <div class="search-drop-title">${matches.length} producto${matches.length > 1 ? 's' : ''} encontrado${matches.length > 1 ? 's' : ''}</div>
    ${top.map((p) => `
      <button type="button" class="search-result-item" data-open-product="${escapeHtml(p.id)}">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
        <div class="search-result-meta">
          <div class="search-result-name">${escapeHtml(p.name)}</div>
          <div class="search-result-sub">${getCategoryLabel(p.category)} · ${escapeHtml(p.subtitle)}</div>
        </div>
        <span class="search-result-price">${formatMoney(p.price)}</span>
      </button>
    `).join('')}
    <button type="button" class="search-all-btn" id="searchSeeAllBtn">Ver todos los resultados (${matches.length})</button>
  `;
  dropdown.classList.remove('hidden');

  $$('[data-open-product]', dropdown).forEach((btn) => {
    btn.addEventListener('click', () => {
      dropdown.classList.add('hidden');
      openProductModal(btn.dataset.openProduct);
    });
  });

  $('#searchSeeAllBtn').addEventListener('click', () => {
    dropdown.classList.add('hidden');
    openCatalogView({ type: 'search', value: query, title: `BUSQUEDA: "${query.toUpperCase()}"` });
  });
}

/* ---------------- MEGA MENU DRAWER ---------------- */
function openMegaMenu(tab = 'explorar') {
  state.activeMenuTab = tab;
  closeAllOverlays();
  $('#menuBackdrop').classList.remove('hidden');
  requestAnimationFrame(() => {
    $('#menuBackdrop').classList.add('open');
    $('#megaDrawer').classList.add('open');
    $('#megaDrawer').setAttribute('aria-hidden', 'false');
    document.body.classList.add('lock-scroll');
  });
  renderMegaMenu(tab);
}

function closeMegaMenu() {
  $('#menuBackdrop').classList.remove('open');
  $('#megaDrawer').classList.remove('open');
  $('#megaDrawer').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('lock-scroll');
  $$('.nav-link').forEach((n) => n.classList.remove('active'));
  setTimeout(() => {
    if (!$('#megaDrawer').classList.contains('open')) $('#menuBackdrop').classList.add('hidden');
  }, 280);
}

function renderMegaMenu(tab) {
  state.activeMenuTab = tab;
  $$('.mega-tab').forEach((t) => t.classList.toggle('active', t.dataset.menuTab === tab));
  $$('.nav-link').forEach((n) => n.classList.toggle('active', n.dataset.menu === tab));

  const data = MEGA_MENU_DATA[tab] || MEGA_MENU_DATA.explorar;
  const body = $('#megaDrawerBody');
  const promos = $('#megaDrawerPromos');

  body.innerHTML = data.items.map((item, idx) => `
    <button class="mega-item" type="button" data-mega-idx="${idx}">
      <span>${item.label}</span>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="9 18 15 12 9 6"></polyline>
      </svg>
    </button>
  `).join('');

  $$('[data-mega-idx]', body).forEach((btn) => {
    const item = data.items[Number(btn.dataset.megaIdx)];
    btn.addEventListener('click', () => {
      closeMegaMenu();
      openCatalogView(item.target);
    });
  });

  promos.innerHTML = data.promos.map((p, idx) => `
    <button class="mega-promo-card" type="button" data-promo-idx="${idx}">
      <img src="${escapeHtml(p.image)}" alt="${p.label}" />
      <div class="mega-promo-overlay">
        <span class="mega-promo-label">${p.label}</span>
        <span class="mega-promo-sub">${p.sub} →</span>
      </div>
    </button>
  `).join('');

  $$('[data-promo-idx]', promos).forEach((btn) => {
    const p = data.promos[Number(btn.dataset.promoIdx)];
    btn.addEventListener('click', () => {
      closeMegaMenu();
      openCatalogView(p.filter);
    });
  });
}

function initMegaMenu() {
  $$('.mega-tab').forEach((tab) => {
    tab.addEventListener('click', () => renderMegaMenu(tab.dataset.menuTab));
  });
  $('#menuCloseBtn').addEventListener('click', closeMegaMenu);
  $('#menuBackdrop').addEventListener('click', closeMegaMenu);
}

/* ---------------- PRODUCT CARD COMPONENT ---------------- */
function createProductCardHTML(p) {
  const isWished = state.wishlist.includes(p.id);
  const isSoldOut = p.status === 'agotado';
  const isConsult = p.price === null || p.price === undefined;
  const pct = getDiscountPct(p);

  let badgeLabel = p.promo || '';
  let badgeClass = p.status;
  if (!badgeLabel) {
    if (p.status === 'agotado') badgeLabel = 'Agotado';
    else if (p.status === 'nuevo') badgeLabel = 'Nuevo';
    else if (p.status === 'oferta') badgeLabel = 'Oferta';
    else badgeLabel = 'Destacado';
  }

  const quickActionHTML = isSoldOut
    ? `<button type="button" class="sold-out-bar" data-notify="${escapeHtml(p.id)}">Consultar disponibilidad</button>`
    : isConsult
      ? `<button type="button" class="sold-out-bar" data-open-product="${escapeHtml(p.id)}">Ver detalles / Consultar</button>`
      : `
        <div class="quick-size-overlay" aria-label="Añadir talla rápida">
          <div class="quick-size-label">Añadir talla rápida</div>
          <div class="quick-size-grid">
            ${p.sizes.map((size) => {
              const disabled = p.outOfStockSizes.includes(size);
              return `<button type="button" class="quick-size-btn" data-quick-add="${escapeHtml(p.id)}" data-size="${escapeHtml(size)}" ${disabled ? 'disabled' : ''}>${escapeHtml(size)}</button>`;
            }).join('')}
          </div>
        </div>
      `;

  return `
    <article class="product-card" data-product-card="${escapeHtml(p.id)}">
      <div class="card-media" data-open-product="${escapeHtml(p.id)}">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="card-img" loading="lazy" />
        ${pct > 0 && !isSoldOut ? `<span class="discount-pill">-${pct}%</span>` : ''}
        <button class="card-wishlist ${isWished ? 'active' : ''}" type="button" data-wish-toggle="${escapeHtml(p.id)}" aria-label="Guardar en favoritos">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path>
          </svg>
        </button>
        <span class="status-badge ${badgeClass} quick-size-active-hide">${badgeLabel}</span>
        ${quickActionHTML}
      </div>
      <div class="card-info">
        <div class="card-top-row">
          <h3 class="card-title" data-open-product="${escapeHtml(p.id)}">${escapeHtml(p.name)}</h3>
          <span class="card-rating" title="${p.reviews} reseñas">
            <svg viewBox="0 0 24 24" width="12" height="12"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"></polygon></svg>
            ${Number(p.rating || 0).toFixed(Number(p.rating || 0) % 1 === 0 ? 0 : 1)}
          </span>
        </div>
        <p class="card-sub">${escapeHtml(p.subtitle)}</p>
        <div class="card-price-row">
          <p class="card-price">${formatMoney(p.price)}</p>
          ${p.originalPrice ? `<span class="card-price-old">${formatMoney(p.originalPrice)}</span>` : ''}
        </div>
      </div>
    </article>
  `;
}

function bindCardEvents(container) {
  $$('[data-open-product]', container).forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.card-wishlist') || e.target.closest('.quick-size-overlay') || e.target.closest('.sold-out-bar')) return;
      openProductModal(el.dataset.openProduct);
    });
  });

  $$('[data-wish-toggle]', container).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleWishlist(btn.dataset.wishToggle);
    });
  });

  $$('[data-quick-add]', container).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      addToCart(btn.dataset.quickAdd, btn.dataset.size, true);
    });
  });

  $$('[data-notify]', container).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const prod = PRODUCTS.find((p) => p.id === btn.dataset.notify);
      contactStore(`Hola, quisiera consultar cuándo estará disponible ${prod.name}.`);
    });
  });
}

/* ---------------- RENDER HOME CAROUSELS ---------------- */
function renderHomeCarousels() {
  const map = [
    ['#compCarousel', 'compresores'],
    ['#polosCarousel', 'polos'],
    ['#pantCarousel', 'pantalones'],
    ['#polerasCarousel', 'poleras'],
    ['#accessoriesCarousel', 'accesorios']
  ];

  map.forEach(([sel, cat]) => {
    const el = $(sel);
    if (!el) return;
    el.innerHTML = PRODUCTS.filter((p) => p.category === cat).map(createProductCardHTML).join('');
    bindCardEvents(el);
  });

  renderMixCarousel(state.mixTab);
}

function renderMixCarousel(tab) {
  state.mixTab = tab;
  $$('[data-mix-tab]').forEach((b) => {
    const active = b.dataset.mixTab === tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });

  const el = $('#mixCarousel');
  const list = tab === 'all'
    ? PRODUCTS.filter((p) => ['bvds', 'shorts', 'conjuntos'].includes(p.category))
    : PRODUCTS.filter((p) => p.category === tab);

  el.innerHTML = list.map(createProductCardHTML).join('');
  bindCardEvents(el);
  el.scrollLeft = 0;
}

function initCarousels() {
  $$('[data-carousel-prev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = document.getElementById(btn.dataset.carouselPrev);
      el.scrollBy({ left: -Math.max(el.clientWidth * 0.72, 320), behavior: 'smooth' });
    });
  });
  $$('[data-carousel-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = document.getElementById(btn.dataset.carouselNext);
      el.scrollBy({ left: Math.max(el.clientWidth * 0.72, 320), behavior: 'smooth' });
    });
  });

  $$('[data-mix-tab]').forEach((btn) => {
    btn.addEventListener('click', () => renderMixCarousel(btn.dataset.mixTab));
  });
}

/* ---------------- CATALOG / FILTER VIEW ---------------- */
function renderCategoryFilterPills() {
  const wrap = $('#categoryFilterPills');
  if (!wrap) return;

  const pills = [
    { id: 'all', label: `Todo (${PRODUCTS.length})` },
    ...CATEGORIES.map((c) => ({ id: c.id, label: `${c.name} (${PRODUCTS.filter((p) => p.category === c.id).length})` })),
    { id: 'agotado', label: `Agotados (${PRODUCTS.filter((p) => p.status === 'agotado').length})` }
  ];

  wrap.innerHTML = pills.map((pl) => `<button class="filter-pill" data-cat-filter="${pl.id}" type="button">${pl.label}</button>`).join('');

  $$('[data-cat-filter]', wrap).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catalogSearch = '';
      state.catalogBrand = '';
      state.catalogFilter = btn.dataset.catFilter;
      state.catalogTitle = btn.dataset.catFilter === 'all'
        ? 'TODO EL CATÁLOGO'
        : btn.dataset.catFilter === 'agotado'
          ? 'PRODUCTOS AGOTADOS'
          : getCategoryLabel(btn.dataset.catFilter).toUpperCase();
      renderCatalog();
    });
  });
}

function showHomeView() {
  $('#catalogView').classList.add('hidden');
  $('#homeView').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openCatalogView(config = { type: 'cat', value: 'all', title: 'TODO EL CATÁLOGO' }) {
  state.catalogSize = 'all';
  state.catalogSearch = '';
  state.catalogBrand = config.brand || '';
  state.catalogTitle = config.title || 'CATÁLOGO RL SPORT FITNESS';

  if (config.type === 'search') {
    state.catalogFilter = config.category || 'all';
    state.catalogSearch = config.value;
  } else if (config.type === 'brand') {
    state.catalogFilter = config.category || 'all';
    state.catalogBrand = config.value;
  } else if (config.type === 'status') {
    state.catalogFilter = config.value;
  } else {
    state.catalogFilter = config.value || 'all';
  }

  $('#homeView').classList.add('hidden');
  $('#catalogView').classList.remove('hidden');
  renderCatalog();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderCatalog() {
  $('#catalogTitle').textContent = state.catalogTitle;

  $$('[data-cat-filter]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.catFilter === state.catalogFilter && !state.catalogSearch && !state.catalogBrand);
  });
  $$('[data-size-filter]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.sizeFilter === state.catalogSize);
  });

  let list = [...PRODUCTS];

  if (state.catalogFilter !== 'all') {
    if (state.catalogFilter === 'agotado') {
      list = list.filter((p) => p.status === 'agotado');
    } else {
      list = list.filter((p) => p.category === state.catalogFilter);
    }
  }
  if (state.catalogBrand) {
    list = list.filter((p) => p.brand === state.catalogBrand);
  }
  if (state.catalogSearch) {
    const q = state.catalogSearch.toLowerCase();
    list = list.filter((p) =>
      `${escapeHtml(p.name)} ${escapeHtml(p.subtitle)} ${p.category} ${escapeHtml(p.description)}`.toLowerCase().includes(q)
    );
  }

  if (state.catalogSize !== 'all') {
    list = list.filter((p) => p.sizes.includes(state.catalogSize) && !p.outOfStockSizes.includes(state.catalogSize));
  }

  switch (state.sortBy) {
    case 'price-asc':
      list.sort((a, b) => (a.price ?? 9999) - (b.price ?? 9999));
      break;
    case 'price-desc':
      list.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
      break;
    case 'rating':
      list.sort((a, b) => b.rating - a.rating);
      break;
    case 'newest':
      list.sort((a, b) => (b.status === 'nuevo' ? 1 : 0) - (a.status === 'nuevo' ? 1 : 0));
      break;
    default:
      break;
  }

  $('#catalogCount').textContent = `${list.length} producto${list.length !== 1 ? 's' : ''}`;

  const grid = $('#catalogGrid');
  if (list.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>Sin coincidencias</h3>
        <p>Prueba quitando algún filtro o explorando otra categoría.</p>
        <button class="btn btn-yellow" type="button" id="resetFiltersBtn" style="margin-top:14px;">Ver todo</button>
      </div>
    `;
    $('#resetFiltersBtn').addEventListener('click', () => {
      openCatalogView({ type: 'cat', value: 'all', title: 'TODO EL CATÁLOGO' });
    });
    return;
  }

  grid.innerHTML = list.map(createProductCardHTML).join('');
  bindCardEvents(grid);
}

function initCatalogControls() {
  renderCategoryFilterPills();
  $('#backHomeBtn').addEventListener('click', showHomeView);

  $$('[data-size-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catalogSize = btn.dataset.sizeFilter;
      renderCatalog();
    });
  });

  $('#sortSelect').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderCatalog();
  });

  $$('[data-open-filter]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = el.dataset.openFilter;
      const catObj = CATEGORIES.find((c) => c.id === val);
      const title = val === 'all' ? 'TODO EL CATÁLOGO (79)' : catObj ? catObj.title : val.toUpperCase();
      openCatalogView({ type: 'cat', value: val, title });
    });
  });

  $$('[data-toast]').forEach((el) => {
    el.addEventListener('click', () => showToast(el.dataset.toast));
  });
}

/* ---------------- WISHLIST ---------------- */
function toggleWishlist(productId) {
  const idx = state.wishlist.indexOf(productId);
  const prod = PRODUCTS.find((p) => p.id === productId);
  if (idx >= 0) {
    state.wishlist.splice(idx, 1);
    showToast(`Eliminado de favoritos: <strong>${escapeHtml(prod.name)}</strong>`);
  } else {
    state.wishlist.push(productId);
    showToast(`Guardado en favoritos: <strong>${escapeHtml(prod.name)}</strong>`);
  }
  saveState();
  syncWishlistIcons();
  renderWishlistDrawer();
}

function syncWishlistIcons() {
  $$('[data-wish-toggle]').forEach((btn) => {
    btn.classList.toggle('active', state.wishlist.includes(btn.dataset.wishToggle));
  });
  if (state.selectedProduct) {
    const mw = $('#modalWishBtn');
    if (mw) mw.classList.toggle('active', state.wishlist.includes(state.selectedProduct.id));
  }
}

function openWishlistDrawer() {
  closeAllOverlays();
  renderWishlistDrawer();
  $('#wishlistBackdrop').classList.remove('hidden');
  requestAnimationFrame(() => {
    $('#wishlistBackdrop').classList.add('open');
    $('#wishlistDrawer').classList.add('open');
    $('#wishlistDrawer').setAttribute('aria-hidden', 'false');
    document.body.classList.add('lock-scroll');
  });
}

function closeWishlistDrawer() {
  $('#wishlistBackdrop').classList.remove('open');
  $('#wishlistDrawer').classList.remove('open');
  $('#wishlistDrawer').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('lock-scroll');
  setTimeout(() => {
    if (!$('#wishlistDrawer').classList.contains('open')) $('#wishlistBackdrop').classList.add('hidden');
  }, 280);
}

function renderWishlistDrawer() {
  $('#wishlistHeaderCount').textContent = `(${state.wishlist.length})`;
  const container = $('#wishlistItemsContainer');

  if (state.wishlist.length === 0) {
    container.innerHTML = `
      <div class="drawer-empty">
        <h4>Tu lista está vacía</h4>
        <p>Toca el corazón en tus prendas favoritas de RL SPORT FITNESS para guardarlas aquí.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = state.wishlist.map((id) => {
    const p = PRODUCTS.find((item) => item.id === id);
    if (!p) return '';
    return `
      <div class="drawer-item">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
        <div class="drawer-item-info">
          <h4 class="drawer-item-title">${escapeHtml(p.name)}</h4>
          <span class="drawer-item-meta">${getCategoryLabel(p.category)} · ${escapeHtml(p.subtitle)}</span>
          <span class="drawer-item-price">${formatMoney(p.price)}</span>
          <div class="drawer-item-actions">
            <button type="button" class="btn btn-yellow" style="padding:7px 14px;font-size:11px;" data-wish-to-cart="${escapeHtml(p.id)}">
              ${p.status === 'agotado' ? 'Agotado' : p.price === null ? 'Consultar' : 'Añadir'}
            </button>
            <button type="button" class="remove-btn" data-wish-remove="${escapeHtml(p.id)}">Quitar</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  $$('[data-wish-remove]', container).forEach((btn) => {
    btn.addEventListener('click', () => toggleWishlist(btn.dataset.wishRemove));
  });

  $$('[data-wish-to-cart]', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PRODUCTS.find((item) => item.id === btn.dataset.wishToCart);
      if (p.status === 'agotado') {
        showToast('Este artículo está agotado temporalmente');
        return;
      }
      if (p.price === null) {
        openProductModal(p.id);
        return;
      }
      const firstAvail = p.sizes.find((s) => !p.outOfStockSizes.includes(s)) || p.sizes[0];
      addToCart(p.id, firstAvail, true);
    });
  });
}

/* ---------------- SHOPPING CART ---------------- */
function addToCart(productId, size, openDrawer = false) {
  const prod = PRODUCTS.find((p) => p.id === productId);
  if (!prod || prod.price === null) return;

  const existing = state.cart.find((item) => item.id === productId && item.size === size);
  if (existing) existing.qty += 1;
  else state.cart.push({ id: productId, size, qty: 1 });

  saveState();
  renderCartDrawer();
  showToast(`Añadido: <strong>${escapeHtml(prod.name)}</strong> (Talla ${escapeHtml(size)})`);
  if (openDrawer) openCartDrawer();
}

function updateCartQty(productId, size, delta) {
  const idx = state.cart.findIndex((i) => i.id === productId && i.size === size);
  if (idx < 0) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
  saveState();
  renderCartDrawer();
}

function removeFromCart(productId, size) {
  state.cart = state.cart.filter((i) => !(i.id === productId && i.size === size));
  saveState();
  renderCartDrawer();
}

function openCartDrawer() {
  closeAllOverlays();
  renderCartDrawer();
  $('#cartBackdrop').classList.remove('hidden');
  requestAnimationFrame(() => {
    $('#cartBackdrop').classList.add('open');
    $('#cartDrawer').classList.add('open');
    $('#cartDrawer').setAttribute('aria-hidden', 'false');
    document.body.classList.add('lock-scroll');
  });
}

function closeCartDrawer() {
  $('#cartBackdrop').classList.remove('open');
  $('#cartDrawer').classList.remove('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('lock-scroll');
  setTimeout(() => {
    if (!$('#cartDrawer').classList.contains('open')) $('#cartBackdrop').classList.add('hidden');
  }, 280);
}

function renderCartDrawer() {
  const totalItems = state.cart.reduce((sum, i) => sum + i.qty, 0);
  $('#cartHeaderCount').textContent = `(${totalItems})`;

  const container = $('#cartItemsContainer');
  const footer = $('#cartFooter');

  if (state.cart.length === 0) {
    container.innerHTML = `
      <div class="drawer-empty">
        <h4>Tu bolsa está vacía</h4>
        <p>Añade tus prendas RL SPORT FITNESS en oro, plata y negro para comenzar.</p>
        <button type="button" class="btn btn-yellow" id="cartExploreBtn" style="margin-top:16px;">Explorar catálogo</button>
      </div>
    `;
    footer.classList.add('hidden');
    $('#shippingProgressText').innerHTML = `Te faltan <strong>${formatMoney(FREE_SHIPPING_THRESHOLD)}</strong> para envío gratis`;
    $('#shippingProgressFill').style.width = '0%';
    $('#cartExploreBtn').addEventListener('click', () => {
      closeCartDrawer();
      openCatalogView({ type: 'cat', value: 'all', title: 'TODO EL CATÁLOGO' });
    });
    return;
  }

  footer.classList.remove('hidden');
  let subtotal = 0;

  container.innerHTML = state.cart.map((item) => {
    const p = PRODUCTS.find((prod) => prod.id === item.id);
    if (!p || p.price === null) return '';
    const lineTotal = p.price * item.qty;
    subtotal += lineTotal;
    return `
      <div class="drawer-item">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
        <div class="drawer-item-info">
          <h4 class="drawer-item-title">${escapeHtml(p.name)}</h4>
          <span class="drawer-item-meta">${getCategoryLabel(p.category)} · Talla <strong>${escapeHtml(item.size)}</strong></span>
          <span class="drawer-item-price">${formatMoney(lineTotal)}</span>
          <div class="drawer-item-actions">
            <div class="qty-control">
              <button type="button" class="qty-btn" data-qty-dec="${escapeHtml(p.id)}" data-size="${escapeHtml(item.size)}" aria-label="Disminuir">−</button>
              <span class="qty-val">${item.qty}</span>
              <button type="button" class="qty-btn" data-qty-inc="${escapeHtml(p.id)}" data-size="${escapeHtml(item.size)}" aria-label="Aumentar">+</button>
            </div>
            <button type="button" class="remove-btn" data-cart-remove="${escapeHtml(p.id)}" data-size="${escapeHtml(item.size)}">Eliminar</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  $$('[data-qty-dec]', container).forEach((b) => b.addEventListener('click', () => updateCartQty(b.dataset.qtyDec, b.dataset.size, -1)));
  $$('[data-qty-inc]', container).forEach((b) => b.addEventListener('click', () => updateCartQty(b.dataset.qtyInc, b.dataset.size, 1)));
  $$('[data-cart-remove]', container).forEach((b) => b.addEventListener('click', () => removeFromCart(b.dataset.cartRemove, b.dataset.size)));

  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const pct = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  $('#shippingProgressFill').style.width = `${pct}%`;
  $('#shippingProgressText').innerHTML = remaining > 0
    ? `Te faltan <strong>${formatMoney(remaining)}</strong> para envío gratis`
    : `🎉 <strong>¡Tienes envío gratis en tu pedido!</strong>`;

  const discount = state.promoApplied ? subtotal * 0.1 : 0;
  const total = subtotal - discount;
  $('#cartSubtotal').textContent = formatMoney(subtotal);
  $('#discountRow').classList.toggle('hidden', !state.promoApplied);
  $('#cartDiscount').textContent = `-${formatMoney(discount)}`;
  $('#cartTotal').textContent = formatMoney(total);
}

/* ---------------- PRODUCT DETAIL MODAL ---------------- */
function openProductModal(productId) {
  const prod = PRODUCTS.find((p) => p.id === productId);
  if (!prod) return;
  closeAllOverlays();

  state.selectedProduct = prod;
  state.selectedSize = prod.sizes.find((s) => !prod.outOfStockSizes.includes(s)) || null;
  const isWished = state.wishlist.includes(prod.id);
  const isSoldOut = prod.status === 'agotado';
  const isConsult = prod.price === null;
  const photos = Array.isArray(prod.images) && prod.images.length ? prod.images.slice(0, 3) : [prod.image];

  $('#productModalContent').innerHTML = `
    <div class="modal-img-wrap">
      <img id="productMainPhoto" src="${escapeHtml(photos[0])}" alt="${escapeHtml(prod.name)} · Foto 1" />
      ${photos.length > 1 ? '<div class="product-photo-thumbs" aria-label="Fotos del producto">' + photos.map((photo, index) => '<button type="button" data-product-photo="' + index + '" aria-label="Ver foto ' + (index + 1) + '" aria-pressed="' + (index === 0) + '"><img src="' + escapeHtml(photo) + '" alt="Foto ' + (index + 1) + '" loading="lazy" /></button>').join('') + '</div>' : ''}
      ${prod.promo ? `<span class="status-badge ${escapeHtml(prod.status)}">${escapeHtml(prod.promo)}</span>` : ''}
    </div>
    <div class="modal-details">
      <span class="modal-kicker">RL SPORT FITNESS · ${getCategoryLabel(prod.category).toUpperCase()}</span>
      <h2 class="modal-title" id="modalProductTitle">${escapeHtml(prod.name)}</h2>
      <div class="modal-meta">
        <span>${escapeHtml(prod.subtitle)}</span>
        <span class="card-rating">
          <svg viewBox="0 0 24 24" width="13" height="13"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"></polygon></svg>
          ${prod.rating.toFixed(1)} (${prod.reviews})
        </span>
      </div>
      <div class="card-price-row">
        <div class="modal-price">${formatMoney(prod.price)}</div>
        ${prod.originalPrice ? `<span class="card-price-old" style="font-size:16px;">${formatMoney(prod.originalPrice)}</span>` : ''}
      </div>
      <p class="modal-desc">${escapeHtml(prod.description)}</p>

      <div>
        <div class="modal-sizes-header">
          <span>Selecciona tu talla</span>
          <span style="color:#ACABAC;">${state.selectedSize ? `Seleccionada: ${state.selectedSize}` : 'Sin stock'}</span>
        </div>
        <div class="modal-size-grid" style="margin-top:8px;">
          ${prod.sizes.map((size) => {
            const disabled = prod.outOfStockSizes.includes(size);
            const selected = state.selectedSize === size;
            return `<button type="button" class="modal-size-btn ${selected ? 'selected' : ''}" data-modal-size="${escapeHtml(size)}" ${disabled ? 'disabled' : ''}>${escapeHtml(size)}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn ${isSoldOut ? 'btn-dark' : 'btn-yellow'} btn-full" id="modalAddCartBtn">
          ${isSoldOut ? 'CONSULTAR DISPONIBILIDAD' : isConsult ? 'CONSULTAR PRECIO' : 'AÑADIR A LA BOLSA'}
        </button>
        <button type="button" class="modal-wish-btn ${isWished ? 'active' : ''}" id="modalWishBtn" aria-label="Favoritos">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path>
          </svg>
        </button>
      </div>

      <ul class="modal-features">
        ${prod.features.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
      </ul>
    </div>
  `;

  $$('[data-product-photo]').forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.productPhoto);
      $('#productMainPhoto').src = photos[index];
      $('#productMainPhoto').alt = prod.name + ' · Foto ' + (index + 1);
      $$('[data-product-photo]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    });
  });

  $$('[data-modal-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedSize = btn.dataset.modalSize;
      $$('[data-modal-size]').forEach((b) => b.classList.toggle('selected', b.dataset.modalSize === state.selectedSize));
      $('.modal-sizes-header span:last-child').textContent = `Seleccionada: ${state.selectedSize}`;
    });
  });

  $('#modalAddCartBtn').addEventListener('click', () => {
    if (isSoldOut) {
      contactStore(`Hola, quisiera consultar cuándo estará disponible ${prod.name}.`);
      return;
    }
    if (isConsult) {
      contactStore(`Hola, quisiera consultar el precio y las tallas disponibles de ${prod.name}.`);
      return;
    }
    if (!state.selectedSize) {
      showToast('Por favor selecciona una talla disponible');
      return;
    }
    addToCart(prod.id, state.selectedSize, true);
  });

  $('#modalWishBtn').addEventListener('click', () => toggleWishlist(prod.id));

  $('#productModalBackdrop').classList.remove('hidden');
  document.body.classList.add('lock-scroll');
}

function closeProductModal() {
  $('#productModalBackdrop').classList.add('hidden');
  document.body.classList.remove('lock-scroll');
  state.selectedProduct = null;
}

/* ---------------- ACCOUNT & CHECKOUT MODALS ---------------- */
function openAccountModal() {
  closeAllOverlays();
  $('#accountModalBackdrop').classList.remove('hidden');
  document.body.classList.add('lock-scroll');
}

function closeAccountModal() {
  $('#accountModalBackdrop').classList.add('hidden');
  document.body.classList.remove('lock-scroll');
}

function contactStore(message) {
  if (!/^\d{8,15}$/.test(state.whatsappPhone)) {
    showToast('No se pudo cargar el contacto del vendedor. Recarga la página para intentarlo de nuevo.');
    return;
  }
  window.location.assign(`https://wa.me/${state.whatsappPhone}?text=${encodeURIComponent(message)}`);
}

function closeAllOverlays() {
  $('#menuBackdrop').classList.add('hidden');
  $('#menuBackdrop').classList.remove('open');
  $('#megaDrawer').classList.remove('open');

  $('#cartBackdrop').classList.add('hidden');
  $('#cartBackdrop').classList.remove('open');
  $('#cartDrawer').classList.remove('open');

  $('#wishlistBackdrop').classList.add('hidden');
  $('#wishlistBackdrop').classList.remove('open');
  $('#wishlistDrawer').classList.remove('open');

  $('#productModalBackdrop').classList.add('hidden');
  $('#accountModalBackdrop').classList.add('hidden');
  document.body.classList.remove('lock-scroll');
}

/* ---------------- BADGES & EVENT BINDINGS ---------------- */
function updateBadges() {
  const cartQty = state.cart.reduce((s, i) => s + i.qty, 0);
  const cBadge = $('#cartBadge');
  cBadge.textContent = cartQty;
  cBadge.classList.toggle('hidden', cartQty === 0);

  const wBadge = $('#wishlistBadge');
  wBadge.textContent = state.wishlist.length;
  wBadge.classList.toggle('hidden', state.wishlist.length === 0);
}

function initDrawersAndModals() {
  $('#cartBtn').addEventListener('click', openCartDrawer);
  $('#cartCloseBtn').addEventListener('click', closeCartDrawer);
  $('#cartBackdrop').addEventListener('click', closeCartDrawer);

  $('#wishlistBtn').addEventListener('click', openWishlistDrawer);
  $('#wishlistCloseBtn').addEventListener('click', closeWishlistDrawer);
  $('#wishlistBackdrop').addEventListener('click', closeWishlistDrawer);

  $('#accountBtn')?.addEventListener('click', openAccountModal);
  $('#footerAccountBtn').addEventListener('click', openAccountModal);
  $('#accountModalClose').addEventListener('click', closeAccountModal);
  $('#accountModalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('#accountModalBackdrop')) closeAccountModal();
  });

  $('#productModalClose').addEventListener('click', closeProductModal);
  $('#productModalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('#productModalBackdrop')) closeProductModal();
  });

  $('#promoForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('#promoInput').value.trim().toUpperCase();
    const fb = $('#promoFeedback');
    if (code === 'RL10') {
      state.promoApplied = true;
      fb.textContent = '✓ Código RL10 aplicado: 10% de descuento';
      fb.className = 'promo-feedback ok';
      renderCartDrawer();
    } else {
      state.promoApplied = false;
      fb.textContent = 'Código inválido. Prueba con RL10.';
      fb.className = 'promo-feedback err';
      renderCartDrawer();
    }
  });

  $('#checkoutBtn').addEventListener('click', () => {
    if (!/^\d{8,15}$/.test(state.whatsappPhone)) {
      showToast('El vendedor aún no configuró su número de WhatsApp.');
      return;
    }

    const items = state.cart.map((item) => {
      const product = PRODUCTS.find((entry) => entry.id === item.id);
      if (!product || product.price === null) return null;
      return {
        product,
        size: item.size,
        quantity: item.qty,
        lineTotal: product.price * item.qty
      };
    }).filter(Boolean);

    if (!items.length) {
      showToast('Tu bolsa no tiene productos disponibles para consultar.');
      return;
    }

    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const discount = state.promoApplied ? subtotal * 0.1 : 0;
    const total = subtotal - discount;
    const lines = items.map(({ product, size, quantity, lineTotal }) =>
      `• ${product.name} | Talla ${escapeHtml(size)} | Cant. ${quantity} | ${formatMoney(lineTotal)}`
    );
    const message = [
      'Hola, quiero consultar y coordinar esta compra con RL SPORT FITNESS:',
      '',
      ...lines,
      '',
      `Subtotal estimado: ${formatMoney(subtotal)}`,
      ...(discount ? [`Descuento RL10: -${formatMoney(discount)}`] : []),
      `Total estimado: ${formatMoney(total)}`,
      '',
      'Quedo atento para confirmar disponibilidad, envío y forma de pago. Entiendo que todavía no se ha realizado ningún pago.'
    ].join('\n');

    window.location.assign(`https://wa.me/${state.whatsappPhone}?text=${encodeURIComponent(message)}`);
  });

  $('#accountContactBtn').addEventListener('click', () => contactStore('Hola, quisiera ayuda para comprar en RL SPORT FITNESS.'));
  $$('[data-store-contact]').forEach((button) => {
    button.addEventListener('click', () => contactStore(button.dataset.storeContact));
  });
  $('#showPromoBtn').addEventListener('click', () => {
    state.promoApplied = true;
    openCartDrawer();
    showToast('Cupón RL10 aplicado: 10% de descuento en el total estimado.');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllOverlays();
  });
}

/* ---------------- BOOTSTRAP ---------------- */
document.addEventListener('DOMContentLoaded', async () => {
  let productsLoadedFromApi = false;
  try {
    const response = await fetch('/api/products');
    if (!response.ok) throw new Error(`API respondió ${response.status}`);
    const products = await response.json();
    if (!Array.isArray(products)) throw new Error('Respuesta inválida de productos');
    PRODUCTS.splice(0, PRODUCTS.length, ...products);
    productsLoadedFromApi = true;
  } catch (error) {
    console.warn('No se pudo conectar con la base de datos; se muestra el catálogo inicial.', error);
  }

  try {
    const settingsResponse = await fetch('/api/store-config');
    if (settingsResponse.ok) {
      const settings = await settingsResponse.json();
      state.whatsappPhone = settings.whatsappPhone || '';
    }
  } catch (error) {
    console.warn('No se pudo cargar el contacto de ventas.', error);
  }

  initAnnouncements();
  initHeader();
  renderQuickCatBar();
  initMegaMenu();
  renderHomeCarousels();
  initCarousels();
  initCatalogControls();
  initDrawersAndModals();
  updateBadges();
  if (!productsLoadedFromApi) showToast('Sin conexión a la base de datos; se muestra el catálogo inicial.');
});
