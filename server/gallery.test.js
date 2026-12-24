const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const sharp = require('sharp');

test('tres fotos: carga optimizada, guardado, edición y límite', async () => {
  const base = 'http://127.0.0.1:33320';
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname,
    env: { ...process.env, NODE_ENV: 'development', ALLOW_MEMORY_MODE: '1', PORT: '33320', DB_DRIVER: 'mysql', DB_HOST: '127.0.0.1', DB_PORT: '1', ADMIN_USERNAME: 'review', ADMIN_PASSWORD: 'local-test-only' },
    stdio: 'ignore'
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error('Servidor de prueba detenido.');
      try { ready = (await fetch(base + '/api/health')).ok; } catch {}
      if (ready) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready);
    const login = await fetch(base + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'review', password: 'local-test-only' }) });
    const { token } = await login.json();
    const authorization = { Authorization: `Bearer ${token}` };
    const images = [];
    for (const background of ['red', 'green', 'blue']) {
      const input = await sharp({ create: { width: 30, height: 40, channels: 3, background } }).png().toBuffer();
      const form = new FormData();
      form.append('image', new Blob([input], { type: 'image/png' }), 'photo.png');
      const uploaded = await fetch(base + '/api/admin/uploads', { method: 'POST', headers: authorization, body: form });
      assert.equal(uploaded.status, 201);
      const { image } = await uploaded.json();
      images.push(image);
      const photo = await fetch(base + image);
      assert.equal(photo.status, 200);
      assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format, 'webp');
    }
    const catalog = await (await fetch(base + '/api/products')).json();
    const headers = { ...authorization, 'Content-Type': 'application/json' };
    const product = { id: 'gallery-test', category: catalog[0].category, name: 'Tres fotos', price: null, images };
    const created = await fetch(base + '/api/products', { method: 'POST', headers, body: JSON.stringify(product) });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).image, images[0]);
    let stored = (await (await fetch(base + '/api/products')).json()).find(p => p.id === product.id);
    assert.deepEqual(stored.images, images);
    const invalid = await fetch(base + '/api/products/' + product.id, { method: 'PUT', headers, body: JSON.stringify({ ...product, images: [...images, images[0]] }) });
    assert.equal(invalid.status, 400);
    const updated = await fetch(base + '/api/products/' + product.id, { method: 'PUT', headers, body: JSON.stringify({ ...product, images: [images[1], images[2]] }) });
    assert.equal(updated.status, 200);
    stored = await updated.json();
    assert.deepEqual(stored.images, [images[1], images[2]]);
    assert.equal(stored.image, images[1]);
  } finally {
    if (child.exitCode === null) await new Promise(resolve => { child.once('exit', resolve); child.kill(); });
  }
});
