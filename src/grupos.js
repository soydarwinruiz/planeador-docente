// ================= Áreas, grupos y alumnos =================

const AREAS_SUGERIDAS = [
  'Matemáticas', 'Lengua Castellana', 'Inglés', 'Ciencias Naturales y Educación Ambiental', 'Ciencias Sociales',
  'Educación Ética y en Valores Humanos', 'Educación Religiosa', 'Educación Artística', 'Educación Física, Recreación y Deportes',
  'Tecnología e Informática', 'Cátedra de la Paz', 'Emprendimiento',
];

RENDERS.grupos = () => {
  const grupos = [...S.grupos].sort(ordenGrupos);
  return `
  <div class="cabecera"><div><h1>Grupos y alumnos</h1><p class="sub">Registra tus áreas, los grupos donde las dictas y la lista de estudiantes.</p></div></div>
<div class="fila"><button class="btn" onclick="revisarIntegridad()">Diagnóstico de integridad</button><button class="btn" onclick="centroDatosDocente()">Centro de datos</button><button class="btn" onclick="verCitasDocente()">Citas y compromisos</button></div>
  ${resumenCargaDocente()}
  <div class="grupos-paneles">
    <div class="tarjeta">
      <div class="cabecera"><h2 style="margin:0">Grupos</h2><button class="btn pequeno primario" onclick="editarGrupo()">＋ Grupo</button></div>
      ${grupos.length ? `<table class="tabla"><thead><tr><th>Grupo</th><th>Jornada</th><th>Áreas que dictas (horas/semana)</th><th class="num">Estudiantes</th><th></th></tr></thead><tbody>
      ${grupos.map((g) => `<tr data-tiza-contexto="grupo" data-tiza-id="${esc(g.id)}">
        <td><b>${esc(nombreGrupo(g))}</b>${g.director ? '<br><span class="ayuda">Director(a) de grupo</span>' : ''}</td>
        <td>${esc(g.jornada || '')}</td>
        <td>${(g.areas || []).map((x) => `${esc(nombreArea(x.areaId))} <span class="ayuda">(${esc(x.horas || '?')} h · ${horasSemanales(g.id, x.areaId)} franjas)</span>`).join('<br>') || '<span class="ayuda">Sin áreas asignadas</span>'}</td>
        <td class="num">${alumnosDe(g.id).length}</td>
        <td class="grupo-acciones"><button class="btn pequeno" onclick="ir('alumnos',{grupoId:'${g.id}'})">👥 Alumnos</button>
          <button class="btn pequeno" title="Datos que se copian en cada planeación de este grupo" onclick="plantillaDeGrupo('${g.id}')">📋 Plantilla</button>
          <button class="icono" title="Editar" onclick="editarGrupo('${g.id}')">✏️</button>
          <button class="icono" title="Eliminar" onclick="eliminarGrupo('${g.id}')">🗑️</button></td></tr>`).join('')}
      </tbody></table>` : `<div class="vacio"><div class="grande">👥</div>Crea tu primer grupo (por ejemplo 6° – 601).</div>`}
    </div>
    <div class="tarjeta">
      <div class="cabecera"><h2 style="margin:0">Áreas / asignaturas</h2><button class="btn pequeno primario" onclick="editarArea()">＋ Área</button></div>
      ${S.areas.length ? `<ul class="lista-simple">${S.areas.map((a) => `
        <li><div><b>${esc(a.nombre)}</b> ${a.archivada ? '· Archivada' : ''}${a.abreviatura ? ` <span class="ayuda">(${esc(a.abreviatura)})</span>` : ''}</div>
        <div><button class="icono" title="Editar" onclick="editarArea('${a.id}')">✏️</button><button class="icono" title="${a.archivada ? 'Reactivar' : 'Eliminar o archivar'}" onclick="eliminarArea('${a.id}')">${a.archivada ? 'Reactivar' : '🗑️'}</button></div></li>`).join('')}</ul>`
        : `<p class="ayuda">Aún no hay áreas.</p><button class="btn pequeno" onclick="agregarAreasSugeridas()">Agregar áreas obligatorias (Ley 115)</button>`}
    </div>
  </div>`;
};

function agregarAreasSugeridas() {
  for (const n of AREAS_SUGERIDAS) S.areas.push({ id: uid(), nombre: n, abreviatura: '' });
  guardar(); render();
  aviso('Se agregaron las áreas. Elimina las que no dictas.', 'ok');
}

function editarArea(id) {
  const a = id ? porId(S.areas, id) : { nombre: '', abreviatura: '' };
  abrirModal(`<h2>${id ? 'Editar' : 'Nueva'} área</h2>
    <div class="campo"><label>Nombre del área o asignatura</label><input id="m-nombre" list="areas-sug" value="${esc(a.nombre)}">
    <datalist id="areas-sug">${AREAS_SUGERIDAS.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>
    <div class="campo"><label>Abreviatura (opcional)</label><input id="m-abr" value="${esc(a.abreviatura || '')}" maxlength="10"></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarArea('${id || ''}')">Guardar</button></div>`);
}
function guardarArea(id) {
  const nombre = document.getElementById('m-nombre').value.trim();
  if (!nombre) return aviso('Escribe el nombre del área', 'error');
  const abreviatura = document.getElementById('m-abr').value.trim();
  if (id) Object.assign(porId(S.areas, id), { nombre, abreviatura });
  else S.areas.push({ id: uid(), nombre, abreviatura });
  guardar(); cerrarModal(); render();
}
async function eliminarArea(id) {
  if(entidadCerradaDocente('areaId',id))return aviso('El área tiene registros en periodos cerrados. Reábralos antes de eliminarla.','error');
  const area = porId(S.areas, id);
  if (!area) return;
  if (area.archivada) {
    area.archivada = false;
    guardar(); render(); return;
  }
  const registros = Object.entries(S).filter(([k, v]) => Array.isArray(v) && k !== 'papelera')
    .map(([k, v]) => [k, v.filter(x => x?.areaId === id || x?.ajustes?.some?.(a => a.areaId === id)).length])
    .filter(([, n]) => n);
  for (const campo of ['asistencia', 'observaciones', 'recuperaciones', 'cronograma']) {
    const n = Object.keys(S[campo] || {}).filter(k => k.split('|')[campo === 'cronograma' ? 0 : 1] === id && Object.keys(S[campo][k] || {}).length).length;
    if (n) registros.push([campo, n]);
  }
  const grupos = S.grupos.filter(g => g.areas?.some(x => x.areaId === id)).length;
  const notas = S.planillas.filter(p => p.areaId === id).flatMap(p => p.criterios.flatMap(c => c.actividades))
    .reduce((n, a) => n + Object.keys(S.notas[a.id] || {}).length, 0);
  const resumen = `${notas} notas, ${grupos} grupos, ${celdasVinculadas('areaId', id)} franjas.`;
  if (registros.length) {
    const detalle = registros.map(([k, n]) => n + ' ' + k).join(', ');
    if (!await confirmar(`${area.nombre} tiene datos vinculados (${detalle}). ${resumen} Se conservarán las notas y los informes. Se quitará del horario. ¿Archivar?`, { boton: 'Archivar' })) return;
    if (!await respaldarAntesDeCambiar()) return;
    area.archivada = true;
  } else {
    if (!await confirmar(`¿Eliminar ${area.nombre}? Se retirará de ${resumen}`)) return;
    if (!await respaldarAntesDeCambiar()) return;
    S.areas = S.areas.filter(a => a.id !== id);
    S.grupos.forEach(g => { g.areas = (g.areas || []).filter(x => x.areaId !== id); });
  }
  quitarFranjas('areaId', id);
  guardar(); render();
}
function quitarFranjas(campo, id) {
  for (const [k, c] of Object.entries(S.horario?.celdas || {})) if (c?.[campo] === id) delete S.horario.celdas[k];
}

function jornadasInstitucion() {
  return S.config.jornadas || ['Mañana', 'Tarde', 'Única', 'Noche', 'Fin de semana'].map((nombre) => ({ nombre, visible: true }));
}
function opcionesJornada(actual) {
  const nombres = jornadasInstitucion().filter((j) => j.visible).map((j) => j.nombre);
  if (actual && !nombres.includes(actual)) nombres.unshift(actual);
  if (actual === '' || !nombres.length) nombres.unshift('');
  return nombres.map((nombre) => `<option value="${esc(nombre)}" ${nombre === actual ? 'selected' : ''}>${esc(nombre || 'Sin jornada')}</option>`).join('');
}

function editarGrupo(id) {
  const g = id ? porId(S.grupos, id) : { grado: 6, nombre: '', jornada: '', director: false, areas: [] };
  const asignadas = Object.fromEntries((g.areas || []).map((x) => [x.areaId, x.horas]));
  abrirModal(`<h2>${id ? 'Editar' : 'Nuevo'} grupo</h2>
    <div class="rejilla r3">
      <div class="campo"><label>Grado</label><select id="m-grado">${GRADOS.map((n) => `<option value="${n}" ${+g.grado === n ? 'selected' : ''}>${n}°</option>`).join('')}</select></div>
      <div class="campo"><label>Nombre del grupo</label><input id="m-nombre" value="${esc(g.nombre)}" placeholder="Ej.: 601, 7A"></div>
      <div class="campo"><label>Jornada</label><select id="m-jornada">${opcionesJornada(id ? g.jornada || '' : undefined)}</select></div>
    </div>
    <div class="campo"><label><input type="checkbox" id="m-director" ${g.director ? 'checked' : ''}> Soy director(a) de este grupo</label></div>
    <h3>Áreas que dictas en este grupo</h3><p>Intensidad del grupo: <b id="carga-grupo">0</b> horas semanales</p>
    ${S.areas.length ? `<table class="tabla"><thead><tr><th></th><th>Área</th><th>Horas semanales</th></tr></thead><tbody>
      ${S.areas.filter(a => !a.archivada || a.id in asignadas).map((a) => `<tr><td><input type="checkbox" class="m-area" onchange="actualizarCargaGrupo()" value="${a.id}" ${a.id in asignadas ? 'checked' : ''}></td><td>${esc(a.nombre)}</td>
        <td><input type="number" min="1" max="20" id="h-${a.id}" oninput="actualizarCargaGrupo()" value="${esc(asignadas[a.id] || 4)}" style="width:80px"></td></tr>`).join('')}</tbody></table>`
      : '<p class="alerta">Primero crea las áreas en la columna izquierda.</p>'}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarGrupo('${id || ''}')">Guardar</button></div>`);
  actualizarCargaGrupo();
}
function actualizarCargaGrupo() {
  const seleccionadas = [...document.querySelectorAll('#modal .m-area:checked')];
  document.getElementById('carga-grupo').textContent = seleccionadas.reduce((total, c) => total + (+document.getElementById('h-' + c.value).value || 0), 0);
}
function guardarGrupo(id) {
  const nombre = document.getElementById('m-nombre').value.trim();
  if (!nombre) return aviso('Escribe el nombre del grupo', 'error');
  const datos = {
    grado: +document.getElementById('m-grado').value,
    nombre,
    jornada: document.getElementById('m-jornada').value,
    director: document.getElementById('m-director').checked,
    areas: [...document.querySelectorAll('.m-area:checked')].map((c) => ({ areaId: c.value, horas: +document.getElementById('h-' + c.value).value || 0 })),
  };
  if (id) {
    const retiradas = (porId(S.grupos, id).areas || []).filter(x => !datos.areas.some(y => y.areaId === x.areaId));
    if (retiradas.some(x => S.planillas.some(p => p.grupoId === id && p.areaId === x.areaId))) {
      return aviso('Hay planillas vinculadas. Conserva esas áreas en el grupo para mantener el historial.', 'error');
    }
    for (const [k, c] of Object.entries(S.horario?.celdas || {})) {
      if (c.grupoId === id && retiradas.some(x => x.areaId === c.areaId)) delete S.horario.celdas[k];
    }
    Object.assign(porId(S.grupos, id), datos);
  }
  else S.grupos.push({ id: uid(), ...datos });
  guardar(); cerrarModal(); render();
}
// Comparar los registros que desaparecerían al confirmar y al terminar el respaldo.
// La papelera empieza al final, para no absorber una edición concurrente del celular.
async function confirmarBajaDocente(tipo, id, texto) {
  if (ui.archivo) return false;
  const estado = S;
  const afectados = () => S.alumnos.filter(a => tipo === 'grupo' ? a.grupoId === id : a.id === id);
  const foto = () => {
    const alumnos = afectados(), ids = new Set(alumnos.map(a => a.id));
    const propios = mapa => Object.entries(mapa || {}).flatMap(([k,m]) => {
      const seleccion = Object.entries(m || {}).filter(([al]) => ids.has(al));
      return seleccion.length ? [[k, seleccion]] : [];
    });
    return JSON.stringify([alumnos, propios(S.notas), propios(S.notasRubrica), propios(S.entregas),
      propios(S.fechasEntregas), propios(S.recuperaciones),
      (S.evidenciasAula || []).filter(r => ids.has(r.alumnoId)),
      (S.valoracionesFlexibles || []).filter(r => ids.has(r.alumnoId)),
      tipo === 'grupo' ? S.planillas.filter(p => p.grupoId === id) : null,
      tipo === 'grupo' ? Object.entries(S.asistencia).filter(([k]) => k.startsWith(id+'|')) : null]);
  };
  const protegida = () => afectados().some(a => alumnoCerradoDocente(a.id)) ||
    (tipo === 'grupo' && entidadCerradaDocente('grupoId',id));
  if (protegida()) { aviso('Hay registros de un periodo cerrado. Retira al estudiante sin eliminar su historial.', 'error'); return false; }
  const antes = foto();
  const borradores = (S.valoracionesFlexibles || []).filter(r => (tipo === 'grupo' ? r.grupoId : r.alumnoId) === id && flexEsBorrador(r));
  if (borradores.length) texto += ' Quedarán ' + borradores.length + ' borrador(es) solo para consulta hasta recuperar la matrícula.';
  const idsBaja = new Set(afectados().map(a=>a.id));
  const evidencias = (S.evidenciasAula||[]).filter(r=>idsBaja.has(r.alumnoId)).length;
  if (evidencias) texto += ' También se enviarán a la papelera '+evidencias+' evidencia(s) de aula.';
  if (!await confirmar(texto,{papelera:false})) return false;
  const vigente = () => estado === S && !ui.archivo && !protegida() && foto() === antes;
  if (!vigente() || !await respaldarAntesDeCambiar() || !vigente()) {
    cancelarPapelera();
    aviso('Se canceló la eliminación. Revisa los datos actualizados y el respaldo antes de repetirla.', 'error');
    return false;
  }
  iniciarPapelera(texto.split('?')[0].replace('¿',''));
  return true;
}
async function eliminarGrupo(id) {
  if(entidadCerradaDocente('grupoId',id))return aviso('El grupo tiene registros en periodos cerrados. Reábralos antes de eliminarlo.','error');
  const n = S.alumnos.filter(a => a.grupoId === id).length;
  const planillas = S.planillas.filter(p => p.grupoId === id);
  const cantidad = planillas.length;
  const notas = planillas.flatMap(p => p.criterios.flatMap(c => c.actividades))
    .reduce((n, a) => n + Object.keys(S.notas[a.id] || {}).length, 0);
  if (!(await confirmarBajaDocente('grupo', id, `¿Eliminar el grupo ${nombreGrupoId(id)}? Se eliminarán sus ${n} estudiantes, asistencia, ${notas} notas de grupo, ${cantidad} planillas y ${celdasVinculadas("grupoId", id)} franjas. Las planeaciones se conservan.`))) return;
  quitarFranjas('grupoId', id);
  const alumnosIds = new Set(S.alumnos.filter((a) => a.grupoId === id).map((a) => a.id));
  S.traslados = (S.traslados || []).filter(t => !alumnosIds.has(t.alumnoId));
  S.grupos = S.grupos.filter((g) => g.id !== id);
  S.alumnos = S.alumnos.filter((a) => a.grupoId !== id);
  for (const k of Object.keys(S.asistencia)) if (k.startsWith(id + '|')) delete S.asistencia[k];
  for (const pl of planillas) for (const c of pl.criterios) for (const a of c.actividades) { borrarEntregasActividad(a.id); delete S.notas[a.id]; delete S.notasRubrica[a.id]; }
  S.planillas = S.planillas.filter((p) => p.grupoId !== id);
  S.evidenciasAula = (S.evidenciasAula||[]).filter(r=>!alumnosIds.has(r.alumnoId));
  for (const al of alumnosIds) borrarEntregasAlumno(al);
  for (const k of Object.keys(S.notas)) for (const al of alumnosIds) delete S.notas[k][al];
  guardar(); render();
}

// ---------- Alumnos ----------
RENDERS.alumnos = ({ grupoId }) => {
  const g = porId(S.grupos, grupoId);
  if (!g) return '<p>Grupo no encontrado.</p>';
  const lista = alumnosDe(grupoId);
  const retirados = S.alumnos.filter((a) => a.grupoId === grupoId && a.activo === false);
  return `
  <div class="cabecera"><div><h1>Estudiantes de ${esc(nombreGrupo(g))}</h1><p class="sub">${lista.length} estudiante(s) activos. Los cambios se guardan automáticamente.</p></div>
  <div class="acciones">
    <button class="btn" onclick="volverDesdeEditor('grupos')">← Volver</button>
<button class="btn" onclick="verPuestosAula('${grupoId}')">Mapa del aula</button><button class="btn" onclick="importarMatriculaDocente('${grupoId}')">Conciliar matrícula</button>
    <button class="btn" onclick="ir('perfil',{grupoId:'${grupoId}'})">🧠 Perfil de aprendizaje</button>
    <button class="btn" onclick="pegarLista('${grupoId}')">📋 Pegar lista desde Excel</button>
    <button class="btn" onclick="exportarAlumnos('${grupoId}')">⬇️ Exportar a Excel</button>
    <button class="btn primario" onclick="agregarAlumno('${grupoId}')">＋ Estudiante</button>
  </div></div>
  ${lista.length ? `<div class="envoltura-tabla"><table class="tabla"><thead><tr><th class="num">#</th><th>Apellidos</th><th>Nombres</th><th>Documento</th><th class="num">PIAR</th><th>Acudiente</th><th>Celular</th><th>Correo</th><th>Observaciones / ajustes</th><th></th></tr></thead><tbody>
  ${lista.map((a, i) => `<tr>
    <td class="num">${i + 1}</td>
    <td><input value="${esc(a.apellidos)}" onchange="cambiarAlumno('${a.id}','apellidos',this.value)"></td>
    <td><input value="${esc(a.nombres)}" onchange="cambiarAlumno('${a.id}','nombres',this.value)"></td>
    <td><input value="${esc(a.documento || '')}" onchange="cambiarAlumno('${a.id}','documento',this.value)" style="width:130px"></td>
    <td class="num"><input type="checkbox" ${a.piar ? 'checked' : ''} onchange="cambiarAlumno('${a.id}','piar',this.checked);render()" title="Estudiante con PIAR"></td>
    <td><input value="${esc(a.acudiente || '')}" onchange="cambiarAlumno('${a.id}','acudiente',this.value)" placeholder="Nombre" style="min-width:140px"></td>
    <td><input value="${esc(a.celular || '')}" onchange="cambiarAlumno('${a.id}','celular',this.value)" placeholder="300…" style="width:115px"></td>
    <td><input type="email" value="${esc(a.correo || '')}" onchange="cambiarAlumno('${a.id}','correo',this.value.trim())" placeholder="correo@…" style="min-width:150px"></td>
    <td><input value="${esc(a.observaciones || '')}" onchange="cambiarAlumno('${a.id}','observaciones',this.value)" placeholder="Ej.: diagnóstico, apoyos…" style="min-width:160px"></td>
    <td style="white-space:nowrap">${a.piar && vistaVisible('piar') ? `<button class="btn pequeno" onclick="ir('piarEditor',{alumnoId:'${a.id}'})">📝 PIAR</button>` : ''}${S.traslados?.some(t => t.alumnoId === a.id) ? `<button class="btn pequeno" onclick="historialTraslados('${a.id}')">Historial</button>` : ''}<button class="icono" title="Mover a otro grupo" onclick="moverAlumno('${a.id}')">↔️</button><button class="icono" title="Retirar" onclick="retirarAlumno('${a.id}')">🚪</button></td>
  </tr>`).join('')}</tbody></table></div>` : `<div class="tarjeta vacio"><div class="grande">🧑‍🎓</div>Agrega estudiantes uno a uno o pega la lista copiada desde Excel o el SIMAT.</div>`}
  ${retirados.length ? `<h2>Retirados (${retirados.length})</h2><ul class="lista-simple tarjeta">${retirados.map((a) => `<li>${esc(nombreAlumno(a))}<div><button class="btn pequeno" onclick="cambiarAlumno('${a.id}','activo',true);render()">Reintegrar</button> <button class="btn pequeno peligro" onclick="eliminarAlumno('${a.id}')">Eliminar definitivamente</button></div></li>`).join('')}</ul>` : ''}`;
};

function agregarAlumno(grupoId) {
  abrirModal(`<h2>Nuevo estudiante</h2>
    <div class="rejilla r2"><div class="campo"><label>Apellidos</label><input id="m-ape"></div><div class="campo"><label>Nombres</label><input id="m-nom"></div></div>
    <div class="campo"><label>Documento (opcional)</label><input id="m-doc"></div>
    <div class="campo"><label><input type="checkbox" id="m-piar"> Tiene PIAR (Plan Individual de Ajustes Razonables)</label></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn primario" onclick="guardarAlumnoNuevo('${grupoId}')">Guardar y agregar otro</button></div>`);
  document.getElementById('m-nom').addEventListener('keydown', (e) => { if (e.key === 'Enter') guardarAlumnoNuevo(grupoId); });
}
function guardarAlumnoNuevo(grupoId) {
  const apellidos = document.getElementById('m-ape').value.trim();
  const nombres = document.getElementById('m-nom').value.trim();
  if (!apellidos && !nombres) return aviso('Escribe el nombre del estudiante', 'error');
  S.alumnos.push({ id: uid(), grupoId, apellidos, nombres, documento: document.getElementById('m-doc').value.trim(), piar: document.getElementById('m-piar').checked, observaciones: '', activo: true });
  guardar(); render();
  agregarAlumno(grupoId);
  aviso(`${apellidos} ${nombres} agregado(a)`, 'ok');
}
function cambiarAlumno(id, campo, valor) { porId(S.alumnos, id)[campo] = valor; guardar(); }
async function retirarAlumno(id) {
  const a = porId(S.alumnos, id);
  if (!(await confirmar(`¿Marcar a ${nombreAlumno(a)} como retirado(a)? Sus notas y asistencia se conservan.`, { boton: 'Retirar' }))) return;
  a.activo = false; guardar(); render();
}
async function eliminarAlumno(id) {
  if(alumnoCerradoDocente(id))return aviso('El estudiante tiene registros en periodos cerrados. Puedes retirarlo sin borrar su historial.','error');
  const a = porId(S.alumnos, id);
  const n = Object.values(S.notas).filter(m => m[id] != null).length;
  const entregas = Object.values(S.entregas || {}).filter(m => m[id]).length;
  if (!(await confirmarBajaDocente('alumno', id, `¿Eliminar a ${nombreAlumno(a)}? Se borrarán ${n} notas, ${entregas} registros de entrega y su historial de traslados.`))) return;
  S.traslados = (S.traslados || []).filter(t => t.alumnoId !== id);
  S.alumnos = S.alumnos.filter((x) => x.id !== id);
  S.evidenciasAula = (S.evidenciasAula||[]).filter(r=>r.alumnoId!==id);
  borrarEntregasAlumno(id);
  for (const k of Object.keys(S.notas)) delete S.notas[k][id];
  for (const k of Object.keys(S.notasRubrica)) delete S.notasRubrica[k][id];
  guardar(); render();
}
function moverAlumno(id) {
  const a = porId(S.alumnos, id);
  abrirModal(`<h2>Mover a ${esc(nombreAlumno(a))}</h2>
    <div class="campo"><label>Nuevo grupo</label><select id="m-grupo">${opcionesGrupos(a.grupoId)}</select></div>
    <p class="ayuda">El historial del grupo anterior se conserva.</p>
    <label><input type="checkbox" id="m-copiar"> Copiar notas y entregas sin sobrescribir datos. Deben coincidir área, periodo, criterio, actividad e instrumento, sin duplicados.</label>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="trasladarAlumno('${id}')">Mover</button></div>`);
}

function pegarLista(grupoId) {
  abrirModal(`<h2>Pegar lista de estudiantes</h2>
    <p class="ayuda">Copia las columnas desde Excel o el SIMAT y pégalas aquí. Formatos aceptados por línea:<br>
    • <b>Apellidos [TAB] Nombres [TAB] Documento [TAB] Acudiente [TAB] Celular [TAB] Correo</b> (columnas de Excel; las últimas son opcionales)<br>
    • <b>APELLIDO1 APELLIDO2 NOMBRES</b> (texto: se toman las dos primeras palabras como apellidos)</p>
    <textarea id="m-lista" style="min-height:220px" placeholder="GÓMEZ PÉREZ&#9;ANA MARÍA&#9;1012345678"></textarea>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="procesarLista('${grupoId}')">Agregar estudiantes</button></div>`, { ancho: true });
}
function procesarLista(grupoId) {
  const lineas = document.getElementById('m-lista').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let n = 0;
  for (const l of lineas) {
    let apellidos, nombres, documento = '', acudiente = '', celular = '', correo = '';
    if (l.includes('\t') || l.includes(';')) {
      const c = l.split(/\t|;/).map((x) => x.trim());
      // Si la primera columna es numérica (n.º de lista o documento) la saltamos
      if (/^\d+$/.test(c[0]) && c.length > 2) { if (c[0].length > 4) documento = c[0]; c.shift(); }
      [apellidos, nombres] = c;
      if (c[2] && !documento) documento = c[2];
      [acudiente = '', celular = '', correo = ''] = c.slice(3);
    } else {
      const p = l.replace(/^\d+[.)-]?\s+/, '').split(/\s+/);
      apellidos = p.slice(0, Math.min(2, p.length - 1)).join(' ');
      nombres = p.slice(Math.min(2, p.length - 1)).join(' ');
    }
    if (!apellidos && !nombres) continue;
    S.alumnos.push({ id: uid(), grupoId, apellidos: apellidos || '', nombres: nombres || '', documento, acudiente, celular, correo, piar: false, observaciones: '', activo: true });
    n++;
  }
  guardar(); cerrarModal(); render();
  aviso(`Se agregaron ${n} estudiante(s). Revisa que apellidos y nombres hayan quedado bien.`, 'ok');
}
function exportarAlumnos(grupoId) {
  const filas = [['#', 'Apellidos', 'Nombres', 'Documento', 'PIAR', 'Acudiente', 'Celular', 'Correo', 'Observaciones']];
  alumnosDe(grupoId).forEach((a, i) => filas.push([i + 1, a.apellidos, a.nombres, a.documento, a.piar ? 'Sí' : '', a.acudiente || '', a.celular || '', a.correo || '', a.observaciones]));
  exportarExcel(`Lista ${nombreGrupoId(grupoId)}`, filas);
}

// ---------- Plantilla del grupo ----------
function plantillaDeGrupo(id) {
  const t = S.plantillas.find((x) => x.alcance === 'grupo' && x.grupoId === id && !x.areaId);
  if (t) editarPlantilla(t.id);
  else editarPlantilla(null, { alcance: 'grupo', grupoId: id, grado: porId(S.grupos, id).grado, nombre: `Plantilla ${nombreGrupoId(id)}` });
}

function celdasVinculadas(campo, id) {
  return Object.values(S.horario?.celdas || {}).filter(c => c?.[campo] === id).length;
}
function celdaInvalida(c) {
  const g = porId(S.grupos, c?.grupoId);
  const a = porId(S.areas, c?.areaId);
  return !g || !a || a.archivada || !g.areas?.some(x => x.areaId === a.id);
}
function limpiarHorario() {
  for (const [k, c] of Object.entries(S.horario?.celdas || {})) {
    if (celdaInvalida(c)) delete S.horario.celdas[k];
  }
}
function diagnosticoAcademico() {
  const fallos = [];
  const vistos = new Set(), actividades = new Set();
  for (const p of S.planillas) {
    const clave = [p.grupoId, p.areaId, p.periodoId].join('|');
    if (vistos.has(clave)) fallos.push('Planilla duplicada: ' + clave);
    vistos.add(clave);
    if (!porId(S.grupos, p.grupoId)?.areas?.some(a => a.areaId === p.areaId) ||
        !porId(S.areas, p.areaId) || !porId(S.config.periodos, p.periodoId)) fallos.push('Planilla desvinculada: ' + clave);
    for (const a of p.criterios.flatMap(c => c.actividades)) {
      if (actividades.has(a.id)) fallos.push('Actividad duplicada: ' + a.nombre);
      actividades.add(a.id);
    }
  }
  const alumnos = new Set(S.alumnos.map(a => a.id));
  for (const [id, notas] of Object.entries(S.notas)) {
    for (const [al, n] of Object.entries(notas)) {
      if (!actividades.has(id) || !alumnos.has(al)) fallos.push('Nota desvinculada: ' + id + ' / ' + al);
      else if (!Number.isFinite(+n) || +n < S.config.escalaMin || +n > S.config.escalaMax) fallos.push('Nota fuera de escala: ' + id + ' / ' + al);
    }
  }
  const documentos = new Set();
  for (const a of S.alumnos) {
    if (!porId(S.grupos, a.grupoId)) fallos.push('Estudiante sin grupo: ' + nombreAlumno(a));
    const doc = String(a.documento || '').trim();
    if (doc && documentos.has(doc)) fallos.push('Documento repetido: ' + nombreAlumno(a));
    documentos.add(doc);
  }
  for (const [k, c] of Object.entries(S.horario?.celdas || {})) if (celdaInvalida(c)) fallos.push('Franja desvinculada: ' + k);
  return fallos;
}
function revisarIntegridad() {
  const lista = diagnosticoAcademico();
  abrirModal(`<h2>Integridad académica</h2><p>Se revisaron estudiantes, planillas, notas y horario.</p>
    ${lista.length ? '<ul>' + lista.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : 'Sin inconsistencias detectadas.'}`);
}

function actividadesParaTraslado(al, destino) {
  const filas = [];
  for (const p of S.planillas.filter(p => p.grupoId === al.grupoId)) {
    const compatible = areasDeGrupo(destino).some(a => a.id === p.areaId && !a.archivada);
    const otra = compatible && buscarPlanilla(destino, p.areaId, p.periodoId);
    for (const criterio of p.criterios) for (const act of criterio.actividades) {
      const valor = nota(act.id, al.id);
      const estado = entrega(act.id, al.id);
      if (valor == null && !estado) continue;
      const iguales = pl => pl.criterios.filter(c => c.nombre === criterio.nombre)
        .flatMap(c => c.actividades).filter(a => a.nombre === act.nombre && (a.rubricaId || '') === (act.rubricaId || ''));
      const candidatas = otra && iguales(p).length === 1 ? iguales(otra) : [];
      const d = candidatas.length === 1 ? candidatas[0] : null;
      const libre = d && actividadLibreParaTraslado(d.id, al.id);
      filas.push({ area: nombreArea(p.areaId), periodo: porId(S.config.periodos, p.periodoId)?.nombre,
        criterio: criterio.nombre, actividad: act.nombre, valor, estado, fechaEntrega: fechaDeEntrega(act.id, al.id),
        origen: act.id, destino: libre ? d.id : '' });
    }
  }
  return filas;
}
function actividadLibreParaTraslado(actId, alumnoId) {
  return nota(actId, alumnoId) == null && !entrega(actId, alumnoId) && !S.notasRubrica?.[actId]?.[alumnoId];
}
async function trasladarAlumno(id) {
  const al = porId(S.alumnos, id), destino = document.getElementById('m-grupo').value;
  const copiar = document.getElementById('m-copiar').checked;
  if (!al || al.grupoId === destino || !porId(S.grupos, destino)) return aviso('Elige otro grupo.', 'error');
  const filas = actividadesParaTraslado(al, destino);
  const notas = filas.filter(f => f.valor != null);
  const entregas = filas.filter(f => f.estado);
  const aCopiar = copiar ? filas.filter(f => f.destino) : [];
  if (!await confirmar(`Se conservarán ${notas.length} notas y ${entregas.length} registros de entrega en el historial. Se copiarán los datos de ${aCopiar.length} actividades a ${nombreGrupoId(destino)}. ¿Continuar?`, { boton: 'Trasladar', peligro: false })) return;
  if (!await respaldarAntesDeCambiar()) return;
  (S.traslados ||= []).push({ alumnoId: id, fecha: hoyISO(), desde: nombreGrupoId(al.grupoId), hasta: nombreGrupoId(destino),
    notas, entregas: entregas.filter(f => f.valor == null) });
  al.grupoId = destino;
  for (const f of aCopiar) {
    if (!actividadLibreParaTraslado(f.destino, id)) continue;
    if (f.valor != null) registrarNota(f.destino, id, f.valor);
    if (f.estado) registrarEntrega(f.destino, id, f.estado, f.fechaEntrega);
  }
  guardar(); render();
}
function historialTraslados(id) {
  const lista = (S.traslados || []).filter(t => t.alumnoId === id);
  abrirModal('<h2>Historial de traslados</h2>' + lista.map(t => `<h3>${esc(t.fecha)} · ${esc(t.desde)} → ${esc(t.hasta)}</h3>
    <ul>${[...t.notas, ...(t.entregas || [])].map(f => {
      const estado = ESTADOS_ENTREGA[f.estado]?.t;
      const pendiente = f.valor == null && ['E', 'T'].includes(f.estado) ? 'Pendiente de calificación' : '';
      return `<li>${esc([f.periodo, f.area, f.criterio, f.actividad, f.valor == null ? '' : fmtNota(f.valor), estado,
        pendiente, f.fechaEntrega].filter(Boolean).join(' · '))}</li>`;
    }).join('')}</ul>`).join(''));
}
