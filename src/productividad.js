// Herramientas complementarias, apoyadas en los datos y cálculos de Tiza.
function analiticaDocente(periodoId=''){
  return [...S.grupos].sort(ordenGrupos).map(g=>{
    const alumnos=alumnosDe(g.id), areas=areasDeGrupo(g.id), vals=[], evaluados=new Set(), riesgos=new Set();let posibles=0, calificadas=0,presentes=0,registros=0;
    for(const a of alumnos){
      const asi=asistenciaAlumno(a.id,g.id,periodoId?porId(S.config.periodos,periodoId):null);if(asi){registros+=asi.total;presentes+=asi.total-asi.faltas;}
      for(const ar of areas){
        const planillas=S.planillas.filter(p=>p.grupoId===g.id&&p.areaId===ar.id&&(!periodoId||p.periodoId===periodoId));
        const acts=planillas.flatMap(p=>p.criterios.flatMap(c=>c.actividades)); posibles+=acts.length;calificadas+=acts.filter(x=>nota(x.id,a.id)!=null).length;
        if(!acts.some(x=>nota(x.id,a.id)!=null))continue;
        const n=periodoId?(planillas[0]?notaFinal(planillas[0],a.id):null):notaAnual(g.id,ar.id,a.id);
        if(n!=null&&Number.isFinite(n)){vals.push(n);evaluados.add(a.id);if(redondear(n)<+S.config.notaAprobacion)riesgos.add(a.id);}
      }
    }
    return {grupo:nombreGrupo(g),grado:g.grado,alumnos:alumnos.length,evaluados:evaluados.size,riesgos:riesgos.size,promedio:vals.length?vals.reduce((s,n)=>s+n,0)/vals.length:null,cobertura:posibles?Math.round(calificadas*100/posibles):null,asistencia:registros?Math.round(presentes*100/registros):null};
  });
}
function tablaAnalitica(filas){return '<div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Grupo</th><th>Estudiantes</th><th>Con nota</th><th>Con área baja</th><th>Promedio de áreas evaluadas</th><th>Notas registradas</th><th>Asistencia registrada</th></tr></thead><tbody>'+filas.map(r=>'<tr><td>'+esc(r.grupo)+'</td><td>'+r.alumnos+'</td><td>'+r.evaluados+'</td><td>'+r.riesgos+'</td><td>'+esc(r.promedio==null?'—':r.promedio.toFixed(2))+'</td><td>'+(r.cobertura==null?'—':r.cobertura+'%')+'</td><td>'+(r.asistencia==null?'—':r.asistencia+'%')+'</td></tr>').join('')+'</tbody></table></div>';}
async function verAnaliticaDocente(){
  const lista=await api.aniosListar();
  abrirModal('<h2>Analítica académica · '+esc(S.config.anio)+'</h2><p>Promedio de áreas con notas reales; la cobertura es la proporción de casillas calificadas, no la cobertura curricular. La asistencia considera los registros existentes.</p><label>Periodo<select id="analitica-per" onchange="actualizarAnaliticaDocente()"><option value="">Año (acumulado)</option>'+opcionesPeriodos('')+'</select></label><div id="analitica-tabla">'+tablaAnalitica(analiticaDocente())+'</div><label>Comparar con archivo<select id="analitica-archivo" onchange="compararAnaliticaDocente(this.value)"><option value="">Sin comparación</option>'+lista.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.anio)+' · '+esc(m.institucion)+' · '+esc(fechaCorta(m.archivado.slice(0,10)))+'</option>').join('')+'</select></label><div id="analitica-comparacion"></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn" onclick="exportarAnaliticaDocente()">Excel</button></div>',{ancho:true});
}
function actualizarAnaliticaDocente(){document.getElementById('analitica-tabla').innerHTML=tablaAnalitica(analiticaDocente(document.getElementById('analitica-per').value));}
async function compararAnaliticaDocente(id){
  const el=document.getElementById('analitica-comparacion');if(!id){el.innerHTML='';return;}
  try{
    const d=await api.aniosLeer(id),actual=S;let filas,escala;
    try{S=migrar(d);filas=analiticaDocente();escala=S.config.escalaMin+'–'+S.config.escalaMax;}finally{S=actual;}
    el.innerHTML='<h3>Archivo '+esc(d.config.anio)+' (escala '+esc(escala)+')</h3><p>Acumulado del archivo; compara cohortes equivalentes y ten en cuenta escala y cobertura.</p>'+tablaAnalitica(filas);
  }catch(e){el.textContent=e.message;}
}
function exportarAnaliticaDocente(){
  const r=analiticaDocente(document.getElementById('analitica-per').value);
  exportarExcel('Analítica '+S.config.anio,[['Grupo','Estudiantes','Evaluados','Con área baja','Promedio','Cobertura de notas %','Asistencia %'],...r.map(x=>[x.grupo,x.alumnos,x.evaluados,x.riesgos,x.promedio??'',x.cobertura??'',x.asistencia??''])]);
}
function verComisionDocente(){
  const filas=alumnosDe(ui.seg?.grupoId||S.grupos[0]?.id).map(a=>{
    const areas=areasDeGrupo(a.grupoId),con=areas.map(ar=>({ar,n:notaAnual(a.grupoId,ar.id,a.id),completa:S.config.periodos.every(p=>{const pl=buscarPlanilla(a.grupoId,ar.id,p.id);return pl&&pl.criterios.some(c=>c.actividades.some(x=>nota(x.id,a.id)!=null));})}));
    return [nombreAlumno(a),con.filter(x=>x.n!=null&&redondear(x.n)<+S.config.notaAprobacion).map(x=>x.ar.nombre).join(', ')||'—',con.filter(x=>!x.completa).map(x=>x.ar.nombre).join(', ')||'—','Pendiente de decisión institucional'];
  });
  ui.comisionDocente=filas;
  abrirModal('<h2>Comisión de evaluación · '+esc(S.config.anio)+'</h2><p>Resumen de áreas en bajo y periodos sin evidencia. La decisión de promoción corresponde a la comisión y al SIEE, no a Tiza.</p><div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Estudiante</th><th>Áreas bajo mínimo</th><th>Áreas con periodos sin nota</th><th>Decisión</th></tr></thead><tbody>'+filas.map(f=>'<tr>'+f.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn primario" onclick="exportarComisionDocente()">Exportar borrador</button></div>',{ancho:true});
}
async function exportarComisionDocente(){
  const r=await api.exportarWordCurricular('informe','Comisión de evaluación '+S.config.anio,{config:S.config,titulo:'Borrador para comisión de evaluación y promoción',subtitulo:'Revisión institucional · '+S.config.anio,horizontal:true,ident:[['Grupo',nombreGrupoId(ui.seg?.grupoId||S.grupos[0]?.id)]],secciones:[{titulo:'Resultados y decisiones pendientes',tabla:{columnas:[{t:'Estudiante',ancho:28},{t:'Áreas en bajo',ancho:25},{t:'Periodos incompletos',ancho:25},{t:'Decisión',ancho:22}],filas:ui.comisionDocente||[]}}]});if(r.ok)aviso('Borrador exportado','ok');else if(r.error)aviso(r.error,'error');
}
function editarCaracterizacion(id){
  const a=porId(S.alumnos,id);if(!a)return;const c=a.caracterizacion||{};
  const campos=[['previos','Conocimientos previos y fortalezas'],['intereses','Intereses y motivación'],['barreras','Barreras observadas para aprender'],['autonomia','Autonomía y estrategias'],['apoyos','Apoyos y ajustes útiles'],['evidencia','Evidencias y fecha de observación']];
  abrirModal('<h2>Caracterización pedagógica · '+esc(nombreAlumno(a))+'</h2><p>Registra observaciones, no diagnósticos ni categorías rígidas de estilos de aprendizaje.</p>'+campos.map(([k,t])=>'<label>'+t+'<textarea id="car-'+k+'" '+(ui.archivo?'readonly':'')+'>'+esc(c[k]||'')+'</textarea></label>').join('')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button>'+(!ui.archivo?'<button class="btn primario" onclick="guardarCaracterizacion(\''+esc(id)+'\')">Guardar</button>':'')+'</div>');
}
function guardarCaracterizacion(id){if(ui.archivo)return;const a=porId(S.alumnos,id);if(!a)return;a.caracterizacion=Object.fromEntries(['previos','intereses','barreras','autonomia','apoyos','evidencia'].map(k=>[k,document.getElementById('car-'+k).value.trim()]));guardar();cerrarModal();render();}
function verCitasDocente(alumnoId=''){
  const lista=(S.citasDocente||[]).filter(c=>!alumnoId||c.alumnoId===alumnoId).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  abrirModal('<h2>Atención a acudientes</h2><p>Agenda, acuerdos y seguimiento. Los datos quedan en este año.</p><ul class="lista-simple">'+lista.map(c=>'<li><div><b>'+esc(porId(S.alumnos,c.alumnoId)?nombreAlumno(porId(S.alumnos,c.alumnoId)):'Estudiante retirado')+'</b> · '+esc(c.fecha+' '+c.hora)+'<br>'+esc(c.motivo)+'<br>'+esc(c.acuerdos||'')+' · '+(c.cerrada?'Cerrada':'Pendiente')+'</div>'+(!ui.archivo?'<button class="btn pequeno" onclick="editarCitaDocente(\''+esc(c.id)+'\',\''+esc(alumnoId)+'\')">Editar</button>':'')+'</li>').join('')+'</ul><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button>'+(!ui.archivo?'<button class="btn primario" onclick="editarCitaDocente(\'\',\''+esc(alumnoId)+'\')">Nueva cita</button>':'')+'</div>');
}
function editarCitaDocente(id,alumnoId){
  if(ui.archivo)return;const c=porId(S.citasDocente||[],id)||{alumnoId,fecha:hoyISO(),hora:'',motivo:'',acuerdos:'',cerrada:false};
  abrirModal('<h2>Cita con acudiente</h2><label>Estudiante<select id="cita-al">'+S.alumnos.filter(a=>a.activo!==false||a.id===c.alumnoId).map(a=>'<option value="'+esc(a.id)+'" '+(a.id===c.alumnoId?'selected':'')+'>'+esc(nombreAlumno(a))+'</option>').join('')+'</select></label><label>Fecha<input id="cita-fecha" type="date" value="'+esc(c.fecha)+'"></label><label>Hora<input id="cita-hora" type="time" value="'+esc(c.hora)+'"></label><label>Motivo<textarea id="cita-motivo">'+esc(c.motivo)+'</textarea></label><label>Acuerdos y seguimiento<textarea id="cita-acuerdos">'+esc(c.acuerdos)+'</textarea></label><label><input type="checkbox" id="cita-cerrada" '+(c.cerrada?'checked':'')+'> Cita cerrada</label><div class="botones"><button class="btn" onclick="verCitasDocente(\''+esc(alumnoId)+'\')">Cancelar</button><button class="btn primario" onclick="guardarCitaDocente(\''+esc(id)+'\',\''+esc(alumnoId)+'\')">Guardar</button></div>');
}
function guardarCitaDocente(id,alumnoId){
  if(ui.archivo)return;
  const v=k=>document.getElementById('cita-'+k).value.trim(),fecha=v('fecha');
  if(!fechaActivaDocente(fecha)||!v('motivo')||!porId(S.alumnos,v('al')))return aviso('Completa estudiante, motivo y fecha del año activo.','error');
  const lista=S.citasDocente||=[],datos={alumnoId:v('al'),fecha,hora:v('hora'),motivo:v('motivo'),acuerdos:v('acuerdos'),cerrada:document.getElementById('cita-cerrada').checked};
  const c=id?porId(lista,id):{id:uid()};if(!c)return;Object.assign(c,datos);if(!id)lista.push(c);
  const p=S.pendientes.find(p=>p.citaId===c.id);if(p){p.fecha=fecha;p.hecho=c.cerrada;}else if(!c.cerrada)S.pendientes.push({id:uid(),citaId:c.id,texto:'Atención a acudiente (consulta Citas y compromisos)',fecha,hecho:false,creado:hoyISO()});
  guardar();verCitasDocente(alumnoId);
}
function verPuestosAula(grupoId){
  const alumnos=alumnosDe(grupoId),puestos=S.puestosAula?.[grupoId]||{},n=Math.max(alumnos.length,Object.keys(puestos).length);
  abrirModal('<h2>Mapa de puestos · '+esc(nombreGrupoId(grupoId))+'</h2><p>Organiza los puestos del aula; no cambia los grupos ni las calificaciones.</p><div class="puestos-grid">'+Array.from({length:n},(_,i)=>'<label>Puesto '+(i+1)+'<select data-puesto="'+i+'" '+(ui.archivo?'disabled':'')+'><option value="">Libre</option>'+alumnos.map(a=>'<option value="'+esc(a.id)+'" '+(puestos[i]===a.id?'selected':'')+'>'+esc(nombreAlumno(a))+'</option>').join('')+'</select></label>').join('')+'</div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button>'+(!ui.archivo?'<button class="btn primario" onclick="guardarPuestosAula(\''+esc(grupoId)+'\')">Guardar puestos</button>':'')+'</div>',{ancho:true});
}
function guardarPuestosAula(grupoId){if(ui.archivo)return;const vals=[...document.querySelectorAll('[data-puesto]')].filter(e=>e.value);if(new Set(vals.map(e=>e.value)).size!==vals.length)return aviso('Un estudiante no puede ocupar dos puestos.','error');(S.puestosAula||={})[grupoId]=Object.fromEntries(vals.map(e=>[e.dataset.puesto,e.value]));guardar();cerrarModal();aviso('Mapa guardado','ok');}
function importarMatriculaDocente(grupoId){
  if(ui.archivo)return;
  abrirModal('<h2>Conciliar matrícula desde Excel o SIMAT</h2><p>Pega tres columnas sin encabezado: documento, apellidos, nombres. Se comparan documentos; no se retira ni traslada automáticamente a nadie.</p><textarea id="matricula-texto" rows="10" placeholder="Documento [TAB] Apellidos [TAB] Nombres"></textarea><div id="matricula-prev"></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="previsualizarMatricula(\''+esc(grupoId)+'\')">Revisar lista</button></div>');
}
function previsualizarMatricula(grupoId){
  const vistos=new Set(),nuevos=[],avisos=[];
  for(const l of document.getElementById('matricula-texto').value.split(/\r?\n/).filter(x=>x.trim())){
    const [documento,apellidos,nombres]=l.split('\t').map(x=>x.trim());
    if(!documento||!apellidos||!nombres||vistos.has(documento)){avisos.push('Fila incompleta o repetida: '+l.slice(0,80));continue;}
    vistos.add(documento);const a=S.alumnos.find(a=>String(a.documento||'').trim()===documento);
    if(a)avisos.push(documento+': '+(a.grupoId===grupoId?'Ya existe en este grupo':'Existe en otro grupo; revisar traslado')+(a.activo===false?' (retirado)':''));else nuevos.push({documento,apellidos,nombres});
  }
  ui.matriculaDocente={grupoId,nuevos,identidad:S.config.identidadAnio};
  document.getElementById('matricula-prev').innerHTML='<h3>'+nuevos.length+' nuevos · '+avisos.length+' para revisar</h3><ul>'+avisos.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul><ul>'+nuevos.map(a=>'<li>'+esc(a.documento+' · '+a.apellidos+' '+a.nombres)+'</li>').join('')+'</ul><button class="btn" onclick="aplicarMatriculaDocente()">Agregar solo nuevos</button>';
}
async function aplicarMatriculaDocente(){
  if(ui.archivo)return;const m=ui.matriculaDocente;if(!m||m.identidad!==S.config.identidadAnio||!porId(S.grupos,m.grupoId))return;
  if(!m.nuevos.length)return aviso('No hay nuevos estudiantes.');
  if(!(await confirmar('¿Agregar '+m.nuevos.length+' estudiantes sin cambiar los existentes?',{boton:'Agregar',peligro:false,papelera:false})))return;
  if(!(await respaldarAntesDeCambiar()))return;
  for(const a of m.nuevos)if(!S.alumnos.some(x=>String(x.documento||'').trim()===a.documento))S.alumnos.push({id:uid(),grupoId:m.grupoId,...a,activo:true,piar:false,observaciones:''});guardar();cerrarModal();render();
}
function recursosReutilizablesDocente(){
  const m=new Map();
  for(const p of S.planeaciones)for(const s of p.sesiones||[])for(const lista of Object.values(s.adjuntos||{}))for(const a of lista||[])if(a.ruta||a.url)m.set(a.ruta||a.url,a);
  for(const a of S.recursosBiblioteca||[])if(a.ruta||a.url)m.set(a.ruta||a.url,a);
  return [...m.values()].sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre)));
}
function verBibliotecaDocente(pid,sid,k){
  const lista=recursosReutilizablesDocente();ui.bibliotecaDocente={pid,sid,k,lista};
  abrirModal('<h2>Biblioteca de recursos</h2><p>Reutiliza archivos y enlaces sin crear copias de cada archivo.</p><input id="biblioteca-buscar" placeholder="Buscar recurso" oninput="filtrarBibliotecaDocente()"><div id="biblioteca-lista"></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>');filtrarBibliotecaDocente();
}
function filtrarBibliotecaDocente(){
  const q=normalizar(document.getElementById('biblioteca-buscar').value);
  document.getElementById('biblioteca-lista').innerHTML='<ul class="lista-simple">'+ui.bibliotecaDocente.lista.map((a,i)=>normalizar(a.nombre).includes(q)?'<li>'+esc(a.nombre)+'<button class="btn pequeno" onclick="usarRecursoBiblioteca('+i+')" '+(ui.archivo?'disabled':'')+'>Usar</button></li>':'').join('')+'</ul>';
}
function usarRecursoBiblioteca(i){if(ui.archivo)return;const b=ui.bibliotecaDocente,a=b.lista[i];if(!a)return;const lista=recursosMomento(b.pid,b.sid,b.k);if(!lista.some(x=>(x.ruta||x.url)===(a.ruta||a.url)))lista.push(structuredClone(a));if(!(S.recursosBiblioteca||=[]).some(x=>(x.ruta||x.url)===(a.ruta||a.url)))S.recursosBiblioteca.push(structuredClone(a));guardar();cerrarModal();render();}
async function centroDatosDocente(){
  const problemas=[...diagnosticoAcademico(),...problemasPeriodos()];
  for(const p of S.planeaciones.filter(p=>!p.enBanco&&p.grupoId))for(const s of p.sesiones||[])if(s.fecha&&!fechaActivaDocente(s.fecha))problemas.push('Sesión fuera del año: '+(p.titulo||p.id)+' · '+s.fecha);
  const anios=await api.aniosListar(), papelera=await api.aniosPapelera(), resp=await api.listarRespaldosAuto();
  abrirModal('<h2>Centro de datos</h2><p>Año activo '+esc(estadoActual().config.anio)+' · '+anios.length+' archivos · '+papelera.length+' en papelera · '+resp.length+' respaldos automáticos.</p><h3>Integridad académica</h3>'+(problemas.length?'<ul>'+problemas.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p>Sin inconsistencias detectadas en esta revisión.</p>')+'<div class="fila"><button class="btn" onclick="cerrarModal();dialogoRespaldoCifrado()">Crear respaldo protegido</button><button class="btn" onclick="cerrarModal();ir(\'anios\')">Gestionar años</button></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>',{ancho:true});
}
const ATAJOS_DOCENTE={inicio:['Inicio','1'],calendario:['Calendario','2'],planeaciones:['Planeaciones','3'],calificaciones:['Evaluación','4'],seguimiento:['Seguimiento','5'],configuracion:['Configuración','6']};
function dialogoAtajosDocente(){
  const a=S.config.atajosDocente||{};
  abrirModal('<h2>Atajos de teclado</h2><p>Usa Alt + una tecla del 1 al 9. Se desactivan al escribir y se comprueba que no haya duplicados.</p>'+Object.entries(ATAJOS_DOCENTE).map(([k,[t,v]])=>'<label>'+t+'<select data-atajo="'+k+'"><option value="">Sin atajo</option>'+Array.from({length:9},(_,i)=>'<option value="'+(i+1)+'" '+((a[k]===undefined?v:a[k])===String(i+1)?'selected':'')+'>Alt+'+(i+1)+'</option>').join('')+'</select></label>').join('')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarAtajosDocente()">Guardar</button></div>');
}
function guardarAtajosDocente(){if(ui.archivo)return;const vals=[...document.querySelectorAll('[data-atajo]')],usados=vals.map(e=>e.value).filter(Boolean);if(new Set(usados).size!==usados.length)return aviso('No repitas atajos.','error');S.config.atajosDocente=Object.fromEntries(vals.map(e=>[e.dataset.atajo,e.value]));guardar();cerrarModal();}
document.addEventListener('keydown',e=>{if(!S||!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!/^[1-9]$/.test(e.key)||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||e.target.isContentEditable||!document.getElementById('modal-fondo').classList.contains('oculto'))return;const a=S.config.atajosDocente||{},k=Object.keys(ATAJOS_DOCENTE).find(k=>(a[k]===undefined?ATAJOS_DOCENTE[k][1]:a[k])===e.key);if(k&&vistaVisible(k)){e.preventDefault();ir(k);}});
async function aplicarApoyoRecuperacion(id){
  if(ui.archivo)return;const p=porId(S.planesApoyo,id);if(!p)return;const n=Number(document.getElementById('ap-nota-final').value);
  if(document.getElementById('ap-nota-final').value===''||!Number.isFinite(n)||n<+S.config.escalaMin||n>+S.config.escalaMax)return aviso('Escribe una nota válida según el SIEE.','error');
  if(!porId(S.config.periodos,p.periodoId)||!porId(S.alumnos,p.alumnoId)||!buscarPlanilla(p.grupoId,p.areaId,p.periodoId))return aviso('La recuperación ya no tiene una planilla válida.','error');
  const anterior=recuperacion(p.grupoId,p.areaId,p.periodoId,p.alumnoId),pl=buscarPlanilla(p.grupoId,p.areaId,p.periodoId),def=notaDefinitiva(pl,p.alumnoId),proy=aplicarRecuperacion(def,n);
  if(!(await confirmar('Recuperación anterior: '+fmtNota(anterior)+'. Nueva: '+fmtNota(n)+'. Definitiva según SIEE: '+fmtNota(proy)+'. ¿Aplicar?',{boton:'Aplicar recuperación',peligro:false,papelera:false})))return;
  if(!(await respaldarAntesDeCambiar()))return;
  const k=claveRecuperacion(p.grupoId,p.areaId,p.periodoId),reg=(S.recuperaciones[k]||={});
  p.notaFinal=String(n);reg[p.alumnoId]={...(reg[p.alumnoId]||{}),nota:n,fecha:hoyISO(),planApoyoId:p.id};guardar();render();aviso('Recuperación aplicada','ok');
}
function dialogoPendienteRecurrente(){
  if(ui.archivo)return;
  abrirModal('<h2>Pendiente recurrente</h2><label>Tarea<input id="pr-texto"></label><label>Primera fecha<input type="date" id="pr-fecha" value="'+esc(hoyISO())+'"></label><label>Frecuencia<select id="pr-intervalo"><option value="1">Diaria</option><option value="7" selected>Semanal</option><option value="14">Quincenal</option></select></label><label>Repeticiones<input type="number" id="pr-n" value="4" min="1" max="52"></label><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="crearPendientesRecurrentes()">Crear</button></div>');
}
function crearPendientesRecurrentes(){
  if(ui.archivo)return;const t=document.getElementById('pr-texto').value.trim(),f=document.getElementById('pr-fecha').value,n=+document.getElementById('pr-n').value,d=+document.getElementById('pr-intervalo').value;
  if(!t||!fechaActivaDocente(f)||!Number.isInteger(n)||n<1||n>52||![1,7,14].includes(d)||!fechaActivaDocente(sumarDias(f,(n-1)*d)))return aviso('Revisa texto, fechas y repeticiones del año activo.','error');
  for(let i=0;i<n;i++)S.pendientes.push({id:uid(),texto:t,fecha:sumarDias(f,i*d),hecho:false,creado:hoyISO()});guardar();cerrarModal();render();
}
function asistenteRefuerzoDocente(){
  const g=porId(S.grupos,ui.seg?.grupoId);if(!g)return;
  const per=ui.seg.periodoId, filas=[];
  for(const pl of S.planillas.filter(p=>p.grupoId===g.id&&p.periodoId===per))for(const cr of pl.criterios)for(const a of cr.actividades){
    const notas=alumnosDe(g.id).map(al=>nota(a.id,al.id)).filter(n=>n!=null);
    if(notas.length){const bajos=notas.filter(n=>redondear(n)<+S.config.notaAprobacion).length;if(bajos)filas.push({areaId:pl.areaId,nombre:a.nombre,bajos,total:notas.length});}
  }
  filas.sort((a,b)=>b.bajos/b.total-a.bajos/a.total);ui.refuerzosDocente={grupoId:g.id,filas};
  abrirModal('<h2>Asistente de refuerzo · '+esc(nombreGrupo(g))+'</h2><p>Detecta actividades con notas bajo la aprobación entre las evaluadas. No supone que la actividad mida una competencia concreta. Selecciona qué deseas reforzar; se abrirá una planeación nueva para revisar, con IA opcional.</p><ul class="lista-simple">'+filas.map((a,i)=>'<li><div>'+esc(nombreArea(a.areaId)+' · '+a.nombre)+'<br>'+a.bajos+' de '+a.total+' valorados en bajo</div>'+(!ui.archivo?'<button class="btn pequeno" onclick="prepararRefuerzoDocente('+i+')">Preparar planeación</button>':'')+'</li>').join('')+'</ul>'+(filas.length?'':'<p>No hay actividades con evidencia suficiente de notas bajas.</p>')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>',{ancho:true});
}
function prepararRefuerzoDocente(i){
  if(ui.archivo)return;const r=ui.refuerzosDocente,a=r?.filas[i];if(!a)return;
  nuevaPlaneacion();document.getElementById('m-grupo').value=r.grupoId;actualizarAreasModal();document.getElementById('m-area').value=a.areaId;actualizarPlantillaModal();
  const input=document.getElementById('m-titulo');input.value='Refuerzo: '+a.nombre;input.dataset.refuerzo='Actividad '+a.nombre+': '+a.bajos+' de '+a.total+' estudiantes evaluados bajo la aprobación. Verificar los aprendizajes con evaluación formativa.';
  document.querySelectorAll('.m-otro').forEach(e=>e.checked=false);
}
