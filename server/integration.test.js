const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const sharp = require('sharp');

const base = 'http://127.0.0.1:33318';
const env = {
  ...process.env, NODE_ENV: 'production', PORT: '33318', DB_DRIVER: 'mysql',
  DB_HOST: '127.0.0.1', DB_PORT: '33317', DB_USER: 'root', DB_PASSWORD: '',
  DB_NAME: 'rlsport_review', ADMIN_USERNAME: 'review-admin',
  ADMIN_PASSWORD: 'local-review-only', WHATSAPP_PHONE: '51900000000'
};

async function start() {
  let logs = '';
  const child = spawn(process.execPath, ['server.js'], { cwd: __dirname, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (chunk) => { logs += chunk; });
  child.stderr.on('data', (chunk) => { logs += chunk; });
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error(logs);
      try {
        const response = await fetch(`${base}/api/health`);
        if (response.ok) return child;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Servidor no disponible: ${logs}`);
  } catch (error) {
    child.kill();
    throw error;
  }
}

async function stop(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
}

test('tienda, administrador, imágenes optimizadas y persistencia después de reiniciar', async () => {
  let child;
  const productId = `review-${Date.now()}`;
  try {
    child = await start();
    assert.equal((await fetch(base)).status, 200);
    assert.equal((await fetch(`${base}/gestion-rl`)).status, 200);
    assert.equal((await (await fetch(`${base}/api/health`)).json()).database, 'connected');
    const catalog = await (await fetch(`${base}/api/products`)).json();
    assert.ok(catalog.length >= 79);
    assert.equal((await fetch(`${base}/api/products`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
    const login = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD }) });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const input = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#ff9900' } }).png().toBuffer();
    const form = new FormData();
    form.append('image', new Blob([input], { type: 'image/png' }), 'review.png');
    const upload = await fetch(`${base}/api/admin/uploads`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    assert.equal(upload.status, 201);
    const { image } = await upload.json();
    const photo = await fetch(`${base}${image}`);
    assert.equal(photo.status, 200);
    assert.match(photo.headers.get('cache-control'), /immutable/);
    const output = Buffer.from(await photo.arrayBuffer());
    const metadata = await sharp(output).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.width, 1600);
    assert.ok(output.length < input.length);
    const product = { id: productId, name: 'Producto de prueba', category: catalog[0].category, price: 35, image };
    const create = await fetch(`${base}/api/products`, { method: 'POST', headers, body: JSON.stringify(product) });
    assert.equal(create.status, 201);
    const saved = await create.json();
    assert.equal(saved.rating, 0);
    assert.deepEqual(saved.sizes, []);
    const consult = await fetch(`${base}/api/products/${productId}`, { method: 'PUT', headers, body: JSON.stringify({ ...saved, price: null }) });
    assert.equal(consult.status, 200);
    assert.equal((await consult.json()).price, null);
    const edit = await fetch(`${base}/api/products/${productId}`, { method: 'PUT', headers, body: JSON.stringify({ ...saved, price: 45 }) });
    assert.equal(edit.status, 200);
    assert.equal((await edit.json()).price, 45);
    await stop(child);
    child = await start();
    const persisted = (await (await fetch(`${base}/api/products`)).json()).find((item) => item.id === productId);
    assert.equal(persisted.price, 45);
    assert.equal((await fetch(`${base}${image}`)).status, 200);
    assert.equal((await fetch(`${base}/api/admin/session`, { headers })).status, 401);
    const relogin = await (await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD }) })).json();
    const removal = await fetch(`${base}/api/products/${productId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${relogin.token}` } });
    assert.equal(removal.status, 204);
    assert.ok(!(await (await fetch(`${base}/api/products`)).json()).some((item) => item.id === productId));
    console.log(`Imagen de prueba: ${input.length} → ${output.length} bytes; catálogo inicial: ${catalog.length} productos.`);
  } finally {
    await stop(child);
  }
});
