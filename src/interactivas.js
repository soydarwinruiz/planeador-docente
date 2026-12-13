// Actividades interactivas. Se reutilizan la colección de pruebas, la sesión QR y la planilla.
const TIPOS_AULA = {
  multiple:'Elección única', varias:'Elección múltiple', vf:'Verdadero o falso', imagen:'Elección de imagen',
  orden:'Ordenar', secuencia:'Ordenar secuencia', huecos:'Completar espacios', corta:'Respuesta corta',
  pares:'Emparejar conceptos', desliza:'Desliza y acierta', zona:'Localizar en la imagen', abierta:'Respuesta abierta',
  decision:'Punto de decisión', encuesta:'Encuesta', sondeoImagen:'Encuesta con imágenes', voto:'Votación',
  valoracion:'Valoración', auto:'Autoevaluación', co:'Coevaluación', salida:'Pregunta de cierre'
};
const FORMATOS_AULA = { interactiva:'Evaluación interactiva', actividad:'Taller interactivo', encuesta:'Encuesta', vivo:'Actividad en vivo' };
const SOLO_CONSULTA = ['decision','encuesta','sondeoImagen','voto','valoracion','auto','co','salida'];
const OPCIONES_AULA = ['multiple','varias','vf','imagen','orden','secuencia','pares','decision','encuesta','sondeoImagen','voto'];
function opcionesAula(obj, valor) {
  return Object.entries(obj).map(([k,t]) => `<option value="${esc(k)}" ${k===valor?'selected':''}>${esc(t)}</option>`).join('');
}
function preguntaAula(tipo) {
  const q = nuevaPregunta(tipo, { puntos: SOLO_CONSULTA.includes(tipo) ? 0 : 1 });
  if (OPCIONES_AULA.includes(tipo)) q.opciones = tipo === 'vf' ? ['Verdadero','Falso'] : ['',''];
  if (['valoracion','auto','co'].includes(tipo)) q.opciones = ['1 · Muy bajo','2 · Bajo','3 · Medio','4 · Alto','5 · Muy alto'];
  if (tipo === 'desliza') Object.assign(q,{min:0,max:100,paso:1,meta:50,margen:0});
  if (tipo === 'zona') q.radio = 8;
  if (tipo === 'salida') q.enunciado = '¿Qué aprendiste hoy y qué te gustaría repasar?';
  if (tipo === 'auto') q.enunciado = '¿Cómo valoras tu participación de hoy?';
  if (tipo === 'co') q.enunciado = '¿Cómo valoras el aporte de tu compañero al trabajo del grupo?';
  return q;
}
function puntosAula(p,q) {
  return p.formato === 'encuesta' || SOLO_CONSULTA.includes(q.tipo) ? 0 : Math.max(0,Number(q.puntos ?? 1));
}
function copiarPreguntasAula(lista) {
  const ids = new Map(lista.map(q => [q.id, uid()]));
  return lista.map(q => {
    const copia = { ...structuredClone(q), id: ids.get(q.id) };
    if (q.saltos) copia.saltos = q.saltos.map(id => id === 'fin' ? id : ids.get(id) || '');
    return copia;
  });
}
function configurarActividad(p, formato) {
  Object.assign(p, { interactiva:true, formato, modalidad:formato === 'vivo' ? 'vivo' : 'individual', tipo:'taller',
    instrucciones:'Lee cada consigna y responde desde tu dispositivo. Tu docente podrá ver tus respuestas.', tiempo:'' });
}
function actividadDesdePlan(id,sid) {
  const {p,s} = planYSesion(id,sid);
  const a = { id:uid(), titulo:s?.titulo || p.titulo || 'Actividad de clase', grupoId:p.grupoId, grado:porId(S.grupos,p.grupoId)?.grado || p.gradoOrigen,
    areaId:p.areaId, periodoId:periodoDeFecha(s?.fecha || hoyISO())?.id || p.periodoId, planeacionId:id, tema:s?.titulo || p.titulo,
    referentesIA:s ? textoSesion(p,s) : [p.titulo,p.objetivo,p.dba,p.competencias].filter(Boolean).join('\n'),
    preguntas:[], respuestas:{}, abiertas:{}, creada:new Date().toISOString() };
  configurarActividad(a,'actividad');
  S.pruebas.push(a); tocarPrueba(a); abrirActividad(a.id);
}
function abrirActividad(id, pestana = 'preguntas') {
  ui.pruebaPest = pestana;
  ir('pruebaEditor',{id});
}
function editorActividad(p) {
  const bloqueada = pruebaProtegida(p);
  const campo = k => `onchange="cambiarPrueba('${p.id}','${k}',this.value)"`;
  return `<fieldset class="act-form" ${bloqueada ? 'disabled' : ''}>
    <div class="tarjeta"><div class="rejilla r2">
      <label>Título<input value="${esc(p.titulo)}" ${campo('titulo')}></label>
      <label>Grupo<select onchange="cambiarGrupoActividad('${p.id}',this.value)">${opcionesGrupos(p.grupoId,'Elegir al aplicar')}</select></label>
      <label>Área<select ${campo('areaId')}>${opcionesAreas(p.areaId,'Selecciona…')}</select></label>
      <label>Periodo<select ${campo('periodoId')}>${opcionesPeriodos(p.periodoId,'Sin periodo')}</select></label>
    </div><label>Instrucciones<textarea rows="2" ${campo('instrucciones')}>${esc(p.instrucciones)}</textarea></label></div>
    <div class="fila act-barra"><button class="btn primario" onclick="catalogoActividad('${p.id}')">＋ Agregar pregunta</button>
    <button class="btn" onclick="abrirBancoPreguntas('${p.id}')">Banco de preguntas</button>
    <button class="btn" onclick="azarActividad('${p.id}')">Pregunta aleatoria</button>
    <button class="btn ia" onclick="dialogoIAPrueba('${p.id}')">Sugerir con IA</button></div></fieldset>
    ${bloqueada ? `<div class="tarjeta fila">Actividad protegida para conservar las respuestas. <button class="btn" onclick="duplicarPrueba('${p.id}',true)">Crear copia editable</button></div>` : ''}
    <div class="fila">
      <button class="btn" ${p.preguntas.length?'':'disabled'} onclick="previaActividad('${p.id}')">Vista previa como estudiante</button>
      ${p.formato==='encuesta'?`<label><input type="checkbox" ${bloqueada?'disabled':''} ${p.anonima?'checked':''} onchange="anonimatoEncuesta('${p.id}',this.checked)"> Encuesta anónima</label>
        <p class="ayuda">${p.anonima?'Sin nombres ni PIN. Un cupo por pestaña, hasta completar el tamaño del grupo. Evita pedir datos personales.':'Encuesta identificada.'} Sin calificaciones.</p>`:''}
    </div>
    ${p.preguntas.map((q,i) => `<div class="tarjeta act-fila"><div><span class="chip">${esc(TIPOS_AULA[q.tipo])}</span> <small>${puntosAula(p,q) ? puntosAula(p,q)+' pt' : 'Sin nota'}</small>
      <h3>${i+1}. ${esc(q.enunciado)}</h3><small>${esc([q.competencia,q.dba,q.evidencia].filter(Boolean).join(' · '))}</small></div>
      ${bloqueada ? '' : `<div class="fila"><button class="btn pequeno" onclick="editarItemAula('${p.id}','${q.tipo}',${i})">Editar</button>
        <button class="icono" title="Subir" onclick="moverPregunta('${p.id}',${i},-1)">▲</button>
        <button class="icono" title="Bajar" onclick="moverPregunta('${p.id}',${i},1)">▼</button>
        <button class="icono" title="Duplicar" onclick="duplicarPregunta('${p.id}',${i})">📑</button>
        <button class="icono" title="Quitar" onclick="eliminarPregunta('${p.id}',${i})">🗑️</button></div>`}</div>`).join('') ||
      '<div class="tarjeta vacio">Combina preguntas de evaluación, decisiones y consultas en una misma actividad.</div>'}`;
}
function cambiarGrupoActividad(id,gid) {
  const p = porId(S.pruebas,id);
  if (!puedeEditarPreguntas(p)) return;
  p.grupoId = gid; delete p.equipos; tocarPrueba(p); render();
}
function catalogoActividad(id) {
  const grupo = (nombre, tipos) => `<h3>${nombre}</h3><div class="act-catalogo">${tipos.map(t =>
    `<button class="btn" onclick="editarItemAula('${id}','${t}')">${esc(TIPOS_AULA[t])}</button>`).join('')}</div>`;
  abrirModal(`<h2>Agregar pregunta</h2>${grupo('Evaluación',Object.keys(TIPOS_AULA).filter(t=>!SOLO_CONSULTA.includes(t)))}
    ${grupo('Recorridos',['decision'])}${grupo('Recoger información sin nota',SOLO_CONSULTA.slice(1))}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button></div>`,{ancho:true});
}
function azarActividad(id) {
  const p = porId(S.pruebas,id);
  const candidatas = bancoPreguntas().filter(x => x.q.tipo !== 'decision' && !p.preguntas.some(q => q.enunciado === x.q.enunciado)
    && (!p.areaId || x.areaId === p.areaId) && (!gradoPrueba(p) || !x.grado || x.grado === gradoPrueba(p)));
  if (!candidatas.length) return aviso('No quedan preguntas del banco para este grado y área. Puedes elegir otra desde el banco.');
  const q = candidatas[Math.floor(Math.random()*candidatas.length)].q;
  editarItemAula(id,q.tipo,-1,q);
}
let borradorItem;
function editarItemAula(pid,tipo,i=-1,original=null) {
  const p = porId(S.pruebas,pid);
  if (!puedeEditarPreguntas(p)) return;
  const q = structuredClone(original || p.preguntas[i] || preguntaAula(tipo));
  if (original) q.id = uid();
  borradorItem = q;
  const informativa = SOLO_CONSULTA.includes(tipo) || p.formato === 'encuesta';
  const entrada = (k,t,ph='',num=false) => `<label>${t}<input id="it-${k}" ${num?'type="number" step="any"':''} placeholder="${esc(ph)}" value="${esc(q[k])}"></label>`;
  const plan = porId(S.planeaciones,p.planeacionId);
  const instrucciones = {orden:'Escribe los elementos en el orden correcto. Se mostrarán mezclados.',secuencia:'Escribe los pasos en el orden correcto. Se mostrarán mezclados.',
    pares:'Escribe cada concepto con su pareja. Las opciones aparecerán mezcladas.',decision:'Selecciona a dónde lleva cada respuesta. Para crear saltos, agrega primero las preguntas de destino.',
    varias:'Marca todas las respuestas correctas. Por defecto se requiere el conjunto exacto.', zona:'Sube una imagen y toca el centro de la zona correcta.',
    co:'Cada participante valora al siguiente en el listado del grupo. El último valora al primero.',
    huecos:'Usa tres guiones bajos (___) por espacio, por ejemplo «El agua se congela a ___ grados». Escribe una línea de respuestas por espacio. Separa alternativas con |.'};
  abrirModal(`<h2>${esc(TIPOS_AULA[tipo])}</h2><div class="act-form">
    ${instrucciones[tipo] ? `<p class="ayuda">${instrucciones[tipo]}</p>` : ''}
    <label>Enunciado<textarea id="it-enunciado" rows="2">${esc(q.enunciado)}</textarea></label>
    <div id="it-opciones"></div>
    ${tipo==='zona' ? `<label>Imagen<input type="file" accept="image/*" onchange="imagenItem(this,-1)"></label><div id="it-mapa"></div>
      ${entrada('radio','Tolerancia (% del ancho y alto)','',true)}` : ''}
    ${tipo==='desliza' ? `<div class="act-catalogo">${[['min','Mínimo'],['max','Máximo'],['paso','Incremento'],['meta','Valor correcto'],['margen','Margen aceptado']].map(([k,t])=>entrada(k,t,'',true)).join('')}</div>` : ''}
    ${['huecos','corta','abierta'].includes(tipo) ? `<label>${tipo==='abierta'?'Respuesta esperada o criterios':tipo==='corta'?'Respuestas aceptadas, separadas por |. Vacío para revisión manual':'Soluciones'}<textarea id="it-respuesta" rows="2">${esc(q.respuesta)}</textarea></label>` : ''}
    ${!informativa && ['abierta','corta'].includes(tipo) ? `<label>Instrumento para la revisión<select id="it-rubricaId">${opcionesInstrumentos(q.rubricaId || plan?.rubricaIds?.[0],'Solo puntaje')}</select></label>` : ''}
    ${informativa ? '<p class="ayuda">Esta pregunta no genera nota.</p>' : entrada('puntos','Puntos · 0 para recoger información sin calificar','',true)}
    ${!informativa && ['pares','huecos','orden','secuencia','varias'].includes(tipo) ? `<label><input type="checkbox" id="it-parcial" ${q.parcial?'checked':''}> Dar puntaje parcial</label>
      <small>${tipo==='varias'?'Cada error resta un acierto. El mínimo es cero.':'Se cuenta cada espacio o posición correcta.'}</small>` : ''}
    <details><summary>Contexto y referentes curriculares</summary>
      ${entrada('contexto','Contexto o lectura')}${entrada('competencia','Competencia',plan?.competencias)}${entrada('dba','DBA',plan?.dba)}${entrada('evidencia','Evidencia',plan?.evidencias)}
      ${plan ? `<button class="btn pequeno" id="it-plan">Traer referentes de la planeación</button>` : ''}</details>
    </div><div id="it-error" role="alert"></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" id="it-guardar">Guardar pregunta</button></div>`,{ancho:true});
  if (plan) document.getElementById('it-plan').onclick = () => {
    for (const [k,v] of Object.entries({competencia:plan.competencias,dba:plan.dba,evidencia:plan.evidencias})) if (v) document.getElementById('it-'+k).value = v;
  };
  if (OPCIONES_AULA.includes(tipo)) pintarOpcionesItem(p,i);
  if (tipo==='zona') mapaItem();
  document.getElementById('it-guardar').onclick = () => {
    if (q.cargando) return aviso('Espera a que termine de cargar la imagen.');
    for (const el of document.querySelectorAll('#modal .act-form [id^="it-"]')) {
      if (['INPUT','SELECT','TEXTAREA'].includes(el.tagName)) q[el.id.slice(3)] = el.type==='checkbox' ? el.checked : el.type==='number' ? (el.value===''?NaN:+el.value) : el.value.trim();
    }
    if (informativa) q.puntos = 0;
    const error = validarItemAula(p,q,i<0?p.preguntas.length:i);
    if (error) { const div = document.getElementById('it-error'); div.className='alerta error'; div.textContent=error; div.scrollIntoView({block:'nearest'}); return; }
    if (!puedeEditarPreguntas(p)) return;
    delete q.cargando;
    if (i<0) p.preguntas.push(q); else p.preguntas[i]=q;
    tocarPrueba(p); cerrarModal(); render();
  };
}

function pintarOpcionesItem(p,i) {
  const q = borradorItem, t = q.tipo;
  const imagen = ['imagen','sondeoImagen'].includes(t);
  const marcar = ['multiple','vf','imagen','varias'].includes(t) && p.formato!=='encuesta';
  q.imagenes ||= []; q.pares ||= []; q.saltos ||= []; q.correctas ||= [];
  const div = document.getElementById('it-opciones');
  div.innerHTML = `${marcar && t!=='varias'?'Marca la respuesta correcta.':''}${q.opciones.map((o,j) => `<div class="act-opcion">
    ${marcar ? `<input aria-label="Correcta ${j+1}" type="${t==='varias'?'checkbox':'radio'}" name="correcta" ${(t==='varias'?q.correctas.includes(String(j)):q.correcta===LETRAS_OP[j])?'checked':''}>` : `<b>${j+1}</b>`}
    <input class="it-texto" aria-label="Opción ${j+1}" placeholder="${imagen?'Descripción de la imagen':'Opción '+(j+1)}" value="${esc(o)}" ${t==='vf'?'readonly':''}>
    ${imagen ? `<label>Imagen ${j+1}<input type="file" accept="image/*" onchange="imagenItem(this,${j})"><img class="act-mini" alt="" src="${esc(q.imagenes[j])}"></label>` : ''}
    ${t==='pares'?`<input class="it-par" placeholder="Pareja" value="${esc(q.pares[j])}">`:''}
    ${t==='decision'?`<select class="it-salto">${opcionesAula({'':'Siguiente',...Object.fromEntries(p.preguntas.slice(i<0?p.preguntas.length:i+1).map(x=>[x.id,x.enunciado.slice(0,55)])),fin:'Terminar'},q.saltos[j])}</select>`:''}</div>`).join('')}
    ${t==='vf'?'':`<div class="fila"><button class="btn pequeno" data-add ${q.opciones.length>= (marcar?6:15)?'disabled':''}>＋ Opción</button>
    <button class="btn pequeno" data-remove ${q.opciones.length<=2?'disabled':''}>Quitar última</button></div>`}`;
  div.querySelectorAll('.it-texto').forEach((el,j)=>el.oninput=()=>q.opciones[j]=el.value.trim());
  div.querySelectorAll('.it-par').forEach((el,j)=>el.oninput=()=>q.pares[j]=el.value.trim());
  div.querySelectorAll('.it-salto').forEach((el,j)=>el.onchange=()=>q.saltos[j]=el.value);
  div.querySelectorAll('[name=correcta]').forEach((el,j)=>el.onchange=()=>{
    if (t==='varias') q.correctas = [...div.querySelectorAll('[name=correcta]')].flatMap((a,k)=>a.checked?[String(k)]:[]);
    else q.correcta=LETRAS_OP[j];
  });
  if (t!=='vf') {
    div.querySelector('[data-add]').onclick=()=>{q.opciones.push('');pintarOpcionesItem(p,i);};
    div.querySelector('[data-remove]').onclick=()=>{
      q.opciones.pop();
      for (const lista of [q.pares,q.imagenes,q.saltos]) lista.splice(q.opciones.length);
      q.correctas = q.correctas.filter(x=>+x<q.opciones.length);
      if (LETRAS_OP.indexOf(q.correcta)>=q.opciones.length) q.correcta='';
      pintarOpcionesItem(p,i);
    };
  }
}
async function imagenItem(input,i) {
  const q=borradorItem;
  if (!input.files[0]) return;
  q.cargando=(q.cargando||0)+1;
  try {
    const {url}=await comprimirImagen(input.files[0]);
    if (!input.isConnected || borradorItem!==q) return;
    if (i<0) { q.imagen=url; delete q.centro; mapaItem(); }
    else { q.imagenes[i]=url; input.nextElementSibling.src=url; }
  } catch { aviso('No se pudo leer la imagen.','error'); }
  finally { q.cargando--; }
}
function mapaItem() {
  const q=borradorItem, div=document.getElementById('it-mapa');
  if (!q.imagen) return;
  div.innerHTML=`<div class="act-mapa"><img src="${esc(q.imagen)}" alt="Señala el punto correcto">${q.centro?`<i style="left:${+q.centro[0]}%;top:${+q.centro[1]}%"></i>`:''}</div>`;
  div.firstElementChild.onclick=e=>{
    const b=e.currentTarget.getBoundingClientRect();
    q.centro=[100*(e.clientX-b.left)/b.width,100*(e.clientY-b.top)/b.height]; mapaItem();
  };
}
function validarItemAula(p,q,i) {
  const t=q.tipo, o=q.opciones || [], califica=puntosAula(p,q)>0;
  if (!Object.hasOwn(TIPOS_AULA,t) || !q.enunciado?.trim()) return 'Escribe el enunciado.';
  if (!Number.isFinite(q.puntos??1) || q.puntos<0) return 'Usa un puntaje de cero o más.';
  if (OPCIONES_AULA.includes(t) && (o.length<2 || o.some(x=>!x.trim()) || new Set(o).size!==o.length)) return 'Escribe opciones diferentes y completas.';
  if (califica && ['multiple','vf','imagen'].includes(t) && !o[LETRAS_OP.indexOf(q.correcta)]) return 'Marca la opción correcta.';
  if (califica && t==='varias' && !q.correctas?.length) return 'Marca las opciones correctas.';
  if (t==='pares' && (o.some((_,j)=>!q.pares?.[j]) || new Set(q.pares).size!==o.length)) return 'Escribe una pareja diferente por concepto.';
  if (t==='decision' && q.saltos?.some(x=>x && x!=='fin' && p.preguntas.findIndex(a=>a.id===x)<=i)) return 'Elige destinos posteriores a la decisión.';
  if (t==='huecos') {
    const n=q.enunciado.split('___').length-1;
    if (!n || n>30 || (califica && (q.respuesta.split('\n').length!==n || q.respuesta.split('\n').some(x=>!x.trim())))) return 'Usa ___ para cada espacio (hasta 30) y una línea de solución por espacio.';
  }
  if (t==='desliza' && (!['min','max','paso','meta','margen'].every(k=>Number.isFinite(q[k])) ||
    q.min>=q.max || q.paso<=0 || q.margen<0 || q.meta<q.min || q.meta>q.max ||
    Math.abs(q.min+Math.round((q.meta-q.min)/q.paso)*q.paso-q.meta)>q.margen+1e-8)) return 'Revisa el intervalo, el incremento y el valor que se debe alcanzar.';
  if (t==='zona' && (!q.imagen || !q.centro || !(q.radio>=1 && q.radio<=100))) return 'Carga una imagen, marca la zona y define una tolerancia de 1 a 100.';
  if (['imagen','sondeoImagen'].includes(t) && o.some((_,j)=>!q.imagenes?.[j])) return 'Carga una imagen por opción.';
  return '';
}
function publicaActividad(q) {
  const {id,tipo,enunciado,contexto,imagen,imagenes,min,max,paso,saltos}=q;
  const desordenar = a => {
    const copia = [...a];
    for (let i=copia.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [copia[i],copia[j]]=[copia[j],copia[i]];
    }
    return copia;
  };
  return { id,tipo,enunciado,contexto,imagen,imagenes,min,max,paso,saltos,
    opciones:['orden','secuencia'].includes(tipo)?desordenar(q.opciones):q.opciones,
    pares:tipo==='pares'?desordenar(q.pares):undefined };
}
async function previaActividad(id) {
  const p=porId(S.pruebas,id);
  const html=await api.qrPrevia({titulo:p.titulo,instrucciones:p.instrucciones,interactiva:true,
    nombre:'Estudiante',par:'Compañero de ejemplo',respuestas:{},preguntas:p.preguntas.map(publicaActividad)});
  abrirModal(`<h2>Vista previa como estudiante</h2>
    <p class="ayuda">Recorre la actividad a tu ritmo. No se guardan respuestas.</p>
    <iframe title="Vista previa" sandbox="allow-scripts" style="width:100%;height:58vh;border:0"></iframe>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`);
  document.querySelector('#modal iframe').srcdoc=html;
}
function anonimatoEncuesta(id,activo) {
  const p=porId(S.pruebas,id);
  if (!puedeEditarPreguntas(p) || p.formato!=='encuesta') return;
  p.anonima=activo;
  if (activo && p.modalidad==='equipos') p.modalidad='individual';
  if (activo) { delete p.equipos; delete p.paresActividad; }
  delete p.listadoAula;
  tocarPrueba(p); render();
}
// La identidad de la entrega se conserva aunque cambie la matrícula o el orden de la lista.
function participantesAula(p) {
  if ((p.anonima || p.modalidad==='equipos') && p.listadoAula && pruebaProtegida(p)) return p.listadoAula;
  const grupo=alumnosDe(p.grupoId);
  if (p.anonima) return grupo.map((_,i)=>({id:uid(),nombres:'Participante',apellidos:'',anonimo:true}));
  if (p.modalidad!=='equipos') return grupo;
  return (p.equipos||[]).map((ids,i)=>{
    const historico=!!p.registros && Object.keys(p.registros).length>0;
    const miembros=ids.map(id=>porId(historico?S.alumnos:grupo,id) ||
      (historico?{id,nombres:'Retirado',apellidos:''}:null)).filter(Boolean);
    if (!miembros.length) return null;
    const id=ids.find(id=>p.registros?.[id]) || miembros[0].id;
    return {id,equipo:`Equipo ${i+1}`, miembros};
  }).filter(Boolean);
}
function listadoSesionAula(p,lista) {
  const identidad=({id,nombres,apellidos})=>({id,nombres,apellidos});
  return lista.map(a=>a.equipo ? {id:a.id,equipo:a.equipo,miembros:a.miembros.map(identidad)} : identidad(a));
}
function pinParticipante(a) { return porId(S.alumnos,a.miembros?.[0]?.id || a.id)?.pin; }
function nombreParticipante(a) { return a.equipo || nombreAlumno(a); }
function asignarEquipos(pid) {
  const p=porId(S.pruebas,pid);
  if (!puedeEditarPreguntas(p)) return;
  const al=alumnosDe(p.grupoId);
  abrirModal(`<h2>Equipos de trabajo</h2><p>Un dispositivo y una entrega por equipo. Se usa el PIN del primer integrante. El puntaje se comparte con todos sus integrantes.</p>
    ${al.map((a,i)=>`<label class="act-opcion">${esc(nombreAlumno(a))}<input type="number" min="1" max="${al.length}" value="${(p.equipos?.findIndex(g=>g.includes(a.id))+1)||Math.floor(i/3)+1}" class="it-equipo"></label>`).join('')}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" id="guardar-equipos">Guardar equipos</button></div>`);
  document.getElementById('guardar-equipos').onclick=()=>{
    const grupos={};
    const numeros=[...document.querySelectorAll('.it-equipo')].map(el=>+el.value);
    if (numeros.some(n=>!Number.isInteger(n)||n<1||n>al.length)) return aviso('Revisa los números de equipo.','error');
    numeros.forEach((n,i)=>(grupos[n] ||= []).push(al[i].id));
    p.equipos=Object.values(grupos); tocarPrueba(p); cerrarModal(); render();
  };
}
function opcionesSesionAula(p) {
  const equipos=p.modalidad==='equipos';
  return `<div class="tarjeta"><label>Modalidad<select ${pruebaProtegida(p)?'disabled':''} onchange="cambiarPrueba('${p.id}','modalidad',this.value);render()">
    ${opcionesAula({individual:'Individual · a su ritmo',vivo:'En vivo · el docente dirige',...(!p.anonima?{equipos:'Por equipos · una entrega compartida'}:{})},p.modalidad)}</select></label>
    ${equipos ? `<button class="btn" ${pruebaProtegida(p)?'disabled':''} onclick="asignarEquipos('${p.id}')">Organizar equipos</button>
      ${participantesAula(p).map(a=>`<p><b>${a.equipo}</b> · ${esc(a.miembros.map(nombreAlumno).join(', '))}</p>`).join('')}`:''}
    ${p.modalidad==='vivo'?'<p>Avanza las preguntas desde el computador. Puedes proyectar los recuentos sin mostrar los nombres.</p>':''}
    ${p.preguntas.some(q=>q.tipo==='co')?'<p>Coevaluación individual. Cada participante valora al siguiente del listado.</p>':''}</div>`;
}
function datosSesionAula(p,op) {
  const al=participantesAula(p), vivo=p.modalidad==='vivo';
  if (p.modalidad==='equipos' && !pruebaProtegida(p) && al.flatMap(a=>a.miembros).length!==alumnosDe(p.grupoId).length)
    throw Error('Organiza los equipos para incluir a todos los estudiantes del grupo.');
  if (!p.preguntas.length) throw Error('Primero agrega preguntas.');
  const co=p.preguntas.some(q=>q.tipo==='co');
  if (!al.length) throw Error('Asigna participantes antes de abrir la actividad.');
  if (p.anonima && (co || p.modalidad==='equipos' || p.formato!=='encuesta')) throw Error('La encuesta anónima requiere participación sin equipos ni coevaluación.');
  if (co && (p.modalidad==='equipos' || al.length<2)) throw Error('Para coevaluar se necesitan dos o más participantes individuales.');
  if (vivo && p.preguntas.some(q=>q.tipo==='decision')) throw Error('Los caminos individuales requieren modalidad individual o por equipos.');
  const preguntas=p.preguntas.map((q,i)=>{
    const error=validarItemAula(p,q,i);
    if (error) throw Error(`Pregunta ${i+1}. ${error}`);
    return publicaActividad(q);
  });
  const previas={};
  const alumnos=al.map((a,i)=>{
    const r=p.registros?.[a.id];
    if (r) previas[a.id]={respuestas:r.valores,entregado:r.entregado,salidas:r.salidas};
    if (co) (p.paresActividad ||= {})[a.id] ||= al[(i+1)%al.length].id;
    const pin=p.anonima?undefined:pinParticipante(a);
    if (!p.anonima && op.pin && !pin && !r?.entregado) throw Error('Falta el PIN de un participante. Revisa la matrícula antes de reanudar.');
    return {id:a.id,nombre:nombreParticipante(a),pin,par:co?nombreAlumno(porId(S.alumnos,p.paresActividad[a.id]) || al[(i+1)%al.length]):''};
  });
  if (p.modalidad==='equipos' || p.anonima) p.listadoAula=listadoSesionAula(p,al);
  else delete p.listadoAula;
  return { interactiva:true, anonima:!!p.anonima, vivo, paso:p.pasoVivo||0, prueba:{titulo:p.titulo,instrucciones:p.instrucciones,preguntas},
    alumnos,grupo:nombreGrupoId(p.grupoId),requierePin:!p.anonima && op.pin,barajar:false,minutos:op.tiempo ? +p.tiempo||45:0,previas };
}
