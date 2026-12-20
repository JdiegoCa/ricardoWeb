# RL SPORT

## Estructura

- `frontend/public/`: HTML, CSS, JavaScript y recursos públicos.
- `server/`: API Node.js y configuracion de paquetes.
- `database/`: esquema SQL compatible con MySQL.
- `releases/`: ZIPs preparados para despliegue.

## Ejecutar

Desde la raiz:

```powershell
npm install --prefix server
npm start
```

La aplicación usa Node.js 22 o superior. Configura las variables de entorno usando `.env.example` como referencia.

## Despliegue

Configura el directorio de trabajo de la aplicacion en la raiz del proyecto y usa:

- Comando de inicio: `npm start`
- Directorio de trabajo: raiz del proyecto
- Esquema MySQL: `database/schema.mysql.sql`

No subas secretos ni el archivo `.env` si el proveedor permite configurar variables desde su panel.
