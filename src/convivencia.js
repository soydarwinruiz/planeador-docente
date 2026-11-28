// Manual institucional y seguimiento individual de situaciones de convivencia.
const TIPOS_SITUACION = ['I', 'II', 'III'];

function tarjetaManualConvivencia() {
  return TIPOS_SITUACION.map((tipo) => {
    const regla = S.config.manualConvivencia?.[tipo] || {};
    return `<div class="tarjeta"><h3>Situaciones tipo ${tipo}</h3>
      <div class="campo"><label for="manual-${tipo}">Qué establece el manual de convivencia</label>
      <textarea id="manual-${tipo}" placeholder="Artículo, numeral o descripción de las situaciones" oninput="guardarReglaConvivencia('${tipo}','referencia',this.value)">${esc(regla.referencia)}</textarea></div>
      <div class="campo"><label for="acciones-${tipo}">Acciones que se deben tomar</label>
      <textarea id="acciones-${tipo}" oninput="guardarReglaConvivencia('${tipo}','acciones',this.value)">${esc(regla.acciones)}</textarea></div></div>`;
  }).join('');
}
function guardarReglaConvivencia(tipo, campo, valor) {
  const manual = S.config.manualConvivencia ||= {};
  (manual[tipo] ||= {})[campo] = valor;
  guardar();
}
function dialogoSituacion(alumnoId, grupoId) {
  const alumno = porId(S.alumnos, alumnoId);
  if (!alumno) return;
  abrirModal(`<h2>Situación de convivencia</h2><p>${esc(nombreAlumno(alumno))}</p>
    <div class="campo"><label for="sit-tipo">Clasificación según el manual</label><select id="sit-tipo" onchange="cargarReglaSituacion()">
      <option value="">Selecciona el tipo…</option>${TIPOS_SITUACION.map((t) => `<option value="${t}">Tipo ${t}</option>`).join('')}</select></div>
    <div class="campo"><label for="sit-fecha">Fecha del hecho</label><input id="sit-fecha" type="date" value="${hoyISO()}"></div>
    <div class="campo"><label for="sit-hecho">Hechos observados</label><textarea id="sit-hecho"></textarea></div>
    <div class="campo"><label for="sit-manual">Referencia del manual aplicable</label><textarea id="sit-manual"></textarea></div>
    <div class="campo"><label for="sit-acciones">Acciones que se deben tomar</label><textarea id="sit-acciones"></textarea></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarSituacion('${alumnoId}','${grupoId}')">Guardar situación</button></div>`);
}
function cargarReglaSituacion() {
  const tipo = document.getElementById('sit-tipo').value;
  const regla = S.config.manualConvivencia?.[tipo] || {};
  document.getElementById('sit-manual').value = regla.referencia || '';
  document.getElementById('sit-acciones').value = regla.acciones || '';
}
function guardarSituacion(alumnoId, grupoId) {
  const leer = (id) => document.getElementById('sit-' + id).value.trim();
  const situacion = leer('tipo'), fecha = leer('fecha'), texto = leer('hecho');
  if (!TIPOS_SITUACION.includes(situacion) || !fecha || !texto) return aviso('Elige el tipo y escribe la fecha y los hechos.', 'error');
  (S.anotaciones ||= []).push({ id: uid(), alumnoId, grupoId, fecha, texto, tipo: 'convivencia', origen: 'pc',
    creada: new Date().toISOString(), situacion, referencia: leer('manual'), acciones: leer('acciones'), seguimientos: [] });
  guardar(); cerrarModal(); render();
}
function dialogoSeguimientoSituacion(id) {
  const x = porId(S.anotaciones, id);
  if (!x) return;
  abrirModal(`<h2>Agregar seguimiento</h2><p>${esc(x.texto)}</p>
    <div class="campo"><label for="sit-seguimiento">Acciones realizadas, acuerdos o resultado</label><textarea id="sit-seguimiento"></textarea></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarSeguimientoSituacion('${id}')">Guardar seguimiento</button></div>`);
}
function guardarSeguimientoSituacion(id) {
  const x = porId(S.anotaciones, id);
  const texto = document.getElementById('sit-seguimiento').value.trim();
  if (!x || !texto) return aviso('Escribe el seguimiento.', 'error');
  (x.seguimientos ||= []).push({ fecha: hoyISO(), texto });
  guardar(); cerrarModal(); render();
}
function detalleSituacion(x) {
  return [
    x.referencia && 'Manual de convivencia: ' + x.referencia,
    x.acciones && 'Acciones previstas: ' + x.acciones,
    ...(x.seguimientos || []).map((s) => 'Seguimiento del ' + fechaCorta(s.fecha) + ': ' + s.texto),
  ].filter(Boolean).join('\n');
}
function tipoDeAnotacion(x) {
  return x.situacion ? 'Situación tipo ' + x.situacion : TIPOS_ANOTACION[x.tipo] || x.tipo;
}
function historialAnotaciones(alumnoId) {
  return (S.anotaciones || []).filter((x) => x.alumnoId === alumnoId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.creada).localeCompare(String(a.creada)));
}
async function exportarHistorialAnotaciones(alumnoId) {
  const alumno = porId(S.alumnos, alumnoId);
  const lista = historialAnotaciones(alumnoId);
  if (!alumno || !lista.length) return aviso('Todavía no hay anotaciones para exportar.');
  const nombre = nombreAlumno(alumno);
  const r = await api.exportarWordCurricular('tabla', 'Historial de anotaciones - ' + nombre, {
    config: S.config, titulo: 'Historial de anotaciones', subtitulo: nombre,
    ident: [['Grupo', nombreGrupoId(alumno.grupoId)], ['Institución', S.config.institucion || '']],
    columnas: [{ t: 'Fecha', ancho: 13 }, { t: 'Tipo', ancho: 17 }, { t: 'Anotación', ancho: 33 }, { t: 'Acciones y seguimiento', ancho: 37 }],
    filas: lista.map((x) => [fechaCorta(x.fecha), tipoDeAnotacion(x), x.texto, detalleSituacion(x)]),
  });
  if (r.ok) aviso('Historial exportado a Word', 'ok'); else if (r.error) aviso(r.error, 'error');
}
