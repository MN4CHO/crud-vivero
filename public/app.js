// =====================================================================
// Raíz Viva · Frontend
// El navegador solo habla con NUESTRO servidor (/api/...).
// El servidor es quien envía los eventos al EPN Event Manager.
// =====================================================================
const CATEGORIAS = ['Flores', 'Suculentas', 'Aromáticas', 'Interior', 'Árboles'];
const RIEGOS = ['Diario', 'Cada 3 días', 'Semanal', 'Quincenal'];
const LUCES = ['Sol directo', 'Semisombra', 'Sombra'];
const EMOJIS = ['🌹', '🌷', '🌻', '🌼', '🌸', '🌺', '🪻', '💐', '🌵', '🪴', '🌿', '🍃', '☘️', '🌱', '🌳', '🌴', '🎋', '🌾'];
const ICONO_CATEGORIA = { Flores: '🌸', Suculentas: '🌵', 'Aromáticas': '🌿', Interior: '🪴', 'Árboles': '🌳' };

const state = { plantas: [], categoria: '', q: '', editando: null, eliminando: null, emoji: '🌱', luz: 'Sol directo', ultimoEvento: null };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dinero = (n) => `$${Number(n).toFixed(2)}`;

// ---------------------------------------------------------------------
// API
// ---------------------------------------------------------------------
async function api(url, opciones = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opciones });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error('Error'), { data });
  return data;
}

function avisarEvento(evento, mensaje) {
  if (!evento) return toast(mensaje);
  if (evento.estado === 'ok') toast(`${mensaje} · evento ${evento.action} enviado al hub ✔`);
  else toast(`${mensaje}, pero el hub no respondió (${evento.detalle})`, true);
  cargarEventos(true);
}

// ---------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------
async function cargarCatalogo() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.categoria) params.set('categoria', state.categoria);
  try {
    const { plantas, evento } = await api(`/api/plantas?${params}`);
    state.plantas = plantas;
    render();
    if (evento) cargarEventos(true);
  } catch {
    toast('No se pudo cargar el catálogo', true);
  }
}

function render() {
  renderStats();
  renderChips();
  const grid = $('#grid');
  if (!state.plantas.length) {
    grid.innerHTML = `<div class="empty"><div>🍂</div><p>No hay plantas que coincidan con la búsqueda.</p></div>`;
    return;
  }
  grid.innerHTML = state.plantas.map((p) => `
    <article class="card">
      <div class="card-visual bg-${esc(p.categoria)}">
        <span class="cat">${ICONO_CATEGORIA[p.categoria] || ''} ${esc(p.categoria)}</span>
        ${p.stock < 5 ? `<span class="low">Quedan ${p.stock}</span>` : ''}
        <span class="emoji">${esc(p.emoji)}</span>
      </div>
      <div class="card-body">
        <div class="card-title"><h3>${esc(p.nombre)}</h3><span class="price">${dinero(p.precio)}</span></div>
        <p class="desc">${esc(p.descripcion) || '<em>Sin descripción</em>'}</p>
        <div class="care"><span>💧 ${esc(p.riego)}</span><span>☀️ ${esc(p.luz)}</span><span>📦 ${p.stock}</span></div>
        <div class="card-actions">
          <button class="btn btn-line" data-ver="${p.id}">Ver</button>
          <button class="btn btn-line" data-editar="${p.id}">Editar</button>
          <button class="btn btn-line danger" data-eliminar="${p.id}">Eliminar</button>
        </div>
      </div>
    </article>`).join('');
}

function renderStats() {
  const total = state.plantas.length;
  const stock = state.plantas.reduce((s, p) => s + p.stock, 0);
  const bajo = state.plantas.filter((p) => p.stock < 5).length;
  $('#stats').innerHTML = `
    <div class="stat"><div class="stat-icon">🪴</div><div><strong>${total}</strong><span>plantas en vista</span></div></div>
    <div class="stat"><div class="stat-icon">📦</div><div><strong>${stock}</strong><span>unidades en stock</span></div></div>
    <div class="stat"><div class="stat-icon">⚠️</div><div><strong>${bajo}</strong><span>con stock bajo (&lt; 5)</span></div></div>`;
}

function renderChips() {
  const opciones = [['', '🌱 Todas'], ...CATEGORIAS.map((c) => [c, `${ICONO_CATEGORIA[c]} ${c}`])];
  $('#chips').innerHTML = opciones.map(([valor, texto]) =>
    `<button class="chip ${state.categoria === valor ? 'active' : ''}" data-cat="${esc(valor)}">${texto}</button>`).join('');
}

// ---------------------------------------------------------------------
// Ver detalle (QUERY)
// ---------------------------------------------------------------------
async function verDetalle(id) {
  try {
    const { planta: p, evento } = await api(`/api/plantas/${id}`);
    $('#detailBody').innerHTML = `
      <div class="modal-head"><h3>${esc(p.nombre)}</h3><button class="icon-btn" data-close>✕</button></div>
      <div class="detail-visual bg-${esc(p.categoria)}">${esc(p.emoji)}</div>
      <p class="muted">${esc(p.descripcion) || 'Sin descripción'}</p>
      <dl class="detail-list">
        <dt>Categoría</dt><dd>${esc(p.categoria)}</dd>
        <dt>Precio</dt><dd>${dinero(p.precio)}</dd>
        <dt>Stock</dt><dd>${p.stock} unidades</dd>
        <dt>Riego</dt><dd>💧 ${esc(p.riego)}</dd>
        <dt>Luz</dt><dd>☀️ ${esc(p.luz)}</dd>
      </dl>`;
    abrir('#detailModal');
    if (evento) cargarEventos(true);
  } catch {
    toast('No se encontró la planta', true);
  }
}

// ---------------------------------------------------------------------
// Formulario crear / editar (CREATE / UPDATE)
// ---------------------------------------------------------------------
function prepararFormulario() {
  const form = $('#plantForm');
  form.categoria.innerHTML = CATEGORIAS.map((c) => `<option>${c}</option>`).join('');
  form.riego.innerHTML = RIEGOS.map((r) => `<option>${r}</option>`).join('');
}

function renderEmojiPicker() {
  $('#emojiPicker').innerHTML = EMOJIS.map((e) =>
    `<button type="button" class="emoji-opt ${state.emoji === e ? 'active' : ''}" data-emoji="${e}">${e}</button>`).join('');
}
function renderLuz() {
  $('#luzGroup').innerHTML = LUCES.map((l) =>
    `<button type="button" class="${state.luz === l ? 'active' : ''}" data-luz="${l}">${l === 'Sol directo' ? '☀️' : l === 'Semisombra' ? '⛅' : '🌥️'} ${l}</button>`).join('');
}

function abrirFormulario(planta = null) {
  const form = $('#plantForm');
  form.reset();
  $('#formErrors').innerHTML = '';
  state.editando = planta ? planta.id : null;
  state.emoji = planta ? planta.emoji : '🌱';
  state.luz = planta ? planta.luz : 'Sol directo';
  $('#formTitle').textContent = planta ? `Editar ${planta.nombre}` : 'Nueva planta';
  $('#formSubmit').textContent = planta ? 'Guardar cambios' : 'Crear planta';
  if (planta) {
    for (const campo of ['nombre', 'categoria', 'precio', 'stock', 'riego', 'descripcion']) form[campo].value = planta[campo];
  } else {
    form.precio.value = '';
    form.stock.value = '';
  }
  renderEmojiPicker();
  renderLuz();
  abrir('#formModal');
  form.nombre.focus();
}

async function guardarFormulario(e) {
  e.preventDefault();
  const form = e.target;
  const datos = {
    nombre: form.nombre.value,
    emoji: state.emoji,
    categoria: form.categoria.value,
    precio: form.precio.value === '' ? NaN : Number(form.precio.value),
    stock: form.stock.value === '' ? NaN : Number(form.stock.value),
    riego: form.riego.value,
    luz: state.luz,
    descripcion: form.descripcion.value,
  };
  const editando = state.editando;
  try {
    const { planta, evento } = await api(editando ? `/api/plantas/${editando}` : '/api/plantas', {
      method: editando ? 'PUT' : 'POST',
      body: JSON.stringify(datos),
    });
    if (editando) state.plantas = state.plantas.map((p) => (p.id === planta.id ? planta : p));
    else state.plantas.push(planta);
    render();
    cerrar('#formModal');
    avisarEvento(evento, editando ? `${planta.nombre} actualizada` : `${planta.nombre} creada`);
  } catch (err) {
    const errores = err.data?.errores || ['No se pudo guardar la planta.'];
    $('#formErrors').innerHTML = errores.map((m) => `<li>${esc(m)}</li>`).join('');
  }
}

// ---------------------------------------------------------------------
// Eliminar (DELETE)
// ---------------------------------------------------------------------
function pedirEliminar(id) {
  const p = state.plantas.find((x) => x.id === id);
  if (!p) return;
  state.eliminando = id;
  $('#deleteName').textContent = `${p.emoji} ${p.nombre}`;
  abrir('#deleteModal');
}

async function confirmarEliminar() {
  const id = state.eliminando;
  const p = state.plantas.find((x) => x.id === id);
  try {
    const { evento } = await api(`/api/plantas/${id}`, { method: 'DELETE' });
    state.plantas = state.plantas.filter((x) => x.id !== id);
    render();
    cerrar('#deleteModal');
    avisarEvento(evento, `${p?.nombre || 'Planta'} eliminada`);
  } catch {
    toast('No se pudo eliminar la planta', true);
  }
}

// ---------------------------------------------------------------------
// Panel de eventos y estado del hub
// ---------------------------------------------------------------------
async function cargarEventos(resaltar = false) {
  try {
    const eventos = await api('/api/eventos');
    const lista = $('#eventList');
    if (!eventos.length) {
      lista.innerHTML = '<li class="event-empty">Aún no se han enviado eventos.<br>Crea, edita, consulta o elimina una planta.</li>';
      return;
    }
    lista.innerHTML = eventos.map((ev, i) => `
      <li class="event ${resaltar && i === 0 ? 'new' : ''}">
        <span class="tag tag-${esc(ev.action)}">${esc(ev.action)}</span>
        <span class="event-title">${esc(ev.title)}</span>
        <span class="event-desc">${esc(ev.description)}</span>
        <span class="event-status ${ev.estado === 'ok' ? 'ok' : 'err'}">${ev.estado === 'ok' ? '✔ Enviado' : `✖ Falló (${esc(ev.detalle)})`} · ${new Date(ev.hora).toLocaleTimeString('es-EC')}</span>
      </li>`).join('');
  } catch { /* el panel es informativo */ }
}

async function comprobarHub() {
  const pill = $('#hubStatus');
  try {
    const { conectado } = await api('/api/hub');
    pill.className = `hub-pill ${conectado ? 'hub-on' : 'hub-off'}`;
    pill.querySelector('.hub-text').textContent = conectado ? 'Hub conectado' : 'Hub desconectado';
  } catch {
    pill.className = 'hub-pill hub-off';
    pill.querySelector('.hub-text').textContent = 'Hub desconectado';
  }
}

// ---------------------------------------------------------------------
// Utilidades de interfaz
// ---------------------------------------------------------------------
function abrir(sel) { $(sel).hidden = false; }
function cerrar(sel) { $(sel).hidden = true; }

function toast(mensaje, error = false) {
  const el = document.createElement('div');
  el.className = `toast ${error ? 'error' : ''}`;
  el.textContent = mensaje;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ---------------------------------------------------------------------
// Eventos del DOM
// ---------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, .modal');
  if (!t) return;
  if (t.dataset.ver) return verDetalle(Number(t.dataset.ver));
  if (t.dataset.editar) return abrirFormulario(state.plantas.find((p) => p.id === Number(t.dataset.editar)));
  if (t.dataset.eliminar) return pedirEliminar(Number(t.dataset.eliminar));
  if (t.dataset.cat !== undefined) { state.categoria = t.dataset.cat; return cargarCatalogo(); }
  if (t.dataset.emoji) { state.emoji = t.dataset.emoji; return renderEmojiPicker(); }
  if (t.dataset.luz) { state.luz = t.dataset.luz; return renderLuz(); }
  if (t.hasAttribute('data-close')) return t.closest('.modal').hidden = true;
  if (t.classList.contains('modal') && e.target === t) t.hidden = true; // clic fuera del cuadro
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.querySelectorAll('.modal').forEach((m) => (m.hidden = true));
});

$('#btnNueva').addEventListener('click', () => abrirFormulario());
$('#plantForm').addEventListener('submit', guardarFormulario);
$('#deleteConfirm').addEventListener('click', confirmarEliminar);
$('#searchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  state.q = $('#searchInput').value.trim();
  cargarCatalogo();
});

prepararFormulario();
cargarCatalogo();
cargarEventos();
comprobarHub();
setInterval(comprobarHub, 10000);
