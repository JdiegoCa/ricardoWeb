const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');

test('acceso separado del administrador y tienda sin registro de clientes', async () => {
  const base = 'http://127.0.0.1:33319';
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname,
    env: { ...process.env, NODE_ENV: 'development', ALLOW_MEMORY_MODE: '1', PORT: '33319', DB_DRIVER: 'mysql', DB_HOST: '127.0.0.1', DB_PORT: '1' },
    stdio: 'ignore'
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error('El servidor de prueba terminó antes de arrancar.');
      try { ready = (await fetch(`${base}/api/health`)).ok; } catch {}
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready);
    const redirect = await fetch(`${base}/gestion-rl?review=1`, { headers: { 'X-Forwarded-Proto': 'http' }, redirect: 'manual' });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), 'https://127.0.0.1:33319/gestion-rl?review=1');
    assert.equal((await fetch(`${base}/gestion-rl`, { headers: { 'X-Forwarded-Proto': 'https' } })).status, 200);
    const store = await (await fetch(base)).text();
    assert.doesNotMatch(store, /admin\.html|gestion-rl|Panel administrativo|Acceso de administrador|id="authForm"|Crear cuenta|id="accountBtn"/i);
    for (const route of ['/gestion-rl', '/gestion-rl/']) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const html = await response.text();
      assert.match(html, /id="loginForm"/);
      for (const asset of ['/admin.css', '/admin.js', '/data.js']) {
        assert.ok(html.includes(`"${asset}"`));
        assert.equal((await fetch(base + asset)).status, 200);
      }
    }
    assert.equal((await fetch(`${base}/admin.html`)).status, 404);
    assert.equal((await fetch(`${base}/api/register`, { method: 'POST' })).status, 404);
    assert.equal((await fetch(`${base}/api/products`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
  } finally {
    if (child.exitCode === null) await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
  }
});
