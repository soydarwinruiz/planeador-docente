// Competencias vinculadas de manera explícita a actividades, sin inferir aprendizajes automáticamente.
function contextoCompetenciaDocente(){
  const c=ui.competenciaDocente||={grupoId:S.grupos[0]?.id||'',areaId:'',periodoId:S.config.periodos[0]?.id||''};
  if(!porId(S.grupos,c.grupoId))c.grupoId=S.grupos[0]?.id||'';
  const areas=areasDeGrupo(c.grupoId);if(!porId(areas,c.areaId))c.areaId=areas[0]?.id||'';
  if(!porId(S.config.periodos,c.periodoId))c.periodoId=S.config.periodos[0]?.id||'';return c;
}
function actividadesCompetenciaDocente(c){return S.planillas.filter(p=>p.grupoId===c.grupoId&&p.areaId===c.areaId&&p.periodoId===c.periodoId).flatMap(p=>p.criterios.flatMap(cr=>cr.actividades.map(a=>({a,cr}))));}
function resultadoCompetenciaDocente(c,alumnoId){
  const acts=actividadesCompetenciaDocente(c).filter(({a})=>(c.actividades||[]).includes(a.id));
  const vals=acts.map(({a})=>nota(a.id,alumnoId)).filter(n=>n!=null&&Number.isFinite(n));
  return {promedio:vals.length?vals.reduce((s,n)=>s+n,0)/vals.length:null,evaluadas:vals.length,total:acts.length};
}
function resumenCompetenciaDocente(c){
  const rs=alumnosDe(c.grupoId).map(a=>resultadoCompetenciaDocente(c,a.id)),v=rs.filter(r=>r.promedio!=null);
  const cualitativas=new Set(resumenObservadoTiza(c).map(x=>x.alumnoId));
  const con=alumnosDe(c.grupoId).filter((a,i)=>rs[i].promedio!=null||cualitativas.has(a.id)).length;
  return {alumnos:rs.length,conEvidencia:con,sinEvidencia:rs.length-con,bajo:v.filter(r=>redondear(r.promedio)<+S.config.notaAprobacion).length,promedio:v.length?v.reduce((s,r)=>s+r.promedio,0)/v.length:null,actividades:actividadesCompetenciaDocente(c).filter(({a})=>(c.actividades||[]).includes(a.id)).length};
}
function competenciasEnContextoDocente(c){return (S.competenciasDocente||[]).filter(x=>x.grupoId===c.grupoId&&x.areaId===c.areaId&&x.periodoId===c.periodoId);}
RENDERS.competenciasDocente=()=>{
  const c=contextoCompetenciaDocente(),lista=competenciasEnContextoDocente(c);
  return '<div class="cabecera"><div><h1>Competencias y evidencias</h1><p class="sub">Relaciona aprendizajes, referentes, planeaciones y actividades evaluadas.</p></div><div class="acciones">'+(!ui.archivo?'<button class="btn primario" onclick="editarCompetenciaDocente()">Nueva competencia</button><button class="btn" onclick="importarReferenteCompetencia()">Desde referentes</button>':'')+'<button class="btn" onclick="abrirAnalisisTiza(ui.competenciaDocente)">Mapa de aprendizaje</button><button class="btn" onclick="exportarCompetenciasDocente()">Excel</button><button class="btn ia" onclick="abrirAsistenteContextual()">IA local</button></div></div><div class="tarjeta filtros"><label>Grupo<select onchange="ui.competenciaDocente.grupoId=this.value;ui.competenciaDocente.areaId=\'\';render()">'+opcionesGrupos(c.grupoId,'Selecciona')+'</select></label><label>Área<select onchange="ui.competenciaDocente.areaId=this.value;render()">'+opcionesAreas(c.areaId,'Selecciona',areasDeGrupo(c.grupoId))+'</select></label><label>Periodo<select onchange="ui.competenciaDocente.periodoId=this.value;render()">'+opcionesPeriodos(c.periodoId)+'</select></label></div><p class="ayuda">Promedio simple de las actividades vinculadas con notas reales. El indicador también reconoce observaciones cualitativas sin asignarles una nota. Este indicador no reemplaza la nota del SIEE ni prueba por sí solo el dominio de una competencia.</p>'+ (lista.length?lista.map(x=>{
    const r=resumenCompetenciaDocente(x);
    return '<div class="tarjeta"><div class="cabecera"><div><h2>'+esc(x.nombre)+'</h2><p>'+esc(x.referente||'')+'</p></div><div class="fila"><button class="btn" onclick="verCompetenciaDocente(\''+esc(x.id)+'\')">Ver estudiantes</button>'+(!ui.archivo?'<button class="btn" onclick="editarCompetenciaDocente(\''+esc(x.id)+'\')">Vincular evidencias</button><button class="btn" onclick="eliminarCompetenciaDocente(\''+esc(x.id)+'\')">Eliminar</button>':'')+'</div></div><div class="fila"><span class="chip">'+r.conEvidencia+'/'+r.alumnos+' con evidencia</span><span class="chip">'+r.bajo+' bajo el umbral</span><span class="chip">'+r.actividades+' actividades</span><span class="chip">Promedio '+esc(fmtNota(r.promedio))+'</span></div><p>'+esc(x.evidencia||'')+'</p></div>';
  }).join(''):'<div class="tarjeta vacio">No hay competencias registradas para esta selección.</div>');
};
function editarCompetenciaDocente(id='',sugerencia='',planId=''){
  if(ui.archivo)return;const c=contextoCompetenciaDocente(),x=id?porId(S.competenciasDocente,id):{...c,nombre:sugerencia,referente:sugerencia,evidencia:'',actividades:[],planeaciones:[]};
  if(!x||!porId(S.grupos,x.grupoId)||!porId(S.areas,x.areaId)||!porId(S.config.periodos,x.periodoId))return aviso('Configura grupo, área y periodo.','error');
  const acts=actividadesCompetenciaDocente(x),planes=S.planeaciones.filter(p=>!p.enBanco&&p.grupoId===x.grupoId&&p.areaId===x.areaId&&p.periodoId===x.periodoId);
  if(!id && planId && porId(planes,planId)) x.planeaciones=[planId];
  ui.borradorCompetenciaDocente={estado:S,x:structuredClone(x),id};
  abrirModal('<h2>Competencia o aprendizaje esperado</h2><label>Nombre<input id="cd-nombre" value="'+esc(x.nombre||'')+'"></label><label>Estándar, DBA o referente<textarea id="cd-referente">'+esc(x.referente||'')+'</textarea></label><label>Evidencia observable<textarea id="cd-evidencia">'+esc(x.evidencia||'')+'</textarea></label><h3>Actividades evaluativas vinculadas</h3>'+(acts.length?acts.map(({a,cr})=>'<label><input type="checkbox" data-cd-act="'+esc(a.id)+'" '+((x.actividades||[]).includes(a.id)?'checked':'')+'> '+esc(cr.nombre+' · '+a.nombre+(a.rubricaId?' · '+(porId(S.rubricas,a.rubricaId)?.nombre||'Instrumento'):''))+'</label>').join(''):'<p>Primero crea actividades en Programación evaluativa.</p>')+'<h3>Planeaciones (trazabilidad)</h3>'+planes.map(p=>'<label><input type="checkbox" data-cd-plan="'+esc(p.id)+'" '+((x.planeaciones||[]).includes(p.id)?'checked':'')+'> '+esc(p.titulo||'Planeación')+'</label>').join('')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarCompetenciaDocente()">Guardar</button></div>',{ancho:true});
}
function guardarCompetenciaDocente(){
  const b=ui.borradorCompetenciaDocente;if(!b||b.estado!==S||ui.archivo)return;
  const nombre=document.getElementById('cd-nombre').value.trim();if(!nombre)return aviso('Escribe la competencia.','error');
  const x={...b.x,id:b.id||uid(),nombre,referente:document.getElementById('cd-referente').value.trim(),evidencia:document.getElementById('cd-evidencia').value.trim(),actividades:[...document.querySelectorAll('[data-cd-act]:checked')].map(e=>e.dataset.cdAct),planeaciones:[...document.querySelectorAll('[data-cd-plan]:checked')].map(e=>e.dataset.cdPlan)};
  if(!porId(S.grupos,x.grupoId)||!porId(S.areas,x.areaId)||!porId(S.config.periodos,x.periodoId))return aviso('El contexto cambió.','error');
  if(b.id){const i=S.competenciasDocente.findIndex(c=>c.id===b.id);if(i<0)return;S.competenciasDocente[i]=x;}else (S.competenciasDocente||=[]).push(x);
  delete ui.borradorCompetenciaDocente;guardar();cerrarModal();render();
}
async function eliminarCompetenciaDocente(id){if(ui.archivo)return;if(await confirmar('¿Eliminar este vínculo curricular? No se borrarán notas.')){S.competenciasDocente=S.competenciasDocente.filter(x=>x.id!==id);guardar();render();}}
function importarReferenteCompetencia(){
  if(ui.archivo)return;const c=contextoCompetenciaDocente(),g=porId(S.grupos,c.grupoId),area=areaReferenteDe(c.areaId);
  if(!g||!area)return aviso('No hay referentes oficiales cargados para esta área. Puedes registrarlos manualmente.','error');
  const r=unidadesCobertura(area,g.grado,'');ui.referentesCompetencia=r;
  abrirModal('<h2>Elegir referente curricular</h2><p>Se carga como texto de referencia. Verifica su correspondencia con las evidencias.</p><div style="max-height:55vh;overflow:auto">'+r.map((x,i)=>'<p><button class="btn pequeno" onclick="usarReferenteCompetencia('+i+')">Usar</button> '+esc(x.tipo+' · '+x.texto)+'</p>').join('')+'</div><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button></div>',{ancho:true});
}
function usarReferenteCompetencia(i){const r=ui.referentesCompetencia?.[i];if(r)editarCompetenciaDocente('',r.texto);}
function verCompetenciaDocente(id){
  const c=porId(S.competenciasDocente,id);if(!c)return;
  abrirModal('<h2>'+esc(c.nombre)+'</h2><p>'+esc(c.evidencia||'')+'</p><div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Estudiante</th><th>Evidencias calificadas</th><th>Promedio</th><th>Indicador</th></tr></thead><tbody>'+alumnosDe(c.grupoId).map(a=>{const r=resultadoCompetenciaDocente(c,a.id);return '<tr><td>'+esc(nombreAlumno(a))+'</td><td>'+r.evaluadas+'/'+r.total+'</td><td>'+esc(fmtNota(r.promedio))+'</td><td>'+esc(r.promedio==null?(NIVELES_RUTA[resumenObservadoTiza(c,a.id)[0]?.nivel]||'Sin evidencia'):redondear(r.promedio)<+S.config.notaAprobacion?'Revisar/reforzar':'Alcanza umbral en lo evaluado')+'</td></tr>';}).join('')+'</tbody></table></div><h3>Planeaciones vinculadas</h3>'+(c.planeaciones||[]).map(id=>{const p=porId(S.planeaciones,id);return p?'<button class="btn" onclick="cerrarModal();editarPlaneacion(\''+esc(p.id)+'\')">'+esc(p.titulo)+'</button>':'';}).join('')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>',{ancho:true});
}
function exportarCompetenciasDocente(){const c=contextoCompetenciaDocente(),filas=competenciasEnContextoDocente(c).flatMap(x=>alumnosDe(c.grupoId).map(a=>{const r=resultadoCompetenciaDocente(x,a.id);return [nombreAlumno(a),x.nombre,x.referente||'',r.evaluadas,r.total,r.promedio??'',NIVELES_RUTA[resumenObservadoTiza(x,a.id)[0]?.nivel]||''];}));exportarExcel('Competencias '+nombreGrupoId(c.grupoId),[['Estudiante','Competencia','Referente','Calificadas','Vinculadas','Promedio','Última observación'],...filas]);}
// Editor visual de bloques, tablas y vista previa.
RENDERS.documentosDocente=()=>{
  const lista=S.documentosDocente||[];
  return '<div class="cabecera"><div><h1>Editor de documentos</h1><p class="sub">Informes, actas, guías y formatos propios con vista previa.</p></div><div class="acciones">'+(!ui.archivo?'<button class="btn primario" onclick="nuevoDocumentoDocente()">Nuevo documento</button><button class="btn" onclick="nuevoDocumentoDocente(\'acta\')">Modelo de acta</button><button class="btn" onclick="nuevoDocumentoDocente(\'guia\')">Modelo de guía</button>':'')+'</div></div>'+(lista.length?'<div class="ins-banco-grid">'+lista.map(d=>'<article class="tarjeta" data-tiza-contexto="documento" data-tiza-id="'+esc(d.id)+'"><h3>'+esc(d.titulo)+'</h3><p class="ayuda">'+(d.plantilla?'Plantilla reutilizable · ':'')+d.secciones.length+' bloques</p><div class="fila"><button class="btn" onclick="editarDocumentoDocente(\''+esc(d.id)+'\')">'+(ui.archivo?'Consultar':'Editar')+'</button><button class="btn" onclick="exportarDocumentoDocente(\''+esc(d.id)+'\',\'word\')">Word</button><button class="btn" onclick="exportarDocumentoDocente(\''+esc(d.id)+'\',\'pdf\')">PDF</button>'+(!ui.archivo?'<button class="btn" onclick="duplicarDocumentoDocente(\''+esc(d.id)+'\')">Duplicar</button><button class="btn" onclick="eliminarDocumentoDocente(\''+esc(d.id)+'\')">Eliminar</button>':'')+'</div></article>').join('')+'</div>':'<div class="tarjeta vacio">Crea un documento para empezar.</div>');
};
function nuevoDocumentoDocente(tipo=''){
  if(ui.archivo)return;const tit=tipo==='acta'?'Acta de reunión':tipo==='guia'?'Guía de aprendizaje':'Documento nuevo',nombres=tipo==='acta'?['Objetivo y asistentes','Desarrollo','Acuerdos y responsables','Firmas']:tipo==='guia'?['Propósito','Actividades','Evidencias y evaluación']:['Introducción','Desarrollo'];
  abrirBorradorDocumentoDocente({id:'',titulo:tit,subtitulo:'',horizontal:false,plantilla:false,secciones:nombres.map(t=>({tipo:'texto',titulo:t,texto:''}))});
}
function editarDocumentoDocente(id){const d=porId(S.documentosDocente||[],id);if(d)abrirBorradorDocumentoDocente(structuredClone(d));}
function abrirBorradorDocumentoDocente(d){ui.docEditor={estado:S,d};dibujarEditorDocente();}
function textoTablaDocente(b){return (b.tabla||'').split(/\r?\n/).filter(l=>l.trim()).slice(0,101).map(l=>l.split('\t').slice(0,12));}
function htmlDocumentoDocente(d){
  return '<article class="doc-papel"><p>'+esc(S.config.institucion||'')+'</p><h1>'+esc(d.titulo||'Sin título')+'</h1><p>'+esc(d.subtitulo||'')+'</p>'+d.secciones.map((b,i)=>{
    const f=b.tipo==='tabla'?textoTablaDocente(b):[];
    return '<section><h2>'+(i+1)+'. '+esc(b.titulo||'Sección')+'</h2>'+(b.tipo==='tabla'?(f.length?'<table><thead><tr>'+f[0].map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+f.slice(1).map(r=>'<tr>'+f[0].map((_,i)=>'<td>'+esc(r[i]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Tabla sin contenido.</p>'):'<p style="white-space:pre-wrap">'+esc(b.texto||'')+'</p>')+'</section>';
  }).join('')+'</article>';
}
function dibujarEditorDocente(){
  const d=ui.docEditor?.d;if(!d)return;const ro=ui.archivo?'readonly':'';
  abrirModal('<h2>Editor de documentos</h2><div class="doc-editor-grid"><div><label>Título<input value="'+esc(d.titulo)+'" oninput="cambiarDocumentoDocente(\'titulo\',this.value)" '+ro+'></label><label>Subtítulo<input value="'+esc(d.subtitulo||'')+'" oninput="cambiarDocumentoDocente(\'subtitulo\',this.value)" '+ro+'></label><label><input type="checkbox" '+(d.horizontal?'checked':'')+' onchange="cambiarDocumentoDocente(\'horizontal\',this.checked)" '+(ro?'disabled':'')+'> Horizontal</label><label><input type="checkbox" '+(d.plantilla?'checked':'')+' onchange="cambiarDocumentoDocente(\'plantilla\',this.checked)" '+(ro?'disabled':'')+'> Conservar como plantilla al cambiar de año (sin datos personales)</label>'+d.secciones.map((b,i)=>'<div class="tarjeta"><div class="fila"><b>Bloque '+(i+1)+'</b>'+(!ro?'<button class="btn pequeno" onclick="moverBloqueDocumento('+i+',-1)">↑</button><button class="btn pequeno" onclick="moverBloqueDocumento('+i+',1)">↓</button><button class="btn pequeno" onclick="borrarBloqueDocumento('+i+')">Quitar</button>':'')+'</div><label>Título<input value="'+esc(b.titulo||'')+'" oninput="cambiarBloqueDocumento('+i+',\'titulo\',this.value)" '+ro+'></label>'+ (b.tipo==='tabla'?'<label>Tabla: columnas separadas por tabulación, primera fila encabezados.<textarea rows="5" oninput="cambiarBloqueDocumento('+i+',\'tabla\',this.value)" '+ro+'>'+esc(b.tabla||'')+'</textarea></label>':'<label>Texto<textarea rows="5" oninput="cambiarBloqueDocumento('+i+',\'texto\',this.value)" '+ro+'>'+esc(b.texto||'')+'</textarea></label>')+'</div>').join('')+(!ro?'<div class="fila"><button class="btn" onclick="agregarBloqueDocumento(\'texto\')">＋ Texto</button><button class="btn" onclick="agregarBloqueDocumento(\'tabla\')">＋ Tabla</button></div>':'')+'</div><div><h3>Vista previa</h3><div id="doc-vista">'+htmlDocumentoDocente(d)+'</div></div></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar sin guardar</button>'+(!ro?'<button class="btn primario" onclick="guardarDocumentoDocente()">Guardar</button>':'')+'</div>',{ancho:true});
}
function cambiarDocumentoDocente(k,v){if(ui.archivo)return;ui.docEditor.d[k]=v;document.getElementById('doc-vista').innerHTML=htmlDocumentoDocente(ui.docEditor.d);}
function cambiarBloqueDocumento(i,k,v){if(ui.archivo)return;ui.docEditor.d.secciones[i][k]=v;document.getElementById('doc-vista').innerHTML=htmlDocumentoDocente(ui.docEditor.d);}
function moverBloqueDocumento(i,d){if(ui.archivo)return;const l=ui.docEditor.d.secciones,j=i+d;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];dibujarEditorDocente();}
function borrarBloqueDocumento(i){if(ui.archivo)return;ui.docEditor.d.secciones.splice(i,1);dibujarEditorDocente();}
function agregarBloqueDocumento(tipo){if(ui.archivo)return;const l=ui.docEditor.d.secciones;if(l.length>=50)return aviso('Máximo 50 bloques.','error');l.push({tipo,titulo:tipo==='tabla'?'Tabla':'Sección',texto:'',tabla:tipo==='tabla'?'Columna 1\tColumna 2\n\t':''});dibujarEditorDocente();}
function guardarDocumentoDocente(){const b=ui.docEditor;if(!b||b.estado!==S||ui.archivo)return;const d=b.d;if(!d.titulo.trim())return aviso('Escribe un título.','error');d.id||=uid();d.modificada=new Date().toISOString();const lista=S.documentosDocente||=[],i=lista.findIndex(x=>x.id===d.id);if(i<0)lista.push(structuredClone(d));else lista[i]=structuredClone(d);delete ui.docEditor;guardar();cerrarModal();ir('documentosDocente');}
function duplicarDocumentoDocente(id){if(ui.archivo)return;const d=porId(S.documentosDocente,id);if(d)abrirBorradorDocumentoDocente({...structuredClone(d),id:'',titulo:d.titulo+' (copia)'});}
async function eliminarDocumentoDocente(id){if(ui.archivo)return;if(await confirmar('¿Eliminar el documento?')){S.documentosDocente=S.documentosDocente.filter(d=>d.id!==id);guardar();render();}}
async function exportarDocumentoDocente(id,tipo){
  const d=porId(S.documentosDocente,id);if(!d)return;
  try{let r;
    if(tipo==='pdf'){const html='<!doctype html><html lang="es"><meta charset="utf-8"><style>@page{margin:15mm}body{font:11pt Arial;color:#182a39}h1{font-size:20pt}h2{font-size:14pt;break-after:avoid}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #aab5bf;padding:5px;overflow-wrap:anywhere}th{background:#e4ecf3}tr{break-inside:avoid}thead{display:table-header-group}</style>'+htmlDocumentoDocente(d)+'</html>';r=await api.guardarPDF({nombre:d.titulo,html,horizontal:!!d.horizontal});}
    else{const secciones=d.secciones.map(b=>{if(b.tipo!=='tabla')return {titulo:b.titulo||'Sección',texto:b.texto||''};const f=textoTablaDocente(b),cab=f[0]||['Columna'];return {titulo:b.titulo||'Tabla',tabla:{columnas:cab.map(t=>({t,ancho:100/cab.length})),filas:f.slice(1).map(r=>cab.map((_,i)=>r[i]||''))}};});r=await api.exportarWordCurricular('informe',d.titulo,{config:S.config,titulo:d.titulo,subtitulo:d.subtitulo||'',secciones,horizontal:!!d.horizontal});}
    if(r.ok)aviso('Documento exportado','ok');else if(r.error)aviso(r.error,'error');
  }catch(e){aviso(e.message,'error');}
}
// Asistente transversal: solo IA local, agregados y borradores revisables.
function resumenIAContextoDocente(c){
  const pl=S.planillas.filter(p=>(!c.grupoId||p.grupoId===c.grupoId)&&(!c.areaId||p.areaId===c.areaId)&&(!c.periodoId||p.periodoId===c.periodoId));
  const resumen=pl.flatMap(p=>p.criterios.flatMap(cr=>cr.actividades.map(a=>{const ns=alumnosDe(p.grupoId).map(al=>nota(a.id,al.id)).filter(n=>n!=null);return {actividad:a.nombre,area:nombreArea(p.areaId),evaluados:ns.length,matriculados:alumnosDe(p.grupoId).length,bajo:ns.filter(n=>redondear(n)<+S.config.notaAprobacion).length,promedio:ns.length?Math.round(ns.reduce((s,n)=>s+n,0)*100/ns.length)/100:null};}))).slice(0,60);
  const comp=(S.competenciasDocente||[]).filter(x=>(!c.grupoId||x.grupoId===c.grupoId)&&(!c.areaId||x.areaId===c.areaId)&&(!c.periodoId||x.periodoId===c.periodoId)).map(x=>({competencia:x.nombre,referente:x.referente,...resumenCompetenciaDocente(x)})).slice(0,30);
  return {anio:S.config.anio,grado:porId(S.grupos,c.grupoId)?.grado||'',area:c.areaId?nombreArea(c.areaId):'Todas',periodo:nombrePeriodo(c.periodoId),escala:[S.config.escalaMin,S.config.escalaMax],aprobacion:S.config.notaAprobacion,actividades:resumen,competencias:comp,limite:'Hasta 60 actividades y 30 competencias. Sin nombres ni notas individuales.'};
}
RENDERS.asistenteDocente=()=>'<div class="cabecera"><div><h1>Asistente de IA local</h1><p class="sub">Consulta resultados y prepara borradores sin recurrir a un proveedor externo.</p></div></div><div class="tarjeta"><p>Requiere la IA integrada instalada en Tiza.</p><button class="btn primario" onclick="abrirAsistenteContextual()">Iniciar consulta</button><button class="btn" onclick="ir(\'configuracion\')">Configuración</button></div>';
function abrirAsistenteContextual(){
  if(ui.archivo)return aviso('Vuelve al año activo para preparar borradores.','error');
  const c=ui.vista==='competenciasDocente'?contextoCompetenciaDocente():ui.vista==='calificaciones'?ui.cal:ui.vista==='seguimiento'?ui.seg:{};
  abrirModal('<h2>Asistente pedagógico local</h2><p>Revisa los datos antes de consultar. La IA no modifica registros ni notas.</p><div class="rejilla r2"><label>Grupo<select id="ad-grupo">'+opcionesGrupos(c?.grupoId||'','Todos')+'</select></label><label>Área<select id="ad-area">'+opcionesAreas(c?.areaId||'','Todas')+'</select></label><label>Periodo<select id="ad-per">'+opcionesPeriodos(c?.periodoId||'','Todos')+'</select></label></div><label>Consulta<textarea id="ad-pregunta" rows="4" placeholder="Analiza dificultades y sugiere un plan de refuerzo."></textarea></label><label><input type="checkbox" id="ad-incluir" checked> Incluir agregados de notas y competencias</label><div class="fila"><button class="btn" onclick="vistaContextoAsistente()">Revisar datos</button><button id="ad-generar" class="btn ia" onclick="consultarAsistenteDocente()">Consultar IA local</button></div><pre id="ad-contexto" style="white-space:pre-wrap;max-height:25vh;overflow:auto"></pre><div id="ad-resultado"></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>',{ancho:true});
}
function datosAsistenteDocente(){return {grupoId:document.getElementById('ad-grupo').value,areaId:document.getElementById('ad-area').value,periodoId:document.getElementById('ad-per').value};}
function vistaContextoAsistente(){document.getElementById('ad-contexto').textContent=document.getElementById('ad-incluir').checked?JSON.stringify(resumenIAContextoDocente(datosAsistenteDocente()),null,2):'No se enviarán datos académicos.';}
async function consultarAsistenteDocente(){
  if(ui.archivo)return;const estado=S,b=document.getElementById('ad-generar'),q=document.getElementById('ad-pregunta').value.trim().slice(0,4000);if(!q)return aviso('Escribe tu consulta.','error');
  const ctx=document.getElementById('ad-incluir').checked?resumenIAContextoDocente(datosAsistenteDocente()):{},out=document.getElementById('ad-resultado');b.disabled=true;out.textContent='Consultando el modelo local…';
  try{const e=await api.iaLocalEstado();if(!e.instalado)throw Error('Instala el motor y modelo local en Configuración → Inteligencia artificial.');
    const r=await api.sugerirIA({ia:{proveedor:'local',local:S.config.ia.local||e.nombre},tarea:'asistenteDocente',contexto:JSON.stringify({pregunta:q,datos:ctx})});
    if(S!==estado||!out.isConnected)return;if(!r.ok)throw Error(r.error||'No se pudo generar la respuesta.');
    const texto=typeof r.datos?.respuesta==='string'?r.datos.respuesta.slice(0,24000):'';if(!texto)throw Error('La respuesta no contiene texto utilizable.');
    const secciones=Array.isArray(r.datos.secciones)?r.datos.secciones.slice(0,20).map(s=>({tipo:'texto',titulo:String(s?.titulo||'Sección').slice(0,200),texto:String(s?.texto||'').slice(0,10000)})):[];
    ui.respuestaAsistenteDocente={estado,titulo:String(r.datos.titulo||'Propuesta pedagógica').slice(0,200),secciones};
    out.innerHTML='<h3>Respuesta para revisar</h3><textarea id="ad-texto" rows="12">'+esc(texto)+'</textarea><p class="ayuda">Contrasta los resultados con los datos y el SIEE.</p><button class="btn" onclick="documentoDesdeAsistente()">Abrir borrador en editor</button>';
  }catch(e){if(out.isConnected)out.textContent=e.message;}finally{if(b.isConnected)b.disabled=false;}
}
function documentoDesdeAsistente(){const r=ui.respuestaAsistenteDocente;if(!r||r.estado!==S||ui.archivo)return;const texto=document.getElementById('ad-texto')?.value||'';abrirBorradorDocumentoDocente({id:'',titulo:r.titulo,subtitulo:'Borrador revisable de IA local',horizontal:false,plantilla:false,secciones:[{tipo:'texto',titulo:'Análisis y acciones',texto},...r.secciones]});}

// Diario móvil con firma del último contenido, sin sobrescribir cambios concurrentes.
function diarioMovilDocente(grupoId,areaId,fecha){
  const d=entradaDiario(grupoId,areaId,fecha)||{},r=Object.fromEntries(['logrado','pendiente','novedades','clima'].map(k=>[k,d[k]||'']));return {...r,firma:JSON.stringify(r)};
}
// Auto/coevaluación QR desde el banco. Se congela el instrumento y la escala de esta actividad.
function nivelesFormativosDocente(f){return tipoInstrumento(f.instrumento)==='cotejo'?[{nombre:'No',valor:f.min},{nombre:'Sí',valor:f.max}]:f.instrumento.niveles;}
function opcionesFormativasDocente(f,c){const r=f.instrumento;return nivelesFormativosDocente(f).map((n,i)=>n.nombre+' ('+n.valor+')'+(tipoInstrumento(r)==='rubrica'&&r.descriptores?.[c.id]?.[i]?' · '+r.descriptores[c.id][i]:''));}
function preguntasDesdeInstrumentoDocente(f){
  return f.instrumento.criterios.map(c=>({...preguntaAula(f.modo),enunciado:c.nombre,criterioFormativo:c.id,opciones:opcionesFormativasDocente(f,c),puntos:0}));
}
function dialogoFormativoDocente(id){
  if(ui.archivo)return;const r=porId(S.rubricas,id);if(!r||!nivelesEnEscala(r)||!pesosInstrumentoValidos(r))return aviso('Revisa la escala y los pesos del instrumento.','error');
  abrirModal('<h2>Autoevaluación y coevaluación por QR</h2><p>'+esc(r.nombre)+' · Una pregunta por criterio. En coevaluación cada estudiante valora al siguiente del listado. Se requieren PIN y revisión docente; no se envían notas automáticamente.</p><label>Tipo<select id="fd-modo"><option value="auto">Autoevaluación</option><option value="co">Coevaluación</option></select></label><label>Grupo<select id="fd-grupo">'+opcionesGrupos(S.grupos[0]?.id,'Selecciona')+'</select></label><label>Área<select id="fd-area">'+opcionesAreas(S.areas[0]?.id,'Selecciona')+'</select></label><label>Periodo<select id="fd-per">'+opcionesPeriodos(periodoActual()?.id,'Selecciona')+'</select></label><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="crearFormativoDocente(\''+esc(id)+'\')">Crear actividad</button></div>');
}
function crearFormativoDocente(id){
  if(ui.archivo)return;const r=porId(S.rubricas,id),modo=document.getElementById('fd-modo').value,grupoId=document.getElementById('fd-grupo').value,areaId=document.getElementById('fd-area').value,periodoId=document.getElementById('fd-per').value,g=porId(S.grupos,grupoId);
  if(!r||!g||!porId(areasDeGrupo(grupoId),areaId)||!porId(S.config.periodos,periodoId)||!['auto','co'].includes(modo)||!nivelesEnEscala(r)||!pesosInstrumentoValidos(r))return aviso('Completa grupo, área, periodo e instrumento válido.','error');
  if(alumnosDe(grupoId).length<(modo==='co'?2:1))return aviso('No hay suficientes participantes.','error');
  const f={modo,instrumento:structuredClone(r),min:+S.config.escalaMin,max:+S.config.escalaMax};
  const p={id:uid(),titulo:(modo==='auto'?'Autoevaluación · ':'Coevaluación · ')+r.nombre,grupoId,areaId,periodoId,grado:+g.grado,creada:new Date().toISOString(),modificada:new Date().toISOString(),respuestas:{},abiertas:{},preguntas:preguntasDesdeInstrumentoDocente(f),instrumentoFormativo:f,actividadId:''};
  configurarActividad(p,'actividad');p.instrucciones='Responde todos los criterios con sinceridad. La valoración es formativa y se revisa con tu docente. No se convierte automáticamente en nota.';
  S.pruebas.push(p);guardar();cerrarModal();ui.qrOp={pin:true,barajar:false};abrirActividad(p.id,'celulares');
}
function preguntasFormativasValidas(p){
  const f=p.instrumentoFormativo;if(!f)return true;const r=f.instrumento;
  return p.preguntas.length===r.criterios.length&&r.criterios.every(c=>p.preguntas.filter(q=>q.criterioFormativo===c.id&&q.tipo===f.modo&&q.enunciado===c.nombre&&q.puntos===0&&JSON.stringify(q.opciones)===JSON.stringify(opcionesFormativasDocente(f,c))).length===1);
}
function resultadosFormativosDocente(p){
  const f=p.instrumentoFormativo;if(!f||!preguntasFormativasValidas(p))return [];
  const r=f.instrumento,rs=[],niv=nivelesFormativosDocente(f);
  for(const [id,ent] of Object.entries(p.registros||{})){
    if(!ent.entregado)continue;const destino=f.modo==='co'?p.paresActividad?.[id]:id;if(!destino||(f.modo==='co'&&destino===id))continue;
    let sum=0,pesos=0,completa=true;
    for(const c of r.criterios){const q=p.preguntas.find(q=>q.criterioFormativo===c.id),v=ent.valores?.[q.id],i=typeof v==='string'&&v!==''?+v:NaN;
      if(!Number.isInteger(i)||i<0||i>=niv.length){completa=false;break;}
      const valor=niv[i].valor,peso=pesoInstrumento(c);if(!Number.isFinite(valor)||!Number.isFinite(peso)||peso<=0){completa=false;break;}sum+=valor*peso;pesos+=peso;}
    rs.push({evaluador:id,destino,nota:completa&&pesos>0?sum/pesos:null});
  }return rs;
}
function informeFormativoDocente(p){
  const rs=resultadosFormativosDocente(p),f=p.instrumentoFormativo;
  if(!preguntasFormativasValidas(p))return '<div class="alerta error">La actividad no coincide con la fotografía del instrumento.</div>';
  const nombre=id=>porId(S.alumnos,id)?nombreAlumno(porId(S.alumnos,id)):'Participante no disponible';
  return '<div class="tarjeta"><h2>'+esc(f.modo==='auto'?'Autoevaluación':'Coevaluación')+' · propuestas</h2><p class="ayuda">Promedio ponderado con la escala congelada. No es una nota oficial. Las respuestas incompletas no generan propuesta.</p><div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Evaluador</th><th>Evaluado</th><th>Propuesta</th></tr></thead><tbody>'+rs.map(r=>'<tr><td>'+esc(nombre(r.evaluador))+'</td><td>'+esc(nombre(r.destino))+'</td><td>'+esc(r.nota==null?'Incompleta':r.nota.toFixed(2))+'</td></tr>').join('')+'</tbody></table></div><button class="btn" onclick="exportarFormativoDocente(\''+esc(p.id)+'\')">Excel</button>'+(!ui.archivo?'<button class="btn primario" onclick="revisarFormativoDocente(\''+esc(p.id)+'\')">Revisar y aplicar notas</button>':'')+'</div>';
}
function exportarFormativoDocente(id){
  const p=porId(S.pruebas,id);if(!p)return;const nombre=id=>porId(S.alumnos,id)?nombreAlumno(porId(S.alumnos,id)):'No disponible';
  exportarExcel(p.titulo,[['Evaluador','Evaluado','Propuesta'],...resultadosFormativosDocente(p).map(r=>[nombre(r.evaluador),nombre(r.destino),r.nota??''])]);
}
function revisarFormativoDocente(id){
  if(ui.archivo)return;const p=porId(S.pruebas,id),pl=p&&buscarPlanilla(p.grupoId,p.areaId,p.periodoId);if(!pl||!permitirPeriodoDocente(p.periodoId))return aviso('Configura una planilla abierta para este grupo, área y periodo.','error');
  if(p.instrumentoFormativo.min!==+S.config.escalaMin||p.instrumentoFormativo.max!==+S.config.escalaMax)return aviso('La escala cambió; revisa las propuestas manualmente.','error');
  const rs=resultadosFormativosDocente(p).filter(r=>r.nota!=null&&alumnoDeGrupo(p.grupoId,r.destino)),acts=pl.criterios.flatMap(c=>c.actividades).filter(a=>!a.rubricaId);
  ui.revisionFormativa={estado:S,p,rs};abrirModal('<h2>Revisión docente de valoraciones</h2><p>Solo se guardarán las filas que apruebes en una actividad de nota directa del mismo periodo. Las notas previas se conservan.</p><label>Actividad<select id="rf-act"><option value="">Selecciona…</option>'+acts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.nombre)+'</option>').join('')+'</select></label><div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Estudiante</th><th>Propuesta</th><th>Aprobación</th></tr></thead><tbody>'+rs.map((r,i)=>'<tr><td>'+esc(nombreAlumno(porId(S.alumnos,r.destino)))+'</td><td>'+esc(r.nota.toFixed(2))+'</td><td><label><input type="checkbox" data-rf="'+i+'"> Aprobar</label></td></tr>').join('')+'</tbody></table></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="aplicarFormativoDocente()">Aplicar seleccionadas</button></div>',{ancho:true});
}
async function aplicarFormativoDocente(){
  const d=ui.revisionFormativa;if(!d||d.estado!==S||ui.archivo)return;const act=document.getElementById('rf-act').value,p=d.p;
  const valido=()=>{const x=actividadPorId(act);return x&&!x.a.rubricaId&&x.pl.grupoId===p.grupoId&&x.pl.areaId===p.areaId&&x.pl.periodoId===p.periodoId&&!periodoCerradoDocente(p.periodoId)&&p.instrumentoFormativo.min===+S.config.escalaMin&&p.instrumentoFormativo.max===+S.config.escalaMax;};
  if(!valido())return aviso('Selecciona una actividad válida.','error');
  const sel=[...document.querySelectorAll('[data-rf]:checked')].map(e=>d.rs[+e.dataset.rf]).filter(Boolean);if(!sel.length)return aviso('Aprueba al menos una propuesta.','error');
  if(new Set(sel.map(r=>r.destino)).size!==sel.length)return aviso('Selecciona una sola propuesta por estudiante.','error');
  if(!await confirmar('¿Aplicar '+sel.length+' propuestas a casillas vacías? Las notas existentes no se reemplazan.',{boton:'Aplicar',peligro:false,papelera:false}))return;
  if(!await respaldarAntesDeCambiar()||S!==d.estado||!valido())return;
  const ahora=resultadosFormativosDocente(p);let n=0;
  for(const r of sel)if(ahora.some(a=>a.evaluador===r.evaluador&&a.destino===r.destino&&a.nota===r.nota)&&nota(act,r.destino)==null&&alumnoDeGrupo(p.grupoId,r.destino)){origenNotas('formativa-qr');registrarNota(act,r.destino,redondear(r.nota));n++;}
  guardar();cerrarModal();render();aviso(n+' notas aprobadas aplicadas a casillas vacías','ok');
}
