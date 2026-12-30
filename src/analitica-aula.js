// Los niveles observados se muestran junto a las notas, nunca se traducen a números.
function resumenObservadoTiza(comp,id){
  return registrosRuta(comp,id).filter(x=>x.competenciaId===comp.id);
}
function apoyosActivosTiza(c,id){
  const vistos=new Set();
  return registrosRuta(c,id).filter(x=>{
    const k=x.competenciaId?'c:'+x.competenciaId:'a:'+x.actividadId;
    if(vistos.has(k))return false;
    vistos.add(k);return x.nivel==='apoyo';
  });
}
function erroresRepetidosTiza(registros){
  const errores=new Map();
  for(const x of registros){
    const nombre=String(x.errorFrecuente||'').trim(),k=normalizar(nombre).replace(/\s+/g,' ');
    if(!k)continue;
    if(!errores.has(k))errores.set(k,{nombre,alumnos:new Map(),n:0});
    const dato=errores.get(k);dato.n++;
    dato.alumnos.set(x.alumnoId,(dato.alumnos.get(x.alumnoId)||0)+1);
  }
  return [...errores.values()].filter(x=>x.n>1).sort((a,b)=>b.n-a.n);
}
function mediasTiza(ns){
  const vals=ns.filter(Number.isFinite);
  return {n:vals.length,media:vals.length?vals.reduce((x,y)=>x+y,0)/vals.length:null};
}
function cambioTiza(a,b){
  if(!Number.isFinite(a)||!Number.isFinite(b))return 'Sin par';
  const d=redondear(b-a);
  return (d>0?'+':'')+fmtNota(d);
}
function analisisApoyoTiza(c,alumnos){
  const ids=new Set(alumnos.map(a=>a.id));
  const planes=(S.planesApoyo||[]).filter(p=>coincideRuta(c,p)&&ids.has(p.alumnoId));
  const cerrados=planes.filter(p=>['superado','no_superado'].includes(p.estado));
  const pares=planes.map(p=>({p,antes:p.notaInicial,despues:p.notaFinal==null||String(p.notaFinal).trim()===''?null:+p.notaFinal}))
    .filter(x=>[x.antes,x.despues].every(n=>Number.isFinite(n)&&n>=+S.config.escalaMin&&n<=+S.config.escalaMax));
  return {planes,cerrados,superados:cerrados.filter(p=>p.estado==='superado').length,pares};
}
function paresIntervencionTiza(c,alumnos,fecha,comp){
  if(!fechaValidaDocente(fecha))return [];
  const acts=actividadesCompetenciaDocente(c).map(x=>x.a).filter(a=>fechaValidaDocente(a.fecha)&&(!comp||comp.actividades?.includes(a.id)));
  const promedio=(id,antes)=>mediasTiza(acts.filter(a=>(a.fecha<fecha)===antes).map(a=>nota(a.id,id))).media;
  return alumnos.map(a=>({a,antes:promedio(a.id,true),despues:promedio(a.id,false)})).filter(x=>x.antes!=null&&x.despues!=null);
}
function tablaParesTiza(pares,alumnos){
  if(!pares.length)return '<p>Faltan mediciones a ambos lados para los mismos estudiantes.</p>';
  const a=mediasTiza(pares.map(x=>x.antes)).media,b=mediasTiza(pares.map(x=>x.despues)).media;
  return `<p>${pares.length} ${pares.length===1?'par':'pares'} · Antes ${fmtNota(a)} · Después ${fmtNota(b)} · Variación ${cambioTiza(a,b)}</p>
    <details><summary>Revisar por estudiante</summary><div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Estudiante</th><th>Antes</th><th>Después</th><th>Cambio</th></tr></thead><tbody>
    ${pares.map(x=>`<tr><td>${esc(nombreAlumno(x.a||porId(alumnos,x.p.alumnoId)))}</td><td>${fmtNota(x.antes)}</td><td>${fmtNota(x.despues)}</td><td>${cambioTiza(x.antes,x.despues)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function abrirAnalisisTiza(c){
  ui.analisisTiza={...contextoRuta(c)};ir('analisisTiza');
}
function celdaMapaTiza(c,a,observacion){
  const r=resultadoCompetenciaDocente(c,a.id),n=r.promedio;
  const tono=observacion?.nivel||(n==null?'vacio':enBajo(n)?'apoyo':'logrado');
  return `<td class="mapa-${tono}">${n==null?'—':fmtNota(n)}<small>${observacion?esc(NIVELES_RUTA[observacion.nivel]):n==null?'Sin datos':enBajo(n)?'Bajo el mínimo':'Alcanza mínimo'}</small></td>`;
}
function fichaDesdeMapaTiza(id){
  ui.seg={...contextoRuta(ui.analisisTiza),alumnoId:id};ir('seguimiento');
}
RENDERS.analisisTiza=()=>{
  const c=ui.analisisTiza||={grupoId:'',areaId:'',periodoId:''};
  if(!porId(S.grupos,c.grupoId)) c.grupoId=S.grupos[0]?.id||'';
  if(!porId(areasDeGrupo(c.grupoId),c.areaId))c.areaId=areasDeGrupo(c.grupoId)[0]?.id||'';
  if(!porId(S.config.periodos,c.periodoId))c.periodoId=periodoActual()?.id||'';
  const cab=`<div class="cabecera"><h1>Aprendizaje por competencia</h1><button class="btn" onclick="ir('seguimiento')">Seguimiento</button></div>${selectorGrupoArea(c,'ui.analisisTiza',{periodo:true})}`;
  if(!validoRuta(c)) return cab+'<p>Selecciona grupo, área y periodo.</p>';
  const grupo=porId(S.grupos,c.grupoId),alumnos=alumnosDe(c.grupoId),ids=new Set(alumnos.map(a=>a.id));
  const comps=competenciasEnContextoDocente(c),per=porId(S.config.periodos,c.periodoId);
  const seleccion=porId(comps,c.compId),ultimas=new Map();
  const regs=registrosRuta(c).filter(x=>ids.has(x.alumnoId));
  for(const x of regs){const k=x.alumnoId+'|'+x.competenciaId;if(!ultimas.has(k))ultimas.set(k,x);}
  const errores=erroresRepetidosTiza(regs),ap=analisisApoyoTiza(c,alumnos);
  const grupos=S.grupos.filter(g=>String(g.grado)===String(grupo.grado)&&porId(areasDeGrupo(g.id),c.areaId)).sort(ordenGrupos);
  const pers=[...S.config.periodos].sort((a,b)=>String(a.inicio).localeCompare(String(b.inicio)));
  const pl=pers.map(p=>buscarPlanilla(c.grupoId,c.areaId,p.id));
  const fecha=c.fecha>=per.inicio&&c.fecha<=per.fin?c.fecha:'';
  return cab+`<section class="tarjeta ruta"><h2>Mapa de calor · ${esc(nombreArea(c.areaId))}</h2>
    <p class="ayuda">El color y el texto indican la última observación. Si falta, se usa el promedio de las actividades calificadas. El número solo refleja esas actividades. Gris significa que faltan datos.</p>
    ${comps.length?`<div class="envoltura-tabla"><table class="tabla tiza-mapa"><thead><tr><th>Estudiante</th>${comps.map(x=>`<th>${esc(x.nombre)}</th>`).join('')}</tr></thead>
    <tbody>${alumnos.map(a=>`<tr><th><button class="btn pequeno" data-id="${esc(a.id)}" onclick="fichaDesdeMapaTiza(this.dataset.id)">${esc(nombreAlumno(a))}</button></th>${comps.map(x=>celdaMapaTiza(x,a,ultimas.get(a.id+'|'+x.id))).join('')}</tr>`).join('')}</tbody></table></div>`:'<p>Vincula competencias con actividades o evidencias para llenar el mapa.</p>'}
    <h3>Errores repetidos en el periodo</h3>${errores.map(x=>`<details><summary>${esc(x.nombre)} · ${x.n} registros en ${x.alumnos.size} estudiantes</summary>
      ${[...x.alumnos].map(([id,n])=>esc(nombreAlumno(porId(alumnos,id)))+' × '+n).join(' · ')}</details>`).join('')||'<p>Usa la misma etiqueta de error en al menos dos evidencias para reconocer un patrón.</p>'}</section>
    <section class="tarjeta ruta"><h2>Evolución de las notas del área</h2>
    <div class="envoltura-tabla"><table class="tabla"><thead><tr><th>Estudiante</th>${pers.map(p=>`<th>${esc(p.nombre)}</th>`).join('')}</tr></thead>
    <tbody>${alumnos.map(a=>{
      const ns=pl.map(p=>notaObservadaRuta(p,a.id));
      return `<tr><th>${esc(nombreAlumno(a))}</th>${ns.map((n,i)=>`<td>${fmtNota(n)} ${i&&n!=null&&ns[i-1]!=null?'('+cambioTiza(ns[i-1],n)+')':''}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>
    <h3>Comparación del mismo grado · ${esc(per.nombre)}</h3><p class="ayuda">Revisa la cobertura y que los criterios sean comparables. Se excluyen estudiantes sin notas.</p>
    ${grupos.map(g=>{
      const as=alumnosDe(g.id),pl=buscarPlanilla(g.id,c.areaId,c.periodoId),r=mediasTiza(as.map(a=>notaObservadaRuta(pl,a.id)));
      return `<div><b>${esc(nombreGrupo(g))}</b> · ${fmtNota(r.media)} · ${r.n} de ${as.length} con notas</div>`;
    }).join('')}</section>
    <section class="tarjeta ruta"><h2>Planes de apoyo</h2>
      <p>${ap.planes.length} planes · ${ap.superados} de ${ap.cerrados.length} finalizados con resultado superado${ap.cerrados.length?' ('+Math.round(100*ap.superados/ap.cerrados.length)+' %)':''}</p>
      <p class="ayuda">Comparación de la nota inicial y la obtenida en el apoyo, sin cambiar la planilla.</p>${tablaParesTiza(ap.pares,alumnos)}
      <h2>Antes y después de una intervención</h2>
      <div class="ruta-grid"><label>Primer día de intervención<input type="date" min="${esc(per.inicio)}" max="${esc(per.fin)}" value="${esc(fecha)}" onchange="ui.analisisTiza.fecha=this.value;render()"></label>
      <label>Actividades<select onchange="ui.analisisTiza.compId=this.value;render()">${opciones(comps,seleccion?.id,{vacio:'Toda el área'})}</select></label></div>
      <p class="ayuda">Compara promedios simples de actividades fechadas antes del día elegido y desde ese día. Solo incluye estudiantes con notas en ambos tramos. El cambio observado por sí solo no demuestra causalidad.</p>
      ${fecha?tablaParesTiza(paresIntervencionTiza(c,alumnos,fecha,seleccion),alumnos):'Elige una fecha dentro del periodo.'}</section>`;
}
