# Raíz Viva · CRUD de vivero

CRUD de plantas que registra cada operación en el **EPN Event Manager** (`POST /events`, source `crud-vivero`).

## Cómo levantarlo

Requiere Node.js 18 o superior. No usa dependencias, así que no hace falta `npm install`.

```bash
# Terminal 1: el hub
cd epn-event-manager
npm run start:dev          # http://localhost:3000

# Terminal 2: este CRUD
cd crud-vivero
node server.js             # http://localhost:4000
```

## Arquitectura

```
Navegador (:4000) ──► server.js (:4000) ──► EPN Event Manager (:3000)
   /api/plantas          hace la operación      POST /events
                         y envía el evento
```

El navegador nunca llama al hub: el evento lo envía el servidor, así que no se necesita CORS y nadie puede registrar eventos falsos desde el navegador.

| Acción en la app | Ruta del CRUD | Evento enviado al hub |
| --- | --- | --- |
| Cargar, buscar o filtrar el catálogo | `GET /api/plantas` | `QUERY` |
| Ver la ficha de una planta | `GET /api/plantas/:id` | `QUERY` |
| Crear una planta | `POST /api/plantas` | `CREATE` |
| Editar una planta | `PUT /api/plantas/:id` | `UPDATE` |
| Eliminar una planta | `DELETE /api/plantas/:id` | `DELETE` |

Los datos del vivero se guardan en `data/plantas.json`, que se crea solo la primera vez. Para volver al catálogo inicial, borra la carpeta `data/`.

Si el hub está apagado, el CRUD sigue funcionando y el panel marca el evento como "Falló".

Para ver los eventos guardados en el hub: `http://localhost:3000/events/source/crud-vivero`.
