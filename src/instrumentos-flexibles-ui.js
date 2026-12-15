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

function flexAplicar(id){
 if(ui.archivo)return;const t=porId(flexPlantillas(),id);if(!t||flexValidar(t))return aviso('Revisa el instrumento antes de aplicarlo.','error');
 ui.flexAplicacion={estado:S,t:structuredClone(t),res:t.campos.map(()=>''),min:+S.config.escalaMin,max:+S.config.escalaMax};
 const campos=t.campos.map((c,i)=>{
   let input;
   if(c.tipo==='texto')input=`<textarea maxlength="10000" oninput="flexRespuesta(${i},this.value)"></textarea>`;
   else if(c.tipo==='puntaje')input=`<input type="number" min="0" max="100" step="any" oninput="flexRespuesta(${i},this.value)">`;
   else input=`<select onchange="flexRespuesta(${i},this.value)"><option value="">Sin responder</option>${flexOpciones(c).map((o,j)=>`<option value="${j}">${esc(o.nombre)}</option>`).join('')}</select>`;
   return `<label>${esc(c.nombre)} ${c.peso>0?'(peso '+esc(c.peso)+')':''}${input}</label>`;
 }).join('');
 abrirModal(`<h2>Valorar · ${esc(t.nombre)}</h2><p>${esc(t.descripcion||'')}</p><div class="rejilla r2"><label>Grupo<select id="flex-grupo" onchange="flexAlumnos()">${opcionesGrupos('','Seleccionar…')}</select></label><label>Estudiante<select id="flex-alumno"><option value="">Selecciona un grupo</option></select></label><label>Periodo<select id="flex-periodo">${opcionesPeriodos(periodoDeFecha(hoyISO())?.id||'','Seleccionar…')}</select></label><label>Modalidad<select id="flex-modo"><option>Heteroevaluación</option><option>Autoevaluación</option><option>Coevaluación</option></select></label><label>Fecha<input type="date" id="flex-fecha" value="${hoyISO()}"></label></div>${campos}<p id="flex-nota" class="ayuda">Nota propuesta: —</p><p class="ayuda">Guarda sin modificar las calificaciones. Si hay una nota completa, podrás enviarla después a una casilla vacía de la planilla.</p><div class="botones">${flexBoton('Cancelar','cerrarModal()')}${flexBoton('Guardar valoración','flexGuardarValoracion()','primario')}</div>`,{ancho:true});
}

function flexAlumnos(){const grupo=document.getElementById('flex-grupo').value;document.getElementById('flex-alumno').innerHTML='<option value="">Seleccionar…</option>'+alumnosDe(grupo).map(a=>`<option value="${esc(a.id)}">${esc(nombreAlumno(a))}</option>`).join('');}

function flexRespuesta(i,v){const d=ui.flexAplicacion;if(!d)return;d.res[i]=v;const n=flexNota(d.t,d.res,d.min,d.max);document.getElementById('flex-nota').textContent='Nota propuesta: '+(n==null?'—':fmtNota(n));}

function flexGuardarValoracion(){
 const d=ui.flexAplicacion;if(!d||d.estado!==S||ui.archivo)return;const get=k=>document.getElementById('flex-'+k).value,grupoId=get('grupo'),alumnoId=get('alumno'),periodoId=get('periodo'),fecha=get('fecha'),modo=get('modo');
 const al=alumnosDe(grupoId).find(a=>a.id===alumnoId);if(!al||!porId(S.config.periodos,periodoId)||!fecha)return aviso('Selecciona grupo, estudiante, periodo y fecha.','error');
 if(!permitirPeriodoDocente(periodoId))return;if(!d.res.some(x=>String(x).trim()))return aviso('Registra al menos una respuesta.','error');
 for(let i=0;i<d.t.campos.length;i++){const c=d.t.campos[i],v=d.res[i];if(v===''||c.tipo==='texto')continue;if(c.tipo==='puntaje'&&(!Number.isFinite(+v)||+v<0||+v>100))return aviso('Los puntajes deben estar entre 0 y 100.','error');if(c.tipo==='opcion'&&(!Number.isInteger(+v)||!flexOpciones(c)[+v]))return aviso('Respuesta no válida.','error');}
 const n=flexNota(d.t,d.res,d.min,d.max);
 const r={id:uid(),grupoId,alumnoId,periodoId,fecha,modo,alumno:nombreAlumno(al),grupo:nombreGrupoId(grupoId),instrumento:structuredClone(d.t),res:d.res.slice(),min:d.min,max:d.max,nota:n==null?null:redondear(n)};
 S.valoracionesFlexibles=[...flexRegistros(),r];delete ui.flexAplicacion;guardar();cerrarModal();render();aviso('Valoración registrada sin modificar notas','ok');
}

function flexHistorial(){
 const tarjetas=flexRegistros().slice().reverse().map(r=>{
   const id=esc(r.id),enviar=!ui.archivo&&r.nota!=null&&!r.actividadId?flexBoton('Enviar nota a planilla',`flexVincular('${id}')`):'',borrar=!ui.archivo&&!r.actividadId?flexBoton('Eliminar registro',`flexBorrarRegistro('${id}')`):'';
   return `<div class="tarjeta"><b>${esc(r.instrumento.nombre)}</b><p>${esc(r.alumno)} · ${esc(r.grupo)} · ${esc(r.fecha)} · ${esc(r.modo)} · ${r.nota==null?'Sin nota':esc(r.nota)}</p>${flexBoton('Ver respuestas',`flexDetalle('${id}')`)}${enviar}${borrar}</div>`;
 }).join('');
 abrirModal(`<h2>Valoraciones guardadas</h2><p class="ayuda">Los registros conservan la plantilla y las respuestas originales. No se recalculan si editas la plantilla.</p>${tarjetas||'<p>Aún no hay registros.</p>'}<div class="botones">${flexBoton('Cerrar','cerrarModal()')}</div>`,{ancho:true});
}

function flexDetalle(id){
 const r=porId(flexRegistros(),id);if(!r)return;
 const campos=r.instrumento.campos.map((c,i)=>{const valor=c.tipo==='opcion'&&r.res[i]!==''?flexOpciones(c)[+r.res[i]]?.nombre:r.res[i];return `<div class="tarjeta"><b>${esc(c.nombre)}</b><p style="white-space:pre-wrap">${esc(valor)||'—'}</p></div>`;}).join('');
 abrirModal(`<h2>${esc(r.instrumento.nombre)}</h2><p>${esc(r.alumno)} · ${esc(r.fecha)} · ${esc(r.modo)}</p>${campos}<p>Nota registrada: ${r.nota==null?'Sin nota':esc(r.nota)}</p><div class="botones">${flexBoton('Volver','flexHistorial()')}</div>`,{ancho:true});
}

async function flexBorrarRegistro(id){
 const r=porId(flexRegistros(),id),estado=S;if(!r||ui.archivo||r.actividadId||!permitirPeriodoDocente(r.periodoId))return;
 if(!await confirmar('¿Eliminar esta valoración sin nota vinculada?',{papelera:false}))return;
 if(S!==estado||ui.archivo||r.actividadId||!permitirPeriodoDocente(r.periodoId))return;
 S.valoracionesFlexibles=flexRegistros().filter(x=>x.id!==id);guardar();flexHistorial();
}

function flexActividades(r){return S.planillas.filter(p=>p.grupoId===r.grupoId&&p.periodoId===r.periodoId).flatMap(p=>p.criterios.flatMap(c=>c.actividades.filter(a=>!a.rubricaId&&nota(a.id,r.alumnoId)==null).map(a=>({id:a.id,nombre:nombreArea(p.areaId)+' · '+a.nombre}))));}

function flexVincular(id){
 const r=porId(flexRegistros(),id);if(!r||ui.archivo||r.nota==null||r.actividadId||!permitirPeriodoDocente(r.periodoId))return;
 const acts=flexActividades(r);if(!acts.length)return aviso('No hay actividades de nota directa con casilla vacía en ese grupo y periodo.','error');
 const opciones=acts.map(a=>`<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join('');
 abrirModal(`<h2>Enviar nota a planilla</h2><p>${esc(r.alumno)} · ${esc(r.nota)}. No se reemplazan notas existentes.</p><label>Actividad<select id="flex-act"><option value="">Seleccionar…</option>${opciones}</select></label><div class="botones">${flexBoton('Cancelar','flexHistorial()')}${flexBoton('Confirmar nota',`flexEnviar('${esc(id)}')`,'primario')}</div>`);
}

async function flexEnviar(id){
 const r=porId(flexRegistros(),id),estado=S,act=document.getElementById('flex-act')?.value;
 const valido=()=>r&&!ui.archivo&&!r.actividadId&&r.nota!=null&&r.min===+S.config.escalaMin&&r.max===+S.config.escalaMax&&alumnosDe(r.grupoId).some(a=>a.id===r.alumnoId)&&!periodoCerradoDocente(r.periodoId)&&flexActividades(r).some(a=>a.id===act);
 if(!valido())return aviso('Actividad, periodo o escala no compatible.','error');
 if(!await respaldarAntesDeCambiar()||S!==estado||!valido())return;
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
