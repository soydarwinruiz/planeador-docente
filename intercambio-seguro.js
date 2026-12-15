// Intercambio manual cifrado: archivos inmutables, sin sincronizar SQLite ni archivos de llaves.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {cifrar,descifrar}=require('./respaldo-portable');
const NOMBRE=/^tiza-\d{13}-[0-9a-f-]{36}\.tizasync$/;
const MAX=32*1024*1024;
function preparar(raiz){
  const real=fs.realpathSync(raiz);if(!fs.statSync(real).isDirectory())throw Error('Selecciona una carpeta.');
  const d=path.join(real,'Tiza intercambio seguro');fs.mkdirSync(d,{recursive:true});
  if(fs.lstatSync(d).isSymbolicLink()||fs.realpathSync(d)!==d)throw Error('La carpeta no puede ser un enlace simbólico.');
  return d;
}
function verificarDir(d){if(!d||!fs.existsSync(d)||!fs.lstatSync(d).isDirectory()||fs.lstatSync(d).isSymbolicLink())throw Error('Elige una carpeta de intercambio válida.');return fs.realpathSync(d);}
function listar(d){
  d=verificarDir(d);
  return fs.readdirSync(d,{withFileTypes:true}).filter(x=>x.isFile()&&NOMBRE.test(x.name)).map(x=>({nombre:x.name,fecha:Number(x.name.slice(5,18))})).sort((a,b)=>b.fecha-a.fecha).slice(0,100);
}
function publicar(d,datos,clave){
  d=verificarDir(d);
  if(!datos?.config||!Array.isArray(datos.alumnos)||!Array.isArray(datos.planillas))throw Error('Datos de intercambio no válidos.');
  const texto=JSON.stringify({formato:'tiza-intercambio',version:1,datos});
  if(Buffer.byteLength(texto)>MAX)throw Error('La copia supera 32 MB. Reduce los datos o usa un respaldo portable.');
  const contenido=cifrar(texto,clave),nombre='tiza-'+Date.now()+'-'+crypto.randomUUID()+'.tizasync',temp=path.join(d,nombre+'.tmp');
  try{fs.writeFileSync(temp,contenido,{flag:'wx',mode:0o600});fs.renameSync(temp,path.join(d,nombre));}finally{fs.rmSync(temp,{force:true});}
  return nombre;
}
function leer(d,nombre,clave){
  d=verificarDir(d);if(typeof nombre!=='string'||!NOMBRE.test(nombre))throw Error('Nombre de intercambio inválido.');
  const p=path.join(d,nombre),s=fs.lstatSync(p);
  if(!s.isFile()||s.isSymbolicLink()||s.size>MAX*2||path.dirname(fs.realpathSync(p))!==d)throw Error('Copia inválida o demasiado grande.');
  const env=JSON.parse(fs.readFileSync(p,'utf8'));if(env.tizaCifrado!==1)throw Error('Solo se admiten copias cifradas.');
  const x=descifrar(env,clave);
  if(x?.formato!=='tiza-intercambio'||x.version!==1||!x.datos?.config||!Array.isArray(x.datos.alumnos)||!Array.isArray(x.datos.planillas))throw Error('Formato de intercambio no válido.');
  return x.datos;
}
module.exports={preparar,listar,publicar,leer};
