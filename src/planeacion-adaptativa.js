// La comparación usa marcas del docente y entradas del diario. Una ausencia de registro no indica incumplimiento.
function sesionesAdaptativas(grupoId,areaId='') {
  return S.planeaciones.filter(p=>!p.enBanco && p.grupoId===grupoId && (!areaId||areaId===p.areaId))
    .flatMap(p=>(p.sesiones||[]).filter(s=>fechaValidaDocente(s.fecha)).map(s=>({p,s})))
    .sort((a,b)=>a.s.fecha.localeCompare(b.s.fecha));
}
function balanceAdaptativo(grupoId,areaId) {
  const sesiones=sesionesAdaptativas(grupoId,areaId), indice=new Map(), pendientes=[],sinSesion=[];
  const clave=(a,f)=>JSON.stringify([a,f]);
  for(const x of sesiones){
    const k=clave(x.p.areaId,x.s.fecha);
    if(!indice.has(k)) indice.set(k,[]);
    indice.get(k).push(x);
    x.previstos=MOMENTOS.filter(m=>String(x.s[m.k]||'').trim());
    x.hechos=x.previstos.filter(m=>x.s.hechos?.[m.k]);
    x.diario=[];
  }
  for(const d of S.diario||[]){
    if(d.grupoId!==grupoId || (areaId && d.areaId!==areaId) || !fechaValidaDocente(d.fecha)) continue;
    const opciones=(indice.get(clave(d.areaId,d.fecha))||[]).filter(x=>!d.planeacionId||x.p.id===d.planeacionId);
    if(opciones.length===1) opciones[0].diario.push(d); else sinSesion.push(d);
    if(d.pendiente?.trim()&&!d.retomado) pendientes.push(d);
  }
  return {sesiones,pendientes,sinSesion};
}
function cargaAdaptativa(grupoId,fecha) {
  const lunes=lunesDe(fecha),fin=sumarDias(lunes,6);
  const semana=Array.from({length:7},(_,i)=>({fecha:sumarDias(lunes,i),min:0,disponibles:0,evaluaciones:[]}));
  for(const dia of semana) for(const {b,c} of clasesDelDia(dia.fecha)){
    if(c.grupoId===grupoId) dia.disponibles+=Math.max(0,difMinutos(b.inicio,b.fin));
  }
  for(const {s} of sesionesAdaptativas(grupoId)){
    if(s.fecha>=lunes&&s.fecha<=fin) semana[difDias(lunes,s.fecha)].min+=Math.max(0,Number(s.duracion)||0);
  }
  for(const pl of S.planillas.filter(x=>x.grupoId===grupoId)) for(const cr of pl.criterios) for(const a of cr.actividades){
    const dia=semana.find(x=>x.fecha===a.fecha);
    if(dia) dia.evaluaciones.push(nombreArea(pl.areaId)+' · '+a.nombre);
  }
  const limite=S.config.limiteDiarioTiza||3;
  for(const d of semana) d.exceso=d.evaluaciones.length>=limite || (d.min>d.disponibles&&d.disponibles>0);
  return semana;
}
function etiquetaAdaptativa(p,s) {
  return [s.fecha,nombreArea(p.areaId),p.titulo,s.titulo].filter(Boolean).join(' · ');
}
function destinosAdaptativos(d) {
  return sesionesAdaptativas(d.grupoId,d.areaId).filter(({p,s})=>s.fecha>d.fecha && !esDiaSinClase(s.fecha)
    && !periodoCerradoDocente(p.periodoId) && !entradaDiario(p.grupoId,p.areaId,s.fecha)
    && !Object.values(s.hechos||{}).some(Boolean) && fechaActivaDocente(s.fecha));
}
function programarPendienteTiza(id,valor) {
  if(ui.archivo) return;
  const d=porId(S.diario,id);
  if(!d?.pendiente?.trim()||d.retomado) return aviso('El pendiente ya no está disponible.','error');
  const destino=destinosAdaptativos(d).find(x=>x.p.id+'|'+x.s.id===valor);
  if(!destino) return aviso('Elige una sesión futura sin ejecutar.','error');
  const {p,s}=destino;
  guardarVersionPlan(p.id,'Antes de reprogramar un pendiente');
  const texto='Retomar del '+d.fecha+' · '+d.pendiente.trim();
  if(!s.exploracion?.includes(texto)) s.exploracion=[texto,s.exploracion].filter(Boolean).join('\n');
  d.retomado=hoyISO();d.destinoSesion={planId:p.id,sesionId:s.id};
  tocarPlan(p);render();aviso('Pendiente añadido a la exploración del '+s.fecha,'ok');
}
function abrirAdaptativaTiza(grupoId,areaId='',fecha=''){
  ui.adaptativa={grupoId,areaId,fecha};ir('adaptativa');
}
function limiteAdaptativoTiza(v){
  if(!ui.archivo&&Number.isInteger(+v)&&+v>0&&+v<=30){S.config.limiteDiarioTiza=+v;guardar();}
  render();
}
RENDERS.adaptativa=()=>{
  const c=ui.adaptativa||={};
  if(!porId(S.grupos,c.grupoId))c.grupoId=S.grupos[0]?.id||'';
  if(!c.grupoId)return '<h1>Planeación adaptativa</h1><p>Primero crea un grupo.</p>';
  const areas=areasDeGrupo(c.grupoId);
  if(!porId(areas,c.areaId))c.areaId='';
  const {sesiones,pendientes,sinSesion}=balanceAdaptativo(c.grupoId,c.areaId);
  if(!fechaActivaDocente(c.fecha))c.fecha=fechaActivaDocente(hoyISO())?hoyISO():sesiones[0]?.s.fecha||S.config.anio+'-01-01';
  const semana=cargaAdaptativa(c.grupoId,c.fecha),lunes=semana[0].fecha;
  const filas=sesiones.filter(x=>x.s.fecha>=lunes&&x.s.fecha<=semana[6].fecha);
  const mes=c.fecha.slice(0,7);
  const previstos=semana.reduce((n,x)=>n+x.min,0),disponibles=semana.reduce((n,x)=>n+x.disponibles,0);
  const totalEval=semana.reduce((n,x)=>n+x.evaluaciones.length,0);
  const tabla=lista=>lista.map(({p,s,previstos,hechos,diario})=>`<tr>
    <td><button class="btn pequeno" data-id="${esc(p.id)}" onclick="editarPlaneacion(this.dataset.id)">${esc(etiquetaAdaptativa(p,s))}</button>
      <div>${esc(p.objetivo)}</div><div class="ayuda">${esc(previstos.map(m=>m.t).join(' · '))}</div></td>
    <td>${previstos.length?hechos.length+' de '+previstos.length+' momentos marcados':'Sin momentos definidos'}
      <div>${esc(hechos.map(m=>m.t).join(' · '))}</div>${diario.map(d=>`<div>${esc(d.logrado||'Sin logro escrito')}</div>`).join('')||'<div class="ayuda">Sin diario</div>'}</td>
    <td>${diario.map(d=>esc(d.pendiente)+(d.retomado?' (retomado)':'')).join('<br>')||'—'}</td></tr>`).join('');
  return `<div class="cabecera"><h1>Planeación adaptativa</h1><button class="btn" onclick="ir('planeaciones')">Volver a planeaciones</button></div>
    <div class="tarjeta filtros">
      <label>Grupo<select onchange="ui.adaptativa.grupoId=this.value;render()">${opcionesGrupos(c.grupoId)}</select></label>
      <label>Área del balance<select onchange="ui.adaptativa.areaId=this.value;render()">${opcionesAreas(c.areaId,'Todas',areas)}</select></label>
      <label>Semana de referencia<input type="date" value="${esc(c.fecha)}" onchange="ui.adaptativa.fecha=this.value;render()"></label>
      <label>Alertar desde esta cantidad de evaluaciones al día<input type="number" min="1" max="30" value="${+S.config.limiteDiarioTiza||3}" ${ui.archivo?'disabled':''} onchange="limiteAdaptativoTiza(this.value)"></label>
    </div>
    <section class="tarjeta ruta"><h2>Carga semanal del grupo · todas las áreas</h2>
      <div class="tiza-dia ${disponibles&&previstos>disponibles?'tiza-atencion':''}">${previstos} minutos planeados · ${disponibles} minutos de horario · ${totalEval} evaluaciones ${disponibles&&previstos>disponibles?' · Exceso de '+(previstos-disponibles)+' minutos':''}</div>
      <div class="tiza-cal">${semana.map(d=>`<div class="tiza-dia ${d.exceso?'tiza-atencion':''}"><b>${esc(fechaCorta(d.fecha))}</b>
        <div>${d.min} min previstos</div><div>${d.disponibles?d.disponibles+' min de clase':'Sin horario'}</div>
        <div>${d.evaluaciones.length} evaluaciones</div>${d.exceso?'<b>Revisar carga</b>':''}
        ${d.evaluaciones.map(t=>`<small>${esc(t)}</small>`).join('')}</div>`).join('')}</div>
      <h2>Lo planeado y lo realizado</h2>
      ${filas.length?`<div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Sesión y objetivo</th><th>Registro docente</th><th>Pendiente</th></tr></thead><tbody>${tabla(filas)}</tbody></table></div>`:'<p>Sin sesiones esta semana. Elige un mes en la distribución anual.</p>'}
      ${sinSesion.length?`<details><summary>Diarios del año sin sesión única (${sinSesion.length})</summary>${sinSesion.map(d=>`<p>${esc(d.fecha)} · ${esc(nombreArea(d.areaId))} · ${esc(d.logrado)}</p>`).join('')}</details>`:''}
    </section>
    <section class="tarjeta ruta"><div class="ruta-fila"><h2>Contenidos pendientes (${pendientes.length})</h2>${!ui.archivo?'<button class="btn" onclick="proponerReprogramacion()">Revisar clases suspendidas</button>':''}</div>
    ${pendientes.map(d=>{
      const destinos=destinosAdaptativos(d);
      return `<article class="ruta-item"><b>${esc(d.fecha)} · ${esc(nombreArea(d.areaId))}</b><p>${esc(d.pendiente)}</p>
      ${ui.archivo?'':destinos.length?`<select aria-label="Sesión de destino">${opciones(destinos,'',{vacio:'Selecciona la sesión…',valor:x=>x.p.id+'|'+x.s.id,texto:x=>etiquetaAdaptativa(x.p,x.s)})}</select>
        <button class="btn" data-id="${esc(d.id)}" onclick="programarPendienteTiza(this.dataset.id,this.previousElementSibling.value)">Añadir a la exploración</button>`:'<div class="ayuda">Crea una sesión posterior en esta área para retomar el contenido.</div>'}</article>`;
    }).join('')||'<p>El diario no tiene pendientes abiertos.</p>'}</section>
    <section class="tarjeta ruta"><h2>Distribución de contenidos · ${esc(S.config.anio)}</h2>
    <div class="tiza-cal anual">${Array.from({length:12},(_,i)=>{
      const m=S.config.anio+'-'+String(i+1).padStart(2,'0'),xs=sesiones.filter(x=>x.s.fecha.startsWith(m));
      return `<button class="tiza-dia" aria-pressed="${m===mes}" data-fecha="${esc(xs[0]?.s.fecha||m+'-01')}" onclick="ui.adaptativa.fecha=this.dataset.fecha;render()">
        <b>${esc(deISO(m+'-01').toLocaleDateString('es-CO',{month:'long'}))} · ${xs.length}</b>
        ${[...new Set(xs.map(x=>x.s.titulo||x.p.titulo||'Sin título'))].slice(0,3).map(t=>`<small>${esc(t)}</small>`).join('')}</button>`;
    }).join('')}</div>
    ${sesiones.filter(x=>x.s.fecha.startsWith(mes)).map(({s,p})=>`<button class="btn" data-fecha="${esc(s.fecha)}" onclick="ui.adaptativa.fecha=this.dataset.fecha;render()">${esc(etiquetaAdaptativa(p,s))}</button>`).join('')}</section>`;
};

// Vínculos entre planes independientes. El destino mantiene sus sesiones y su contenido original.
function paresPlanTiza(p){
  return S.planeaciones.filter(q=>q.id!==p.id&&!q.enBanco&&q.grupoId===p.grupoId&&q.areaId&&q.areaId!==p.areaId);
}
function conexionesPlanTiza(p){
  if(p.enBanco||!p.grupoId)return '';
  const pares=paresPlanTiza(p),otras=pares.filter(q=>p.interdisciplinar?.planes?.includes(q.id)||q.interdisciplinar?.planes?.includes(p.id));
  const sec=sesionesAdaptativas(p.grupoId,p.areaId),primera=sec.findIndex(x=>x.p.id===p.id);
  const ant=primera>0?sec[primera-1]:null;
  return `<details><summary>Secuencia y trabajo interdisciplinario</summary>
  ${ant?`<button class="btn" data-id="${esc(ant.p.id)}" onclick="editarPlaneacion(this.dataset.id)">Anterior · ${esc(etiquetaAdaptativa(ant.p,ant.s))}</button>`:''}
  ${sec.filter(x=>x.p.id===p.id).map(({s})=>`<p>${esc(s.fecha)} · ${esc(s.titulo||p.titulo)} · ${esc(s.puente||'Sin consigna de continuidad')}</p>`).join('')}
  ${ui.archivo?'':`<label>Continuar en una sesión posterior<select id="pa-destino">${opciones(sec.filter(x=>x.s.fecha>(p.sesiones?.[0]?.fecha||'')&&!periodoCerradoDocente(x.p.periodoId)&&!entradaDiario(p.grupoId,p.areaId,x.s.fecha)),'',{vacio:'Elige una sesión',valor:x=>x.p.id+'|'+x.s.id,texto:x=>etiquetaAdaptativa(x.p,x.s)})}</select></label>
    <label>Pregunta o tarea que enlaza las clases<textarea id="pa-puente" maxlength="600"></textarea></label>
    <button class="btn" data-id="${esc(p.id)}" onclick="enlazarSesionTiza(this.dataset.id)">Llevar a la siguiente exploración</button>`}
  <h3>Proyecto compartido por áreas</h3>
  ${otras.map(q=>`<p><button class="btn pequeno" data-id="${esc(q.id)}" onclick="editarPlaneacion(this.dataset.id)">${esc(nombreArea(q.areaId)+' · '+q.titulo)}</button> ${esc(q.interdisciplinar?.producto)}</p>`).join('')}
  ${ui.archivo?esc(p.interdisciplinar?.producto):`<label>Producto y aporte de esta área<textarea id="pa-producto" maxlength="1200">${esc(p.interdisciplinar?.producto)}</textarea></label>
    ${pares.map(q=>`<label><input type="checkbox" data-pa-id="${esc(q.id)}" ${p.interdisciplinar?.planes?.includes(q.id)?'checked':''}> ${esc(nombreArea(q.areaId)+' · '+q.titulo)}</label>`).join('')||'<p>Crea otra planeación del grupo en un área diferente para vincularla.</p>'}
    <button class="btn" data-id="${esc(p.id)}" onclick="guardarInterTiza(this.dataset.id)">Guardar vínculos y producto</button>`}</details>`;
}
function guardarInterTiza(id){
  const p=porId(S.planeaciones,id);if(ui.archivo||!p||p.enBanco)return;
  const planes=[...document.querySelectorAll('[data-pa-id]:checked')].map(x=>x.dataset.paId).filter(i=>porId(paresPlanTiza(p),i));
  guardarVersionPlan(id,'Antes de vincular áreas');
  p.interdisciplinar={planes,producto:document.getElementById('pa-producto').value.trim()};
  tocarPlan(p);render();
}
function enlazarSesionTiza(id){
  const p=porId(S.planeaciones,id),texto=document.getElementById('pa-puente').value.trim();
  if(ui.archivo||!p||!texto)return aviso('Escribe una consigna para la siguiente sesión.','error');
  const destino=document.getElementById('pa-destino').value;
  const x=sesionesAdaptativas(p.grupoId,p.areaId).find(x=>x.p.id+'|'+x.s.id===destino);
  if(!x||x.s.fecha<=(p.sesiones?.[0]?.fecha||'')||periodoCerradoDocente(x.p.periodoId)||entradaDiario(p.grupoId,p.areaId,x.s.fecha))return aviso('Selecciona una sesión posterior disponible.','error');
  guardarVersionPlan(x.p.id,'Antes de conectar sesiones');
  const linea='Continuación de '+(p.titulo||'la sesión anterior')+' · '+texto;
  x.s.puente=texto;x.s.origenPlanId=p.id;
  if(!x.s.exploracion?.includes(linea))x.s.exploracion=[linea,x.s.exploracion].filter(Boolean).join('\n');
  tocarPlan(x.p);render();aviso('Consigna añadida a la sesión del '+x.s.fecha,'ok');
}
