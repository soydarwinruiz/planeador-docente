// ================= Configuración y respaldos =================

function campoConfig(k, t, tipo = 'text', extra = '') {
  return `<div class="campo"><label>${esc(t)}</label><input type="${tipo}" value="${esc(S.config[k] ?? '')}" ${extra} onchange="${tipo === 'number' ? `cambiarNumeroConfig('${k}',this)` : `S.config['${k}']=this.value;guardar();renderNav()`}"></div>`;
}

// No reinterpretar calificaciones ni eliminar cifras que no cabrían en la nueva escala.
function escalaAdmiteRegistros(min, max) {
  const fuera = n => n != null && n !== '' && (!Number.isFinite(+n) || +n < min || +n > max);
  let total = 0;
  for (const grupo of Object.values(S.notas || {}))
    for (const n of Object.values(grupo)) if (fuera(n)) total++;
  for (const grupo of Object.values(S.recuperaciones || {}))
    for (const r of Object.values(grupo)) if (fuera(r?.nota)) total++;
  for (const r of S.valoracionesFlexibles || []) if (fuera(r.nota)) total++;
  if (total) aviso('Hay ' + total + ' calificación(es) fuera de la nueva escala. Se conservó la escala anterior. Revisa los registros o cambia la escala al iniciar un año nuevo.', 'error');
  return total === 0;
}

// Números de la configuración con validación (año lectivo y escala de valoración)
function cambiarNumeroConfig(k, input) {
  if(['escalaMin','escalaMax','notaAprobacion','decimales'].includes(k) && Object.values(S.cierresPeriodos||{}).some(c=>c.cerrado)){input.value=S.config[k];return aviso('Reabre los periodos antes de cambiar la escala.','error');}
  const v = +String(input.value).replace(',', '.');
  const c = S.config;
  const prueba = { escalaMin: +c.escalaMin, escalaMax: +c.escalaMax, notaAprobacion: +c.notaAprobacion, [k]: v };
  let error = '';
  if (input.value === '' || !Number.isFinite(v)) error = 'Escribe un número.';
  else if (k === 'anio' && (!Number.isInteger(v) || v < 2000 || v > 2100)) error = 'El año lectivo debe ser un año completo, por ejemplo 2027.';
  else if (['escalaMin', 'escalaMax', 'notaAprobacion'].includes(k) && !(prueba.escalaMin < prueba.escalaMax && prueba.notaAprobacion >= prueba.escalaMin && prueba.notaAprobacion <= prueba.escalaMax))
    error = 'La nota mínima debe ser menor que la máxima, y la aprobatoria debe estar entre las dos.';
  if (error) { aviso(error, 'error'); input.value = c[k]; return; }
  if (k === 'anio' && v !== +c.anio) {
    input.value = c.anio;
    // Solo el asistente de una instalación vacía puede ajustar el año sin crear un archivo.
    const inicial = !c.configurado && !S.grupos.length && !S.alumnos.length && !S.planeaciones.length &&
      !S.planillas.length && !S.eventos.length && !Object.keys(S.cronograma || {}).length;
    if (!inicial) { nuevoAnio(v); return; }
    const delta = v - (+c.anio || new Date().getFullYear());
    c.periodos.forEach(p => { p.inicio = correrAnio(p.inicio, delta); p.fin = correrAnio(p.fin, delta); });
    if (ui.wiz) {
      ui.wiz.inicio = correrAnio(ui.wiz.inicio, delta);
      ui.wiz.fin = correrAnio(ui.wiz.fin, delta);
    }
    delete ui.calMes;
    input.value = v;
  }
  if (['escalaMin','escalaMax'].includes(k) && v !== +c[k] && !escalaAdmiteRegistros(prueba.escalaMin, prueba.escalaMax)) {
    input.value = c[k]; return;
  }
  c[k] = v;
  if (['escalaMin','escalaMax','notaAprobacion','decimales'].includes(k)) sincronizarBancoEscala();
  guardar(); renderNav();
}
// Avisos sobre los periodos: fechas al revés o periodos que se cruzan
function problemasPeriodos() {
  const r = [];
  const ps = S.config.periodos;
  const huerfanas = flexRegistros().filter(v => !porId(ps, v.periodoId));
  if (huerfanas.length) r.push(`Hay ${huerfanas.length} valoración(es) sin periodo vigente. Consulta las valoraciones guardadas y tu respaldo anterior.`);
  const sueltas = S.planillas.filter(pl => pl.periodoId && !porId(ps, pl.periodoId));
  if (sueltas.length) r.push(`Hay ${sueltas.length} planilla(s) sin periodo vigente. Sus notas no cuentan en el consolidado anual. Revisa tu respaldo anterior.`);
  ps.forEach((p) => { if (p.inicio && p.fin && p.inicio > p.fin) r.push(`"${p.nombre}" termina antes de empezar.`); });
  const orden = ps.filter((p) => p.inicio && p.fin).sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (let i = 1; i < orden.length; i++) if (orden[i].inicio <= orden[i - 1].fin) r.push(`"${orden[i - 1].nombre}" y "${orden[i].nombre}" se cruzan en las fechas.`);
  return r;
}

RENDERS.configuracion = () => {
  const c = S.config;
  const sumaPer = c.periodos.reduce((s, p) => s + (+p.peso || 0), 0);
  return `
  <div class="cabecera"><div><h1>Configuración</h1><p class="sub">Abre solo la sección que necesitas. El programa recuerda cuáles dejaste abiertas.</p></div>
    <div class="acciones"><button class="btn" onclick="abrirAcercaDe()">ℹ️ Acerca de Tiza</button><button class="btn" onclick="dialogoAtajosDocente()">Atajos de teclado</button><button class="btn" onclick="abrirSeccionesConfig(true)">Abrir todo</button><button class="btn" onclick="abrirSeccionesConfig(false)">Cerrar todo</button>
      <button class="btn primario" onclick="abrirAsistente()">🧭 Asistente de configuración inicial</button></div></div>
  <div class="tarjeta" style="padding:10px 14px"><input id="buscar-config" placeholder="🔎 Buscar en la configuración (membrete, clave, recuperación, color, celular…)" oninput="filtrarConfig(this.value)"></div>

  ${seccionConfig('plantilla-base','📋','Plantilla base de planeación','Formato inicial para nuevas planeaciones y plantillas', `
    <p>Los cambios se aplican al crear una planeación o plantilla nueva.</p>
    <button class="btn" onclick="editarBaseConfigurada()">Editar plantilla base</button>`)}
  ${seccionConfig('institucion', '🏫', 'Institución y docente', 'Datos institucionales y hoja membrete de los documentos', `
  <div class="tarjeta"><h2>Datos institucionales</h2>
    <div class="rejilla r3">
      ${campoConfig('institucion', 'Institución educativa')}
      ${campoConfig('sede', 'Sede')}
      ${campoConfig('municipio', 'Municipio / ciudad')}
      ${campoConfig('docente', 'Nombre del docente')}
      ${campoConfig('coordinador', 'Coordinador(a) académico(a)')}
      ${campoConfig('anio', 'Año lectivo', 'number', 'min="2000" max="2100"')}
    </div>
  </div>

  ${editorJornadas()}
  ${tarjetaTiposAgenda()}
  ${tarjetaMembrete()}`)}

  ${seccionConfig('convivencia', '📖', 'Manual de convivencia', 'Situaciones tipo I, II y III y acciones previstas por la institución', tarjetaManualConvivencia())}

  ${seccionConfig('pei', '📄', 'Proyecto Educativo Institucional (PEI)', 'PDF y orientaciones para planear clases', `
    <div class="tarjeta"><h2>PEI de la institución</h2>
    <p class="ayuda">Adjunta el PDF para consultarlo en este computador. Puedes escribir las orientaciones aunque no tengas el PDF.</p>
    <div class="fila"><button class="btn" id="pei-adjuntar" onclick="adjuntarPEI()">Adjuntar PDF</button>
    <button class="btn" id="pei-abrir" disabled onclick="consultarPEI()">Abrir PDF</button></div>
    <div class="campo"><label for="pei-orientaciones">Orientaciones para la planeación</label>
    <textarea id="pei-orientaciones" rows="5" placeholder="Por ejemplo, cómo aplicar el enfoque pedagógico del colegio, sus proyectos transversales o sus acuerdos de evaluación." oninput="S.config.peiOrientaciones=this.value;guardar()">${esc(c.peiOrientaciones || '')}</textarea></div></div>`)}

  ${seccionConfig('evaluacion', '📊', 'Evaluación (SIEE)', 'Escala, desempeños, recuperaciones, periodos y componentes de evaluación', `
  <div class="tarjeta"><h2>Escala de valoración (SIEE)</h2>
    <div class="rejilla r4">
      ${campoConfig('escalaMin', 'Nota mínima', 'number', 'step="0.1"')}
      ${campoConfig('escalaMax', 'Nota máxima', 'number', 'step="0.1"')}
      ${campoConfig('notaAprobacion', 'Nota mínima aprobatoria', 'number', 'step="0.1"')}
      <div class="campo"><label>Decimales</label><select onchange="S.config.decimales=+this.value;guardar()">${[0, 1, 2].map((n) => `<option ${c.decimales === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    </div>
    <div class="campo"><label><input type="checkbox" ${c.faltanteComoMinima ? 'checked' : ''} onchange="S.config.faltanteComoMinima=this.checked;guardar()"> Las notas faltantes cuentan como la nota mínima al calcular promedios</label></div>
    <h3>Equivalencia con la escala nacional (Decreto 1290)</h3>
    <table class="tabla" style="max-width:520px"><thead><tr><th>Desempeño</th><th>Desde</th><th>Hasta</th></tr></thead><tbody>
    ${c.desempenos.map((d, i) => `<tr><td><span class="chip ${esc(d.nombre)}">${esc(d.nombre)}</span></td>
      <td><input type="number" step="0.1" value="${d.desde}" onchange="S.config.desempenos[${i}].desde=+this.value;guardar()"></td>
      <td><input type="number" step="0.1" value="${d.hasta}" onchange="S.config.desempenos[${i}].hasta=+this.value;guardar()"></td></tr>`).join('')}
    </tbody></table>
    ${tarjetaRecuperaciones()}
  </div>

  <div class="tarjeta"><div class="cabecera"><h2 style="margin:0">Periodos académicos</h2><button class="btn" onclick="gestionarCierresDocente()">🔒 Cerrar o reabrir periodos</button><button class="btn pequeno primario" onclick="agregarPeriodo()">＋ Periodo</button></div>
    ${sumaPer !== 100 ? `<div class="alerta">Los porcentajes de los periodos suman <b>${sumaPer}%</b>. Deberían sumar 100%.</div>` : ''}
    ${problemasPeriodos().map((t) => `<div class="alerta">⚠️ ${esc(t)}</div>`).join('')}
    <table class="tabla"><thead><tr><th>Nombre</th><th>Inicio</th><th>Fin</th><th style="width:120px">Porcentaje</th><th></th></tr></thead><tbody>
    ${c.periodos.map((p, i) => `<tr>
      <td><input value="${esc(p.nombre)}" onchange="S.config.periodos[${i}].nombre=this.value;guardar()"></td>
      <td><input type="date" value="${esc(p.inicio)}" onchange="editarPeriodo(${i},'inicio',this,false)"></td>
      <td><input type="date" value="${esc(p.fin)}" onchange="editarPeriodo(${i},'fin',this,false)"></td>
      <td><div class="fila" style="flex-wrap:nowrap"><input type="number" min="0" max="100" value="${esc(p.peso)}" style="width:70px" onchange="editarPeriodo(${i},'peso',this,false)"> %</div></td>
      <td><button class="icono" title="Eliminar" onclick="eliminarPeriodo(${i})">🗑️</button></td></tr>`).join('')}
    </tbody></table>
  </div>

  ${tarjetaComponentes()}`)}

  ${seccionConfig('apariencia', '🎨', 'Apariencia y menú', 'Tema, colores, tipo y tamaño de letra, corrector y menú lateral', `${tarjetaApariencia()}${tarjetaMenu()}${tarjetaMenusDocente()}`)}

  ${seccionConfig('frases', '⚡', 'Frases rápidas', 'Atajos de texto para escribir más rápido en cualquier campo', tarjetaFrases())}

  ${seccionConfig('ia', '✨', 'Inteligencia artificial y dictado', 'Proveedor, clave y modelo de IA; dictado por voz', `${tarjetaIA()}${tarjetaVoz()}`)}

  ${seccionConfig('seguridad', '🔒', 'Seguridad, datos y celular', 'Clave de acceso, base de datos cifrada y celular del docente', `${tarjetaAcceso()}${tarjetaAlmacen()}${tarjetaCelular()}`)}

  ${seccionConfig('respaldos', '💾', 'Respaldos, actualizaciones y compartir', 'Respaldos, carpeta en la nube, actualizaciones y paquetes para otros docentes', `
  <div class="tarjeta"><h2>💾 Respaldo de datos</h2>
    <p class="ayuda">Todos tus datos se guardan en este equipo. Haz respaldos frecuentes en una memoria USB o en una carpeta sincronizada (OneDrive, Google Drive).
    Además, la aplicación crea un respaldo automático al abrirse y cada hora si hubo cambios (15 recientes y uno por día durante 30 días).</p>
    <div class="fila">
      <button class="btn primario" onclick="crearRespaldo()">💾 Crear respaldo…</button>
      <button class="btn" onclick="dialogoRespaldoCifrado()">🔐 Respaldo cifrado portable…</button>
      <button class="btn" onclick="dialogoRecuperacionSelectiva()">Recuperación selectiva</button>
      <button class="btn" onclick="restaurarRespaldo()">📂 Restaurar desde archivo…</button>
      <button class="btn" onclick="verRespaldosAuto()">🕘 Respaldos automáticos</button>
      <button class="btn" onclick="api.abrirCarpetaDatos()">Abrir carpeta de datos</button>
    </div>
    <p class="ayuda" id="ubicacion-datos"></p>
  </div>

  ${tarjetaNube()}${tarjetaIntercambioDocente()}${tarjetaActualizaciones()}${tarjetaCompartir()}`)}

  ${seccionConfig('anio', '🗓️', 'Año lectivo', 'Iniciar un nuevo año y elegir qué conservar', `
  <div class="tarjeta"><h2>Gestionar año lectivo · ${esc(c.anio)}</h2>
    <p class="ayuda">Prepara la aplicación para un nuevo año. <b>Tú eliges qué conservar</b>: planeaciones, planeación curricular, cronograma, plantillas, pruebas, fichas, tableros, grupos (y si suben de grado), estudiantes, PIAR, programación evaluativa, horario, eventos, pendientes y portafolio. Asistencia, notas, observaciones y demás datos del año se vacían.
    <b>El año en curso se archiva antes del cambio.</b> Puedes elegir un año anterior o futuro, incluso si ya no existe su archivo. Para recuperar sus datos, consulta <a href="#" onclick="ir('anios');return false">Años anteriores</a>.</p>
    <div class="fila"><button class="btn primario" onclick="nuevoAnio()">Cambiar o iniciar año lectivo…</button><button class="btn" onclick="ir('anios')">Reactivar o recuperar un año archivado…</button></div>
  </div>`)}`;
};
// Secciones desplegables de la configuración
function seccionConfig(k, ico, titulo, resumen, html) {
  const abierta = !!(S.config.apariencia?.secciones || {})[k];
  return `<details class="seccion-config" data-sec="${k}" ${abierta ? 'open' : ''}>
    <summary onclick="recordarSeccion('${k}', !this.parentNode.open)"><span class="sec-ico">${ico}</span><span><b>${esc(titulo)}</b><br><span class="ayuda">${esc(resumen)}</span></span><span class="sec-flecha">›</span></summary>
    <div class="sec-cuerpo">${html}</div></details>`;
}
function recordarSeccion(k, abierta) {
  const ap = (S.config.apariencia ||= {});
  ap.secciones = { ...(ap.secciones || {}), [k]: abierta };
  guardar();
}
function abrirSeccionesConfig(abrir) {
  document.querySelectorAll('.seccion-config').forEach((d) => { d.open = abrir; d.hidden = false; });
  const ap = (S.config.apariencia ||= {});
  ap.secciones = Object.fromEntries([...document.querySelectorAll('.seccion-config')].map((d) => [d.dataset.sec, abrir]));
  guardar();
}
// Busca en el texto de cada sección (incluidas las cerradas) y deja abiertas solo las que coinciden
function filtrarConfig(q) {
  const t = normalizar(q.trim());
  const abiertas = S.config.apariencia?.secciones || {};
  document.querySelectorAll('.seccion-config').forEach((d) => {
    if (!t) { d.hidden = false; d.open = !!abiertas[d.dataset.sec]; return; }
    const si = normalizar(d.textContent + ' ' + [...d.querySelectorAll('input,textarea')].map((x) => x.placeholder).join(' ')).includes(t);
    d.hidden = !si; d.open = si;
  });
}
// Abre la configuración en una sección (y opcionalmente lleva hasta un elemento)
function irAConfig(seccion, idElemento) {
  const ap = (S.config.apariencia ||= {});
  ap.secciones = { ...(ap.secciones || {}), [seccion]: true };
  ir('configuracion');
  setTimeout(() => (document.getElementById(idElemento) || document.querySelector(`[data-sec="${seccion}"]`))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
}
RENDERS.configuracion_despues = async () => {
  await actualizarPDFdelPEI();
  const el = document.getElementById('ubicacion-datos');
  if (el) el.textContent = 'Ubicación de los datos: ' + (await api.ubicacionDatos());
};

async function actualizarPDFdelPEI() {
  const abrir = document.getElementById('pei-abrir');
  const adjuntar = document.getElementById('pei-adjuntar');
  if (!abrir || !adjuntar) return;
  const disponible = await api.peiDisponible();
  abrir.disabled = !disponible;
  adjuntar.textContent = disponible ? 'Reemplazar PDF' : 'Adjuntar PDF';
}
async function adjuntarPEI() {
  try {
    if (await api.adjuntarPEI()) {
      await actualizarPDFdelPEI();
      aviso('PDF del PEI guardado en este equipo', 'ok');
    }
  } catch (e) { aviso('No se pudo guardar el PDF. ' + e.message, 'error'); }
}
async function consultarPEI() {
  try {
    if (await api.abrirPEI()) aviso('No se pudo abrir el PDF del PEI.', 'error');
  } catch (e) { aviso(e.message, 'error'); }
}

function agregarPeriodo() {
  const ult = S.config.periodos[S.config.periodos.length - 1];
  const inicio = ult?.fin ? sumarDias(ult.fin, 3) : hoyISO();
  S.config.periodos.push({ id: uid(), nombre: `Periodo ${S.config.periodos.length + 1}`, inicio, fin: sumarDias(inicio, 70), peso: 0 });
  guardar(); render();
}
// El id del periodo vincula las notas y contenidos al consolidado.
function periodoEnUso(p) {
  const id = p.id;
  const listas = [S.evidenciasAula||[], flexRegistros(), S.planillas, S.planeaciones, S.planesPeriodo, S.planesAula, S.planesApoyo, S.pruebas, S.proyectos];
  return listas.some(lista => lista.some(x => x.periodoId === id))
    || S.mallas.some(m => m.periodos?.[id]?.items?.length || m.periodos?.[id]?.pregunta)
    || [S.cronograma, S.observaciones, S.recuperaciones].some(m => Object.keys(m).some(k => k.split('|')[2] === id))
    || Object.values(S.asistencia).some(reg => Object.keys(reg).some(d => d >= p.inicio && d <= p.fin && Object.keys(reg[d]).length));
}

function bloquearRetiroPeriodos(periodos) {
  const usados = periodos.filter(periodoEnUso);
  if (!usados.length) return false;
  aviso('Hay información vinculada a ' + usados.map(p => p.nombre).join(', ') + '. Conserva estos periodos. Para cambiar de año usa Configuración → Nuevo año lectivo.', 'error');
  return true;
}

async function eliminarPeriodo(i) {
  if(!permitirPeriodoDocente(S.config.periodos[i]?.id))return;
  const p = S.config.periodos[i];
  if (bloquearRetiroPeriodos([p])) return;
  if (!(await confirmar(`¿Eliminar "${p.nombre}"?`, { papelera: false }))) return;
  if (S.config.periodos[i] !== p || bloquearRetiroPeriodos([p])) return;
  S.config.periodos.splice(i, 1);
  guardar(); render();
}

function editarPorcentaje(item, input, asistente) {
  if (!input.value || !(+input.value >= 0 && +input.value <= 100)) {
    input.value = item.peso;
    return aviso('Escribe un porcentaje entre 0 y 100.', 'error');
  }
  item.peso = +input.value;
  guardar();
  if (asistente) dibujarAsistente(); else render();
}

function editarPeriodo(i, campo, input, asistente) {
  if(!permitirPeriodoDocente(S.config.periodos[i]?.id)){input.value=S.config.periodos[i][campo];return;}
  const p = S.config.periodos[i];
  if (campo === 'peso') return editarPorcentaje(p, input, asistente);
  if (!input.value) {
    input.value = p[campo];
    return aviso('Selecciona una fecha.', 'error');
  }
  p[campo] = input.value;
  guardar();
  if (asistente) dibujarAsistente(); else render();
}

async function crearRespaldo(clave = '') {
  const r = await api.exportarRespaldo(textoEstado(), clave);
  if (r.ok) aviso('Respaldo guardado en ' + r.ruta + (r.faltantes ? '. Recursos no encontrados: ' + r.faltantes : ''), r.faltantes ? 'error' : 'ok');
  else if (r.error) aviso('No se pudo guardar el respaldo: ' + r.error, 'error');
}
function dialogoRespaldoCifrado(restaurar = false) {
  abrirModal(`<h2>${restaurar ? 'Abrir respaldo cifrado' : 'Crear respaldo cifrado portable'}</h2><p>El respaldo se protege con una contraseña independiente. Guárdala en un lugar seguro: sin ella no se podrá abrir el archivo.</p><label>Contraseña<input id="res-clave" type="password" autocomplete="off" minlength="10"></label>${restaurar ? '' : '<label>Repite la contraseña<input id="res-clave2" type="password" autocomplete="off"></label>'}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="ejecutarRespaldoCifrado(${restaurar})">Continuar</button></div>`);
}
async function ejecutarRespaldoCifrado(restaurar) {
  const clave = document.getElementById('res-clave').value;
  if (!restaurar && (clave.length < 10 || clave !== document.getElementById('res-clave2').value)) return aviso('Usa al menos 10 caracteres y repite la contraseña.','error');
  cerrarModal();
  if (restaurar) await restaurarRespaldo(clave); else await crearRespaldo(clave);
}
async function restaurarRespaldo(clave = '') {
  const r = await api.importarRespaldo(clave);
  if (r.requiereClave) return dialogoRespaldoCifrado(true);
  if (!r.ok) { if (r.error) aviso(r.error, 'error'); return; }
  const v = r.vista || {};
  if (!(await confirmar('Respaldo del año ' + (v.anio || 'sin año') + ' · ' + (v.institucion || 'Sin institución') + ' · ' + (v.grupos || 0) + ' grupos, ' + (v.alumnos || 0) + ' estudiantes, ' + (v.planeaciones || 0) + ' planeaciones y ' + (v.archivos || 0) + ' archivos adjuntos' + (v.faltantes ? ' (' + v.faltantes + ' faltantes)' : '') + '. Se reemplazarán los datos activos. ¿Continuar?', { boton: 'Restaurar', papelera:false }))) { await api.cancelarRestauracion(); return; }
  try { await api.confirmarRestauracion(); aplicarRespaldo(r.datos); aviso('Respaldo restaurado', 'ok'); }
  catch(e) { aviso('No se restauró: ' + e.message,'error'); }
}
function nombreRespaldoAuto(n) {
  const m = n.match(/^(respaldo|diario)_(\d{4})-(\d{2})-(\d{2})(?:_(\d{2})(\d{2}))?/);
  if (!m) return n;
  const f = fechaCorta(`${m[2]}-${m[3]}-${m[4]}`);
  return m[1] === 'diario' ? `${f} · último del día` : `${f} a las ${m[5]}:${m[6]}`;
}
async function verRespaldosAuto() {
  const lista = await api.listarRespaldosAuto();
  abrirModal(`<h2>Respaldos automáticos</h2>
    <p class="ayuda">Se crea uno al abrir el programa y cada hora si hubo cambios (se guardan los 15 más recientes), y uno por día durante 30 días.</p>
    ${lista.length ? `<ul class="lista-simple">${lista.map((n) => `<li>${esc(nombreRespaldoAuto(n))}<button class="btn pequeno" onclick="restaurarAuto('${esc(n)}')">Restaurar</button></li>`).join('')}</ul>` : '<p class="ayuda">Aún no hay respaldos automáticos.</p>'}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`);
}
async function restaurarAuto(nombre) {
  cerrarModal();
  if (!(await confirmar('Se reemplazarán los datos actuales por este respaldo. ¿Continuar?', { boton: 'Restaurar' }))) return;
  const r = await api.restaurarRespaldoAuto(nombre);
  if (!r?.ok) { aviso(r?.error || 'No se pudo restaurar el respaldo.', 'error'); return; }
  aplicarRespaldo(r.datos);
  aviso('Respaldo restaurado', 'ok');
}
// ---------- Almacenamiento (base de datos SQLite cifrada) ----------
function tarjetaAlmacen() {
  setTimeout(async () => {
    const i = await api.infoAlmacen(), el = document.getElementById('tarjeta-almacen-cuerpo');
    if (!el) return;
    const mb = (b) => (b / 1e6).toFixed(b < 1e7 ? 2 : 1) + ' MB';
    const prot = { clave: '🔐 con tu clave de acceso: sin la clave o el código de recuperación nadie puede leerlos', windows: '🛡️ por Windows: solo tu usuario de este computador puede leerlos', plano: '⚠️ sin protección (modo de prueba)' }[i.proteccion] || '—';
    el.innerHTML = `<p>Tus datos están en una <b>base de datos SQLite</b> y cada registro va <b>cifrado (AES-256)</b>. La llave está protegida ${prot}.</p>
      <p class="ayuda">Base de datos: ${mb(i.bd)} · Respaldos automáticos: ${mb(i.respaldos)} · Cambios de notas registrados: ${i.registro}</p>
      ${i.antes2 ? `<div class="alerta info">Al pasar a la versión 2.0 se guardó una copia <b>sin cifrar</b> de tus datos anteriores (carpeta "antes-de-2.0"). Cuando compruebes que todo está bien, bórrala para que tus datos solo queden cifrados.
        <div style="margin-top:8px"><button class="btn peligro" onclick="borrarCopiaAntes2()">Borrar la copia sin cifrar de la versión 1.x</button></div></div>` : ''}`;
  }, 0);
  return `<div class="tarjeta" id="tarjeta-almacen"><h2>🗄️ Almacenamiento</h2><div id="tarjeta-almacen-cuerpo"><p class="ayuda">Cargando…</p></div></div>`;
}
async function borrarCopiaAntes2() {
  if (!(await confirmar('¿Borrar la copia sin cifrar de la versión 1.x? Tus datos actuales, cifrados en la base de datos, y sus respaldos automáticos no se tocan.', { boton: 'Borrar copia', papelera: false }))) return;
  await api.borrarCopiaAntes2();
  aviso('Copia sin cifrar borrada', 'ok'); render();
}

// ---------- Nuevo año lectivo: el docente elige qué conservar ----------
// [clave, título, detalle, marcado por defecto, requiere (otra clave)]
const OPCIONES_NUEVO_ANIO = [
  ['Planeación y recursos', [
    ['planeaciones', 'Planeaciones de clase', 'Pasan al Banco de planeaciones para reutilizarlas (las fechas se ajustan al usarlas)', true],
    ['curricular', 'Planes de área, mallas y planes de periodo', '', true],
    ['cronograma', 'Cronograma de temas', 'Se corre a las mismas semanas del año nuevo, sin marcar como vistos', true],
    ['plantillas', 'Plantillas de planeación', '', true],
    ['pruebas', 'Pruebas y talleres', 'Sin las respuestas ni los resultados', true],
    ['fichas', 'Fichas imprimibles', '', true],
    ['pizarras', 'Tableros (pizarra)', '', true],
  ]],
  ['Grupos y estudiantes', [
    ['grupos', 'Grados y grupos', 'Con sus áreas e intensidad horaria', true],
    ['promover', 'Subir cada grupo un grado', 'Ej.: 7.° A pasa a 8.° A; los de 11.° se retiran', false, 'grupos'],
    ['estudiantes', 'Estudiantes', 'Con acudiente, contactos, PIN y perfil de aprendizaje; quedan en su grupo (útil si sigues con los mismos)', false, 'grupos'],
    ['piar', 'PIAR', 'Como base para actualizarlos', false, 'estudiantes'],
    ['programacion', 'Programación evaluativa', 'Componentes, porcentajes y actividades de cada grupo, sin notas (fechas ajustadas al año elegido)', true, 'grupos'],
    ['planesAula', 'Planes de aula', '', false, 'grupos'],
    ['horario', 'Clases del horario', 'Las franjas horarias se conservan siempre', false, 'grupos'],
  ]],
  ['Otros', [
    ['eventos', 'Eventos del calendario', 'Se corren al año nuevo (los festivos se calculan solos)', false],
    ['pendientes', 'Mis pendientes sin terminar', '', true],
    ['portafolio', 'Evidencias del portafolio docente', '', false],
  ]],
];
function anioLectivoValido(anio) { return Number.isInteger(anio) && anio >= 2000 && anio <= 2100; }
async function nuevoAnio(destino) {
  if (ui.archivo || cambioAnioEnCurso) return aviso('Primero vuelve al año en curso o espera a que termine el cambio.', 'error');
  const actual = +S.config.anio || new Date().getFullYear();
  const anio = destino ?? (actual < 2100 ? actual + 1 : actual - 1);
  abrirModal(`<h2>🗓️ Cambiar o iniciar año lectivo</h2>
    <p>Año activo: <b>${esc(S.config.anio)}</b>. Se archivará antes de cambiar. Puedes ir hacia atrás o hacia adelante sin depender de que exista un archivo.</p>
    <div class="campo"><label for="na-anio">Año lectivo de destino</label><input id="na-anio" type="number" min="2000" max="2100" step="1" value="${esc(anio)}"></div>
    <p class="ayuda">Si hay un archivo de ese año, reactívalo desde Años anteriores para recuperar sus datos. Si no hay archivo, se inicia uno nuevo con lo que selecciones aquí; no se recuperan datos eliminados.</p>
    <p>Elige qué quieres <b>conservar</b>:</p>
    ${OPCIONES_NUEVO_ANIO.map(([grupo, ops]) => `<h3 style="margin:12px 0 4px">${esc(grupo)}</h3>${ops.map(([k, t, d, def, req]) => `
      <label class="opcion-anio" style="display:flex;gap:8px;align-items:flex-start;font-weight:normal;color:inherit;font-size:14px;margin:5px 0 5px ${req ? '24px' : '0'}">
        <input type="checkbox" data-na="${k}" ${req ? `data-req="${req}"` : ''} ${def ? 'checked' : ''} onchange="dependenciasNuevoAnio()" style="width:auto;margin-top:3px">
        <span><b>${esc(t)}</b>${d ? `<br><span class="ayuda">${esc(d)}</span>` : ''}</span></label>`).join('')}`).join('')}
    <p class="ayuda" style="margin-top:12px">Siempre se conservan la configuración, las áreas, el banco pedagógico, los instrumentos de evaluación y las franjas del horario. Siempre se vacían los datos propios del año: asistencia, notas, recuperaciones, observaciones, anotaciones, diario de campo, comunicados, planes de apoyo, retroalimentaciones y gamificación. La papelera queda disponible para consulta en el año archivado y el nuevo año empieza con la suya vacía.</p>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn peligro" onclick="ejecutarNuevoAnio()">Archivar ${esc(S.config.anio)} e iniciar año elegido</button></div>`, { ancho: true });
  dependenciasNuevoAnio();
}
// Una opción que depende de otra (p. ej. estudiantes → grupos) se desactiva si aquella no está marcada
function dependenciasNuevoAnio() {
  const caja = (k) => document.querySelector(`[data-na="${k}"]`);
  for (let i = 0; i < 3; i++) document.querySelectorAll('[data-req]').forEach((c) => {
    const base = caja(c.dataset.req);
    const ok = base.checked && !base.disabled;
    if (!ok && !c.disabled) { c.dataset.antes = c.checked ? '1' : ''; c.checked = false; } // recuerda lo marcado
    else if (ok && c.disabled) c.checked = c.dataset.antes === '1';
    c.disabled = !ok;
    c.closest('label').style.opacity = ok ? 1 : 0.45;
  });
}
async function ejecutarNuevoAnio() {
  if (ui.archivo || cambioAnioEnCurso) return;
  const anio = Number(document.getElementById('na-anio')?.value);
  const actual = +S.config.anio;
  if (!anioLectivoValido(anio) || anio === actual) return aviso('Elige un año distinto entre 2000 y 2100.', 'error');
  const op = Object.fromEntries([...document.querySelectorAll('[data-na]')].map((c) => [c.dataset.na, c.checked && !c.disabled]));
  cambioAnioEnCurso = true;
  try {
    const lista = await api.aniosListar();
    if (lista.some(m => +m.anio === anio)) {
      cerrarModal(); ir('anios');
      aviso('Ya hay un archivo de ' + anio + '. Usa Reactivar para recuperar sus datos.', 'error');
      return;
    }
    cerrarModal();
    if (!(await archivarAntesDeCambiarAnio())) return;
    aplicarNuevoAnio(op, anio);
    reiniciarRegistroNotas();
    guardar(); ir('inicio');
    aviso(`Año lectivo ${S.config.anio} listo. El año anterior quedó en "Años anteriores". Revisa las fechas de los periodos en Configuración.`, 'ok');
  } catch (e) { aviso('No se pudo completar el cambio de año: ' + e.message, 'error'); }
  finally { cambioAnioEnCurso = false; }
}
// Traslada una fecha civil por años completos, manteniendo mes y día si existe.
// El 29 de febrero se ajusta al 28 cuando el año de destino no es bisiesto.
function correrAnio(iso, delta = 1) {
  if (!iso) return iso;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) return iso;
  const anio = +m[1] + delta, mes = +m[2], dia = +m[3];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return iso;
  return isoLocal(new Date(anio, mes - 1, Math.min(dia, new Date(anio, mes, 0).getDate())));
}
function aplicarNuevoAnio(op, destino) {
  const actual = +S.config.anio || new Date().getFullYear();
  const anio = destino ?? actual + 1;
  if (!anioLectivoValido(anio) || anio === actual) throw new Error('Año lectivo de destino no válido.');
  const delta = anio - actual;
  // Planeaciones: recuerdan el grado para sugerirlas en el banco
  S.planeaciones.forEach((p) => { const g = porId(S.grupos, p.grupoId); if (g) p.gradoOrigen = g.grado; });
  if (op.planeaciones) S.planeaciones.forEach((p) => { p.enBanco = true; p.grupoId = ''; }); else S.planeaciones = [];
  if (!op.curricular) Object.assign(S, { planesArea: [], mallas: [], planesPeriodo: [] });
  S.cronograma = op.cronograma ? Object.fromEntries(Object.entries(S.cronograma || {}).map(([k, v]) => {
    const partes = k.split('|'), per = porId(S.config.periodos, partes[2]);
    // Conserva la posición relativa a la primera semana del periodo, no un desplazamiento fijo de días.
    partes[3] = per?.inicio && partes[3] ? sumarDias(lunesDe(correrAnio(per.inicio, delta)), difDias(lunesDe(per.inicio), partes[3])) : lunesDe(correrAnio(partes[3], delta));
    const { hecho, ...resto } = v || {}; return [partes.join('|'), resto];
  })) : {};
  if (!op.plantillas) S.plantillas = [];
  S.pruebas = op.pruebas ? (S.pruebas || []).map(p => ({
    ...pruebaSinResultados(p), grupoId: '', periodoId: '', planeacionId: op.planeaciones ? p.planeacionId : ''
  })) : [];
  if (!op.fichas) S.fichas = [];
  if (!op.pizarras) S.pizarras = [];

  // Grupos y estudiantes
  if (op.grupos) {
    if (op.promover) {
      const salen = new Set(S.grupos.filter((g) => +g.grado >= 11).map((g) => g.id));
      S.grupos = S.grupos.filter((g) => !salen.has(g.id));
      S.grupos.forEach((g) => { const ant = String(g.grado); g.grado = +g.grado + 1; if (String(g.nombre).startsWith(ant)) g.nombre = String(g.grado) + String(g.nombre).slice(ant.length); });
      S.alumnos = S.alumnos.filter((a) => !salen.has(a.grupoId));
    }
    S.alumnos = op.estudiantes ? S.alumnos.filter((a) => a.activo !== false && porId(S.grupos, a.grupoId)) : [];
    S.piar = op.piar ? S.piar.filter((x) => porId(S.alumnos, x.alumnoId)) : [];
    if (op.programacion) {
      S.planillas = S.planillas.filter((pl) => porId(S.grupos, pl.grupoId) && !porId(S.areas, pl.areaId)?.archivada);
      S.planillas.forEach((pl) => pl.criterios.forEach((c) => c.actividades.forEach((a) => { a.fecha = correrAnio(a.fecha, delta); })));
    } else S.planillas = [];
    if (!op.planesAula) S.planesAula = [];
    if (S.horario) S.horario.celdas = op.horario ? Object.fromEntries(Object.entries(S.horario.celdas || {}).filter(([, c]) => !c.grupoId || porId(S.grupos, c.grupoId))) : {};
  } else {
    Object.assign(S, { grupos: [], alumnos: [], piar: [], planillas: [], planesAula: [] });
    if (S.horario) S.horario.celdas = {};
  }
  (S.pizarras || []).forEach((t) => { t.grupoIds = (t.grupoIds || []).filter((id) => porId(S.grupos, id)); });

  // Otros
  S.eventos = op.eventos ? S.eventos.filter((e) => e.tipo !== 'festivo').map((e) => ({ ...e, fecha: correrAnio(e.fecha, delta), fechaFin: correrAnio(e.fechaFin, delta) })) : [];
  S.pendientes = op.pendientes ? (S.pendientes || []).filter((p) => !p.hecho) : [];
  if (!op.portafolio) S.portafolio = { evidencias: [], reflexiones: {} };

  // Datos propios del año: siempre se vacían (quedan en el año archivado)
  cancelarPapelera();
  Object.assign(S, { papelera: [], traslados: [], proyectos: [], asistencia: {}, notas: {}, notasRubrica: {}, valoracionesFlexibles: [], evidenciasAula: [], recuperaciones: {}, registroNotas: [], entregas: {}, fechasEntregas: {}, anotaciones: [], observaciones: {}, diario: [], comunicadosEnviados: [],
    alertasOcultas: [], planesApoyo: [], gamificacion: {}, retro: {}, informes: {} });
  delete S.config.filtrosDocente;
  reiniciarFiltros();
  S.config.anio = anio;
  S.config.identidadAnio = uid();
  S.cierresPeriodos = {}; S.historialCierres = []; S.competenciasDocente = []; S.documentosDocente = (S.documentosDocente||[]).filter(d=>d.plantilla===true);
  S.versionesPlaneacion = {}; S.citasDocente = []; S.puestosAula = {};
  for (const [fecha, titulo] of festivosDelAnio(anio)) {
    S.eventos.push({ id: uid(), fecha, fechaFin: '', titulo, tipo: 'festivo' });
  }
  S.config.periodos.forEach((p) => { p.inicio = correrAnio(p.inicio, delta); p.fin = correrAnio(p.fin, delta); });
  limpiarHorario();
  const problemas = diagnosticoAcademico();
  if (problemas.length) aviso(`Revisa ${problemas.length} alertas de integridad en Grupos.`, 'error');
 }

// ---------- Configuración de IA ----------
function tarjetaIA() {
  if ((S.config.ia.proveedor || 'anthropic') !== 'local') setTimeout(() => actualizarModelosIA(false), 0);
  const ia = S.config.ia;
  const p = ia.proveedor || 'anthropic';
  const info = PROVEEDORES_IA[p];
  return `<div class="tarjeta"><h2>✨ Inteligencia artificial (opcional)</h2>
    <p class="ayuda">Puedes usar el proveedor que prefieras. Las claves se guardan cifradas y solo en este equipo (no se copian en los respaldos ni en los paquetes). Para generar sugerencias se envían el tema, el área, el grado
    y lo escrito en la planeación; <b>no se envían nombres de estudiantes</b>. El costo depende del proveedor y del modelo.</p>
    <div class="rejilla ia-fila">
      <div class="campo"><label>Proveedor</label><select onchange="S.config.ia.proveedor=this.value;guardar();render()">
        ${Object.entries(PROVEEDORES_IA).map(([k, v]) => `<option value="${k}" ${p === k ? 'selected' : ''}>${v.nombre}${(k === 'compatible' ? ia.url : k === 'local' ? ia.local : ia.claves?.[k]) ? ' ✔' : ''}</option>`).join('')}</select></div>
      ${p === 'local' ? '' : `<div class="campo"><label>Clave de API ${p === 'compatible' ? '(opcional)' : ''} <span style="font-weight:normal">· se obtiene en ${esc(info.donde)}</span></label>
        <div class="fila" style="flex-wrap:nowrap"><input type="password" id="cfg-key" style="flex:1" value="${esc(ia.claves?.[p] || '')}" placeholder="${esc(info.ph)}"
          onchange="(S.config.ia.claves ||= {})['${p}']=this.value.trim();guardar();aviso('Clave guardada','ok');actualizarModelosIA(false,true)">
        <button class="btn" title="Mostrar u ocultar la clave" onclick="const i=document.getElementById('cfg-key');i.type=i.type==='password'?'text':'password'">👁️</button></div></div>`}
    </div>
    ${p === 'local' ? '' : campoModeloIA()}
    ${p === 'local' ? tarjetaIALocal() : p === 'compatible' ? `<div class="campo"><label>Dirección (URL base) del servicio</label><input value="${esc(ia.url || '')}" placeholder="https://api.deepseek.com/v1   ·   http://localhost:11434/v1 (Ollama)"
        onchange="S.config.ia.url=this.value.trim();guardar()">
      <div class="ayuda">Cualquier servicio que use el formato de OpenAI (<i>/chat/completions</i>). Con <b>Ollama</b> o <b>LM Studio</b> la IA corre en tu propio computador, sin costo y sin enviar datos a internet.</div>
      <div class="fila" style="margin-top:6px"><button class="btn pequeno" onclick="usarOllama()">🖥️ Usar Ollama en este equipo</button>
        <span class="ayuda">Instala Ollama (ollama.com), abre una terminal y escribe <code>ollama pull qwen3:8b</code>. Con 8 GB de RAM usa <code>qwen3:4b</code>; con tarjeta gráfica de 12 GB o más, <code>gemma3:12b</code>.</span></div></div>`
      : ''}
    <div class="fila" style="margin-top:10px"><button class="btn" id="btn-probar-ia" onclick="probarIA()">🔌 Probar conexión</button>
      ${ia.claves?.[p] ? `<button class="btn peligro" onclick="delete S.config.ia.claves['${p}'];guardar();render()">Quitar clave</button>` : ''}
      </div>
      <div id="res-probar-ia" class="ayuda" style="margin-top:8px;overflow-wrap:anywhere"></div>
  </div>`;
}
// ---------- IA local (motor llama.cpp + modelo Qwen3 descargados una vez; funciona sin internet) ----------
const IA_LOCAL = { estado: null, progreso: null };
const gb = (n) => (n / 1024 ** 3).toFixed(1).replace('.', ',') + ' GB';
function tarjetaIALocal() {
  setTimeout(refrescarIALocal, 0);
  return `<div id="ia-local" class="tarjeta" style="background:var(--fondo);margin-top:10px">${cuerpoIALocal()}</div>`;
}
async function refrescarIALocal() {
  IA_LOCAL.estado = await api.iaLocalEstado();
  const e = IA_LOCAL.estado;
  const antes = S.config.ia.local || '';
  S.config.ia.local = e.instalado ? e.nombre : '';
  if (antes !== S.config.ia.local) guardar();
  const el = document.getElementById('ia-local');
  if (el) el.innerHTML = cuerpoIALocal();
}
function cuerpoIALocal() {
  const e = IA_LOCAL.estado;
  if (!e) return '<p class="ayuda">Revisando la IA local…</p>';
  if (!e.disponible) return '<p class="alerta">La IA local solo está disponible para Windows de 64 bits.</p>';
  const pr = IA_LOCAL.progreso;
  if (pr) {
    const pct = pr.total ? Math.floor((pr.hechos / pr.total) * 100) : 0;
    const fase = { motor: 'Descargando el motor', modelo: 'Descargando el modelo', preparando: 'Preparando' }[pr.fase] || 'Instalando';
    return `<h3 style="margin-top:0">🖥️ Instalando la IA local…</h3>
      <div style="background:var(--borde);border-radius:8px;height:14px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--acento,#2b6cb0)"></div></div>
      <p class="ayuda">${fase}: ${gb(pr.hechos)} de ${gb(pr.total)} (${pct} %). Puedes seguir usando Tiza mientras tanto. Si se corta el internet, al volver a intentarlo continúa donde quedó.</p>
      <button class="btn" onclick="api.iaLocalCancelar()">Cancelar</button>`;
  }
  if (e.instalado) {
    return `<h3 style="margin-top:0">🖥️ IA local instalada: ${esc(e.nombre)}</h3>
      <p class="ayuda">Funciona sin internet. Núcleo IA reutiliza los archivos instalados y comparte el motor con Trazo y otras aplicaciones compatibles. Se enciende al solicitar una generación, organiza las solicitudes y libera la memoria tras cinco minutos sin uso. No requiere abrir Tiza primero.</p>
      <div class="fila"><button class="btn" onclick="api.iaLocalAbrirCarpeta()" title="Para llevar la IA a otro equipo sin descargarla: copia la carpeta «archivos» a una USB">📁 Abrir la carpeta (para copiar a una USB)</button>
        <button class="btn" onclick="comprobarNucleoDocente()">Comprobar Núcleo IA</button>
        <button class="btn" onclick="detenerNucleoDocente()">Liberar memoria si está inactivo</button>
        <button class="btn" onclick="dialogoInstalarIALocal()">Cambiar de modelo</button>
        <button class="btn peligro" onclick="quitarIALocal()">Quitar la IA local</button></div>`;
  }
  return `<h3 style="margin-top:0">🖥️ IA local: gratis, sin internet y privada</h3>
    <p class="ayuda">Se descarga una sola vez un motor de IA (llama.cpp) y un modelo (Qwen3). Después funciona sin internet y nada sale de este computador. Tu equipo tiene ${e.ramGB} GB de memoria${e.libre != null ? ` y ${gb(e.libre)} libres en el disco` : ''}.</p>
    <div class="fila"><button class="btn primario" onclick="dialogoInstalarIALocal()">⬇️ Instalar la IA local</button>
      <button class="btn" onclick="instalarIALocal(IA_LOCAL.estado.recomendado, true)" title="Si otro docente ya la descargó: elige la carpeta (por ejemplo, la USB) donde están sus archivos">📁 Instalar desde una carpeta o USB</button></div>`;
}
function dialogoInstalarIALocal() {
  const e = IA_LOCAL.estado;
  abrirModal(`<h2>🖥️ Instalar la IA local</h2>
    <p class="ayuda">Elige el tamaño. Tu equipo tiene <b>${e.ramGB} GB</b> de memoria (RAM)${e.libre != null ? ` y <b>${gb(e.libre)}</b> libres en el disco` : ''}.</p>
    ${Object.entries(e.modelos).map(([k, m]) => `<label class="tarjeta" style="display:block;cursor:pointer;margin:8px 0;padding:12px">
      <input type="radio" name="ialocal-modelo" value="${esc(k)}" ${k === e.recomendado ? 'checked' : ''}> <b>${esc(m.nombre)}</b>${k === e.recomendado ? ' <span class="chip terminada">recomendado para tu equipo</span>' : ''}
      <div class="ayuda">${esc(m.descripcion)} · descarga de ${gb(m.tam)}${e.ramGB < m.ram ? ' · <b>tu equipo tiene menos memoria de la recomendada: puede ir muy lento</b>' : ''}</div></label>`).join('')}
    <p class="ayuda">Se descarga de las páginas oficiales (GitHub de llama.cpp y Hugging Face de Qwen) y se verifica que los archivos sean exactamente los originales.</p>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="instalarIALocal(document.querySelector('[name=ialocal-modelo]:checked').value)">⬇️ Descargar e instalar</button></div>`);
}
async function instalarIALocal(modelo, desdeCarpeta = false) {
  cerrarModal();
  IA_LOCAL.progreso = { fase: 'motor', hechos: 0, total: 1 };
  const el = document.getElementById('ia-local'); if (el) el.innerHTML = cuerpoIALocal();
  const r = await api.iaLocalInstalar({ modelo, desdeCarpeta });
  IA_LOCAL.progreso = null;
  if (r.ok) {
    S.config.ia.proveedor = 'local'; S.config.ia.local = r.estado.nombre; guardar();
    aviso('IA local instalada. Ya puedes usarla sin internet.', 'ok');
    if (ui.vista === 'configuracion') render();
  } else if (r.error) aviso(r.error === 'Cancelado' ? 'Instalación cancelada (lo descargado se conserva para continuar después)' : r.error, r.error === 'Cancelado' ? '' : 'error');
  await refrescarIALocal();
}
async function quitarIALocal() {
  if (!(await confirmar('Se borrarán los archivos del motor y modelos instalados por Tiza. Trazo y otras aplicaciones que los usan perderán acceso. No es necesario hacer esto para actualizar Tiza. ¿Continuar?', { boton: 'Quitar' }))) return;
  const r=await api.iaLocalQuitar();if(!r.ok)return aviso(r.error,'error');
  S.config.ia.local = '';
  if (S.config.ia.proveedor === 'local') S.config.ia.proveedor = 'gemini';
  guardar(); render(); aviso('IA local quitada', 'ok');
}
api.alProgresoIALocal((p) => {
  if (!IA_LOCAL.progreso) return;
  IA_LOCAL.progreso = p;
  const el = document.getElementById('ia-local'); if (el) el.innerHTML = cuerpoIALocal();
});

// Modelo: lista con los modelos de la cuenta del docente (se actualiza con internet; sin internet se ve la última)
function campoModeloIA() {
  const ia = S.config.ia, p = ia.proveedor || 'anthropic', info = PROVEEDORES_IA[p];
  const disp = ia.disponibles?.[p], lista = Array.isArray(disp?.modelos) ? disp.modelos : [];
  const actual = ia.modelos?.[p] || '';
  const enLista = !actual || lista.some((m) => m.id === actual);
  // Cada modelo con su nombre legible y, entre paréntesis, el identificador técnico
  const texto = (m) => (m.nombre && m.nombre !== m.id ? `${m.nombre} (${m.id})` : m.id);
  const opcionesM = `<option value="">${info.modelo ? `⭐ Automático: el recomendado (${esc(info.modelo)})` : '(elige un modelo)'}</option>`
    + (lista.length ? `<optgroup label="Modelos de tu cuenta">${lista.map((m) => `<option value="${esc(m.id)}" ${m.id === actual ? 'selected' : ''}>${esc(texto(m))}</option>`).join('')}</optgroup>` : '')
    + `<option value="__otro" ${enLista ? '' : 'selected'}>✏️ Otro (escribir el nombre)…</option>`;
  const fecha = disp?.fecha ? new Date(disp.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : '';
  const estadoLista = lista.length ? `${lista.length} modelos disponibles en tu cuenta · lista del ${esc(fecha)}.` : 'Pulsa «Actualizar» para ver los modelos de tu cuenta (requiere internet).';
  const nota = p === 'compatible' ? '' : ` Si un modelo está saturado, el programa reintenta solo${p === 'gemini' ? '; si dejó de existir, usa el Gemini Flash más reciente de tu cuenta' : ''}.`;
  return `<div class="campo ia-modelo" id="cfg-campo-modelo"><label for="cfg-modelo-sel">Modelo</label>
    <div class="fila" style="flex-wrap:nowrap">
      <select id="cfg-modelo-sel" style="flex:1;min-width:0" onchange="elegirModeloIA(this.value)">${opcionesM}</select>
      <button class="btn" title="Consultar de nuevo los modelos de tu cuenta (requiere internet)" onclick="actualizarModelosIA(true)">🔄 Actualizar</button></div>
    <input id="cfg-modelo" ${enLista ? 'hidden' : ''} style="margin-top:6px" value="${esc(actual)}" placeholder="${esc(info.modelo || 'ej.: llama3.1, deepseek-chat')}" onchange="(S.config.ia.modelos ||= {})['${p}']=this.value.trim();guardar()">
    <div class="ayuda" id="cfg-modelos-info" style="overflow-wrap:anywhere">${estadoLista}${nota}</div></div>`;
}
function elegirModeloIA(v) {
  const p = S.config.ia.proveedor || 'anthropic', i = document.getElementById('cfg-modelo');
  if (v === '__otro') { i.hidden = false; i.focus(); return; }
  i.hidden = true; i.value = v;
  (S.config.ia.modelos ||= {})[p] = v; guardar();
}
// Consulta los modelos al proveedor. Automático: al abrir la tarjeta si hay clave, internet y la lista tiene más de 3 días
async function actualizarModelosIA(manual, forzar) {
  const ia = S.config.ia, p = ia.proveedor || 'anthropic';
  const disp = ia.disponibles?.[p];
  const pedidos = (ui.modelosPedidos ||= {});
  if (!manual) {
    const listo = p === 'compatible' ? ia.url : ia.claves?.[p];
    if (!listo || !navigator.onLine) return;
    if (!forzar && (pedidos[p] || (disp?.fecha && Date.now() - Date.parse(disp.fecha) < 3 * 86400000))) return;
  }
  pedidos[p] = true;
  const info = document.getElementById('cfg-modelos-info');
  if (info) info.textContent = 'Consultando los modelos de tu cuenta…';
  const r = await api.modelosIA({ ia: S.config.ia, proveedor: p });
  if ((S.config.ia.proveedor || 'anthropic') !== p) return; // cambió de proveedor mientras tanto
  if (r.ok) { (S.config.ia.disponibles ||= {})[p] = { fecha: new Date().toISOString(), modelos: r.modelos }; guardar(); }
  const campo = document.getElementById('cfg-campo-modelo');
  if (campo) campo.outerHTML = campoModeloIA();
  if (!r.ok) {
    const i2 = document.getElementById('cfg-modelos-info');
    if (i2) i2.textContent = (manual ? '' : 'No se pudo actualizar la lista: ') + r.error + (disp ? ' (se muestra la última lista guardada)' : '');
    if (manual) aviso('No se pudo obtener la lista de modelos: ' + r.error, 'error');
  } else if (manual) aviso(`Lista actualizada: ${r.modelos.length} modelos`, 'ok');
}
function usarOllama() {
  const ia = S.config.ia;
  ia.proveedor = 'compatible'; ia.url = 'http://localhost:11434/v1';
  (ia.modelos ||= {}).compatible = ia.modelos.compatible || 'qwen3:8b';
  guardar(); render(); aviso('Listo. Usa "Probar conexión" para verificar que Ollama esté abierto.', 'ok');
}
async function probarIA() {
  const btn = document.getElementById('btn-probar-ia');
  const res = document.getElementById('res-probar-ia');
  btn.disabled = true; res.textContent = 'Probando…';
  const r = await api.sugerirIA({ ia: S.config.ia, tarea: 'prueba', contexto: '' });
  btn.disabled = false;
  res.innerHTML = r.ok ? '<b style="color:var(--verde)">✔ Conexión correcta con ' + esc(nombreIA()) + '</b>' : '<b style="color:var(--rojo)">✖ ' + esc(r.error) + '</b>';
}

// ---------- Componentes de evaluación por defecto ----------
function tarjetaComponentes() {
  const comps = S.config.componentesPorDefecto ||= structuredClone(COMPONENTES_POR_DEFECTO);
  const suma = comps.reduce((s, p) => s + (+p.peso || 0), 0);
  return `<div class="tarjeta"><div class="cabecera"><h2 style="margin:0">Componentes de evaluación por defecto</h2>
    <div class="fila"><button class="btn pequeno" onclick="restaurarComponentes()">Restaurar sugeridos</button>
    <button class="btn pequeno" onclick="S.config.componentesPorDefecto.push({nombre:'Nuevo componente',peso:0,actividades:[]});guardar();render()">＋ Componente</button></div></div>
    <p class="ayuda">Se usan al crear la programación evaluativa de un grupo, área y periodo. Cada programación se puede ajustar después. Escribe una actividad por línea.</p>
    ${suma !== 100 ? `<div class="alerta">Suman <b>${suma}%</b>. Deberían sumar 100%.</div>` : ''}
    <table class="tabla"><thead><tr><th>Componente</th><th style="width:120px">Porcentaje</th><th>Actividades programables (una por línea)</th><th></th></tr></thead><tbody>
    ${comps.map((cr, i) => `<tr><td><input value="${esc(cr.nombre)}" onchange="S.config.componentesPorDefecto[${i}].nombre=this.value;guardar()"></td>
      <td><div class="fila" style="flex-wrap:nowrap"><input type="number" value="${esc(cr.peso)}" style="width:70px" onchange="editarPorcentaje(S.config.componentesPorDefecto[${i}],this,false)"> %</div></td>
      <td><textarea style="min-height:${Math.max(48, 22 * (cr.actividades || []).length)}px" onchange="cambiarActividadesPorDefecto(${i},this.value)">${esc((cr.actividades || []).map((a) => a.nombre).join('\n'))}</textarea></td>
      <td style="width:40px"><button class="icono" onclick="S.config.componentesPorDefecto.splice(${i},1);guardar();render()">🗑️</button></td></tr>`).join('')}
    </tbody></table>
  </div>`;
}
function cambiarActividadesPorDefecto(i, texto) {
  const comp = S.config.componentesPorDefecto[i];
  const previas = Object.fromEntries((comp.actividades || []).map((a) => [a.nombre, a]));
  comp.actividades = texto.split('\n').map((l) => l.trim()).filter(Boolean).map((n) => previas[n] || { nombre: n });
  guardar();
}
async function restaurarComponentes() {
  if (!(await confirmar('¿Restaurar los componentes sugeridos (Evaluaciones, Consultas, Aplicación, Actitudinal y Prueba final)? Las programaciones ya creadas no cambian.', { boton: 'Restaurar', peligro: false }))) return;
  S.config.componentesPorDefecto = structuredClone(COMPONENTES_POR_DEFECTO);
  guardar(); render();
}

// ---------- Asistente de configuración inicial ----------
const ESCALAS = {
  '1-5': { escalaMin: 1, escalaMax: 5, notaAprobacion: 3, decimales: 1, desempenos: [['Bajo', 1, 2.9], ['Básico', 3, 3.9], ['Alto', 4, 4.5], ['Superior', 4.6, 5]] },
  '1-10': { escalaMin: 1, escalaMax: 10, notaAprobacion: 6, decimales: 1, desempenos: [['Bajo', 1, 5.9], ['Básico', 6, 7.9], ['Alto', 8, 9.4], ['Superior', 9.5, 10]] },
  '1-100': { escalaMin: 1, escalaMax: 100, notaAprobacion: 60, decimales: 0, desempenos: [['Bajo', 1, 59], ['Básico', 60, 79], ['Alto', 80, 94], ['Superior', 95, 100]] },
};
const PASOS_ASISTENTE = ['Institución', 'Mi menú', 'Periodos', 'Escala', 'Evaluación', 'Listo'];
function editorJornadas() {
  return `<section class="tarjeta editor-jornadas"><h3>Jornadas</h3>
    <p class="ayuda">Marca las jornadas que quieres ofrecer al crear grupos.</p>
    <div class="fila">${jornadasInstitucion().map((j, i) => `<label><input type="checkbox" ${j.visible ? 'checked' : ''} onchange="cambiarJornadaVisible(${i},this.checked)"> ${esc(j.nombre)}</label>`).join('')}</div>
    <div class="fila"><label>Nueva jornada <input type="text" placeholder="Ej.: Sabatina"></label>
      <button class="btn" type="button" onclick="agregarJornada(this)">Agregar jornada</button></div></section>`;
}
function actualizarEditoresJornadas() {
  guardar();
  document.querySelectorAll('.editor-jornadas').forEach((el) => { el.outerHTML = editorJornadas(); });
}
function cambiarJornadaVisible(indice, visible) {
  const jornadas = jornadasInstitucion();
  jornadas[indice].visible = visible;
  S.config.jornadas = jornadas;
  actualizarEditoresJornadas();
}
function agregarJornada(boton) {
  const input = boton.closest('.editor-jornadas').querySelector('input[type=text]');
  const nombre = input.value.trim().replace(/\s+/g, ' ');
  if (!nombre) { input.focus(); return; }
  const jornadas = jornadasInstitucion();
  if (jornadas.some((j) => normalizar(j.nombre) === normalizar(nombre))) {
    aviso('Esa jornada ya está en la lista.', 'error'); input.focus(); return;
  }
  S.config.jornadas = [...jornadas, { nombre, visible: true }];
  actualizarEditoresJornadas();
}

function abrirAsistente() {
  const anio = +S.config.anio || new Date().getFullYear();
  const ps = S.config.periodos;
  ui.wiz = { paso: 0, menuInicial: vistasMenu().map(v => v.id), n: ps.length || 4, inicio: ps[0]?.inicio || `${anio}-01-26`, fin: ps[ps.length - 1]?.fin || `${anio}-11-27` };
  dibujarAsistente();
}
async function generarPeriodos(n, inicio, fin) {
  if (!inicio || !fin || fin <= inicio) return aviso('Revisa las fechas de inicio y fin del año lectivo', 'error');
  const dias = difDias(inicio, fin) + 1;
  if (!Number.isInteger(n) || n < 2 || n > 6 || dias < n) return aviso('Revisa el número de periodos y la duración del año.', 'error');
  const largo = dias / n;
  const nombres = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto'];
  const anteriores = S.config.periodos;
  if (bloquearRetiroPeriodos(anteriores.slice(n))) return;
  if (anteriores.some(periodoEnUso)) {
    const aceptar = await confirmar('Hay información registrada. Cambiar las fechas y repartir los porcentajes puede cambiar el resumen de asistencia y el promedio anual. ¿Generar los periodos?', { boton: 'Generar', peligro: false });
    if (!aceptar || anteriores !== S.config.periodos || bloquearRetiroPeriodos(anteriores.slice(n))) return;
  }
  S.config.periodos = Array.from({ length: n }, (_, i) => {
    const ini = sumarDias(inicio, Math.round(i * largo));
    const f = i === n - 1 ? fin : sumarDias(inicio, Math.round((i + 1) * largo) - 1);
    return { id: anteriores[i]?.id || uid(), nombre: `${nombres[i] || 'Periodo ' + (i + 1)} periodo`, inicio: ini, fin: f, peso: i === n - 1 ? 100 - Math.floor(100 / n) * (n - 1) : Math.floor(100 / n) };
  });
  guardar();
}
function aplicarEscala(k) {
  if (ui.archivo || !Object.hasOwn(ESCALAS,k)) return;
  if (Object.values(S.cierresPeriodos || {}).some(c=>c?.cerrado)) return aviso('Reabre los periodos antes de cambiar la escala.','error');
  const e = ESCALAS[k];
  if (!escalaAdmiteRegistros(e.escalaMin,e.escalaMax)) return;
  Object.assign(S.config, { escalaMin: e.escalaMin, escalaMax: e.escalaMax, notaAprobacion: e.notaAprobacion, decimales: e.decimales });
  S.config.desempenos = e.desempenos.map(([nombre, desde, hasta]) => ({ nombre, desde, hasta }));
  sincronizarBancoEscala();
  guardar();
}
function escalaActual() { return Object.keys(ESCALAS).find((k) => ESCALAS[k].escalaMax === +S.config.escalaMax) || ''; }
function pasosAsistente() { return vistaVisible('calificaciones') ? [0,1,2,3,4,5] : [0,1,2,5]; }
function pestanasAsistente() {
  return pasosAsistente().map((i, pos) => `<button class="${ui.wiz.paso === i ? 'activo' : ''}" onclick="ui.wiz.paso=${i};dibujarAsistente()">${pos + 1}. ${PASOS_ASISTENTE[i]}</button>`).join('');
}
function dibujarAsistente() {
  const w = ui.wiz, c = S.config;
  const pasos = pasosAsistente();
  const sumaPeriodos = c.periodos.reduce((total,p) => total + (+p.peso || 0), 0);
  let cuerpo = '';
  if (w.paso === 0) cuerpo = `<p>Vamos a ajustar el Planeador a tu institución y a tu forma de trabajar. Puedes cambiar todo después en Configuración.</p>
    <div class="rejilla r2">${campoConfig('institucion', 'Institución educativa')}${campoConfig('sede', 'Sede')}${campoConfig('municipio', 'Municipio')}${campoConfig('docente', 'Tu nombre (docente)')}${campoConfig('coordinador', 'Coordinador(a) académico(a)')}${campoConfig('anio', 'Año lectivo', 'number')}</div>${editorJornadas()}`;
  if (w.paso === 1) cuerpo = selectorModulos(w.menuInicial);
  if (w.paso === 2) cuerpo = `<p>¿Cuántos periodos académicos tiene tu institución y en qué fechas va el año escolar?</p>
    <div class="rejilla r3">
      <div class="campo"><label>Número de periodos</label><select onchange="ui.wiz.n=+this.value">${[2, 3, 4, 5, 6].map((n) => `<option ${w.n === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="campo"><label>Inicio de clases</label><input type="date" value="${esc(w.inicio)}" onchange="ui.wiz.inicio=this.value;document.getElementById('wiz-desde').textContent=this.value"></div>
      <div class="campo"><label>Fin de clases</label><input type="date" value="${esc(w.fin)}" onchange="ui.wiz.fin=this.value;document.getElementById('wiz-hasta').textContent=this.value"></div>
    </div>
    <p class="ayuda">Año lectivo ${esc(c.anio)} · Se distribuirán las clases entre <b id="wiz-desde">${esc(w.inicio)}</b> y <b id="wiz-hasta">${esc(w.fin)}</b>.</p>
    <button class="btn" onclick="generarPeriodos(ui.wiz.n,ui.wiz.inicio,ui.wiz.fin).then(dibujarAsistente)">⚙️ Generar periodos de igual duración</button>
    <table class="tabla" style="margin-top:12px"><thead><tr><th>Nombre</th><th>Inicio</th><th>Fin</th><th style="width:100px">%</th></tr></thead><tbody>
    ${c.periodos.map((p, i) => `<tr><td><input value="${esc(p.nombre)}" onchange="S.config.periodos[${i}].nombre=this.value;guardar()"></td>
      <td><input type="date" value="${esc(p.inicio)}" onchange="editarPeriodo(${i},'inicio',this,true)"></td>
      <td><input type="date" value="${esc(p.fin)}" onchange="editarPeriodo(${i},'fin',this,true)"></td>
      <td><input type="number" value="${esc(p.peso)}" onchange="editarPeriodo(${i},'peso',this,true)"></td></tr>`).join('')}
    </tbody></table>
    ${problemasPeriodos().map(t => `<div class="alerta">${esc(t)}</div>`).join('')}
    <p class="${Math.abs(sumaPeriodos - 100) > 0.0001 ? 'alerta' : 'ayuda'}">Los porcentajes suman ${sumaPeriodos}% (deben sumar 100%). Ajusta las fechas exactas según el calendario de tu Secretaría de Educación.</p>`;
  if (w.paso === 3) cuerpo = `<p>¿Qué escala de valoración usa tu institución (SIEE)?</p>
    <div class="fila">${Object.keys(ESCALAS).map((k) => `<button class="btn ${escalaActual() === k ? 'primario' : ''}" onclick="aplicarEscala('${k}');dibujarAsistente()">${k.replace('-', ' a ')}</button>`).join('')}</div>
    <div class="rejilla r3" style="margin-top:12px">${campoConfig('notaAprobacion', 'Nota mínima aprobatoria', 'number')}
      <div class="campo"><label>Decimales</label><select onchange="S.config.decimales=+this.value;guardar()">${[0, 1, 2].map((n) => `<option ${c.decimales === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
    <table class="tabla" style="max-width:460px"><thead><tr><th>Desempeño</th><th>Desde</th><th>Hasta</th></tr></thead><tbody>
    ${c.desempenos.map((d, i) => `<tr><td><span class="chip ${esc(d.nombre)}">${esc(d.nombre)}</span></td>
      <td><input type="number" step="0.1" value="${d.desde}" onchange="S.config.desempenos[${i}].desde=+this.value;guardar()"></td>
      <td><input type="number" step="0.1" value="${d.hasta}" onchange="S.config.desempenos[${i}].hasta=+this.value;guardar()"></td></tr>`).join('')}</tbody></table>`;
  if (w.paso === 4) {
    const comps = c.componentesPorDefecto ||= structuredClone(COMPONENTES_POR_DEFECTO);
    const suma = comps.reduce((s, x) => s + (+x.peso || 0), 0);
    cuerpo = `<p>¿Cómo distribuyes la evaluación del periodo? Estos componentes se usarán al crear la programación evaluativa de cada grupo (luego puedes cambiar nombres, actividades y porcentajes).</p>
    <table class="tabla"><thead><tr><th>Componente</th><th style="width:110px">%</th><th>Actividades programadas</th><th></th></tr></thead><tbody>
    ${comps.map((x, i) => `<tr><td><input value="${esc(x.nombre)}" onchange="S.config.componentesPorDefecto[${i}].nombre=this.value;guardar()"></td>
      <td><input type="number" value="${esc(x.peso)}" onchange="editarPorcentaje(S.config.componentesPorDefecto[${i}],this,true)"></td>
      <td><input value="${esc((x.actividades || []).map((a) => a.nombre).join(', '))}" onchange="cambiarActividadesPorDefecto(${i},this.value.split(',').join('\\n'))"></td>
      <td><button class="icono" onclick="S.config.componentesPorDefecto.splice(${i},1);guardar();dibujarAsistente()">🗑️</button></td></tr>`).join('')}
    </tbody></table>
    <button class="btn pequeno" onclick="S.config.componentesPorDefecto.push({nombre:'Nuevo componente',peso:0,actividades:[]});guardar();dibujarAsistente()">＋ Componente</button>
    <p class="ayuda">${suma === 100 ? '✔ Suman 100%.' : `<b style="color:var(--rojo)">Suman ${suma}%; deben sumar 100%.</b>`} Separa las actividades con comas.</p>`;
  }
  if (w.paso === 5) {
    const consejos = [
      ['grupos', 'Grupos y alumnos', 'Crea tus áreas, grupos y listas de estudiantes.'],
      ['plantillas', 'Plantillas de planeación', 'Prepara los formatos que usarás para tus clases.'],
      ['curricular', 'Planeación curricular', 'Organiza el plan de área y la malla curricular.'],
      ['calificaciones', 'Evaluación y notas', 'Define las actividades y los porcentajes de cada periodo.'],
      ['calendario', 'Calendario', 'Agrega los festivos y eventos de tu institución.'],
    ].filter(([id]) => vistaVisible(id));
    cuerpo = `<h3>Tu configuración está guardada</h3>
      <p>En tu menú lateral verás ${vistasMenu().length} accesos. Puedes ajustarlos desde Configuración → Apariencia y menú.</p>
      ${consejos.length ? `<h3>Para empezar</h3><ul>${consejos.map(([, nombre, ayuda]) =>
        `<li><b>${nombre}.</b> ${ayuda}</li>`).join('')}</ul>` : ''}`;
  }
  abrirModal(`<h2>🧭 Asistente de configuración</h2>
    <div class="pestanas" id="pasos-asistente">${pestanasAsistente()}</div>
    ${cuerpo}
    <div class="botones ${w.paso === 1 ? 'pie-modulos' : ''}">${w.paso > 0 ? `<button class="btn" style="margin-right:auto" onclick="ui.wiz.paso=${pasos[pasos.indexOf(w.paso)-1]};dibujarAsistente()">← Anterior</button>` : ''}
      ${w.paso < PASOS_ASISTENTE.length - 1 ? `<button class="btn" onclick="cerrarModal()">Terminar después</button><button class="btn primario" onclick="ui.wiz.paso=${pasos[pasos.indexOf(w.paso)+1]};dibujarAsistente()">Siguiente →</button>`
        : `<button class="btn" onclick="S.config.configurado=true;guardar();cerrarModal()">Cerrar</button><button class="btn primario" onclick="S.config.configurado=true;guardar();cerrarModal();ir('${vistaVisible('grupos')?'grupos':'inicio'}')">${vistaVisible('grupos')?'Ir a Grupos y alumnos':'Ir a Inicio'}</button>`}</div>`, { ancho: true, alCerrar: render });
  if (w.paso === 1) actualizarSelectorModulos();
}

// ---------- Membrete institucional ----------
function tarjetaMembrete() {
  const mb = S.config.membrete ||= { logo: null, logo2: null, lineas: '', lema: '', pie: '', color: '#1f4e79' };
  const img = (k, t) => `<div class="campo"><label>${t}</label>
    <div class="fila" style="flex-wrap:nowrap">${mb[k] ? `<img src="${mb[k].data}" style="height:56px;max-width:140px;object-fit:contain;border:1px solid var(--borde);border-radius:6px;padding:3px;background:#fff">` : '<span class="ayuda">Sin imagen</span>'}
      <label class="btn pequeno" style="margin:0;cursor:pointer;font-weight:normal;color:inherit">📁 Elegir…<input type="file" accept="image/png,image/jpeg" style="display:none" onchange="cargarLogo('${k}',this.files[0])"></label>
      ${mb[k] ? `<button class="btn pequeno peligro" onclick="S.config.membrete['${k}']=null;guardar();render()">Quitar</button>` : ''}</div></div>`;
  return `<div class="tarjeta"><h2>🏫 Membrete de los documentos</h2>
    <p class="ayuda">Aparece en el encabezado de todas las páginas de los documentos de Word (planeaciones, mallas, planes de área, programación evaluativa, planes de apoyo, PIAR…).</p>
    <div class="rejilla" style="grid-template-columns: 1fr 1fr 1fr">
      ${img('logo', 'Escudo o logo (izquierda)')}
      ${img('logo2', 'Segundo logo (derecha, opcional)')}
      <div class="campo"><label>Color del membrete</label><input type="color" value="${esc(mb.color || '#1f4e79')}" style="width:80px;height:38px;padding:2px" onchange="S.config.membrete.color=this.value;guardar();render()"></div>
    </div>
    <div class="rejilla r2">
      <div class="campo"><label>Líneas bajo el nombre (una por línea)</label><textarea placeholder="Aprobada por Resolución N.° … de …\nNIT: … · DANE: …" oninput="S.config.membrete.lineas=this.value;guardar();actualizarVistaMembrete()">${esc(mb.lineas || '')}</textarea></div>
      <div><div class="campo"><label>Lema (opcional)</label><input value="${esc(mb.lema || '')}" placeholder="Ej.: Educamos para la vida" oninput="S.config.membrete.lema=this.value;guardar();actualizarVistaMembrete()"></div>
        <div class="campo"><label>Pie de página (dirección, teléfono, correo…)</label><textarea style="min-height:48px" placeholder="Calle … · Tel. … · correo@…" oninput="S.config.membrete.pie=this.value;guardar();actualizarVistaMembrete()">${esc(mb.pie || '')}</textarea></div></div>
    </div>
    <label>Vista previa</label><div id="vista-membrete">${vistaMembreteHTML()}</div>
  </div>`;
}
function vistaMembreteHTML() {
  const c = S.config, mb = c.membrete || {};
  const col = mb.color || '#1f4e79';
  const lin = String(mb.lineas || '').split('\n').filter((l) => l.trim());
  return `<div style="background:#fff;border:1px solid var(--borde);border-radius:6px;padding:12px 16px;color:#222">
    <div style="display:grid;grid-template-columns:90px 1fr 90px;align-items:center;gap:8px;border-bottom:2px solid ${esc(col)};padding-bottom:8px">
      <div style="text-align:center">${mb.logo ? `<img src="${mb.logo.data}" style="max-height:60px;max-width:88px">` : ''}</div>
      <div style="text-align:center;font-family:Arial;line-height:1.3">
        <div style="font-weight:700;color:${esc(col)};font-size:15px">${esc((c.institucion || 'INSTITUCIÓN EDUCATIVA').toUpperCase())}</div>
        ${lin.map((l) => `<div style="font-size:11px">${esc(l)}</div>`).join('')}
        ${[c.sede, c.municipio].filter(Boolean).length ? `<div style="font-size:11px">${esc([c.sede, c.municipio].filter(Boolean).join(' – '))}</div>` : ''}
        ${mb.lema ? `<div style="font-size:11px;font-style:italic;color:${esc(col)}">${esc(mb.lema)}</div>` : ''}</div>
      <div style="text-align:center">${mb.logo2 ? `<img src="${mb.logo2.data}" style="max-height:60px;max-width:88px">` : ''}</div>
    </div>
    <div style="height:40px"></div>
    ${mb.pie ? `<div style="border-top:1px solid ${esc(col)};font-size:10px;color:#666;text-align:center;padding-top:4px;font-family:Arial">${esc(mb.pie).replace(/\n/g, '<br>')}</div>` : ''}
  </div>`;
}
function actualizarVistaMembrete() { const v = document.getElementById('vista-membrete'); if (v) v.innerHTML = vistaMembreteHTML(); }
function cargarLogo(clave, archivo) {
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = () => {
    const im = new Image();
    im.onload = () => {
      // Se reduce a máximo 400 px para que los datos no crezcan demasiado
      const escala = Math.min(1, 400 / Math.max(im.width, im.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(im.width * escala); cv.height = Math.round(im.height * escala);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      S.config.membrete[clave] = { data: cv.toDataURL('image/png'), ancho: cv.width, alto: cv.height };
      guardar(); render();
      aviso('Imagen cargada', 'ok');
    };
    im.onerror = () => aviso('No se pudo leer la imagen', 'error');
    im.src = lector.result;
  };
  lector.readAsDataURL(archivo);
}

async function comprobarNucleoDocente(){try{const r=await api.iaLocalComprobarNucleo();if(!r.ok)return aviso(r.error,'error');const n=r.estado.nucleo;aviso('Núcleo IA conectado · '+(n.running?(n.model||'Modelo cargado'):'Listo para cargar el modelo')+(n.busy?' · En uso':'')+(n.queued?' · '+n.queued+' en cola':''),'ok');await refrescarIALocal();}catch(e){aviso(e.message,'error');}}
async function detenerNucleoDocente(){try{const r=await api.iaLocalDetenerNucleo();if(!r.ok)return aviso(r.error,'error');aviso(r.stopped?'Núcleo liberado; se iniciará al volver a usarlo.':'El núcleo no está activo o tiene solicitudes; no se interrumpió.','ok');await refrescarIALocal();}catch(e){aviso(e.message,'error');}}
