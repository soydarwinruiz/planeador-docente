const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const p=require('../respaldo-portable');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tiza-portable-'));
try {
  const origen=path.join(root,'origen'), destino=path.join(root,'destino'), ruta='Grado 7/Periodo 1/material.txt', falta='Grado 7/Periodo 1/falta.pdf';
  fs.mkdirSync(path.dirname(path.join(origen,ruta)),{recursive:true});
  fs.writeFileSync(path.join(origen,ruta),'Material de prueba');
  const d={config:{anio:2028},planeaciones:[{sesiones:[{adjuntos:{exploracion:[{ruta},{ruta:falta}]}}]}]};
  const texto=p.incluir(JSON.stringify(d),origen), datos=JSON.parse(texto), m=datos.recursosPortables;
  assert.equal(m.archivos.length,1);assert.deepEqual(m.faltantes,[falta]);
  const c=JSON.parse(p.cifrar(texto,'contraseña-segura-prueba'));
  assert.equal(c.tizaCifrado,1);assert.ok(!JSON.stringify(c).includes(ruta));
  assert.throws(()=>p.descifrar(c,'incorrecta'));
  assert.deepEqual(p.descifrar(c,'contraseña-segura-prueba'),datos);
  const archivos=p.validar(m,datos);p.restaurar(archivos,destino);
  assert.equal(fs.readFileSync(path.join(destino,ruta),'utf8'),'Material de prueba');
  p.restaurar(archivos,destino);
  fs.writeFileSync(path.join(destino,ruta),'No sobrescribir');
  assert.throws(()=>p.restaurar(archivos,destino));
  assert.equal(fs.readFileSync(path.join(destino,ruta),'utf8'),'No sobrescribir');
  assert.throws(()=>p.validar({...m,archivos:[{...m.archivos[0],ruta:'../escape.txt'}]},datos));
  assert.throws(()=>p.validar({...m,archivos:[{...m.archivos[0],datos:'YQ=='}]},datos));
  console.log('✓ Respaldo portable, cifrado autenticado, integridad y rutas seguras');
} finally { fs.rmSync(root,{recursive:true,force:true}); }
