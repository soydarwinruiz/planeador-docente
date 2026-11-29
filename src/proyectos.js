// Proyectos y centros de interés comparten participantes y un diario de seguimiento.
const TIPOS_PROYECTO = ['Proyecto', 'Centro de interés'];
const ETAPAS_PROYECTO = ['Planificación', 'Ejecución', 'Seguimiento', 'Evaluación', 'Finalizado'];
const CAMPOS_PROYECTO = [
  ['objetivo', 'Objetivo'], ['plan', 'Actividades, tiempos y recursos'], ['criterios', 'Criterios de evaluación'],
  ['evaluacion', 'Resultados y valoración final'],
];
RENDERS.proyectos = () => {
  const p = porId(S.proyectos, ui.params.id);
  if (!p) return `<div class="cabecera"><h1>Proyectos y centros de interés</h1><button class="btn primario" onclick="nuevoProyecto()">Crear</button></div>
    ${S.proyectos.length ? `<ul class="lista-simple tarjeta">${S.proyectos.map((x) => `<li><div><b>${esc(x.nombre)}</b><br>${esc(x.tipo)} · ${esc(x.etapa)} · ${x.alumnos.length} participantes</div><button class="btn" onclick="ir('proyectos',{id:'${x.id}'})">Abrir</button></li>`).join('')}</ul>` : '<p class="tarjeta">Aún no hay proyectos ni centros de interés.</p>'}`;
  return `<div class="cabecera"><h1>${esc(p.nombre)}</h1><div class="acciones"><button class="btn" onclick="ir('proyectos')">Volver</button>
    <button class="btn" onclick="informeProyecto('${p.id}')">Exportar informe a Word</button></div></div>
    <section class="tarjeta"><div class="rejilla r3"><label>Nombre<input value="${esc(p.nombre)}" onchange="if(this.value.trim()){cambiarProyecto('nombre',this.value.trim());render()}else render()"></label>
    <label>Tipo<select onchange="cambiarProyecto('tipo',this.value)">${opcionesProyecto(TIPOS_PROYECTO,p.tipo)}</select></label>
    <label>Etapa<select onchange="cambiarProyecto('etapa',this.value)">${opcionesProyecto(ETAPAS_PROYECTO,p.etapa)}</select></label>
    <label>Inicio<input type="date" value="${esc(p.inicio)}" onchange="cambiarProyecto('inicio',this.value)"></label>
    <label>Fin previsto<input type="date" value="${esc(p.fin)}" onchange="cambiarProyecto('fin',this.value)"></label>
    <label>Área<select onchange="cambiarProyecto('areaId',this.value)">${opcionesAreas(p.areaId,'Transversal')}</select></label></div></section>
    <section class="tarjeta"><h2>Participantes</h2><button class="btn" onclick="participantesProyecto()">Vincular estudiantes</button>
    <p>${p.alumnos.map(nombreParticipanteProyecto).map(esc).join(', ') || 'Sin estudiantes vinculados'}</p></section>
    <section class="tarjeta"><h2>Planificación y evaluación</h2><div class="rejilla r2">${CAMPOS_PROYECTO.map(([k,t]) =>
      `<label>${t}<textarea oninput="cambiarProyecto('${k}',this.value)">${esc(p[k])}</textarea></label>`).join('')}</div>
    <button class="btn ia" onclick="sugerirProyecto('${p.id}',this)">Sugerir actividades y criterios con IA</button>
    <button class="btn ia" onclick="sugerirProyecto('${p.id}',this,true)">Redactar evaluación con IA</button></section>
    <section class="tarjeta"><h2>Actividades del proyecto</h2><button class="btn" onclick="editarTareaProyecto()">Añadir actividad</button>
      <ul class="lista-simple">${(p.actividades || []).map((t,i) => `<li><label><input type="checkbox" ${t.hecha ? 'checked' : ''} onchange="porId(S.proyectos,ui.params.id).actividades[${i}].hecha=this.checked;guardar()"> ${esc(t.nombre)}</label>
        <span>${esc(t.fecha || '')} · ${esc(t.responsable ? nombreParticipanteProyecto(t.responsable) : 'Docente')}</span><button class="btn" onclick="editarTareaProyecto(${i})">Editar</button></li>`).join('')}</ul></section>
    <section class="tarjeta"><h2>Bitácora de ejecución y seguimiento</h2><button class="btn" onclick="editarAvanceProyecto()">Registrar avance</button>
    <ul class="lista-simple">${p.avances.map((a,i) => `<li><div><b>${esc(a.fecha)} · ${esc(a.etapa)}</b><p style="white-space:pre-wrap">${esc(a.texto)}</p></div><button class="btn" onclick="editarAvanceProyecto(${i})">Editar</button></li>`).join('')}</ul></section>`;
};
function opcionesProyecto(lista, actual) {
  return lista.map((x) => `<option ${x === actual ? 'selected' : ''}>${esc(x)}</option>`).join('');
}
function nuevoProyecto() {
  abrirModal(`<h2>Crear proyecto o centro de interés</h2><label>Nombre<input id="pry-nombre"></label>
    <label>Tipo<select id="pry-tipo">${opcionesProyecto(TIPOS_PROYECTO)}</select></label><div class="botones">
    <button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="crearProyecto()">Crear</button></div>`);
}
function crearProyecto() {
  const nombre = document.getElementById('pry-nombre').value.trim();
  if (!nombre) return aviso('Escribe el nombre.', 'error');
  const p = {id: uid(), nombre, tipo: document.getElementById('pry-tipo').value, etapa: ETAPAS_PROYECTO[0],
    alumnos: [], avances: [], actividades: [], inicio: hoyISO(), fin: '', areaId: '', objetivo: '', plan: '', criterios: '', evaluacion: ''};
  S.proyectos.push(p); guardar(); cerrarModal(); ir('proyectos', {id:p.id});
}
function cambiarProyecto(campo, valor) {
  porId(S.proyectos, ui.params.id)[campo] = valor;
  guardar();
}
function nombreParticipanteProyecto(id) {
  const a = porId(S.alumnos, id);
  return a ? nombreAlumno(a) : 'Estudiante retirado';
}
function participantesProyecto() {
  const p = porId(S.proyectos, ui.params.id);
  abrirModal(`<h2>Vincular estudiantes</h2>${S.grupos.map((g) => {
    const alumnos = S.alumnos.filter((a) => a.grupoId === g.id && (a.activo !== false || p.alumnos.includes(a.id)));
    return alumnos.length ? `<h3>${esc(nombreGrupo(g))}</h3><div class="rejilla r2">${alumnos.map((a) =>
      `<label><input type="checkbox" name="pry-alumno" value="${esc(a.id)}" ${p.alumnos.includes(a.id) ? 'checked' : ''}> ${esc(nombreAlumno(a))}</label>`).join('')}</div>` : '';
  }).join('') || '<p>Registra estudiantes en Grupos y alumnos.</p>'}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarParticipantesProyecto()">Guardar</button></div>`);
}
function guardarParticipantesProyecto() {
  cambiarProyecto('alumnos', [...document.querySelectorAll('input[name=pry-alumno]:checked')].map((c) => c.value));
  cerrarModal(); render();
}
function editarTareaProyecto(i = -1) {
  const p = porId(S.proyectos, ui.params.id);
  const t = p.actividades?.[i] || {nombre:'', fecha:'', responsable:''};
  const ids = new Set(p.alumnos);
  if (t.responsable) ids.add(t.responsable);
  abrirModal(`<h2>Actividad del proyecto</h2><label>Actividad<input id="pry-tarea" value="${esc(t.nombre)}"></label>
    <label>Fecha prevista<input type="date" id="pry-plazo" value="${esc(t.fecha)}"></label>
    <label>Responsable<select id="pry-responsable">${opciones([...ids],t.responsable,{vacio:'Docente', valor:id=>id,texto:nombreParticipanteProyecto})}</select></label>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarTareaProyecto(${i})">Guardar</button></div>`);
}
function guardarTareaProyecto(i) {
  const p = porId(S.proyectos, ui.params.id), lista = p.actividades ||= [];
  const nombre = document.getElementById('pry-tarea').value.trim();
  if (!nombre) return aviso('Escribe la actividad.', 'error');
  const t = {nombre, fecha:document.getElementById('pry-plazo').value, responsable:document.getElementById('pry-responsable').value, hecha: lista[i]?.hecha || false};
  if (i < 0) lista.push(t); else lista[i] = t;
  guardar(); cerrarModal(); render();
}
function editarAvanceProyecto(i = -1) {
  const p = porId(S.proyectos, ui.params.id), a = p.avances[i] || {fecha:hoyISO(), etapa:p.etapa, texto:''};
  abrirModal(`<h2>Avance del proyecto</h2><label>Fecha<input id="pry-fecha" type="date" value="${esc(a.fecha)}"></label>
    <label>Etapa<select id="pry-etapa">${opcionesProyecto(ETAPAS_PROYECTO,a.etapa)}</select></label>
    <label>Actividad realizada, evidencia y próximo paso<textarea id="pry-avance">${esc(a.texto)}</textarea></label>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarAvanceProyecto(${i})">Guardar</button></div>`);
}
function guardarAvanceProyecto(i) {
  const a = {fecha: document.getElementById('pry-fecha').value, etapa: document.getElementById('pry-etapa').value, texto: document.getElementById('pry-avance').value.trim()};
  if (!a.fecha || !a.texto) return aviso('Completa la fecha y el avance.', 'error');
  const p = porId(S.proyectos, ui.params.id);
  if (i < 0) p.avances.push(a); else p.avances[i] = a;
  guardar(); cerrarModal(); render();
}
async function sugerirProyecto(id, boton, evaluar = false) {
  if (sinIA()) return;
  const p = porId(S.proyectos, id);
  const grados = [...new Set(p.alumnos.map((a) => porId(S.grupos, porId(S.alumnos,a)?.grupoId)?.grado).filter(Boolean))];
  if (evaluar && !p.avances.length && !p.actividades?.some((t) => t.hecha) && !p.evaluacion.trim()) return aviso('Registra un avance o una actividad realizada para fundamentar la evaluación.', 'error');
  const contexto = [p.tipo, p.nombre, p.objetivo, p.areaId ? nombreArea(p.areaId) : 'Transversal',
    'Grados: ' + grados.join(', '), evaluar ? [p.criterios, p.evaluacion, ...p.avances.map((a) => a.fecha + ' ' + a.texto),
      ...(p.actividades || []).map((t) => (t.hecha ? 'Realizada: ' : 'Pendiente: ') + t.nombre)].join('\n') : contextoBancoIA(p.areaId, grados, p.objetivo || p.nombre)].join('\n');
  const etiqueta = boton.textContent;
  boton.disabled = true; boton.textContent = 'Generando sugerencia…';
  try {
    const r = await api.sugerirIA({ia:S.config.ia, tarea: evaluar ? 'evaluarProyecto' : 'proyecto', contexto});
    if (!boton.isConnected) return;
    if (!r.ok) return aviso(r.error || 'No se pudo generar la sugerencia.', 'error');
    const campos = evaluar ? ['evaluacion'] : ['plan','criterios'];
    if (campos.some((k) => typeof r.datos?.[k] !== 'string' || !r.datos[k].trim())) return aviso('La respuesta llegó incompleta. Vuelve a intentarlo.', 'error');
    abrirModal(`<h2>Borrador para el proyecto</h2>${campos.map((k) => `<h3>${CAMPOS_PROYECTO.find(([clave]) => clave === k)[1]}</h3><p style="white-space:pre-wrap">${esc(r.datos[k])}</p>`).join('')}
      <div class="botones"><button class="btn" onclick="cerrarModal()">Descartar</button>
      <button class="btn primario" id="pry-incorporar">Añadir al proyecto</button></div>`);
    document.getElementById('pry-incorporar').onclick = () => {
      for (const k of campos) p[k] = [p[k], r.datos[k]].filter(Boolean).join('\n');
      guardar(); cerrarModal(); render();
    };
  } catch (e) { aviso(e.message, 'error'); }
  finally { boton.disabled = false; boton.textContent = etiqueta; }
}
async function informeProyecto(id) {
  const p = porId(S.proyectos,id);
  const filas = [['Tipo',p.tipo],['Etapa',p.etapa],['Inicio',p.inicio],['Fin previsto',p.fin],
    ['Área',p.areaId ? nombreArea(p.areaId) : 'Transversal'],['Participantes',p.alumnos.map(nombreParticipanteProyecto).join(', ')],
    ...CAMPOS_PROYECTO.map(([k,t]) => [t,p[k]]), ...(p.actividades || []).map((t) => [t.nombre, [t.fecha,t.responsable ? nombreParticipanteProyecto(t.responsable) : 'Docente',t.hecha ? 'Realizada' : 'Pendiente'].filter(Boolean).join(' · ')]),
    ...p.avances.map((a) => [a.fecha + ' · ' + a.etapa,a.texto])];
  const r = await api.exportarWordCurricular('tabla',p.nombre,{config:S.config,titulo:p.nombre,subtitulo:'Informe de ' + p.tipo.toLowerCase(),
    columnas:[{t:'Apartado',ancho:30},{t:'Detalle',ancho:70}],filas});
  if (r.ok) aviso('Informe de Word creado','ok'); else if (r.error) aviso(r.error,'error');
}
