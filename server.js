// =====================================================================
// Raíz Viva · CRUD de un vivero conectado al EPN Event Manager
// Servidor en Node.js puro (sin dependencias): node server.js
//
// Arquitectura:  Navegador ──► este servidor (:4000) ──► Hub (:3000)
// El navegador solo llama a /api/plantas. Es ESTE servidor el que
// realiza cada operación y luego envía el evento al hub (POST /events).
// =====================================================================
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 4000);
const HUB_URL = process.env.HUB_URL || 'http://127.0.0.1:3000';
const SOURCE = 'crud-vivero';
const ENTITY = 'planta';

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(__dirname, 'data', 'plantas.json');

const CATEGORIAS = ['Flores', 'Suculentas', 'Aromáticas', 'Interior', 'Árboles'];
const RIEGOS = ['Diario', 'Cada 3 días', 'Semanal', 'Quincenal'];
const LUCES = ['Sol directo', 'Semisombra', 'Sombra'];

const SEED = [
  { id: 1, nombre: 'Rosa roja', emoji: '🌹', categoria: 'Flores', precio: 6.5, stock: 18, riego: 'Cada 3 días', luz: 'Sol directo', descripcion: 'Rosal en maceta con flores de aroma intenso.' },
  { id: 2, nombre: 'Girasol', emoji: '🌻', categoria: 'Flores', precio: 4, stock: 22, riego: 'Cada 3 días', luz: 'Sol directo', descripcion: 'Flor alegre que sigue la luz del sol durante el día.' },
  { id: 3, nombre: 'Orquídea', emoji: '🌸', categoria: 'Flores', precio: 15, stock: 6, riego: 'Semanal', luz: 'Semisombra', descripcion: 'Phalaenopsis de floración larga, ideal para regalar.' },
  { id: 4, nombre: 'Cactus San Pedro', emoji: '🌵', categoria: 'Suculentas', precio: 8, stock: 10, riego: 'Quincenal', luz: 'Sol directo', descripcion: 'Cactus columnar resistente, casi no necesita agua.' },
  { id: 5, nombre: 'Echeveria', emoji: '🪴', categoria: 'Suculentas', precio: 3.5, stock: 25, riego: 'Quincenal', luz: 'Sol directo', descripcion: 'Roseta compacta de hojas carnosas color verde azulado.' },
  { id: 6, nombre: 'Albahaca', emoji: '🌿', categoria: 'Aromáticas', precio: 2, stock: 30, riego: 'Diario', luz: 'Sol directo', descripcion: 'Hierba aromática para cocina, de hojas tiernas.' },
  { id: 7, nombre: 'Menta', emoji: '🍃', categoria: 'Aromáticas', precio: 2.5, stock: 4, riego: 'Cada 3 días', luz: 'Semisombra', descripcion: 'Planta fresca para infusiones; crece rápido.' },
  { id: 8, nombre: 'Palma de salón', emoji: '🌴', categoria: 'Interior', precio: 12, stock: 7, riego: 'Semanal', luz: 'Sombra', descripcion: 'Palma elegante que tolera espacios con poca luz.' },
  { id: 9, nombre: 'Limonero enano', emoji: '🌳', categoria: 'Árboles', precio: 25, stock: 3, riego: 'Cada 3 días', luz: 'Sol directo', descripcion: 'Cítrico de maceta que da limones durante todo el año.' },
];

// ---------------------------------------------------------------------
// Persistencia simple en un archivo JSON (data/plantas.json)
// ---------------------------------------------------------------------
function guardar(lista) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(lista, null, 2));
}
function cargar() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    guardar(SEED);
    return JSON.parse(JSON.stringify(SEED));
  }
}
let plantas = cargar();
let nextId = plantas.reduce((max, p) => Math.max(max, p.id), 0) + 1;

// ---------------------------------------------------------------------
// Comunicación con el hub (servidor → servidor)
// ---------------------------------------------------------------------
const historial = []; // eventos enviados en esta sesión (más reciente primero)

async function enviarEvento(action, title, description, payload) {
  const evento = { source: SOURCE, entity: ENTITY, action, title, description, payload };
  const registro = { action, title, description, hora: new Date().toISOString(), estado: 'error', detalle: '' };
  try {
    const res = await fetch(`${HUB_URL}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evento),
      signal: AbortSignal.timeout(3000),
    });
    const body = await res.json().catch(() => ({}));
    registro.estado = res.ok && body.ok !== false ? 'ok' : 'rechazado';
    registro.detalle = `HTTP ${res.status}`;
  } catch {
    registro.detalle = 'Hub no disponible';
  }
  historial.unshift(registro);
  historial.length = Math.min(historial.length, 40);
  console.log(`[hub] ${action.padEnd(6)} "${title}" → ${registro.estado} (${registro.detalle})`);
  return registro;
}

async function hubConectado() {
  try {
    const res = await fetch(`${HUB_URL}/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------
// Validación de los datos de una planta
// ---------------------------------------------------------------------
function validar(body) {
  const errores = [];
  const nombre = String(body.nombre ?? '').trim();
  const descripcion = String(body.descripcion ?? '').trim();
  const precio = Number(body.precio);
  const stock = Number(body.stock);

  if (!nombre || nombre.length > 60) errores.push('El nombre es obligatorio (máximo 60 caracteres).');
  if (!CATEGORIAS.includes(body.categoria)) errores.push('Selecciona una categoría válida.');
  if (!Number.isFinite(precio) || precio < 0 || precio > 10000) errores.push('El precio debe ser un número entre 0 y 10 000.');
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) errores.push('El stock debe ser un número entero mayor o igual a 0.');
  if (!RIEGOS.includes(body.riego)) errores.push('Selecciona una frecuencia de riego válida.');
  if (!LUCES.includes(body.luz)) errores.push('Selecciona un tipo de luz válido.');
  if (descripcion.length > 200) errores.push('La descripción admite máximo 200 caracteres.');

  const emoji = String(body.emoji ?? '🌱').slice(0, 8) || '🌱';
  return {
    errores,
    datos: { nombre, emoji, categoria: body.categoria, precio: Math.round(precio * 100) / 100, stock, riego: body.riego, luz: body.luz, descripcion },
  };
}

// ---------------------------------------------------------------------
// Utilidades HTTP
// ---------------------------------------------------------------------
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function leerBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 10_000) {
        reject(new Error('demasiado grande'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function servirEstatico(req, res, pathname) {
  const relativo = pathname === '/' ? 'index.html' : pathname.slice(1);
  const archivo = path.normalize(path.join(PUBLIC_DIR, relativo));
  if (!archivo.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'Prohibido' });
  fs.readFile(archivo, (err, contenido) => {
    if (err) return json(res, 404, { error: 'No encontrado' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(archivo)] || 'application/octet-stream' });
    res.end(contenido);
  });
}

// ---------------------------------------------------------------------
// Rutas de la API
// ---------------------------------------------------------------------
async function manejarApi(req, res, url) {
  const partes = url.pathname.split('/').filter(Boolean); // ['api', 'plantas', ':id']
  const recurso = partes[1];
  const id = partes[2] ? Number(partes[2]) : null;

  // Estado del hub (para el indicador "Hub conectado")
  if (recurso === 'hub' && req.method === 'GET') {
    return json(res, 200, { conectado: await hubConectado(), hub: HUB_URL });
  }

  // Historial de eventos enviados por este servidor
  if (recurso === 'eventos' && req.method === 'GET') {
    return json(res, 200, historial);
  }

  if (recurso !== 'plantas') return json(res, 404, { error: 'Ruta no encontrada' });

  // LISTAR / BUSCAR → QUERY
  if (req.method === 'GET' && id === null) {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const categoria = url.searchParams.get('categoria') || '';
    const resultado = plantas.filter((p) =>
      (!categoria || p.categoria === categoria) &&
      (!q || p.nombre.toLowerCase().includes(q) || p.descripcion.toLowerCase().includes(q)));

    const filtros = [q && `búsqueda "${q}"`, categoria && `categoría ${categoria}`].filter(Boolean).join(', ');
    const evento = await enviarEvento(
      'QUERY',
      filtros ? 'Búsqueda en el catálogo' : 'Catálogo consultado',
      `${filtros ? `Consulta con ${filtros}` : 'Consulta del catálogo completo'}: ${resultado.length} plantas`,
      { busqueda: q || null, categoria: categoria || null, resultados: resultado.length },
    );
    return json(res, 200, { plantas: resultado, evento });
  }

  // VER DETALLE → QUERY
  if (req.method === 'GET' && id !== null) {
    const planta = plantas.find((p) => p.id === id);
    if (!planta) return json(res, 404, { error: 'Planta no encontrada' });
    const evento = await enviarEvento('QUERY', 'Detalle consultado', `Se consultó la ficha de ${planta.nombre}`, { id: planta.id, nombre: planta.nombre });
    return json(res, 200, { planta, evento });
  }

  // CREAR → CREATE
  if (req.method === 'POST' && id === null) {
    const { errores, datos } = validar(await leerBody(req));
    if (errores.length) return json(res, 400, { errores });
    const planta = { id: nextId++, ...datos };
    plantas.push(planta);
    guardar(plantas);
    const evento = await enviarEvento('CREATE', 'Planta creada', `Se agregó ${planta.nombre} (${planta.categoria}) al catálogo`, planta);
    return json(res, 201, { planta, evento });
  }

  // EDITAR → UPDATE
  if (req.method === 'PUT' && id !== null) {
    const indice = plantas.findIndex((p) => p.id === id);
    if (indice === -1) return json(res, 404, { error: 'Planta no encontrada' });
    const { errores, datos } = validar(await leerBody(req));
    if (errores.length) return json(res, 400, { errores });

    const antes = plantas[indice];
    const cambios = {};
    for (const campo of Object.keys(datos)) {
      if (antes[campo] !== datos[campo]) cambios[campo] = { antes: antes[campo], despues: datos[campo] };
    }
    const planta = { ...antes, ...datos };
    plantas[indice] = planta;
    guardar(plantas);
    const lista = Object.keys(cambios).join(', ') || 'sin cambios';
    const evento = await enviarEvento('UPDATE', 'Planta actualizada', `Se modificó ${planta.nombre} (${lista})`, { id: planta.id, cambios });
    return json(res, 200, { planta, evento });
  }

  // ELIMINAR → DELETE
  if (req.method === 'DELETE' && id !== null) {
    const planta = plantas.find((p) => p.id === id);
    if (!planta) return json(res, 404, { error: 'Planta no encontrada' });
    plantas = plantas.filter((p) => p.id !== id);
    guardar(plantas);
    const evento = await enviarEvento('DELETE', 'Planta eliminada', `Se eliminó ${planta.nombre} del catálogo`, { id: planta.id, nombre: planta.nombre });
    return json(res, 200, { ok: true, evento });
  }

  return json(res, 405, { error: 'Método no permitido' });
}

// ---------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname.startsWith('/api/')) return await manejarApi(req, res, url);
    return servirEstatico(req, res, url.pathname);
  } catch (e) {
    return json(res, 400, { errores: [e.message || 'Petición inválida'] });
  }
});

server.listen(PORT, () => {
  console.log(`🌱 Raíz Viva corriendo en http://localhost:${PORT}`);
  console.log(`   Enviando eventos a ${HUB_URL}/events como source="${SOURCE}"`);
});
