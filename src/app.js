// ================= Núcleo de la aplicación =================
/* global api */

let S = null; // estado persistente
const ui = { vista: 'inicio', params: {} }; // estado de la interfaz (no se guarda)

const VERSION_DATOS = 1;

function estadoInicial() {
  const anio = new Date().getFullYear();
  return {
    version: VERSION_DATOS,
    config: {
      identidadAnio: uid(),
      institucion: '', sede: '', municipio: '', docente: '', coordinador: '', anio,
      escalaMin: 1, escalaMax: 5, notaAprobacion: 3, decimales: 1, faltanteComoMinima: false,
      desempenos: [
        { nombre: 'Bajo', desde: 1.0, hasta: 2.9 },
        { nombre: 'Básico', desde: 3.0, hasta: 3.9 },
        { nombre: 'Alto', desde: 4.0, hasta: 4.5 },
        { nombre: 'Superior', desde: 4.6, hasta: 5.0 },
      ],
      periodos: [
        { id: uid(), nombre: 'Primer periodo', inicio: `${anio}-01-26`, fin: `${anio}-04-03`, peso: 25 },
        { id: uid(), nombre: 'Segundo periodo', inicio: `${anio}-04-13`, fin: `${anio}-06-19`, peso: 25 },
        { id: uid(), nombre: 'Tercer periodo', inicio: `${anio}-07-06`, fin: `${anio}-09-11`, peso: 25 },
        { id: uid(), nombre: 'Cuarto periodo', inicio: `${anio}-09-14`, fin: `${anio}-11-27`, peso: 25 },
      ],
      componentesPorDefecto: null,
      criteriosPorDefecto: [
        { nombre: 'Saber (cognitivo)', peso: 40 },
        { nombre: 'Hacer (procedimental)', peso: 40 },
        { nombre: 'Ser (actitudinal)', peso: 20 },
      ],
      ia: { proveedor: 'anthropic', claves: {}, modelos: {}, url: '' },
    },
    areas: [],
    grupos: [],
    alumnos: [],
    planeaciones: [],
    versionesPlaneacion: {},
    citasDocente: [],
    puestosAula: {},
    recursosBiblioteca: [],
    asistencia: {},
    planillas: [],
    notas: {},
    notasRubrica: {},
    rubricas: [],
    instrumentosFlexibles: [],
    valoracionesFlexibles: [],
    evidenciasAula: [],
    historialInstrumentos: {},
    cierresPeriodos: {},
    historialCierres: [],
    competenciasDocente: [],
    documentosDocente: [],
    eventos: [],
    cronograma: {},
    planesArea: [],
    mallas: [],
    planesPeriodo: [],
    planesAula: [],
    bancoPedagogico: [],
    bancoSemilla: 0,
    bancoEliminados: [],
    plantillas: [],
    planesApoyo: [],
    piar: [],
    instrumentosSemilla: 0,
    instrumentosEliminados: [],
    observaciones: {},
    diario: [],
    pendientes: [],
    pruebas: [],
    alertasOcultas: [],
    comunicadosEnviados: [],
    gamificacion: {},
    fichas: [],
    retro: {},
    pizarras: [],
    papelera: [],
    recuperaciones: {},
    entregas: {}, fechasEntregas: {},
    anotaciones: [],
    proyectos: [],
    portafolio: { evidencias: [], reflexiones: {} },
  };
}

// ---------- Utilidades ----------
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function isoLocal(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function hoyISO() { return isoLocal(new Date()); }
function deISO(iso) { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); }
function sumarDias(iso, n) { const d = deISO(iso); d.setDate(d.getDate() + n); return isoLocal(d); }
function difDias(a, b) { return Math.round((deISO(b) - deISO(a)) / 86400000); }
function lunesDe(iso) { const d = deISO(iso); const dia = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dia); return isoLocal(d); }
function fechaCorta(iso) {
  if (!iso) return '';
  return deISO(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fechaLarga(iso) {
  if (!iso) return '';
  return deISO(iso).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}
function porId(lista, id) { return lista.find((x) => x.id === id); }
function normalizar(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function csvCelda(v) { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
// Exporta una tabla a Excel (.xlsx) con el membrete básico de la institución
async function exportarExcel(nombre, filas) {
  const r = await api.guardarExcel({ nombre, filas, institucion: S.config.institucion || '', docente: S.config.docente || '', color: (S.config.membrete || {}).color || '#1f4e79' });
  if (r?.ok) aviso('Archivo de Excel creado', 'ok'); else if (r?.error) aviso('No se pudo exportar: ' + r.error, 'error');
}
function aCSV(filas) { return filas.map((f) => f.map(csvCelda).join(';')).join('\r\n'); }

// ---------- Grados ----------
const GRADOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
function nivelDeGrado(g) { g = +g; return g <= 5 ? 'básica primaria' : g <= 9 ? 'básica secundaria' : 'educación media'; }

// ---------- Nombres ----------
function nombreGrupo(g) { return g ? `${g.grado}° – ${g.nombre}` : '(sin grupo)'; }
function nombreGrupoId(id) { return nombreGrupo(porId(S.grupos, id)); }
function nombreArea(id) { const a = porId(S.areas, id); return a ? a.nombre : '(sin área)'; }
function nombrePeriodo(id) { const p = porId(S.config.periodos, id); return p ? p.nombre : ''; }
function nombreAlumno(a) { return `${a.apellidos} ${a.nombres}`.trim(); }
function alumnosDe(grupoId) {
  return S.alumnos.filter((a) => a.grupoId === grupoId && a.activo !== false)
    .sort((x, y) => nombreAlumno(x).localeCompare(nombreAlumno(y), 'es'));
}
function areasDeGrupo(grupoId) {
  const g = porId(S.grupos, grupoId);
  if (!g) return [];
  return (g.areas || []).map((x) => porId(S.areas, x.areaId)).filter(Boolean);
}
function periodoDeFecha(iso) {
  return S.config.periodos.find((p) => p.inicio && p.fin && iso >= p.inicio && iso <= p.fin);
}

// ---------- Notas ----------
function redondear(n) { const f = 10 ** (S.config.decimales ?? 1); return Math.round(n * f) / f; }
function fmtNota(n) { return n == null || isNaN(n) ? '—' : redondear(n).toFixed(S.config.decimales ?? 1); }
function desempeno(n) {
  if (n == null || isNaN(n)) return null;
  const r = redondear(n);
  const lista = [...(S.config.desempenos || [])].sort((a, b) => +a.desde - +b.desde);
  if (!lista.length) return null;
  // El desempeño es el del rango que empieza más arriba sin pasarse de la nota. Así una nota que cae entre dos
  // rangos (2,95 con escala 1,0–2,9 y 3,0–3,9, si se usan dos decimales) queda en el rango de abajo.
  let d = lista[0];
  for (const x of lista) if (r >= +x.desde) d = x;
  return d.nombre;
}
function chipDesempeno(n) { const d = desempeno(n); return d ? `<span class="chip ${esc(d)}">${esc(d)}</span>` : ''; }

// ---------- Guardado ----------
// El estado se envía al proceso principal como texto JSON. Las claves de IA van aparte (cifradas) y las imágenes
// de los tableros se guardan en un archivo por tablero, así guardar sigue siendo rápido aunque haya muchos tableros.
let temporizadorGuardado = null;
let cadenaGuardado = Promise.resolve();
let ultimasPartes = new Map(); // parte del estado (clave de primer nivel) → texto JSON guardado
// El estado dividido por claves de primer nivel (grupos, notas, asistencia…), como texto JSON, sin claves de IA
function partesEstado(E = estadoActual()) {
  const ia = E.config?.ia, m = new Map();
  for (const k of Object.keys(E)) if (!k.startsWith('__') && E[k] !== undefined) m.set(k, k === 'config' ? JSON.stringify(E[k], function (kk, v) { return kk === 'claves' && this === ia ? undefined : v; }) : JSON.stringify(E[k]));
  return m;
}
function cambiosDesde(partes) {
  const cambios = {}, quitar = [];
  for (const [k, v] of partes) if (ultimasPartes.get(k) !== v) cambios[k] = v;
  for (const k of ultimasPartes.keys()) if (!partes.has(k)) quitar.push(k);
  return Object.keys(cambios).length || quitar.length ? { cambios, quitar } : null;
}
let ultimasClaves = null;
// Estado del año en curso (durante la consulta de un año anterior, S es ese año y no se guarda)
function estadoActual() { return ui.archivo ? ui.archivo.actual : S; }
function textoEstado(E = estadoActual()) {
  const ia = E.config?.ia;
  return JSON.stringify(E, function (k, v) { return k === 'claves' && this === ia ? undefined : v; });
}
// Ejecuta fn sobre el año en curso aunque se esté consultando un año anterior (lo usan las acciones del celular)
function conAnioActual(fn) {
  if (!ui.archivo) return fn();
  const consultado = S;
  S = ui.archivo.actual; ui.archivo.guardandoActual = true;
  try { return fn(); } finally { ui.archivo.actual = S; S = consultado; ui.archivo.guardandoActual = false; }
}
// Pasa a su propio archivo las imágenes de los tableros que aún estén dentro del estado
async function externalizarRecursos() {
  for (const t of estadoActual().pizarras || []) {
    if (!t || t.assets === undefined) continue;
    const a = t.assets;
    await api.guardarRecursosTablero(t.id, a || {});
    if (t.assets === a) delete t.assets; // si cambió mientras se escribía, se guarda en la próxima
  }
}
// Devuelve el cursor al final de un campo tras repintar (si el campo sigue en pantalla)
function reenfocar(selector) { const i = document.querySelector(selector); if (i) { i.focus(); i.setSelectionRange?.(i.value.length, i.value.length); } }
function marcarGuardado(texto) {
  const el = document.getElementById('estado-guardado');
  if (!el) return;
  el.title = el.textContent = texto;
  el.dataset.icono = texto.startsWith('⚠') ? '⚠' : texto === 'Guardando…' ? '…' : '✓';
}
async function pasoGuardado() {
  try {
    await externalizarRecursos();
    await externalizarRegistro();
    protegerCierresDocente(estadoActual());
    registrarCambiosNotas();
    // Solo viajan y se guardan las partes que cambiaron (en la base de datos, solo sus filas)
    const partes = partesEstado(), cambios = cambiosDesde(partes);
    if (cambios) { await api.guardar(cambios); ultimasPartes = partes; }
    await enviarRegistroPendiente();
    const E = estadoActual();
    const claves = JSON.stringify(E.config.ia?.claves || {});
    if (claves !== ultimasClaves) { await api.guardarClaves(E.config.ia?.claves || {}); ultimasClaves = claves; }
    if (!temporizadorGuardado) marcarGuardado('Guardado ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }));
    reintentoGuardado.n = 0;
  } catch (e) {
    marcarGuardado('⚠️ Error al guardar');
    // Se reintenta solo (un antivirus o una sincronización pueden bloquear el archivo un momento); el aviso solo la primera vez
    if (!reintentoGuardado.n++) aviso('No se pudo guardar: ' + String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') + '. Se reintentará automáticamente; revisa el espacio en disco y haz un respaldo.', 'error');
    clearTimeout(reintentoGuardado.t);
    reintentoGuardado.t = setTimeout(() => { if (!temporizadorGuardado) guardar(); }, Math.min(60000, 5000 * reintentoGuardado.n));
  }
}
const reintentoGuardado = { n: 0, t: null };
// Si quedan cambios pendientes al cerrar la ventana, se guardan de inmediato
window.addEventListener('beforeunload', () => {
  if (typeof S === 'undefined' || !S) return;
  clearTimeout(temporizadorGuardado); temporizadorGuardado = null;
  if (typeof cerrarPapelera === 'function') cerrarPapelera();
  protegerCierresDocente(estadoActual(),false);
  registrarCambiosNotas();
  const partes = partesEstado(), cambios = cambiosDesde(partes);
  if (cambios) { api.guardarAlCerrar(cambios); ultimasPartes = partes; }
  if (REG.pend.length) api.registroAgregarSync(REG.pend.splice(0));
});
async function respaldarAntesDeCambiar() {
  if (ui.archivo) return false;
  cadenaGuardado = cadenaGuardado.then(pasoGuardado);
  await cadenaGuardado;
  if (!reintentoGuardado.n && await api.respaldoPrevio().catch(() => false)) return true;
  cancelarPapelera();
  aviso('No se pudo crear el respaldo. Se canceló el cambio.', 'error');
  return false;
}
function guardar() {
  if (S && (!ui.archivo || ui.archivo.guardandoActual)) protegerCierresDocente(estadoActual());
  if (ui.archivo && !ui.archivo.guardandoActual && !ui.archivo.avisado) { ui.archivo.avisado = true; aviso('Estás consultando un año anterior: los cambios que hagas aquí no se guardan.', 'error'); }
  if (typeof cerrarPapelera === 'function' && !ui.archivo) cerrarPapelera();
  if (REG.origen && (!ui.archivo || ui.archivo.guardandoActual)) {
    // Una operación que escribió mapas directamente (deshacer, papelera o recuperación)
    // conserva su origen sin atribuírselo a la siguiente edición del PC.
    if (!REG.origenUsado) registrarCambiosNotas();
    REG.origen = '';
    REG.origenUsado = false;
  }
  clearTimeout(temporizadorGuardado);
  marcarGuardado('Guardando…');
  temporizadorGuardado = setTimeout(() => {
    temporizadorGuardado = null;
    cadenaGuardado = cadenaGuardado.then(pasoGuardado); // los guardados nunca se cruzan
  }, 400);
}
// Reemplaza todos los datos por los de un respaldo (conserva las claves de IA de este equipo si el respaldo no trae)
function aplicarRespaldo(datos) {
  if (ui.archivo) salirDeArchivo(false);
  const claves = S?.config?.ia?.claves || {};
  S = migrar(datos);
  reiniciarFiltros();
  if (!Array.isArray(S.registroNotas)) S.registroNotas = []; // el registro pasa a ser el del respaldo
  REG.cache = S.registroNotas.slice(); REG.pend = [];
  reiniciarRegistroNotas();
  if (!Object.values(S.config.ia.claves || {}).some(Boolean)) S.config.ia.claves = { ...claves };
  aplicarApariencia();
  sembrarBanco();
  migrarPlantillas();
  sembrarInstrumentos();
  guardar(); ir('inicio');
}

// Los identificadores se escriben dentro de los botones (onclick="…('id')"). Si un archivo importado
// (paquete de otro docente, respaldo, año archivado) trae uno con comillas u otros símbolos, podría ejecutar código:
// por eso, al cargar cualquier dato, un id con caracteres no permitidos se reemplaza y una referencia así se vacía.
const ID_SEGURO = /^[A-Za-z0-9_.:-]{1,100}$/;
const GRADO_SEGURO = /^[\w °ºª.-]{0,20}$/;
function sanearIds(o, nivel = 0) {
  if (!o || typeof o !== 'object' || nivel > 40) return 0;
  let n = 0;
  if (Array.isArray(o)) { for (const x of o) n += sanearIds(x, nivel + 1); return n; }
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === 'string') {
      if (k === 'id' && !ID_SEGURO.test(v)) { o[k] = uid(); n++; }
      else if (/[a-z]Id$/.test(k) && v !== '' && !ID_SEGURO.test(v)) { o[k] = ''; n++; }
      else if ((k === 'grado' || k === 'gradoOrigen') && !GRADO_SEGURO.test(v)) { o[k] = ''; n++; }
    } else if (Array.isArray(v) && /[a-z]Ids$/.test(k)) {
      const limpio = v.filter((x) => typeof x !== 'string' || ID_SEGURO.test(x));
      if (limpio.length !== v.length) { o[k] = limpio; n++; }
    } else if (v && typeof v === 'object') n += sanearIds(v, nivel + 1);
  }
  return n;
}

function migrar(d) {
  const base = estadoInicial();
  const r = { ...base, ...d, config: { ...base.config, ...(d.config || {}) } };
  for (const k of Object.keys(base)) if (r[k] == null) r[k] = base[k];
  if (!d.config?.ia) r.config.ia = { proveedor: 'anthropic', claves: { anthropic: d.config?.apiKey || '' }, modelos: {}, url: '' };
  delete r.config.apiKey;
  if (!d.config?.identidadAnio) r.config.identidadAnio = 'legacy-' + r.config.anio + '-' + (d.config?.periodos?.[0]?.id || 'sin-periodo');
  delete r.__recuperado; delete r.__error; delete r.__enBD;
  if (!r.config.ia.claves || typeof r.config.ia.claves !== 'object') r.config.ia.claves = {};
  if (!r.config.componentesPorDefecto) r.config.componentesPorDefecto = structuredClone(COMPONENTES_POR_DEFECTO);
  for (const m of r.config.menusDocente || []) m.id ||= uid();
  sanearIds(r);
  if (Array.isArray(r.registroNotas)) r.registroNotas = r.registroNotas.filter((x) => x && /^[\w.:|-]{1,200}$/.test(String(x.act)) && ID_SEGURO.test(String(x.al)));
  r.version = VERSION_DATOS;
  return r;
}

// ---------- Avisos y modales ----------
function aviso(texto, tipo = '') {
  const el = document.createElement('div');
  el.className = 'aviso ' + tipo;
  el.textContent = texto;
  document.getElementById('avisos').appendChild(el);
  setTimeout(() => el.remove(), tipo === 'error' ? 6000 : 3200);
}

let alCerrarModal = null;
function abrirModal(html, { ancho = false, alCerrar = null } = {}) {
  // Reemplazar una confirmación también equivale a cancelar.
  resolverDialogoPendiente(false);
  alCerrarModal = alCerrar;
  const m = document.getElementById('modal');
  m.className = ancho ? 'ancho' : '';
  m.innerHTML = html;
  document.getElementById('modal-fondo').classList.remove('oculto');
  m.scrollTop = 0;
  m.scrollLeft = 0;
  const primero = m.querySelector('input, select, textarea');
  if (primero) setTimeout(() => { if (m.contains(primero) && !m.contains(document.activeElement)) primero.focus({ preventScroll: true }); }, 30);
}
function cerrarModal() {
  resolverDialogoPendiente(false);
  document.getElementById('modal-fondo').classList.add('oculto');
  document.getElementById('modal').innerHTML = '';
  const volver = alCerrarModal;
  alCerrarModal = null;
  if (volver) volver();
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarModal(); });

let resolverConfirmacion = null;
// Si se confirma un borrado, lo eliminado va a la papelera (ver papelera.js). Se puede forzar con { papelera: true/false }.
function confirmar(texto, { boton = 'Eliminar', peligro = true, papelera } = {}) {
  const aPapelera = papelera ?? (peligro && /eliminar|vaciar|reiniciar|retirar|borrar|quitar/i.test(boton));
  return new Promise((res) => {
    const completar = (v) => {
      if (v && aPapelera && typeof iniciarPapelera === 'function') iniciarPapelera(String(texto).replace(/^¿/, '').split('?')[0].trim());
      res(v);
    };
    abrirModal(`<h2>Confirmar</h2><p>${esc(texto)}</p>
      <div class="botones"><button class="btn" onclick="responderConfirmacion(false)">Cancelar</button>
      <button class="btn ${peligro ? 'peligro' : 'primario'}" onclick="responderConfirmacion(true)">${esc(boton)}</button></div>`);
    resolverConfirmacion = completar;
  });
}
function resolverDialogoPendiente(v) {
  const completar = resolverConfirmacion;
  resolverConfirmacion = null;
  if (completar) completar(v);
}
function responderConfirmacion(v) { resolverDialogoPendiente(v); cerrarModal(); }

// ---------- IA ----------
const PROVEEDORES_IA = {
  anthropic: { nombre: 'Claude (Anthropic)', modelo: 'claude-opus-5-5', donde: 'console.anthropic.com', ph: 'sk-ant-...' },
  openai: { nombre: 'ChatGPT (OpenAI)', modelo: 'gpt-5-mini', donde: 'platform.openai.com', ph: 'sk-...' },
  gemini: { nombre: 'Gemini (Google)', modelo: 'gemini-flash-latest', donde: 'aistudio.google.com', ph: 'AIza...' },
  local: { nombre: 'IA local (sin internet)', modelo: '', donde: '', ph: '' },
  compatible: { nombre: 'Otro compatible con OpenAI', modelo: '', donde: 'DeepSeek, Groq, OpenRouter, Ollama (local), LM Studio…', ph: '(opcional en servicios locales)' },
};
function iaLista() {
  const ia = S.config.ia || {};
  const p = ia.proveedor || 'anthropic';
  return p === 'compatible' ? !!(ia.url && ia.modelos?.compatible) : p === 'local' ? !!ia.local : !!ia.claves?.[p];
}
function nombreIA() { return PROVEEDORES_IA[S.config.ia?.proveedor || 'anthropic'].nombre; }
function sinIA() {
  if (iaLista()) return false;
  abrirModal(`<h2>✨ Sugerencias con IA</h2>
    <p>Para usar las sugerencias con inteligencia artificial elige un proveedor (Claude, ChatGPT, Gemini u otro compatible) y pega tu clave de API en
    <b>Configuración → Inteligencia artificial</b>. Normalmente requiere internet y tiene un costo según el uso del proveedor.</p>
    <p class="ayuda">El resto de la aplicación funciona sin internet.</p>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn primario" onclick="cerrarModal();irAConfig('ia')">Ir a Configuración</button></div>`);
  return true;
}

// ---------- Opciones de selects ----------
function opciones(lista, seleccionado, { vacio = null, valor = (x) => x.id, texto = (x) => x.nombre } = {}) {
  let html = vacio != null ? `<option value="">${esc(vacio)}</option>` : '';
  for (const x of lista) {
    const v = valor(x);
    html += `<option value="${esc(v)}" ${v === seleccionado ? 'selected' : ''}>${esc(texto(x))}</option>`;
  }
  return html;
}
function opcionesGrupos(sel, vacio) { return opciones([...S.grupos].sort(ordenGrupos), sel, { vacio, texto: nombreGrupo }); }
function opcionesAreas(sel, vacio, lista = S.areas) { return opciones(lista.filter(a => !a.archivada || a.id === sel), sel, { vacio }); }
function opcionesPeriodos(sel, vacio) { return opciones(S.config.periodos, sel, { vacio }); }
function ordenGrupos(a, b) { return (a.grado - b.grado) || String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true }); }

// ---------- Navegación ----------
const VISTAS = [
  { id: 'inicio', ico: '🏠', nombre: 'Inicio' },
  { id: 'miClase', ico: '🎯', nombre: 'Mi clase ahora' },
  { id: 'curricular', ico: '🧩', nombre: 'Planeación curricular' },
  { id: 'planeaciones', ico: '📝', nombre: 'Planeaciones de clase' },
  { id: 'plantillas', ico: '📋', nombre: 'Plantillas de planeación' },
  { id: 'banco', ico: '🗂️', nombre: 'Banco de planeaciones' },
  { id: 'bancoPedagogico', ico: '📚', nombre: 'Banco pedagógico' },
  { id: 'pruebas', ico: '🧪', nombre: 'Pruebas y talleres' },
  { id: 'fichas', ico: '🧩', nombre: 'Fichas imprimibles' },
  { id: 'aula', ico: '🎲', nombre: 'Herramientas de aula' },
  { id: 'pizarras', ico: '🖍️', nombre: 'Tableros (pizarra)' },
  { id: 'gamificacion', ico: '🏆', nombre: 'Gamificación' },
  { id: 'calendario', ico: '📅', nombre: 'Calendario' },
  { id: 'horario', ico: '🕒', nombre: 'Mi horario' },
  { id: 'cronograma', ico: '🧭', nombre: 'Cronograma' },
  { id: 'grupos', ico: '👥', nombre: 'Grupos y alumnos' },
  { id: 'piar', ico: '🤝', nombre: 'Inclusión (PIAR)' },
  { id: 'proyectos', ico: '🌱', nombre: 'Proyectos y centros de interés' },
  { id: 'diario', ico: '📓', nombre: 'Diario de campo' },
  { id: 'asistencia', ico: '✅', nombre: 'Asistencia' },
  { id: 'calificaciones', ico: '📊', nombre: 'Evaluación y notas' },
  { id: 'instrumentos', ico: '📋', nombre: 'Banco de instrumentos' },
  { id: 'competenciasDocente', ico: '🎯', nombre: 'Competencias y evidencias' },
  { id: 'documentosDocente', ico: '📄', nombre: 'Editor de documentos' },
  { id: 'asistenteDocente', ico: '✨', nombre: 'Asistente de IA local' },
  { id: 'seguimiento', ico: '📈', nombre: 'Seguimiento del estudiante' },
  { id: 'comunicados', ico: '✉️', nombre: 'Comunicados a padres' },
  { id: 'anios', ico: '🗄️', nombre: 'Años anteriores' },
  { id: 'portafolio', ico: '🎓', nombre: 'Portafolio docente' },
  { id: 'papelera', ico: '🗑️', nombre: 'Papelera' },
  { id: 'configuracion', ico: '⚙️', nombre: 'Configuración' },
];

// Solo se recuerdan las selecciones explícitas, sin textos ni nombres de estudiantes.
function recordarFiltros(modulo) {
  if (ui.archivo) return;
  const c = ui[modulo];
  const campos = ['grupoId','areaId','periodoId'];
  if (modulo === 'filtroPlan') campos.push('tipo','estado','orden');
  if (modulo === 'cur') campos.push('grado');
  (S.config.filtrosDocente ||= {})[modulo] = Object.fromEntries(campos.filter(k => k in c).map(k => [k,c[k]]));
  guardar();
}
function filtrosDocente(modulo) {
  const c = S.config.filtrosDocente?.[modulo] || {};
  const f = {};
  for (const [k, lista] of [['grupoId', S.grupos], ['areaId', S.areas], ['periodoId', S.config.periodos]]) {
    if (porId(lista, c[k]) || c[k] === '') f[k] = c[k];
  }
  if (modulo === 'filtroPlan') {
    if (Object.hasOwn(TIPOS_PLAN, c.tipo)) f.tipo = c.tipo;
    if (['borrador','terminada'].includes(c.estado)) f.estado = c.estado;
    if (c.orden === 'asc') f.orden = 'asc';
  }
  if (modulo === 'cur' && c.grado) f.grado = String(c.grado);
  if (['asis','cal'].includes(modulo) && f.areaId && (!f.grupoId ||
      (areasDeGrupo(f.grupoId).length && !porId(areasDeGrupo(f.grupoId), f.areaId)))) delete f.areaId;
  return f;
}
function volverDesdeEditor(destino) {
  const origen = ui.volverEditor;
  if (!origen || origen.editor !== ui.vista) return ir(destino);
  ir(origen.vista, origen.params);
  document.getElementById('contenido').scrollTop = origen.y;
}

function ir(vista, params = {}) {
  if (vista.startsWith('personal-')) {
    params = {indice: (S.config.menusDocente || []).findIndex(m => 'personal-' + m.id === vista)};
    vista = 'menuDocente';
  }
  if (vista === 'aula') { abrirAula(); return; } // se abre encima, en pantalla completa
  if (vista !== 'pizarra') ui.enfoque = false;
  if (vista !== ui.vista) {
    const editores = ['editor', 'pruebaEditor', 'alumnos'];
    ui.volverEditor = editores.includes(vista) && VISTAS.some(v => v.id === ui.vista)
      ? { editor: vista, vista: ui.vista, params: ui.params, y: document.getElementById('contenido').scrollTop } : null;
    document.getElementById('ultimo-cambio')?.remove();
  }
  ui.vista = vista;
  ui.params = params;
  render();
  document.getElementById('contenido').scrollTop = 0;
}

// Menú lateral plegable. Se recuerda por separado si está oculto en los tableros (pizarra) y en el resto de la app.
// En un tablero, el "modo enfoque" oculta además la barra superior del tablero para dejar toda la pantalla a la pizarra.
function claveMenu() { return ui.vista === 'pizarra' ? 'menuOcultoTablero' : 'menuOculto'; }
// Menú compacto (solo íconos): se activa solo en ventanas angostas, salvo que el docente elija otra cosa.
const VENTANA_ANGOSTA = window.matchMedia('(max-width: 1000px)');
VENTANA_ANGOSTA.addEventListener('change', () => aplicarMenu());
function menuCompacto() { return S?.config?.apariencia?.menuCompacto ?? VENTANA_ANGOSTA.matches; }
function alternarCompacto() {
  const ap = (S.config.apariencia ||= {});
  ap.menuCompacto = !menuCompacto();
  guardar(); aplicarMenu();
}
function aplicarMenu() {
  const ap = S?.config?.apariencia || {};
  const compacto = menuCompacto();
  document.body.classList.toggle('menu-compacto', compacto);
  const bc = document.getElementById('boton-compacto');
  if (bc) { bc.textContent = compacto ? '⇥' : '⇤'; bc.title = compacto ? 'Menú completo (con nombres)' : 'Menú compacto (solo íconos)'; }
  const tablero = ui.vista === 'pizarra';
  const enfoque = tablero && !!ui.enfoque;
  document.body.classList.toggle('en-tablero', tablero);
  document.body.classList.toggle('enfoque', enfoque);
  document.body.classList.toggle('menu-oculto', enfoque || !!ap[claveMenu()]);
  const b = document.getElementById('pz-boton-menu');
  if (b) b.title = (document.body.classList.contains('menu-oculto') ? 'Mostrar' : 'Ocultar') + ' el menú lateral (Ctrl + B)';
}
function alternarBarraLateral() {
  const ap = (S.config.apariencia ||= {}), k = claveMenu();
  if (ui.enfoque) { ui.enfoque = false; ap[k] = false; } else ap[k] = !ap[k];
  guardar(); aplicarMenu();
}
function alternarEnfoque() {
  if (ui.vista !== 'pizarra') return;
  ui.enfoque = !ui.enfoque; aplicarMenu();
  if (ui.enfoque) aviso('Modo enfoque: usa el botón de arriba o Ctrl + Shift + B para salir.');
}
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'b' || !S) return;
  e.preventDefault();
  if (e.shiftKey) alternarEnfoque(); else alternarBarraLateral();
});

// Menú lateral personalizable: orden y módulos ocultos
const VISTAS_FIJAS = ['inicio', 'configuracion'];
function vistasMenu(incluirOcultas = false) {
  const m = S.config.menu || {};
  const catalogo = [...VISTAS, ...(S.config.menusDocente || []).map((m) => ({ id: 'personal-' + m.id, nombre: m.nombre, ico: '📁' }))];
  const orden = (m.orden || []).map(id => catalogo.find(v => v.id === id)).filter(Boolean);
  const lista = [...orden, ...catalogo.filter(v => !orden.includes(v))];
  const ocultos = new Set(m.ocultos || []);
  return incluirOcultas ? lista : lista.filter((v) => VISTAS_FIJAS.includes(v.id) || !ocultos.has(v.id));
}
function vistaVisible(id) { return !(S.config.menu?.ocultos || []).includes(id); }
function renderNav(alertasInicio) {
  const insignia = typeof numeroAlertas === 'function' ? numeroAlertas(alertasInicio) : 0;
  document.getElementById('nav').innerHTML = vistasMenu().map((v) =>
    `<button class="${ui.vista === v.id || (ui.vista === 'menuDocente' && v.id === 'personal-' + S.config.menusDocente?.[ui.params.indice]?.id) || (ui.vista === 'editor' && v.id === 'planeaciones') || ((ui.vista === 'alumnos' || ui.vista === 'perfil') && v.id === 'grupos') || (ui.vista === 'piarEditor' && v.id === 'piar') || ((ui.vista === 'pruebaEditor' || ui.vista === 'bancoPreguntas') && v.id === 'pruebas') || (ui.vista === 'pizarra' && v.id === 'pizarras') ? 'activo' : ''}" onclick="${v.id === 'miClase' ? 'abrirMiClase()' : `ir('${v.id}')`}" title="${esc(v.nombre)}"><span class="ico">${v.ico}</span><span class="nom">${esc(v.nombre)}</span>${v.id === 'inicio' && insignia ? `<span class="insignia" title="Alertas y pendientes">${insignia}</span>` : ''}</button>`
  ).join('');
  document.getElementById('marca-sub').textContent = (S.config.institucion || 'Planeador docente') + ' · ' + S.config.anio;
}

const RENDERS = {};
function render() {
  capturarPendiente();
  const fn = RENDERS[ui.vista] || RENDERS.inicio;
  const alertasInicio = fn === RENDERS.inicio ? calcularAlertas() : undefined;
  renderNav(alertasInicio);
  document.getElementById('contenido').innerHTML = (ui.archivo ? bandaArchivo() : '') + (ui.vista === 'inicio' && ui.novedades ? tarjetaNovedades(ui.novedades) : '') + (alertasInicio ? fn(ui.params, alertasInicio) : fn(ui.params));
  if (ui.vista === 'inicio') recuperarPendiente();
  aplicarMenu();
  if (RENDERS[ui.vista + '_despues']) RENDERS[ui.vista + '_despues'](ui.params);
}

// ---------- Inicio ----------
RENDERS.inicio = (_params, alertas = calcularAlertas()) => {
  const c = S.config;
  const hoy = hoyISO();
  const limite = sumarDias(hoy, 7);
  const proximas = [];
  for (const p of S.planeaciones) {
    for (const s of p.sesiones || []) {
      if (s.fecha && s.fecha >= hoy && s.fecha <= limite) proximas.push({ p, s });
    }
  }
  proximas.sort((a, b) => a.s.fecha.localeCompare(b.s.fecha));
  const eventos = S.eventos.filter((e) => (e.fechaFin || e.fecha) >= hoy && e.fecha <= sumarDias(hoy, 30)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const periodo = periodoDeFecha(hoy);
  const borradores = S.planeaciones.filter((p) => p.estado !== 'terminada').length;
  const configurado = c.institucion && c.docente;
  const conAlertas = alertas.length || ['calificaciones','asistencia','calendario','comunicados'].some(vistaVisible);
  const planear = vistaVisible('planeaciones');
  const grupos = vistaVisible('grupos');
  const eventosVisibles = vistaVisible('calendario');
  const horarioVisible = vistaVisible('horario');

  return `
  <div class="cabecera"><div>
    <h1>${c.docente ? '¡Hola, ' + esc(c.docente.split(' ')[0]) + '!' : 'Bienvenido(a) a Tiza'}</h1>
    <p class="sub">${esc(fechaLarga(hoy))}${periodo ? ' · ' + esc(periodo.nombre) : ''}${c.institucion ? ' · ' + esc(c.institucion) : ''}</p>
  </div><div class="acciones">
    ${vistaVisible('planeaciones') ? `<button class="btn" onclick="nuevaPlaneacion()">＋ Nueva planeación</button>` : ''}
    ${vistaVisible('asistencia') ? `<button class="btn" onclick="ir('asistencia')">✅ Tomar asistencia</button>` : ''}
    ${vistaVisible('aula') ? `<button class="btn" onclick="abrirAula()">🎲 Herramientas de aula</button>` : ''}
    ${vistaVisible('pizarras') ? `<button class="btn" onclick="ir('pizarras')">🖍️ Tableros</button>` : ''}
  </div></div>

  ${!configurado ? `<div class="alerta info">Completa tus datos en <a href="#" onclick="irAConfig('institucion');return false">Configuración</a>.
    ${grupos ? `Crea tus <a href="#" onclick="ir('grupos');return false">grupos y alumnos</a>.` : ''}
    ${vistaVisible('curricular') ? `Revisa la <a href="#" onclick="ir('curricular');return false">planeación curricular</a>.` : ''}</div>` : ''}

  ${vistaVisible('miClase') ? `<div id="clase-en-inicio">${resumenClaseAhora()}</div>` : ''}
  <div class="rejilla ${conAlertas ? 'r2' : ''}" style="align-items:start">
    ${tarjetaMisPendientes()}
    ${conAlertas ? tarjetaAlertas(alertas) : ''}
  </div>
  ${vistaVisible('calificaciones') || (horarioVisible && planear) ? tarjetaSemana(alertas) : ''}
  ${horarioVisible ? tarjetaClasesHoy() : ''}
  ${grupos || planear ? `<div class="estadisticas">
    ${grupos ? `<div class="estadistica"><div class="num">${S.grupos.length}</div><div class="eti">Grupos</div></div>
    <div class="estadistica"><div class="num">${S.alumnos.filter((a) => a.activo !== false).length}</div><div class="eti">Estudiantes</div></div>` : ''}
    ${planear ? `<div class="estadistica"><div class="num">${S.planeaciones.length}</div><div class="eti">Planeaciones</div></div>
    <div class="estadistica"><div class="num">${borradores}</div><div class="eti">En borrador</div></div>` : ''}
    ${vistaVisible('banco') ? `<div class="estadistica"><div class="num">${S.planeaciones.filter((p) => p.enBanco).length}</div><div class="eti">En el banco</div></div>` : ''}
  </div>` : ''}

  <div class="rejilla ${planear && eventosVisibles ? 'r2' : ''}">
    ${planear ? `<div class="tarjeta"><h2>Clases de los próximos 7 días</h2>
      ${proximas.length ? `<ul class="lista-simple">${proximas.slice(0, 12).map(({ p, s }) => `
        <li><div><b>${esc(fechaLarga(s.fecha))}</b> · ${esc(nombreGrupoId(p.grupoId))} · ${esc(nombreArea(p.areaId))}<br>
        <span class="ayuda">${esc(s.titulo || p.titulo || 'Sin título')}</span></div>
        <button class="btn pequeno" onclick="editarPlaneacion('${p.id}')">Abrir</button></li>`).join('')}</ul>`
        : '<p class="ayuda">No hay clases planeadas para esta semana.</p>'}
    </div>` : ''}
    ${eventosVisibles ? `<div class="tarjeta"><h2>Próximos eventos (30 días)</h2>
      ${eventos.length ? `<ul class="lista-simple">${eventos.map((e) => `<li><div><span class="item ${esc(e.tipo)}" style="display:inline-block">${esc(nombreTipoAgenda(e.tipo))}</span> <b>${esc(e.titulo)}</b></div><span class="ayuda">${esc(fechaCorta(e.fecha))}${e.fechaFin && e.fechaFin !== e.fecha ? ' – ' + esc(fechaCorta(e.fechaFin)) : ''}</span></li>`).join('')}</ul>`
        : '<p class="ayuda">Sin eventos. Agrégalos desde el <a href="#" onclick="ir(\'calendario\')">Calendario</a>.</p>'}
    </div>` : ''}
  </div>`;
};

// ---------- Arranque ----------
async function iniciar() {
  const datos = await api.cargar();
  if (datos && datos.__bloqueado) { await refrescarEstadoAcceso(); mostrarBloqueo(iniciar); return; }
  refrescarEstadoAcceso();
  if (datos && datos.__error) {
    S = estadoInicial();
    render();
    aviso(datos.__error + ' Puedes restaurar un respaldo desde Configuración.', 'error');
    irAConfig('respaldos');
    return;
  }
  const recuperado = datos?.__recuperado;
  // Lo que ya está en la base de datos no se vuelve a enviar; lo que el programa quite o cambie al cargar, sí
  ultimasPartes = datos?.__enBD ? partesEstado(datos) : new Map();
  S = migrar(datos || estadoInicial());
  ultimasClaves = JSON.stringify(S.config.ia.claves || {});
  reiniciarRegistroNotas();
  await cargarRegistroNotas();
  sembrarBanco();
  sembrarInstrumentos();
  migrarPlantillas();
  aplicarApariencia();
  if (S.config.apariencia?.ortografia === false) api.ortografia(false);
  purgarPapelera();
  if (S.config.nube?.carpeta) api.configurarNube(S.config.nube.carpeta);
  if (S.config.actualizaciones?.auto !== false) setTimeout(() => buscarActualizaciones(true), 6000);
  guardar();
  // El asistente no tapa lo que el docente ya abrió (por ejemplo "Acerca de" desde el menú): saldrá la próxima vez
  if (!datos || (!S.config.configurado && !S.config.institucion)) {
    const estadoInicio = S;
    setTimeout(() => {
      // La configuración puede completarse o el docente puede navegar antes de que venza el temporizador.
      if (S === estadoInicio && !ui.archivo && ui.vista === 'inicio' && !S.config.configurado && !S.config.institucion && document.getElementById('modal-fondo').classList.contains('oculto')) abrirAsistente();
    }, 300);
  }
  render();
  if (recuperado) {
    abrirModal(`<h2>🛟 Datos recuperados</h2>
      <p>El archivo de datos estaba dañado (posiblemente por un apagón o un cierre inesperado). Se cargó automáticamente el respaldo
      <b>${esc(recuperado.desde)}</b>. Revisa que tus últimos cambios estén; si falta algo, en <b>Configuración → Respaldos automáticos</b> hay otros puntos de restauración.</p>
      <p class="ayuda">Se guardó una copia del archivo dañado como ${esc(recuperado.danado)} en la carpeta de datos.</p>
      <div class="botones"><button class="btn primario" onclick="cerrarModal()">Entendido</button></div>`);
  }
  // Limpieza en segundo plano de imágenes de tableros que ya no existen
  setTimeout(() => {
    const ids = (S.pizarras || []).map((t) => t.id);
    for (const e of S.papelera || []) for (const o of e.ops) if (o.ruta?.[0] === 'pizarras' && o.id) ids.push(o.id);
    api.limpiarRecursosTableros(ids).catch(() => {});
  }, 15000);
  iniciarCelular();
  comprobarNovedades(!!datos);
}
