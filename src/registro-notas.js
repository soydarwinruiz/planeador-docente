// ================= Registro de cambios de notas =================
// En cada guardado se comparan las notas (y recuperaciones) con las del guardado anterior y se anota cada cambio:
// fecha y hora, estudiante, actividad, nota anterior, nota nueva y desde dónde se hizo. Así queda constancia
// aunque el cambio venga del celular, de una importación, de una rúbrica o de borrar una actividad.

// El registro vive en un archivo aparte (registro-notas.jsonl, ver almacen.js): aquí se guarda una copia en memoria
// para mostrarlo y los cambios nuevos se envían al guardar.
const REG = { notas: null, recup: null, info: {}, origen: '', origenUsado: false, celdas: new Map(), cache: [], pend: [] };
const REGISTRO_MEMORIA = 200000;
async function cargarRegistroNotas() {
  REG.cache = Array.isArray(S.registroNotas) ? S.registroNotas.slice() : await api.registroLeer().catch(() => []);
}
// Registro que se muestra: el del año consultado (si se está viendo un año anterior) o el del año en curso
function registro() { return ui.archivo ? (S.registroNotas || []) : REG.cache; }
// Datos de versiones anteriores o de un respaldo que traen el registro dentro: se pasa a su archivo
async function externalizarRegistro() {
  const E = estadoActual();
  if (!Array.isArray(E.registroNotas)) return;
  const lista = E.registroNotas;
  await api.registroReemplazar(lista);
  REG.cache = lista.slice(); REG.pend = [];
  if (E.registroNotas === lista) delete E.registroNotas;
}
async function enviarRegistroPendiente() {
  if (!REG.pend.length) return;
  const lote = REG.pend.splice(0);
  try { await api.registroAgregar(lote); } catch (e) { REG.pend = lote.concat(REG.pend); throw e; }
}
const ORIGENES_REG = { computador: '💻 Computador', celular: '📱 Celular', importacion: '📥 Importación', rubrica: '📋 Rúbrica', 'instrumento-flexible': '📋 Instrumento flexible', retro: '✍️ Retroalimentación', lote: '👥 Nota por lote', restaurada: '↩️ Restaurada', papelera: '🗑️ Papelera' };

// Lo llaman las funciones que cambian notas desde un lugar especial (celular, importación…)
function origenNotas(o) { REG.origen = o; REG.origenUsado = false; }
// Cada operación conserva su propio origen aunque varias lleguen en los 400 ms del autoguardado.
function registrarOrigenCelda(act, al, antes, despues) {
  if (estadoActual() !== S || !REG.notas) return;
  REG.origenUsado = true;
  if (antes === despues) return;
  const porAlumno = REG.celdas.get(act) || new Map();
  const cambios = porAlumno.get(al) || [];
  cambios.push({ act, al, antes, despues, origen: REG.origen || 'computador', fecha: new Date().toISOString(),
    indice: (S.notasRubrica?.[act]?.[al]?._historial?.length || 0) - 1 });
  porAlumno.set(al, cambios);
  REG.celdas.set(act, porAlumno);
}
function copiaNotas(n) { const c = {}; for (const k in n || {}) c[k] = { ...n[k] }; return c; }
function copiaRecup(r) { const c = {}; for (const k in r || {}) { c[k] = {}; for (const a in r[k]) c[k][a] = r[k][a]?.nota; } return c; }
function infoActividades(E) {
  const m = {};
  for (const pl of E.planillas || []) for (const cr of pl.criterios || []) for (const a of cr.actividades || []) m[a.id] = { g: pl.grupoId, ar: pl.areaId, p: pl.periodoId, n: a.nombre, c: cr.nombre };
  return m;
}
// Índice de la valoración activa. El historial de cada estudiante solo crece.
// Dos combinaciones de criterios pueden producir la misma cifra.
function indicesValoracion(E) {
  const indices = {};
  for (const [act, alumnos] of Object.entries(E.notasRubrica || {})) {
    indices[act] = {};
    for (const [al, sel] of Object.entries(alumnos)) {
      if (Object.keys(sel).some(k => k !== '_historial')) indices[act][al] = (sel._historial?.length || 1) - 1;
    }
  }
  return indices;
}
// Toma la foto inicial (al abrir, al restaurar un respaldo o al iniciar un año) sin registrar nada
function reiniciarRegistroNotas() {
  const E = estadoActual();
  REG.celdas.clear(); REG.origenUsado = false;
  REG.valoraciones = indicesValoracion(E);
  REG.notas = copiaNotas(E.notas); REG.recup = copiaRecup(E.recuperaciones); REG.info = infoActividades(E); REG.origen = '';
}
function registrarCambiosNotas() {
  const E = estadoActual();
  if (!E || !REG.notas) return 0;
  const origen = !REG.origenUsado && REG.origen || 'computador';
  const fecha = new Date().toISOString();
  const info = infoActividades(E);
  const nuevos = [];
  const anotar = (act, al, antes, despues, extra = {}) => {
    const i = info[act] || REG.info[act] || {};
    const indice = extra.indice ?? REG.valoraciones?.[act]?.[al] ?? -1;
    nuevos.push({ ...(antes != null && !extra.tipo ? { valoracionAntes: indice } : {}), f: extra.fecha || fecha, act, al, antes: antes ?? null, despues: despues ?? null, o: extra.origen || origen, g: i.g || extra.g || '', ar: i.ar || extra.ar || '', p: i.p || extra.p || '', n: extra.n || i.n || '', c: i.c || '', ...(extra.tipo ? { tipo: extra.tipo } : {}) });
  };
  const ahora = E.notas || {};
  // Una nota nueva puede haberse borrado antes de guardar y faltar en ambas fotos.
  for (const act of new Set([...Object.keys(REG.notas), ...Object.keys(ahora), ...REG.celdas.keys()])) {
    const a = REG.notas[act] || {}, b = ahora[act] || {}, cambios = REG.celdas.get(act);
    if (a === b && !cambios) continue;
    for (const al of new Set([...Object.keys(a), ...Object.keys(b), ...(cambios ? cambios.keys() : [])])) {
      const x = a[al] === '' ? undefined : a[al], y = b[al] === '' ? undefined : b[al];
      const pasos = cambios?.get(al);
      if (pasos && pasos[0].antes === (x ?? null) && pasos.at(-1).despues === (y ?? null)) {
        for (const [i, paso] of pasos.entries()) {
          anotar(act, al, paso.antes, paso.despues, { ...paso, indice:i ? pasos[i-1].indice : undefined });
        }
      } else if (x !== y && !(x == null && y == null)) anotar(act, al, x, y);
    }
  }
  const recup = copiaRecup(E.recuperaciones);
  for (const k of new Set([...Object.keys(REG.recup), ...Object.keys(recup)])) {
    const a = REG.recup[k] || {}, b = recup[k] || {};
    for (const al of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[al] !== b[al]) { const [g, ar, p] = k.split('|'); anotar('rec:' + k, al, a[al], b[al], { g, ar, p, n: p === 'anual' ? 'Recuperación final del año' : 'Recuperación del periodo', tipo: 'recuperacion' }); }
    }
  }
  const valoraciones = indicesValoracion(E), notas = copiaNotas(ahora);
  if (nuevos.length) {
    // Evita expandir el lote como argumentos y no avanza la foto si algo falla.
    const inicio = REG.pend.length, memoria = REG.cache.length;
    try {
      for (let i = 0; i < nuevos.length; i += 4096) {
        const parte = nuevos.slice(i, i + 4096);
        REG.pend.push(...parte);
        REG.cache.push(...parte);
      }
    } catch (e) { REG.pend.length = inicio; REG.cache.length = memoria; throw e; }
    if (REG.cache.length > REGISTRO_MEMORIA) REG.cache.splice(0, REG.cache.length - REGISTRO_MEMORIA);
  }
  REG.valoraciones = valoraciones; REG.notas = notas; REG.recup = recup; REG.info = info;
  REG.origen = ''; REG.origenUsado = false; REG.celdas.clear();
  return nuevos.length;
}

function historialNota(actId, alumnoId) { return registro().filter((r) => r.act === actId && r.al === alumnoId); }
function fechaHoraReg(iso) { return new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function textoNotaReg(v) { return v == null ? '—' : fmtNota(+v); }

// Ventana con el historial de una nota (clic derecho sobre la nota en la planilla)
function verHistorialNota(actId, alumnoId) {
  const h = historialNota(actId, alumnoId).slice().reverse();
  const a = porId(S.alumnos, alumnoId);
  const act = REG.info[actId] || infoActividades(S)[actId] || {};
  abrirModal(`<h2>🕘 Historial de la nota</h2>
    <p><b>${esc(a ? nombreAlumno(a) : 'Estudiante')}</b> · ${esc(act.c ? act.c + ' · ' : '')}${esc(act.n || 'Actividad')}</p>
    <p>Entrega: ${esc(resumenEntrega(actId, alumnoId))}</p>
    ${(S.notasRubrica[actId]?.[alumnoId]?._historial || []).slice().reverse().map(v => `<details><summary>${esc(v.nombre)} · ${fmtNota(v.nota)} · ${v.fecha ? esc(fechaHoraReg(v.fecha)) : 'Valoración anterior'}</summary>
      <ul>${v.criterios.map(c => `<li>${esc(c.nombre)} · ${esc(c.nivel)} ${esc(c.descriptor)}</li>`).join('')}</ul></details>`).join('')}
    ${h.length ? `<table class="tabla"><thead><tr><th>Fecha del cambio</th><th class="num">Antes</th><th class="num">Después</th><th>Desde</th><th></th></tr></thead><tbody>
      ${h.map((r) => `<tr><td>${esc(fechaHoraReg(r.f))}</td><td class="num">${textoNotaReg(r.antes)}</td><td class="num"><b>${textoNotaReg(r.despues)}</b></td><td>${esc(ORIGENES_REG[r.o] || r.o)}</td>
        <td>${r.antes != null ? `<button class="btn pequeno" onclick="restaurarNotaRegistro('${esc(r.act)}','${esc(r.al)}',${+r.antes},${Number.isInteger(r.valoracionAntes) ? r.valoracionAntes : 'undefined'})" title="Volver a poner ${textoNotaReg(r.antes)}">↩️ ${textoNotaReg(r.antes)}</button>` : ''}</td></tr>`).join('')}
    </tbody></table>` : '<p class="ayuda">Esta nota no ha cambiado desde que se activó el registro.</p>'}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`);
}
function seleccionParaRestaurar(r, valor, historial, indice) {
  if (!r || !nivelesEnEscala(r)) return null;
  // En registros antiguos sin índice solo se puede inferir una coincidencia única.
  const candidatas = indice === undefined ? historial.filter(v => v.nota === valor) : [historial[indice]];
  const v = candidatas.length === 1 && candidatas[0];
  if (!v || v.nota !== valor || JSON.stringify(v.instrumento) !== JSON.stringify(r)) return null;
  const sel = {};
  for (const c of r.criterios) {
    if (v.seleccion) sel[c.id] = v.seleccion[c.id];
    else {
      const nivel = v.criterios.find(x => x.nombre === c.nombre)?.nivel;
      const nombres = tipoInstrumento(r) === 'cotejo' ? ['No','Sí'] : r.niveles.map(n => n.nombre);
      if (nombres.filter(n => n === nivel).length !== 1) return null;
      sel[c.id] = nombres.indexOf(nivel);
    }
  }
  const n = notaDesdeRubrica(r, sel);
  return n != null && redondear(n) === valor ? sel : null;
}
function restaurarNotaRegistro(actId, alumnoId, valor, indice) {
  if(actId.startsWith('rec:')?!permitirPeriodoDocente(actId.slice(4).split('|')[2]):!permitirActividadDocente(actId))return;
  if (valor != null && !notaEnEscalaActual(valor)) return aviso('La nota histórica está fuera de la escala actual. Se conservó la planilla.', 'error');
  let avisoCriterios = '';
  if (actId.startsWith('rec:')) {
    const k = actId.slice(4);
    (((S.recuperaciones ||= {})[k] ||= {})[alumnoId] ||= {}).nota = valor;
  } else {
    if (!infoActividades(S)[actId]) return aviso('La actividad ya no existe. Recupérala primero desde la papelera.', 'error');
    const r = porId(S.rubricas, buscarActividad(actId)?.rubricaId);
    const historial = S.notasRubrica[actId]?.[alumnoId]?._historial || [];
    const sel = seleccionParaRestaurar(r, valor, historial, indice);
    origenNotas('restaurada');
    if (sel) registrarValoracion(actId, alumnoId, r, sel, valor);
    else {
      registrarNota(actId, alumnoId, valor);
      if (r) avisoCriterios = ' Se recuperó solo la cifra. Revisa los criterios antes de volver a calificar.';
    }
  }
  if (actId.startsWith('rec:')) origenNotas('restaurada');
  guardar(); cerrarModal(); render();
  aviso(`Nota restaurada: ${fmtNota(valor)}${avisoCriterios}`, 'ok');
}

// Pestaña "Registro de cambios" en Evaluación y notas
function filtrarRegistroNotas(c, f) {
  return registro().filter(r => {
    if ((c.grupoId && c.grupoId !== r.g) || (c.areaId && c.areaId !== r.ar) ||
        (c.periodoId && c.periodoId !== r.p) || (f.alumnoId && f.alumnoId !== r.al) ||
        (f.origen && f.origen !== r.o)) return false;
    if (!f.desde && !f.hasta) return true;
    const dia = isoLocal(new Date(r.f));
    return (!f.desde || dia >= f.desde) && (!f.hasta || dia <= f.hasta);
  }).reverse();
}
function vistaRegistroNotas(c) {
  const f = (ui.regF ||= { alumnoId: '', desde: '', hasta: '', origen: '' });
  if (f.alumnoId && !alumnosDe(c.grupoId).some(a => a.id === f.alumnoId)) f.alumnoId = '';
  const lista = filtrarRegistroNotas(c,f);
  const visibles = lista.slice(0, 500);
  return `<div class="filtros tarjeta">
      <div><label>Estudiante</label><select onchange="ui.regF.alumnoId=this.value;render()"><option value="">Todos</option>${alumnosDe(c.grupoId).map((a) => `<option value="${a.id}" ${f.alumnoId === a.id ? 'selected' : ''}>${esc(nombreAlumno(a))}</option>`).join('')}</select></div>
      <div><label>Desde</label><input type="date" value="${esc(f.desde)}" onchange="ui.regF.desde=this.value;render()"></div>
      <div><label>Hasta</label><input type="date" value="${esc(f.hasta)}" onchange="ui.regF.hasta=this.value;render()"></div>
      <div><label>Origen</label><select onchange="ui.regF.origen=this.value;render()"><option value="">Todos</option>${Object.entries(ORIGENES_REG).map(([k, t]) => `<option value="${k}" ${f.origen === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div style="align-self:end"><button class="btn" onclick="exportarRegistroNotas()">⬇️ Excel · ${lista.length} filas</button>
        ${c.grupoId ? '<button class="btn" onclick="exportarGrupoRegistro()">Todo el grupo…</button>' : ''}</div>
    </div>
    <div class="tarjeta">${visibles.length ? `<table class="tabla"><thead><tr><th>Fecha del cambio</th><th>Estudiante</th><th>Actividad</th><th>Fecha de entrega</th><th class="num">Antes</th><th class="num">Después</th><th>Desde</th><th></th></tr></thead><tbody>
      ${visibles.map((r) => { const a = porId(S.alumnos, r.al); return `<tr><td style="white-space:nowrap">${esc(fechaHoraReg(r.f))}</td><td>${esc(a ? nombreAlumno(a) : '(estudiante retirado)')}</td>
        <td>${esc(r.c ? r.c + ' · ' : '')}${esc(r.n || '')}</td><td>${esc(fechaDeEntrega(r.act, r.al) || '—')}</td><td class="num">${textoNotaReg(r.antes)}</td><td class="num"><b class="${claseNota(r.despues)}">${textoNotaReg(r.despues)}</b></td><td>${esc(ORIGENES_REG[r.o] || r.o)}</td>
        <td><button class="icono" title="Historial de esta nota" onclick="verHistorialNota('${esc(r.act)}','${esc(r.al)}')">🕘</button></td></tr>`; }).join('')}
    </tbody></table>${lista.length > visibles.length ? `<p class="ayuda">Se muestran los 500 cambios más recientes de ${lista.length}. Usa los filtros o exporta a Excel.</p>` : ''}`
      : '<div class="vacio">No hay cambios de notas con estos filtros.</div>'}
    <p class="ayuda">Cada vez que una nota se pone, se cambia o se borra (en el computador, desde el celular, al importar, con rúbrica o al eliminar una actividad) queda aquí. Clic derecho sobre una nota de la planilla muestra su historial y permite volver a un valor anterior. El registro de cada año queda en Años anteriores.</p></div>`;
}
async function exportarGrupoRegistro() {
  const estado = S, grupoId = ui.cal.grupoId;
  if (!grupoId) return;
  const lista = filtrarRegistroNotas({grupoId},{});
  if (await confirmar(`¿Exportar las ${lista.length} filas de ${nombreGrupoId(grupoId)} de todas las áreas y periodos, sin aplicar los filtros?`, {boton:'Exportar grupo',peligro:false}) && S === estado && ui.cal?.grupoId === grupoId) {
    exportarRegistroNotas(lista, {grupoId});
  }
}
function exportarRegistroNotas(lista = filtrarRegistroNotas(ui.cal,ui.regF || {}), c = ui.cal) {
  const indice = new Map(S.alumnos.map(a => [a.id,a]));
  const fecha = new Intl.DateTimeFormat('es-CO');
  const hora = new Intl.DateTimeFormat('es-CO', {hour:'2-digit', minute:'2-digit'});
  const filas = [['Fecha del cambio', 'Hora', 'Estudiante', 'Grupo', 'Área', 'Periodo', 'Componente', 'Actividad', 'Nota anterior', 'Nota nueva', 'Desde', 'Fecha de entrega']];
  for (const r of lista) {
    const a = indice.get(r.al), d = new Date(r.f), valida = Number.isFinite(d.getTime());
    filas.push([valida ? fecha.format(d) : '', valida ? hora.format(d) : '', a ? nombreAlumno(a) : '', nombreGrupoId(r.g), nombreArea(r.ar), r.p === 'anual' ? 'Año' : nombrePeriodo(r.p), r.c || '', r.n || '', textoNotaReg(r.antes), textoNotaReg(r.despues), (ORIGENES_REG[r.o] || r.o).replace(/^\S+\s/, ''), fechaDeEntrega(r.act, r.al)]);
  }
  exportarExcel(`Registro de cambios de notas ${nombreGrupoId(c.grupoId)} ${nombreArea(c.areaId)}`, filas);
}
