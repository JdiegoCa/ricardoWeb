const ADMIN_TOKEN_KEY = 'rl_sport_admin_token';
const productForm = document.querySelector('#productForm');
const productList = document.querySelector('#productList');
const productSearch = document.querySelector('#productSearch');
const categoryFilter = document.querySelector('#categoryFilter');
const categorySelect = document.querySelector('#productCategory');
const formMessage = document.querySelector('#formMessage');
const productPhotos = document.querySelector('#productPhotos');
let photoSlots = ['', '', ''];
let photoFiles = [null, null, null];
const defaultImage = 'assets/men-tee-stealth.jpg';

let inventory = [];
let savingProduct = false;
let previewObjectUrls = [];
function clearPreviewUrl() {
  previewObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  previewObjectUrls = [];
}
function renderPhotoEditor() {
  clearPreviewUrl();
  productPhotos.innerHTML = photoSlots.map((url, index) => {
    const preview = photoFiles[index] ? URL.createObjectURL(photoFiles[index]) : url;
    if (photoFiles[index]) previewObjectUrls.push(preview);
    return '<div class="photo-slot"><label>Foto ' + (index + 1) + (index === 0 ? ' · Portada' : '') +
      '<input type="file" data-photo="' + index + '" accept="image/jpeg,image/png,image/webp" /></label>' +
      (preview ? '<img class="image-preview" src="' + escapeHtml(preview) + '" alt="Foto ' + (index + 1) + '" /><button type="button" data-remove-photo="' + index + '">Quitar foto</button>' : '') + '</div>';
  }).join('');
}
productPhotos.addEventListener('change', (event) => {
  const input = event.target.closest('[data-photo]');
  if (!input || savingProduct) return;
  const file = input.files[0];
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    input.value = '';
    setFormMessage('Usa una foto JPG, PNG o WebP de hasta 5 MB.', true);
    return;
  }
  photoFiles[Number(input.dataset.photo)] = file;
  renderPhotoEditor();
});
productPhotos.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-photo]');
  if (!button || savingProduct) return;
  const index = Number(button.dataset.removePhoto);
  photoFiles[index] = null;
  photoSlots[index] = '';
  renderPhotoEditor();
});

function adminHeaders(includeJson = false) {
  const headers = { Authorization: `Bearer ${sessionStorage.getItem(ADMIN_TOKEN_KEY) || ''}` };
  if (includeJson) headers['Content-Type'] = 'application/json';
  return headers;
}

async function readApiResponse(response) {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'No se pudo completar la solicitud.');
  return result;
}

function showAdminApp(isAuthenticated) {
  document.querySelector('#loginScreen').classList.toggle('hidden', isAuthenticated);
  document.querySelector('#adminApp').classList.toggle('hidden', !isAuthenticated);
  document.querySelector('#logoutButton').classList.toggle('hidden', !isAuthenticated);
}

document.querySelector('#loginForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const username = document.querySelector('#adminUsername').value.trim();
  const password = document.querySelector('#adminPassword').value;
  const message = document.querySelector('#loginMessage');
  message.textContent = '';

  fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  })
    .then(readApiResponse)
    .then(async (result) => {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, result.token);
      showAdminApp(true);
      await loadInventory();
      productForm.reset();
    })
    .catch((error) => {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      showAdminApp(false);
      message.textContent = error instanceof TypeError
        ? 'No se pudo conectar con el servidor/API. Comprueba que la aplicación esté iniciada y que la base de datos esté disponible.'
        : error.message;
      document.querySelector('#adminPassword').value = '';
    });
});

document.querySelector('#logoutButton').addEventListener('click', async () => {
  try {
    await fetch('/api/admin/logout', { method: 'POST', headers: adminHeaders() });
  } finally {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
  document.querySelector('#loginForm').reset();
  inventory = [];
  productList.innerHTML = '';
  showAdminApp(false);
  document.querySelector('#adminUsername').focus();
});

async function restoreAdminSession() {
  if (!sessionStorage.getItem(ADMIN_TOKEN_KEY)) {
    showAdminApp(false);
    return;
  }

  try {
    const response = await fetch('/api/admin/session', { headers: adminHeaders() });
    await readApiResponse(response);
    showAdminApp(true);
    await loadInventory();
  } catch (error) {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    showAdminApp(false);
  }
}

showAdminApp(false);
restoreAdminSession();

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function formatPrice(value) {
  return value === null ? 'Consultar' : `S/ ${Number(value).toFixed(2)}`;
}

async function loadInventory() {
  const response = await fetch('/api/products');
  inventory = await readApiResponse(response);
  if (!Array.isArray(inventory)) throw new Error('La API devolvió un catálogo inválido.');
  renderProducts();
}

function populateCategoryOptions() {
  const options = CATEGORIES.map((category) =>
    `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`
  ).join('');
  categorySelect.innerHTML = options;
  categoryFilter.insertAdjacentHTML('beforeend', options);
}

function renderProducts() {
  const query = productSearch.value.trim().toLocaleLowerCase('es');
  const category = categoryFilter.value;
  const filtered = inventory.filter((product) => {
    const matchesQuery = `${product.name} ${product.subtitle || ''}`.toLocaleLowerCase('es').includes(query);
    return matchesQuery && (category === 'all' || product.category === category);
  });

  document.querySelector('#productCount').textContent = inventory.length;
  document.querySelector('#resultCount').textContent = `${filtered.length} de ${inventory.length} productos`;
  document.querySelector('#emptyState').classList.toggle('hidden', filtered.length > 0);
  productList.innerHTML = filtered.map((product) => {
    const categoryName = CATEGORIES.find((item) => item.id === product.category)?.name || product.category;
    const status = product.status || 'nuevo';
    return `
      <article class="product-row">
        <img class="product-thumb" src="${escapeHtml(product.image || defaultImage)}" alt="" loading="lazy" />
        <div class="product-info">
          <strong class="product-name" title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</strong>
          <div class="product-meta"><span class="status-dot ${escapeHtml(status)}"></span><span>${escapeHtml(categoryName)}</span><span>${escapeHtml(status)}</span></div>
          <div class="row-price">${formatPrice(product.price)}</div>
        </div>
        <div class="row-actions">
          <button class="icon-button" type="button" data-edit="${escapeHtml(product.id)}" aria-label="Editar ${escapeHtml(product.name)}" title="Editar">✎</button>
          <button class="icon-button delete" type="button" data-delete="${escapeHtml(product.id)}" aria-label="Eliminar ${escapeHtml(product.name)}" title="Eliminar">×</button>
        </div>
      </article>`;
  }).join('');
}

function setFormMessage(message, isError = false) {
  formMessage.textContent = message;
  formMessage.classList.toggle('error', isError);
}

function resetForm() {
  document.querySelector('#productEditor').scrollTop = 0;
  clearPreviewUrl();
  productForm.reset();
  document.querySelector('#productId').value = '';
  photoSlots = ['', '', ''];
  photoFiles = [null, null, null];
  renderPhotoEditor();
  document.querySelector('#productStatus').value = 'destacado';
  document.querySelector('#editorHeading').textContent = 'Agregar producto';
  document.querySelector('#formEyebrow').textContent = 'NUEVO REGISTRO';
  document.querySelector('#saveProductButton').textContent = 'Agregar al catálogo';
  document.querySelector('#cancelEditButton').classList.add('hidden');
  setFormMessage('');
}

function editProduct(product) {
  if (savingProduct) return;
  document.querySelector('#productEditor').scrollTop = 0;
  clearPreviewUrl();
  photoFiles = [null, null, null];
  document.querySelector('#productId').value = product.id;
  document.querySelector('#productName').value = product.name || '';
  document.querySelector('#productSubtitle').value = product.subtitle || '';
  document.querySelector('#productCategory').value = product.category;
  document.querySelector('#productStatus').value = product.status || 'nuevo';
  document.querySelector('#productPrice').value = product.price ?? '';
  document.querySelector('#productOriginalPrice').value = product.originalPrice ?? '';
  const images = Array.isArray(product.images) && product.images.length ? product.images : [product.image || defaultImage];
  photoSlots = [images[0] || '', images[1] || '', images[2] || ''];
  renderPhotoEditor();
  document.querySelector('#productSizes').value = (product.sizes || []).join(', ');
  document.querySelector('#productDescription').value = product.description || '';
  document.querySelector('#productFeatures').value = (product.features || []).join('\n');
  document.querySelector('#productPromo').value = product.promo || '';
  document.querySelector('#editorHeading').textContent = 'Editar producto';
  document.querySelector('#formEyebrow').textContent = 'ACTUALIZAR REGISTRO';
  document.querySelector('#saveProductButton').textContent = 'Guardar cambios';
  document.querySelector('#cancelEditButton').classList.remove('hidden');
  setFormMessage('');
  document.querySelector('#productEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelector('#productName').focus({ preventScroll: true });
}

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (savingProduct) return;
  const id = document.querySelector('#productId').value;
  const existing = inventory.find((product) => product.id === id);
  const sizes = document.querySelector('#productSizes').value.split(',').map((size) => size.trim()).filter(Boolean);
  const priceValue = document.querySelector('#productPrice').value.trim();
  const price = priceValue === '' ? null : Number(priceValue);
  const originalValue = document.querySelector('#productOriginalPrice').value;
  const updated = {
    ...(existing || {}),
    id: existing?.id || `rl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: document.querySelector('#productName').value.trim(),
    subtitle: document.querySelector('#productSubtitle').value.trim(),
    category: categorySelect.value,
    status: document.querySelector('#productStatus').value,
    price,
    originalPrice: originalValue ? Number(originalValue) : null,
    image: photoSlots.find(Boolean) || defaultImage,
    imagePending: false,
    sizes: sizes.length ? sizes : ['Única'],
    outOfStockSizes: (existing?.outOfStockSizes || []).filter((size) => sizes.includes(size)),
    description: document.querySelector('#productDescription').value.trim(),
    features: document.querySelector('#productFeatures').value.split('\n').map((feature) => feature.trim()).filter(Boolean),
    promo: document.querySelector('#productPromo').value.trim() || null
  };

  const saveButton = document.querySelector('#saveProductButton');
  const originalLabel = saveButton.textContent;
  savingProduct = true;
  const controls = Array.from(productForm.elements);
  const disabledStates = controls.map((control) => control.disabled);
  controls.forEach((control) => { control.disabled = true; });
  productForm.setAttribute('aria-busy', 'true');
  saveButton.textContent = 'Guardando…';
  setFormMessage('Guardando producto…');
  let saved = false;
  try {
    for (let index = 0; index < photoFiles.length; index++) {
      const file = photoFiles[index];
      if (!file) continue;
      setFormMessage('Optimizando y guardando foto ' + (index + 1) + ' de 3…');
      const uploadData = new FormData();
      uploadData.append('image', file);
      const uploadResponse = await fetch('/api/admin/uploads', {
        method: 'POST', headers: adminHeaders(), body: uploadData
      });
      const result = await readApiResponse(uploadResponse);
      photoSlots[index] = result.image;
      photoFiles[index] = null;
    }
    updated.images = photoSlots.filter(Boolean);
    if (!updated.images.length) updated.images = [defaultImage];
    updated.image = updated.images[0];

    const response = await fetch(existing ? `/api/products/${encodeURIComponent(id)}` : '/api/products', {
      method: existing ? 'PUT' : 'POST',
      headers: adminHeaders(true),
      body: JSON.stringify(updated)
    });
    const savedProduct = await readApiResponse(response);
    inventory = existing
      ? inventory.map((product) => product.id === id ? savedProduct : product)
      : [savedProduct, ...inventory];
    renderProducts();
    saved = true;
    resetForm();
    setFormMessage(existing ? 'Cambios guardados en la base de datos.' : 'Producto guardado en la base de datos.');
  } catch (error) {
    setFormMessage(error.message, true);
  } finally {
    controls.forEach((control, index) => { control.disabled = disabledStates[index]; });
    productForm.removeAttribute('aria-busy');
    savingProduct = false;
    saveButton.textContent = saved ? 'Agregar al catálogo' : originalLabel;
  }
});

productList.addEventListener('click', async (event) => {
  if (savingProduct) return;
  const editButton = event.target.closest('[data-edit]');
  const deleteButton = event.target.closest('[data-delete]');
  if (editButton) {
    const product = inventory.find((item) => item.id === editButton.dataset.edit);
    if (product) editProduct(product);
  }
  if (deleteButton) {
    const product = inventory.find((item) => item.id === deleteButton.dataset.delete);
    if (!product || !window.confirm(`¿Eliminar "${product.name}" del catálogo?`)) return;
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(product.id)}`, {
        method: 'DELETE',
        headers: adminHeaders()
      });
      if (!response.ok) await readApiResponse(response);
      inventory = inventory.filter((item) => item.id !== product.id);
      renderProducts();
      if (document.querySelector('#productId').value === product.id) resetForm();
    } catch (error) {
      setFormMessage(error.message, true);
    }
  }
});

productSearch.addEventListener('input', renderProducts);
categoryFilter.addEventListener('change', renderProducts);
document.querySelector('#cancelEditButton').addEventListener('click', resetForm);
document.querySelector('#mobileAddButton').addEventListener('click', () => {
  resetForm();
  document.querySelector('#productEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelector('#productName').focus({ preventScroll: true });
});

populateCategoryOptions();

renderPhotoEditor();
