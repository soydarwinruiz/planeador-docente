// Las respuestas y revisiones se guardan por participante y por pregunta, nunca por posición.
function revisarAula(p,q,v,revision) {
  const max=puntosAula(p,q);
  if (!max) return null;
  if (q.tipo==='abierta' || (q.tipo==='corta' && !q.respuesta)) return revision?.puntos ?? null;
  if (!respuestaCompleta(q,v)) return 0;
  const iguales=(a,b)=>a.length===b.length && a.every((x,i)=>x===b[i]);
  const acepta=(texto,clave)=>clave.split('|').some(x=>x.trim().toLowerCase()===texto.trim().toLowerCase());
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
  const lista=filas.map(({a,r})=>`<div class="act-fila"><div><b>${esc(nombreParticipante(a))}</b>
    ${a.equipo?`<p>${esc(a.miembros.map(nombreAlumno).join(', '))}</p>`:''}
    <p>${r.max?`${r.total} / ${r.max} puntos · ${estadoNotaPrueba(r)}`:'Sin nota'}</p></div>
    <div class="fila"><button class="btn pequeno" onclick="verEntregaAula('${p.id}','${a.id}')">${r.pendientes?'Revisar':'Ver entrega'}</button>
    <button class="btn pequeno" onclick="exportarActividad('${p.id}','${a.id}')">Word</button></div></div>`).join('');
  const detalle=estadisticasActividad(p,filas).map(({q,porcentaje,reforzar},i)=>`<details class="tarjeta">
    <summary>${i+1}. ${esc(q.enunciado)} ${porcentaje==null?'':`<span class="chip">${porcentaje}% de los puntos${reforzar?' · Reforzar':''}</span>`}</summary>
    <p class="ayuda">${esc([q.competencia,q.dba,q.evidencia].filter(Boolean).join(' · '))}</p>${distribucionAula(p,q)}</details>`).join('');
  return titulo+(revisar?'':detalle)+`<div class="tarjeta">${lista}</div>`+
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
    ${instrumento ? `<h3>${esc(instrumento.nombre)}</h3>${instrumento.criterios.map((c,i)=>`<label>${esc(c.nombre)}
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
    const media=selectores.reduce((sum,s)=>sum+Number(niveles[s.value].valor),0)/selectores.length;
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
    const r=await api.sugerirIA({ia:S.config.ia,tarea:'retro',contexto});
    if (!this.isConnected) return;
    this.disabled=false; this.textContent='Sugerir con IA';
    if (!r.ok) return aviso(r.error,'error');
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
    a.equipo ? a.equipo+' · '+a.miembros.map(nombreAlumno).join(', ') : nombreAlumno(a),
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
  return `<div class="tarjeta"><div class="act-fila"><b>${vivo?'En vivo':'Participación'} · ${i+1} / ${p.preguntas.length}</b>
    <div class="fila">
      <button class="btn" ${i?'':'disabled'} onclick="pasarActividad(-1)">Anterior</button>
      <button class="btn primario" ${i+1<p.preguntas.length?'':'disabled'} onclick="pasarActividad(1)">Siguiente</button>
      <button class="btn" onclick="${proyectado?'cerrarModal()':'proyectarActividad()'}">${proyectado?'Salir de la proyección':'Proyectar recuento'}</button></div></div>
      <h2>${esc(q.enunciado)}</h2>${distribucionAula(p,q,true)}</div>`;
}
function proyectarActividad() {
  const p=porId(S.pruebas,sesionQR.pruebaId);
  abrirModal(`<section id="act-proyector">${panelEnVivo(p,true)}</section>`,{ancho:true});
  document.getElementById('modal').classList.add('act-proyectando');
}
function refrescarPanelAula(p) {
  const panel=document.getElementById('act-proyector');
  if (panel) panel.innerHTML=panelEnVivo(p,true);
}
async function pasarActividad(d) {
  const ses=sesionQR, p=porId(S.pruebas,ses.pruebaId);
  if (p.modalidad==='vivo') {
    const siguiente=(p.pasoVivo||0)+d;
    if (!await api.qrPaso(ses.codigo,siguiente) || ses!==sesionQR) return aviso('La sesión está cerrada.','error');
    p.pasoVivo=siguiente; tocarPrueba(p);
  } else ui.itemProyectado=(ui.itemProyectado||0)+d;
  render(); refrescarPanelAula(p);
}
function enviarActividad(p,act) {
  const filas=resultadosActividad(p);
  if (!buscarActividad(act)) return aviso('Selecciona una actividad de la planilla.','error');
  let n=0;
  for (const {a,r} of filas) {
    if (r.nota==null) continue;
    for (const miembro of a.miembros||[a]) { registrarNota(act,miembro.id,r.nota); n++; }
  }
  if (!n) return aviso('Aún no hay calificaciones completas para enviar.');
  p.actividadId=act; tocarPrueba(p); render();
  aviso(`${n} notas enviadas. Pendientes de revisión: ${filas.filter(x=>x.r.pendientes).length}.`,'ok');
}
