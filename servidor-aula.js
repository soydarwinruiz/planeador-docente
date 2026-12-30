// Servidor local para aplicar pruebas en los celulares de los estudiantes (red WiFi del salón, sin internet)
const http = require('http');
const { recorridoActividad, respuestaCompleta, valorActividadValido } = require('./src/actividad-motor');
const os = require('os');
const crypto = require('crypto');
const { ipcMain, powerSaveBlocker, shell } = require('electron');
const QRCode = require('qrcode');
const { paginaMovil } = require('./pagina-movil');
const { paginaCelular } = require('./pagina-celular');

let servidor = null, puerto = 0, sesion = null, ventana = null, bloqueo = null;
let celularActivo = false; // el celular del docente usa el mismo servidor (rutas /cel)
const solicitudesCelular = new Map(); // id → { ok, temporizador }

// Las acciones del celular las resuelve la interfaz (que tiene los datos) y responde por 'cel:respuesta'
function pedirAInterfaz(accion, cuerpo, ip) {
  return new Promise((ok) => {
    if (!ventana || ventana.isDestroyed()) return ok({ codigo: 503, datos: { error: 'El programa no está abierto en el computador.' } });
    const id = crypto.randomBytes(8).toString('hex');
    const temporizador = setTimeout(() => { solicitudesCelular.delete(id); ok({ codigo: 504, datos: { error: 'El computador no respondió. Revisa que el programa esté abierto.' } }); }, 15000);
    solicitudesCelular.set(id, { ok, temporizador });
    ventana.webContents.send('cel:solicitud', { id, accion, cuerpo, ip });
  });
}
ipcMain.on('cel:respuesta', (_e, { id, codigo, datos }) => {
  const s = solicitudesCelular.get(id);
  if (!s) return;
  clearTimeout(s.temporizador); solicitudesCelular.delete(id);
  s.ok({ codigo: codigo || 200, datos });
});

function ipsLocales() {
  const r = [];
  for (const [nombre, lista] of Object.entries(os.networkInterfaces())) {
    for (const x of lista || []) {
      if ((x.family !== 'IPv4' && x.family !== 4) || x.internal || x.address.startsWith('169.254.')) continue;
      const privada = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address);
      r.push({ ip: x.address, mascara: x.netmask, nombre, privada });
    }
  }
  // primero las redes privadas típicas de WiFi / punto de acceso
  const virtual = (x) => /vethernet|virtual|vmware|docker|wsl|vpn|tun(?:nel)?|tap|tailscale|loopback/i.test(x.nombre);
  return r.sort((a, b) => virtual(a) - virtual(b) || (b.privada - a.privada) || (/wi-?fi|wlan|inal/i.test(b.nombre) - /wi-?fi|wlan|inal/i.test(a.nombre)));
}
function aleatorio(semilla) { let s = semilla >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; }; }
function mezclar(arr, rnd) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Orden de preguntas y opciones propio de cada estudiante (las preguntas con el mismo contexto quedan juntas)
function ordenPara(alumnoId) {
  const rnd = aleatorio(parseInt(crypto.createHash('md5').update(sesion.codigo + alumnoId).digest('hex').slice(0, 8), 16));
  const qs = sesion.prueba.preguntas;
  const bloques = [];
  qs.forEach((q, i) => { const ant = bloques[bloques.length - 1]; if (ant && q.contexto && qs[i - 1].contexto === q.contexto) ant.push(q); else bloques.push([q]); });
  const orden = (sesion.barajar ? mezclar(bloques, rnd) : bloques).flat().map((q) => q.id);
  const perm = {};
  for (const q of qs) if (q.tipo !== 'abierta') { const idx = q.opciones.map((_, i) => i); perm[q.id] = sesion.barajar ? mezclar(idx, rnd) : idx; }
  return { orden, perm };
}
function estadoInteractivo(paso) {
  if (!sesion.vivo) return {};
  const i = sesion.paso;
  return { vivo: true, paso: i, cantidad: sesion.prueba.preguntas.length,
    ...(paso === i ? {} : { pregunta: sesion.prueba.preguntas[i] }) };
}
function resumenAlumno(id) {
  const e = sesion.estados[id];
  const estadoEnvio = {
    cierreDocente: !!e?.cierreDocente,
    confirmado: !!e?.entregado || !!(sesion.pausa && e?.confirmado===sesion.pausa),
  };
  if (sesion.interactiva) {
    const valores = e?.respuestas || {};
    const ruta = recorridoActividad(sesion.prueba.preguntas, valores);
    return { alumnoId: id, ingreso: !!e, ultimo:e?.ultimo || 0,
      ...estadoEnvio,
      respondidas: ruta.filter(q => respuestaCompleta(q, valores[q.id])).length,
      total: ruta.length, salidas: e?.salidas || 0, fuera: !!e?.fuera, entregado: !!e?.entregado, valores };
  }
  const cerradas = sesion.prueba.preguntas.filter((q) => q.tipo !== 'abierta');
  return { alumnoId: id, ingreso: !!e, respondidas: e ? Object.keys(e.respuestas).length : 0, total: sesion.prueba.preguntas.length, salidas: e?.salidas || 0, fuera: !!e?.fuera,
    ...estadoEnvio, entregado: !!e?.entregado, ultimo: e?.ultimo || 0,
    letras: e ? cerradas.map((q) => e.respuestas[q.id] || '-').join('').replace(/-+$/, '') : '',
    textos: e ? Object.fromEntries(sesion.prueba.preguntas.filter((q) => q.tipo === 'abierta' && e.respuestas[q.id]).map((q) => [q.id, e.respuestas[q.id]])) : {} };
}
function avisar(tipo, alumnoId) {
  if (ventana && !ventana.isDestroyed()) ventana.webContents.send('qr:evento', { codigo: sesion?.codigo, tipo, ...(alumnoId ? resumenAlumno(alumnoId) : {}), abierta: sesion?.abierta });
}
function preguntasPara(e) {
  const porId = Object.fromEntries(sesion.prueba.preguntas.map((q) => [q.id, q]));
  return e.orden.map((id) => {
    const q = porId[id];
    return { id, tipo: q.tipo, contexto: q.contexto || '', enunciado: q.enunciado, opciones: q.tipo === 'abierta' ? [] : e.perm[id].map((i) => q.opciones[i]) };
  });
}
// La respuesta se guarda con la letra ORIGINAL de la prueba; al celular se le muestra su orden barajado
function aOriginal(e, qid, letraMostrada) { const i = LETRAS.indexOf(letraMostrada); return i < 0 ? '' : LETRAS[e.perm[qid][i]]; }
function aMostrada(e, qid, letraOriginal) { const i = LETRAS.indexOf(letraOriginal); return i < 0 ? '' : LETRAS[e.perm[qid].indexOf(i)]; }

function leerCuerpo(req, max = 100000) {
  return new Promise((res, rej) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > max) { req.destroy(); rej(new Error('demasiado grande')); } });
    req.on('end', () => { try { res(d ? JSON.parse(d) : {}); } catch (e) { rej(e); } });
  });
}
function json(res, codigo, datos) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
}
function porToken(t) { return Object.entries(sesion?.estados || {}).find(([, e]) => e.token === t); }
function cerradaPorTiempo() { return sesion.fin && (sesion.pausa ? sesion.pausadaDesde : Date.now()) > sesion.fin + 15000; }

async function atender(req, res) {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(paginaMovil());
    }
    // Celular del docente
    if (url.pathname === '/cel' || url.pathname.startsWith('/cel/')) {
      if (!celularActivo) return json(res, 503, { error: 'El acceso desde el celular está apagado en el computador.' });
      if(req.method==='GET'&&url.pathname==='/cel/acceso-215.js'){
        res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache'});
        return res.end(`const shell='/cel/jornada-215.html';
          self.addEventListener('install',event=>event.waitUntil(caches.open('tiza-215').then(cache=>cache.add(shell))));
          self.addEventListener('fetch',event=>{
            const u=new URL(event.request.url);
            if(event.request.method==='GET'&&u.origin===location.origin&&u.pathname===shell)
              event.respondWith(caches.match(shell).then(r=>r||fetch(event.request)));
          });`);
      }
      // Solo se permite cachear el HTML sin datos de la jornada. El token y las consultas nunca se incluyen.
      if(req.method==='GET' && url.pathname==='/cel/jornada-215.html'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, max-age=604800, immutable',
          'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
        return res.end(paginaCelular());
      }
      if (req.method === 'GET' && (url.pathname === '/cel' || url.pathname === '/cel/')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
        return res.end(paginaCelular());
      }
      const m = url.pathname.match(/^\/cel\/api\/([a-zA-Z]+)$/);
      if (req.method !== 'POST' || !m) return json(res, 404, { error: 'No encontrado' });
      // Las fotos (hojas de respuesta, trabajos) llegan ya reducidas por el celular: se aceptan hasta 6 MB
      const r = await pedirAInterfaz(m[1], await leerCuerpo(req, m[1] === 'foto' ? 6000000 : m[1] === 'evidencia' ? 300000 : 100000), req.socket.remoteAddress || '');
      return json(res, r.codigo, r.datos);
    }
    if (!sesion) return json(res, 503, { error: 'No hay ninguna prueba abierta en este momento.' });
    if (url.pathname === '/api/info') {
      if ((url.searchParams.get('c') || '').toUpperCase() !== sesion.codigo) return json(res, 404, { error: 'Código incorrecto. Revisa el código que aparece en el tablero.' });
      return json(res, 200, { titulo: sesion.prueba.titulo, grupo: sesion.grupo, abierta: sesion.abierta, requierePin: sesion.requierePin,
        anonima: sesion.anonima, alumnos: sesion.anonima ? [] : sesion.alumnos.map((a) => ({ id: a.id, nombre: a.nombre, entregado: !!sesion.estados[a.id]?.entregado })) });
    }
    if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado' });
    const b = await leerCuerpo(req);
    if (url.pathname === '/api/ingresar') {
      if (String(b.c || '').toUpperCase() !== sesion.codigo) return json(res, 404, { error: 'Código incorrecto.' });
      if (!sesion.abierta) return json(res, 403, { error: 'La prueba está cerrada.' });
      // Una encuesta anónima reserva un cupo aleatorio sin pedir la identidad.
      const previo = b.reanudar && porToken(b.reanudar);
      if (b.reanudar && !previo) return json(res,401,{error:'Vuelve a ingresar.'});
      const al = sesion.anonima
        ? (previo ? sesion.alumnos.find(a=>a.id===previo[0]) : sesion.alumnos.find(a=>!sesion.estados[a.id]))
        : sesion.alumnos.find((a) => a.id === b.alumnoId);
      if (sesion.anonima && !al) return json(res,403,{error:'Ya se ocuparon los cupos de la encuesta.'});
      if (sesion.pausa && !previo) return json(res,403,{error:'Sesión en pausa. Intenta de nuevo en unos segundos.'});
      if (!al) return json(res, 404, { error: 'Elige tu nombre de la lista.' });
      const intentos = (sesion.intentos[al.id] ||= { n: 0, hasta: 0 });
      if (intentos.hasta > Date.now()) return json(res, 429, { error: 'Demasiados intentos. Espera un minuto o pide ayuda al docente.' });
      if (sesion.requierePin && previo?.[0] !== al.id && String(b.pin || '').trim() !== String(al.pin)) {
        if (++intentos.n >= 5) { intentos.hasta = Date.now() + 60000; intentos.n = 0; }
        return json(res, 401, { error: 'PIN incorrecto.' });
      }
      intentos.n = 0;
      let e = sesion.estados[al.id];
      if (e?.entregado) return json(res, 409, { error: 'Ya entregaste esta prueba.' });
      if (!e) e = sesion.estados[al.id] = { token: crypto.randomBytes(16).toString('hex'), respuestas: {}, salidas: 0, inicio: Date.now(), ...ordenPara(al.id) };
      else if (!previo || previo[0]!==al.id) e.token = crypto.randomBytes(16).toString('hex'); // otro celular: el anterior deja de funcionar
      e.ultimo = Date.now(); e.fuera = false; e.confirmado = null;
      avisar('ingreso', al.id);
      if (sesion.interactiva) {
        const preguntas = sesion.vivo ? [sesion.prueba.preguntas[sesion.paso]] : sesion.prueba.preguntas;
        return json(res, 200, { token:e.token, nombre:al.nombre, titulo:sesion.prueba.titulo, instrucciones:sesion.prueba.instrucciones,
          interactiva:true, reanudada:previo?.[0]===al.id, pausa:sesion.pausa, par:al.par, preguntas, respuestas:e.respuestas, fin:sesion.fin, ahora:Date.now(), ...estadoInteractivo() });
      }
      const mostradas = Object.fromEntries(Object.entries(e.respuestas).map(([qid, v]) => [qid, sesion.prueba.preguntas.find((q) => q.id === qid)?.tipo === 'abierta' ? v : aMostrada(e, qid, v)]));
      return json(res, 200, { token: e.token, reanudada:previo?.[0]===al.id, pausa:sesion.pausa, nombre: al.nombre, titulo: sesion.prueba.titulo, instrucciones: sesion.prueba.instrucciones, preguntas: preguntasPara(e), respuestas: mostradas, fin: sesion.fin, ahora: Date.now() });
    }
    const par = porToken(b.token);
    if (!par) return json(res, 401, { error: 'Tu sesión terminó. Vuelve a ingresar con tu nombre y PIN.' });
    const [alumnoId, e] = par;
    e.ultimo = Date.now();
    if (url.pathname === '/api/confirmar') {
      if (!sesion.pausa || sesion.pausa !== b.pausa) return json(res,409,{error:'Terminó la pausa.'});
      e.confirmado = b.pausa;
      return json(res,200,{ok:true});
    }
    if (url.pathname === '/api/estado') return json(res, 200, { pausa:sesion.pausa, ...estadoInteractivo(b.paso), cierreDocente:!!e.cierreDocente, abierta: sesion.abierta && !cerradaPorTiempo(), fin: sesion.fin, ahora: Date.now(), entregado: !!e.entregado });
    if (url.pathname === '/api/evento') {
      if (b.tipo === 'salio' && !e.fuera) { e.salidas++; e.fuera = true; }
      if (b.tipo === 'volvio') e.fuera = false;
      avisar(b.tipo, alumnoId);
      return json(res, 200, { ok: true });
    }
    if (e.entregado) return json(res, 409, { error: 'Ya entregaste esta prueba.' });
    if (url.pathname === '/api/responder') {
      if (!sesion.abierta || cerradaPorTiempo()) return json(res, 403, { error: 'La prueba está cerrada.' });
      const q = sesion.prueba.preguntas.find((x) => x.id === b.qid);
      if (!q) return json(res, 404, { error: 'Pregunta no encontrada' });
      if (sesion.pausa && e.confirmado === sesion.pausa) return json(res,409,{error:'Sesión en pausa.'});
      if (sesion.interactiva) {
        const ruta = recorridoActividad(sesion.prueba.preguntas, e.respuestas);
        if (!ruta.includes(q) || (sesion.vivo && q !== sesion.prueba.preguntas[sesion.paso])) {
          return json(res, 409, { error: 'Esta pregunta ya no está activa.' });
        }
        if (!valorActividadValido(q,b.valor)) return json(res, 400, { error: 'Revisa el formato de la respuesta.' });
        if (b.valor === '') delete e.respuestas[q.id]; else e.respuestas[q.id] = b.valor;
        if (q.tipo === 'decision') {
          const visibles = new Set(recorridoActividad(sesion.prueba.preguntas,e.respuestas).map(x => x.id));
          for (const k of Object.keys(e.respuestas)) if (!visibles.has(k)) delete e.respuestas[k];
        }
        avisar('respuesta', alumnoId);
        return json(res, 200, { ok: true });
      }
      const v = q.tipo === 'abierta' ? String(b.valor || '').slice(0, 3000) : aOriginal(e, q.id, String(b.valor || ''));
      if (v) e.respuestas[q.id] = v; else delete e.respuestas[q.id];
      avisar('respuesta', alumnoId);
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/entregar') {
      if (sesion.vivo && sesion.abierta && !cerradaPorTiempo() && sesion.paso < sesion.prueba.preguntas.length - 1)
        return json(res, 409, { error:'Espera a que termine la actividad.' });
      e.entregado = Date.now();
      avisar('entrego', alumnoId);
      let resultado = null;
      if (sesion.mostrarNota) {
        const cerradas = sesion.prueba.preguntas.filter((q) => q.tipo !== 'abierta');
        const correctas = cerradas.filter((q) => e.respuestas[q.id] && e.respuestas[q.id] === sesion.clave[q.id]).length;
        resultado = { correctas, total: cerradas.length, abiertas: sesion.prueba.preguntas.length - cerradas.length };
      }
      return json(res, 200, { ok: true, resultado });
    }
    return json(res, 404, { error: 'No encontrado' });
  } catch (err) {
    return json(res, 400, { error: 'Solicitud no válida' });
  }
}

let apertura = null;
async function iniciarServidor() {
  if (servidor) return puerto;
  if (!apertura) apertura = escucharEnRed().finally(() => { apertura = null; });
  return apertura;
}
async function escucharEnRed() {
  for (const p of [8765, 8766, 8767, 8768, 8780, 8790, 0]) {
    try {
      await new Promise((ok, mal) => {
        const s = http.createServer(atender);
        s.once('error', mal);
        s.listen(p, '0.0.0.0', () => { servidor = s; puerto = s.address().port; ok(); });
      });
      return puerto;
    } catch (e) { /* puerto ocupado: probar otro */ }
  }
  throw new Error('No se pudo abrir el servidor local.');
}
function cerrarServidor() { if (servidor) { servidor.close(); servidor.closeAllConnections?.(); servidor = null; } }
// Termina la prueba por QR; el servidor sigue si el celular del docente lo está usando
function detener() {
  if (bloqueo != null) { try { powerSaveBlocker.stop(bloqueo); } catch (e) { /* */ } bloqueo = null; }
  sesion = null;
  if (!celularActivo) cerrarServidor();
}
function detenerTodo() { celularActivo = false; detener(); cerrarServidor(); }
async function infoConexion(ruta) {
  const ips = ipsLocales();
  const urls = ips.map((x) => `http://${x.ip}:${puerto}${ruta}`);
  const codigosQR = await Promise.all(urls.map(url => QRCode.toString(url, { type:'svg', margin:4, errorCorrectionLevel:'M' })));
  return { puerto, ips, urls, codigosQR, qr:codigosQR[0] || '' };
}

function iniciarAplicacionMovil(v) {
  ventana = v;
  ipcMain.handle('qr:iniciar', async (_e, d) => {
    try {
      await iniciarServidor();
      const codigo = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');
      sesion = {
        codigo, grupo: d.grupo, abierta: true, requierePin: !!d.requierePin, barajar: d.barajar !== false, mostrarNota: !!d.mostrarNota,
        prueba: { titulo: d.prueba.titulo, instrucciones: d.prueba.instrucciones, preguntas: d.prueba.preguntas.map((q) => ({ id: q.id, tipo: q.tipo, contexto: q.contexto, enunciado: q.enunciado, opciones: q.opciones || [] })) },
        clave: Object.fromEntries(d.prueba.preguntas.filter((q) => q.tipo !== 'abierta').map((q) => [q.id, q.correcta])),
        alumnos: d.alumnos, estados: {}, intentos: {}, fin: d.minutos ? Date.now() + d.minutos * 60000 : 0,
      };
      if (d.interactiva) {
        // Solo se reciben los campos públicos que preparó el editor. Las claves permanecen en el equipo docente.
        sesion.interactiva = true;
        sesion.anonima = !!d.anonima;
        if (sesion.anonima) sesion.alumnos=mezclar(sesion.alumnos,Math.random);
        sesion.prueba.preguntas = d.prueba.preguntas;
        sesion.mostrarNota = false;
        sesion.vivo = !!d.vivo;
        sesion.paso = Math.max(0, Math.min(d.paso || 0, d.prueba.preguntas.length - 1));
      }
      // Retomar respuestas que ya estaban guardadas (por ejemplo, si se reinició la app)
      for (const [id, r] of Object.entries(d.previas || {})) {
        sesion.estados[id] = { token: crypto.randomBytes(16).toString('hex'), respuestas: r.respuestas || {}, salidas: r.salidas || 0, entregado: r.entregado || 0, ...ordenPara(id) };
      }
      if (bloqueo == null) bloqueo = powerSaveBlocker.start('prevent-display-sleep');
      return { ok:true, codigo, fin:sesion.fin, ...await infoConexion('/?c=' + codigo) };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('aula:conexion', async (_e, modo) => {
    if (!servidor) return null;
    if (modo === 'docente' && celularActivo) return infoConexion('/cel');
    if (modo === 'prueba' && sesion) return {codigo:sesion.codigo, ...await infoConexion('/?c=' + sesion.codigo)};
    return null;
  });
  ipcMain.handle('qr:previa', (_e, ejemplo) => paginaMovil(ejemplo));
  // Dos fases. Los móviles bloquean la edición, vacían la cola y confirman esta pausa.
  ipcMain.handle('qr:pausa', (_e,codigo,activar) => {
    if (!sesion?.abierta || sesion.codigo !== codigo) return null;
    if (activar && !sesion.pausa) {
      sesion.pausa = crypto.randomUUID();
      sesion.pausadaDesde = Date.now();
    } else if (!activar && sesion.pausa) {
      if (sesion.fin) sesion.fin += Date.now() - sesion.pausadaDesde;
      sesion.pausa = null;
    }
    return {pausa:sesion.pausa,fin:sesion.fin};
  });
  ipcMain.handle('qr:paso', (_e, codigo, paso) => {
    if (!sesion?.vivo || !sesion.abierta || sesion.codigo !== codigo || !Number.isInteger(paso) || !sesion.prueba.preguntas[paso]) return false;
    sesion.paso = paso;
    return true;
  });
  ipcMain.handle('qr:cerrar', () => {
    if (sesion) {
      sesion.abierta = false;
      sesion.pausa = null;
      for (const [id, e] of Object.entries(sesion.estados)) {
        if (e.entregado) continue;
        e.entregado = Date.now();
        e.cierreDocente = true;
        avisar('cierreDocente', id);
      }
      avisar('cerrada');
    }
    return true;
  });
  ipcMain.handle('qr:reabrir', (_e, minutosExtra, protegidos = []) => {
    if (!sesion || sesion.abierta) return null;
    sesion.abierta = true;
    sesion.fin = Date.now() + minutosExtra * 60000;
    let reanudados = 0;
    for (const [id, e] of Object.entries(sesion.estados)) {
      // Nunca reabrir las entregas voluntarias ni las que ya tienen valoración docente.
      if (!e.cierreDocente || protegidos.includes(id)) continue;
      e.entregado = 0;
      e.cierreDocente = false;
      e.confirmado = null;
      reanudados++;
      avisar('reanudado', id);
    }
    avisar('reabierta');
    return { fin: sesion.fin, reanudados };
  });
  ipcMain.handle('qr:detener', () => { detener(); return true; });
  ipcMain.handle('qr:estado', () => (sesion ? { activa: true, pausa:sesion.pausa, codigo: sesion.codigo, abierta: sesion.abierta, fin: sesion.fin, alumnos: sesion.alumnos.map((a) => resumenAlumno(a.id)) } : { activa: false }));
  ipcMain.handle('cel:activar', async (_e, activo) => {
    try {
      if (!activo) { celularActivo = false; if (!sesion) cerrarServidor(); return { ok: true, activo: false }; }
      await iniciarServidor();
      celularActivo = true;
      return { ok: true, activo: true, ...(await infoConexion('/cel')) };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('qr:abrirEnEquipo', (_e, url) => { if (/^http:\/\/[\d.]+:\d+\//.test(url)) shell.openExternal(url); });
}

module.exports = { iniciarAplicacionMovil, detenerAplicacionMovil: detenerTodo };
