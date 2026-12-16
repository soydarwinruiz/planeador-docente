'use strict';
// Desde la raíz de planeador-docente. Solo crea una base en una carpeta temporal.
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), Module=require('node:module');
const requireTiza=Module.createRequire(path.resolve('package.json'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'QA Tiza - año académico - '));
const carga=Module._load;
process.env.TIZA_LLAVE_PLANA='1';
Module._load=function(id,...args){
  if(id==='electron')return {app:{getPath:k=>{assert.equal(k,'userData');return dir}},safeStorage:{isEncryptionAvailable:()=>false}};
  return carga.call(this,id,...args);
};
const bd=requireTiza('./basedatos'), alm=requireTiza('./almacen');
Module._load=carga;
after(()=>{bd.cerrar();fs.rmSync(dir,{recursive:true,force:true});});
const alumnos=Array.from({length:1000},(_,i)=>({id:'s'+i,grupoId:'g'+Math.floor(i/40),nombres:'Ejemplo '+i,apellidos:'Prueba'}));
const grupos=Array.from({length:25},(_,i)=>({id:'g'+i,nombre:'Grupo '+i,grado:7}));
const notas={};
const planillas=grupos.map((g,i)=>({id:'pl'+i,periodoId:'p1',areaId:'ar',grupoId:g.id,criterios:[{id:'c'+i,nombre:'Evaluación',peso:100,actividades:Array.from({length:100},(_,j)=>{
  const id='act'+i+'-'+j;
  notas[id]=Object.fromEntries(alumnos.slice(i*40,i*40+40).map((al,k)=>[al.id,1+(k+j)%5]));
  return {id,nombre:'Actividad '+j};
})}]}));
const base={config:{anio:2026,institucion:'Colegio de prueba',periodos:[{id:'p1',peso:100}]},grupos,alumnos,areas:[{id:'ar',nombre:'Español'}],planillas,notas,asistencia:{'g0|ar':{'2026-03-01':{s0:'P',s1:'A'}}},instrumentosFlexibles:[{id:'i',nombre:'Bitácora',campos:[{nombre:'Logro',tipo:'texto',peso:0}]}]};
base.valoracionesFlexibles=[{id:'v',instrumento:base.instrumentosFlexibles[0],res:['Observación áéíóú'],alumnoId:'s0',grupoId:'g0',periodoId:'p1',fecha:'2026-03-01',nota:null}];
const hist=[{al:'s0',act:'act0-0',antes:null,despues:1,f:'2026-03-01T16:20:00Z'}];
test('D1 · Recargar 100.000 notas en 25 grupos y una valoración con tildes',()=>{
  assert.equal(Object.values(notas).reduce((n,x)=>n+Object.keys(x).length,0),100000);
  alm.guardarEstado(JSON.stringify(base));alm.agregarRegistro(hist);bd.cerrar();
  assert.deepEqual(bd.leerEstado(),base);assert.deepEqual(alm.leerRegistro(),hist);
});
test('D2 · Diez guardados parciales, una celda por vez, y comparación íntegra',()=>{
  for(let i=1;i<=10;i++){notas['act0-0']['s'+i]=4.4;alm.guardarPartes({notas:JSON.stringify(notas)},[])}
  bd.cerrar();assert.deepEqual(bd.leerEstado(),base);
});
test('D3 · Respaldo automático, notas, asistencia, instrumentos e historial',()=>{
  assert.equal(alm.respaldoAutomatico({forzar:true}),true);
  const f=alm.listarRespaldos().find(x=>x.startsWith('respaldo_'));
  const d=alm.leerRespaldoAuto(f);assert.deepEqual(d,{...base,registroNotas:hist,aniosAnteriores:[]});
});
test('D4 · Archivar 2026, pasar a 2030, recuperar 2026 desde la papelera',()=>{
  const a=alm.guardarAnio(JSON.stringify(base),undefined,{conRegistroActual:true});
  alm.guardarEstado(JSON.stringify({config:{anio:2030},notas:{}}));alm.reemplazarRegistro([]);
  alm.eliminarAnio(a.id);assert.equal(alm.listarAnios().length,0);
  const r=alm.recuperarAnioDeRespaldos(2026);
  assert.equal(r.id,a.id);assert.deepEqual(alm.leerAnio(a.id),{...base,registroNotas:hist});
  assert.equal(bd.leerEstado().config.anio,2030);
});
test('D5 · Recuperar 2026 desde una copia que lo contiene tras vaciar la papelera',()=>{
  assert.equal(alm.respaldoAutomatico({forzar:true}),true);
  const id=alm.listarAnios()[0].id;alm.eliminarAnio(id);alm.purgarAnioPapelera(id);
  assert.equal(alm.listarAnios(true).length,0);
  const rec=alm.recuperarAnioDeRespaldos(2026);
  assert.deepEqual(alm.leerAnio(rec.id),{...base,registroNotas:hist});
  assert.deepEqual(bd.leerEstado(),{config:{anio:2030},notas:{}});assert.deepEqual(alm.leerRegistro(),[]);
});
test('D6 · Un año inexistente no altera el activo',()=>{
  assert.throws(()=>alm.recuperarAnioDeRespaldos(2027),/No se encontró/);assert.equal(bd.leerEstado().config.anio,2030);
});
