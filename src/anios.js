// ================= Años anteriores: archivo de consulta =================
// Al iniciar un año lectivo, el año que termina se archiva completo (grupos, estudiantes, notas, asistencia,
// observaciones, PIAR…). Se puede consultar en modo solo lectura con todas las vistas del programa
// (planillas, consolidados, seguimiento, informes y exportaciones), mientras el año en curso sigue intacto.

let cambioAnioEnCurso = false;
// Finaliza los cambios pendientes antes de archivar. Si falla el guardado o el respaldo, no se cambia de año.
async function archivarAntesDeCambiarAnio() {
  cerrarPapelera();
  clearTimeout(temporizadorGuardado); temporizadorGuardado = null;
  cadenaGuardado = cadenaGuardado.then(pasoGuardado);
  await cadenaGuardado;
  if (reintentoGuardado.n) { aviso('No se pudieron guardar los cambios pendientes. No se cambió de año.', 'error'); return false; }
  const r = await api.aniosArchivar(textoEstado());
  if (!r?.ok) { aviso('No se pudo archivar el año: ' + (r?.error || 'error desconocido') + '. No se cambió de año.', 'error'); return false; }
  return r;
}

function bandaArchivo() {
  const m = ui.archivo.meta;
  return `<div id="banda-archivo"><span>🗄️ Consultando el año <b>${esc(m.anio)}</b>${m.institucion ? ' · ' + esc(m.institucion) : ''} · <b>solo lectura</b>: lo que cambies aquí no se guarda.</span>
    <button class="btn pequeno" onclick="salirDeArchivo()">↩️ Volver al año ${esc(ui.archivo.actual.config.anio)}</button></div>`;
}

RENDERS.anios = () => {
  setTimeout(dibujarListaAnios, 0);
  return `<div class="cabecera"><div><h1>🗄️ Años anteriores</h1>
    <p class="sub">Año activo: <b>${esc(estadoActual().config.anio)}</b>. Consulta años archivados sin modificar el activo o reactívalos para continuar trabajando.</p></div>
    <div class="acciones">
      <button class="btn primario" onclick="nuevoAnio()">Cambiar o iniciar año…</button>
      <button class="btn" onclick="dialogoRecuperarAnio()">Recuperar año de respaldos…</button>
      <button class="btn" onclick="verPapeleraAnios()">🗑 Papelera de años</button>
      <button class="btn" onclick="archivarCopiaActual()" title="Guarda una copia del año en curso sin borrar nada">📸 Archivar una copia del año actual</button>
      <button class="btn" onclick="importarAnio()" title="Por ejemplo, el respaldo que se guardó al iniciar el año con una versión anterior del programa">📥 Importar un año desde un respaldo…</button>
    </div></div>
  <div class="tarjeta" id="lista-anios"><p class="ayuda">Cargando…</p></div>
  <p class="ayuda">Los años se archivan al cambiar de año lectivo. Reactivar conserva una copia del activo y del archivo elegido. Si eliminaste un archivo, puedes intentar recuperarlo de los respaldos automáticos disponibles, sin reemplazar el año activo.</p>`;
};
async function dibujarListaAnios() {
  const el = document.getElementById('lista-anios');
  if (!el) return;
  const lista = await api.aniosListar();
  el.innerHTML = lista.length ? `<table class="tabla"><thead><tr><th>Año</th><th>Institución</th><th class="num">Grupos</th><th class="num">Estudiantes</th><th class="num">Planeaciones</th><th>Archivado</th><th></th></tr></thead><tbody>
    ${lista.map((m) => `<tr><td><b>${esc(m.anio)}</b>${m.nota ? `<br><span class="ayuda">${esc(m.nota)}</span>` : ''}</td><td>${esc(m.institucion)}</td><td class="num">${m.grupos}</td><td class="num">${m.estudiantes}</td><td class="num">${m.planeaciones}</td>
      <td>${esc(new Date(m.archivado).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }))}</td>
      <td style="white-space:nowrap"><button class="btn pequeno primario" onclick="consultarAnio('${esc(m.id)}')">👁️ Consultar</button>
      ${+m.anio !== +estadoActual().config.anio && !ui.archivo ? `<button class="btn pequeno" onclick="reactivarAnio('${esc(m.id)}')">↩ Reactivar</button>` : ''}
      <button class="icono" title="Eliminar" onclick="eliminarAnio('${esc(m.id)}','${esc(m.anio)}')">🗑️</button></td></tr>`).join('')}
    </tbody></table>` : '<div class="vacio"><div class="grande">🗄️</div>Aún no hay años archivados.</div>';
}

async function consultarAnio(id) {
  if (ui.archivo) salirDeArchivo(false);
  const meta = (await api.aniosListar()).find((m) => m.id === id);
  let datos;
  try { datos = await api.aniosLeer(id); } catch (e) { aviso('No se pudo abrir ese año: ' + e.message, 'error'); return; }
  if (typeof cancelarPapelera === 'function') cancelarPapelera();
  ui.archivo = { actual: S, meta: meta || { id, anio: datos.config?.anio || '' } };
  S = migrar(datos);
  S.config.ia = ui.archivo.actual.config.ia; // las sugerencias con IA siguen disponibles
  S.config.apariencia = ui.archivo.actual.config.apariencia;
  reiniciarFiltros(); // los filtros de cada vista apuntan a grupos del año en curso
  document.body.classList.add('modo-archivo');
  ir('calificaciones');
  aviso(`Consultando el año ${ui.archivo.meta.anio}`, 'ok');
}
function salirDeArchivo(mostrar = true) {
  if (!ui.archivo) return;
  if (typeof cancelarPapelera === 'function') cancelarPapelera();
  S = ui.archivo.actual;
  ui.archivo = null;
  reiniciarFiltros();
  document.body.classList.remove('modo-archivo');
  if (mostrar) ir('anios');
}

function reiniciarFiltros() { for (const k of Object.keys(ui)) if (!['vista', 'params', 'archivo', 'enfoque'].includes(k)) delete ui[k]; }

async function archivarCopiaActual() {
  if (ui.archivo) return aviso('Primero vuelve al año en curso.', 'error');
  if (cambioAnioEnCurso) return;
  cambioAnioEnCurso = true;
  try {
    const r = await archivarAntesDeCambiarAnio();
    if (r) { aviso(`Copia del año ${r.meta.anio} archivada`, 'ok'); dibujarListaAnios(); }
  } catch (e) { aviso('No se pudo archivar: ' + e.message, 'error'); }
  finally { cambioAnioEnCurso = false; }
}
async function importarAnio() {
  const r = await api.aniosImportar();
  if (r.ok) { aviso(`Año ${r.meta.anio} archivado desde el respaldo`, 'ok'); dibujarListaAnios(); } else if (r.error) aviso(r.error, 'error');
}
async function reactivarAnio(id) {
  if (ui.archivo || cambioAnioEnCurso) return aviso('Primero vuelve al año en curso.', 'error');
  cambioAnioEnCurso = true;
  try {
    const datos = await api.aniosLeer(id);
    const anio = +datos.config?.anio;
    if (!anioLectivoValido(anio) || anio === +S.config.anio) return aviso('Elige un archivo de otro año lectivo válido.', 'error');
    if (!(await confirmar(`¿Reactivar el año ${anio}? Se archivará el año ${S.config.anio} con sus datos actuales. El archivo original de ${anio} también se conserva.`, { boton: 'Reactivar', peligro: false, papelera: false }))) return;
    if (!(await archivarAntesDeCambiarAnio())) return;
    aplicarRespaldo(datos);
    aviso(`Año ${anio} reactivado. Puedes volver al otro año desde Años anteriores.`, 'ok');
  } catch (e) { aviso('No se pudo reactivar: ' + e.message, 'error'); }
  finally { cambioAnioEnCurso = false; }
}
function dialogoRecuperarAnio() {
  if (ui.archivo || cambioAnioEnCurso) return aviso('Primero vuelve al año en curso.', 'error');
  abrirModal(`<h2>Recuperar un año eliminado</h2><p>Se busca el año en los respaldos automáticos que aún estén disponibles. Si se encuentra, se guarda como archivo sin sustituir el año activo. No se pueden reconstruir datos que ya no existan en ningún respaldo.</p>
    <label>Año a recuperar<input id="rec-anio" type="number" min="2000" max="2100" step="1" value="${new Date().getFullYear()}"></label>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="recuperarAnioDeRespaldos()">Buscar y recuperar</button></div>`);
}
async function recuperarAnioDeRespaldos() {
  if (ui.archivo || cambioAnioEnCurso) return;
  const anio = +document.getElementById('rec-anio').value;
  if (!anioLectivoValido(anio) || anio === +S.config.anio) return aviso('Elige un año distinto del activo, entre 2000 y 2100.', 'error');
  cambioAnioEnCurso = true;
  cerrarModal();
  try {
    const r = await api.aniosRecuperar(anio);
    if (!r?.ok) return aviso(r?.error || 'No se encontró ese año.', 'error');
    aviso(`Año ${anio} recuperado como archivo. Puedes consultarlo o reactivarlo.`, 'ok');
    ir('anios');
  } catch (e) { aviso('No se pudo recuperar: ' + e.message, 'error'); }
  finally { cambioAnioEnCurso = false; }
}
async function eliminarAnio(id, anio) {
  if (cambioAnioEnCurso) return;
  if (!(await confirmar(`¿Enviar el archivo del año ${anio} a la papelera? Podrás recuperarlo hasta que lo elimines definitivamente. El año activo no cambiará.`, { papelera: false }))) return;
  if (ui.archivo?.meta.id === id) salirDeArchivo(false);
  try {
    const r = await api.aniosEliminar(id);
    if (!r?.ok) return aviso(r?.error || 'No se pudo eliminar el año.', 'error');
    aviso('Año enviado a la papelera. Puedes restaurarlo sin sustituir el año activo.', 'ok');
    render();
  } catch (e) { aviso('No se pudo eliminar: ' + e.message, 'error'); }
}

async function verPapeleraAnios() {
  if (ui.archivo) return aviso('Vuelve al año en curso.', 'error');
  try {
    const lista = await api.aniosPapelera();
    abrirModal(`<h2>Papelera de años lectivos</h2><p>Los archivos se conservan hasta que decidas borrarlos definitivamente; no se purgan automáticamente.</p>
      ${lista.length ? '<ul class="lista-simple">' + lista.map(m => `<li><div><b>${esc(m.anio)}</b> · ${esc(m.institucion)}<br><span class="ayuda">Eliminado ${esc(fechaCorta(m.eliminado.slice(0,10)))}</span></div><span class="fila"><button class="btn pequeno" onclick="restaurarAnioPapelera('${esc(m.id)}')">Restaurar</button><button class="btn pequeno peligro" onclick="purgarAnioPapelera('${esc(m.id)}')">Eliminar definitivamente</button></span></li>`).join('') + '</ul>' : '<p>La papelera está vacía.</p>'}
      <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`);
  } catch(e) { aviso(e.message,'error'); }
}
async function restaurarAnioPapelera(id) {
  const r = await api.aniosRestaurarPapelera(id);
  if (!r.ok) return aviso(r.error,'error');
  cerrarModal(); render(); aviso('Archivo restaurado','ok');
}
async function purgarAnioPapelera(id) {
  if (!(await confirmar('¿Eliminar definitivamente esta copia? Solo podrá recuperarse si queda otro respaldo.', { boton:'Eliminar definitivamente', papelera:false }))) return;
  const r = await api.aniosPurgarPapelera(id);
  if (!r.ok) return aviso(r.error,'error');
  render(); aviso('Archivo eliminado','ok');
}
