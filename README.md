# RL SPORT

Aplicación de catálogo y compras coordinadas por WhatsApp.

## Estructura del proyecto

- `frontend/public/`: interfaz web, estilos, scripts y recursos públicos.
- `server/`: API Express y configuración de paquetes Node.js.
- `database/schema.mysql.sql`: esquema MySQL/MariaDB compatible con Hostinger.
- `releases/`: paquetes preparados para despliegue.
- `.env.example`: plantilla de configuración; no contiene credenciales reales.

Las imágenes subidas por el panel se guardan en `server/uploads/` y sus referencias se almacenan en el catálogo/base de datos.

## Requisitos

- Node.js 22 o superior.
- MySQL/MariaDB para persistencia.

## Configuración local

Desde la raíz:

```powershell
npm install --prefix server
Copy-Item .env.example .env
npm start
```

Completa `.env` con los datos de tu MySQL y con el número de WhatsApp. `.env` está excluido por Git.

Variables principales:

- `DB_DRIVER=mysql`
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`
- `WHATSAPP_PHONE` con código de país y solo dígitos
- `PORT`

Importa `database/schema.mysql.sql` en phpMyAdmin antes de iniciar en modo persistente.

## Ejecución

```powershell
npm start
```

La aplicación se sirve en `http://localhost:3000`. Si no hay base disponible en desarrollo, el servidor puede iniciarse en modo memoria; ese modo es solo para previsualización y no persiste cambios.

## Git y despliegue

- No subir `.env`, credenciales, `node_modules/`, cargas de usuarios ni archivos temporales.
- Configurar las variables de entorno en el panel de Hostinger.
- Usar `database/schema.mysql.sql` para crear la tabla `products`.
- Usar `npm start` como comando de inicio y la raíz del proyecto como directorio de trabajo.
