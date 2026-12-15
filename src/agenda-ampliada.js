// Agenda de día, semana y año; reprogramación asistida e historial de planeaciones.
function fechaValidaDocente(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso||'') && isoLocal(deISO(iso))===iso; }
function fechaActivaDocente(iso) { return fechaValidaDocente(iso) && +iso.slice(0,4)===+S.config.anio; }
function vistaAgendaAmpliada(c) {
  const fecha=isoLocal(new Date(c.anio,c.mes,Math.min(c.dia||1,new Date(c.anio,c.mes+1,0).getDate())));
  if(c.modo==='anual') return '<div class="agenda-anual">'+Array.from({length:12},(_,m)=>{
    const d=new Date(c.anio,m,1), total=new Date(c.anio,m+1,0).getDate(), offset=(d.getDay()+6)%7;
    return '<div class="tarjeta"><h3>'+esc(d.toLocaleDateString('es-CO',{month:'long'}))+'</h3><div class="mini-dias">'+DIAS_SEMANA.map(x=>'<span class="ayuda">'+x[0]+'</span>').join('')+'<span></span>'.repeat(offset)+Array.from({length:total},(_,i)=>{
      const iso=isoLocal(new Date(c.anio,m,i+1)),a=agendaDia(iso),n=a.evs.length+a.ses.length+a.evals.length+a.pendientes.length;
      return '<button class="btn pequeno '+(n?'primario':'')+'" title="'+n+' registros" onclick="abrirDiaAgenda(\''+iso+'\')">'+(i+1)+'</button>';
    }).join('')+'</div></div>';
  }).join('')+'</div>';
  const ini=c.modo==='dia'?fecha:lunesDe(fecha), n=c.modo==='dia'?1:7;
  return '<div class="fila"><label>Fecha de referencia <input type="date" value="'+fecha+'" onchange="elegirDiaAgenda(this.value)"></label></div><div class="'+(n===7?'agenda-columnas':'')+'">'+Array.from({length:n},(_,i)=>{
    const iso=sumarDias(ini,i),a=agendaDia(iso);
    const items=[
      ...a.evs.map(e=>({t:horaAgenda(e)+' '+e.titulo,k:e.tipo})),
      ...a.franjas.map(({b,c})=>({t:b.inicio+'–'+b.fin+' '+nombreGrupoId(c.grupoId)+' · '+nombreArea(c.areaId),k:'plan'})),
      ...a.evals.map(({pl,a})=>({t:'Evaluación: '+a.nombre+' · '+nombreGrupoId(pl.grupoId),k:'institucional'})),
      ...a.pendientes.map(p=>({t:(p.hecho?'✔ ':'☐ ')+p.texto,k:'otro'}))];
    return '<section class="agenda-col" data-agenda-dia="'+iso+'"><h3>'+esc(fechaLarga(iso))+'</h3><button class="btn pequeno" onclick="dialogoDia(\''+iso+'\')">Abrir día</button>'+items.map(e=>'<div class="item '+esc(e.k)+'">'+esc(e.t)+'</div>').join('')+a.ses.map(({p,s})=>'<div class="item plan" draggable="'+(!ui.archivo)+'" data-agenda-plan="'+esc(p.id)+'" data-agenda-sesion="'+esc(s.id)+'" onclick="editarPlaneacion(\''+esc(p.id)+'\')">'+esc(s.titulo||p.titulo||'Clase')+' · '+esc(nombreGrupoId(p.grupoId))+'</div>').join('')+'</section>';
  }).join('')+'</div>';
}
function abrirDiaAgenda(iso){ if(!fechaValidaDocente(iso))return; const d=deISO(iso); Object.assign(ui.calMes,{anio:d.getFullYear(),mes:d.getMonth(),dia:d.getDate(),modo:'dia'});render(); }
function elegirDiaAgenda(iso){ if(!fechaValidaDocente(iso))return;const d=deISO(iso);Object.assign(ui.calMes,{anio:d.getFullYear(),mes:d.getMonth(),dia:d.getDate()});render(); }
RENDERS.calendario_despues=()=>{
  if(ui.archivo)return;
  for(const el of document.querySelectorAll('[data-agenda-plan]')) el.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',JSON.stringify([el.dataset.agendaPlan,el.dataset.agendaSesion]));e.dataTransfer.effectAllowed='move';});
  for(const el of document.querySelectorAll('[data-agenda-dia]')){
    el.addEventListener('dragover',e=>{e.preventDefault();el.classList.add('arrastre');});
    el.addEventListener('dragleave',()=>el.classList.remove('arrastre'));
    el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('arrastre');try{const [p,s]=JSON.parse(e.dataTransfer.getData('text/plain'));moverSesionAgenda(p,s,el.dataset.agendaDia);}catch{/* arrastre externo */}});
  }
};
function problemaMoverSesion(p,s,fecha){
  if(!p||!s||p.enBanco||!p.grupoId||!fechaActivaDocente(fecha))return 'Selecciona una sesión del año activo.';
  const per=porId(S.config.periodos,p.periodoId);
  if(per && (fecha<per.inicio||fecha>per.fin))return 'La fecha está fuera del periodo de la planeación.';
  if(esDiaSinClase(fecha))return 'La fecha tiene suspensión de clases.';
  if(!clasesDelDia(fecha).some(({c})=>c.grupoId===p.grupoId&&c.areaId===p.areaId))return 'No hay clase de este grupo y área en el horario de ese día.';
  if(sesionesDelDia(fecha).some(x=>x.s!==s&&x.p.grupoId===p.grupoId&&x.p.areaId===p.areaId))return 'Ya existe una sesión de ese grupo y área.';
  if(entradaDiario(p.grupoId,p.areaId,s.fecha))return 'La sesión ya tiene diario de campo; no se mueve automáticamente.';
  return '';
}
async function moverSesionAgenda(pid,sid,fecha){
  if(ui.archivo)return;
  const p=porId(S.planeaciones,pid),s=p?.sesiones.find(x=>x.id===sid);
  const problema=problemaMoverSesion(p,s,fecha);if(problema)return aviso(problema,'error');
  if(s.fecha===fecha)return;
  if(!(await confirmar('¿Mover '+(s.titulo||p.titulo||'sesión')+' de '+fechaCorta(s.fecha)+' a '+fechaCorta(fecha)+'? Las notas y asistencia no cambian.',{boton:'Mover',peligro:false,papelera:false})))return;
  if(p!==porId(S.planeaciones,pid)||problemaMoverSesion(p,s,fecha))return aviso('La fecha ya no está disponible.','error');
  guardarVersionPlan(p.id,'Antes de reprogramar');
  cambiarSesion(p.id,p.sesiones.indexOf(s),'fecha',fecha);render();
}
function proponerReprogramacion(){
  const filas=[];
  for(const p of S.planeaciones.filter(p=>!p.enBanco&&p.grupoId))for(const s of p.sesiones||[]){
    if(!fechaActivaDocente(s.fecha)||!esDiaSinClase(s.fecha)||entradaDiario(p.grupoId,p.areaId,s.fecha))continue;
    const f=proximasClases(p.grupoId,p.areaId,sumarDias(s.fecha,1),60).find(x=>!problemaMoverSesion(p,s,x));
    filas.push('<li><div>'+esc(p.titulo||'Clase')+' · '+esc(nombreGrupoId(p.grupoId))+'<br>'+esc(fechaCorta(s.fecha))+' → '+esc(f?fechaCorta(f):'Sin fecha disponible')+'</div>'+(f&&!ui.archivo?'<button class="btn pequeno" onclick="cerrarModal();moverSesionAgenda(\''+esc(p.id)+'\',\''+esc(s.id)+'\',\''+f+'\')">Revisar cambio</button>':'')+'</li>');
  }
  abrirModal('<h2>Clases suspendidas</h2><p>Se propone la siguiente franja disponible dentro del periodo. Cada cambio requiere confirmación.</p>'+(filas.length?'<ul class="lista-simple">'+filas.join('')+'</ul>':'<p>No hay sesiones suspendidas sin diario de campo.</p>')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>');
}
function textoICS(t){return String(t||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');}
function agendaICS(){
  const lineas=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tiza//Agenda docente//ES','CALSCALE:GREGORIAN'];
  const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const dia=f=>f.replace(/-/g,''); const ids=new Set();
  const utc=(f,h)=>new Date(f+'T'+h+':00-05:00').toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const add=(id,t,fecha,fin,hi,hf)=>{
    if(!fechaActivaDocente(fecha)||ids.has(id))return;ids.add(id);
    lineas.push('BEGIN:VEVENT','UID:'+textoICS(S.config.identidadAnio+'-'+id+'@tiza.local'),'DTSTAMP:'+stamp,'SUMMARY:'+textoICS(t));
    if(/^\d\d:\d\d$/.test(hi||'')&&/^\d\d:\d\d$/.test(hf||'')&&hf>hi&&(!fin||fin===fecha))lineas.push('DTSTART:'+utc(fecha,hi),'DTEND:'+utc(fecha,hf));
    else lineas.push('DTSTART;VALUE=DATE:'+dia(fecha),'DTEND;VALUE=DATE:'+dia(sumarDias(fechaValidaDocente(fin)&&fin>=fecha?fin:fecha,1)));
    lineas.push('END:VEVENT');
  };
  for(const e of S.eventos)add('e-'+e.id,e.titulo,e.fecha,e.fechaFin,e.horaInicio,e.horaFin);
  for(const p of S.pendientes.filter(p=>!p.hecho))add('t-'+p.id,p.texto,p.fecha,'',p.horaInicio,p.horaFin);
  for(const p of S.planeaciones.filter(p=>!p.enBanco&&p.grupoId))for(const s of p.sesiones||[])add('s-'+p.id+'-'+s.id,(s.titulo||p.titulo)+' · '+nombreGrupoId(p.grupoId),s.fecha,'');
  for(const p of S.planillas)for(const c of p.criterios)for(const a of c.actividades)add('a-'+a.id,'Evaluación: '+a.nombre+' · '+nombreGrupoId(p.grupoId),a.fecha,'');
  for(const per of S.config.periodos)if(fechaActivaDocente(per.inicio)&&fechaActivaDocente(per.fin))for(let f=per.inicio;f<=per.fin;f=sumarDias(f,1))for(const {b,c} of clasesDelDia(f))add('h-'+b.id+'-'+f,nombreGrupoId(c.grupoId)+' · '+nombreArea(c.areaId),f,'',b.inicio,b.fin);
  lineas.push('END:VCALENDAR');
  // RFC 5545: fold long lines without splitting Unicode characters.
  const encoder=new TextEncoder();
  return lineas.map(l=>{let out='',n=0;for(const ch of l){const b=encoder.encode(ch).length;if(n+b>73){out+='\r\n ';n=1;}out+=ch;n+=b;}return out;}).join('\r\n')+'\r\n';
}
async function exportarAgendaICS(){try{const r=await api.exportarICS(agendaICS());if(r.ok)aviso('Agenda exportada','ok');else if(r.error)aviso(r.error,'error');}catch(e){aviso(e.message,'error');}}
function guardarVersionPlan(id,motivo='Punto de control'){
  if(ui.archivo)return;
  const p=porId(S.planeaciones,id);if(!p)return;
  const lista=((S.versionesPlaneacion||={})[id]||=[]), copia=structuredClone(p);
  if(lista[0]&&JSON.stringify(lista[0].datos)===JSON.stringify(copia))return;
  lista.unshift({id:uid(),fecha:new Date().toISOString(),motivo,datos:copia});lista.splice(15);guardar();
}
function verVersionesPlan(id){
  const lista=S.versionesPlaneacion?.[id]||[];
  abrirModal('<h2>Historial de planeación</h2><p>Se guarda una versión antes de editar o reprogramar; hasta 15 versiones por planeación.</p>'+(!ui.archivo?'<button class="btn" onclick="guardarVersionPlan(\''+esc(id)+'\');verVersionesPlan(\''+esc(id)+'\')">Guardar punto de control</button>':'')+'<ul class="lista-simple">'+lista.map(v=>'<li><div>'+esc(v.motivo)+' · '+esc(new Date(v.fecha).toLocaleString('es-CO'))+'<br>'+esc(v.datos.titulo||'Sin título')+'</div>'+(!ui.archivo?'<button class="btn pequeno" onclick="restaurarVersionPlan(\''+esc(id)+'\',\''+esc(v.id)+'\')">Restaurar</button>':'')+'</li>').join('')+'</ul><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>');
}
async function restaurarVersionPlan(id,vid){
  if(ui.archivo)return;
  const v=(S.versionesPlaneacion?.[id]||[]).find(x=>x.id===vid), p=porId(S.planeaciones,id);if(!v||!p)return;
  const copia=structuredClone(v.datos);
  const ids=new Set((p.sesiones||[]).map(s=>s.id));
  if((copia.sesiones||[]).some(s=>!ids.has(s.id))||(p.sesiones||[]).some(s=>!(copia.sesiones||[]).some(x=>x.id===s.id)))return aviso('Las sesiones cambiaron de estructura. No se restaura para proteger los vínculos.','error');
  if(!(await confirmar('¿Restaurar el contenido de esta versión? Se conserva un punto de control de la versión actual.',{boton:'Restaurar',papelera:false})))return;
  if(!(await respaldarAntesDeCambiar()))return;
  guardarVersionPlan(id,'Antes de restaurar');
  for(const k of ['id','grupoId','areaId','periodoId','vinculadas','enBanco','gradoOrigen','rubricaIds'])copia[k]=p[k];
  S.planeaciones[S.planeaciones.indexOf(p)]=copia;tocarPlan(copia);cerrarModal();render();
}
