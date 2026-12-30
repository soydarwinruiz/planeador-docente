// Una evidencia describe un aprendizaje observado. Nunca escribe en la planilla.
const FASES_RUTA = {diagnostica:'Diagnóstica', formativa:'Formativa', sumativa:'Sumativa'};
const NIVELES_RUTA = {apoyo:'Requiere apoyo', proceso:'En proceso', logrado:'Logrado'};

function contextoRuta({grupoId,areaId,periodoId}) { return {grupoId,areaId,periodoId}; }
function coincideRuta(c,x) {
  return x.grupoId===c.grupoId && x.areaId===c.areaId && x.periodoId===c.periodoId;
}
function validoRuta(c) {
  return porId(S.grupos,c.grupoId) && porId(areasDeGrupo(c.grupoId),c.areaId) && porId(S.config.periodos,c.periodoId);
}
function editableRuta(c) {
  return (!ui.archivo || ui.archivo.guardandoActual) && validoRuta(c) && !periodoCerradoDocente(c.periodoId);
}
function registrosRuta(c,alumnoId) {
  return (S.evidenciasAula||[]).filter(x=>coincideRuta(c,x) && (!alumnoId || x.alumnoId===alumnoId))
    .reverse().sort((a,b)=>b.fecha.localeCompare(a.fecha));
}
function registrarEvidenciaRuta(d,origen='pc',previa=null) {
  if(previa && (!S.evidenciasAula?.includes(previa)||!coincideRuta(d,previa)||d.alumnoId!==previa.alumnoId))
    return 'La evidencia cambió. Abre la ficha de nuevo.';
  if(!editableRuta(d)) return 'Revisa el grupo, el área y el periodo abierto.';
  if(!porId(alumnosDe(d.grupoId),d.alumnoId)) return 'El estudiante no está activo en este grupo.';
  const per=porId(S.config.periodos,d.periodoId);
  if(typeof d.fecha!=='string' || !fechaValidaDocente(d.fecha) || d.fecha<per.inicio || d.fecha>per.fin)
    return 'Elige una fecha válida dentro del periodo.';
  if(typeof d.fase!=='string' || !Object.hasOwn(FASES_RUTA,d.fase) || typeof d.nivel!=='string' || !Object.hasOwn(NIVELES_RUTA,d.nivel))
    return 'Selecciona el momento y el nivel de logro.';
  const texto=typeof d.texto==='string'?d.texto.trim():'', siguiente=typeof d.siguiente==='string'?d.siguiente.trim():'';
  if(!texto || texto.length>1200 || siguiente.length>600) return 'Revisa la observación y la longitud de los textos.';
  const comp=porId(competenciasEnContextoDocente(d),d.competenciaId);
  const act=actividadesCompetenciaDocente(d).find(({a})=>a.id===d.actividadId)?.a;
  if((d.competenciaId&&!comp)||(d.actividadId&&!act)) return 'La competencia o actividad ya no pertenece a esta clase.';
  const duo=typeof d.dua==='string'?d.dua.split('|'):[];
  const planDua=duo[0]&&porId(S.planeaciones,duo[0]);
  const ajuste=planDua&&!planDua.enBanco&&coincideRuta(d,planDua)&&porId(planDua.apoyosDua||[],duo[1]);
  if((d.dua||d.impacto)&&(!ajuste||typeof d.impacto!=='string'||!Object.hasOwn(IMPACTO_TIZA,d.impacto)))return 'Selecciona el ajuste y su resultado juntos.';
  const foto=previa?.foto||(origen==='celular'?d.foto:'');
  if(foto&&(typeof foto!=='string'||foto.length>260000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(foto)))return 'La imagen debe ser JPEG y caber en el límite de la evidencia.';
  const registro={
    ...(foto?{foto}:{}),
    errorFrecuente:typeof d.etiqueta==='string'?d.etiqueta.trim().slice(0,90):'',
    ...(ajuste?{planDuaId:planDua.id,ajusteDuaId:ajuste.id,barreraDua:ajuste.barrera,impactoDua:d.impacto}:{}),
    ...contextoRuta(d),id:previa?.id||uid(),alumnoId:d.alumnoId,fecha:d.fecha,fase:d.fase,nivel:d.nivel,texto,siguiente,origen:previa?.origen||origen,
    competenciaId:comp?.id||'',competencia:comp?.nombre||'',actividadId:act?.id||'',actividad:act?.nombre||''
  };
  if(previa) {
    registro.modificada=new Date().toISOString();
    S.evidenciasAula[S.evidenciasAula.indexOf(previa)]=registro;
  } else (S.evidenciasAula||=[]).push(registro);
  return '';
}
function abrirIntegralRuta(c) {
  if(!validoRuta(c)) return aviso('Selecciona grupo, área y periodo.','error');
  ui.cal={...contextoRuta(c),pestana:'integral',estudianteRuta:c.alumnoId||''};
  ir('calificaciones');
}
function abrirFichaRuta(id) {
  const c=ui.cal;
  if(!validoRuta(c)||!porId(alumnosDe(c.grupoId),id)) return;
  ui.seg={...contextoRuta(c),alumnoId:id};
  ir('seguimiento');
}
function opcionesRuta(mapa,actual) {
  return Object.entries(mapa).map(([v,t])=>`<option value="${v}" ${v===actual?'selected':''}>${esc(t)}</option>`).join('');
}
let borradorRuta;
function editarEvidenciaRuta(id) {
  const x=porId(S.evidenciasAula||[],id);
  if(!x||ui.archivo||!coincideRuta(ui.cal,x)||!editableRuta(x)) return;
  dialogoEvidenciaRuta(x,x.alumnoId,x);
}
function dialogoEvidenciaRuta(c,alumnoId,previa=null) {
  if(!editableRuta(c)) return;
  const per=porId(S.config.periodos,c.periodoId), hoy=hoyISO();
  const fecha=previa?.fecha||(hoy>=per.inicio && hoy<=per.fin?hoy:'');
  borradorRuta={estado:S,contexto:contextoRuta(c),previa};
  abrirModal(`<h2>${previa?'Editar':'Nueva'} evidencia</h2><p>${esc(nombreGrupoId(c.grupoId))} · ${esc(nombreArea(c.areaId))} · ${esc(per.nombre)}</p>
    <form onsubmit="event.preventDefault();guardarEvidenciaRuta()">
    <div class="ruta-grid">
      <label>Estudiante<select required id="ruta-al" ${previa?'disabled':''}>${opciones(alumnosDe(c.grupoId),alumnoId,{vacio:'Selecciona…',texto:nombreAlumno})}</select></label>
      <label>Fecha del trabajo<input required type="date" id="ruta-fecha" value="${fecha}" min="${esc(per.inicio)}" max="${esc(per.fin)}"></label>
      <label>Momento<select id="ruta-fase">${opcionesRuta(FASES_RUTA,previa?.fase||'formativa')}</select></label>
      <label>Resultado<select required id="ruta-nivel"><option value="">Selecciona…</option>${opcionesRuta(NIVELES_RUTA,previa?.nivel)}</select></label>
      <label>Competencia<select id="ruta-comp">${opciones(competenciasEnContextoDocente(c),previa?.competenciaId,{vacio:'General'})}</select></label>
      <label>Actividad<select id="ruta-act">${opciones(actividadesCompetenciaDocente(c).map(x=>x.a),previa?.actividadId,{vacio:'Sin actividad'})}</select></label>
    </div>
    <label>¿Qué demostró el estudiante?<textarea id="ruta-texto" required maxlength="1200" rows="3">${esc(previa?.texto)}</textarea></label>
    <label>Error observado (opcional)<input id="ruta-etiqueta" list="ruta-errores" maxlength="90" placeholder="Ej. Confunde numerador y denominador" value="${esc(previa?.errorFrecuente)}"></label>
    <datalist id="ruta-errores">${[...new Set(registrosRuta(c).map(x=>x.errorFrecuente).filter(Boolean))].map(e=>`<option value="${esc(e)}"></option>`).join('')}</datalist>
    <div class="ruta-grid"><label>Ajuste de la planeación<select id="ruta-dua">${opcionesDuaTiza(c,previa?.planDuaId+'|'+previa?.ajusteDuaId)}</select></label>
    <label>Resultado del ajuste<select id="ruta-impacto"><option value="">Sin valorar</option>${opcionesRuta(IMPACTO_TIZA,previa?.impactoDua)}</select></label></div>
    <label>Próximo paso acordado<textarea id="ruta-paso" maxlength="600" rows="2">${esc(previa?.siguiente)}</textarea></label>
    <p class="ayuda">Quedará en la ficha. No modifica la nota. El texto puede incluirse en el PDF individual.</p>
    <div class="botones"><button type="button" class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario">Guardar evidencia</button></div></form>`,{ancho:true,alCerrar:()=>{borradorRuta=null;}});
}
function guardarEvidenciaRuta() {
  if(borradorRuta?.estado!==S||ui.archivo) return aviso('Vuelve a abrir el registro en el año actual.','error');
  const valor=k=>document.getElementById('ruta-'+k).value;
  const error=registrarEvidenciaRuta({...borradorRuta.contexto,alumnoId:valor('al'),fecha:valor('fecha'),fase:valor('fase'),
    etiqueta:valor('etiqueta'),dua:valor('dua'),impacto:valor('impacto'),nivel:valor('nivel'),competenciaId:valor('comp'),actividadId:valor('act'),texto:valor('texto'),siguiente:valor('paso')},'pc',borradorRuta.previa);
  if(error) return aviso(error,'error');
  borradorRuta=null;
  if(ui.vista==='calificaciones') { ui.cal.estudianteRuta=valor('al'); ui.cal.faseRuta=''; }
  guardar(); cerrarModal(); render(); aviso('Evidencia guardada','ok');
}
async function eliminarEvidenciaRuta(id) {
  const x=porId(S.evidenciasAula||[],id);
  if(!x||!editableRuta(x)||!await confirmar('¿Eliminar esta evidencia de la ficha? La nota seguirá igual.')) return;
  if(!S.evidenciasAula?.includes(x)||!editableRuta(x)) { cancelarPapelera(); return; }
  S.evidenciasAula.splice(S.evidenciasAula.indexOf(x),1);
  guardar(); render();
}
function textoEvidenciaRuta(x) {
  return `<b>${esc(x.fecha)} · ${esc(FASES_RUTA[x.fase])} · ${esc(NIVELES_RUTA[x.nivel])}</b>
    <div>${esc([x.competencia,x.actividad].filter(Boolean).join(' · '))}</div><div class="ruta-texto">${esc(x.texto)}</div>
    ${x.siguiente?`<div class="ruta-texto"><strong>Próximo paso</strong> · ${esc(x.siguiente)}</div>`:''}`;
}
function detallePrivadoTiza(x){
  return `${x.errorFrecuente?`<p>Error observado · ${esc(x.errorFrecuente)}</p>`:''}
    ${x.impactoDua?`<p>${esc(x.barreraDua)} · ${esc(IMPACTO_TIZA[x.impactoDua])}</p>`:''}
    ${x.foto?.startsWith('data:image/jpeg;base64,')?`<details><summary>Ver trabajo adjunto</summary><img alt="Trabajo del estudiante" loading="lazy" style="max-width:100%" src="${esc(x.foto)}"></details>`:''}`;
}
function vistaIntegralRuta(c) {
  if(!validoRuta(c)) return '<p class="tarjeta">Elige un grupo con área y periodo para registrar evidencias.</p>';
  const alumnos=alumnosDe(c.grupoId), porAlumno=new Map(alumnos.map(a=>[a.id,a]));
  if(!porAlumno.has(c.estudianteRuta)) c.estudianteRuta='';
  const todos=registrosRuta(c).filter(x=>porAlumno.has(x.alumnoId));
  const vistos=new Set(todos.map(x=>x.alumnoId));
  const lista=todos.filter(x=>(!c.estudianteRuta||x.alumnoId===c.estudianteRuta)&&(!c.faseRuta||x.fase===c.faseRuta));
  const planes=S.planeaciones.filter(p=>!p.enBanco&&coincideRuta(c,p));
  return `<section class="tarjeta ruta">
    <div class="ruta-fila"><div><h2>Evaluación integral</h2>
    <div>${vistos.size} de ${alumnos.length} estudiantes con evidencia cualitativa en el periodo</div></div>
    ${editableRuta(c)?`<button class="btn primario" onclick="dialogoEvidenciaRuta(ui.cal,ui.cal.estudianteRuta)" ${alumnos.length?'':'disabled'}>+ Nueva evidencia</button>`:'<strong>Solo lectura</strong>'}</div>
    <div class="ruta-grid">
      <label>Estudiante<select onchange="ui.cal.estudianteRuta=this.value;render()">${opciones(alumnos,c.estudianteRuta,{texto:nombreAlumno,vacio:'Todo el grupo'})}</select></label>
      <label>Momento<select onchange="ui.cal.faseRuta=this.value;render()"><option value="">Todos</option>${opcionesRuta(FASES_RUTA,c.faseRuta)}</select></label>
    </div>
    <div class="fila">
    ${vistaVisible('seguimiento')&&c.estudianteRuta?'<button class="btn" onclick="abrirFichaRuta(ui.cal.estudianteRuta)">Ficha integral</button>':''}
    ${vistaVisible('planeaciones')&&planes.length?`<select style="width:auto;max-width:100%" aria-label="Abrir planeación" onchange="if(this.value)editarPlaneacion(this.value)">${opciones(planes,'',{vacio:'Abrir planeación…',texto:p=>p.titulo||'Sin título'})}</select>`:''}
    <button class="btn" onclick="ui.cal.pestana='rubricas';render()">Rúbricas e instrumentos</button></div>
    ${vistos.size<alumnos.length?`<details><summary>Sin evidencia cualitativa (${alumnos.length-vistos.size})</summary>${alumnos.filter(a=>!vistos.has(a.id)).map(a=>esc(nombreAlumno(a))).join(' · ')}</details>`:''}
    <h3>Registros (${lista.length})</h3>
    ${lista.map(x=>`<article class="ruta-item"><div class="ruta-fila"><strong>${esc(nombreAlumno(porAlumno.get(x.alumnoId)))}</strong>
    <div>${vistaVisible('seguimiento')?`<button class="btn pequeno" data-id="${esc(x.alumnoId)}" onclick="abrirFichaRuta(this.dataset.id)">Ficha</button>`:''}
    ${editableRuta(c)?`<button class="btn pequeno" data-id="${esc(x.id)}" onclick="editarEvidenciaRuta(this.dataset.id)">Editar</button> <button class="btn pequeno" data-id="${esc(x.id)}" onclick="eliminarEvidenciaRuta(this.dataset.id)">Eliminar</button>`:''}</div></div>${textoEvidenciaRuta(x)}${detallePrivadoTiza(x)}</article>`).join('')||'<p>Sin registros para esta selección. Las observaciones no cambian las notas.</p>'}
  </section>`;
}

// Comparamos la misma área entre periodos y exigimos alguna nota real en ambos.
function anteriorRuta(id) {
  const orden=[...S.config.periodos].sort((x,y)=>String(x.inicio).localeCompare(String(y.inicio)));
  return orden[orden.findIndex(p=>p.id===id)-1];
}
function notaObservadaRuta(pl,id) {
  if(!pl?.criterios.some(cr=>cr.actividades.some(a=>Number.isFinite(nota(a.id,id))))) return null;
  const n=notaFinal(pl,id);
  return Number.isFinite(n)?redondear(n):null;
}
function focosRuta(c,filas,areas) {
  const previo=anteriorRuta(c.periodoId), hoy=hoyISO();
  const pares=areas.map(ar=>({ar,actual:buscarPlanilla(c.grupoId,ar.id,c.periodoId),
    antes:previo&&buscarPlanilla(c.grupoId,ar.id,previo.id)}));
  const focos=new Map(filas.map(f=>[f.a.id,{al:f.a,razones:[],areaId:''}]));
  function anotar(id,areaId,texto) {
    const f=focos.get(id);
    if(f) { f.areaId||=areaId; f.razones.push(texto); }
  }
  for(const {ar,actual,antes} of pares) {
    const ambito={grupoId:c.grupoId,areaId:ar.id,periodoId:c.periodoId};
    const vistos=new Set();
    for(const r of registrosRuta(ambito)) {
      const clave=JSON.stringify([r.alumnoId,r.competenciaId,r.competenciaId?'':r.actividadId]);
      if(vistos.has(clave)) continue;
      vistos.add(clave);
      if(r.nivel==='apoyo') anotar(r.alumnoId,ar.id,ar.nombre+' · apoyo en '+(r.competencia||r.actividad||'la última observación'));
    }
    for(const {a} of filas) {
      const n=notaObservadaRuta(actual,a.id);
      if(n==null) continue;
      if(enBajo(n)) anotar(a.id,ar.id,ar.nombre+' · '+fmtNota(n)+' por debajo de '+fmtNota(+S.config.notaAprobacion));
      const ant=notaObservadaRuta(antes,a.id);
      if(ant!=null && ant>n) anotar(a.id,ar.id,ar.nombre+' · bajó de '+fmtNota(ant)+' a '+fmtNota(n));
    }
    for(const p of S.planesApoyo||[]) if(coincideRuta(ambito,p)&&p.estado==='pendiente'&&p.fechaEntrega&&p.fechaEntrega<hoy)
      anotar(p.alumnoId,ar.id,ar.nombre+' · apoyo vencido el '+p.fechaEntrega);
  }
  for(const f of filas) if(f.asis?.pct<80) anotar(f.a.id,'','Asistencia del '+f.asis.pct+'% en '+f.asis.total+' registros');
  return [...focos.values()].filter(f=>f.razones.length).sort((a,b)=>b.razones.length-a.razones.length);
}
function panelSeguimientoRuta(c,filas,areas) {
  if(!filas.length) return '';
  const focos=focosRuta(c,filas,areas);
  return `<section class="tarjeta ruta">
    <div class="ruta-fila"><h2>Seguimiento prioritario (${focos.length})</h2>
    ${focos.length?'<input type="search" aria-label="Filtrar alertas" placeholder="Buscar estudiante o motivo" oninput="filtrarFocosRuta(this)">':''}</div>
    <p class="ayuda">Se revisan la última evidencia por competencia, los apoyos vencidos, la asistencia inferior al 80 % y las notas del área frente al mínimo y al periodo anterior. Abre la ficha para decidir el siguiente paso.</p>
    <div class="ruta-lista">${focos.map(f=>`<div class="ruta-fila ruta-item"><div><b>${esc(nombreAlumno(f.al))}</b><div>${esc(f.razones.join(' • '))}</div></div>
      <button class="btn pequeno" data-id="${esc(f.al.id)}" data-area="${esc(f.areaId)}" onclick="ui.seg.alumnoId=this.dataset.id;ui.seg.areaId=this.dataset.area;render()">Ver ficha</button></div>`).join('')}</div>
    <div role="status" ${focos.length?'hidden':''}>${focos.length?'Sin coincidencias.':'Sin alertas con la información disponible.'}</div></section>`;
}
function filtrarFocosRuta(input) {
  const panel=input.closest('section'), busqueda=normalizar(input.value.trim());
  let n=0;
  for(const item of panel.querySelectorAll('.ruta-item')) {
    item.hidden=!normalizar(item.textContent).includes(busqueda);
    if(!item.hidden) n++;
  }
  panel.querySelector('[role=status]').hidden=n>0;
}
function resumenFichaRuta(c) {
  const previo=anteriorRuta(c.periodoId);
  const notaEn=id=>notaObservadaRuta(buscarPlanilla(c.grupoId,c.areaId,id),c.alumnoId);
  const n=notaEn(c.periodoId), antes=previo?notaEn(previo.id):null;
  const competencias=competenciasEnContextoDocente(c).map(comp=>{
    const r=resultadoCompetenciaDocente(comp,c.alumnoId);
    return `<li>${esc(comp.nombre)} · ${r.promedio==null?'Sin calificar':(enBajo(r.promedio)?'Reforzar':'Alcanza el mínimo')+' · '+fmtNota(r.promedio)} (${r.evaluadas}/${r.total} actividades)</li>`;
  });
  const asistencia=asistenciaAlumno(c.alumnoId,c.grupoId,porId(S.config.periodos,c.periodoId));
  return `<div class="ruta-grid">
    <div><strong>Nota del área</strong><div>${n==null?'Sin notas registradas':fmtNota(n)}</div></div>
    <div><strong>Periodo anterior</strong><div>${antes==null?'Sin referencia':fmtNota(antes)+' · '+esc(previo.nombre)}</div></div>
    <div><strong>Asistencia en todas las áreas</strong><div>${asistencia?asistencia.pct+'% en '+asistencia.total+' registros':'Sin registros'}</div></div>
    </div>${competencias.length?`<h3>Resultados por competencia</h3><ul>${competencias.join('')}</ul>`:''}`;
}
function panelFichaRuta(c,al) {
  if(!validoRuta(c)) return '';
  const lista=registrosRuta(c,al.id), apoyo=planApoyoDe(al.id,c.areaId,c.periodoId);
  const traslados=(S.evidenciasAula||[]).filter(r=>r.alumnoId===al.id&&r.grupoId!==c.grupoId&&r.periodoId===c.periodoId);
  const instrumentos=(S.valoracionesFlexibles||[]).filter(r=>r.alumnoId===al.id && r.grupoId===c.grupoId && r.periodoId===c.periodoId && Number.isFinite(r.nota));
  const citas=(S.citasDocente||[]).filter(r=>r.alumnoId===al.id&&!r.cerrada).sort((x,y)=>String(x.fecha).localeCompare(String(y.fecha)));
  return `<section class="tarjeta ruta"><div class="ruta-fila"><h2>Ficha integral · ${esc(nombreAlumno(al))}</h2>
    <select aria-label="Área de la ficha" onchange="ui.seg.areaId=this.value;render();recordarFiltros('seg')">${opcionesAreas(c.areaId,null,areasDeGrupo(c.grupoId))}</select></div>
    ${resumenFichaRuta(c)}
    ${apoyo?`<p><b>Plan de apoyo</b> · ${esc(ESTADOS_APOYO[apoyo.estado])} · Entrega ${esc(apoyo.fechaEntrega)}</p>`:''}
    ${citas.length?`<p>Citas abiertas del año · ${citas.length} · Primera fecha ${esc(citas[0].fecha)}</p>`:''}
    ${traslados.length?`<details><summary>Evidencias de otros grupos del periodo (${traslados.length})</summary>
      ${traslados.map(x=>`<article class="ruta-item">${esc(nombreGrupoId(x.grupoId))} · ${esc(nombreArea(x.areaId))} · ${textoEvidenciaRuta(x)}</article>`).join('')}</details>`:''}
    ${instrumentos.length?`<details><summary>Instrumentos del periodo en todas las áreas (${instrumentos.length})</summary><ul>${instrumentos.map(r=>`<li>${esc(r.fecha)} · ${esc(r.instrumento?.nombre)} · ${fmtNota(r.nota)}</li>`).join('')}</ul></details>`:''}
    <h3>Evidencias de ${esc(nombreArea(c.areaId))} (${lista.length})</h3>
    <div class="ruta-lista">${lista.map(x=>`<article class="ruta-item">${textoEvidenciaRuta(x)}${detallePrivadoTiza(x)}</article>`).join('')||'Sin observaciones para esta área y periodo.'}</div>
    <div class="fila">
    ${vistaVisible('calificaciones')&&editableRuta(c)?`<button class="btn primario" onclick="dialogoEvidenciaRuta(ui.seg,ui.seg.alumnoId)">+ Evidencia</button>
      <button class="btn" onclick="apoyoRuta()">${apoyo?'Abrir':'Crear'} plan de apoyo</button>`:''}
    ${vistaVisible('calificaciones')?'<button class="btn" onclick="abrirIntegralRuta(ui.seg)">Evaluación integral</button>':''}
    ${al.piar&&vistaVisible('piar')&&!ui.archivo?`<button class="btn" onclick="ir('piarEditor',{alumnoId:ui.seg.alumnoId})">PIAR</button>`:''}
    <button class="btn" onclick="pdfRuta()">PDF del área</button></div>
    <div class="ayuda">El PDF incluye los resultados y todas las observaciones visibles del área. Revísalas antes de compartirlo.</div></section>`;
}
function apoyoRuta() {
  const c=ui.seg;
  if(!editableRuta(c)||!porId(alumnosDe(c.grupoId),c.alumnoId)) return;
  let plan=planApoyoDe(c.alumnoId,c.areaId,c.periodoId);
  if(!plan) {
    plan=nuevoPlanApoyo(c.grupoId,c.areaId,c.periodoId,c.alumnoId);
    const apoyos=apoyosActivosTiza(c,c.alumnoId);
    plan.actividades=[...new Set(apoyos.map(x=>x.siguiente).filter(Boolean))].join('\n');
    plan.evidenciasIds=apoyos.map(x=>x.id);
    if(apoyos.length)plan.dificultades=[plan.dificultades,...apoyos.map(x=>[x.competencia||x.actividad,x.texto].filter(Boolean).join(' · '))].filter(Boolean).join('\n');
    S.planesApoyo.push(plan); guardar();
  }
  editarPlanApoyo(plan.id);
}
async function pdfRuta() {
  const c=ui.seg, al=porId(alumnosDe(c.grupoId),c.alumnoId);
  if(!al||!validoRuta(c)) return;
  const html=`<!doctype html><html lang="es"><meta charset="UTF-8"><style>
    body{font:14px/1.5 Arial;color:#193348;overflow-wrap:anywhere}article{border-top:1px solid #b8c7d1;padding:12px 0;break-inside:avoid}
    .ruta-grid{display:flex;gap:24px;margin:18px 0}.ruta-texto{white-space:pre-wrap}h1{font-size:22px}</style>
    <h1>Ficha de seguimiento · ${esc(nombreAlumno(al))}</h1>
    ${esc([S.config.institucion,nombreGrupoId(c.grupoId),nombreArea(c.areaId),nombrePeriodo(c.periodoId),S.config.anio].join(' · '))}
    ${resumenFichaRuta(c)}<h2>Evidencias y acuerdos</h2>
    ${registrosRuta(c,al.id).map(x=>`<article>${textoEvidenciaRuta(x)}</article>`).join('')||'Sin evidencias registradas.'}</html>`;
  try {
    const r=await api.guardarPDF({nombre:'Ficha - '+nombreAlumno(al),html});
    if(r.ok) aviso('PDF creado','ok'); else if(r.error) aviso(r.error,'error');
  } catch(e) { aviso(e.message,'error'); }
}

const ESTRATEGIAS_RUTA=[
  {nombre:'Resolución de problemas',tme:'Presentar un reto del entorno. Formular dos hipótesis, probarlas en parejas y contrastar las soluciones.',
    ajustes:'Ofrecer el reto en audio y texto con un ejemplo visual. Permitir una explicación oral, gráfica o escrita.',
    evidencias:'Justifica la solución con datos y explica qué cambió después de probarla.',evaluacion:'Lista de cotejo sobre el procedimiento, el uso de datos y la justificación.'},
  {nombre:'Estaciones de aprendizaje',tme:'Rotar por tres estaciones de exploración, práctica y aplicación. Compartir al cierre un hallazgo por equipo.',
    ajustes:'Entregar instrucciones ilustradas por pasos. Ofrecer roles elegibles, tiempo flexible y una estación de apoyo.',
    evidencias:'Reúne una muestra de cada estación y explica cómo se conectan.',evaluacion:'Revisar el portafolio y acordar una mejora con cada estudiante.'},
  {nombre:'Proyecto colaborativo',tme:'Acordar un producto para una necesidad de la comunidad. Distribuir roles, construir un prototipo y mejorarlo tras recibir comentarios.',
    ajustes:'Dar un modelo del producto y una guía por etapas. Permitir elegir el rol y el formato de presentación.',
    evidencias:'Presenta dos versiones del producto e identifica su aporte individual.',evaluacion:'Coevaluación del prototipo y autoevaluación del aporte individual con criterios acordados.'},
  {nombre:'Refuerzo en grupos pequeños',tme:'Modelar una dificultad observada, practicar con apoyos y resolver de manera autónoma un caso similar.',
    ajustes:'Usar ejemplos graduados y una guía visual que se pueda retirar poco a poco.',
    evidencias:'Resuelve un caso nuevo y explica el paso que antes le resultaba difícil.',evaluacion:'Comparar la primera respuesta con el ejercicio de salida y registrar el siguiente paso.'}
];
function listaPlanRuta(p) {
  const puntos=[['objetivo','Objetivo'],['dba','Referente'],['tme','Estrategia'],['ajustes','Inclusión'],['evidencias','Evidencias'],['evaluacion','Evaluación']];
  return puntos.map(([k,n])=>{
    const ok=(k==='dba'?['dba','competencias','estandares']:[k]).some(c=>String(p[c]||'').trim());
    return `<span class="chip">${ok?'✓':'○'} ${n}</span>`;
  }).join(' ');
}
function panelRutaPlan(p) {
  const valido=validoRuta(p)&&!p.enBanco;
  const comps=valido?competenciasEnContextoDocente(p):[];
  return `<section class="tarjeta ruta" data-id="${esc(p.id)}">
    <div class="ruta-fila"><h3>Preparar la clase</h3>
    ${valido&&vistaVisible('calificaciones')?'<button class="btn pequeno" onclick="abrirIntegralRuta(porId(S.planeaciones,this.closest(\'section\').dataset.id))">Evaluar este grupo</button>':''}</div>
    <div id="ruta-lista-plan">${listaPlanRuta(p)}</div>
    ${valido?`<button class="btn pequeno" onclick="abrirAdaptativaTiza('${p.grupoId}','${p.areaId}','${fechaValidaDocente(p.fechaInicio)?p.fechaInicio:''}')">Comparar lo planeado y lo realizado</button>`:''}
    ${conexionesPlanTiza(p)}
    ${panelDuaTiza(p)}
    <details id="ruta-estrategias"><summary>Estrategias y ajustes de inclusión</summary>
      <div class="ruta-grid">${ESTRATEGIAS_RUTA.map((x,i)=>`<article class="ruta-item"><b>${x.nombre}</b>
        <p>${x.tme}</p><p>${x.ajustes}</p><p>${x.evidencias} ${x.evaluacion}</p>
        ${ui.archivo?'':`<button class="btn pequeno" onclick="aplicarEstrategiaRuta(this.closest('section').dataset.id,${i})">Añadir sin reemplazar</button>`}</article>`).join('')}</div>
    </details>
    ${!valido?'<p class="ayuda">Asigna grupo, área y periodo a la clase para vincular competencias.</p>':
      vistaVisible('competenciasDocente')?`<details id="ruta-vinculos"><summary>Competencias vinculadas (${comps.filter(x=>x.planeaciones?.includes(p.id)).length})</summary>
      ${comps.map(x=>`<label><input type="checkbox" data-comp="${esc(x.id)}" ${x.planeaciones?.includes(p.id)?'checked':''} ${editableRuta(p)?'':'disabled'}
        onchange="vincularPlanRuta(this.closest('section').dataset.id,this.dataset.comp,this.checked)"> ${esc(x.nombre)} · ${x.actividades?.length||0} actividades</label>`).join('')}
      ${editableRuta(p)?`<button class="btn pequeno" onclick="crearCompetenciaRuta(this.closest('section').dataset.id)">+ Competencia vinculada</button>`:''}</details>`:''}
  </section>`;
}
function aplicarEstrategiaRuta(id,i) {
  const p=porId(S.planeaciones,id), estrategia=ESTRATEGIAS_RUTA[i];
  if(ui.archivo||!p||!estrategia) return;
  const campos=['tme','ajustes','evidencias','evaluacion'].filter(k=>!p.ocultosFormato?.includes(k)&&!String(p[k]||'').includes(estrategia[k]));
  if(!campos.length) return aviso('Los campos visibles ya contienen esta estrategia.');
  guardarVersionPlan(id,'Antes de añadir '+estrategia.nombre);
  for(const k of campos) p[k]=[p[k],estrategia[k]].filter(Boolean).join('\n');
  tocarPlan(p); render(); aviso('Se añadieron sugerencias en '+campos.length+' campos. Puedes volver desde Historial.','ok');
}
function vincularPlanRuta(id,compId,marcado) {
  const p=porId(S.planeaciones,id);
  if(!p||p.enBanco||!editableRuta(p)) return;
  const x=porId(competenciasEnContextoDocente(p),compId);
  if(!x) return;
  const ids=new Set(x.planeaciones||[]);
  if(marcado) ids.add(id); else ids.delete(id);
  x.planeaciones=[...ids]; guardar(); render();
  document.getElementById('ruta-vinculos').open=true;
}
function crearCompetenciaRuta(id) {
  const p=porId(S.planeaciones,id);
  if(!p||p.enBanco||!editableRuta(p)) return;
  ui.competenciaDocente=contextoRuta(p);
  editarCompetenciaDocente('',p.competencias||p.dba||'',id);
}
