const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fotoCierreDocente,cierresAlteradosDocente,protegerCierresDocente,periodoCerradoDocente,periodoActividadDocente}=require('../src/proteccion-periodos');
const sync=require('../intercambio-seguro');
const E={config:{anio:2026,escalaMin:1,escalaMax:5,notaAprobacion:3,periodos:[{id:'p1',peso:50},{id:'p2',peso:50}]},planillas:[{id:'pl1',periodoId:'p1',criterios:[{id:'c1',actividades:[{id:'a1'}]}]},{id:'pl2',periodoId:'p2',criterios:[{id:'c2',actividades:[{id:'a2'}]}]}],notas:{a1:{al:4},a2:{al:3}},notasRubrica:{},entregas:{a1:{al:'E'}},fechasEntregas:{},recuperaciones:{'g|ar|p1':{al:{nota:4}}},alumnos:[]};
E.cierresPeriodos={p1:{cerrado:true,foto:fotoCierreDocente(E,'p1')}};
assert.equal(periodoCerradoDocente('p1',E),true);assert.equal(periodoActividadDocente('a1',E),'p1');
E.notas.a1.al=1;E.notas.a2.al=5;E.config.escalaMax=10;E.planillas[0].criterios[0].actividades.push({id:'nueva'});E.notas.nueva={al:5};
assert.deepEqual(cierresAlteradosDocente(E),['p1']);assert.equal(protegerCierresDocente(E,false),false);
assert.equal(E.notas.a1.al,4);assert.equal(E.notas.a2.al,5);assert.equal(E.notas.nueva,undefined);assert.equal(E.config.escalaMax,5);assert.deepEqual(cierresAlteradosDocente(E),[]);
delete E.cierresPeriodos.p1;E.notas.a1.al=2;assert.deepEqual(cierresAlteradosDocente(E),[]);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tiza-sync-'));
try{const d=sync.preparar(root),clave='clave-segura-123',n=sync.publicar(d,E,clave),n2=sync.publicar(d,E,clave);assert.notEqual(n,n2);assert.equal(sync.listar(d).length,2);assert.deepEqual(sync.leer(d,n,clave),E);assert.throws(()=>sync.leer(d,n,'otra clave'));assert.throws(()=>sync.leer(d,'../escape',clave));assert.ok(!fs.readFileSync(path.join(d,n),'utf8').includes('alumnos'));}finally{fs.rmSync(root,{recursive:true,force:true});}
console.log('✓ Cierre, protección de periodos abiertos y copia cifrada de intercambio');
