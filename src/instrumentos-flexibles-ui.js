// Interfaz y persistencia del banco flexible.
function flexPlantillas(){return Array.isArray(S.instrumentosFlexibles)?S.instrumentosFlexibles:[];}

function flexRegistros(){return Array.isArray(S.valoracionesFlexibles)?S.valoracionesFlexibles:[];}

function flexBoton(label,accion,clase=''){return `<button class="btn pequeno ${clase}" onclick="${accion}">${esc(label)}</button>`;}

function flexLista(){
 const q=normalizar(ui.flexBuscar||'');
 const ts=flexPlantillas().filter(t=>normalizar([t.nombre,t.categoria,t.descripcion].join(' ')).includes(q));
 const tarjetas=ts.map(t=>{
   const id=esc(t.id);
   const acciones=ui.archivo?'':[
     flexBoton('Valorar',`flexAplicar('${id}')`,'primario'),flexBoton('Editar',`flexEditar('${id}')`),flexBoton('Duplicar',`flexEditar('${id}',true)`),flexBoton('Eliminar',`flexEliminar('${id}')`)
   ].join('');
   return `<article class="tarjeta"><span class="chip">${esc(t.categoria)}</span><h3>${esc(t.nombre)}</h3><p class="ayuda">${t.campos.length} campos · ${t.campos.some(c=>c.peso>0)?'Con puntuación':'Cualitativo'}</p><div class="fila">${acciones}${flexBoton('Exportar',`flexExportar('${id}')`)}</div></article>`;
 }).join('');
 const alta=ui.archivo?'':flexBoton('＋ Nuevo flexible','flexCatalogo()','primario')+flexBoton('Pruebas y actividades QR',"ir('pruebas')");
 return `<div class="tarjeta"><div class="fila" style="justify-content:space-between"><div><h2>Instrumentos flexibles</h2><p class="ayuda">Registros cualitativos, variantes, matrices y formularios mixtos. Los instrumentos clásicos conservan sus funciones.</p></div><div class="fila">${alta}${flexBoton('Valoraciones guardadas ('+flexRegistros().length+')','flexHistorial()')}</div></div><label>Buscar instrumentos flexibles<input value="${esc(ui.flexBuscar||'')}" onchange="ui.flexBuscar=this.value;render()" placeholder="Nombre o familia"></label><div class="ins-banco-grid">${tarjetas||'<p class="ayuda">Elige una plantilla prediseñada o crea tu propio instrumento.</p>'}</div></div>`;
}

function flexCatalogo(){
 if(ui.archivo)return;
 const botones=FLEX_PRESETS.map((t,i)=>flexBoton(t.nombre,`flexDesdePlantilla(${i})`)).join('');
 abrirModal(`<h2>Nuevo instrumento flexible</h2><p>${FLEX_PRESETS.length} plantillas editables. Las pruebas interactivas con corrección y participación por QR también están en Pruebas y talleres.</p><div class="ins-banco-grid">${botones}</div><div class="botones">${flexBoton('Cerrar','cerrarModal()')}</div>`,{ancho:true});
}

function flexDesdePlantilla(i){if(ui.archivo||!FLEX_PRESETS[i])return;ui.flexEdicion=structuredClone(FLEX_PRESETS[i]);flexEditor();}

function flexEditar(id,copia=false){if(ui.archivo)return;const t=porId(flexPlantillas(),id);if(!t)return;ui.flexEdicion=structuredClone(t);if(copia){delete ui.flexEdicion.id;ui.flexEdicion.nombre+=' (copia)';}flexEditor();}

function flexEditor(){
 const t=ui.flexEdicion;if(!t||ui.archivo)return;
 const campos=t.campos.map((c,i)=>{
   const tipos=[['texto','Texto / evidencia'],['opcion','Opciones / escala'],['puntaje','Puntaje manual 0–100']].map(([k,n])=>`<option value="${k}" ${c.tipo===k?'selected':''}>${n}</option>`).join('');
   const opciones=c.tipo==='opcion'?`<label>Opciones, una por línea (nombre | puntuación de 0 a 100)<textarea rows="4" oninput="ui.flexEdicion.campos[${i}].opciones=this.value">${esc(c.opciones)}</textarea></label>`:'';
   return `<div class="tarjeta"><div class="fila"><b>Campo ${i+1}</b>${flexBoton('Quitar',`flexQuitar(${i})`)}</div><label>Pregunta o criterio<input maxlength="500" value="${esc(c.nombre)}" oninput="ui.flexEdicion.campos[${i}].nombre=this.value"></label><div class="rejilla r2"><label>Respuesta<select onchange="flexTipo(${i},this.value)">${tipos}</select></label><label>Peso relativo<input type="number" min="0" max="1000" step="any" value="${esc(c.peso)}" ${c.tipo==='texto'?'disabled':''} oninput="ui.flexEdicion.campos[${i}].peso=this.valueAsNumber"></label></div>${opciones}</div>`;
 }).join('');
 abrirModal(`<h2>${t.id?'Editar':'Nuevo'} instrumento flexible</h2><p class="ayuda">Peso 0 permite registrar información sin afectar la nota. Las valoraciones previas conservan una copia del instrumento. En pruebas de respuesta abierta añade un campo de puntaje manual.</p><div class="rejilla r2"><label>Nombre<input id="flex-nombre" maxlength="200" value="${esc(t.nombre)}" oninput="ui.flexEdicion.nombre=this.value"></label><label>Familia<input maxlength="100" value="${esc(t.categoria||'')}" oninput="ui.flexEdicion.categoria=this.value"></label></div><label>Instrucciones<textarea oninput="ui.flexEdicion.descripcion=this.value">${esc(t.descripcion||'')}</textarea></label>${campos}<div class="fila">${flexBoton('＋ Campo','flexAgregar()')}</div><details><summary>Sugerir campos con IA</summary><label>Objetivo o actividad general (sin datos personales)<textarea id="flex-ia-tema"></textarea></label>${flexBoton('Generar borrador','flexIA()','ia')}</details><div class="botones">${flexBoton('Cancelar','cerrarModal()')}${flexBoton('Guardar instrumento','flexGuardar()','primario')}</div>`,{ancho:true});
}

function flexAgregar(){if(ui.flexEdicion.campos.length>=100)return aviso('Máximo 100 campos.','error');ui.flexEdicion.campos.push({nombre:'',tipo:'texto',peso:0,opciones:''});flexEditor();}

function flexQuitar(i){ui.flexEdicion.campos.splice(i,1);flexEditor();}

function flexTipo(i,t){const c=ui.flexEdicion.campos[i];c.tipo=t;if(t==='texto')c.peso=0;if(t==='opcion'&&!c.opciones)c.opciones='Sí | 100\nNo | 0';flexEditor();}

function flexGuardar(){
 const t=ui.flexEdicion;if(ui.archivo||!t)return;const error=flexValidar(t);if(error)return aviso(error,'error');
 const lista=flexPlantillas();if(t.id&&!porId(lista,t.id))return aviso('El instrumento ya no existe.','error');
 t.nombre=t.nombre.trim().slice(0,200);t.categoria=String(t.categoria||'Personalizado').trim().slice(0,100)||'Personalizado';t.descripcion=String(t.descripcion||'').slice(0,4000);t.id ||= uid();
 S.instrumentosFlexibles=[...lista.filter(x=>x.id!==t.id),structuredClone(t)];delete ui.flexEdicion;guardar();cerrarModal();render();aviso('Instrumento guardado','ok');
}

async function flexEliminar(id){
 if(ui.archivo)return;const estado=S;
 if(!await confirmar('¿Eliminar la plantilla? Sus valoraciones conservarán la copia del instrumento.',{papelera:false}))return;
 if(S!==estado||ui.archivo)return;
 S.instrumentosFlexibles=flexPlantillas().filter(t=>t.id!==id);guardar();render();
}

async function flexIA(){
 const t=ui.flexEdicion,estado=S,el=document.getElementById('flex-ia-tema');if(!t||ui.archivo||sinIA()||!el)return;
 const tema=el.value.trim();if(!tema)return aviso('Indica un objetivo o actividad.','error');
 try{
 const r=await api.sugerirIA({ia:S.config.ia,tarea:'instrumento',contexto:'Sugiere criterios o preguntas para '+t.categoria+'. Objetivo: '+tema.slice(0,1000)+'. Devuelve criterios con nombre, sin datos personales.'});
 if(S!==estado||ui.archivo||ui.flexEdicion!==t||document.getElementById('flex-ia-tema')!==el)return;
 if(!r.ok||!Array.isArray(r.datos?.criterios))throw Error(r.error||'Sin criterios utilizables');
 const cs=r.datos.criterios.filter(c=>typeof c?.nombre==='string'&&c.nombre.trim()).slice(0,Math.max(0,Math.min(12,100-t.campos.length)));if(!cs.length)return aviso('No hay nuevos campos.','error');
 t.campos.push(...cs.map(c=>({nombre:c.nombre.trim().slice(0,500),tipo:'texto',peso:0,opciones:''})));flexEditor();aviso('Borrador añadido. Revisa antes de guardar.','ok');
 }catch(e){aviso(e.message,'error');}
}

function flexEsBorrador(r) {
  return !r.actividadId && (r.borrador || (r.nota == null && r.instrumento.campos.some(c=>c.peso>0)));
}
function flexAplicar(id, borradorId='') {
  if (ui.archivo) return;
  const previo=borradorId && porId(flexRegistros(),borradorId);
  if (borradorId && (!previo || !flexEsBorrador(previo) || !permitirPeriodoDocente(previo.periodoId))) return;
  if (previo && !flexMatriculaVigente(previo)) return aviso('Recupera primero la matrícula original del estudiante.', 'error');
  const t=previo ? previo.instrumento : porId(flexPlantillas(),id);
  if (!t || flexValidar(t)) return aviso('Revisa el instrumento antes de aplicarlo.','error');
  const d=ui.flexAplicacion={estado:S,t:structuredClone(t),res:t.campos.map((_,i)=>previo?.res?.[i]??''),
    min:+S.config.escalaMin,max:+S.config.escalaMax,previo};
  const campos=t.campos.map((c,i)=>{
    const v=d.res[i];
    let input;
    if(c.tipo==='texto')input=`<textarea maxlength="10000" oninput="flexRespuesta(${i},this.value)">${esc(v)}</textarea>`;
    else if(c.tipo==='puntaje')input=`<input type="number" min="0" max="100" step="any" value="${esc(v)}" oninput="flexRespuesta(${i},this.value)">`;
    else input=`<select onchange="flexRespuesta(${i},this.value)"><option value="">Sin responder</option>${flexOpciones(c).map((o,j)=>`<option value="${j}" ${String(j)===String(v)?'selected':''}>${esc(o.nombre)}</option>`).join('')}</select>`;
    return `<label>${esc(c.nombre)} ${c.peso>0?'(peso '+esc(c.peso)+')':''}${input}</label>`;
  }).join('');
  const per=previo?.periodoId || periodoDeFecha(hoyISO())?.id || '';
  abrirModal(`<h2>${previo?'Continuar borrador':'Valorar'} · ${esc(t.nombre)}</h2><p>${esc(t.descripcion||'')}</p>
    <div class="rejilla r2">
    <label>Grupo<select id="flex-grupo" onchange="flexAlumnos()" ${previo?'disabled':''}>${opcionesGrupos(previo?.grupoId||'','Seleccionar…')}</select></label>
    <label>Estudiante<select id="flex-alumno" ${previo?'disabled':''}><option value="">Selecciona un grupo</option></select></label>
    <label>Periodo<select id="flex-periodo" onchange="flexRevisar()">${opcionesPeriodos(per,'Seleccionar…')}</select></label>
    <label>Modalidad<select id="flex-modo"><option>Heteroevaluación</option><option>Autoevaluación</option><option>Coevaluación</option></select></label>
    <label>Fecha<input type="date" id="flex-fecha" value="${esc(previo?.fecha||hoyISO())}" onchange="flexRevisar()"></label></div>
    ${campos}<p id="flex-nota" class="ayuda"></p>
    <div id="flex-alerta" class="alerta" hidden><p id="flex-mensaje"></p>
    <label><input id="flex-acepta" type="checkbox" style="width:auto"> Revisé la información y confirmo esta excepción.</label></div>
    <p class="ayuda">La valoración se conserva por separado. El envío de una nota a la planilla requiere otra confirmación.</p>
    <div class="botones">${flexBoton('Cancelar','cerrarModal()')}${flexBoton('Guardar borrador','flexGuardarValoracion(true)')}${flexBoton('Finalizar valoración','flexGuardarValoracion()','primario')}</div>`,{ancho:true});
  if (previo) {
    document.getElementById('flex-grupo').value=previo.grupoId;
    flexAlumnos();
    for (const [k,v] of Object.entries({alumno:previo.alumnoId,modo:previo.modo,periodo:previo.periodoId,fecha:previo.fecha}))
      document.getElementById('flex-'+k).value=v;
  }
  flexRevisar();
}
function flexAlumnos() {
  const grupo=document.getElementById('flex-grupo').value;
  document.getElementById('flex-alumno').innerHTML='<option value="">Seleccionar…</option>'+alumnosDe(grupo).map(a=>`<option value="${esc(a.id)}">${esc(nombreAlumno(a))}</option>`).join('');
}
function flexRespuesta(i,v) {
  const d=ui.flexAplicacion;
  if(!d)return;
  d.res[i]=v;
  flexRevisar();
}
function flexRevisar() {
  const d=ui.flexAplicacion;
  if (!d || d.estado!==S) return;
  const n=flexNota(d.t,d.res,d.min,d.max);
  const faltan=d.t.campos.filter((c,i)=>c.peso>0 && !String(d.res[i]??'').trim()).map(c=>c.nombre);
  const nivel=n==null?null:desempeno(n);
  document.getElementById('flex-nota').textContent = faltan.length
    ? 'Falta completar · '+faltan.join(', ')
    : n==null?'Registro cualitativo sin nota':'Nota propuesta · '+fmtNota(n)+' / '+d.max+' · '+(nivel||'Sin desempeño');
  const p=porId(S.config.periodos,document.getElementById('flex-periodo').value);
  const fecha=document.getElementById('flex-fecha').value, alertas=[];
  if (p && fecha && ((p.inicio && fecha<p.inicio) || (p.fin && fecha>p.fin)))
    alertas.push('La fecha está fuera de '+p.nombre+' ('+p.inicio+' a '+p.fin+'). Se conservarán la fecha y el periodo elegidos.');
  const elegido=flexNivelElegido(d.t,d.res);
  if (n!=null && nivel!==elegido && S.config.desempenos.some(x=>x.nombre===elegido))
    alertas.push('La opción '+elegido+' corresponde a '+nivel+' en la escala vigente. Revisa la puntuación.');
  const firma=JSON.stringify([p?.id,fecha,d.res,alertas]);
  const acepta=document.getElementById('flex-acepta');
  if (firma!==d.firma) acepta.checked=false;
  d.firma=firma;
  document.getElementById('flex-alerta').hidden=!alertas.length;
  document.getElementById('flex-mensaje').textContent=alertas.join(' ');
  return {n,faltan,alertas,acepta:acepta.checked};
}
function flexGuardarValoracion(borrador=false) {
  const d=ui.flexAplicacion;
  if (!d || d.estado!==S || ui.archivo) return;
  const get=k=>document.getElementById('flex-'+k).value;
  const grupoId=get('grupo'),alumnoId=get('alumno'),periodoId=get('periodo'),fecha=get('fecha'),modo=get('modo');
  const al=alumnosDe(grupoId).find(a=>a.id===alumnoId);
  if (!al || !porId(S.config.periodos,periodoId) || !fecha) return aviso('Selecciona grupo, estudiante, periodo y fecha.','error');
  if (!permitirPeriodoDocente(periodoId)) return;
  const prev=d.previo;
  if (prev && (porId(flexRegistros(),prev.id)!==prev || !flexEsBorrador(prev) || !permitirPeriodoDocente(prev.periodoId) ||
      prev.grupoId!==grupoId || prev.alumnoId!==alumnoId)) return aviso('El borrador cambió. Revisa las valoraciones.','error');
  if (d.min!==+S.config.escalaMin || d.max!==+S.config.escalaMax) return aviso('La escala cambió. Reabre la valoración.','error');
  if (!d.res.some(x=>String(x).trim())) return aviso('Registra al menos una respuesta.','error');
  for (let i=0;i<d.t.campos.length;i++) {
    const c=d.t.campos[i],v=d.res[i];
    if(v===''||c.tipo==='texto')continue;
    if(c.tipo==='puntaje'&&(!Number.isFinite(+v)||+v<0||+v>100))return aviso('Los puntajes deben estar entre 0 y 100.','error');
    if(c.tipo==='opcion'&&(!Number.isInteger(+v)||!flexOpciones(c)[+v]))return aviso('Respuesta no válida.','error');
  }
  const {n,faltan,alertas,acepta}=flexRevisar();
  if (!borrador && faltan.length) return aviso('Faltan criterios con peso. Completa las respuestas o guarda un borrador.','error');
  if (!borrador && alertas.length && !acepta) return aviso(alertas.join(' ')+' Marca la casilla para confirmar.','error');
  const r={id:prev?.id||uid(),grupoId,alumnoId,periodoId,fecha,modo,alumno:nombreAlumno(al),grupo:nombreGrupoId(grupoId),
    instrumento:structuredClone(d.t),res:d.res.slice(),min:d.min,max:d.max,borrador,
    nota:borrador||n==null?null:redondear(n),excepciones:borrador?[]:alertas};
  S.valoracionesFlexibles=prev?flexRegistros().map(x=>x===prev?r:x):[...flexRegistros(),r];
  delete ui.flexAplicacion;
  guardar();cerrarModal();render();aviso(borrador?'Borrador guardado. Continúa desde Valoraciones guardadas.':'Valoración registrada sin modificar notas','ok');
}
function flexSinDestino(r) {
  return !!r.actividadId && !buscarActividad(r.actividadId);
}
function flexMatriculaVigente(r) {
  const a = porId(S.alumnos,r.alumnoId);
  return a && a.activo !== false && a.grupoId === r.grupoId && !!porId(S.grupos,r.grupoId);
}
function flexHistorial() {
  const tarjetas=flexRegistros().slice().reverse().map(r=>{
    const id=esc(r.id),borrador=flexEsBorrador(r),per=porId(S.config.periodos,r.periodoId);
    const editable=!ui.archivo && !periodoCerradoDocente(r.periodoId);
    const perdida=flexSinDestino(r),act=r.actividadId && buscarActividad(r.actividadId);
    const enviar=editable && per && !borrador && r.nota!=null && (!r.actividadId || perdida)
      ? flexBoton(perdida?'Volver a vincular':'Enviar nota a planilla',`flexVincular('${id}')`):'';
    const borrar=editable&&!r.actividadId?flexBoton('Eliminar registro',`flexBorrarRegistro('${id}')`):'';
    const continuar=borrador&&!flexMatriculaVigente(r)?'<p class="ayuda">Solo lectura. Recupera la matrícula original para continuar.</p>':editable&&borrador?flexBoton('Continuar borrador',`flexAplicar('', '${id}')`,'primario'):'';
    const destino=perdida?'Actividad eliminada · Puedes volver a vincular la nota a una casilla vacía.':act?'Destino · '+act.nombre:'';
    return `<div class="tarjeta"><b>${esc(r.instrumento.nombre)}</b><p>${esc(r.alumno)} · ${esc(r.grupo)} · ${esc(per?.nombre||'Periodo no disponible')} · ${esc(r.fecha)} · ${esc(r.modo)} · ${borrador?'Borrador':r.nota==null?'Sin nota':esc(r.nota)}</p>
      ${destino?'<p class="ayuda">'+esc(destino)+'</p>':''}
      ${flexBoton('Ver respuestas',`flexDetalle('${id}')`)}${continuar}${enviar}${borrar}</div>`;
  }).join('');
  abrirModal(`<h2>Valoraciones guardadas</h2><p class="ayuda">Las valoraciones finalizadas conservan la plantilla y las respuestas originales.</p>${tarjetas||'<p>Aún no hay registros.</p>'}<div class="botones">${flexBoton('Cerrar','cerrarModal()')}</div>`,{ancho:true});
}

function flexDetalle(id){
 const r=porId(flexRegistros(),id);if(!r)return;
 const campos=r.instrumento.campos.map((c,i)=>{const valor=c.tipo==='opcion'&&r.res[i]!==''?flexOpciones(c)[+r.res[i]]?.nombre:r.res[i];return `<div class="tarjeta"><b>${esc(c.nombre)}</b><p style="white-space:pre-wrap">${esc(valor)||'—'}</p></div>`;}).join('');
 abrirModal(`<h2>${esc(r.instrumento.nombre)}</h2><p>${esc(r.alumno)} · ${esc(r.fecha)} · ${esc(r.modo)}</p>${campos}${(r.excepciones||[]).map(m=>'<p class="ayuda">'+esc(m)+'</p>').join('')}<p>Nota registrada: ${r.nota==null?'Sin nota':esc(r.nota)}</p><div class="botones">${flexBoton('Volver','flexHistorial()')}</div>`,{ancho:true});
}

async function flexBorrarRegistro(id){
 const r=porId(flexRegistros(),id),estado=S;if(!r||ui.archivo||r.actividadId||!permitirPeriodoDocente(r.periodoId))return;
 if(!await confirmar('¿Eliminar esta valoración sin nota vinculada?',{papelera:false}))return;
 if(S!==estado||ui.archivo||r.actividadId||!permitirPeriodoDocente(r.periodoId))return;
 S.valoracionesFlexibles=flexRegistros().filter(x=>x.id!==id);guardar();flexHistorial();
}

function flexActividades(r){return S.planillas.filter(p=>p.grupoId===r.grupoId&&p.periodoId===r.periodoId).flatMap(p=>p.criterios.flatMap(c=>c.actividades.filter(a=>!a.rubricaId&&nota(a.id,r.alumnoId)==null).map(a=>({id:a.id,nombre:nombreArea(p.areaId)+' · '+a.nombre}))));}

function flexVincular(id){
 const r=porId(flexRegistros(),id);if(!r||ui.archivo||r.nota==null||r.borrador||(r.actividadId&&!flexSinDestino(r))||!porId(S.config.periodos,r.periodoId)||!permitirPeriodoDocente(r.periodoId))return;
 const acts=flexActividades(r);if(!acts.length)return aviso('No hay actividades de nota directa con casilla vacía en ese grupo y periodo.','error');
 const opciones=acts.map(a=>`<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('');
 abrirModal(`<h2>Enviar nota a planilla</h2><p>${esc(r.alumno)} · ${esc(r.nota)}. No se reemplazan notas existentes.</p><label>Actividad<select id="flex-act"><option value="">Seleccionar…</option>${opciones}</select></label><div class="botones">${flexBoton('Cancelar','flexHistorial()')}${flexBoton('Confirmar nota',`flexEnviar('${esc(id)}')`,'primario')}</div>`);
}

async function flexEnviar(id){
 const r=porId(flexRegistros(),id),estado=S,act=document.getElementById('flex-act')?.value;
 const selector=document.getElementById('flex-act'), anterior=r?.actividadId;
 const valido=()=>r && porId(flexRegistros(),id)===r && selector && document.getElementById('flex-act')===selector &&
   selector.value===act && !ui.archivo && !r.borrador && r.actividadId===anterior &&
   (!anterior || flexSinDestino(r)) && porId(S.config.periodos,r.periodoId) && r.nota!=null&&r.min===+S.config.escalaMin&&r.max===+S.config.escalaMax&&alumnosDe(r.grupoId).some(a=>a.id===r.alumnoId)&&!periodoCerradoDocente(r.periodoId)&&flexActividades(r).some(a=>a.id===act);
 if(!valido())return aviso('Actividad, periodo o escala no compatible.','error');
 if(!await respaldarAntesDeCambiar()||S!==estado||!valido())return;
 if (anterior) (r.vinculosAnteriores||=[]).push({actividadId:anterior,fecha:new Date().toISOString()});
 origenNotas('instrumento-flexible');registrarNota(act,r.alumnoId,r.nota);r.actividadId=act;guardar();cerrarModal();render();aviso('Nota aplicada a una casilla vacía','ok');
}

function flexExportar(id){
 const t=porId(flexPlantillas(),id);if(!t)return;
 abrirModal(`<h2>Exportar plantilla · ${esc(t.nombre)}</h2><p>Solo la plantilla, sin datos de estudiantes.</p><div class="fila">${['word','excel','pdf'].map(k=>flexBoton(k.toUpperCase(),`flexDescargar('${esc(id)}','${k}')`)).join('')}</div><div class="botones">${flexBoton('Cerrar','cerrarModal()')}</div>`);
}

async function flexDescargar(id,tipo){
 const t=porId(flexPlantillas(),id);if(!t)return;
 const cab=['Pregunta o criterio','Tipo','Opciones / escala','Peso','Respuesta'];const filas=t.campos.map(c=>[c.nombre,c.tipo,c.tipo==='opcion'?flexOpciones(c).map(o=>o.nombre).join(' / '):'',c.peso,'']);
 const ident=[['Instrucciones',t.descripcion||''],['Estudiante / fecha','________________________________']];
 try{
 let r;
 if(tipo==='word')r=await api.exportarWordCurricular('tabla',t.nombre,{config:S.config,titulo:t.nombre,subtitulo:t.categoria,ident,columnas:cab.map((t,i)=>({t,ancho:[30,15,25,10,20][i]})),filas,horizontal:true});
 else if(tipo==='excel')r=await api.guardarExcel({nombre:t.nombre,filas:[...ident,cab,...filas],institucion:S.config.institucion,docente:S.config.docente});
 else if(tipo==='pdf'){
 const tabla='<table><thead><tr>'+cab.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+filas.map(f=>'<tr>'+f.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const html='<!doctype html><html lang="es"><meta charset="utf-8"><style>body{font:11pt Arial}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #777;padding:8px;vertical-align:top;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}</style><h1>'+esc(t.nombre)+'</h1>'+ident.map(([a,b])=>'<p>'+esc(a)+': '+esc(b)+'</p>').join('')+tabla+'</html>';
 r=await api.guardarPDF({nombre:t.nombre,html,horizontal:true});
 }
 if(r?.ok)aviso('Plantilla exportada','ok');else if(r?.error)aviso(r.error,'error');
 }catch(e){aviso(e.message,'error');}
}
