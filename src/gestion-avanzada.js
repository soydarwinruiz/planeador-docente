// Recuperación selectiva: la fuente se consulta sin restaurar el estado ni los archivos del equipo.
function identidadRecuperacionDocente(d){return d.config.identidadAnio||('legacy-'+d.config.anio+'-'+(d.config.periodos?.[0]?.id||'sin-periodo'));}
async function dialogoRecuperacionSelectiva(){
  if(ui.archivo)return aviso('Vuelve al año activo.','error');
  try{const estado=S,[autos,anios]=await Promise.all([api.listarRespaldosAuto(),api.aniosListar()]);if(estado!==S)return;
    abrirModal('<h2>Restauración selectiva</h2><p>Consulta una copia sin reemplazar el año activo. Recupera planeaciones al banco, estudiantes faltantes o notas individuales. Las notas y estudiantes requieren la misma identidad de año y vínculos válidos.</p><h3>Respaldos automáticos</h3><label>Respaldo<select id="sel-auto"><option value="">Seleccionar…</option>'+autos.map(n=>'<option value="'+esc(n)+'">'+esc(nombreRespaldoAuto(n))+'</option>').join('')+'</select></label><button class="btn" onclick="leerFuenteSelectiva(\'auto\')">Consultar</button><h3>Años archivados</h3><label>Año<select id="sel-anio"><option value="">Seleccionar…</option>'+anios.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.anio+' · '+a.archivado)+'</option>').join('')+'</select></label><button class="btn" onclick="leerFuenteSelectiva(\'anio\')">Consultar</button><h3>Archivo externo</h3><label>Contraseña (si está cifrado)<input id="sel-clave" type="password" autocomplete="off"></label><button class="btn" onclick="leerFuenteSelectiva(\'archivo\')">Abrir respaldo…</button><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button></div>',{ancho:true});
  }catch(e){aviso(e.message,'error');}
}
async function leerFuenteSelectiva(tipo){
  if(ui.archivo)return;const estado=S,modal=document.getElementById('sel-auto');
  try{let r;if(tipo==='auto'){const n=modal.value;if(!n)return aviso('Selecciona una copia.','error');r=await api.leerRespaldoSelectivo(n);}
    else if(tipo==='anio'){const n=document.getElementById('sel-anio').value;if(!n)return aviso('Selecciona un año.','error');r={ok:true,datos:await api.aniosLeer(n)};}
    else r=await api.archivoRespaldoSelectivo(document.getElementById('sel-clave').value);
    if(S!==estado||ui.archivo||document.getElementById('sel-auto')!==modal)return;
    if(!r.ok){if(r.error||r.requiereClave)aviso(r.error||'Introduce la contraseña y vuelve a elegir el archivo.','error');return;}
    const d=r.datos;if(!d?.config||!Array.isArray(d.planillas)||!Array.isArray(d.alumnos)||!Array.isArray(d.planeaciones))throw Error('Copia no válida.');
    sanearIds(d);ui.recuperacionSelectiva={estado,datos:d,tipo:'planeaciones',q:''};mostrarSelectivaDocente();
  }catch(e){aviso(e.message,'error');}
}
function opcionesSelectivasDocente(){
  const f=ui.recuperacionSelectiva,d=f.datos,igual=identidadRecuperacionDocente(d)===identidadRecuperacionDocente(S);
  if(f.tipo==='planeaciones')return d.planeaciones.map(p=>({id:p.id,t:p.titulo||'Planeación sin título',p}));
  if(f.tipo==='documentos')return (d.documentosDocente||[]).filter(x=>documentoIntercambioValido(x)).flatMap(x=>{
    const local=porId(S.documentosDocente,x.id),igualContenido=local&&canonCierreDocente(local)===canonCierreDocente(x);
    if(igualContenido)return [];
    return [{id:x.id,t:x.titulo+(local?' · existe una versión local; se conservará como copia':' · nuevo'),doc:x,local:local?canonCierreDocente(local):null}];
  });
  if(f.tipo==='alumnos')return igual?d.alumnos.filter(a=>!porId(S.alumnos,a.id)&&porId(S.grupos,a.grupoId)&&!S.alumnos.some(x=>a.documento&&x.documento===a.documento)).map(a=>({id:a.id,t:nombreAlumno(a)+' · '+nombreGrupoId(a.grupoId),a})):[];
  if(f.tipo==='notas'&&igual&&+d.config.escalaMin===+S.config.escalaMin&&+d.config.escalaMax===+S.config.escalaMax){
    const filas=[];for(const pl of d.planillas)for(const cr of pl.criterios)for(const a of cr.actividades){
      const dest=S.planillas.find(x=>x.id===pl.id&&x.grupoId===pl.grupoId&&x.areaId===pl.areaId&&x.periodoId===pl.periodoId);
      if(!dest||periodoCerradoDocente(dest.periodoId)||!dest.criterios.some(c=>c.id===cr.id&&c.actividades.some(x=>x.id===a.id&&x.nombre===a.nombre&&(!f.sync||(!x.rubricaId&&!a.rubricaId)))))continue;
      for(const [id,n] of Object.entries(d.notas?.[a.id]||{})){
        const al=porId(S.alumnos,id),ant=nota(a.id,id);if(!al||al.grupoId!==pl.grupoId||!Number.isFinite(n)||n<+S.config.escalaMin||n>+S.config.escalaMax||n===ant)continue;
        filas.push({id:a.id+'|'+id,t:nombreAlumno(al)+' · '+a.nombre+' · '+nombrePeriodo(pl.periodoId)+' · '+fmtNota(ant)+' → '+fmtNota(n),actId:a.id,alumnoId:id,n,ant});
      }
    }return filas;
  }return [];
}
function mostrarSelectivaDocente(){
  const f=ui.recuperacionSelectiva;if(!f)return;
  abrirModal('<h2>Recuperar desde '+esc(f.datos.config.anio)+'</h2><p>Los registros se incorporan únicamente tras tu aprobación. Las planeaciones se copian al banco sin alumnos ni resultados. Las notas se recuperan como nota directa y su cambio queda en el registro; no se restaura la selección de rúbrica.</p><label>Tipo<select id="sel-tipo" onchange="ui.recuperacionSelectiva.tipo=this.value;dibujarSelectivaDocente()">'+[['planeaciones','Planeaciones (copias al banco)'],['alumnos','Estudiantes faltantes'],['notas','Notas individuales'],['documentos','Documentos (conservar versiones)']].map(([k,t])=>'<option value="'+k+'" '+(f.tipo===k?'selected':'')+'>'+t+'</option>').join('')+'</select></label><input placeholder="Buscar registros" value="'+esc(f.q)+'" oninput="ui.recuperacionSelectiva.q=this.value;dibujarSelectivaDocente()"><div id="sel-lista" style="max-height:50vh;overflow:auto"></div><div class="botones"><button class="btn" onclick="dialogoRecuperacionSelectiva()">Cambiar origen</button><button class="btn primario" onclick="aplicarSelectivaDocente()">Recuperar seleccionados</button></div>',{ancho:true});dibujarSelectivaDocente();
}
function dibujarSelectivaDocente(){
  const f=ui.recuperacionSelectiva;f.filas=opcionesSelectivasDocente().filter(x=>normalizar(x.t).includes(normalizar(f.q))).slice(0,300);
  document.getElementById('sel-lista').innerHTML=f.filas.length?'<p class="ayuda">Hasta 300 resultados por búsqueda. Selecciona explícitamente las filas que deseas recuperar.</p>'+f.filas.map((x,i)=>'<label><input type="checkbox" data-sel-fila="'+i+'"> '+esc(x.t)+'</label>').join(''):'<p>No hay registros compatibles o faltantes. Comprueba año, escala, grupo, actividad y si el periodo está abierto.</p>';
}
async function aplicarSelectivaDocente(){
  const f=ui.recuperacionSelectiva;if(!f||f.estado!==S||ui.archivo)return;
  const lista=[...document.querySelectorAll('[data-sel-fila]:checked')].map(e=>f.filas[+e.dataset.selFila]).filter(Boolean);if(!lista.length)return aviso('Selecciona registros.','error');
  if(!await confirmar('¿Recuperar '+lista.length+' registros? Las notas seleccionadas podrán sustituir las actuales. Se hará un respaldo previo.',{boton:'Recuperar',peligro:false,papelera:false}))return;
  if(!await respaldarAntesDeCambiar()||S!==f.estado||ui.archivo)return;
  const disponibles=new Map(opcionesSelectivasDocente().map(x=>[x.id,x]));let n=0;
  for(const elegido of lista){
    const x=disponibles.get(elegido.id);if(!x)continue;
    if(f.tipo==='planeaciones'){const p=structuredClone(x.p);p.id=uid();p.titulo=(p.titulo||'Planeación')+' (recuperada)';p.gradoOrigen=porId(f.datos.grupos,p.grupoId)?.grado||p.gradoOrigen;p.grupoId='';p.periodoId='';p.enBanco=true;p.estado='borrador';p.vinculadas=[];p.origenId='';p.mallaItems=[];p.plantillaId='';p.rubricaIds=(p.rubricaIds||[]).filter(id=>porId(S.rubricas,id));p.areaId=porId(S.areas,p.areaId)?p.areaId:'';p.sesiones=(p.sesiones||[]).map(s=>({...s,id:uid(),fecha:'',adjuntos:{}}));S.planeaciones.push(p);n++;}
    else if(f.tipo==='documentos'&&x.local===elegido.local){
      const doc=structuredClone(x.doc),local=porId(S.documentosDocente,doc.id);
      if(local){if(f.sync){const copia={...structuredClone(local),id:uid(),titulo:local.titulo+' (versión local conservada)'};S.documentosDocente.push(copia);S.documentosDocente[S.documentosDocente.findIndex(d=>d.id===doc.id)]=doc;}else{doc.id=uid();doc.titulo+=' (recuperado)';S.documentosDocente.push(doc);}}
      else S.documentosDocente.push(doc);n++;
    }
    else if(f.tipo==='alumnos'){S.alumnos.push(structuredClone(x.a));n++;}
    else if(f.tipo==='notas'&&x.ant===elegido.ant&&permitirActividadDocente(x.actId)){origenNotas(f.sync?'intercambio-seguro':'recuperacion-selectiva');registrarNota(x.actId,x.alumnoId,x.n);n++;}
  }
  delete ui.recuperacionSelectiva;guardar();cerrarModal();render();aviso(n+' registros recuperados. Las planeaciones copiadas no incluyen adjuntos externos.','ok');
}
// Context menus reuse the existing operations, without bypassing confirmations or read-only mode.
let menuContextualDocente=null;
function cerrarMenuContextualDocente(){menuContextualDocente?.remove();menuContextualDocente=null;}
function abrirMenuContextualDocente(e){
  const el=e.target.closest?.('[data-tiza-contexto]');if(!el||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
  const id=el.dataset.tizaId,t=el.dataset.tizaContexto;
  let acciones=[];
  if(t==='plan'&&porId(S.planeaciones,id))acciones=[['Abrir',()=>editarPlaneacion(id)],['Exportar a Word',()=>exportarPlanWord(id)],...(!ui.archivo?[['Duplicar o reutilizar',()=>dialogoReutilizar(id)],['Eliminar',()=>eliminarPlaneacion(id)]]:[])];
  if(t==='instrumento'&&porId(S.rubricas,id))acciones=[['Vista previa',()=>simularInstrumento(id)],['Exportar',()=>dialogoExportarInstrumento(id)],...(!ui.archivo?[['Editar',()=>editarRubrica(id)],['Duplicar',()=>duplicarRubrica(id)],['Favorito',()=>alternarFavoritoInstrumento(id)],['Eliminar',()=>eliminarRubrica(id)]]:[])];
  if(t==='documento'&&porId(S.documentosDocente,id))acciones=[['Abrir',()=>editarDocumentoDocente(id)],['Word',()=>exportarDocumentoDocente(id,'word')],['PDF',()=>exportarDocumentoDocente(id,'pdf')],...(!ui.archivo?[['Duplicar',()=>duplicarDocumentoDocente(id)],['Eliminar',()=>eliminarDocumentoDocente(id)]]:[])];
  if(t==='alumno'&&ui.vista==='seguimiento'&&porId(alumnosDe(ui.seg.grupoId),id)){
    acciones=[['Ficha integral',()=>{ui.seg.alumnoId=id;render();}]];
    if(!ui.archivo) acciones.push(['Citas y compromisos',()=>verCitasDocente(id)]);
  }
  if(t==='grupo'&&porId(S.grupos,id))acciones=[['Ver alumnos',()=>ir('alumnos',{grupoId:id})],['Mapa del aula',()=>verPuestosAula(id)],...(!ui.archivo?[['Editar grupo',()=>editarGrupo(id)],['Eliminar grupo',()=>eliminarGrupo(id)]]:[])];
  if(!acciones.length)return;e.preventDefault();cerrarMenuContextualDocente();
  const menu=document.createElement('div');menu.className='tiza-contextual';menu.setAttribute('role','menu');for(const [t,fn] of acciones){const b=document.createElement('button');b.type='button';b.textContent=t;b.setAttribute('role','menuitem');b.onclick=()=>{cerrarMenuContextualDocente();fn();};menu.appendChild(b);}
  document.body.appendChild(menu);menuContextualDocente=menu;menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-4))+'px';menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-4))+'px';menu.firstElementChild.focus();
}
document.addEventListener('contextmenu',abrirMenuContextualDocente);
document.addEventListener('pointerdown',e=>{if(menuContextualDocente&&!menuContextualDocente.contains(e.target))cerrarMenuContextualDocente();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuContextualDocente){e.stopImmediatePropagation();cerrarMenuContextualDocente();}},true);
window.addEventListener('resize',cerrarMenuContextualDocente);

function documentoIntercambioValido(x){
  return x&&typeof x.id==='string'&&ID_SEGURO.test(x.id)&&typeof x.titulo==='string'&&x.titulo.trim()&&x.titulo.length<=1000&&Array.isArray(x.secciones)&&x.secciones.length<=50&&x.secciones.every(b=>b&&['texto','tabla'].includes(b.tipo)&&typeof b.titulo==='string'&&['texto','tabla'].every(k=>b[k]==null||typeof b[k]==='string'&&b[k].length<=100000));
}
function tarjetaIntercambioDocente(){
  return '<div class="tarjeta"><h2>🔄 Intercambio bidireccional cifrado</h2><p>Publica copias cifradas en una carpeta compartida (OneDrive, Google Drive o USB) y revisa diferencias en otro computador. No se sincroniza la base SQLite directamente.</p><p class="ayuda">Esta primera modalidad es manual. Importa notas directas compatibles del mismo año, estudiantes faltantes y documentos; las planeaciones se reciben como copias al banco. No propaga borrados, adjuntos, asistencia, sesiones QR, historial de notas, claves ni permisos de dispositivos. Para trabajar con las mismas notas, ambos equipos deben partir de una copia del mismo año lectivo.</p><button class="btn" onclick="abrirIntercambioDocente()">Abrir intercambio seguro</button></div>';
}
async function abrirIntercambioDocente(){
  if(ui.archivo)return;const estado=S;
  try{const r=await api.elegirIntercambio();if(S!==estado||ui.archivo)return;if(!r.ok){if(r.error)aviso(r.error,'error');return;}ui.rutaIntercambio=r.ruta;await verIntercambioDocente();}
  catch(e){aviso(e.message,'error');}
}
async function verIntercambioDocente(){
  if(ui.archivo)return;const estado=S;
  try{const r=await api.listarIntercambio();if(S!==estado||ui.archivo)return;if(!r.ok)return aviso(r.error,'error');
    abrirModal('<h2>Intercambio seguro entre equipos</h2><p>'+esc(ui.rutaIntercambio||'Carpeta compartida')+'</p><p>Usa la misma contraseña de al menos 10 caracteres en ambos equipos. No se guarda la contraseña ni se reemplazan las copias existentes.</p><label>Contraseña<input id="sync-clave" type="password" autocomplete="off"></label><button class="btn primario" onclick="publicarIntercambioDocente()">Publicar copia cifrada de este equipo</button><h3>Recibir desde la carpeta</h3><label>Copias disponibles<select id="sync-archivo"><option value="">Seleccionar…</option>'+r.archivos.map(a=>'<option value="'+esc(a.nombre)+'">'+esc(new Date(a.fecha).toLocaleString('es-CO')+' · '+a.nombre.slice(-16))+'</option>').join('')+'</select></label><button class="btn" onclick="recibirIntercambioDocente()">Revisar diferencias</button><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>',{ancho:true});
  }catch(e){aviso(e.message,'error');}
}
async function publicarIntercambioDocente(){
  if(ui.archivo)return;const clave=document.getElementById('sync-clave')?.value,estado=S;if(!clave||clave.length<10)return aviso('Usa una contraseña de al menos 10 caracteres.','error');
  if(!await confirmar('¿Publicar una copia cifrada de las notas, matrícula y documentos para revisar en otro equipo? No se enviarán claves ni archivos externos.',{boton:'Publicar',peligro:false,papelera:false}))return;
  if(!await respaldarAntesDeCambiar()||S!==estado)return;
  try{const r=await api.publicarIntercambio(clave);if(r.ok){aviso('Copia cifrada publicada','ok');await verIntercambioDocente();}else aviso(r.error,'error');}
  catch(e){aviso(e.message,'error');}
}
async function recibirIntercambioDocente(){
  if(ui.archivo)return;const el=document.getElementById('sync-archivo'),nombre=el.value,clave=document.getElementById('sync-clave').value,estado=S;
  if(!nombre||!clave)return aviso('Selecciona una copia y escribe su contraseña.','error');
  try{const r=await api.leerIntercambio(nombre,clave);if(S!==estado||!el.isConnected)return;if(!r.ok)return aviso(r.error,'error');
    sanearIds(r.datos);ui.recuperacionSelectiva={estado,datos:r.datos,tipo:'notas',q:'',sync:true};mostrarSelectivaDocente();
  }catch(e){aviso(e.message,'error');}
}
