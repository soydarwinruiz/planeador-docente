// Las opciones para el grupo son generales. Los datos individuales solo se consultan dentro del PIAR.
const GUIAS_DUA_TIZA=[
  {id:'lectura',barrera:'La consigna depende de un texto extenso',representacion:'Dividir la consigna en pasos, acompañar con un ejemplo ilustrado y ofrecer lectura en voz alta.',participacion:'Permitir elegir el orden de dos retos con el mismo propósito.',expresion:'Aceptar explicación oral, esquema rotulado o respuesta escrita con el mismo criterio.'},
  {id:'tiempo',barrera:'El tiempo o la cantidad de pasos dificulta terminar',representacion:'Mostrar una secuencia visual con ejemplos de cada paso.',participacion:'Acordar metas breves y pausas con una lista para verificar avances.',expresion:'Recibir entregas parciales y ofrecer tiempo adicional para explicar el procedimiento.'},
  {id:'grupo',barrera:'La participación depende de hablar ante el grupo',representacion:'Compartir las preguntas con antelación y modelar una respuesta.',participacion:'Ofrecer un ensayo en parejas y permitir elegir un rol.',expresion:'Aceptar una demostración, texto o grabación en lugar de exponer en público.'},
  {id:'material',barrera:'El recurso solo se presenta en un formato',representacion:'Combinar una descripción verbal, gráficos de alto contraste y objetos manipulables.',participacion:'Permitir elegir el material y trabajar con un compañero.',expresion:'Recibir modelos, secuencias de imágenes o una narración de la solución.'},
  {id:'conexion',barrera:'La actividad requiere conexión o equipo personal',representacion:'Preparar una guía impresa y una demostración sin conexión.',participacion:'Organizar estaciones con materiales compartidos y turnos.',expresion:'Aceptar una bitácora en papel o una demostración presencial.'}
];
const IMPACTO_TIZA={funciono:'Facilitó el aprendizaje',parcial:'Ayudó parcialmente',revisar:'Requiere cambios'};
function bancoDuaTiza(){return [...GUIAS_DUA_TIZA,...(S.bancoDua||[])];}
function panelDuaTiza(p){
  if(!validoRuta(p)||p.enBanco)return '';
  const ajustes=p.apoyosDua||[];
  return `<div class="ruta-fila"><b>Inclusión y DUA · ${ajustes.length} ajustes</b>
    ${editableRuta(p)?`<button class="btn" data-id="${esc(p.id)}" onclick="asistenteDuaTiza(this.dataset.id)">Identificar barreras y apoyos</button>`:''}</div>
    ${ajustes.map(x=>{
      const obs=registrosRuta(p).filter(r=>r.ajusteDuaId===x.id&&r.planDuaId===p.id);
      return `<details><summary>${esc(x.barrera)} · ${obs.length} valoraciones</summary>
        <p>${esc(x.representacion)}</p><p>${esc(x.participacion)}</p><p>${esc(x.expresion)}</p>
        <p>${Object.entries(IMPACTO_TIZA).map(([k,t])=>t+' · '+obs.filter(r=>r.impactoDua===k).length).join(' / ')}</p>
        ${editableRuta(p)&&vistaVisible('calificaciones')?`<button class="btn" data-p="${esc(p.id)}" data-a="${esc(x.id)}" onclick="evaluarDuaTiza(this.dataset.p,this.dataset.a)">Valorar el ajuste</button>`:''}</details>`;
    }).join('')}`;
}
function opcionesDuaTiza(c,seleccion){
  const pares=S.planeaciones.filter(p=>!p.enBanco&&coincideRuta(c,p)).flatMap(p=>(p.apoyosDua||[]).map(x=>({id:p.id+'|'+x.id,nombre:(p.titulo||'Clase')+' · '+x.barrera})));
  return opciones(pares,seleccion,{vacio:'Sin ajuste'});
}
function evaluarDuaTiza(pid,id){
  const p=porId(S.planeaciones,pid);
  if(!p||!editableRuta(p)||!porId(p.apoyosDua||[],id))return;
  dialogoEvidenciaRuta(p,'');
  document.getElementById('ruta-dua').value=pid+'|'+id;
}
function asistenteDuaTiza(id){
  const p=porId(S.planeaciones,id);
  if(!p||!editableRuta(p))return;
  ui.borradorDua={p,estado:S,contexto:contextoRuta(p)};
  const alumnos=alumnosDe(p.grupoId).filter(a=>a.piar&&piarDe(a.id));
  abrirModal(`<h2>Diseñar alternativas de acceso</h2>
    <p>${esc(p.objetivo||p.titulo)} · Mantén el objetivo y el criterio de evaluación. Revisa qué impide participar, comprender la tarea o mostrar lo aprendido.</p>
    <label>Situación observada o ajuste del banco<select id="dua-banco" onchange="cargarDuaTiza(this.value)">${opciones(bancoDuaTiza(),'',{vacio:'Personalizar desde cero',texto:x=>x.barrera})}</select></label>
    <p class="ayuda">Escribe medidas generales sin nombres ni diagnósticos. Estos textos se incorporan a la planeación y pueden exportarse.</p>
    ${[['barrera','Barrera observada'],['representacion','Representación · ¿cómo presentar el contenido?'],['participacion','Participación · ¿cómo ofrecer opciones?'],['expresion','Acción y expresión · ¿cómo demostrar el aprendizaje?']].map(([k,t])=>`<label>${t}<textarea rows="2" maxlength="600" id="dua-${k}"></textarea></label>`).join('')}
    <label><input type="checkbox" id="dua-guardar"> Guardar también en mi banco para otras clases</label>
    ${alumnos.length&&vistaVisible('piar')?`<label>Opcional · añadir al PIAR de<select id="dua-al">${opciones(alumnos,'',{vacio:'Solo planeación',texto:nombreAlumno})}</select></label>`:''}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="aplicarDuaTiza()">Añadir sin reemplazar</button></div>`,{ancho:true,alCerrar:()=>delete ui.borradorDua});
}
function cargarDuaTiza(id){
  const x=porId(bancoDuaTiza(),id);
  for(const k of ['barrera','representacion','participacion','expresion'])document.getElementById('dua-'+k).value=x?.[k]||'';
}
function aplicarDuaTiza(){
  const b=ui.borradorDua,p=b?.p;
  if(!p||b.estado!==S||p!==porId(S.planeaciones,p.id)||!coincideRuta(b.contexto,p)||!editableRuta(p)||p.enBanco)return;
  const campos=['barrera','representacion','participacion','expresion'];
  const x=Object.fromEntries(campos.map(k=>[k,document.getElementById('dua-'+k).value.trim()]));
  if(campos.some(k=>!x[k]||x[k].length>600))return aviso('Completa la barrera y las tres alternativas.','error');
  const igual=q=>campos.every(k=>x[k]===q[k]),al=document.getElementById('dua-al')?.value;
  const piar=al&&piarDe(al);
  if(al&&(!piar||!porId(alumnosDe(p.grupoId),al)?.piar))return aviso('Revisa el PIAR seleccionado.','error');
  const agregar=(t,v)=>String(t||'').split('\n').includes(v)?t:[t,v].filter(Boolean).join('\n');
  const medidas='DUA · '+x.representacion+' '+x.participacion;
  if(!p.apoyosDua?.some(igual)){
    guardarVersionPlan(p.id,'Antes de aplicar ajustes DUA');
    (p.apoyosDua||=[]).push({id:uid(),...x});
    p.ajustes=agregar(p.ajustes,medidas);
    p.evaluacion=agregar(p.evaluacion,'DUA · '+x.expresion);
  }
  if(document.getElementById('dua-guardar').checked&&!bancoDuaTiza().some(igual))(S.bancoDua||=[]).push({id:uid(),...x});
  if(piar){
    let a=piar.ajustes.find(q=>q.areaId===p.areaId);
    if(!a){a=nuevoAjustePiar(p.areaId);piar.ajustes.push(a);}
    a.barreras=agregar(a.barreras,x.barrera);a.ajustes=agregar(a.ajustes,medidas+' '+x.expresion);
  }
  tocarPlan(p);cerrarModal();render();aviso('Ajustes incorporados. Puedes valorarlos desde Evaluación integral.','ok');
}
function resumenDuaPiar(id){
  const reg=(S.evidenciasAula||[]).filter(r=>r.alumnoId===id&&r.impactoDua);
  return reg.length?`<details class="tarjeta"><summary>Valoraciones de ajustes en el aula (${reg.length})</summary>
    ${reg.map(r=>`<p>${esc(r.fecha)} · ${esc(nombreArea(r.areaId))} · ${esc(r.barreraDua)} · <b>${esc(IMPACTO_TIZA[r.impactoDua])}</b> · ${esc(r.siguiente)}</p>`).join('')}</details>`:'';
}
