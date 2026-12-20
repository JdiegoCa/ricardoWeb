# Servidor API

El servidor Express sirve el frontend desde `../frontend/public` y expone las rutas de la API bajo `/api`.

## Base de datos

- MySQL/Hostinger: configura `DB_DRIVER=mysql`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME`, e importa `../database/schema.mysql.sql`.
- PostgreSQL: configura `DATABASE_URL`.

Cuando la tabla `products` está vacía, el catálogo inicial se importa desde `../frontend/public/data.js`.

## Ejecutar

Desde la raíz del proyecto:

```powershell
npm install --prefix server
npm start
```

O directamente desde `server/`:

```powershell
npm install
npm start
```

Los nombres de las variables de entorno disponibles están documentados en `../.env.example`.
