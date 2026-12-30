// ================= Planeaciones y banco =================

const TIPOS_PLAN = {
  sesion: 'Por sesión',
  semanal: 'Semanal',
  secuencia: 'Secuencia didáctica / proyecto',
};

// Campos de texto de la planeación que puede redactar la IA
const CAMPOS_TEXTO = [
  { k: 'componentes', t: 'Componentes del área' },
  { k: 'competencias', t: 'Competencias' },
  { k: 'estandares', t: 'Estándares básicos de competencias' },
  { k: 'dba', t: 'Derechos Básicos de Aprendizaje (DBA)' },
  { k: 'evidencias', t: 'Evidencias de aprendizaje' },
  { k: 'objetivo', t: 'Objetivo de aprendizaje' },
  { k: 'pregunta', t: 'Situación / pregunta problematizadora' },
  { k: 'tme', t: 'Métodos, técnicas y estrategias' },
  { k: 'desempenoSaber', t: 'Desempeño – Saber (cognitivo)' },
  { k: 'desempenoHacer', t: 'Desempeño – Hacer (procedimental)' },
  { k: 'desempenoSer', t: 'Desempeño – Ser (actitudinal)' },
  { k: 'recursos', t: 'Recursos' },
  { k: 'evaluacion', t: 'Técnicas e instrumentos de evaluación' },
  { k: 'ajustes', t: 'Ajustes y apoyos (PIAR / inclusión)' },
  { k: 'bibliografia', t: 'Bibliografía y/o cibergrafía' },
];
const CAMPOS_DIVERSIDAD = [
  { k: 'estilos', t: 'Preferencias y estrategias de aprendizaje observadas', ph: 'Evidencias de estrategias útiles, intereses, apoyos; no clasificar en estilos fijos…' },
  { k: 'gustos', t: 'Los gustos', ph: 'Intereses y actividades que motivan al grupo…' },
  { k: 'caracteristicas', t: 'Características del grupo, dificultades y barreras para el aprendizaje y la participación', ph: 'Atención, convivencia, lectura, ritmos, barreras…' },
  { k: 'ajustes', t: 'Ajustes y apoyos', ph: '• Rutinas claras\n• Instrucciones de una en una\n• Apoyos visuales…' },
];

// Identificación y diversidad del aula de una planeación, como contexto para la IA (sin nombres de estudiantes)
function contextoAulaIA(p) {
  const g = porId(S.grupos, p.grupoId);
  const grado = g?.grado || p.gradoOrigen;
  const piar = p.grupoId ? alumnosDe(p.grupoId).filter((a) => a.piar).length : 0;
  const n = p.grupoId ? alumnosDe(p.grupoId).length : 0;
  const ident = [
    `Área: ${p.areaId ? nombreArea(p.areaId) : 'no indicada'}`,
    `Grado: ${grado ? grado + '°' : 'no indicado'} (${nivelDeGrado(grado)}, Colombia)${n ? ` · ${n} estudiantes` : ''}`,
    `Tema: ${p.titulo || 'no indicado'}`,
    p.periodoId && nombrePeriodo(p.periodoId) ? `Período: ${nombrePeriodo(p.periodoId)}` : '',
    p.duracion ? `Duración: ${p.duracion}` : '',
    p.locativos ? `Locativos (espacios disponibles): ${p.locativos}` : '',
    p.recursos ? `Recursos disponibles: ${p.recursos}` : '',
  ].filter(Boolean);
  const div = [
    ...CAMPOS_DIVERSIDAD.filter((c) => (p[c.k] || '').trim()).map((c) => `- ${c.t}: ${p[c.k].trim()}`),
    piar ? '- El grupo requiere apoyos inclusivos; proponer DUA de forma general, sin datos individuales.' : '',
  ].filter(Boolean);
  return `IDENTIFICACIÓN DE LA PLANEACIÓN\n${ident.join('\n')}` + (div.length ? `\nDIVERSIDAD DEL AULA (tenla presente en todo lo que propongas)\n${div.join('\n')}` : '');
}

const MOMENTOS = [
  { k: 'exploracion', t: 'Exploración', ph: 'Saberes previos, motivación, pregunta problematizadora…' },
  { k: 'estructuracion', t: 'Estructuración', ph: 'Explicación, construcción de conceptos, modelación…' },
  { k: 'practica', t: 'Práctica', ph: 'Ejercicios, talleres, trabajo colaborativo…' },
  { k: 'transferencia', t: 'Transferencia', ph: 'Aplicación en nuevos contextos, situaciones reales…' },
  { k: 'valoracion', t: 'Valoración / cierre', ph: 'Socialización, autoevaluación, verificación de aprendizajes…' },
];

function nuevaSesion(fecha = '') {
  const s = { id: uid(), fecha, titulo: '', duracion: 55 };
  MOMENTOS.forEach((m) => { s[m.k] = ''; s[m.k + 'Med'] = ''; });
  return s;
}
// Compatibilidad: ahora el "perfil del grupo" es la plantilla sugerida para el grupo y el área
function aplicarDiversidadGrupo(p) {
  const t = plantillaSugerida(p.grupoId,p.areaId);
  if (!t) return;
  for (const {k} of CAMPOS_DIVERSIDAD) {
    if (!p[k] && t[k]) p[k] = t[k];
  }
}

// ---------- Listado ----------
RENDERS.planeaciones = () => {
  const f = ui.filtroPlan || (ui.filtroPlan = { grupoId: '', areaId: '', periodoId: '', tipo: '', estado: '', texto: '', ...filtrosDocente('filtroPlan') });
  const q = normalizar(f.texto);
  const lista = S.planeaciones.filter((p) =>
    (!f.grupoId || p.grupoId === f.grupoId) && (!f.areaId || p.areaId === f.areaId) && (!f.periodoId || p.periodoId === f.periodoId) &&
    (!f.tipo || p.tipo === f.tipo) && (!f.estado || (p.estado || 'borrador') === f.estado) &&
    (!q || normalizar([p.titulo, p.competencias, p.dba, ...(p.sesiones || []).map((s) => s.titulo)].join(' ')).includes(q))
  ).sort((a, b) => (f.orden === 'asc' ? -1 : 1) * (b.fechaInicio || '').localeCompare(a.fechaInicio || ''));

  return `
  <div class="cabecera"><div><h1>Planeaciones</h1><p class="sub">Planeaciones por sesión, semanales o por secuencia didáctica.</p></div>
    <div class="acciones"><button class="btn" onclick="abrirAdaptativaTiza(ui.filtroPlan.grupoId,ui.filtroPlan.areaId)">Planeación adaptativa</button><button class="btn" onclick="ir('plantillas')">📋 Plantillas (${S.plantillas.length})</button><button class="btn primario" onclick="nuevaPlaneacion()">＋ Nueva planeación</button></div></div>
  <div class="filtros tarjeta">
    <div style="flex:1;min-width:200px"><label>Buscar</label><input value="${esc(f.texto)}" placeholder="Tema, competencia, DBA…" oninput="ui.filtroPlan.texto=this.value;clearTimeout(window._tb);window._tb=setTimeout(()=>{render();reenfocar('.filtros input')},300)"></div>
    <div><label>Grupo</label><select onchange="ui.filtroPlan.grupoId=this.value;render();recordarFiltros('filtroPlan')">${opcionesGrupos(f.grupoId, 'Todos')}</select></div>
    <div><label>Área</label><select onchange="ui.filtroPlan.areaId=this.value;render();recordarFiltros('filtroPlan')">${opcionesAreas(f.areaId, 'Todas')}</select></div>
    <div><label>Periodo</label><select onchange="ui.filtroPlan.periodoId=this.value;render();recordarFiltros('filtroPlan')">${opcionesPeriodos(f.periodoId, 'Todos')}</select></div>
    <div><label>Tipo</label><select onchange="ui.filtroPlan.tipo=this.value;render();recordarFiltros('filtroPlan')"><option value="">Todos</option>${Object.entries(TIPOS_PLAN).map(([k, v]) => `<option value="${k}" ${f.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div><label>Fecha de inicio</label><select onchange="ui.filtroPlan.orden=this.value;render();recordarFiltros('filtroPlan')"><option>Más recientes primero</option><option value="asc" ${f.orden === 'asc' ? 'selected' : ''}>Más antiguas primero</option></select></div>
    <div><label>Estado</label><select onchange="ui.filtroPlan.estado=this.value;render();recordarFiltros('filtroPlan')"><option value="">Todos</option><option value="borrador" ${f.estado === 'borrador' ? 'selected' : ''}>Borrador</option><option value="terminada" ${f.estado === 'terminada' ? 'selected' : ''}>Terminada</option></select></div>
  </div>
  ${lista.length ? `<div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Fecha</th><th>Tema / título</th><th>Tipo</th><th>Grupo</th><th>Área</th><th>Periodo</th><th>Estado</th><th></th></tr></thead><tbody>
  ${lista.map((p) => `<tr data-tiza-contexto="plan" data-tiza-id="${esc(p.id)}">
    <td style="white-space:nowrap">${esc(fechaCorta(p.fechaInicio))}</td>
    <td><a href="#" onclick="editarPlaneacion('${p.id}');return false"><b>${esc(p.titulo || 'Sin título')}</b></a>${p.enBanco ? ' <span title="En el banco">🗂️</span>' : ''}<br><span class="ayuda">${(p.sesiones || []).length} sesión(es)</span></td>
    <td><span class="chip ${p.tipo}">${esc(TIPOS_PLAN[p.tipo])}</span></td>
    <td>${esc(nombreGrupoId(p.grupoId))}</td><td>${esc(nombreArea(p.areaId))}</td><td>${esc(nombrePeriodo(p.periodoId))}</td>
    <td><span class="chip ${p.estado || 'borrador'}">${p.estado === 'terminada' ? 'Terminada' : 'Borrador'}</span></td>
    <td style="white-space:nowrap">
      <button class="icono" title="Editar" onclick="editarPlaneacion('${p.id}')">✏️</button>
      <button class="icono" title="Exportar a Word" onclick="exportarPlanWord('${p.id}')">📄</button>
      <button class="icono" title="Duplicar / usar en otro grupo" onclick="dialogoReutilizar('${p.id}')">📑</button>
      <button class="icono" title="Eliminar" onclick="eliminarPlaneacion('${p.id}')">🗑️</button></td></tr>`).join('')}
  </tbody></table></div>` : `<div class="tarjeta vacio"><div class="grande">📝</div>${S.planeaciones.length ? 'Ninguna planeación coincide con los filtros.' : 'Aún no tienes planeaciones. ¡Crea la primera!'}</div>`}`;
};

function nuevaPlaneacion(fecha) {
  const grupos = [...S.grupos].sort(ordenGrupos);
  abrirModal(`<h2>Nueva planeación</h2>
    <div class="campo"><label>Tipo de planeación</label>
      ${Object.entries(TIPOS_PLAN).map(([k, v], i) => `<label style="font-weight:normal;color:inherit;font-size:14px;margin:6px 0"><input type="radio" name="m-tipo" value="${k}" ${i === 0 ? 'checked' : ''}> <b>${v}</b> – <span class="ayuda">${{ sesion: 'una clase con sus momentos', semanal: 'las clases de una semana', secuencia: 'varias sesiones bajo un mismo propósito o proyecto' }[k]}</span></label>`).join('')}
    </div>
    <div class="rejilla r2">
      <div class="campo"><label>Grupo</label><select id="m-grupo" onchange="actualizarAreasModal()">${opciones(grupos, grupos[0]?.id, { vacio: '(sin grupo)', texto: nombreGrupo })}</select></div>
      <div class="campo"><label>Área</label><select id="m-area" onchange="actualizarPlantillaModal()"></select></div>
      <div class="campo" style="grid-column: span 2"><label>Plantilla</label><select id="m-plantilla" onchange="tipoDesdePlantillaModal()"></select>
        <div class="ayuda" id="m-plantilla-ayuda"></div></div>
      <div class="campo"><label>Fecha de inicio</label><input type="date" id="m-fecha" value="${fecha || hoyISO()}"></div>
      <div class="campo"><label>Tema / título</label><input id="m-titulo" placeholder="Ej.: Números enteros en la recta"></div>
    </div>
    <div class="campo" id="m-otros-grupos"></div>
    ${!S.grupos.length ? '<p class="alerta">Consejo: crea primero tus grupos y áreas en "Grupos y alumnos".</p>' : ''}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="crearPlaneacion()">Crear</button></div>`);
  actualizarAreasModal();
}
function actualizarAreasModal() {
  const g = document.getElementById('m-grupo').value;
  const lista = g && areasDeGrupo(g).length ? areasDeGrupo(g) : S.areas;
  document.getElementById('m-area').innerHTML = opcionesAreas(lista[0]?.id, '(sin área)', lista);
  actualizarPlantillaModal();
}
// Otros grupos que también tienen el área elegida (para crear la misma planeación en todos)
function gruposConArea(areaId, excepto) {
  return [...S.grupos].sort(ordenGrupos).filter((g) => g.id !== excepto && (g.areas || []).some((a) => a.areaId === areaId));
}
function pintarOtrosGruposModal() {
  const cont = document.getElementById('m-otros-grupos');
  if (!cont) return;
  const g = porId(S.grupos, document.getElementById('m-grupo').value), a = document.getElementById('m-area').value;
  const otros = g && a ? gruposConArea(a, g.id) : [];
  cont.innerHTML = otros.length ? `<label>Crear también para (misma planeación, cada grupo con sus fechas del horario)</label><div class="fila">${otros.map((o) =>
    `<label class="chip" style="font-weight:normal;cursor:pointer;font-size:13px;padding:4px 10px"><input type="checkbox" class="m-otro" value="${o.id}" ${+o.grado === +g.grado ? 'checked' : ''}> ${esc(nombreGrupo(o))}</label>`).join('')}</div>` : '';
}
function actualizarPlantillaModal() {
  const g = document.getElementById('m-grupo').value, a = document.getElementById('m-area').value;
  const sug = plantillasPara(g, a);
  const otras = S.plantillas.filter((t) => !sug.includes(t));
  document.getElementById('m-plantilla').innerHTML = `<option value="">Plantilla base de Tiza</option>`
    + (sug.length ? `<optgroup label="Para este grupo">${sug.map((t, i) => `<option value="${t.id}" ${i === 0 ? 'selected' : ''}>${esc(nombrePlantilla(t))} — ${esc(descripcionAlcance(t))}</option>`).join('')}</optgroup>` : '')
    + (otras.length ? `<optgroup label="Otras">${otras.map((t) => `<option value="${t.id}">${esc(nombrePlantilla(t))} — ${esc(descripcionAlcance(t))}</option>`).join('')}</optgroup>` : '');
  document.getElementById('m-plantilla-ayuda').innerHTML = S.plantillas.length ? (sug.length ? 'La planeación usará los campos de la plantilla seleccionada.' : 'No hay plantilla para este grupo o grado.')
    : 'Aún no tienes plantillas. <a href="#" onclick="cerrarModal();ir(\'plantillas\');return false">Crear plantillas</a>';
  tipoDesdePlantillaModal();
  pintarOtrosGruposModal();
}
function tipoDesdePlantillaModal() {
  const t = porId(S.plantillas, document.getElementById('m-plantilla').value) || S.config.plantillaBase;
  if (t?.tipoPlan) { const r = document.querySelector(`input[name=m-tipo][value=${t.tipoPlan}]`); if (r) r.checked = true; }
}
function crearPlaneacion() {
  const tipo = document.querySelector('input[name=m-tipo]:checked').value;
  const fecha = document.getElementById('m-fecha').value || hoyISO();
  const n = tipo === 'secuencia' ? 3 : 1;
  let sesiones;
  // Si hay horario, las sesiones toman las fechas de las próximas clases del grupo y el área
  const grupoSel = document.getElementById('m-grupo').value, areaSel = document.getElementById('m-area').value;
  let fechasHorario = [];
  if (tipo === 'semanal') {
    const lunes = lunesDe(fecha);
    fechasHorario = proximasClases(grupoSel, areaSel, lunes, 10).filter((f) => f <= sumarDias(lunes, 6));
  } else fechasHorario = proximasClases(grupoSel, areaSel, fecha, n);
  if (fechasHorario.length) {
    sesiones = fechasHorario.map((f) => nuevaSesion(f));
  } else if (tipo === 'semanal') {
    sesiones = [nuevaSesion(fecha), nuevaSesion('')];
  } else {
    sesiones = Array.from({ length: n }, (_, i) => nuevaSesion(i === 0 ? fecha : ''));
  }
  const fechaInicio = sesiones[0].fecha || fecha;
  const p = {
    id: uid(), tipo, titulo: document.getElementById('m-titulo').value.trim(),
    grupoId: document.getElementById('m-grupo').value, areaId: document.getElementById('m-area').value,
    periodoId: periodoDeFecha(fechaInicio)?.id || '', fechaInicio, fechaFin: fechasHorario.length ? fechasHorario[fechasHorario.length - 1] : (tipo === 'semanal' ? sumarDias(lunesDe(fecha), 4) : fecha),
    estado: 'borrador', enBanco: false, sesiones, observaciones: '',
    creada: new Date().toISOString(), modificada: new Date().toISOString(),
  };
  CAMPOS_TEXTO.forEach((c) => { p[c.k] = ''; });
  p.criterios = [];
  aplicarPlantilla(p, porId(S.plantillas, document.getElementById('m-plantilla').value) || S.config.plantillaBase);
  const refuerzo=document.getElementById('m-titulo').dataset.refuerzo;
  if (refuerzo) p.refuerzoActividad=refuerzo;
  S.planeaciones.push(p);
  const otros = [...document.querySelectorAll('.m-otro:checked')].map((x) => x.value);
  p.vinculadas = otros.length ? [] : undefined;
  for (const gid of otros) p.vinculadas.push(clonarParaGrupo(p, gid).id);
  guardar(); cerrarModal();
  if (otros.length) aviso(`Se creó la planeación para ${otros.length + 1} grupos. Lo que escribas aquí lo puedes copiar a los demás con "👥 Otros grupos".`, 'ok');
  editarPlaneacion(p.id);
}

function editarPlaneacion(id) { if (!ui.archivo) guardarVersionPlan(id,'Antes de editar'); ir('editor', { id }); }

async function eliminarPlaneacion(id) {
  const p = porId(S.planeaciones, id);
  if (!(await confirmar(`¿Eliminar la planeación "${p.titulo || 'Sin título'}"?`))) return;
  S.planeaciones = S.planeaciones.filter((x) => x.id !== id);
  guardar();
  ir('planeaciones');
}

// ---------- Editor ----------
function campoTexto(p, k, t, ph = '', banco = false, momentoBanco = '') {
  if (p.ocultosFormato?.includes(k)) return '';
  const id = `ta-${p.id}-${k}`;
  return `<div class="campo"><label>${esc(t)}${banco ? botonBanco(id, momentoBanco) : ''}</label><textarea id="${id}" data-campo="${k}" placeholder="${esc(ph)}" oninput="cambiarPlan('${p.id}','${k}',this.value)">${esc(p[k] || '')}</textarea></div>`;
}
function campoLinea(p, k, t, ph = '') {
  if (p.ocultosFormato?.includes(k)) return '';
  return `<div class="campo"><label>${esc(t)}</label><input value="${esc(p[k] || '')}" placeholder="${esc(ph)}" oninput="cambiarPlan('${p.id}','${k}',this.value)"></div>`;
}
function rangoDesempeno(nombre) {
  const d = S.config.desempenos.find((x) => x.nombre === nombre);
  return d ? `${fmtNota(d.hasta)} – ${fmtNota(d.desde)}` : '';
}
const NIVELES_CRITERIO = [['superior', 'Superior'], ['alto', 'Alto'], ['basico', 'Básico'], ['bajo', 'Bajo']];

// Estado de lectura por planeación durante esta sesión de Tiza.
const aperturaSeccionesPlan = new Map();
function encabezadoSeccionPlan(p, clave, titulo, sesion = null) {
  const esSesion = sesion !== null;
  const id = 'plan-' + clave;
  const memoria = p.id + '/' + (esSesion ? 'sesion-' + sesion.id : clave);
  const abierto = aperturaSeccionesPlan.get(memoria) ?? (p.seccionesLibres ? clave === 'libre-' + p.seccionesLibres[0]?.id : clave === 'identificacion');
  const etiqueta = esSesion ? 'b' : 'h2';
  return `<details id="${esc(id)}" class="${esSesion ? 'sesion-caja' : 'tarjeta'} seccion-plan"
    data-memoria="${esc(memoria)}" ${abierto ? 'open' : ''}
    ontoggle="if(this.isConnected) aperturaSeccionesPlan.set(this.dataset.memoria,this.open)">
    <summary><${etiqueta}>${esc(titulo)}</${etiqueta}></summary>`;
}
function irASeccionPlan(id) {
  const destino = document.getElementById(id);
  if (!destino) return;
  for (let panel = destino; panel; panel = panel.parentElement.closest('details.seccion-plan')) {
    panel.open = true;
    aperturaSeccionesPlan.set(panel.dataset.memoria,true);
  }
  destino.querySelector('summary').focus({preventScroll:true});
  destino.scrollIntoView({block:'start'});
}
RENDERS.editor = ({ id }) => {
  const p = porId(S.planeaciones, id);
  if (!p) return '<p>Planeación no encontrada.</p>';
  p.criterios ||= [];
  const areas = p.grupoId && areasDeGrupo(p.grupoId).length ? areasDeGrupo(p.grupoId) : S.areas;
  const piar = p.grupoId ? alumnosDe(p.grupoId).filter((a) => a.piar) : [];
  const nEst = p.grupoId ? alumnosDe(p.grupoId).length : 0;
  const g = porId(S.grupos, p.grupoId);
  const mostrarConsigna = consignaVisible(p);
  const etiquetaSesion = p.tipo === 'semanal' ? 'Clase' : 'Sesión';
  return `
  <div class="cabecera"><div>
    <h1>${esc(p.titulo || 'Planeación sin título')}</h1>
    <p class="sub"><span class="chip ${p.tipo}">${TIPOS_PLAN[p.tipo]}</span> · ${esc(nombreGrupoId(p.grupoId))} · ${esc(nombreArea(p.areaId))} · Se guarda automáticamente</p>
  </div><div class="acciones">
    <button class="btn" onclick="volverDesdeEditor('planeaciones')">← Volver</button>
    <button class="btn" onclick="verVersionesPlan('${p.id}')">Historial</button>
    <button class="btn ia" onclick="dialogoIA('${p.id}')">✨ Sugerir con IA</button>
    <button class="btn" title="Proyectar objetivo, pregunta y consignas para estudiantes" onclick="aula.proy={tipo:'plan',id:'${p.id}',i:0,mostrar:false};abrirAula('${p.grupoId}','${p.areaId}','proyector')">📽️ Proyectar</button>
    <button class="btn" onclick="actividadDesdePlan('${p.id}')">Actividad interactiva</button>
    <button class="btn" title="Guía, sopa de letras, crucigrama… a partir de esta clase" onclick="ui.ficha=nuevaFicha('guia');aplicarPlaneacionFicha('${p.id}');ir('fichas')">🧩 Ficha</button>
    <button class="btn" onclick="dialogoOtrosGrupos('${p.id}')">👥 Otros grupos${p.vinculadas?.length ? ` (${p.vinculadas.length})` : ''}</button>
    <button class="btn" onclick="dialogoReutilizar('${p.id}')">📑 Duplicar</button>
    <button class="btn primario" onclick="exportarPlanWord('${p.id}')">📄 Exportar a Word</button>
  </div></div>
  <div class="fila"><button class="btn pequeno" onclick="dialogoAplicarPlantilla('${p.id}')" title="Llena la identificación y la diversidad del aula desde una plantilla">📋 Aplicar plantilla</button>
      <button class="btn pequeno" onclick="guardarComoPlantilla('${p.id}')" title="Guarda estos datos como plantilla del grupo o grado para próximas planeaciones">💾 Guardar como plantilla</button></div>
  ${panelRutaPlan(p)}
  <nav class="fila plan-atajos" aria-label="Secciones de la planeación">
    ${incluyeSeccionBase(p,'metodologia') && p.sesiones?.length ? `<button class="btn primario" onclick="irASeccionPlan('plan-sesion-${Math.max(0,p.sesiones.findIndex(s => s.fecha === hoyISO()))}')">Ir a la sesión</button>` : ''}
    <select aria-label="Ir a una sección" onchange="if(this.value){irASeccionPlan(this.value);this.selectedIndex=0}">
      <option value="">Ir a una sección…</option>
      ${(p.seccionesLibres || []).map(s => `<option value="plan-libre-${esc(s.id)}">${esc(s.nombre)}</option>`).join('')}
      ${seccionesBaseDisponibles.filter(s => incluyeSeccionBase(p,s.id) && (s.id !== 'pei' || S.config.peiOrientaciones?.trim())).map(s => `<option value="plan-${({metodologia:'metodos',adicionales:'bibliografia'})[s.id] || s.id}">${esc(s.sec)}</option>`).join('')}
      ${incluyeSeccionBase(p,'metodologia') ? (p.sesiones || []).map((s,i) => `<option value="plan-sesion-${i}">${etiquetaSesion} ${i+1}${s.fecha ? ' · '+esc(fechaCorta(s.fecha)) : ''}</option>`).join('') : ''}
    </select>
  </nav>
  ${p.seccionesLibres ? `
    ${p.seccionesLibres.map((s,i) => `${encabezadoSeccionPlan(p,'libre-'+s.id,s.nombre)}
      ${s.campos.map((c,j) => `<div class="campo"><label for="valor-libre-${i}-${j}">${esc(c.nombre)}</label><textarea id="valor-libre-${i}-${j}" oninput="cambiarValorLibre('${p.id}',${i},${j},this.value)">${esc(c.valor)}</textarea></div>`).join('')}
    </details>`).join('')}
    ${permiteEditarFormato(p) ? `<button class="btn" onclick="editarEstructuraLibrePlan('${p.id}')">Personalizar formato</button>` : ''}` : ''}
  ${avisoPendienteEnPlan(p)}
  ${p.refuerzoActividad!=null?`<div class="tarjeta"><label>Aprendizajes por reforzar
    <textarea rows="3" oninput="cambiarPlan('${p.id}','refuerzoActividad',this.value)">${esc(p.refuerzoActividad)}</textarea></label></div>`:''}
  ${(S.pruebas || []).filter(a => a.planeacionId===p.id).map(a=>`<button class="btn pequeno" onclick="abrirActividad('${a.id}')">📋 ${esc(a.titulo||'Actividad vinculada')}</button>`).join('')}
  ${(S.fichas || []).filter(f => f.planeacionId === p.id).map(f => `<button class="btn pequeno" onclick="abrirFicha('${f.id}');ir('fichas')">🧩 ${esc(f.titulo || 'Ficha vinculada')}</button>`).join('')}
  ${incluyeSeccionBase(p,'pei') && S.config.peiOrientaciones?.trim() ? `${encabezadoSeccionPlan(p,'pei','Orientaciones del PEI')}<p style="white-space:pre-wrap">${esc(S.config.peiOrientaciones)}</p></details>` : ''}

  ${incluyeSeccionBase(p,'identificacion') ? `${encabezadoSeccionPlan(p,'identificacion','Identificación')}
    <div class="rejilla r4">
      <div ${p.ocultosFormato?.includes('titulo') ? 'hidden' : ''} class="campo" style="grid-column: span 2"><label>Tema / título</label><input value="${esc(p.titulo)}" oninput="cambiarPlan('${p.id}','titulo',this.value);document.querySelector('main h1').textContent=this.value||'Planeación sin título'"></div>
      <div ${p.ocultosFormato?.includes('tipo') ? 'hidden' : ''} class="campo"><label>Tipo</label><select onchange="cambiarPlan('${p.id}','tipo',this.value);render()">${Object.entries(TIPOS_PLAN).map(([k, v]) => `<option value="${k}" ${p.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div ${p.ocultosFormato?.includes('estado') ? 'hidden' : ''} class="campo"><label>Estado</label><select onchange="cambiarPlan('${p.id}','estado',this.value)"><option value="borrador">Borrador</option><option value="terminada" ${p.estado === 'terminada' ? 'selected' : ''}>Terminada</option></select></div>
      <div ${p.ocultosFormato?.includes('grupoId') ? 'hidden' : ''} class="campo"><label>Grado / grupo</label><select onchange="cambiarPlan('${p.id}','grupoId',this.value);aplicarDiversidadGrupo(porId(S.planeaciones,'${p.id}'));render()">${opcionesGrupos(p.grupoId, '(sin grupo)')}</select>
        <div class="ayuda">${!p.ocultosFormato?.includes('numEstudiantes') && numEstudiantesPlan(p) ? `${numEstudiantesPlan(p)} estudiante(s)` : ''}${p.plantillaId && porId(S.plantillas, p.plantillaId) ? ` · plantilla: ${esc(nombrePlantilla(porId(S.plantillas, p.plantillaId)))}` : ''}</div></div>
      <div ${p.ocultosFormato?.includes('areaId') ? 'hidden' : ''} class="campo"><label>Área / asignatura</label><select onchange="cambiarPlan('${p.id}','areaId',this.value);render()">${opcionesAreas(p.areaId, '(sin área)', areas)}</select></div>
      <div ${p.ocultosFormato?.includes('periodoId') ? 'hidden' : ''} class="campo"><label>Período</label><select onchange="cambiarPlan('${p.id}','periodoId',this.value);render()">${opcionesPeriodos(p.periodoId, '(sin periodo)')}</select></div>
      ${campoLinea(p, 'duracion', 'Duración', 'Ej.: 2 horas académicas')}
      <div ${p.ocultosFormato?.includes('fechaInicio') ? 'hidden' : ''} class="campo"><label>Fecha de inicio</label><input type="date" value="${esc(p.fechaInicio)}" onchange="cambiarPlan('${p.id}','fechaInicio',this.value);if(!porId(S.planeaciones,'${p.id}').periodoId){cambiarPlan('${p.id}','periodoId',periodoDeFecha(this.value)?.id||'');render()}"></div>
      <div ${p.ocultosFormato?.includes('fechaFin') ? 'hidden' : ''} class="campo"><label>Fecha de finalización</label><input type="date" value="${esc(p.fechaFin)}" onchange="cambiarPlan('${p.id}','fechaFin',this.value)"></div>
      ${campoLinea(p, 'locativos', 'Locativos', 'Ej.: Aula de clase y/o sala de cómputo')}
      ${campoLinea(p, 'recursos', 'Recursos', 'Ej.: PC (docente), proyector, tablero, marcadores')}
      <div class="campo"><label><input type="checkbox" ${p.enBanco ? 'checked' : ''} onchange="cambiarPlan('${p.id}','enBanco',this.checked)"> Guardar en el banco</label><div class="ayuda">Para reutilizarla en otros grupos o años.</div></div>
    </div>
    ${editorFormatoClase(p,false,'identificacion')}
  </details>` : ''}

  ${incluyeSeccionBase(p,'diversidad') ? `${encabezadoSeccionPlan(p,'diversidad','Diversidad del aula')}<div class="cabecera">
    </div>
    <div class="rejilla r2">
      ${CAMPOS_DIVERSIDAD.map((c) => campoTexto(p, c.k, c.t, c.ph, c.k === 'ajustes')).join('')}
    </div>
    ${piar.length ? `<div class="alerta info">Estudiantes con PIAR en este grupo: ${piar.map((a) => esc(nombreAlumno(a)) + (a.observaciones ? ` <span class="ayuda">(${esc(a.observaciones)})</span>` : '')).join(', ')}</div>` : ''}
    ${editorFormatoClase(p,false,'diversidad')}
  </details>` : ''}

  ${incluyeSeccionBase(p,'malla') ? tarjetaMallaEnEditor(p) : ''}

  ${incluyeSeccionBase(p,'fundamentacion') ? `${encabezadoSeccionPlan(p,'fundamentacion','Fundamentación')}
    <div class="rejilla r2">
      ${campoTexto(p, 'componentes', 'Componentes', 'Ej.: Naturaleza y evolución de la tecnología; Uso y apropiación…')}
      ${campoTexto(p, 'competencias', 'Competencias', 'Competencias a desarrollar…').replace('</label>', botonReferentes(`ta-${p.id}-competencias`, p.areaId, g?.grado || p.gradoOrigen, 'orientacion') + '</label>')}
      ${campoTexto(p, 'estandares', 'Estándares básicos de competencias', 'Estándar(es) del MEN…').replace('</label>', botonReferentes(`ta-${p.id}-estandares`, p.areaId, g?.grado || p.gradoOrigen) + '</label>')}
      ${campoTexto(p, 'dba', 'Derechos Básicos de Aprendizaje (DBA)', 'Si el área los tiene…').replace('</label>', botonReferentes(`ta-${p.id}-dba`, p.areaId, g?.grado || p.gradoOrigen, 'dba') + '</label>')}
      ${campoTexto(p, 'evidencias', 'Evidencias de aprendizaje', 'Comparo…, Establezco…, Reflexiono…').replace('</label>', botonReferentes(`ta-${p.id}-evidencias`, p.areaId, g?.grado || p.gradoOrigen, 'dba') + '</label>')}
      <div>${campoLinea(p, 'unidad', 'Unidad', 'Ej.: Inventos que ayudan a vivir mejor en la ciudad')}
        ${campoTexto(p, 'objetivo', 'Objetivo de aprendizaje', 'Que el estudiante logre…')}</div>
      ${campoTexto(p, 'pregunta', 'Situación / pregunta problematizadora', '¿…?')}
      ${campoTexto(p, 'tme', 'Métodos, técnicas y estrategias', 'Método rector, técnicas y estrategias que se usarán…', true)}
    </div>
    <h3>Indicadores de desempeño</h3>
    <div class="rejilla r3">
      ${campoTexto(p, 'desempenoSaber', 'Saber (cognitivo)', 'Identifica, reconoce, explica…')}
      ${campoTexto(p, 'desempenoHacer', 'Hacer (procedimental)', 'Resuelve, construye, aplica…')}
      ${campoTexto(p, 'desempenoSer', 'Ser (actitudinal)', 'Participa, respeta, colabora…')}
    </div>
    ${editorFormatoClase(p,false,'fundamentacion')}
  </details>` : ''}

  ${incluyeSeccionBase(p,'evaluacion') ? `${encabezadoSeccionPlan(p,'evaluacion','Evaluación')}<div class="cabecera">
    <button class="btn pequeno primario" onclick="agregarCriterioPlan('${p.id}')">＋ Criterio de evaluación</button></div>
    ${p.criterios.length ? `<div style="overflow-x:auto"><table class="tabla rubrica"><thead><tr><th style="min-width:180px">Criterio de evaluación</th>
      ${NIVELES_CRITERIO.map(([, n]) => `<th style="min-width:150px">${n} (${rangoDesempeno(n)})</th>`).join('')}<th></th></tr></thead><tbody>
      ${p.criterios.map((c, i) => `<tr><td><textarea oninput="cambiarCriterioPlan('${p.id}',${i},'criterio',this.value)">${esc(c.criterio)}</textarea></td>
        ${NIVELES_CRITERIO.map(([k]) => `<td><textarea oninput="cambiarCriterioPlan('${p.id}',${i},'${k}',this.value)">${esc(c[k])}</textarea></td>`).join('')}
        <td><button class="icono" title="Eliminar" onclick="eliminarCriterioPlan('${p.id}',${i})">🗑️</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="ayuda">Agrega los criterios con su descriptor para cada nivel de desempeño (o usa la IA para un borrador).</p>'}
    ${panelRubricasPlan(p)}
    ${campoTexto(p, 'evaluacion', 'Técnicas e instrumentos de evaluación', 'Ej.: Observar la práctica y registrar en una lista de cotejo si cada equipo justificó su resultado.', true, 'valoracion')}
    ${editorFormatoClase(p,false,'evaluacion')}
  </details>` : ''}

  ${incluyeSeccionBase(p,'metodologia') ? `${encabezadoSeccionPlan(p,'metodos',`Acciones metodológicas${p.tipo === 'sesion' ? '' : (p.tipo === 'semanal' ? ' – clases de la semana' : ' – sesiones de la secuencia')}`)}<div class="cabecera">
    <button class="btn pequeno primario" onclick="agregarSesion('${p.id}')">＋ ${etiquetaSesion}</button></div>
    ${(p.sesiones || []).map((s, i) => `
    ${encabezadoSeccionPlan(p,'sesion-'+i,`${etiquetaSesion} ${i + 1}${s.fecha ? ' · ' + fechaLarga(s.fecha) : ''}`,s)}
      <div class="cab">
        <div>${i > 0 ? `<button class="icono" title="Subir" onclick="moverSesion('${p.id}',${i},-1)">⬆️</button>` : ''}${i < p.sesiones.length - 1 ? `<button class="icono" title="Bajar" onclick="moverSesion('${p.id}',${i},1)">⬇️</button>` : ''}
        ${pzBotonSesion(p.id, s.id)}
        <button class="btn pequeno" onclick="actividadDesdePlan('${p.id}','${s.id}')">Actividad interactiva</button>
        <button class="btn pequeno" title="Guía, quiz de salida o rúbrica para esta sesión, con IA" onclick="dialogoMaterialSesion('${p.id}','${s.id}')">✨ Material</button>
        <button class="icono" title="Duplicar sesión" onclick="duplicarSesion('${p.id}',${i})">📑</button>
        ${p.sesiones.length > 1 ? `<button class="icono" title="Eliminar sesión" onclick="eliminarSesion('${p.id}',${i})">🗑️</button>` : ''}</div></div>
      <div class="rejilla" style="grid-template-columns: 2fr 1fr 120px">
        <div class="campo"><label>Título o propósito de la sesión</label><input value="${esc(s.titulo)}" oninput="cambiarSesion('${p.id}',${i},'titulo',this.value)"></div>
        <div class="campo"><label>Fecha</label><input type="date" value="${esc(s.fecha)}" onchange="cambiarSesion('${p.id}',${i},'fecha',this.value);render()"></div>
        <div class="campo"><label>Duración (min)</label><input type="number" min="0" value="${esc(s.duracion)}" oninput="cambiarSesion('${p.id}',${i},'duracion',+this.value)"></div>
      </div>
      <table class="tabla" style="background:transparent"><thead><tr><th style="width:130px">Momento</th><th>Acciones</th><th style="width:32%">Mediaciones (recursos o materiales didácticos)</th></tr></thead><tbody>
        ${MOMENTOS.map((m) => `<tr><td><b>${m.t}</b><br>${botonBanco(`ta-${s.id}-${m.k}`, m.k).replace('margin-left:6px', 'margin:4px 0 0 0')}</td>
          <td><textarea id="ta-${s.id}-${m.k}" placeholder="${esc(m.ph)}" oninput="cambiarSesion('${p.id}',${i},'${m.k}',this.value)">${esc(s[m.k] || '')}</textarea>${mostrarConsigna ? `<label>Consigna para proyectar al estudiante<textarea oninput="cambiarSesion('${p.id}',${i},'${m.k}Alumno',this.value)">${esc(s[m.k + 'Alumno'] || '')}</textarea></label>` : ''}</td>
          <td><textarea placeholder="Recursos, materiales, herramientas…" oninput="cambiarSesion('${p.id}',${i},'${m.k}Med',this.value)">${esc(s[m.k + 'Med'] || '')}</textarea>${mediacionesClase(p,s,m.k)}</td></tr>`).join('')}
      </tbody></table>
    </details>`).join('')}
    ${editorFormatoClase(p,false,'metodologia')}
  </details>` : ''}

  ${incluyeSeccionBase(p,'adicionales') ? `${encabezadoSeccionPlan(p,'bibliografia','Bibliografía y observaciones')}<div class="rejilla r2">
    ${campoTexto(p, 'bibliografia', 'Bibliografía y/o cibergrafía', 'Textos, sitios web, videos…')}
    ${campoTexto(p, 'observaciones', 'Observaciones y reflexiones', '¿Qué funcionó? ¿Qué ajustar la próxima vez?')}
  </div>${editorFormatoClase(p,false,'adicionales')}</details>` : ''}
  <div class="fila" style="justify-content:flex-end"><button class="btn peligro" onclick="eliminarPlaneacion('${p.id}')">🗑️ Eliminar planeación</button></div>`;
};

function guardarDiversidadEnGrupo(planId) {
  const p = porId(S.planeaciones, planId);
  const g = porId(S.grupos, p.grupoId);
  g.diversidad = Object.fromEntries(CAMPOS_DIVERSIDAD.map((c) => [c.k, p[c.k] || '']));
  guardar();
  aviso(`Perfil de diversidad guardado en ${g.nombre}`, 'ok');
}
function agregarCriterioPlan(id) { const p = porId(S.planeaciones, id); p.criterios.push({ criterio: '', superior: '', alto: '', basico: '', bajo: '' }); tocarPlan(p); render(); }
function cambiarCriterioPlan(id, i, k, v) { const p = porId(S.planeaciones, id); p.criterios[i][k] = v; tocarPlan(p); }
function eliminarCriterioPlan(id, i) { const p = porId(S.planeaciones, id); p.criterios.splice(i, 1); tocarPlan(p); render(); }

function tocarPlan(p) { p.modificada = new Date().toISOString(); guardar(); }
function cambiarPlan(id, campo, valor) { const p = porId(S.planeaciones, id); p[campo] = valor; tocarPlan(p);
  const lista=document.getElementById('ruta-lista-plan');
  if(lista && ['objetivo','dba','estandares','competencias','tme','ajustes','evidencias','evaluacion'].includes(campo)) lista.innerHTML=listaPlanRuta(p);
}
function rubricasDelPlan(p) {
  return (p.rubricaIds || []).map(id => porId(S.rubricas,id)).filter(Boolean);
}
function panelRubricasPlan(p) {
  const vinculadas = rubricasDelPlan(p);
  const disponibles = S.rubricas.filter(r => !vinculadas.includes(r));
  return `<h3>Instrumentos de las actividades</h3>
    <p class="ayuda">Para calificar, elige el mismo instrumento al editar la actividad en la planilla de notas.</p>
    <div class="fila"><select aria-label="Vincular rúbrica" title="Vincular rúbrica, escala o lista de cotejo" onchange="if(this.value) vincularRubricaPlan('${p.id}',this.value)">
      ${opciones(disponibles,'',{vacio:'Elegir un instrumento del banco…'})}</select>
      <button class="btn pequeno" onclick="prepararRubricaPlan('${p.id}')">Crear instrumento</button></div>
    ${vinculadas.map(r => `<details><summary>${esc(r.nombre)}</summary>
      <ul>${r.criterios.map(c => `<li>${esc(c.nombre)}</li>`).join('')}</ul>
      <button class="btn pequeno" onclick="prepararRubricaPlan('${p.id}','${r.id}')">Adaptar una copia</button>
      <button class="btn pequeno" onclick="desvincularRubricaPlan('${p.id}','${r.id}')">Desvincular</button></details>`).join('')}`;
}
function vincularRubricaPlan(planId,rubricaId) {
  const p = porId(S.planeaciones,planId);
  if (!(p.rubricaIds ||= []).includes(rubricaId)) p.rubricaIds.push(rubricaId);
  tocarPlan(p); render();
}
function desvincularRubricaPlan(planId,rubricaId) {
  const p = porId(S.planeaciones,planId);
  p.rubricaIds = p.rubricaIds.filter(id => id !== rubricaId);
  tocarPlan(p); render();
}
function prepararRubricaPlan(planId, originalId) {
  const p = porId(S.planeaciones,planId);
  editarRubrica(originalId, r => {
    p.rubricaIds = (p.rubricaIds || []).filter(id => id !== originalId).concat(r.id);
    tocarPlan(p);
  }, !!originalId);
}
function cambiarValorLibre(id,i,j,valor) {
  const p = porId(S.planeaciones,id);
  p.seccionesLibres[i].campos[j].valor = valor;
  tocarPlan(p);
}
function cambiarSesion(id, i, campo, valor) {
  const p = porId(S.planeaciones, id);
  p.sesiones[i][campo] = valor;
  if (campo === 'fecha') {
    const fechas = p.sesiones.map((s) => s.fecha).filter(Boolean).sort();
    if (fechas.length) { p.fechaInicio = fechas[0]; p.fechaFin = fechas[fechas.length - 1]; }
  }
  tocarPlan(p);
}
function agregarSesion(id) {
  const p = porId(S.planeaciones, id);
  const ultima = [...p.sesiones].reverse().find((s) => s.fecha);
  const sig = ultima ? (proximasClases(p.grupoId, p.areaId, sumarDias(ultima.fecha, 1), 1)[0] || sumarDias(ultima.fecha, 1)) : '';
  const s = nuevaSesion(sig);
  s.duracion = p.sesiones[0]?.duracion || 55;
  p.sesiones.push(s);
  tocarPlan(p); render();
  irASeccionPlan('plan-sesion-' + (p.sesiones.length - 1));
}
function duplicarSesion(id, i) {
  const p = porId(S.planeaciones, id);
  p.sesiones.splice(i + 1, 0, { ...structuredClone(p.sesiones[i]), id: uid(), fecha: '' });
  tocarPlan(p); render();
  irASeccionPlan('plan-sesion-' + (i + 1));
}
async function eliminarSesion(id, i) {
  if (!(await confirmar(`¿Eliminar la sesión ${i + 1}?`))) return;
  const p = porId(S.planeaciones, id);
  p.sesiones.splice(i, 1);
  tocarPlan(p); render();
}
function moverSesion(id, i, d) {
  const p = porId(S.planeaciones, id);
  const [s] = p.sesiones.splice(i, 1);
  p.sesiones.splice(i + d, 0, s);
  tocarPlan(p); render();
}

// ---------- Exportar a Word ----------
async function exportarPlanWord(id) {
  const p = porId(S.planeaciones, id);
  const g = porId(S.grupos, p.grupoId);
  const r = await api.exportarWord({
    config: S.config, plan: { ...p, ...Object.fromEntries((p.ocultosFormato || []).map(k => [k,''])) },
    rubricas: rubricasDelPlan(p),
    numEstudiantes: numEstudiantesPlan(p),
    piar: p.grupoId ? alumnosDe(p.grupoId).filter((a) => a.piar).map((a) => nombreAlumno(a) + (a.observaciones ? ` (${a.observaciones})` : '')).join('; ') : '',
    rangos: Object.fromEntries(NIVELES_CRITERIO.map(([k, n]) => [k, `${n} (${rangoDesempeno(n)})`])),
    momentos: MOMENTOS.map((m) => ({ k: m.k, t: m.t })),
    grupoNombre: g ? nombreGrupo(g) : '', areaNombre: p.areaId ? nombreArea(p.areaId) : '',
    periodoNombre: nombrePeriodo(p.periodoId), tipoLabel: TIPOS_PLAN[p.tipo],
    nombreArchivo: `Planeación ${p.areaId ? nombreArea(p.areaId) : ''} ${g ? g.nombre : ''} ${p.fechaInicio || ''} ${p.titulo || ''}`.replace(/\s+/g, ' ').trim().slice(0, 120),
  });
  if (r.ok) aviso('Documento de Word creado', 'ok');
  else if (r.error) aviso('No se pudo exportar: ' + r.error, 'error');
}

// ---------- Varios grupos a la vez ----------
// Crea una copia de la planeación para otro grupo: fechas según el horario de ese grupo y su plantilla de diversidad
function clonarParaGrupo(o, grupoId, { fechas = 'horario', plantilla = true, destino = null } = {}) {
  const c = destino || structuredClone(o);
  if (destino) {
    // Actualiza una copia existente con el contenido de la original, sin tocar grupo, fechas ni diversidad
    const conservar = { id: c.id, grupoId: c.grupoId, fechaInicio: c.fechaInicio, fechaFin: c.fechaFin, periodoId: c.periodoId, estado: c.estado, observaciones: c.observaciones, plantillaId: c.plantillaId };
    const div = Object.fromEntries(CAMPOS_DIVERSIDAD.map((x) => [x.k, c[x.k]]));
    const fechasSes = c.sesiones.map((s) => s.fecha);
    Object.assign(c, structuredClone(o), conservar, div);
    if (!o.seccionesLibres) delete c.seccionesLibres;
    c.sesiones = c.sesiones.map((s, i) => ({ ...s, id: uid(), fecha: fechasSes[i] || '' }));
    delete c.vinculadas; c.origenId = o.id; c.modificada = new Date().toISOString();
    return c;
  }
  c.id = uid(); c.grupoId = grupoId; c.estado = 'borrador'; c.enBanco = false; c.observaciones = ''; c.origenId = o.id;
  delete c.vinculadas;
  const n = c.sesiones.length;
  let nuevas = [];
  if (fechas === 'horario') {
    if (o.tipo === 'semanal') { const l = lunesDe(o.fechaInicio || hoyISO()); nuevas = proximasClases(grupoId, c.areaId, l, 10).filter((f) => f <= sumarDias(l, 6)); }
    else nuevas = proximasClases(grupoId, c.areaId, o.fechaInicio || hoyISO(), n);
  }
  if (nuevas.length) {
    while (c.sesiones.length < nuevas.length) { const s = structuredClone(c.sesiones[c.sesiones.length - 1] || nuevaSesion()); c.sesiones.push(s); }
    c.sesiones = c.sesiones.map((s, i) => ({ ...s, id: uid(), fecha: nuevas[i] || '' }));
    c.fechaInicio = nuevas[0]; c.fechaFin = nuevas[nuevas.length - 1];
  } else c.sesiones = c.sesiones.map((s) => ({ ...s, id: uid() }));
  c.periodoId = periodoDeFecha(c.fechaInicio || hoyISO())?.id || c.periodoId;
  if (plantilla) {
    const t = plantillaSugerida(grupoId, c.areaId);
    if (t && t.id !== o.plantillaId) {
      for (const { k } of CAMPOS_DIVERSIDAD) c[k] = t[k] || '';
    }
  }
  c.creada = c.modificada = new Date().toISOString();
  S.planeaciones.push(c);
  return c;
}
function dialogoOtrosGrupos(id) {
  const p = porId(S.planeaciones, id);
  const g = porId(S.grupos, p.grupoId);
  const vinc = (p.vinculadas || []).map((x) => porId(S.planeaciones, x)).filter(Boolean);
  const yaTiene = new Set(vinc.map((x) => x.grupoId));
  const otros = gruposConArea(p.areaId, p.grupoId).filter((o) => !yaTiene.has(o.id));
  const hayHorario = Object.keys(horario().celdas).length > 0;
  abrirModal(`<h2>👥 Esta planeación en otros grupos</h2>
    ${vinc.length ? `<h3 style="margin-bottom:4px">Copias vinculadas</h3><p class="ayuda" style="margin-top:0">Si cambiaste el contenido aquí, actualiza las copias (conservan su grupo, fechas, diversidad y observaciones).</p>
      <ul class="lista-simple">${vinc.map((v) => `<li><span><b>${esc(nombreGrupoId(v.grupoId))}</b> · ${esc(fechaCorta(v.fechaInicio))}</span><span><button class="btn pequeno" onclick="cerrarModal();editarPlaneacion('${v.id}')">Abrir</button></span></li>`).join('')}</ul>
      <button class="btn" onclick="actualizarVinculadas('${p.id}')">🔄 Actualizar las ${vinc.length} copias con este contenido</button>` : ''}
    ${otros.length ? `<h3 style="margin:16px 0 4px">Crear para otros grupos</h3><p class="ayuda" style="margin-top:0">Grupos que tienen ${esc(nombreArea(p.areaId))}.</p>
      <div class="fila">${otros.map((o) => `<label class="chip" style="font-weight:normal;cursor:pointer;font-size:13px;padding:4px 10px"><input type="checkbox" class="m-otro" value="${o.id}" ${g && +o.grado === +g.grado ? 'checked' : ''}> ${esc(nombreGrupo(o))}</label>`).join('')}</div>
      <div class="campo" style="margin-top:10px"><label style="font-weight:normal;color:inherit"><input type="radio" name="m-fechas" value="horario" ${hayHorario ? 'checked' : 'disabled'}> Fechas según el horario de cada grupo ${hayHorario ? '' : '<span class="ayuda">(registra tu horario para usar esta opción)</span>'}</label>
        <label style="font-weight:normal;color:inherit"><input type="radio" name="m-fechas" value="mismas" ${hayHorario ? '' : 'checked'}> Las mismas fechas de esta planeación</label>
        <label style="font-weight:normal;color:inherit"><input type="checkbox" id="m-plant" checked> Usar la plantilla de diversidad de cada grupo (estilos, gustos, ajustes…)</label></div>
      <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn primario" onclick="crearEnOtrosGrupos('${p.id}')">Crear copias</button></div>`
      : `<p class="ayuda">${vinc.length ? 'No hay más grupos con esta área.' : 'No hay otros grupos con esta área. Asigna el área a tus grupos en "Grupos y alumnos".'}</p><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`}`);
}
function crearEnOtrosGrupos(id) {
  const p = porId(S.planeaciones, id);
  const ids = [...document.querySelectorAll('.m-otro:checked')].map((x) => x.value);
  if (!ids.length) return aviso('Elige al menos un grupo', 'error');
  const fechas = document.querySelector('input[name=m-fechas]:checked')?.value || 'mismas';
  const plantilla = document.getElementById('m-plant').checked;
  p.vinculadas ||= [];
  for (const gid of ids) p.vinculadas.push(clonarParaGrupo(p, gid, { fechas, plantilla }).id);
  guardar(); cerrarModal(); render();
  aviso(`Se crearon ${ids.length} copia(s): ${ids.map(nombreGrupoId).join(', ')}`, 'ok');
}
function actualizarVinculadas(id) {
  const p = porId(S.planeaciones, id);
  const vinc = (p.vinculadas || []).map((x) => porId(S.planeaciones, x)).filter(Boolean);
  vinc.forEach((v) => clonarParaGrupo(p, v.grupoId, { destino: v }));
  guardar(); cerrarModal(); render();
  aviso(`Se actualizaron ${vinc.length} copia(s).`, 'ok');
}

// ---------- Duplicar / reutilizar ----------
function dialogoReutilizar(id) {
  const p = porId(S.planeaciones, id);
  abrirModal(`<h2>Duplicar o reutilizar planeación</h2>
    <p class="ayuda">Se creará una copia de "<b>${esc(p.titulo || 'Sin título')}</b>". Las fechas de las sesiones se desplazan según la nueva fecha de inicio.</p>
    <div class="rejilla r2">
      <div class="campo"><label>Grupo destino</label><select id="m-grupo">${opcionesGrupos(p.grupoId, '(sin grupo)')}</select></div>
      <div class="campo"><label>Área</label><select id="m-area">${opcionesAreas(p.areaId, '(sin área)')}</select></div>
      <div class="campo"><label>Nueva fecha de inicio</label><input type="date" id="m-fecha" value="${esc(p.fechaInicio || hoyISO())}"></div>
      <div class="campo"><label>Periodo</label><select id="m-periodo">${opcionesPeriodos(p.periodoId, '(automático según fecha)')}</select></div>
    </div>
    <div class="campo"><label><input type="checkbox" id="m-limpiar" checked> Quitar las observaciones/reflexión de la copia</label></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="reutilizar('${id}')">Crear copia</button></div>`);
}
function reutilizar(id) {
  const o = porId(S.planeaciones, id);
  const c = structuredClone(o);
  const nuevaFecha = document.getElementById('m-fecha').value || o.fechaInicio || hoyISO();
  const desfase = o.fechaInicio ? difDias(o.fechaInicio, nuevaFecha) : 0;
  c.id = uid();
  c.grupoId = document.getElementById('m-grupo').value;
  c.areaId = document.getElementById('m-area').value;
  c.fechaInicio = nuevaFecha;
  c.fechaFin = o.fechaFin ? sumarDias(o.fechaFin, desfase) : nuevaFecha;
  c.sesiones = c.sesiones.map((s) => ({ ...s, id: uid(), fecha: s.fecha ? sumarDias(s.fecha, desfase) : '' }));
  c.periodoId = document.getElementById('m-periodo').value || periodoDeFecha(nuevaFecha)?.id || '';
  c.estado = 'borrador';
  c.enBanco = false;
  c.origenId = o.id;
  if (document.getElementById('m-limpiar').checked) c.observaciones = '';
  c.creada = c.modificada = new Date().toISOString();
  S.planeaciones.push(c);
  guardar(); cerrarModal();
  aviso('Copia creada', 'ok');
  editarPlaneacion(c.id);
}

// ---------- Banco ----------
RENDERS.banco = () => {
  const f = ui.filtroBanco || (ui.filtroBanco = { areaId: '', grado: '', texto: '', todas: false });
  const q = normalizar(f.texto);
  const lista = S.planeaciones.filter((p) => {
    const g = porId(S.grupos, p.grupoId);
    return (f.todas || p.enBanco) && (!f.areaId || p.areaId === f.areaId) && (!f.grado || String(g ? g.grado : p.gradoOrigen) === f.grado) &&
      (!q || normalizar([p.titulo, p.competencias, p.dba, p.estandares].join(' ')).includes(q));
  }).sort((a, b) => (a.titulo || '').localeCompare(b.titulo || '', 'es'));
  return `
  <div class="cabecera"><div><h1>Banco de planeaciones</h1><p class="sub">Tus planeaciones guardadas para reutilizar en otros grupos o en el siguiente año lectivo.</p></div>
    <div class="acciones"><button class="btn" onclick="dialogoExportarPaquete()">📤 Compartir</button><button class="btn" onclick="importarPaquete()">📥 Importar de un colega</button></div></div>
  <div class="filtros tarjeta">
    <div style="flex:1;min-width:200px"><label>Buscar</label><input value="${esc(f.texto)}" onchange="ui.filtroBanco.texto=this.value;render()" placeholder="Tema, DBA, competencia… (Enter)"></div>
    <div><label>Área</label><select onchange="ui.filtroBanco.areaId=this.value;render()">${opcionesAreas(f.areaId, 'Todas')}</select></div>
    <div><label>Grado</label><select onchange="ui.filtroBanco.grado=this.value;render()"><option value="">Todos</option>${GRADOS.map((n) => `<option value="${n}" ${f.grado === String(n) ? 'selected' : ''}>${n}°</option>`).join('')}</select></div>
    <div><label><input type="checkbox" ${f.todas ? 'checked' : ''} onchange="ui.filtroBanco.todas=this.checked;render()"> Incluir todas mis planeaciones</label></div>
  </div>
  ${lista.length ? `<div class="banco">${lista.map((p) => `
    <div class="tarjeta">
      <div><span class="chip ${p.tipo}">${TIPOS_PLAN[p.tipo]}</span> ${p.enBanco ? '' : '<span class="chip">No está en el banco</span>'}</div>
      <div class="tit">${esc(p.titulo || 'Sin título')}</div>
      <div class="ayuda">${esc(nombreArea(p.areaId))} · ${p.grupoId ? esc(nombreGrupoId(p.grupoId)) : (p.gradoOrigen ? p.gradoOrigen + '°' : 'Sin grupo')} · ${(p.sesiones || []).length} sesión(es)</div>
      <div class="ayuda">${esc((p.competencias || p.dba || '').slice(0, 140))}</div>
      <div class="pie">
        <button class="btn pequeno primario" onclick="dialogoReutilizar('${p.id}')">📑 Usar en otro grupo</button>
        <button class="btn pequeno" onclick="editarPlaneacion('${p.id}')">Ver</button>
        <button class="btn pequeno" onclick="exportarPlanWord('${p.id}')">📄 Word</button>
        ${p.enBanco ? `<button class="btn pequeno" onclick="cambiarPlan('${p.id}','enBanco',false);render()">Quitar del banco</button>` : `<button class="btn pequeno" onclick="cambiarPlan('${p.id}','enBanco',true);render()">Agregar al banco</button>`}
      </div>
    </div>`).join('')}</div>` : `<div class="tarjeta vacio"><div class="grande">🗂️</div>El banco está vacío. En el editor de una planeación marca <b>"Guardar en el banco"</b>.</div>`}`;
};

// ---------- IA ----------
function dialogoIA(id) {
  const p = porId(S.planeaciones, id);
  if (sinIA()) return;
  const sesionesVacias = p.sesiones.every((s) => MOMENTOS.every((m) => !s[m.k]));
  abrirModal(`<h2>✨ Generar borrador con IA</h2><p class="ayuda" style="margin-top:-6px">Proveedor: ${esc(nombreIA())}</p>
    <p class="ayuda">La IA usará el tema, área, grado y lo que ya hayas escrito. Revisa y ajusta siempre las sugerencias: tú eres quien conoce a tus estudiantes.</p>
    ${!p.titulo ? '<p class="alerta">Escribe primero el <b>tema / título</b> para obtener mejores sugerencias.</p>' : ''}
    <div class="campo"><label>Campos a generar</label>
      ${CAMPOS_TEXTO.map((c) => `<label style="font-weight:normal;color:inherit;font-size:14px"><input type="checkbox" class="m-ia" value="${c.k}" ${!p[c.k] ? 'checked' : ''}> ${c.t}${p[c.k] ? ' <span class="ayuda">(ya tiene contenido)</span>' : ''}</label>`).join('')}
      <label style="font-weight:normal;color:inherit;font-size:14px"><input type="checkbox" id="m-ia-crit" ${!(p.criterios || []).length ? 'checked' : ''}> Criterios de evaluación por niveles (Superior, Alto, Básico, Bajo)</label>
      <label style="font-weight:normal;color:inherit;font-size:14px"><input type="checkbox" id="m-ia-ses" ${sesionesVacias ? 'checked' : ''}> Momentos de las ${p.sesiones.length} sesión(es)</label>
    </div>
    ${incluyeSeccionBase(p,'pei') && S.config.peiOrientaciones?.trim() ? `<div class="campo"><label><input type="checkbox" id="m-ia-pei"> Incluir las orientaciones del PEI en esta solicitud a ${esc(nombreIA())}</label><details><summary>Ver texto que se incluirá</summary><p style="white-space:pre-wrap">${esc(S.config.peiOrientaciones)}</p></details></div>` : ''}
    <div class="campo"><label>Indicaciones adicionales (opcional)</label><textarea id="m-ia-extra" placeholder="Ej.: grupo numeroso, sin sala de sistemas, enfocar en trabajo cooperativo, contexto rural…"></textarea></div>
    <div class="campo"><label><input type="checkbox" id="m-ia-reemplazar"> Reemplazar el contenido existente (si no, solo se llenan campos vacíos)</label></div>
    <div id="m-ia-error"></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn ia" id="m-ia-btn" onclick="ejecutarIA('${id}')">✨ Generar</button></div>`);
}

async function ejecutarIA(id) {
  const p = porId(S.planeaciones, id);
  const campos = [...document.querySelectorAll('.m-ia:checked')].map((c) => c.value);
  const conSesiones = document.getElementById('m-ia-ses').checked;
  if (document.getElementById('m-ia-crit').checked) campos.push('criterios');
  const reemplazar = document.getElementById('m-ia-reemplazar').checked;
  if (!campos.length && !conSesiones) return aviso('Selecciona al menos un campo', 'error');
  const g = porId(S.grupos, p.grupoId);
  const contexto = [
    contextoAulaIA(p),
    p.refuerzoActividad ? 'Aprendizajes por reforzar según la evaluación anterior: '+p.refuerzoActividad : '',
    ...(p.seccionesLibres || []).flatMap(s => s.campos.filter(c => c.valor).map(c => s.nombre + ' · ' + c.nombre + ': ' + c.valor)),
    ...(p.camposPropios || []).filter(c => c.valor).map(c => c.nombre + ': ' + c.valor),
    contextoBancoIA(p.areaId, g?.grado || p.gradoOrigen, [p.titulo, p.objetivo, ...p.sesiones.map((s) => s.titulo)].join(' ')),
    document.getElementById('m-ia-pei')?.checked ? 'Orientaciones del PEI de la institución: ' + S.config.peiOrientaciones : '',
    `Tipo de planeación: ${TIPOS_PLAN[p.tipo]} con ${p.sesiones.length} sesión(es) de ${p.sesiones[0]?.duracion || 55} minutos`,
    p.sesiones.some((s) => s.titulo) ? `Títulos de sesiones: ${p.sesiones.map((s, i) => `${i + 1}) ${s.titulo || '-'}`).join('; ')}` : '',
    ...CAMPOS_TEXTO.filter((c) => p[c.k] && !campos.includes(c.k)).map((c) => `${c.t} (ya definido): ${p[c.k]}`),
    campos.some((k) => ['estandares', 'dba', 'competencias', 'evidencias'].includes(k)) && textoReferentes(areaReferenteDe(p.areaId), bandaDeGrado(g?.grado || p.gradoOrigen)) ? `Referentes oficiales del MEN para este grado (en "estandares", "dba", "competencias" y "evidencias" copia textualmente solo los pertinentes al tema; no inventes referentes):\n${textoReferentes(areaReferenteDe(p.areaId), bandaDeGrado(g?.grado || p.gradoOrigen))}` : '',
    document.getElementById('m-ia-extra').value.trim() ? `Indicaciones del docente: ${document.getElementById('m-ia-extra').value.trim()}` : '',
  ].filter(Boolean).join('\n');

  const btn = document.getElementById('m-ia-btn');
  btn.disabled = true;
  btn.innerHTML = '<span class="cargando"></span> Generando…';
  const r = await api.sugerirIA({ ia: S.config.ia, contexto, campos, numSesiones: conSesiones ? p.sesiones.length : 0 });
  if (!document.getElementById('m-ia-btn')) return; // el modal se cerró
  if (!r.ok) {
    btn.disabled = false; btn.textContent = '✨ Reintentar';
    document.getElementById('m-ia-error').innerHTML = `<div class="alerta error">${esc(r.error)}</div>`;
    return;
  }
  const d = r.datos;
  let n = 0;
  if (campos.includes('criterios') && Array.isArray(d.criterios) && (reemplazar || !(p.criterios || []).length)) {
    p.criterios = d.criterios.filter((c) => c && c.criterio).map((c) => ({ criterio: String(c.criterio), superior: String(c.superior || ''), alto: String(c.alto || ''), basico: String(c.basico || ''), bajo: String(c.bajo || '') }));
    n++;
  }
  for (const k of campos) {
    if (typeof d[k] === 'string' && d[k].trim() && (reemplazar || !p[k])) { p[k] = d[k].trim(); n++; }
  }
  if (conSesiones && Array.isArray(d.sesiones)) {
    d.sesiones.forEach((sd, i) => {
      const s = p.sesiones[i];
      if (!s || !sd) return;
      if (sd.titulo && (reemplazar || !s.titulo)) s.titulo = String(sd.titulo);
      for (const m of MOMENTOS) {
        if (sd[m.k] && (reemplazar || !s[m.k])) { s[m.k] = String(sd[m.k]).trim(); n++; }
        if (sd[m.k + 'Med'] && (reemplazar || !s[m.k + 'Med'])) s[m.k + 'Med'] = String(sd[m.k + 'Med']).trim();
      }
    });
  }
  tocarPlan(p); cerrarModal(); render();
  aviso(`La IA completó ${n} campo(s). Revísalos y ajústalos a tu grupo.`, 'ok');
}

function mediacionesClase(p,s,momento) {
  const args = `'${p.id}','${s.id}','${momento}'`;
  return `<div class="fila"><button class="btn pequeno" onclick="adjuntarClase(${args})">Adjuntar archivo</button>
    <button class="btn pequeno" onclick="vinculoClase(${args})">Añadir vínculo</button><button class="btn pequeno" onclick="verBibliotecaDocente(${args})">Biblioteca</button></div>
    ${(s.adjuntos?.[momento] || []).map((r,i) => `<div><button class="btn pequeno" onclick="abrirAdjuntoClase(${args},${i})">${esc(r.nombre)}</button>
      <button class="icono" title="Desvincular recurso" onclick="quitarAdjuntoClase(${args},${i})">✕</button></div>`).join('')}`;
}
function recursosMomento(id,sid,k) {
  const s = porId(porId(S.planeaciones,id).sesiones,sid);
  return ((s.adjuntos ||= {})[k] ||= []);
}
async function adjuntarClase(id,sid,k) {
  const p = porId(S.planeaciones,id);
  try {
    const r = await api.adjuntarRecursoClase({grado:porId(S.grupos,p.grupoId)?.grado || p.gradoOrigen,periodo:S.config.periodos.findIndex(x => x.id === p.periodoId)+1});
    if (r) { recursosMomento(id,sid,k).push(r); guardar(); render(); }
  } catch (e) { aviso('No se pudo copiar el archivo: ' + e.message,'error'); }
}
function vinculoClase(id,sid,k) {
  abrirModal(`<h2>Vínculo para la clase</h2><label>Nombre (opcional)<input id="recurso-nombre"></label><label>Dirección web<input type="url" id="recurso-url" placeholder="https://"></label>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" id="recurso-agregar">Agregar</button></div>`);
  document.getElementById('recurso-agregar').onclick = () => {
    let url; try { url = new URL(document.getElementById('recurso-url').value); } catch {}
    if (!url || !['http:','https:'].includes(url.protocol)) return aviso('Escribe una dirección http o https válida.','error');
    recursosMomento(id,sid,k).push({url:url.href,nombre:document.getElementById('recurso-nombre').value.trim() || url.href});
    guardar(); cerrarModal(); render();
  };
}
async function abrirAdjuntoClase(id,sid,k,i) {
  try { await api.abrirRecursoClase(recursosMomento(id,sid,k)[i]); } catch { aviso('No se pudo abrir el recurso. Comprueba el vínculo o vuelve a adjuntar el archivo.','error'); }
}
function quitarAdjuntoClase(id,sid,k,i) { recursosMomento(id,sid,k).splice(i,1); guardar(); render(); }
