'use strict';
// Ejecutar con Node 22.13 o posterior en la raíz del proyecto Tiza. No usa el perfil del docente.
// Se cargan los scripts reales del renderer de Tiza. DOM, IPC, reloj de guardado
// y los servicios externos están simulados. Las pruebas expresan el resultado deseable.
process.env.TZ='America/Bogota';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
const scripts=[...fs.readFileSync('src/index.html','utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>
  new vm.Script(fs.readFileSync('src/'+m[1],'utf8'),{filename:m[1]}));
function nodo(){
  const tokens=new Set();
  return {value:'',textContent:'',innerHTML:'',dataset:{},style:{},setAttribute(){},append(){},appendChild(){},remove(){},querySelector(){return null},
    querySelectorAll(){return []},closest(){return null},contains(){return false},addEventListener(){},focus(){},
    classList:{add(k){tokens.add(k)},remove(k){tokens.delete(k)},contains(k){return tokens.has(k)},toggle(k,v){if(v)tokens.add(k);else tokens.delete(k)}}};
}
function entorno(){
  const nodos={}, el=id=>nodos[id]??=nodo(), teclas=[], vacio=()=>{};
  const doc={...nodo(),body:nodo(),activeElement:null,documentElement:nodo(),getElementById:el,createElement:nodo,
    addEventListener(k,f){if(k==='keydown')teclas.push(f)}};
  el('modal-fondo').classList.add('oculto');
  const llamadas={cancelar:0,confirmar:0,avisos:[]};
  const api=new Proxy({
    guardarExcel:async o=>{llamadas.excel=o.filas;return {ok:true}},
    respaldoPrevio:async()=>true,guardar:async()=>true,guardarClaves:async()=>true,registroAgregar:async()=>true,
    aniosLeer:async()=>({config:{anio:2024}}),importarRespaldo:async()=>({ok:true,vista:{anio:2024}}),
    cancelarRestauracion:async()=>{llamadas.cancelar++},confirmarRestauracion:async()=>{llamadas.confirmar++}
  },{get:(obj,k)=>k in obj?obj[k]:String(k).startsWith('al')?vacio:undefined});
  const ctx=vm.createContext({document:doc,api,console,crypto:globalThis.crypto,TextEncoder,TextDecoder,structuredClone,
    setTimeout:vacio,clearTimeout:vacio,setInterval:vacio,clearInterval:vacio,requestAnimationFrame:vacio,addEventListener:vacio,
    matchMedia:()=>({matches:false,addEventListener:vacio}),navigator:{language:'es-CO'}});
  ctx.window=ctx;
  for(const script of scripts)script.runInContext(ctx);
  const run=c=>vm.runInContext(c,ctx);
  ctx.actualizarFilaPlanilla=ctx.render=ctx.renderNav=ctx.avisoPapelera=vacio;
  ctx.aviso=t=>{llamadas.avisos.push(t)};
  const S=run('S=estadoInicial()'),ui=run('ui'),REG=run('REG');
  const escape=()=>teclas[0]({key:'Escape'});
  const [p,q,,u]=S.config.periodos;
  function semilla(){
    Object.assign(S.config,{configurado:true,institucion:'Colegio de prueba'});
    S.grupos.push({id:'g',grado:7,nombre:'A',areas:[{areaId:'ar',horas:4}]});
    S.areas.push({id:'ar',nombre:'Matemáticas'});
    for(const id of ['A','B'])S.alumnos.push({id,grupoId:'g',nombres:'Ejemplo',apellidos:id,activo:true});
    ui.cal={grupoId:'g',areaId:'ar',periodoId:p.id,pestana:'registro'};
    ctx.reiniciarRegistroNotas();
  }
  function planilla(){
    S.planillas.push({id:'pl',grupoId:'g',areaId:'ar',periodoId:p.id,criterios:[{id:'cr',nombre:'Logro',peso:100,
      actividades:[{id:'a',nombre:'Lectura'},{id:'b',nombre:'Ensayo'}]}]});
    ctx.reiniciarRegistroNotas();
  }
  function formulario(per=p,nombre='Lista de cotejo ponderada'){
    const pre=run('FLEX_PRESETS');
    ctx.flexDesdePlantilla(pre.findIndex(t=>t.nombre===nombre));ctx.flexGuardar();
    ctx.flexAplicar(S.instrumentosFlexibles.at(-1).id);
    el('flex-grupo').value='g';ctx.flexAlumnos();el('flex-alumno').value='A';
    el('flex-modo').value='Heteroevaluación';el('flex-periodo').value=per.id;el('flex-fecha').value=per.inicio;
  }
  function valorar(per=p){
    formulario(per);ctx.flexRespuesta(0,'0');ctx.flexRespuesta(1,'1');ctx.flexGuardarValoracion();
    return S.valoracionesFlexibles.at(-1);
  }
  async function movil(){
    const token='ejemplo-temporal';
    S.config.celular={dispositivos:[{hash:await ctx.resumenToken(token),ultimo:new Date().toISOString()}]};
    const base={token,anio:S.config.anio,contextoAnio:S.config.identidadAnio,actividadId:'a',alumnoId:'A'};
    return (v,extras={})=>ctx.atenderCelular('nota',{...base,valor:v,...extras},'127.0.0.1');
  }
  function cambio(extra={}){
    return {f:'2026-03-15T15:00:00Z',al:'A',g:'g',ar:'ar',p:p.id,o:'computador',n:'Lectura',act:'a',antes:3,despues:4,...extra};
  }
  function filas(){return (ctx.vistaRegistroNotas(ui.cal).match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1].match(/<tr>/g)||[]).length}
  return {ctx,S,ui,REG,p,q,u,run,escape,el,llamadas,semilla,planilla,formulario,valorar,movil,cambio,filas};
}
const caso=(id,titulo,f)=>test(id+' · '+titulo,async t=>{const e=entorno();e.semilla();await f(e,t)});
caso('R1','Excel respeta grupo, área, periodo, estudiante, origen y rango de días',({ui,REG,cambio,q,filas,ctx,llamadas},t)=>{
  ui.regF={alumnoId:'A',desde:'2026-03-15',hasta:'2026-03-15',origen:'computador'};
  REG.cache=[{}, {al:'B',n:'Otro alumno'}, {p:q.id,n:'Otro periodo'}, {o:'celular',n:'Otro origen'},
    {f:'2026-03-16T15:00:00Z',n:'Otro día'}, {ar:'ar2',n:'Otra área'},{g:'g2',n:'Otro grupo'}].map(cambio);
  const n=filas();assert.equal(n,1);ctx.exportarRegistroNotas();
  const datos=llamadas.excel.slice(1); t.diagnostic('Vista '+n+' / Excel '+datos.length+' · '+datos.map(r=>r[7]).join(', '));
  assert.equal(datos.length,n);
});
caso('R2','Filtro por día de Colombia a las 20 h locales',({ui,REG,cambio,filas,ctx},t)=>{
  REG.cache=[cambio({f:'2026-03-16T01:00:00Z'})];
  ui.regF={desde:'2026-03-15',hasta:'2026-03-15'};
  const n=filas();ui.regF={desde:'2026-03-16',hasta:'2026-03-16'};
  t.diagnostic(ctx.fechaHoraReg(REG.cache[0].f)+' · día 15 = '+n+', día 16 = '+filas());
  assert.equal(n,1);assert.equal(filas(),0);
});
caso('R3','La vista limita a 500 cambios y Excel incluye las 510 coincidencias',({REG,cambio,filas,ctx,llamadas})=>{
  REG.cache=Array.from({length:510},()=>cambio());assert.equal(filas(),500);ctx.exportarRegistroNotas();assert.equal(llamadas.excel.length,511);
});
caso('R4','Al cambiar de grupo el filtro de estudiante anterior se limpia',({ctx,ui,S,REG,cambio,filas})=>{
  S.grupos.push({id:'g2',grado:7,nombre:'B',areas:[{areaId:'ar'}]});
  S.alumnos.push({id:'C',grupoId:'g2',nombres:'Ejemplo',apellidos:'C',activo:true});
  REG.cache=[cambio({g:'g2',al:'C'})];ui.regF={alumnoId:'A'};ui.cal.grupoId='g2';ui.cal.areaId='';
  const vista=ctx.contextoPorDefecto(ui.cal);assert.equal(vista.areaId,'ar');assert.equal(filas(),1);
});
caso('M1','Una nota que llega durante el diálogo de borrar una actividad queda protegida',async({ctx,planilla,movil,S},t)=>{
  planilla();const enviar=await movil();const pend=ctx.eliminarActividad('pl','cr','a');
  const r=await enviar('4,5');assert.equal(r.codigo,200);assert.equal(ctx.nota('a','A'),4.5);
  ctx.responderConfirmacion(true);await pend;
  t.diagnostic('Después de confirmar · nota '+ctx.nota('a','A')+', entradas en papelera '+S.papelera.length);
  assert.equal(ctx.nota('a','A'),4.5);assert.ok(ctx.actividadPorId('a'));
});
caso('M2','Una nota que llega durante el diálogo de borrar un componente queda protegida',async({ctx,planilla,movil})=>{
  planilla();const enviar=await movil(),pend=ctx.eliminarCriterio('pl','cr');
  assert.equal((await enviar('4,5')).codigo,200);ctx.responderConfirmacion(true);await pend;
  assert.equal(ctx.nota('a','A'),4.5);assert.ok(ctx.actividadPorId('a'));
});
caso('M3','Se protege la actividad con nota anterior a abrir el diálogo',async({ctx,planilla,movil,el})=>{
  planilla();const enviar=await movil();assert.equal((await enviar('3,8')).codigo,200);
  await ctx.eliminarActividad('pl','cr','a');assert.equal(ctx.nota('a','A'),3.8);assert.match(el('modal').innerHTML,/No se puede eliminar/);
});
caso('M4','El canal móvil rechaza escala inválida, otro año y periodo cerrado',async({ctx,planilla,movil,p,S})=>{
  planilla();const enviar=await movil();assert.equal((await enviar('6')).codigo,400);
  assert.equal((await enviar('4',{anio:2000})).codigo,409);S.cierresPeriodos={[p.id]:{cerrado:true}};
  assert.equal((await enviar('4')).codigo,409);assert.equal(ctx.nota('a','A'),null);
});
caso('M5','Dos cambios cercanos del PC y celular conservan el origen de cada uno',async({ctx,planilla,movil,REG},t)=>{
  planilla();const enviar=await movil();ctx.ponerNota('b','B',{value:'3'});assert.equal((await enviar('4')).codigo,200);
  await ctx.pasoGuardado();t.diagnostic(REG.cache.map(r=>r.act+' '+r.o).join(', '));
  assert.equal(REG.cache.find(r=>r.act==='a').o,'celular');assert.equal(REG.cache.find(r=>r.act==='b').o,'computador');
});
caso('M6','Rechazar una nota móvil inválida no afecta al siguiente cambio del PC',async({ctx,planilla,movil,REG})=>{
  planilla();const enviar=await movil();assert.equal((await enviar('6')).codigo,400);
  ctx.ponerNota('b','B',{value:'3'});await ctx.pasoGuardado();assert.equal(REG.cache.at(-1).o,'computador');
});
caso('M7','En PC una entrada 45 en escala 1–5 conserva la nota previa igual que en móvil',async({ctx,planilla,movil,llamadas},t)=>{
  planilla();const enviar=await movil();ctx.ponerNota('a','A',{value:'3,5'});
  assert.equal(ctx.nota('a','A'),3.5);assert.equal((await enviar('45')).codigo,400);assert.equal(ctx.nota('a','A'),3.5);
  ctx.ponerNota('a','A',{value:'45'});t.diagnostic('Aviso '+llamadas.avisos.at(-1)+' · valor final '+ctx.nota('a','A'));
  assert.equal(ctx.nota('a','A'),3.5);
});
caso('M8','Una edición móvil directa diferida detecta una nota modificada en el PC',async({ctx,planilla,movil},t)=>{
  planilla();const enviar=await movil();
  ctx.ponerNota('a','A',{value:'3'});await ctx.pasoGuardado();
  const leida=ctx.nota('a','A');assert.equal(leida,3);
  ctx.ponerNota('a','A',{value:'4,8'});await ctx.pasoGuardado();
  const r=await enviar('3,2');t.diagnostic('Móvil leyó 3, PC guardó 4,8 y luego entró 3,2 · respuesta '+r.codigo+' · nota '+ctx.nota('a','A'));
  assert.equal(ctx.nota('a','A'),4.8);
});
caso('M9','La papelera recupera una actividad con una nota tardía si llegó a borrarse',async({ctx,planilla,movil,S})=>{
  planilla();const enviar=await movil();const pend=ctx.eliminarActividad('pl','cr','a');
  assert.equal((await enviar('4,5')).codigo,200);ctx.responderConfirmacion(true);await pend;
  if(!ctx.actividadPorId('a'))await ctx.recuperarPapelera(S.papelera[0].id);
  assert.ok(ctx.actividadPorId('a'));assert.equal(ctx.nota('a','A'),4.5);
});
async function primeraApertura(){
  const e=entorno();
  Object.assign(e.ctx.api,{cargar:async()=>null,accesoEstado:async()=>({activa:false}),registroLeer:async()=>[],infoVersion:async()=>({version:'2.13.0'})});
  e.ctx.localStorage={getItem:()=>null,setItem(){}};
  e.ctx.aplicarApariencia=()=>{};
  await e.ctx.iniciar();
  e.S=e.run('S');e.ctx.abrirAsistente();
  return e;
}
const vuelta=()=>new Promise(resolve=>setImmediate(resolve));
caso('A1','Escape al reactivar un año libera el bloqueo de operaciones',async({ctx,run,escape,movil,planilla,el},t)=>{
  planilla();const enviar=await movil();ctx.reactivarAnio('archivo2024');await vuelta();
  assert.match(el('modal').innerHTML,/Reactivar/);escape();await vuelta();
  assert.ok(el('modal-fondo').classList.contains('oculto'));
  const r=await enviar('4');t.diagnostic('Bloqueo '+run('cambioAnioEnCurso')+' · móvil '+r.codigo+' '+(r.datos.error||''));
  assert.equal(run('cambioAnioEnCurso'),false);assert.equal(r.codigo,200);
});
caso('A2','El botón Cancelar al reactivar sí libera el bloqueo',async({ctx,run})=>{
  const op=ctx.reactivarAnio('archivo2024');await vuelta();ctx.responderConfirmacion(false);await op;
  assert.equal(run('cambioAnioEnCurso'),false);
});
caso('A3','Escape en la vista previa de un respaldo envía la cancelación',async({ctx,escape,llamadas,el})=>{
  ctx.restaurarRespaldo();await vuelta();assert.match(el('modal').innerHTML,/Respaldo del año/);escape();await vuelta();
  assert.equal(llamadas.confirmar,0);assert.equal(llamadas.cancelar,1);
});
test('A4 · El asistente genera periodos del año recién elegido',async t=>{
  const {ctx,S,ui,el}=await primeraApertura();const antes=S.config.anio;
  const destino=antes===2028?2029:2028;ctx.cambiarNumeroConfig('anio',{value:String(destino)});
  assert.equal(S.config.anio,destino);assert.equal(S.config.periodos[0].inicio.slice(0,4),String(destino));
  ui.wiz.paso=2;ctx.dibujarAsistente();assert.match(el('modal').innerHTML,/Generar periodos/);
  await ctx.generarPeriodos(ui.wiz.n,ui.wiz.inicio,ui.wiz.fin);
  t.diagnostic('Año '+S.config.anio+' · desde '+S.config.periodos[0].inicio+' hasta '+S.config.periodos.at(-1).fin);
  assert.ok(S.config.periodos.every(x=>[x.inicio,x.fin].every(d=>d.startsWith(destino+'-'))));
});
caso('A5','29 de febrero, cambio de siglo y distribución de periodos sin huecos',async({ctx,S})=>{
  assert.equal(ctx.correrAnio('2028-02-29'), '2029-02-28');assert.equal(ctx.correrAnio('2028-02-29',4),'2032-02-29');
  assert.equal(ctx.correrAnio('2096-02-29',4),'2100-02-28');
  for(let n=2;n<=6;n++){
    await ctx.generarPeriodos(n,'2028-01-01','2028-12-31');
    const ps=S.config.periodos;assert.equal(ps.length,n);assert.equal(ps.reduce((a,b)=>a+b.peso,0),100);
    assert.equal(ps.reduce((a,b)=>a+1+ctx.difDias(b.inicio,b.fin),0),366);
    assert.ok(ps.every((p,i)=>!i||ctx.sumarDias(ps[i-1].fin,1)===p.inicio));
  }
});
caso('A6','Al cambiar de año conserva las plantillas y reinicia valoraciones y notas',({ctx,S,valorar,planilla})=>{
  valorar();planilla();ctx.registrarNota('a','A',4);
  const id=S.instrumentosFlexibles[0].id,anio=+S.config.anio+1;ctx.aplicarNuevoAnio({grupos:true,estudiantes:true},anio);
  assert.equal(S.config.anio,anio);assert.equal(S.instrumentosFlexibles[0].id,id);assert.equal(S.valoracionesFlexibles.length,0);assert.equal(ctx.nota('a','A'),null);
});
caso('F1','No permite quitar un periodo usado solo por una valoración flexible',async({ctx,u,S,valorar,run},t)=>{
  const r=valorar(u);assert.equal(r.nota,4);const op=ctx.eliminarPeriodo(3);if(run('resolverConfirmacion'))ctx.responderConfirmacion(true);await op;
  t.diagnostic('Periodos '+S.config.periodos.length+' · valoraciones '+S.valoracionesFlexibles.length+' · alertas '+ctx.problemasPeriodos().length);
  assert.ok(S.config.periodos.some(p=>p.id===r.periodoId));
});
caso('F2','Reducir de cuatro a tres periodos conserva la referencia de la valoración',async({ctx,u,p,S,valorar,run})=>{
  const r=valorar(u);const op=ctx.generarPeriodos(3,p.inicio,u.fin);if(run('resolverConfirmacion'))ctx.responderConfirmacion(true);await op;
  assert.ok(S.config.periodos.some(p=>p.id===r.periodoId));
});
for(const k of ['1-5','1-10','1-100'])caso('F3.'+k,'Rúbrica holística y desempeño institucional coinciden',({ctx,S,run,formulario,p},t)=>{
  ctx.aplicarEscala(k);const rub=run('FLEX_PRESETS.find(t=>t.nombre==="Rúbrica holística")');
  const r=ctx.flexOpciones(rub.campos[0]).map(({nombre},i)=>{
    const nota=ctx.redondear(ctx.flexNota(rub,[String(i),''],S.config.escalaMin,S.config.escalaMax));
    formulario(p,'Rúbrica holística');ctx.flexRespuesta(0,String(i));ctx.flexGuardarValoracion();
    assert.equal(S.valoracionesFlexibles.at(-1).nota,nota);
    return {nombre,nota,nivel:ctx.desempeno(nota)};
  });
  t.diagnostic(k+' · '+r.map(x=>x.nombre+' → '+x.nota+' → '+x.nivel).join(' / '));
  assert.equal(r.filter(x=>x.nombre!==x.nivel).length,0);
});
caso('F4','Ponderación y límites de 100 y 101 criterios',({ctx})=>{
  const f={nombre:'Ejemplo',campos:Array.from({length:100},(_,i)=>({nombre:'Campo '+i,tipo:'puntaje',peso:1}))};
  assert.equal(ctx.flexValidar(f),'');assert.equal(ctx.flexNota(f,Array(100).fill('75'),1,5),4);
  f.campos.push({...f.campos[0],nombre:'Extra'});assert.ok(ctx.flexValidar(f));
});
caso('F5','Registro cualitativo válido sin nota y copia independiente',({ctx,S,formulario,p})=>{
  formulario(p,'Registro anecdótico');ctx.flexRespuesta(0,'Observación');ctx.flexGuardarValoracion();
  const r=S.valoracionesFlexibles[0];assert.equal(r.nota,null);S.instrumentosFlexibles[0].nombre='Cambio';
  assert.equal(r.instrumento.nombre,'Registro anecdótico');assert.equal(r.res[0],'Observación');
});
caso('F6','Una respuesta ponderada faltante exige aviso o permite continuar el borrador',({ctx,S,formulario,el,llamadas},t)=>{
  formulario();ctx.flexRespuesta(0,'0');ctx.flexGuardarValoracion();ctx.flexHistorial();
  const r=S.valoracionesFlexibles[0];t.diagnostic('Registros '+S.valoracionesFlexibles.length+' · nota '+r?.nota+' · '+llamadas.avisos.at(-1));
  assert.ok(!r||/borrador|completar|continuar|editar/i.test(el('modal').innerHTML+llamadas.avisos.at(-1)));
});
caso('F7','Una fecha fuera del periodo requiere aviso o confirmación',({ctx,S,formulario,el,p,q,llamadas})=>{
  formulario(p);el('flex-fecha').value=q.inicio;ctx.flexRespuesta(0,'0');ctx.flexRespuesta(1,'1');ctx.flexGuardarValoracion();
  assert.ok(!S.valoracionesFlexibles.length||/fuera|fecha/i.test(llamadas.avisos.at(-1)));
});
caso('F8','El envío flexible respeta una casilla ocupada durante el respaldo',async({ctx,planilla,valorar,el,movil})=>{
  planilla();const r=valorar(),enviar=await movil();ctx.flexVincular(r.id);el('flex-act').value='a';
  let liberar;ctx.api.respaldoPrevio=()=>new Promise(res=>{liberar=res});
  const op=ctx.flexEnviar(r.id);await vuelta();assert.equal((await enviar('3,1')).codigo,200);liberar(true);await op;
  assert.equal(ctx.nota('a','A'),3.1);assert.equal(r.actividadId,undefined);
});
caso('F9','Doble confirmación de envío flexible no duplica la nota',async({ctx,planilla,valorar,el,REG})=>{
  planilla();const r=valorar();ctx.flexVincular(r.id);el('flex-act').value='a';
  await Promise.all([ctx.flexEnviar(r.id),ctx.flexEnviar(r.id)]);await ctx.pasoGuardado();
  assert.equal(ctx.nota('a','A'),4);assert.equal(r.actividadId,'a');assert.equal(REG.cache.length,1);
});
caso('F10','Si se vacía y elimina la actividad, la valoración indica su situación o se puede volver a vincular',async({ctx,planilla,valorar,el})=>{
  planilla();const r=valorar();ctx.flexVincular(r.id);el('flex-act').value='a';await ctx.flexEnviar(r.id);
  assert.equal(ctx.nota('a','A'),4);let op=ctx.vaciarNotasActividad('pl','cr','a');ctx.responderConfirmacion(true);await op;
  op=ctx.eliminarActividad('pl','cr','a');ctx.responderConfirmacion(true);await op;
  assert.equal(ctx.actividadPorId('a'),null);ctx.flexHistorial();assert.match(el('modal').innerHTML,/Enviar nota|desvincular|eliminada|no existe|vínculo/i);
});
for(const k of ['1-5','1-10','1-100'])test('C1.'+k+' · Instrumentos clásicos al elegir la escala después de iniciar',async t=>{
  const {ctx,S,ui}=await primeraApertura();
  ui.wiz.paso=3;ctx.dibujarAsistente();ctx.aplicarEscala(k);ctx.dibujarAsistente();
  assert.equal(S.rubricas.length,17);
  const filas=S.rubricas.map(r=>{
    const tipo=ctx.tipoInstrumento(r);
    const sel=Object.fromEntries(r.criterios.map(c=>[c.id,tipo==='cotejo'?1:0]));
    const n=ctx.redondear(ctx.notaDesdeRubrica(r,sel));
    return {tipo,nota:n,aprueba:n>=S.config.notaAprobacion};
  });
  const fallan=filas.filter(r=>!r.aprueba);
  t.diagnostic('Máximo de cada instrumento · '+JSON.stringify([...new Set(filas.map(r=>r.tipo+' '+r.nota))])+' · sin alcanzar aprobación '+fallan.length+' de '+filas.length);
  assert.equal(fallan.length,0);
});
caso('C2','Control al crear el banco después de fijar la escala de 1 a 100',({ctx,S})=>{
  ctx.aplicarEscala('1-100');ctx.sembrarInstrumentos();
  const r=S.rubricas.find(r=>r.id==='ins-exposicion');
  const sel=Object.fromEntries(r.criterios.map(c=>[c.id,0]));assert.equal(ctx.notaDesdeRubrica(r,sel),100);
});
caso('C3','Criterios incompletos en las tres familias clásicas no generan nota',({ctx,S})=>{
  ctx.sembrarInstrumentos();
  for(const tipo of ['rubrica','escala','cotejo']){
    const r=S.rubricas.find(r=>ctx.tipoInstrumento(r)===tipo);assert.ok(r);
    assert.equal(ctx.notaDesdeRubrica(r,{}),null);
    const sel=Object.fromEntries(r.criterios.map(c=>[c.id,tipo==='cotejo'?1:0]));
    assert.equal(ctx.notaDesdeRubrica(r,sel),5);
  }
});
// Cliente móvil real en otro contexto JS. fetch pasa por atenderCelular sin red física.
async function cliente(e){
  await e.movil();const {ctx,S}=e;const nodos={},ls=new Map(),red={activa:true,retener:null,codigos:[]};
  const m=vm.createContext({console,AbortSignal,navigator:{userAgent:'Prueba'},setTimeout(){},clearTimeout(){},setInterval(){},clearInterval(){},addEventListener(){},
    document:{querySelector:k=>nodos[k]??=nodo(),addEventListener(){}},
    localStorage:{setItem:(k,v)=>ls.set(k,v),getItem:k=>ls.get(k)||null,removeItem:k=>ls.delete(k)},
    fetch:async(url,op)=>{
      if(!red.activa)throw Error('Desconectado');
      const accion=url.split('/').at(-1),b=JSON.parse(op.body);
      const r=await ctx.atenderCelular(accion,b,'127.0.0.1');
      const datos=structuredClone(r.datos);red.codigos.push(r.codigo);
      if(red.retener&&accion==='notas'&&b.actividadId==='a')await red.retener;
      return {ok:r.codigo===200,status:r.codigo,json:async()=>datos};
    }});
  const ejecutar=c=>vm.runInContext(c,m);
  m.window=m;m.anioFuente=S.config.anio;m.identidadFuente=S.config.identidadAnio;
  const script=fs.readFileSync('pagina-celular.html','utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  ejecutar(script);
  ejecutar("token='ejemplo-temporal';info={anio:anioFuente,contextoAnio:identidadFuente,escala:{min:1,max:5,aprobacion:3}};ctx={datos:{periodo:'Periodo',actividades:[{id:'a',nombre:'Lectura'},{id:'b',nombre:'Ensayo'}],alumnos:[{id:'A',nombre:'Ejemplo A'}],entregas:{a:{},b:{}},fechasEntregas:{a:{},b:{}}}}");
  return {ejecutar,m,red,nodos,pendientes:()=>JSON.parse(ls.get('pd-cel-cola'))};
}
caso('L1','Cola móvil sin red, edición en PC y reconexión sin sobrescritura',async(e,t)=>{
  const {ctx,planilla}=e;planilla();ctx.ponerNota('a','A',{value:'3'});await ctx.pasoGuardado();
  const {ejecutar,m,red,pendientes}=await cliente(e);await m.vNotas();assert.equal(ejecutar('notasAct.A'),3);
  red.activa=false;m.ponerNota('A',Object.assign(nodo(),{value:'3,2'}));await vuelta();assert.equal(pendientes().length,1);
  ctx.ponerNota('a','A',{value:'4,8'});await ctx.pasoGuardado();
  red.activa=true;await m.procesarCola();await ctx.pasoGuardado();
  t.diagnostic('Tras reconectar · código '+red.codigos.at(-1)+' · PC '+ctx.nota('a','A')+' · pendientes '+pendientes().length);
  assert.equal(ctx.nota('a','A'),4.8);assert.equal(pendientes()[0]?.conflicto,true);
});
caso('L2','Cambio rápido de actividad con respuestas de red en orden inverso',async(e,t)=>{
  const {ctx,planilla}=e;planilla();ctx.registrarNota('a','A',2);ctx.registrarNota('b','A',4.6);
  const {ejecutar,m,red,nodos}=await cliente(e);
  let liberar;red.retener=new Promise(res=>{liberar=res});const anterior=m.vNotas();
  ejecutar("actividadSel='b'");await m.vNotas();assert.equal(ejecutar('notasAct.A'),4.6);
  liberar();await anterior;
  t.diagnostic('Actividad '+ejecutar('actividadSel')+' · nota cargada '+ejecutar('notasAct.A')+' · nota real '+ctx.nota('b','A'));
  assert.equal(ejecutar('notasAct.A'),4.6);assert.match(nodos['#lista-notas'].innerHTML,/value="4.6"/);
});
caso('L3','Dos ediciones en cola sin conflicto se sincronizan al reconectar',async e=>{
  const {ctx,planilla}=e;planilla();const {m,red,pendientes}=await cliente(e);
  await m.vNotas();red.activa=false;
  for(const v of ['3,2','4,1']){m.ponerNota('A',Object.assign(nodo(),{value:v}));await vuelta()}
  assert.ok(pendientes().length);red.activa=true;await m.procesarCola();assert.equal(ctx.nota('a','A'),4.1);assert.equal(pendientes().length,0);
});
// La versión anunciada en las pruebas U es una respuesta ficticia, sin salir a Internet.
function actualizador(e,portable=false,remota='2.13.1'){
  const ipc={},ruta=[],up={on(){},checkForUpdates:async()=>({updateInfo:{version:remota}}),
    downloadUpdate:async()=>{ruta.push('descarga')},quitAndInstall:()=>ruta.push('instalación')};
  const electron={app:{isPackaged:true,getVersion:()=> '2.13.0'},ipcMain:{handle:(k,f)=>ipc[k]=f},
    shell:{openExternal:()=>ruta.push('página')},net:{fetch:async()=>({ok:true,json:async()=>({tag_name:'v'+remota})})}};
  const entornoPrincipal=vm.createContext({module:{exports:{}},process:{env:portable?{PORTABLE_EXECUTABLE_DIR:'demo'}:{}},AbortSignal,
    require:id=>{if(id==='electron')return electron;if(id==='electron-updater')return {autoUpdater:up};
      if(id==='./src/novedades.json')return {};throw Error(id)}});
  vm.runInContext(fs.readFileSync('actualizaciones.js','utf8'),entornoPrincipal);
  entornoPrincipal.module.exports.iniciarActualizaciones(null);
  Object.assign(e.ctx.api,{buscarActualizacion:ipc['act:buscar'],descargarActualizacion:ipc['act:descargar'],paginaDescargas:ipc['act:pagina']});
  const anterior=e.ctx.document.getElementById;e.ctx.document.getElementById=k=>k==='banda-act'?null:anterior(k);
  return {ipc,up,ruta};
}
caso('U1','La ayuda de actualización coincide con el comportamiento al iniciar',async(e,t)=>{
  const {ruta,up}=actualizador(e);await e.ctx.buscarActualizaciones(true);
  const manual=e.ctx.tarjetaActualizaciones().includes('descarga e instala las mejoras sola');
  t.diagnostic('Ayuda automática '+manual+' · autoDownload '+up.autoDownload+' · fase '+e.run('estadoAct.fase')+' · descargas '+ruta.length);
  assert.ok(!manual||up.autoDownload||ruta.includes('descarga'));
});
caso('U2','La instalada reconoce una versión nueva, admite descarga manual y descarta la misma versión',async e=>{
  const {ruta}=actualizador(e);await e.ctx.buscarActualizaciones(false);assert.equal(e.run('estadoAct.fase'),'disponible');
  await e.ctx.descargarAct();assert.deepEqual(ruta,['descarga']);
  actualizador(e,false,'2.13.0');await e.ctx.buscarActualizaciones(false);assert.equal(e.run('estadoAct.fase'),'aldia');
});
caso('U3','La edición portable solo avisa y abre la página al solicitar la descarga',async e=>{
  const {ruta}=actualizador(e,true);await e.ctx.buscarActualizaciones(true);
  assert.equal(e.run('estadoAct.soloAviso'),true);assert.equal(ruta.length,0);
  await e.ctx.descargarAct();assert.deepEqual(ruta,['página']);
});
for(const n of [100000,150000])caso('H'+n,'Registrar en una sola operación '+n+' cambios de notas',({ctx,REG,S},t)=>{
  // Situación extrema. La cantidad de cambios en un solo guardado es distinta del total de notas almacenadas.
  const alumnos=Array.from({length:40},(_,i)=>['al'+i,3]);
  for(let j=0;j<n/40;j++)S.notas['act'+j]=Object.fromEntries(alumnos);
  let error='';
  try{ctx.registrarCambiosNotas()}catch(err){error=err.name+' · '+err.message}
  const segundoIntento=ctx.registrarCambiosNotas();
  t.diagnostic('Primer intento '+(error||'correcto')+' · reintento '+segundoIntento+' · pendientes '+REG.pend.length);
  assert.equal(REG.pend.length,n);assert.equal(REG.cache.length,n);
});

caso('X1','Continuar un borrador conserva las respuestas y no duplica la valoración',({ctx,S,formulario})=>{
  formulario();ctx.flexRespuesta(0,'0');ctx.flexGuardarValoracion(true);
  const [r]=S.valoracionesFlexibles;assert.equal(r.borrador,true);assert.equal(r.nota,null);
  ctx.flexAplicar('',r.id);ctx.flexRespuesta(1,'1');ctx.flexGuardarValoracion();
  assert.equal(S.valoracionesFlexibles.length,1);const [final]=S.valoracionesFlexibles;
  assert.equal(final.id,r.id);assert.equal(final.nota,4);assert.equal(final.borrador,false);
});
caso('X2','La excepción de fecha debe confirmarse y se guarda junto a la valoración',({ctx,S,formulario,el,q})=>{
  formulario();el('flex-fecha').value=q.inicio;ctx.flexRespuesta(0,'0');ctx.flexRespuesta(1,'1');
  ctx.flexGuardarValoracion();assert.equal(S.valoracionesFlexibles.length,0);
  el('flex-acepta').checked=true;ctx.flexRespuesta(1,'0');assert.equal(el('flex-acepta').checked,false);
  el('flex-acepta').checked=true;ctx.flexGuardarValoracion();
  assert.equal(S.valoracionesFlexibles[0].excepciones.length,1);
  assert.equal(S.valoracionesFlexibles[0].fecha,q.inicio);
});
caso('X3','Adaptar una rúbrica usada a 100 conserva la original y sus notas',({ctx,planilla,S,run})=>{
  ctx.sembrarInstrumentos();planilla();const a=ctx.buscarActividad('a');a.rubricaId='ins-exposicion';
  const r=S.rubricas.find(x=>x.id===a.rubricaId);ctx.registrarNota('a','A',4);
  const previo=JSON.stringify(r),cantidad=S.rubricas.length;
  ctx.aplicarEscala('1-100');assert.equal(JSON.stringify(r),previo);assert.ok(ctx.requiereAdaptarEscala(r));
  ctx.adaptarInstrumentoEscala(r.id);const copia=run('rubricaEnEdicion');
  assert.equal(copia.niveles[0].valor,100);ctx.guardarRubrica();
  assert.equal(S.rubricas.length,cantidad+1);assert.equal(ctx.nota('a','A'),4);assert.equal(a.rubricaId,r.id);
  assert.equal(JSON.stringify(S.rubricas.find(x=>x.id===r.id)),previo);
});
for (const lado of ['pc','mov']) caso('X4.'+lado,'Resolver el conflicto de la cola conservando la nota elegida',async e=>{
  const {ctx,planilla}=e;planilla();ctx.ponerNota('a','A',{value:'3'});await ctx.pasoGuardado();
  const {m,red,pendientes,nodos}=await cliente(e);await m.vNotas();
  red.activa=false;m.ponerNota('A',Object.assign(nodo(),{value:'3,2'}));await vuelta();
  ctx.ponerNota('a','A',{value:'4,8'});await ctx.pasoGuardado();
  red.activa=true;await m.procesarCola();assert.ok(pendientes()[0].conflicto);
  m.revisarCola();const enviar=m.procesarCola;m.procesarCola=()=>{};
  nodos['#'+lado+'-0'].onclick();await enviar();await ctx.pasoGuardado();
  assert.equal(ctx.nota('a','A'),lado==='mov'?3.2:4.8);assert.equal(pendientes().length,0);
});
caso('X5','Reintentar una operación ya aceptada no deshace una edición posterior',async({planilla,ctx,movil})=>{
  planilla();const enviar=await movil(),op={notaAnterior:null,operacionId:'nota-prueba-1'};
  assert.equal((await enviar('3',op)).codigo,200);await ctx.pasoGuardado();
  assert.equal((await enviar('3',op)).codigo,200);assert.equal(ctx.nota('a','A'),3);
  ctx.ponerNota('a','A',{value:'4,5'});await ctx.pasoGuardado();
  const conflicto=await enviar('3',op);
  assert.equal(conflicto.codigo,409);assert.equal(conflicto.datos.actual,4.5);
  assert.equal(conflicto.datos.conflicto,true);assert.equal(ctx.nota('a','A'),4.5);
});
caso('X6','Volver a vincular una valoración deja constancia de la actividad eliminada',async({ctx,planilla,valorar,el})=>{
  planilla();const r=valorar();ctx.flexVincular(r.id);el('flex-act').value='a';await ctx.flexEnviar(r.id);
  let op=ctx.vaciarNotasActividad('pl','cr','a');ctx.responderConfirmacion(true);await op;
  op=ctx.eliminarActividad('pl','cr','a');ctx.responderConfirmacion(true);await op;
  ctx.flexVincular(r.id);el('flex-act').value='b';await ctx.flexEnviar(r.id);
  assert.equal(ctx.nota('b','A'),4);assert.equal(r.actividadId,'b');assert.equal(r.vinculosAnteriores[0].actividadId,'a');
});
caso('X7','Una nota recibida y borrada antes de guardar deja los dos cambios con su origen',async({planilla,ctx,movil,REG})=>{
  planilla();const enviar=await movil();assert.equal((await enviar('4')).codigo,200);
  ctx.ponerNota('a','A',{value:''});await ctx.pasoGuardado();
  assert.deepEqual(Array.from(REG.cache,c=>[c.o,c.antes,c.despues]),[['celular',null,4],['computador',4,null]]);
});
caso('X8','El Excel de todo el grupo requiere confirmación y excluye otros grupos',async({REG,ctx,cambio,q,llamadas,ui})=>{
  REG.cache=[cambio(),cambio({al:'B',p:q.id}),cambio({g:'otro'})];ui.regF={alumnoId:'A'};
  let op=ctx.exportarGrupoRegistro();ctx.responderConfirmacion(false);await op;
  assert.equal(llamadas.excel,undefined);
  op=ctx.exportarGrupoRegistro();ctx.responderConfirmacion(true);await op;
  assert.equal(llamadas.excel.length,3);assert.equal(ui.regF.alumnoId,'A');
});

// 2.13.2. Casos límite y controles positivos de la auditoría de 2.13.1.
caso('Y1','Recuperación anual y del periodo rechazan 45 y conservan el 3,4 anterior',({ctx,p})=>{
  for(const pid of [p.id,'anual']){
    for(const value of ['3,4','45','-1'])ctx.ponerRecuperacion('g','ar',pid,'A',{value});
    assert.equal(ctx.recuperacion('g','ar',pid,'A'),3.4);
  }
});
caso('Y2','Escala e historial no reintroducen cifras de otra escala',({ctx,S,planilla})=>{
  planilla();ctx.aplicarEscala('1-100');ctx.registrarNota('a','A',90);ctx.aplicarEscala('1-5');
  assert.equal(S.config.escalaMax,100);ctx.cambiarNumeroConfig('escalaMax',{value:'80'});
  assert.equal(S.config.escalaMax,100);ctx.registrarNota('a','A',null);
  ctx.aplicarEscala('1-5');ctx.restaurarNotaRegistro('a','A',90);
  assert.equal(S.config.escalaMax,5);assert.equal(ctx.nota('a','A'),null);
});
caso('Y3','La nota necesaria basta para alcanzar el mínimo a la precisión indicada',({ctx,S,planilla})=>{
  planilla();
  for(const d of [0,1,2]){
    S.config.decimales=d;
    for(let i=10;i<50;i++){
      ctx.registrarNota('a','A',i/10);ctx.registrarNota('b','A',null);
      const r=ctx.notaNecesariaPeriodo(S.planillas[0],'A');
      const v=Math.max(1,+ctx.fmtNota(r.necesaria));
      if(v<=5){ctx.registrarNota('b','A',v);assert.ok(ctx.redondear(ctx.notaFinal(S.planillas[0],'A'))>=3)}
    }
  }
});
async function tablaRevision(e,filas){
  const {S,ctx}=e;
  Object.assign(S.alumnos[0],{nombres:'Ana',apellidos:'Paz',documento:'101'});
  Object.assign(S.alumnos[1],{nombres:'José',apellidos:'Rey',documento:'102'});
  ctx.api.abrirTabla=async()=>({ok:true,nombre:'Prueba',filas:[['Nombre','Documento','Lectura'],...filas]});
  await ctx.importarNotas();return ctx._imp;
}
caso('Y4','Un documento contradictorio se revisa y una columna consecutiva se puede incluir',async e=>{
  e.planilla();const {ctx}=e;const imp=await tablaRevision(e,[['José Rey','101',1],['José Rey','102',2],['Eva','103',3]]);
  assert.equal(imp.columnas[0].activa,false);imp.columnas[0].activa=true;ctx.ejecutarImportacionNotas();
  assert.equal(ctx.nota('a','A'),null);assert.equal(ctx.nota('a','B'),2);
});
caso('Y5','Máximos negativos, atípicos y destinos con rúbrica no alteran la planilla',async e=>{
  e.planilla();const {ctx}=e;ctx.registrarNota('a','A',4.1);
  const imp=await tablaRevision(e,[['Ana Paz','101','4.5'],['José Rey','102','45']]);imp.sobrescribir=true;
  ctx.ejecutarImportacionNotas();assert.equal(ctx.nota('a','A'),4.1);assert.equal(ctx.nota('a','B'),null);
  Object.assign(imp.columnas[0],{max:-1,confirmado:true});ctx.ejecutarImportacionNotas();assert.equal(ctx.nota('a','A'),4.1);
  imp.columnas[0].max=100;ctx.buscarActividad('a').rubricaId='ins-exposicion';ctx.ejecutarImportacionNotas();
  assert.equal(ctx.nota('a','A'),4.1);assert.equal(ctx.nota('a','B'),null);
});
caso('Y6','La confirmación de un máximo válido permite convertir el lote',async e=>{
  e.planilla();const imp=await tablaRevision(e,[['Ana Paz','101','80']]);imp.columnas[0].confirmado=true;
  e.ctx.ejecutarImportacionNotas();assert.equal(e.ctx.nota('a','A'),4);
});
for (const tipo of ['Grupo','Alumno'])caso('Y7.'+tipo,'Cancelar la baja si llegó una nota durante el respaldo',async({ctx,S,planilla,movil})=>{
  planilla();const enviar=await movil();
  ctx.api.respaldoPrevio=async()=>{assert.equal((await enviar(4.8)).codigo,200);return true};
  const op=ctx['eliminar'+tipo](tipo==='Grupo'?'g':'A');ctx.responderConfirmacion(true);await op;
  assert.equal(ctx.nota('a','A'),4.8);assert.equal(S.alumnos.length,2);assert.equal(S.grupos.length,1);
});
caso('Y8','El cierre protege al estudiante aunque solo tenga una entrega',async({ctx,S,planilla,p,el})=>{
  planilla();ctx.registrarEntrega('a','A','E');el('cierre-motivo').value='Prueba';
  await ctx.confirmarCierreDocente(p.id,false);ctx.confirmar=async()=>true;
  await ctx.eliminarAlumno('A');assert.equal(S.alumnos.length,2);assert.equal(ctx.entrega('a','A'),'E');
});
caso('Y9','Una valoración sin matrícula ya no invita a continuar',({ctx,S,formulario,el})=>{
  formulario();ctx.flexRespuesta(0,'0');ctx.flexGuardarValoracion(true);S.alumnos.shift();ctx.flexHistorial();
  assert.match(el('modal').innerHTML,/Solo lectura/);assert.doesNotMatch(el('modal').innerHTML,/Continuar borrador/);
});
for (const accion of ['asistencia','entrega'])for(const lado of ['pc','mov'])caso('Y10.'+accion+'.'+lado,'Cola real con dos versiones distintas y resolución explícita',async e=>{
  e.planilla();const {ctx,S}=e;const {ejecutar,m,red,pendientes,nodos}=await cliente(e);
  ejecutar("Object.assign(ctx,{fecha:'2026-03-12',grupoId:'g',areaId:'ar'});ctx.datos.asistencia={};actividadSel='a'");
  red.activa=false;
  if(accion==='asistencia')m.marcar('A','P');else m.cambiarEntrega('A',nodo());
  await vuelta();const propuesta=pendientes()[0].cuerpo.estado;
  if(accion==='asistencia')ctx.cambiarAsistencia({fecha:'2026-03-12',grupoId:'g',areaId:'ar'},d=>d.A='A',false);
  else ctx.registrarEntrega('a','A',propuesta==='N'?'E':'N');
  const leer=()=>accion==='asistencia'?S.asistencia['g|ar']['2026-03-12'].A:ctx.entrega('a','A');
  const pc=leer();red.activa=true;await m.procesarCola();assert.ok(pendientes()[0].conflicto);assert.equal(leer(),pc);
  m.revisarCola();const enviar=m.procesarCola;m.procesarCola=()=>{};
  nodos['#'+lado+'-0'].onclick();await enviar();
  assert.equal(leer(),lado==='pc'?pc:propuesta);assert.equal(pendientes().length,0);
});
for(const accion of ['anotacion','pendiente','puntos'])caso('Y11.'+accion,'Reintentar después de recargar conserva una sola operación',async e=>{
  const {ctx,run}=e;const {m,red,pendientes}=await cliente(e);red.activa=false;
  m.enviar(accion,{grupoId:'g',alumnoId:'A',motivo:0,texto:'Prueba'});await vuelta();
  const body={...pendientes()[0].cuerpo,token:'ejemplo-temporal'};assert.ok(body.operacionId);
  const enviar=b=>ctx.atenderCelular(accion,{...b},'127.0.0.1');
  const leer=()=>run(accion==='puntos'?"puntosAlumno(juego('g'),'A')":accion==='anotacion'?'S.anotaciones.length':'S.pendientes.length');
  assert.equal((await enviar(body)).codigo,200);assert.equal(leer(),1);
  run('S=migrar(JSON.parse(JSON.stringify(S)))');
  assert.equal((await enviar(body)).codigo,200);assert.equal(leer(),1);
  assert.equal((await enviar({...body,operacionId:'otra-accion'})).codigo,200);assert.equal(leer(),2);
});
caso('Y12','La serie vincula la hoja a su alumno original aunque cambie el orden',({ctx,S})=>{
  const p={id:'pr',grupoId:'g',preguntas:[ctx.nuevaPregunta()]};S.pruebas.push(p);
  p.loteOMR=ctx.crearLoteOMR(p,ctx.alumnosDe('g'));
  S.alumnos.unshift({id:'N',grupoId:'g',apellidos:'001',nombres:'Nuevo',activo:true});
  const r={serie:p.loteOMR.serie,numero:1};
  assert.equal(ctx.alumnosDe('g')[0].id,'N');assert.equal(ctx.alumnoHojaOMR(p,r).id,'A');
  assert.ok(!ctx.alumnoHojaOMR(p,{numero:1}));assert.ok(!ctx.alumnoHojaOMR({...p,id:'otra'},r));
  S.alumnos.find(a=>a.id==='A').activo=false;assert.ok(!ctx.alumnoHojaOMR(p,r));
});
caso('Y13','El aviso de asistencia espera a todos los estudiantes activos',({ctx,S})=>{
  const hoy=ctx.hoyISO();ctx.clasesDelDia=()=>[{b:{id:'1',inicio:'00:00',fin:'00:00'},c:{grupoId:'g',areaId:'ar'}}];
  const alertas=()=>ctx.calcularAlertas().filter(x=>x.clave.startsWith('asis|')).length;
  S.asistencia['g|ar']={[hoy]:{A:'P'}};assert.equal(alertas(),1);S.asistencia['g|ar'][hoy].B='A';assert.equal(alertas(),0);
});
caso('Y14','Pizarra distingue una imagen cambiada de otra idéntica',({ctx})=>{
  const a=ctx.pzFirmaRecursos({imagen:'AAAA'});assert.ok(ctx.pzMismosRecursos(a,{imagen:'AAAA'}));
  assert.ok(!ctx.pzMismosRecursos(a,{imagen:'BBBB'}));
});

function muestraRuta(e,extra={}) {
  return {grupoId:'g',areaId:'ar',periodoId:e.p.id,alumnoId:'A',fecha:e.p.inicio,fase:'formativa',nivel:'apoyo',
    texto:'Ensayo <sin revisar>',siguiente:'Contrastar dos argumentos',...extra};
}
caso('Z1','Evidencia cualitativa sin cambios en notas y con vínculos del mismo contexto',async e=>{
  const {ctx,S,ui,run}=e;e.planilla();
  ctx.registrarNota('a','A',4);
  S.competenciasDocente.push({...ctx.contextoRuta(ui.cal),id:'c',nombre:'Argumenta',actividades:['a']});
  for(const extra of [{grupoId:'otro'},{areaId:'otra'},{fecha:e.q.inicio},{fecha:'2026-02-30'},{alumnoId:'inactivo'},
    {actividadId:'x'},{competenciaId:'x'},{fase:'constructor'},{nivel:'otro'},{texto:' '},{texto:'x'.repeat(1201)}])
    assert.ok(ctx.registrarEvidenciaRuta(muestraRuta(e,extra)));
  assert.equal(S.evidenciasAula.length,0);
  for(const fase of ['diagnostica','formativa','sumativa'])assert.equal(ctx.registrarEvidenciaRuta(muestraRuta(e,{fase,competenciaId:'c',actividadId:'a'})),'');
  assert.equal(ctx.nota('a','A'),4);assert.equal(S.evidenciasAula.length,3);
  ui.cal.pestana='integral';ui.cal.faseRuta='diagnostica';
  const html=run('RENDERS.calificaciones()');assert.match(html,/Registros \(1\)/);assert.match(html,/Argumenta · Lectura/);assert.match(html,/&lt;sin revisar&gt;/);
});
caso('Z2','Un cierre conserva evidencias y bloquea la edición y la baja del estudiante',async e=>{
  const {ctx,p,S,ui}=e;ctx.registrarEvidenciaRuta(muestraRuta(e));
  S.cierresPeriodos={[p.id]:{cerrado:true,foto:ctx.fotoCierreDocente(S,p.id)}};
  assert.ok(ctx.alumnoCerradoDocente('A'));assert.ok(ctx.registrarEvidenciaRuta(muestraRuta(e)));
  S.evidenciasAula[0].texto='cambio';ctx.guardar();assert.equal(S.evidenciasAula[0].texto,muestraRuta(e).texto);
  await ctx.eliminarEvidenciaRuta(S.evidenciasAula[0].id);assert.equal(S.evidenciasAula.length,1);
  S.cierresPeriodos={};ui.archivo={};assert.ok(ctx.registrarEvidenciaRuta(muestraRuta(e)));
});
caso('Z3','Estrategia reversible, sin reemplazar textos ni repetirlos y con competencia vinculada',async e=>{
  const {ctx,S,ui}=e,p={...ctx.contextoRuta(ui.cal),id:'plan',tme:'Lo anterior'};
  S.planeaciones.push(p);S.competenciasDocente.push({...ctx.contextoRuta(p),id:'c',nombre:'Resolver'});
  ctx.aplicarEstrategiaRuta('plan',0);const texto=p.tme;assert.match(texto,/^Lo anterior\n/);assert.ok(p.ajustes&&p.evaluacion&&p.evidencias);
  ctx.aplicarEstrategiaRuta('plan',0);assert.equal(p.tme,texto);assert.equal(S.versionesPlaneacion.plan[0].datos.tme,'Lo anterior');
  ctx.vincularPlanRuta('plan','c',true);ctx.vincularPlanRuta('plan','c',true);assert.equal(S.competenciasDocente[0].planeaciones.length,1);
  ctx.vincularPlanRuta('plan','c',false);assert.equal(S.competenciasDocente[0].planeaciones.length,0);
});
caso('Z4','Seguimiento compara periodos, omite datos ausentes y respeta el avance más reciente',async e=>{
  const {S,ctx,ui,q}=e;e.planilla();S.config.faltanteComoMinima=true;
  ctx.registrarNota('a','A',5);ctx.registrarNota('b','A',5);
  S.planillas.push({id:'pl2',grupoId:'g',areaId:'ar',periodoId:q.id,criterios:[{id:'cr2',nombre:'Logro',peso:100,actividades:[{id:'c',nombre:'Ensayo'}]}]});
  ctx.registrarNota('c','A',4);
  const focos=()=>ctx.focosRuta({...ui.cal,periodoId:q.id},S.alumnos.map(a=>({a})),S.areas);
  assert.equal(focos().length,1);assert.match(focos()[0].razones[0],/bajó/);
  const r=muestraRuta(e,{alumnoId:'B',periodoId:q.id,fecha:q.inicio});
  ctx.registrarEvidenciaRuta(r);assert.equal(focos().length,2);
  ctx.registrarEvidenciaRuta({...r,nivel:'logrado'});assert.equal(focos().length,1);
});
caso('Z5','La ficha y su PDF aíslan al estudiante, el periodo y las observaciones privadas',async e=>{
  const {S,ctx,run,ui}=e;
  S.alumnos[0].observaciones='PRIVADO';ctx.registrarEvidenciaRuta(muestraRuta(e));
  ctx.registrarEvidenciaRuta(muestraRuta(e,{alumnoId:'B',texto:'OTRO'}));
  ctx.registrarEvidenciaRuta(muestraRuta(e,{periodoId:e.q.id,fecha:e.q.inicio,texto:'OTRO'}));
  ctx.abrirFichaRuta('A');assert.match(run('RENDERS.seguimiento()'),/Ficha integral/);
  let html;ctx.api.guardarPDF=async d=>{html=d.html;return {ok:true}};await ctx.pdfRuta();
  assert.doesNotMatch(html,/OTRO|PRIVADO|<sin revisar>/);assert.match(html,/Contrastar dos argumentos/);
  ctx.apoyoRuta();ctx.apoyoRuta();assert.equal(S.planesApoyo.length,1);assert.equal(S.planesApoyo[0].actividades,muestraRuta(e).siguiente);
  ctx.abrirIntegralRuta(ui.seg);assert.equal(ui.cal.estudianteRuta,'A');
});
caso('Z6','Celular sin red, cierre posterior y reintento sin duplicar la evidencia',async e=>{
  const {m,red,pendientes,ejecutar,nodos}=await cliente(e);
  e.planilla();red.activa=false;m.datosClase=muestraRuta(e);
  ejecutar("Object.assign(ctx,datosClase);ctx.datos.periodoId=datosClase.periodoId;vEvidenciaMovil()");
  for(const [k,v] of Object.entries({al:'A',fase:'formativa',nivel:'apoyo',texto:'Explica',paso:'Revisar',comp:'',act:'a'}))
    ejecutar("$('#em-"+k+"').value="+JSON.stringify(v));
  nodos['#em-form'].onsubmit({preventDefault(){}});await vuelta();
  const item=pendientes()[0];assert.ok(item.cuerpo.operacionId);assert.equal(e.S.evidenciasAula.length,0);
  e.S.cierresPeriodos={[e.p.id]:{cerrado:true}};red.activa=true;await m.procesarCola();
  assert.ok(pendientes()[0].conflicto);assert.equal(e.S.evidenciasAula.length,0);
  e.S.cierresPeriodos={};m.revisarCola();await nodos['#reintentar-em-0'].onclick();
  assert.equal(pendientes().length,0);assert.equal(e.S.evidenciasAula.length,1);
  await m.api('evidencia',item.cuerpo);assert.equal(e.S.evidenciasAula.length,1);
  const progreso=await m.api('progreso',muestraRuta(e));assert.equal(progreso.ultimoPaso,'Revisar');assert.equal(e.S.evidenciasAula[0].actividad,'Lectura');
});
caso('Z7','La confirmación de un borrado vuelve a comprobar el bloqueo del periodo',async e=>{
  const {ctx,S,p}=e;ctx.registrarEvidenciaRuta(muestraRuta(e));const id=S.evidenciasAula[0].id;
  const borrar=ctx.eliminarEvidenciaRuta(id);S.cierresPeriodos={[p.id]:{cerrado:true}};ctx.responderConfirmacion(true);await borrar;
  assert.equal(S.evidenciasAula.length,1);
});
caso('Z8','Una corrección conserva la identidad de la evidencia sin cambiar de alumno ni duplicarla',async e=>{
  const {ctx,S,ui,el}=e;
  ctx.registrarEvidenciaRuta(muestraRuta(e),'celular');
  const previa=S.evidenciasAula[0];
  assert.ok(ctx.registrarEvidenciaRuta(muestraRuta(e,{alumnoId:'B'}),'pc',previa));
  ui.vista='calificaciones';ctx.editarEvidenciaRuta(previa.id);
  assert.match(el('modal').innerHTML,/&lt;sin revisar&gt;/);
  for(const [k,v] of Object.entries({al:'A',fecha:e.p.inicio,fase:'formativa',nivel:'logrado',texto:'Ajuste',paso:'',act:'',comp:''}))
    el('ruta-'+k).value=v;
  ctx.guardarEvidenciaRuta();
  const actual=S.evidenciasAula[0];
  assert.equal(actual.texto,'Ajuste');assert.equal(actual.id,previa.id);assert.equal(actual.origen,'celular');
  assert.ok(ctx.registrarEvidenciaRuta(muestraRuta(e),'pc',previa));
  assert.equal(S.evidenciasAula.length,1);assert.equal(actual.texto,'Ajuste');
});
for(const tipo of ['Grupo','Alumno']) caso('Z9.'+tipo,'Baja y recuperación de evidencias desde la papelera',async e=>{
  const {S,ctx}=e;ctx.registrarEvidenciaRuta(muestraRuta(e));
  const op=ctx['eliminar'+tipo](tipo==='Grupo'?'g':'A');ctx.responderConfirmacion(true);await op;
  assert.equal(S.evidenciasAula.length,0);
  ctx.aplicarPapelera(S.papelera[0]);assert.equal(S.evidenciasAula.length,1);
  assert.equal(S.evidenciasAula[0].alumnoId,'A');assert.ok(ctx.porId(ctx.alumnosDe('g'),'A'));
});
caso('Z10','Tras el traslado se mantiene el historial separado del PDF del nuevo grupo',async e=>{
  const {S,ctx,ui,run}=e;ctx.registrarEvidenciaRuta(muestraRuta(e));
  S.grupos.push({...S.grupos[0],id:'otro',nombre:'B'});S.alumnos[0].grupoId='otro';
  ui.seg={...ui.cal,grupoId:'otro',alumnoId:'A'};
  assert.match(run('RENDERS.seguimiento()'),/Evidencias de otros grupos del periodo \(1\)/);
  let html;ctx.api.guardarPDF=async d=>{html=d.html;return {ok:true}};await ctx.pdfRuta();
  assert.doesNotMatch(html,/Contrastar dos argumentos/);
});

// Tiza 2.15 · planeación, inclusión, aprendizaje y jornada móvil.
function aula215(e){
  const {ctx,p,ui,S}=e;e.planilla();
  const fecha=ctx.lunesDe(ctx.sumarDias(p.inicio,6)),despues=ctx.sumarDias(fecha,7);
  const s=ctx.nuevaSesion(fecha),t=ctx.nuevaSesion(despues);
  s.exploracion='Inicio';s.hechos={exploracion:true};s.duracion=100;t.exploracion='Conservar';
  const datos=ctx.contextoRuta(ui.cal);
  const plan={...datos,id:'s1',sesiones:[s,t],titulo:'Razones',tipo:'secuencia',fechaInicio:fecha,fechaFin:despues};
  S.planeaciones.push(plan);
  const comp={...datos,id:'x',actividades:['a','b'],planeaciones:['s1'],nombre:'Proporciones'};
  S.competenciasDocente.push(comp);
  S.diario.push({...datos,fecha,id:'d',pendiente:'Aplicar a recetas',logrado:'Reconoce la razón',planeacionId:'s1'});
  S.horario={bloques:[{id:'bl',inicio:'07:00',fin:'07:55'}],celdas:{[ctx.diaSemana(fecha)+'|bl']:datos},sabado:true};
  const acts=S.planillas[0].criterios[0].actividades;
  acts[0].fecha=fecha;acts[1].fecha=despues;
  return {plan,comp,fecha,despues,datos,s,t};
}
caso('AA1','El balance semanal usa minutos reales, marcas y diario, sin duplicar pendientes',e=>{
  const {ctx,run,S}=e,{plan,fecha,t}=aula215(e);
  const semana=ctx.cargaAdaptativa('g',fecha);assert.equal(semana.length,7);
  const dia=semana.find(d=>d.fecha===fecha);
  assert.equal(dia.min,100);assert.equal(dia.disponibles,55);assert.ok(dia.exceso);
  const x=ctx.balanceAdaptativo('g','ar');assert.equal(x.sesiones[0].hechos.length,1);assert.equal(x.sesiones[0].diario.length,1);
  ctx.abrirAdaptativaTiza('g','ar',fecha);assert.match(run('RENDERS.adaptativa()'),/Reconoce la razón/);
  ctx.programarPendienteTiza('d','s1|'+t.id);ctx.programarPendienteTiza('d','s1|'+t.id);
  assert.equal(t.exploracion.match(/recetas/g).length,1);assert.match(t.exploracion,/Conservar/);
  assert.equal(S.versionesPlaneacion[plan.id][0].datos.sesiones[1].exploracion,'Conservar');
  assert.equal(ctx.balanceAdaptativo('g','ar').pendientes.length,0);
});
caso('AA2','No se traslada un pendiente a un cierre, festivo, sesión ejecutada ni año archivado',e=>{
  const {ctx,S,ui,p}=e,{t}=aula215(e),dest='s1|'+t.id;
  S.cierresPeriodos={[p.id]:{cerrado:true}};ctx.programarPendienteTiza('d',dest);S.cierresPeriodos={};
  S.eventos.push({fecha:t.fecha,tipo:'festivo'});ctx.programarPendienteTiza('d',dest);S.eventos.pop();
  t.hechos={practica:true};ctx.programarPendienteTiza('d',dest);t.hechos={};
  ui.archivo={};ctx.programarPendienteTiza('d',dest);assert.equal(t.exploracion,'Conservar');
});
caso('AA3','Preguntas de continuidad y vínculos entre áreas sin mezclar otros grupos',e=>{
  const {ctx,S,el}=e,{plan,t}=aula215(e);
  S.areas.push({id:'bi',nombre:'Ciencias'});S.grupos[0].areas.push({areaId:'bi'});
  S.planeaciones.push({...plan,id:'otro',areaId:'bi',titulo:'Mezclas'},{...plan,id:'fuera',areaId:'bi',grupoId:'otro'});
  el('pa-destino').value='s1|'+t.id;el('pa-puente').value='¿Qué proporciones observaste?';ctx.enlazarSesionTiza('s1');
  assert.match(t.exploracion,/proporciones/);assert.match(t.exploracion,/Conservar/);
  ctx.document.querySelectorAll=()=>['otro','fuera'].map(paId=>({dataset:{paId}}));
  el('pa-producto').value='Bitácora';ctx.guardarInterTiza('s1');
  assert.equal(plan.interdisciplinar.planes.join(','),'otro');
  assert.match(ctx.conexionesPlanTiza(S.planeaciones[1]),/Bitácora/);
});
caso('AA4','Mapa con evidencia cualitativa, error recurrente y apoyo de la competencia correcta',e=>{
  const {ctx,S,ui,run}=e,{comp}=aula215(e);
  for(const etiqueta of ['Unidades','unidades '])ctx.registrarEvidenciaRuta(muestraRuta(e,{competenciaId:'x',etiqueta}));
  ctx.registrarEvidenciaRuta(muestraRuta(e,{actividadId:'b',nivel:'logrado',siguiente:'No copiar'}));
  assert.equal(ctx.resumenCompetenciaDocente(comp).conEvidencia,1);
  assert.equal(ctx.resumenCompetenciaDocente(comp).promedio,null);
  ctx.abrirAnalisisTiza(ui.cal);const html=run('RENDERS.analisisTiza()');
  assert.match(html,/mapa-apoyo/);assert.match(html,/2 registros en 1/);assert.match(html,/mapa-vacio/);
  ctx.abrirFichaRuta('A');ctx.apoyoRuta();
  assert.equal(S.planesApoyo[0].actividades,muestraRuta(e).siguiente);assert.equal(ctx.nota('a','A'),null);
});
caso('AA5','Intervenciones con mediciones emparejadas y planes sin nota final',e=>{
  const {ctx,ui,S,run}=e,{despues,comp,datos}=aula215(e);
  ctx.registrarNota('a','A',2);ctx.registrarNota('b','A',4);ctx.registrarNota('a','B',1);
  S.grupos.push({...S.grupos[0],id:'h',nombre:'Paralelo'},{...S.grupos[0],id:'i',grado:8,nombre:'Distinto'});
  const r=ctx.paresIntervencionTiza(datos,S.alumnos,despues,comp);
  assert.equal(r.length,1);assert.equal(r[0].antes,2);assert.equal(r[0].despues,4);
  S.planesApoyo.push({...datos,alumnoId:'A',estado:'superado',notaInicial:2,notaFinal:'4'},{...datos,alumnoId:'B',estado:'pendiente',notaInicial:1,notaFinal:''});
  const a=ctx.analisisApoyoTiza(datos,S.alumnos);assert.equal(a.pares.length,1);assert.equal(a.cerrados.length,1);assert.equal(a.superados,1);
  ctx.abrirAnalisisTiza(ui.cal);ui.analisisTiza.fecha=despues;
  const h=run('RENDERS.analisisTiza()').split('Comparación del mismo grado')[1];assert.match(h,/Paralelo/);assert.doesNotMatch(h,/Distinto/);assert.match(h,/Variación \+2/);
});
caso('AA6','DUA conecta planeación, PIAR y valoración sin pasar datos privados al grupo',async e=>{
  const {ctx,S,el,ui}=e,{plan}=aula215(e);
  S.alumnos[0].piar=true;const piar=ctx.obtenerPiar('A');piar.diagnostico='PRIVADO';
  plan.ajustes='Mantener';
  for(let n=0;n<2;n++){
    ctx.asistenteDuaTiza('s1');ctx.cargarDuaTiza('lectura');el('dua-barrera').value='Mi barrera';el('dua-guardar').checked=true;
    el('dua-al').value='A';ctx.aplicarDuaTiza();
  }
  assert.match(plan.ajustes,/Mantener/);assert.equal(plan.apoyosDua.length,1);assert.equal(S.bancoDua.length,1);
  assert.doesNotMatch(JSON.stringify(plan),/PRIVADO/);assert.equal(piar.ajustes[0].barreras,'Mi barrera');
  const duo='s1|'+plan.apoyosDua[0].id;
  assert.ok(ctx.registrarEvidenciaRuta(muestraRuta(e,{dua:duo})));
  assert.equal(ctx.registrarEvidenciaRuta(muestraRuta(e,{dua:duo,impacto:'parcial'})),'');
  assert.match(ctx.resumenDuaPiar('A'),/Ayudó parcialmente/);assert.equal(ctx.resumenDuaPiar('B'),'');
  assert.match(ctx.panelDuaTiza(plan),/Ayudó parcialmente · 1/);
  let html;ui.seg=muestraRuta(e);ctx.api.guardarPDF=async x=>{html=x.html;return {ok:true}};await ctx.pdfRuta();
  assert.doesNotMatch(html,/Mi barrera|PRIVADO/);
});
caso('AA7','Preparar el día, abrirlo sin red, registrar asistencia y texto, sincronizar y borrar copia',async e=>{
  const {ctx,S}=e,{fecha}=aula215(e);
  S.alumnos[0].piar=true;ctx.registrarNota('a','A',3);
  const {m,ejecutar,red,nodos,pendientes}=await cliente(e);
  const j=await m.api('jornada',{fecha});assert.equal(j.clases.length,1);
  assert.doesNotMatch(JSON.stringify(j),/"piar"|"notas"|"token"|"diagnostico"/);
  m.j=j;ejecutar("localStorage.setItem(CLAVE_JORNADA,JSON.stringify(j));info=null;navigator.onLine=false");
  red.activa=false;await m.cargarInicio();assert.match(nodos['#app'].innerHTML,/Ver jornada guardada/);
  m.abrirClaseLocal(0);m.vClase();assert.match(nodos['#app'].innerHTML,/Razones/);
  m.marcar('A','P');await vuelta();m.vAnotar();ejecutar("$('#an-tx').value='Observación guardada'");m.guardarAnotacion();await vuelta();
  assert.equal(pendientes().length,2);red.activa=true;await m.procesarCola();assert.equal(pendientes().length,0);
  assert.equal(S.asistencia['g|ar'][fecha].A,'P');assert.match(S.diario[0].novedades,/Observación/);
  assert.equal(m.jornadaLocal().clases[0].datos.asistencia.A,'P');
  ejecutar("j.hasta=1;localStorage.setItem(CLAVE_JORNADA,JSON.stringify(j))");assert.equal(m.jornadaLocal(),null);
});
caso('AA8','Control autorizado de la clase activa sin permitir saltos ni afectar otras áreas',async e=>{
  const {ctx,S}=e,{fecha,datos}=aula215(e),{m}=await cliente(e);
  ctx._proy={...datos,fecha,anioId:S.config.identidadAnio,d:[{t:'uno'},{t:'dos'}],i:0};
  assert.equal((await m.api('proyeccion',{...datos,fecha,paso:1})).actual,2);
  await assert.rejects(m.api('proyeccion',{...datos,fecha,paso:-2}));
  await assert.rejects(m.api('proyeccion',{...datos,areaId:'otra',fecha,paso:-1}));
  assert.equal(ctx._proy.i,1);
});
caso('AA9','El escáner transforma a grises y rechaza adjuntos incorrectos o excesivos',async e=>{
  const {m}=await cliente(e),pixeles=new Uint8ClampedArray([80,120,90,255,250,250,250,255]);
  m.contrastePapelTiza(pixeles);assert.equal(pixeles[0],pixeles[1]);assert.equal(pixeles[4],255);
  for(const foto of ['texto','data:image/jpeg;base64,/9j/'+('A'.repeat(260000))])assert.ok(e.ctx.registrarEvidenciaRuta(muestraRuta(e,{foto}),'celular'));
  assert.equal(e.S.evidenciasAula.length,0);
});
