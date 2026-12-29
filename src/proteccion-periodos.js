// Fotografía de evaluación por periodo. Los controles y el guardado protegen notas, planillas,
// valoraciones, entregas, recuperaciones y las reglas de cálculo. No bloquea asistencia o diario.
const MAPAS_CIERRE_DOCENTE=['notas','notasRubrica','entregas','fechasEntregas'];
const REGLAS_CIERRE_DOCENTE=['escalaMin','escalaMax','notaAprobacion','decimales','desempenos','faltanteComoMinima','recuperacion'];
function canonCierreDocente(v){
  if(Array.isArray(v))return '['+v.map(canonCierreDocente).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonCierreDocente(v[k])).join(',')+'}';
  return JSON.stringify(v)??'null';
}
function clonarCierreDocente(v){return JSON.parse(JSON.stringify(v));}
function fotoCierreDocente(E,pid){
  const planillas=(E.planillas||[]).filter(p=>p.periodoId===pid);
  const ids=new Set(planillas.flatMap(p=>p.criterios.flatMap(c=>c.actividades.map(a=>a.id))));
  const mapas=Object.fromEntries(MAPAS_CIERRE_DOCENTE.map(k=>[k,Object.fromEntries(Object.entries(E[k]||{}).filter(([id])=>ids.has(id)))]));
  const recuperaciones=Object.fromEntries(Object.entries(E.recuperaciones||{}).filter(([k])=>k.split('|')[2]===pid));
  const reglas=Object.fromEntries(REGLAS_CIERRE_DOCENTE.filter(k=>E.config[k]!==undefined).map(k=>[k,E.config[k]]));
  const periodo=E.config.periodos.find(p=>p.id===pid)||null;
  // El campo ausente mantiene compatibles los cierres anteriores sin evidencias.
  const evidencias=(E.evidenciasAula||[]).filter(r=>r.periodoId===pid);
  return clonarCierreDocente({planillas,mapas,recuperaciones,reglas,periodo,...(evidencias.length?{evidencias}:{})});
}
function cierresAlteradosDocente(E){
  return Object.entries(E.cierresPeriodos||{}).filter(([id,c])=>c?.cerrado&&c.foto&&canonCierreDocente(c.foto)!==canonCierreDocente(fotoCierreDocente(E,id))).map(([id])=>id);
}
function restaurarFotoCierreDocente(E,pid,f){
  const ids=new Set([...E.planillas.filter(p=>p.periodoId===pid),...f.planillas].flatMap(p=>p.criterios.flatMap(c=>c.actividades.map(a=>a.id))));
  E.evidenciasAula=[...(E.evidenciasAula||[]).filter(r=>r.periodoId!==pid),...clonarCierreDocente(f.evidencias||[])];
  E.planillas=[...E.planillas.filter(p=>p.periodoId!==pid),...clonarCierreDocente(f.planillas)];
  for(const k of MAPAS_CIERRE_DOCENTE){const m=E[k]||={};for(const id of ids)delete m[id];Object.assign(m,clonarCierreDocente(f.mapas[k]||{}));}
  for(const k of Object.keys(E.recuperaciones||{}))if(k.split('|')[2]===pid)delete E.recuperaciones[k];
  Object.assign(E.recuperaciones||={},clonarCierreDocente(f.recuperaciones));
  for(const k of REGLAS_CIERRE_DOCENTE){if(Object.hasOwn(f.reglas,k))E.config[k]=clonarCierreDocente(f.reglas[k]);else delete E.config[k];}
  if(f.periodo){const i=E.config.periodos.findIndex(p=>p.id===pid);if(i<0)E.config.periodos.push(clonarCierreDocente(f.periodo));else E.config.periodos[i]=clonarCierreDocente(f.periodo);}
}
function protegerCierresDocente(E,avisar=true){
  const ids=cierresAlteradosDocente(E);
  for(const id of ids)restaurarFotoCierreDocente(E,id,E.cierresPeriodos[id].foto);
  if(ids.length&&avisar&&typeof aviso==='function')aviso('Se impidió modificar los registros de un periodo cerrado. Reábrelo primero.','error');
  return ids.length===0;
}
function periodoCerradoDocente(id,E=S){return !!(id&&E?.cierresPeriodos?.[id]?.cerrado);}
function periodoActividadDocente(actId,E=S){return (E.planillas||[]).find(p=>p.criterios.some(c=>c.actividades.some(a=>a.id===actId)))?.periodoId||'';}
function permitirPeriodoDocente(id){if(!periodoCerradoDocente(id))return true;aviso('El periodo está cerrado. Reábrelo para modificar sus calificaciones.','error');return false;}
function permitirActividadDocente(id){return permitirPeriodoDocente(periodoActividadDocente(id));}
function permitirPlanillaDocente(id){return permitirPeriodoDocente(porId(S.planillas,id)?.periodoId);}
function instrumentoCerradoDocente(id){return S.planillas.some(p=>periodoCerradoDocente(p.periodoId)&&p.criterios.some(c=>c.actividades.some(a=>a.rubricaId===id)));}
function entidadCerradaDocente(campo,id){return [...S.planillas,...(S.evidenciasAula||[])].some(p=>p[campo]===id&&periodoCerradoDocente(p.periodoId));}
function alumnoCerradoDocente(id) {
  return Object.entries(S.cierresPeriodos || {}).some(([pid,c]) => c?.cerrado && (
    MAPAS_CIERRE_DOCENTE.some(k => Object.values(c.foto?.mapas?.[k] || {}).some(m => m && Object.hasOwn(m,id))) ||
    Object.values(c.foto?.recuperaciones || {}).some(m => m && Object.hasOwn(m,id)) ||
    (S.evidenciasAula || []).some(r => r.periodoId === pid && r.alumnoId === id) ||
    (S.valoracionesFlexibles || []).some(r => r.periodoId === pid && r.alumnoId === id)
  ));
}
function gestionarCierresDocente(){
  abrirModal('<h2>Cierre de periodos académicos</h2><p>El cierre protege la programación evaluativa, las calificaciones, valoraciones, entregas, recuperaciones y escala institucional. Asistencia, diario y planeaciones siguen editables. Se crea un respaldo antes de cerrar o reabrir.</p><ul class="lista-simple">'+S.config.periodos.map(p=>{const c=S.cierresPeriodos?.[p.id];return '<li><div><b>'+esc(p.nombre)+'</b><br>'+esc(c?.cerrado?'Cerrado · '+new Date(c.fecha).toLocaleString('es-CO'):'Abierto')+'</div>'+(!ui.archivo?'<button class="btn pequeno" onclick="cambiarCierreDocente(\''+esc(p.id)+'\')">'+(c?.cerrado?'Reabrir':'Cerrar periodo')+'</button>':'')+'</li>';}).join('')+'</ul><details><summary>Historial de cierres y reaperturas</summary><ul>'+[...(S.historialCierres||[])].reverse().slice(0,50).map(c=>'<li>'+esc(c.accion+' · '+c.nombre+' · '+new Date(c.fecha).toLocaleString('es-CO')+' · '+c.motivo)+'</li>').join('')+'</ul></details><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>',{ancho:true});
}
function cambiarCierreDocente(id){
  if(ui.archivo)return;const p=porId(S.config.periodos,id);if(!p)return;const reabrir=periodoCerradoDocente(id);
  let faltan=0;for(const pl of S.planillas.filter(x=>x.periodoId===id))for(const a of pl.criterios.flatMap(c=>c.actividades))faltan+=alumnosDe(pl.grupoId).filter(al=>nota(a.id,al.id)==null).length;
  abrirModal('<h2>'+ (reabrir?'Reabrir ':'Cerrar ')+esc(p.nombre)+'</h2><p>'+(reabrir?'Las calificaciones podrán modificarse nuevamente.':'Hay '+faltan+' casillas sin calificar en las planillas existentes. El cierre no completa ni modifica las notas.')+'</p><label>Motivo o constancia<textarea id="cierre-motivo" maxlength="500"></textarea></label><div class="botones"><button class="btn" onclick="gestionarCierresDocente()">Cancelar</button><button class="btn primario" onclick="confirmarCierreDocente(\''+esc(id)+'\','+reabrir+')">Confirmar</button></div>');
}
async function confirmarCierreDocente(id,reabrir){
  if(ui.archivo||periodoCerradoDocente(id)!==reabrir)return;const p=porId(S.config.periodos,id),motivo=document.getElementById('cierre-motivo')?.value.trim(),estado=S;if(!p||!motivo)return aviso('Escribe el motivo.','error');
  if(!await respaldarAntesDeCambiar()||S!==estado||periodoCerradoDocente(id)!==reabrir)return;
  const fecha=new Date().toISOString();
  if(reabrir)delete S.cierresPeriodos[id];else (S.cierresPeriodos||={})[id]={cerrado:true,fecha,motivo,foto:fotoCierreDocente(S,id),definitivas:S.planillas.filter(pl=>pl.periodoId===id).map(pl=>({id:pl.id,grupoId:pl.grupoId,areaId:pl.areaId,alumnos:alumnosDe(pl.grupoId).map(a=>({id:a.id,nombre:nombreAlumno(a),nota:notaFinal(pl,a.id)}))}))};
  (S.historialCierres||=[]).push({id:uid(),periodoId:id,nombre:p.nombre,accion:reabrir?'Reapertura':'Cierre',fecha,motivo});
  guardar();render();gestionarCierresDocente();aviso(reabrir?'Periodo reabierto':'Periodo cerrado','ok');
}
function vistaCierrePeriodoDocente(c){
  const x=S.cierresPeriodos?.[c.periodoId],pl=x?.definitivas?.find(p=>p.grupoId===c.grupoId&&p.areaId===c.areaId);
  return '<div class="tarjeta"><h2>🔒 Periodo cerrado</h2><p>Fotografía de las notas definitivas al cerrar. No se modifica por cambios posteriores en matrícula. Las notas detalladas permanecen en los registros y pueden exportarse.</p><p class="ayuda">'+esc(x?.motivo||'')+'</p>'+ (pl?'<table class="tabla"><thead><tr><th>Estudiante</th><th>Definitiva al cierre</th></tr></thead><tbody>'+pl.alumnos.map(a=>'<tr><td>'+esc(a.nombre)+'</td><td>'+esc(fmtNota(a.nota))+'</td></tr>').join('')+'</tbody></table>':'<p>No había una planilla para esta selección al cerrar.</p>')+'<button class="btn" onclick="gestionarCierresDocente()">Gestionar cierre</button></div>';
}
if(typeof module!=='undefined'&&module.exports)module.exports={fotoCierreDocente,cierresAlteradosDocente,protegerCierresDocente,periodoCerradoDocente,periodoActividadDocente};
