// Las respuestas y revisiones se guardan por participante y por pregunta, nunca por posición.
function revisarAula(p,q,v,revision) {
  const max=puntosAula(p,q);
  if (!max) return null;
  if (q.tipo==='abierta' || (q.tipo==='corta' && !q.respuesta)) return revision?.puntos ?? null;
  const acepta=(texto,clave)=>clave.split('|').some(x=>x.trim() && x.trim().toLowerCase()===texto.trim().toLowerCase());
  if (q.parcial && Array.isArray(v)) {
    let aciertos=0, total=0;
    if (q.tipo==='varias') {
      total=q.correctas.length;
      aciertos=v.reduce((n,x)=>n+(q.correctas.includes(x)?1:-1),0);
    } else if (['pares','huecos','secuencia','orden'].includes(q.tipo)) {
      const clave=q.tipo==='pares'?q.pares:q.tipo==='huecos'?q.respuesta.split('\n'):q.opciones;
      total=clave.length;
      aciertos=clave.filter((x,i)=>v[i] && (q.tipo==='huecos'?acepta(v[i],x):v[i]===x)).length;
    }
    if (total) return Math.round(max*Math.max(0,aciertos)/total*1000)/1000;
  }
  if (!respuestaCompleta(q,v)) return 0;
  const iguales=(a,b)=>a.length===b.length && a.every((x,i)=>x===b[i]);
  let bien=false;
  switch(q.tipo) {
    case 'corta': bien=acepta(v,q.respuesta); break;
    case 'huecos': bien=q.respuesta.split('\n').every((x,i)=>acepta(v[i],x)); break;
    case 'varias': bien=iguales([...v].sort(),[...q.correctas].sort()); break;
    case 'orden': case 'secuencia': bien=iguales(v,q.opciones); break;
    case 'pares': bien=iguales(v,q.pares); break;
    case 'desliza': bien=Math.abs(+v-q.meta)<=q.margen+1e-8; break;
    case 'zona': bien=Math.hypot(v[0]-q.centro[0],v[1]-q.centro[1])<=q.radio; break;
    default: bien=LETRAS_OP[+v]===q.correcta;
  }
  return bien?max:0;
}
function resultadoAula(p,aid) {
  const r=p.registros?.[aid];
  if (!r) return null;
  let max=0,total=0,pendientes=0;
  const detalle=recorridoActividad(p.preguntas,r.valores).map(q=>{
    const v=r.valores[q.id], revision=r.revision?.[q.id];
    const puntos=revisarAula(p,q,v,revision), posibles=puntosAula(p,q);
    max+=posibles;
    if (posibles && puntos==null) pendientes++;
    total+=puntos||0;
    return {q,v,puntos,posibles,revision};
  });
  const sinCamino=detalle.some(d=>d.q.tipo==='decision' && !respuestaCompleta(d.q,d.v));
  const nota=max && r.entregado && !pendientes && !sinCamino ? convertirPuntaje(total,max) : null;
  return { total:Math.round(total*1000)/1000,max,pendientes,sinCamino,nota,detalle,sinEntregar:!r.entregado };
}
function etiquetaRespuesta(p,a,q,v) {
  if (v==null || v==='') return 'Sin respuesta';
  if (q.tipo==='zona') return v.map(x=>x.toFixed(1)+'%').join(', ');
  if (q.tipo==='varias') return v.map(x=>q.opciones[x]).join(', ');
  if (q.tipo==='pares') return q.opciones.map((o,i)=>o+' → '+(v[i] || '—')).join(' · ');
  if (Array.isArray(v)) return v.join(' → ');
  if (q.tipo==='co') {
    const par=porId(S.alumnos,p.paresActividad?.[a.id]);
    return (par?nombreAlumno(par)+' · ':'')+q.opciones[v];
  }
  return q.opciones?.length ? q.opciones[v] : v;
}
function resultadosActividad(p) {
  return participantesAula(p).map(a=>({a,r:resultadoAula(p,a.id)})).filter(x=>x.r && !x.r.sinEntregar);
}
function estadisticasActividad(p,filas) {
  return p.preguntas.map(q=>{
    const items=filas.map(({r})=>r.detalle.find(d=>d.q.id===q.id)).filter(Boolean);
    const calificados=items.filter(d=>d.puntos!=null);
    const porcentaje=calificados.length ? Math.round(100*calificados.reduce((s,d)=>s+d.puntos,0)/calificados.length/puntosAula(p,q)) : null;
    const reforzar=porcentaje!=null && convertirPuntaje(porcentaje,100)<S.config.notaAprobacion;
    return {q,porcentaje,reforzar};
  });
}
// Agrupa por aprendizaje y pondera por los puntos de cada pregunta del recorrido.
function aprendizajesAula(p,filas) {
  const grupos=new Map();
  for (const {r} of filas) for (const {q,puntos,posibles} of r.detalle) {
    if (!posibles || puntos==null) continue;
    const tema=q.competencia||q.dba||q.evidencia||q.enunciado;
    const grupo=grupos.get(tema)||{tema,total:0,max:0};
    grupo.total+=puntos; grupo.max+=posibles; grupos.set(tema,grupo);
  }
  const umbral=S.config.notaAprobacion;
  return [...grupos.values()].map(g=>{
    const notaGrupo=convertirPuntaje(g.total,g.max);
    const accion=notaGrupo<umbral?'Retomar':notaGrupo<(Number(umbral)+Number(S.config.escalaMax))/2?'Reforzar':'Continuar';
    return {...g,accion,porcentaje:Math.round(100*g.total/g.max)};
  }).sort((a,b)=>a.porcentaje-b.porcentaje);
}
function panelAprendizajes(p,filas) {
  const lista=aprendizajesAula(p,filas);
  if (!lista.length) return '';
  return `<div class="tarjeta"><h3>Aprendizajes del grupo</h3>
    <p class="ayuda">Puntos obtenidos sobre los posibles en las respuestas calificadas. Las pendientes quedan fuera del cálculo.</p>
    <table class="tabla"><thead><tr><th>Aprendizaje</th><th>Logro</th><th>Recomendación</th></tr></thead>
    <tbody>${lista.map(x=>`<tr><td style="overflow-wrap:anywhere">${esc(x.tema)}</td><td>${x.porcentaje}%</td><td>${x.accion}</td></tr>`).join('')}</tbody></table>
    ${lista.some(x=>x.accion!=='Continuar')?`<button class="btn" onclick="planDeRefuerzo('${p.id}')">Llevar a la siguiente planeación</button>`:''}</div>`;
}
function planDeRefuerzo(id) {
  const p=porId(S.pruebas,id);
  const texto=aprendizajesAula(p,resultadosActividad(p)).filter(x=>x.accion!=='Continuar')
    .map(x=>`${x.accion} · ${x.tema} (${x.porcentaje}%)`).join('\n');
  const planes=S.planeaciones.filter(x=>x.grupoId===p.grupoId && x.areaId===p.areaId && x.id!==p.planeacionId)
    .sort((a,b)=>(b.fechaInicio||'').localeCompare(a.fechaInicio||''));
  abrirModal(`<h2>Para la siguiente clase</h2>
    <label>Planeación de ${esc(nombreGrupoId(p.grupoId))}<select id="act-plan"><option value="">Crear una planeación</option>
      ${planes.map(x=>`<option value="${esc(x.id)}">${esc(x.fechaInicio)} · ${esc(x.titulo||'Sin título')}</option>`).join('')}</select></label>
    <label>Aprendizajes por reforzar<textarea id="act-refuerzo" rows="5">${esc(texto)}</textarea></label>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" id="act-llevar">Continuar</button></div>`);
  document.getElementById('act-llevar').onclick=()=>{
    const plan=porId(planes,document.getElementById('act-plan').value);
    const refuerzo=document.getElementById('act-refuerzo').value.trim();
    if (!refuerzo) return aviso('Indica qué deseas reforzar.');
    cerrarModal();
    if (plan) {
      if (!plan.refuerzoActividad?.includes(refuerzo)) {
        plan.refuerzoActividad=[plan.refuerzoActividad,refuerzo].filter(Boolean).join('\n');
        tocarPlan(plan);
      }
      return editarPlaneacion(plan.id);
    }
    nuevaPlaneacion();
    document.getElementById('m-grupo').value=p.grupoId; actualizarAreasModal();
    document.getElementById('m-area').value=p.areaId; actualizarPlantillaModal();
    document.getElementById('m-titulo').value='Refuerzo · '+p.titulo;
    document.getElementById('m-titulo').dataset.refuerzo=refuerzo;
  };
}
function resumenActividad(p) {
  const filas=resultadosActividad(p);
  const refuerzo=estadisticasActividad(p,filas).filter(x=>x.reforzar);
  return {logrado:`${p.titulo} · ${filas.length} entregas. ${filas.filter(x=>x.r.pendientes).length} por revisar.`,
    pendiente:refuerzo.map(({q,porcentaje})=>`Repasar ${q.competencia||q.dba||q.evidencia||q.enunciado} (${porcentaje}% de los puntos).`).join('\n')};
}
function incorporarActividad(id) {
  const resumen=resumenActividad(porId(S.pruebas,id));
  for (const [k,v] of [['mc-recuento',resumen.logrado],['mc-retomar',resumen.pendiente]]) {
    const el=document.getElementById(k);
    if (v && !el.value.includes(v)) el.value=[el.value,v].filter(Boolean).join('\n');
  }
}
function distribucionAula(p,q,enCurso=false) {
  const valores=Object.values(p.registros||{}).filter(r=>(enCurso||r.entregado) && respuestaCompleta(q,r.valores[q.id])).map(r=>r.valores[q.id]);
  const opciones=['orden','secuencia','pares','co'].includes(q.tipo)?[]:q.opciones || [];
  const conteo=opciones.map((o,i)=>{
    const n=valores.filter(v=>Array.isArray(v)?v.includes(String(i)):v===String(i)).length;
    return `<div class="act-barra-dato">${q.imagenes?.[i]?`<img class="act-mini" alt="" src="${esc(q.imagenes[i])}">`:''}<span>${esc(o)}</span>
      <progress max="${valores.length||1}" value="${n}"></progress><b>${n}</b></div>`;
  }).join('');
  return `<p>${valores.length} ${valores.length===1?'respuesta':'respuestas'}</p>${conteo}`;
}
function informeActividad(p,revisar) {
  const filas=resultadosActividad(p);
  const pendientes=filas.filter(x=>x.r.pendientes);
  const titulo=`<div class="tarjeta act-fila"><strong>${filas.length} entregas · ${pendientes.length} pendientes de revisión</strong>
    <button class="btn" onclick="exportarActividad('${p.id}')" ${filas.length?'':'disabled'}>Informe grupal en Word</button></div>`;
  if (!filas.length) return titulo+'<div class="tarjeta vacio">Cuando entreguen la actividad aparecerán aquí sus respuestas.</div>';
  const panelFormativo=p.instrumentoFormativo?informeFormativoDocente(p):'';
  const lista=filas.map(({a,r})=>`<div class="act-fila"><div><b>${esc(nombreParticipante(a))}</b>
    ${a.equipo?`<p>${esc(a.miembros.map(nombreAlumno).join(', '))}</p>`:''}
    <p>${r.max?`${r.total} / ${r.max} puntos · ${estadoNotaPrueba(r)}`:'Sin nota'}</p></div>
    <div class="fila"><button class="btn pequeno" onclick="verEntregaAula('${p.id}','${a.id}')">${r.pendientes?'Revisar':'Ver entrega'}</button>
    <button class="btn pequeno" onclick="exportarActividad('${p.id}','${a.id}')">Word</button></div></div>`).join('');
  const detalle=estadisticasActividad(p,filas).map(({q,porcentaje,reforzar},i)=>`<details class="tarjeta">
    <summary>${i+1}. ${esc(q.enunciado)} ${porcentaje==null?'':`<span class="chip">${porcentaje}% de los puntos${reforzar?' · Reforzar':''}</span>`}</summary>
    <p class="ayuda">${esc([q.competencia,q.dba,q.evidencia].filter(Boolean).join(' · '))}</p>${distribucionAula(p,q)}</details>`).join('');
  return titulo+panelFormativo+(revisar?'':panelAprendizajes(p,filas)+detalle)+`<div class="tarjeta">${lista}</div>`+
    (revisar && filas.some(x=>x.r.max) ? tarjetaEnviarPlanilla(p) : '');
}
function verEntregaAula(id,aid) {
  const p=porId(S.pruebas,id), a=porId(participantesAula(p),aid);
  const r=resultadoAula(p,aid);
  abrirModal(`<h2>${esc(nombreParticipante(a))}</h2>${r.detalle.map(({q,v,posibles,puntos,revision})=>`<div class="tarjeta">
    <strong>${esc(q.enunciado)}</strong><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(etiquetaRespuesta(p,a,q,v))}</p>
    ${q.tipo==='zona' && v ? `<div class="act-mapa"><img alt="" src="${esc(q.imagen)}"><i style="left:${+v[0]}%;top:${+v[1]}%"></i></div>`:''}
    ${posibles ? `<b>${puntos??'Por revisar'} / ${posibles}</b>` : ''}
    ${revision?.comentario?`<p>${esc(revision.comentario)}</p>`:''}
    ${posibles && (q.tipo==='abierta'||(q.tipo==='corta'&&!q.respuesta)) ? `<button class="btn pequeno" onclick="valorarAula('${id}','${aid}','${q.id}')">Valorar respuesta</button>`:''}</div>`).join('')}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`,{ancho:true});
}
function valorarAula(id,aid,qid) {
  const p=porId(S.pruebas,id), q=porId(p.preguntas,qid), registro=p.registros[aid];
  const rev=registro.revision?.[qid], instrumento=rev?.instrumento || porId(S.rubricas,q.rubricaId);
  const niveles=instrumento && (tipoInstrumento(instrumento)==='cotejo'?[{nombre:'No',valor:0},{nombre:'Sí',valor:1}]:instrumento.niveles);
  const texto=registro.valores[qid]||'';
  abrirModal(`<h2>${esc(q.enunciado)}</h2><p>${esc(texto||'Sin respuesta')}</p>
    <p class="ayuda">${esc(q.respuesta)}</p>
    ${instrumento ? `<h3>${esc(instrumento.nombre)}</h3>${instrumento.criterios.map((c,i)=>`<label>${esc(c.nombre)} (${porcentajeInstrumento(instrumento,c).toFixed(1)}%)
      <select class="act-criterio"><option value="">Elegir nivel</option>${niveles.map((n,k)=>`<option value="${k}" ${rev?.indices?.[i]===k?'selected':''}>${esc(n.nombre)} · ${esc(instrumento.descriptores?.[c.id]?.[k]||n.valor)}</option>`).join('')}</select></label>`).join('')}`:''}
    <label>Puntos sobre ${q.puntos}<input type="number" step="any" id="act-puntos" min="0" max="${q.puntos}" value="${rev?.puntos??''}" ${instrumento?'readonly':''}></label>
    <label>Comentario<textarea id="act-comentario">${esc(rev?.comentario)}</textarea></label>
    <p class="ayuda">Si usas IA se enviará al proveedor configurado el texto de la respuesta. Comprueba que no incluya nombres ni datos privados. Revisa la propuesta antes de guardar.</p>
    <div class="botones"><button class="btn" id="act-cancelar">Volver</button><button class="btn ia" id="act-ia" ${texto?'':'disabled'}>Sugerir con IA</button>
    <button class="btn primario" id="act-guardar">Guardar valoración</button></div>`,{ancho:true});
  const por=id=>document.getElementById('act-'+id);
  const selectores=[...document.querySelectorAll('.act-criterio')];
  const puntos=por('puntos');
  function calcular() {
    if (!instrumento) return;
    if (selectores.some(s=>s.value==='')) { puntos.value=''; return; }
    const max=Math.max(...niveles.map(n=>+n.valor));
    if(!pesosInstrumentoValidos(instrumento)||!Number.isFinite(max)||max<=0){puntos.value='';return;}
    const pesos=instrumento.criterios.map(pesoInstrumento);
    const media=selectores.reduce((sum,s,i)=>sum+Number(niveles[s.value].valor)*pesos[i],0)/pesos.reduce((x,y)=>x+y,0);
    puntos.value=String(Math.round(q.puntos*media/max*100)/100);
  }
  selectores.forEach(s=>s.onchange=calcular);
  por('cancelar').onclick=()=>verEntregaAula(id,aid);
  por('guardar').onclick=()=>{
    calcular();
    if (!puntos.value || +puntos.value<0 || +puntos.value>q.puntos) return aviso('Completa la valoración y revisa los puntos.','error');
    (registro.revision ||= {})[qid]={puntos:+puntos.value,comentario:por('comentario').value.trim(),
      indices:selectores.map(s=>+s.value), instrumento:instrumento?structuredClone(instrumento):undefined};
    tocarPrueba(p); render(); verEntregaAula(id,aid);
  };
  por('ia').onclick=async function() {
    if (sinIA()) return;
    this.disabled=true; this.textContent='Evaluando…';
    const contexto=[q.enunciado,q.respuesta,instrumento ? textoInstrumento(instrumento) :
      'Un único criterio de cumplimiento, con niveles enteros de 0 (sin logro) a 10 (logro total).', 'Texto del trabajo: '+texto].join('\n');
    const huella=()=>JSON.stringify([puntos.value,por('comentario').value,...selectores.map(s=>s.value)]);
    const antes=huella();
    const r=await api.sugerirIA({ia:S.config.ia,tarea:'retro',contexto});
    if (!this.isConnected) return;
    this.disabled=false; this.textContent='Sugerir con IA';
    if (!r.ok) return aviso(r.error,'error');
    if (huella()!==antes) return aviso('Se conservaron los cambios que hiciste mientras respondía la IA.');
    if (instrumento) {
      selectores.forEach((s,i)=>s.value=String(r.datos.criterios?.[i]?.nivel??''));
      calcular();
    } else {
      const nivel=r.datos.criterios?.[0]?.nivel;
      if (Number.isFinite(nivel) && nivel>=0 && nivel<=10) puntos.value=String(Math.round(q.puntos*nivel*10)/100);
    }
    por('comentario').value=r.datos.retroalimentacion||'';
  };
}
async function exportarActividad(id,aid) {
  const p=porId(S.pruebas,id), lista=resultadosActividad(p).filter(({a})=>!aid||a.id===aid);
  const filas=lista.flatMap(({a,r})=>r.detalle.map(({q,v,puntos,posibles,revision})=>[
    a.equipo ? a.equipo+' · '+a.miembros.map(nombreAlumno).join(', ') : nombreParticipante(a),
    [q.enunciado,q.competencia,q.dba,q.evidencia].filter(Boolean).join('\n'),etiquetaRespuesta(p,a,q,v),
    posibles?`${puntos??'Pendiente'} / ${posibles}`:'Sin nota',revision?.comentario||'',r.max?estadoNotaPrueba(r):'—']));
  const resp=await api.exportarWordCurricular('tabla',p.titulo+' - '+(aid?nombreParticipante(lista[0].a):'Resultados'),{
    config:S.config,titulo:p.titulo,subtitulo:`${nombreGrupoId(p.grupoId)} · ${nombreArea(p.areaId)}`,horizontal:true,
    columnas:['Participante','Pregunta y referentes','Respuesta','Puntos','Comentario','Nota'].map((t,i)=>({t,ancho:[17,24,21,10,20,8][i]})),filas});
  if (resp.error) aviso(resp.error,'error');
  return resp;
}

function panelEnVivo(p,proyectado=false) {
  const vivo=p.modalidad==='vivo', i=vivo?p.pasoVivo||0:ui.itemProyectado||0;
  const q=p.preguntas[i]||p.preguntas[0];
  return `<div class="tarjeta" ${proyectado?'':'id="act-panel"'}><div class="act-fila"><b>${vivo?'En vivo':'Participación'} · ${i+1} / ${p.preguntas.length}</b>
    <div class="fila">
      <button class="btn" ${!sesionQR.abierta||sesionQR.transicion?'disabled':''} onclick="alternarPausaAula()">${sesionQR.pausa?'Reanudar':'Pausar'}</button>
      <button class="btn" ${i && !sesionQR.transicion && (!vivo||sesionQR.abierta)?'':'disabled'} onclick="pasarActividad(-1)">Anterior</button>
      <button class="btn primario" ${i+1<p.preguntas.length && !sesionQR.transicion && (!vivo||sesionQR.abierta)?'':'disabled'} onclick="pasarActividad(1)">Siguiente</button>
      ${proyectado || p.anonima ? '' : `<button class="btn" onclick="respuestasRecibidas('${p.id}','${q.id}')">Ver respuestas</button>`}
      <button class="btn" onclick="${proyectado?'cerrarModal()':'proyectarActividad()'}">${proyectado?'Salir de la proyección':'Proyectar recuento'}</button></div></div>
      <div class="act-conexion">${estadoGrupoAula(p,q,proyectado)}</div>
      <h2>${esc(q.enunciado)}</h2>${distribucionAula(p,q,true)}</div>`;
}
function respuestasRecibidas(id,qid) {
  const p=porId(S.pruebas,id);
  if (sesionQR?.pruebaId!==id || p.anonima || document.getElementById('act-proyector')) return;
  const q=porId(p.preguntas,qid);
  const filas=participantesAula(p).map(a=>{
    const e=sesionQR.alumnos[a.id], v=e?.valores?.[qid];
    const respuesta=respuestaCompleta(q,v)?etiquetaRespuesta(p,a,q,v):
      !e?.ingreso?'Sin entrar':v==null?'Sin respuesta':'En curso';
    return `<tr><td>${esc(nombreParticipante(a))}</td><td style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(respuesta)}</td></tr>`;
  });
  abrirModal(`<h2>Respuestas recibidas</h2><p>${esc(q.enunciado)}</p>
    <p class="ayuda">Vista del docente. Las respuestas pueden cambiar hasta la entrega.</p>
    <table class="tabla"><thead><tr><th>Participante</th><th>Respuesta</th></tr></thead><tbody>${filas.join('')}</tbody></table>
    <div class="botones"><button class="btn" onclick="respuestasRecibidas('${id}','${qid}')">Actualizar</button>
    <button class="btn primario" onclick="cerrarModal();render()">Cerrar</button></div>`);
}
function proyectarActividad() {
  ocultarPinesQR();
  const p=porId(S.pruebas,sesionQR.pruebaId);
  abrirModal(`<section id="act-proyector">${panelEnVivo(p,true)}</section>`,{ancho:true});
  document.getElementById('modal').classList.add('act-proyectando');
}
function refrescarPanelAula(p) {
  const panel=document.getElementById('act-proyector');
  if (panel) panel.innerHTML=panelEnVivo(p,true);
}
function estadoGrupoAula(p,q,proyectado=false) {
  const estados=Object.values(sesionQR.alumnos);
  const activos=estados.filter(x=>x.ingreso&&!x.entregado);
  const sinRed=activos.filter(x=>Date.now()-(x.ultimo||0)>8000);
  const n=estados.filter(x=>respuestaCompleta(q,x.valores?.[q.id])).length;
  const pct=Math.round(100*n/(estados.length||1));
  const ausentes=p.anonima?'':sinRed.map(x=>porId(participantesAula(p),x.alumnoId)).filter(Boolean).map(nombreParticipante).join(', ');
  return `<p>${sesionQR.transicion?'Confirmando envíos… · ':sesionQR.pausa?'En pausa · ':''}${activos.length-sinRed.length} conectados · ${sinRed.length} sin conexión · ${estados.filter(x=>!x.ingreso).length} sin entrar · ${estados.filter(x=>x.entregado).length} entregas</p>
    <div class="fila"><progress aria-label="Participación" value="${pct}" max="100"></progress><b>${pct}% · ${n} de ${estados.length} respondieron esta pregunta</b></div>
    ${ausentes && !proyectado?`<small class="act-privado">Sin conexión · ${esc(ausentes)}</small>`:''}`;
}
async function leerEstadoAula(ses) {
  const estado=await api.qrEstado();
  if (ses!==sesionQR || estado.codigo!==ses.codigo) return false;
  ses.alumnos=Object.fromEntries(estado.alumnos.map(e=>[e.alumnoId,e]));
  return true;
}
setInterval(async()=>{
  const ses=sesionQR;
  if (!ses?.abierta || ses.transicion || !document.querySelector('.act-conexion')) return;
  const p=porId(S.pruebas,ses.pruebaId);
  if (!p?.interactiva || !await leerEstadoAula(ses)) return;
  const q=p.preguntas[(p.modalidad==='vivo'?p.pasoVivo:ui.itemProyectado)||0];
  for (const el of document.querySelectorAll('.act-conexion')) el.innerHTML=estadoGrupoAula(p,q,!!el.closest('#act-proyector'));
},2200);
async function pausaAula(ses,activar) {
  const estado=await api.qrPausa(ses.codigo,activar);
  if (!estado || ses!==sesionQR) return false;
  Object.assign(ses,estado);
  return true;
}
async function alternarPausaAula() {
  const ses=sesionQR;
  if (!ses?.abierta || ses.transicion) return;
  if (await pausaAula(ses,!ses.pausa)) { render(); refrescarPanelAula(porId(S.pruebas,ses.pruebaId)); }
}
function confirmarTransicion(texto,boton,proyectada) {
  return new Promise(resolve=>{
    abrirModal(`<h2>Revisar envíos</h2><p>${esc(texto)}</p>
      <div class="botones"><button class="btn" onclick="cerrarModal()">Seguir esperando</button>
      <button id="act-continuar" class="btn peligro">${esc(boton)}</button></div>`,{alCerrar:()=>resolve(false)});
    if (proyectada) document.getElementById('modal').classList.add('act-proyectando');
    document.getElementById('act-continuar').onclick=()=>{ resolve(true); cerrarModal(); };
  });
}
async function transicionAula(p,siguiente) {
  const ses=sesionQR;
  if (!ses?.abierta || ses.transicion || ses.pruebaId!==p.id) return false;
  const cierre=siguiente===null, pausada=!!ses.pausa, proyectada=!!document.getElementById('act-proyector');
  ses.transicion=true;
  try {
    if (!await pausaAula(ses,true)) return false;
    render(); refrescarPanelAula(p);
    const limite=Date.now()+4200;
    let alumnos,sinConfirmar;
    do {
      if (!await leerEstadoAula(ses)) return false;
      alumnos=Object.values(ses.alumnos);
      sinConfirmar=alumnos.filter(x=>x.ingreso&&!x.confirmado);
      if (!sinConfirmar.length) break;
      await new Promise(ok=>setTimeout(ok,150));
    } while (Date.now()<limite);
    const q=p.preguntas[p.pasoVivo||0];
    const faltan=alumnos.filter(x=>x.ingreso&&!x.entregado && (cierre || !respuestaCompleta(q,x.valores?.[q.id])));
    const ausentes=alumnos.filter(x=>!x.ingreso).length;
    if (cierre || sinConfirmar.length || faltan.length || ausentes) {
      const texto=`${sinConfirmar.length} ${sinConfirmar.length===1?'dispositivo':'dispositivos'} sin confirmar · ${ausentes} sin entrar · ${faltan.length} ${cierre?'sin entregar':'sin responder'}. ${cierre?'Se entregará lo recibido hasta ahora. ':''}Los cambios pendientes podrían quedar fuera.`;
      if (!await confirmarTransicion(texto,cierre?'Cerrar prueba':'Cambiar de pregunta',proyectada) || ses!==sesionQR) return false;
    }
    if (cierre) {
      await api.qrCerrar(); ses.abierta=false; ses.pausa=null;
    } else {
      if (!await api.qrPaso(ses.codigo,siguiente)) return false;
      p.pasoVivo=siguiente; tocarPrueba(p);
    }
    return true;
  } finally {
    if (ses===sesionQR && ses.abierta && !pausada) await pausaAula(ses,false);
    ses.transicion=false;
    render();
    if (proyectada && ses===sesionQR && ses.abierta) proyectarActividad();
  }
}
async function pasarActividad(d) {
  const ses=sesionQR;
  if (!ses || ses.transicion) return;
  const p=porId(S.pruebas,ses.pruebaId);
  if (p.modalidad==='vivo') return transicionAula(p,(p.pasoVivo||0)+d);
  ui.itemProyectado=(ui.itemProyectado||0)+d;
  render(); refrescarPanelAula(p);
}
// Vista previa compartida por pruebas impresas, talleres y actividades conectadas.
function cambiosPlanilla(p,act) {
  const activos=alumnosDe(p.grupoId);
  const filas=p.interactiva ? resultadosActividad(p) : activos.map(a=>({a,r:resultadoAlumno(p,a.id)}));
  const cambios=[];
  let pendientes=0, retirados=0;
  for (const {a,r} of filas) {
    if (r?.nota==null) { pendientes++; continue; }
    for (const miembro of a.miembros||[a]) {
      if (!porId(activos,miembro.id)) { retirados++; continue; }
      const anterior=nota(act,miembro.id);
      if (anterior!==r.nota) cambios.push({id:miembro.id,nombre:nombreAlumno(miembro),anterior,nueva:r.nota});
    }
  }
  return {cambios,pendientes,retirados};
}
function enviarActividad(p,act) {
  const destino=buscarActividad(act);
  if (!destino || p.anonima) return aviso('Selecciona una actividad de la planilla.','error');
  if(!permitirActividadDocente(act))return;
  const {cambios,pendientes,retirados}=cambiosPlanilla(p,act);
  if (!cambios.length) return aviso('No hay notas nuevas o distintas listas para enviar.');
  const nuevas=cambios.filter(x=>x.anterior==null).length;
  const reemplazos=cambios.length-nuevas;
  abrirModal(`<h2>Revisar notas</h2>
    <p>${esc(nombreGrupoId(p.grupoId))} · ${esc(nombreArea(p.areaId))} · <b>${esc(destino.nombre)}</b></p>
    <p>${nuevas} nuevas · ${reemplazos} diferentes · ${pendientes} pendientes${retirados?' · '+retirados+' fuera del grupo':''}</p>
    <label><input type="radio" name="modo-notas" checked> Solo completar notas vacías</label>
    ${reemplazos?'<label><input type="radio" name="modo-notas" id="act-reemplazar"> También reemplazar las notas diferentes</label>':''}
    <table class="tabla"><thead><tr><th>Estudiante</th><th>Actual</th><th>Propuesta</th><th>Acción</th></tr></thead>
    <tbody>${cambios.map(x=>`<tr><td>${esc(x.nombre)}</td><td>${x.anterior??'—'}</td><td>${x.nueva}</td>
      <td>${x.anterior==null?'Agregar':'<span class="act-cambio">Conservar</span>'}</td></tr>`).join('')}</tbody></table>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" id="act-aplicar"></button></div>`);
  const aplicar=document.getElementById('act-aplicar');
  const reemplazar=()=>document.getElementById('act-reemplazar')?.checked;
  function actualizar() {
    const n=reemplazar()?cambios.length:nuevas;
    aplicar.disabled=!n; aplicar.textContent=`Aplicar ${n} notas`;
    for (const x of document.querySelectorAll('.act-cambio')) x.textContent=reemplazar()?'Reemplazar':'Conservar';
  }
  document.querySelectorAll('[name=modo-notas]').forEach(el=>el.onchange=actualizar);
  actualizar();
  aplicar.onclick=()=>{
    if (buscarActividad(act)!==destino || JSON.stringify(cambiosPlanilla(p,act).cambios)!==JSON.stringify(cambios)) {
      cerrarModal(); return aviso('Los datos cambiaron. Revisa de nuevo el envío.','error');
    }
    if(!permitirActividadDocente(act))return;
    const elegidos=cambios.filter(x=>x.anterior==null || reemplazar());
    for (const x of elegidos) registrarNota(act,x.id,x.nueva);
    p.actividadId=act; tocarPrueba(p); cerrarModal(); render();
    aviso(`${elegidos.length} notas enviadas.`,'ok');
  };
}
