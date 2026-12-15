// Respaldo transportable: recursos referenciados y cifrado autenticado opcional.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const LIMITE = 128 * 1024 * 1024;
const EXT = new Set(['pdf','ppt','pptx','odp','doc','docx','odt','xls','xlsx','ods','png','jpg','jpeg','webp','mp3','mp4','txt','csv']);
function rutaValida(r) {
  return typeof r === 'string' && r.length <= 500 && /^(Grado (?:[1-9]|10|11)|Sin grado)\/(Periodo [1-9][0-9]*|Sin periodo)\/[^/\\:\x00-\x1f]+$/.test(r) &&
    !r.split('/').some(p => p === '.' || p === '..' || /[. ]$/.test(p)) && EXT.has(path.extname(r).slice(1).toLowerCase());
}
function referencias(d) {
  const rutas = new Set();
  const agregar = r => { if (r?.ruta && rutaValida(r.ruta)) rutas.add(r.ruta); };
  const recorrer = e => {
    for (const p of e?.planeaciones || []) for (const s of p?.sesiones || []) for (const lista of Object.values(s?.adjuntos || {})) if (Array.isArray(lista)) lista.forEach(agregar);
    for (const ev of e?.portafolio?.evidencias || []) (ev.adjuntos || []).forEach(agregar);
    for (const a of e?.recursosBiblioteca || []) agregar(a);
    for (const v of Object.values(e?.versionesPlaneacion || {})) if (Array.isArray(v)) for (const item of v) if (item?.datos) recorrer({ planeaciones:[item.datos] });
  };
  recorrer(d); for (const a of d.aniosAnteriores || []) recorrer(a.datos);
  return rutas;
}
function dentro(raiz, r) {
  if (!rutaValida(r)) throw new Error('Ruta de recurso no válida.');
  const p = path.resolve(raiz,r);
  if (!p.startsWith(path.resolve(raiz)+path.sep)) throw new Error('Recurso fuera de la carpeta.');
  return p;
}
function comprobarReal(raiz, p) {
  const real = fs.realpathSync(p);
  if (!real.startsWith(fs.realpathSync(raiz)+path.sep)) throw new Error('Enlace de recurso fuera de la carpeta.');
  return real;
}
function incluir(texto, raiz) {
  const d = JSON.parse(texto), archivos = [], faltantes = []; let total = 0;
  for (const r of referencias(d)) {
    let p;
    try { p = comprobarReal(raiz,dentro(raiz,r)); if (!fs.statSync(p).isFile()) throw new Error('No es archivo'); } catch { faltantes.push(r); continue; }
    const bytes = fs.statSync(p).size; total += bytes;
    if (total > LIMITE) throw new Error('Los archivos adjuntos superan 128 MB. Conserva además una copia de la carpeta Recursos de clase.');
    const b = fs.readFileSync(p);
    archivos.push({ ruta:r, datos:b.toString('base64'), sha256:crypto.createHash('sha256').update(b).digest('hex') });
  }
  d.recursosPortables = { version:1, archivos, faltantes };
  return JSON.stringify(d);
}
function validar(manifiesto, d) {
  if (!manifiesto) return [];
  if (manifiesto.version !== 1 || !Array.isArray(manifiesto.archivos)) throw new Error('Manifiesto de recursos no válido.');
  const refs = referencias(d), vistos = new Set(); let total=0;
  return manifiesto.archivos.map(a => {
    if (!rutaValida(a.ruta) || !refs.has(a.ruta) || vistos.has(a.ruta) || typeof a.datos !== 'string' || a.datos.length > LIMITE*1.4) throw new Error('Recurso no válido.');
    vistos.add(a.ruta);
    const b=Buffer.from(a.datos,'base64'); total+=b.length;
    if (total>LIMITE || crypto.createHash('sha256').update(b).digest('hex')!==a.sha256) throw new Error('Recurso dañado o demasiado grande.');
    return { ruta:a.ruta, bytes:b };
  });
}
function restaurar(archivos, raiz) {
  // No sobrescribe ningún archivo distinto ni escribe a través de enlaces simbólicos.
  if (!archivos.length) return;
  fs.mkdirSync(raiz,{recursive:true});
  for (const a of archivos) {
    const p=dentro(raiz,a.ruta), padre=path.dirname(p);
    let actual=raiz;
    for (const segmento of path.relative(raiz,padre).split(path.sep)) {
      actual=path.join(actual,segmento);
      if (!fs.existsSync(actual)) fs.mkdirSync(actual);
      comprobarReal(raiz,actual);
    }
    if (fs.existsSync(p)) {
      if (!fs.readFileSync(comprobarReal(raiz,p)).equals(a.bytes)) throw new Error('Ya existe un recurso diferente: '+a.ruta+'. No se sobrescribió.');
    } else fs.writeFileSync(p,a.bytes,{flag:'wx'});
  }
}
function cifrar(texto, clave) {
  if (typeof clave !== 'string' || clave.length<10 || clave.length>1024) throw new Error('Usa una contraseña de 10 a 1024 caracteres.');
  const sal=crypto.randomBytes(16), iv=crypto.randomBytes(12), k=crypto.scryptSync(clave,sal,32), c=crypto.createCipheriv('aes-256-gcm',k,iv);
  const datos=Buffer.concat([c.update(texto,'utf8'),c.final()]);
  return JSON.stringify({ tizaCifrado:1, sal:sal.toString('hex'), iv:iv.toString('hex'), tag:c.getAuthTag().toString('hex'), datos:datos.toString('base64') });
}
function descifrar(d, clave) {
  if (!d?.tizaCifrado) return d;
  if (d.tizaCifrado!==1 || !/^[a-f0-9]{32}$/.test(d.sal) || !/^[a-f0-9]{24}$/.test(d.iv) || !/^[a-f0-9]{32}$/.test(d.tag) || typeof d.datos!=='string' || typeof clave!=='string' || clave.length>1024) throw new Error('Formato cifrado no válido.');
  try {
    const c=crypto.createDecipheriv('aes-256-gcm',crypto.scryptSync(clave,Buffer.from(d.sal,'hex'),32),Buffer.from(d.iv,'hex'));
    c.setAuthTag(Buffer.from(d.tag,'hex'));
    return JSON.parse(Buffer.concat([c.update(Buffer.from(d.datos,'base64')),c.final()]).toString('utf8'));
  } catch { throw new Error('Contraseña incorrecta o respaldo cifrado dañado.'); }
}
module.exports={rutaValida,referencias,incluir,validar,restaurar,cifrar,descifrar};
