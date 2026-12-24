const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const vm = require('node:vm');
const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const { Pool: PgPool } = require('pg');
const mysql = require('mysql2/promise');

const app = express();
const port = Number(process.env.PORT || 3000);
const staticRoot = path.join(__dirname, '..', 'frontend', 'public');
const uploadsRoot = process.env.UPLOADS_DIR || path.join(__dirname, 'uploads');
const adminUsername = process.env.ADMIN_USERNAME || '';
const adminPassword = process.env.ADMIN_PASSWORD || '';
const whatsappPhone = (process.env.WHATSAPP_PHONE || '').replace(/\D/g, '');
const adminTokens = new Map();
const tokenLifetimeMs = 12 * 60 * 60 * 1000;
const dbDriver = (process.env.DB_DRIVER || ((process.env.DATABASE_URL || '').startsWith('mysql') ? 'mysql' : 'mysql')).toLowerCase();
const pool = dbDriver === 'mysql'
  ? mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10
    })
  : new PgPool({ connectionString: process.env.DATABASE_URL });

function toMySql(sql, params = []) {
  let converted = sql;
  const orderedParams = [];
  const placeholders = [...sql.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
  placeholders.forEach((position) => {
    orderedParams.push(params[position - 1]);
  });
  converted = converted.replace(/\$\d+/g, '?').replace(/::jsonb/g, '').replace(/COUNT\(\*\)::int/gi, 'COUNT(*)');
  return [converted, orderedParams];
}

async function dbQuery(sql, params = []) {
  if (dbDriver !== 'mysql') return pool.query(sql, params);
  const [sqlText, sqlParams] = toMySql(sql, params);
  const [rows, fields] = await pool.query(sqlText, sqlParams);
  return { rows, fields, rowCount: rows && typeof rows.affectedRows === 'number' ? rows.affectedRows : (Array.isArray(rows) ? rows.length : 0) };
}
const imageTypes = new Map([
  ['image/jpeg', { extension: '.jpg', matches: (header) => header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff }],
  ['image/png', { extension: '.png', matches: (header) => header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
  ['image/webp', { extension: '.webp', matches: (header) => header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP' }]
]);
fs.mkdirSync(uploadsRoot, { recursive: true });

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => callback(null, imageTypes.has(file.mimetype))
});

app.use((req, res, next) => {
  // Hostinger terminates TLS at its reverse proxy and forwards the original protocol.
  const forwardedProtocol = (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (forwardedProtocol === 'http') {
    return res.redirect(308, `https://${req.get('host')}${req.originalUrl}`);
  }
  next();
});
app.use(express.json({ limit: '1mb' }));
app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

function loadBundledCatalog() {
  const source = fs.readFileSync(path.join(staticRoot, 'data.js'), 'utf8');
  const serialized = vm.runInNewContext(`${source}\nJSON.stringify({ products: PRODUCTS, categories: CATEGORIES })`, {});
  return JSON.parse(serialized);
}

const bundledCatalog = loadBundledCatalog();
const categoryIds = new Set(bundledCatalog.categories.map((category) => category.id));
let databaseAvailable = true;
let memoryProducts = bundledCatalog.products.map((product) => ({ ...product }));
const memoryImages = new Map();

function normalizeProduct(product) {
  const images = [...new Set((Array.isArray(product.images) ? product.images : [product.image]).filter((image) => typeof image === 'string' && image.trim()))].slice(0, 3);
  if (!images.length) images.push('assets/men-tee-stealth.jpg');
  return {
    ...product,
    name: product.name.trim(),
    subtitle: typeof product.subtitle === 'string' ? product.subtitle : '',
    description: typeof product.description === 'string' ? product.description : '',
    sizes: Array.isArray(product.sizes) ? product.sizes.filter((size) => typeof size === 'string') : [],
    outOfStockSizes: Array.isArray(product.outOfStockSizes) ? product.outOfStockSizes.filter((size) => typeof size === 'string') : [],
    features: Array.isArray(product.features) ? product.features.filter((feature) => typeof feature === 'string') : [],
    rating: Number.isFinite(product.rating) ? product.rating : 0,
    reviews: Number.isFinite(product.reviews) ? product.reviews : 0,
    images,
    image: images[0]
  };
}

function requireAdmin(req, res, next) {
  const authorization = req.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const session = adminTokens.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (token) adminTokens.delete(token);
    return res.status(401).json({ error: 'Sesión administrativa vencida.' });
  }
  req.adminToken = token;
  next();
}

function isValidProduct(product) {
  return product &&
    typeof product.id === 'string' && product.id.length > 0 && product.id.length <= 100 &&
    typeof product.name === 'string' && product.name.trim().length > 0 && product.name.length <= 100 &&
    categoryIds.has(product.category) &&
    (product.images === undefined || (Array.isArray(product.images) && product.images.length <= 3 && product.images.every((image) => typeof image === 'string' && image.length > 0 && image.length <= 2048))) &&
    (product.price === null || (Number.isFinite(product.price) && product.price >= 0 && product.price <= 99999999.99));
}

async function seedDatabase() {
  const { rows } = await dbQuery('SELECT COUNT(*)::int AS count FROM products');
  if (rows[0].count > 0) return;

  if (dbDriver === 'mysql') {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      for (const [position, product] of bundledCatalog.products.entries()) {
        await connection.query(
          'INSERT INTO products (product_id, category, name, price, payload, position) VALUES (?, ?, ?, ?, ?, ?)',
          [product.id, product.category, product.name, product.price, JSON.stringify(product), position]
        );
      }
      await connection.commit();
      console.log(`Catálogo inicial cargado: ${bundledCatalog.products.length} productos.`);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return;
  }

  await dbQuery('BEGIN');
  try {
    for (const [position, product] of bundledCatalog.products.entries()) {
      await dbQuery(
        'INSERT INTO products (product_id, category, name, price, payload, position) VALUES ($1, $2, $3, $4, $5::jsonb, $6)',
        [product.id, product.category, product.name, product.price, JSON.stringify(product), position]
      );
    }
    await dbQuery('COMMIT');
    console.log(`Catálogo inicial cargado: ${bundledCatalog.products.length} productos.`);
  } catch (error) {
    await dbQuery('ROLLBACK');
    throw error;
  }
}

app.get('/api/health', asyncRoute(async (req, res) => {
  if (databaseAvailable) await dbQuery('SELECT 1');
  res.json({ status: 'ok', database: databaseAvailable ? 'connected' : 'memory' });
}));

app.get('/api/store-config', (req, res) => {
  res.json({ whatsappPhone: /^\d{8,15}$/.test(whatsappPhone) ? whatsappPhone : '' });
});

app.get('/api/products', asyncRoute(async (req, res) => {
  if (!databaseAvailable) return res.json(memoryProducts);
  const { rows } = await dbQuery('SELECT payload FROM products ORDER BY position ASC, product_id ASC');
  res.json(rows.map((row) => normalizeProduct(dbDriver === 'mysql' && typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload)));
}));

app.post('/api/admin/login', asyncRoute(async (req, res) => {
  if (!adminUsername || !adminPassword) return res.status(503).json({ error: 'Configura las credenciales del administrador antes de iniciar sesión.' });
  const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (username !== adminUsername.trim().toLowerCase() || password !== adminPassword) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  adminTokens.set(token, { expiresAt: Date.now() + tokenLifetimeMs });
  res.json({ token, expiresIn: tokenLifetimeMs });
}));

app.get('/api/admin/session', requireAdmin, (req, res) => {
  res.json({ authenticated: true });
});

app.post('/api/admin/uploads', requireAdmin, imageUpload.single('image'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Selecciona una imagen JPG, PNG o WebP.' });
  const header = req.file.buffer.subarray(0, 12);
  if (!imageTypes.get(req.file.mimetype).matches(header)) {
    return res.status(400).json({ error: 'El contenido del archivo no coincide con una imagen válida.' });
  }
  let image;
  try {
    image = await sharp(req.file.buffer, { limitInputPixels: 36000000 })
      .rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 }).toBuffer();
  } catch {
    return res.status(400).json({ error: 'No se pudo leer la imagen. Usa una foto JPG, PNG o WebP válida de hasta 36 megapíxeles.' });
  }
  const filename = `${crypto.randomUUID()}.webp`;
  if (!databaseAvailable) memoryImages.set(filename, image);
  else if (dbDriver === 'mysql') await pool.execute('INSERT INTO product_images (filename, content) VALUES (?, ?)', [filename, image]);
  else await fs.promises.writeFile(path.join(uploadsRoot, filename), image);
  res.status(201).json({ image: `/uploads/${filename}` });
}));

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  adminTokens.delete(req.adminToken);
  res.status(204).end();
});

app.post('/api/products', requireAdmin, asyncRoute(async (req, res) => {
  if (!isValidProduct(req.body)) return res.status(400).json({ error: 'Datos de producto inválidos.' });
  const product = normalizeProduct(req.body);

  if (!databaseAvailable) {
    if (memoryProducts.some((item) => item.id === product.id)) {
      return res.status(409).json({ error: 'Ya existe un producto con ese identificador.' });
    }
    memoryProducts.unshift({ ...product, name: product.name.trim() });
    return res.status(201).json(product);
  }

  const { rows } = await dbQuery('SELECT COALESCE(MIN(position), 0) - 1 AS position FROM products');
  try {
    await dbQuery(
      'INSERT INTO products (product_id, category, name, price, payload, position) VALUES ($1, $2, $3, $4, $5::jsonb, $6)',
      [product.id, product.category, product.name.trim(), product.price, JSON.stringify(product), rows[0].position]
    );
    res.status(201).json(product);
  } catch (error) {
    if (error.code === '23505' || error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe un producto con ese identificador.' });
    throw error;
  }
}));

app.put('/api/products/:id', requireAdmin, asyncRoute(async (req, res) => {
  if (!isValidProduct(req.body) || req.body.id !== req.params.id) {
    return res.status(400).json({ error: 'Datos de producto inválidos.' });
  }
  const product = normalizeProduct(req.body);

  if (!databaseAvailable) {
    const index = memoryProducts.findIndex((item) => item.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: 'Producto no encontrado.' });
    memoryProducts[index] = { ...product, name: product.name.trim() };
    return res.json(memoryProducts[index]);
  }

  if (dbDriver === 'mysql') {
    const [result] = await pool.query(
      'UPDATE products SET category = ?, name = ?, price = ?, payload = ?, updated_at = NOW() WHERE product_id = ?',
      [product.category, product.name.trim(), product.price, JSON.stringify(product), req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Producto no encontrado.' });
    const [rows] = await pool.query('SELECT payload FROM products WHERE product_id = ?', [req.params.id]);
    return res.json(typeof rows[0].payload === 'string' ? JSON.parse(rows[0].payload) : rows[0].payload);
  }

  const { rows } = await dbQuery(
    'UPDATE products SET category = $2, name = $3, price = $4, payload = $5::jsonb, updated_at = NOW() WHERE product_id = $1 RETURNING payload',
    [req.params.id, product.category, product.name.trim(), product.price, JSON.stringify(product)]
  );
  if (!rows.length) return res.status(404).json({ error: 'Producto no encontrado.' });
  res.json(rows[0].payload);
}));

app.delete('/api/products/:id', requireAdmin, asyncRoute(async (req, res) => {
  if (!databaseAvailable) {
    const index = memoryProducts.findIndex((item) => item.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: 'Producto no encontrado.' });
    memoryProducts.splice(index, 1);
    return res.status(204).end();
  }

  const result = await dbQuery('DELETE FROM products WHERE product_id = $1', [req.params.id]);
  const rowCount = dbDriver === 'mysql' ? result.rowCount : result.rowCount;
  if (!rowCount) return res.status(404).json({ error: 'Producto no encontrado.' });
  res.status(204).end();
}));

app.get('/uploads/:filename', asyncRoute(async (req, res, next) => {
  if (!/^[a-f0-9-]{36}\.webp$/.test(req.params.filename)) return next();
  let image;
  if (!databaseAvailable) image = memoryImages.get(req.params.filename);
  else if (dbDriver === 'mysql') {
    const [rows] = await pool.execute('SELECT content FROM product_images WHERE filename = ?', [req.params.filename]);
    image = rows[0]?.content;
  }
  if (!image) return next();
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type('webp').send(image);
}));
app.use('/uploads', express.static(uploadsRoot, { dotfiles: 'deny', index: false, maxAge: '1y', immutable: true }));
app.get('/gestion-rl', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'admin.html'));
});
app.all('/admin.html', (req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
app.use(express.static(staticRoot));
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: status === 413 ? 'La imagen supera el límite de 5 MB.' : 'No se pudo procesar la imagen.' });
  }
  res.status(500).json({ error: 'Error interno del servidor.' });
});

async function start() {
  await dbQuery('SELECT 1');
  if (dbDriver === 'mysql') {
    await pool.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.mysql.sql'), 'utf8'));
    await pool.query('CREATE TABLE IF NOT EXISTS product_images (filename VARCHAR(100) PRIMARY KEY, content MEDIUMBLOB NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  }
  if (dbDriver === 'postgres') await dbQuery('ALTER TABLE products ALTER COLUMN price DROP NOT NULL');
  await seedDatabase();
  app.listen(port, '0.0.0.0', () => console.log(`RL SPORT disponible en el puerto ${port}.`));
}

start().catch((error) => {
  const allowMemoryMode = process.env.NODE_ENV !== 'production' && process.env.ALLOW_MEMORY_MODE === '1';
  if (!allowMemoryMode) {
    console.error(`No se pudo iniciar la API o conectar con ${dbDriver === 'mysql' ? 'MySQL' : 'PostgreSQL'}:`, error);
    process.exit(1);
  }

  databaseAvailable = false;
  console.warn(`Base de datos no disponible; iniciando modo local en memoria (${dbDriver === 'mysql' ? 'MySQL' : 'PostgreSQL'}).`);
  app.listen(port, '0.0.0.0', () => console.log(`RL SPORT disponible en el puerto ${port} (modo local en memoria).`));
});
