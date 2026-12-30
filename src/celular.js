// ================= Celular del docente: una extensión del computador =================
// El celular abre http://<ip-del-computador>:<puerto>/cel en la misma red (WiFi del colegio o punto de acceso del celular).
// servidor-aula.js recibe cada solicitud y la pasa aquí; esta parte valida el permiso del celular y usa las mismas
// funciones del programa (asistencia, notas, gamificación, diario…), así lo que se hace en el celular queda igual que en el PC.

const DURACIONES_CEL = [
  ['1h', '1 hora'], ['jornada', 'Solo hoy (hasta la medianoche)'], ['7d', '7 días'], ['30d', '30 días'],
  ['periodo', 'Hasta que termine el periodo actual'], ['siempre', 'Hasta que yo lo desautorice'],
];
const TIPOS_ANOTACION = { positiva: '🌟 Positiva', academica: '📚 Académica', convivencia: '🕊️ Convivencia', general: '📝 General' };
const CEL = { activo: false, pin: '', pinVence: 0, duracion: '', intentos: {}, fallos: 0, conexion: null, ultimoAviso: 0 };

function configCelular() { return (S.config.celular ||= { duracion: 'jornada', dispositivos: [] }); }
function dispositivosVigentes() { const ahora = new Date().toISOString(); return (configCelular().dispositivos || []).filter((d) => !d.expira || d.expira > ahora); }
function vencimientoCel(duracion) {
  const d = new Date();
  switch (duracion) {
    case '1h': return new Date(Date.now() + 3600000).toISOString();
    case 'jornada': d.setHours(23, 59, 59, 0); return d.toISOString();
    case '7d': return new Date(Date.now() + 7 * 86400000).toISOString();
    case '30d': return new Date(Date.now() + 30 * 86400000).toISOString();
    case 'periodo': { const p = periodoDeFecha(hoyISO()); if (!p?.fin) return new Date(Date.now() + 86400000).toISOString(); const f = deISO(p.fin); f.setHours(23, 59, 59, 0); return f.toISOString(); }
    default: return null;
  }
}
function textoVence(iso) {
  if (!iso) return 'Sin vencimiento';
  const d = new Date(iso);
  return 'Vence ' + d.toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
async function resumenToken(token) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token)));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}
function tokenNuevo() { return Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join(''); }

// ---------- Encender y apagar el servidor ----------
async function activarCelular(activo) {
  const r = await api.celActivar(activo);
  CEL.activo = !!(r.ok && r.activo);
  CEL.conexion = r.ok && r.activo ? r : null;
  if (!r.ok) aviso('No se pudo activar el acceso desde el celular: ' + r.error, 'error');
  return r;
}
// Al abrir el programa: si hay celulares autorizados, el acceso queda disponible solo
function iniciarCelular() {
  if (dispositivosVigentes().length && configCelular().apagado !== true) activarCelular(true);
}
api.alSolicitudCelular(async ({ id, accion, cuerpo, ip }) => {
  let r;
  try { r = await atenderCelular(accion, cuerpo || {}, ip); } catch (e) { console.error(e); r = { codigo: 500, datos: { error: 'Error en el computador: ' + e.message } }; }
  api.responderCelular(id, r.codigo, r.datos);
});

// Compara las subredes en el PC, sin enviar la dirección del teléfono.
function indiceRedCelular(ips, telefono) {
  const numero = direccion => {
    const partes = String(direccion).trim().split('.');
    if (partes.length !== 4 || partes.some(p => !/^\d{1,3}$/.test(p) || +p > 255)) return null;
    return partes.reduce((n,p) => n * 256 + Number(p),0);
  };
  const ip = numero(telefono);
  if (ip === null) return -1;
  let mejor = -1, mayorMascara = 0;
  ips.forEach((red,i) => {
    const propia = numero(red.ip), mascara = numero(red.mascara);
    if (propia !== null && mascara > mayorMascara && (ip & mascara) === (propia & mascara)) {
      mejor = i; mayorMascara = mascara;
    }
  });
  return mejor;
}
function ayudaRedCelular(modo) {
  return `<details><summary>Elegir red con la IP del celular</summary>
    <form onsubmit="event.preventDefault();elegirRedCelular(this,'${modo}')">
      <label>Dirección IPv4 del celular (en los detalles de su WiFi)<input name="telefono" required placeholder="Ej.: 192.168.1.25"></label>
      <button class="btn pequeno">Buscar red coincidente</button>
    </form></details>`;
}
function elegirRedCelular(form,modo) {
  const docente = modo === 'docente';
  const conexion = docente ? CEL.conexion : sesionQR;
  if (!conexion) return;
  const red = indiceRedCelular(conexion.ips,form.elements.telefono.value);
  if (red < 0) return aviso('Ninguna red detectada coincide. Revisa la IPv4 del WiFi del celular y pulsa Actualizar redes en Tiza.', 'error');
  if (docente) mostrarVinculoCelular(red);
  else { sesionQR.red = red; sesionQR.qr = conexion.codigosQR[red]; render(); }
  aviso('QR listo para la red ' + conexion.ips[red].nombre, 'ok');
}

// ---------- Vincular ----------
function dialogoVincularCelular() {
  if (ui.archivo) return aviso('Primero vuelve al año en curso.', 'error');
  const cfg = configCelular();
  abrirModal(`<h2>📱 Vincular el celular del docente</h2>
    <p class="ayuda">Tu celular funcionará como una extensión del computador: asistencia, notas, evidencias, anotaciones, puntos, tu clase de hoy y estudiante al azar. No hay que instalar nada.</p>
    <div class="campo"><label>¿Cuánto tiempo queda autorizado el celular?</label><select id="cel-duracion">${DURACIONES_CEL.map(([k, t]) => `<option value="${k}" ${cfg.duracion === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="generarVinculo()">Continuar</button></div>`);
}
async function generarVinculo() {
  const duracion = document.getElementById('cel-duracion').value;
  configCelular().duracion = duracion; configCelular().apagado = false; guardar();
  const r = await activarCelular(true);
  if (!r.ok) return;
  CEL.pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
  CEL.pinVence = Date.now() + 10 * 60000; CEL.duracion = duracion; CEL.fallos = 0; CEL.intentos = {};
  mostrarVinculoCelular(0);
}
async function actualizarRedCelular(red) {
  const anterior = CEL.conexion;
  const r = await api.conexionAula('docente');
  if (!r || CEL.conexion !== anterior || !document.querySelector('.cel-qr')) return;
  CEL.conexion = r;
  mostrarVinculoCelular(Math.max(0,r.urls.indexOf(anterior.urls[red])));
}
function mostrarVinculoCelular(red) {
  const r = CEL.conexion, duracion = CEL.duracion;
  abrirModal(`<h2>📱 Vincular el celular</h2>
    <div class="rejilla r2" style="align-items:center">
      <div class="cel-qr" style="text-align:center">${r.codigosQR[red] || '<p class="ayuda">No se encontró una red. Conecta el computador a la WiFi o al punto de acceso del celular.</p>'}</div>
      <div><p><b>1.</b> Conecta el celular a la <b>misma red</b> que este computador.</p>
        <p><b>2.</b> Escanea el código con la cámara o abre:<br><code style="user-select:all">${esc(r.urls[red] || '—')}</code></p>
        ${r.urls.length > 1 ? `<label>Red para el QR<select onchange="mostrarVinculoCelular(+this.value)">${r.ips.map((x,i) => `<option value="${i}" ${red === i ? 'selected' : ''}>${esc(x.nombre)} · ${esc(x.ip)}</option>`).join('')}</select></label>` : ''}
        <button class="btn pequeno" onclick="actualizarRedCelular(${red})">Actualizar redes</button>
        ${r.urls.length > 1 ? ayudaRedCelular('docente') : ''}
        <p><b>3.</b> Escribe este PIN:</p><div class="cel-pin">${CEL.pin}</div>
        <p class="ayuda">El PIN sirve una sola vez durante 10 minutos. Autorización: <b>${esc(DURACIONES_CEL.find(([k]) => k === duracion)[1].toLowerCase())}</b>.</p></div>
    </div>
    <div class="alerta info" style="font-size:13px">Si el celular no carga la página: la red del colegio puede impedir que los equipos se vean entre sí. Activa el <b>punto de acceso</b> del celular y conecta el computador a él. La primera vez, Windows puede preguntar si permite el acceso a la red: acepta en <b>redes privadas</b>.</div>
    <div class="botones"><button class="btn" onclick="CEL.pin='';cerrarModal()">Cerrar</button></div>`, { ancho: true });
}

// ---------- Atender solicitudes ----------
const celOk = (datos = { ok: true }) => ({ codigo: 200, datos });
const celFalla = (codigo, error, extra = {}) => ({ codigo, datos: { error, ...extra } });

async function atenderCelular(accion, b, ip) {
  if (typeof S === 'undefined' || !S) return celFalla(423, 'El programa está bloqueado o cargando en el computador. Ábrelo para continuar.');
  if (cambioAnioEnCurso) return celFalla(409, 'Cambio de año en curso. Reintenta después.');
  if (accion === 'vincular') return vincularCelular(b, ip);
  const h = await resumenToken(b.token || '');
  if (!S || cambioAnioEnCurso) return celFalla(409, 'Cambio de año en curso.');
  const actual = estadoActual();
  const cfg = conAnioActual(() => configCelular());
  const disp = (cfg.dispositivos || []).find((d) => d.hash === h);
  if (!disp) return celFalla(401, 'Este celular no está autorizado. Vincúlalo de nuevo desde el computador.', { revincular: true });
  if (disp.expira && disp.expira < new Date().toISOString()) return celFalla(401, 'La autorización de este celular venció. Vincúlalo de nuevo desde el computador.', { revincular: true });
  if (!disp.ultimo || Date.now() - Date.parse(disp.ultimo) > 10 * 60000) { disp.ultimo = new Date().toISOString(); conAnioActual(() => guardar()); }
  const fn = Object.hasOwn(ACCIONES_CEL, accion) ? ACCIONES_CEL[accion] : null;
  if (!fn) return celFalla(404, 'Acción desconocida');
  if (!['inicio','desvincular'].includes(accion) && (b.contextoAnio !== actual.config.identidadAnio || +b.anio !== +actual.config.anio))
    return celFalla(409, 'La solicitud pertenece a otro año lectivo o a una sesión antigua. Abre Inicio y revisa los pendientes.', { otroAnio:true });
  if (['nota','rubrica','entrega'].includes(accion) && periodoCerradoDocente(periodoActividadDocente(b.actividadId,actual),actual)) return celFalla(409,'El periodo de esta actividad está cerrado. Reábrelo desde Tiza.',{conflicto:true});
  if (['puntos','anotacion','pendiente','evidencia'].includes(accion) && !b.operacionId)
    return celFalla(409, 'Recarga la página del celular para enviar los pendientes sin duplicarlos.');
  if (accion === 'foto') return ui.archivo ? celFalla(409, 'En el computador se está consultando un año anterior: vuelve al año en curso.') : fn(b, disp);
  return conAnioActual(() => fn(b, disp));
}

function vincularCelular(b, ip) {
  const int = (CEL.intentos[ip] ||= { n: 0, hasta: 0 });
  if (int.hasta > Date.now()) return celFalla(429, 'Demasiados intentos. Espera un minuto.');
  if (!CEL.pin || Date.now() > CEL.pinVence) return celFalla(403, 'No hay un PIN vigente. En el computador pulsa "Vincular un celular" para obtener uno nuevo.');
  if (String(b.pin || '').trim() !== CEL.pin) {
    if (++int.n >= 5) { int.hasta = Date.now() + 60000; int.n = 0; }
    if (++CEL.fallos >= 20) CEL.pin = ''; // demasiados intentos en total: el PIN deja de servir
    return celFalla(401, 'PIN incorrecto.');
  }
  CEL.pin = '';
  const token = tokenNuevo();
  return resumenToken(token).then((hash) => conAnioActual(() => {
    const disp = { id: uid(), nombre: String(b.nombre || 'Mi celular').slice(0, 40), hash, creado: new Date().toISOString(), expira: vencimientoCel(CEL.duracion || configCelular().duracion), ultimo: new Date().toISOString() };
    (configCelular().dispositivos ||= []).push(disp);
    guardar();
    if (!document.getElementById('modal-fondo').classList.contains('oculto') && document.querySelector('.cel-pin')) cerrarModal();
    aviso(`📱 Celular "${disp.nombre}" vinculado`, 'ok');
    if (ui.vista === 'configuracion') render();
    return celOk({ token, nombre: disp.nombre, expira: disp.expira });
  }));
}

// Repinta la vista del PC si lo que cambió desde el celular se está mostrando (sin interrumpir si el docente escribe)
function refrescarPorCelular(vistas) {
  const escribiendo = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  const modal = !document.getElementById('modal-fondo').classList.contains('oculto');
  if (!ui.archivo && !escribiendo && !modal && vistas.includes(ui.vista)) render();
  if (Date.now() - CEL.ultimoAviso > 8000) { CEL.ultimoAviso = Date.now(); marcarGuardado('📱 Cambios desde el celular'); }
}
function grupoValido(id) { return porId(S.grupos, id); }
function alumnoDeGrupo(grupoId, alumnoId) { const a = porId(S.alumnos, alumnoId); return a && a.grupoId === grupoId ? a : null; }
function actividadPorId(id) {
  for (const pl of S.planillas) for (const cr of pl.criterios) for (const a of cr.actividades) if (a.id === id) return { pl, cr, a };
  return null;
}

// Las respuestas que se perdieron en la red se pueden reintentar sin repetir la edición.
const operacionesNotaMovil = new Map();
// La respuesta y el cambio entran en el mismo guardado del año. Dos pulsaciones
// voluntarias, aunque lleven el mismo texto, tienen identificadores distintos.
function aplicarEnvioCelular(accion, cuerpo, dispositivo, aplicar) {
  // El cliente guarda el ID antes del primer envío. Los llamadores locales
  // pueden conservar el propio objeto para reintentar una acción en memoria.
  if (cuerpo.operacionId == null) cuerpo.operacionId = uid();
  const id = cuerpo.operacionId;
  if (typeof id !== 'string' || !ID_SEGURO.test(id)) return celFalla(400,'Identificador de operación no válido.');
  const clave = JSON.stringify([S.config.identidadAnio,dispositivo?.id,accion,id]);
  const anteriores = S.operacionesCelular || {};
  if (Object.hasOwn(anteriores, clave)) return celOk(anteriores[clave]);
  const r = aplicar();
  if (r.codigo === 200) {
    anteriores[clave] = r.datos;
    S.operacionesCelular = anteriores;
    guardar();
  }
  return r;
}
function conflictoEstadoMovil(actual, alumnoId, actividad) {
  return celFalla(409, 'El registro cambió en el computador. Revisa los pendientes en Inicio.', {
    conflicto:true, actual, alumno:nombreAlumno(porId(S.alumnos,alumnoId)), actividad
  });
}
const ACCIONES_CEL = {
  inicio(b, disp) {
    const hoy = hoyISO();
    const ahora = new Date().toTimeString().slice(0, 5);
    const per = periodoDeFecha(hoy);
    return celOk({
      anio:S.config.anio, contextoAnio:S.config.identidadAnio, docente: S.config.docente || '', institucion: S.config.institucion || '', fecha: hoy, fechaTexto: fechaLarga(hoy), periodo: per?.nombre || '',
      dispositivo: { id:disp.id, nombre: disp.nombre, expira: disp.expira, vence: textoVence(disp.expira) },
      clases: clasesDelDia(hoy).map(({ b: bl, c }) => {
        const plan = planDeClase(c.grupoId, c.areaId, hoy);
        return { inicio: bl.inicio, fin: bl.fin, grupoId: c.grupoId, areaId: c.areaId, grupo: nombreGrupoId(c.grupoId), area: nombreArea(c.areaId),
          actual: ahora >= bl.inicio && ahora < bl.fin, plan: plan ? plan.titulo || 'Planeación sin título' : '',
          asistencia: Object.keys(S.asistencia[`${c.grupoId}|${c.areaId}`]?.[hoy] || {}).length };
      }),
      grupos: [...S.grupos].sort(ordenGrupos).map((g) => ({ id: g.id, nombre: nombreGrupo(g), areas: areasDeGrupo(g.id).map((a) => ({ id: a.id, nombre: a.nombre })) })),
      motivos: motivosPuntos().map((m, i) => ({ i, ico: m.ico, t: m.t, p: m.p })),
      tipos: TIPOS_ANOTACION,
      escala: { min: +S.config.escalaMin, max: +S.config.escalaMax, aprobacion: +S.config.notaAprobacion },
      pendientes: (S.pendientes || []).filter((p) => !p.hecho).map((p) => ({ id: p.id, texto: p.texto, fecha: p.fecha || '' })),
      frases: (typeof frases === 'function' ? frases() : []).map((f) => ({ atajo: f.atajo, texto: f.texto })),
    });
  },
  jornada({fecha},disp) {
    if(!fechaActivaDocente(fecha))return celFalla(400,'Selecciona un día del año activo.');
    const hasta=Math.min(Date.now()+7*86400000,disp.expira?Date.parse(disp.expira):Infinity);
    if(!Number.isFinite(hasta)||deISO(fecha).getTime()>=hasta)return celFalla(400,'La autorización debe cubrir el día seleccionado. Revisa la duración al vincular el celular.');
    const clases=[];
    for(const {b,c} of clasesDelDia(fecha)){
      if(!porId(areasDeGrupo(c.grupoId),c.areaId))continue;
      const {grupoId,areaId}=c;
      const r=ACCIONES_CEL.clase({grupoId,areaId,fecha});
      if(r.codigo!==200)continue;
      const {grupo,area,periodo,periodoId,periodoCerrado,alumnos,asistencia,sesion,actividades,competencias}=r.datos;
      const lista=alumnos.map(a=>({id:a.id,nombre:a.nombre,corto:a.corto}));
      clases.push({grupoId,areaId,inicio:b.inicio,fin:b.fin,datos:{grupo,area,periodo,periodoId,periodoCerrado,alumnos:lista,
        asistencia:Object.fromEntries(lista.filter(a=>asistencia[a.id]).map(a=>[a.id,asistencia[a.id]])),sesion,
        actividades:actividades.map(({id,nombre})=>({id,nombre})),competencias:competencias.map(({id,nombre})=>({id,nombre}))}});
    }
    return celOk({hasta,clases,info:{fecha,fechaTexto:fechaLarga(fecha),anio:S.config.anio,contextoAnio:S.config.identidadAnio,
      tipos:TIPOS_ANOTACION,frases:[],dispositivo:{id:disp.id}}});
  },
  proyeccion({grupoId,areaId,fecha,paso}){
    if(![0,1,-1].includes(paso))return celFalla(400,'Acción no disponible.');
    if(!ui.archivo && aula.pestana==='proyector'&&document.getElementById('aula')&&!document.getElementById('aula').classList.contains('oculto')){
      const actual=porId(aula.proy.tipo==='plan'?S.planeaciones:S.pruebas,aula.proy.id);
      if(actual&&actual.grupoId===grupoId&&actual.areaId===areaId&&diapositivasProyector().length){
        if(paso)moverDiapositiva(paso);
        return celOk({actual:aula.proy.i+1,total:diapositivasProyector().length});
      }
    }
    const p=window._proy;
    if(ui.archivo||!p||!document.getElementById('proyeccion')||p.grupoId!==grupoId||p.areaId!==areaId||
      p.fecha!==fecha||p.anioId!==S.config.identidadAnio)return celFalla(404,'Abre Mi clase ahora y proyecta esta clase en el computador.');
    if(paso)moverProyeccion(paso);
    return celOk({actual:p.i+1,total:p.d.length});
  },
  clase({ grupoId, areaId, fecha }) {
    const g = grupoValido(grupoId);
    if (!g) return celFalla(404, 'El grupo ya no existe.');
    fecha = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : hoyISO();
    const jg = S.gamificacion?.[grupoId];
    const per = periodoDeFecha(fecha);
    const pl = per && areaId ? buscarPlanilla(grupoId, areaId, per.id) : null;
    const plan = areaId ? planDeClase(grupoId, areaId, fecha) : null;
    const ses = plan?.sesiones.find((s) => s.fecha === fecha);
    return celOk({
      grupo: nombreGrupo(g), area: areaId ? nombreArea(areaId) : '', fecha, fechaTexto: fechaLarga(fecha), periodo: per?.nombre || '', periodoId:per?.id||'', periodoCerrado:periodoCerradoDocente(per?.id),
      alumnos: alumnosDe(grupoId).map((a) => ({ id: a.id, nombre: nombreAlumno(a), corto: `${primerNombre(a)} ${String(a.apellidos || '').split(/\s+/)[0] || ''}`.trim(), piar: !!a.piar, puntos: jg ? puntosAlumno(jg, a.id) : 0 })),
      asistencia: areaId ? S.asistencia[`${grupoId}|${areaId}`]?.[fecha] || {} : {},
      actividades: pl ? pl.criterios.flatMap((cr) => cr.actividades.map((a) => ({ id: a.id, nombre: a.nombre, componente: cr.nombre, fecha: a.fecha || '', rubrica: !!a.rubricaId }))) : [],
      entregas: pl ? Object.fromEntries(pl.criterios.flatMap((cr) => cr.actividades.map((a) => [a.id, S.entregas?.[a.id] || {}]))) : {},
      fechasEntregas: pl ? Object.fromEntries(pl.criterios.flatMap((cr) => cr.actividades.map((a) => [a.id, S.fechasEntregas?.[a.id] || {}]))) : {},
      pruebas: (S.pruebas || []).filter((p) => p.grupoId === grupoId && preguntasCerradas(p).length).map((p) => ({ id: p.id, titulo: p.titulo || 'Prueba', n: preguntasCerradas(p).length })),
      diario: diarioMovilDocente(grupoId,areaId,fecha),
      competencias: (S.competenciasDocente||[]).filter(c=>c.grupoId===grupoId&&c.areaId===areaId&&c.periodoId===per?.id).map(c=>({id:c.id,nombre:c.nombre,resultado:resumenCompetenciaDocente(c)})),
      sesion: plan ? { titulo: plan.titulo || '', sesion: ses?.titulo || '', objetivo: plan.objetivo || '', pregunta: plan.pregunta || '',
        momentos: ses ? MOMENTOS.map((m) => ({ t: m.t, texto: ses[m.k] || '', med: ses[m.k + 'Med'] || '' })).filter((m) => m.texto || m.med) : [] } : null,
    });
  },
  asistencia({ grupoId, areaId, fecha, alumnoId, estado, estadoAnterior }) {
    if (!grupoValido(grupoId) || !porId(S.areas, areaId)) return celFalla(404, 'Grupo o área no válidos.');
    if (!alumnoDeGrupo(grupoId, alumnoId)) return celFalla(404, 'Estudiante no válido.');
    if (estado && !ESTADOS_ASIS[estado]) return celFalla(400, 'Estado no válido.');
    fecha = fecha || hoyISO();
    const actual = S.asistencia[grupoId + '|' + areaId]?.[fecha]?.[alumnoId] || '';
    if (actual === estado) return celOk();
    if (actual !== (estadoAnterior ?? '')) return conflictoEstadoMovil(actual, alumnoId, 'Asistencia · ' + nombreArea(areaId) + ' · ' + fecha);
    cambiarAsistencia({grupoId, areaId, fecha}, dia => {
      if (estado) dia[alumnoId] = estado; else delete dia[alumnoId];
    }, false);
    refrescarPorCelular(['asistencia', 'inicio', 'seguimiento', 'miClase']);
    return celOk();
  },
  todosPresentes({ grupoId, areaId, fecha }) {
    if (!grupoValido(grupoId) || !porId(S.areas, areaId)) return celFalla(404, 'Grupo o área no válidos.');
    const dia = completarAsistencia({grupoId, areaId, fecha: fecha || hoyISO()}, false);
    refrescarPorCelular(['asistencia', 'inicio', 'seguimiento', 'miClase']);
    return celOk({ asistencia: dia });
  },
  notas({ actividadId }) {
    const x = actividadPorId(actividadId);
    if (!x) return celFalla(404, 'La actividad ya no existe.');
    const r = porId(S.rubricas, x.a.rubricaId);
    const instrumento = r ? { id:r.id, nombre:r.nombre, tipo:tipoInstrumento(r), criterios:r.criterios, niveles:r.niveles, descriptores:r.descriptores, firma:JSON.stringify([r.id,r.tipo,r.nombre,r.criterios,r.niveles,r.descriptores]) } : null;
    const selecciones = r ? Object.fromEntries(Object.entries(S.notasRubrica[actividadId] || {}).map(([al,sel]) => [al,Object.fromEntries(r.criterios.filter(c => Number.isInteger(sel[c.id])).map(c => [c.id,sel[c.id]]))])) : {};
    return celOk({ notas: S.notas[actividadId] || {}, instrumento, selecciones, actividad: { nombre: x.a.nombre, componente: x.cr.nombre, rubrica: !!x.a.rubricaId } });
  },
  nota({ actividadId, alumnoId, valor, notaAnterior, operacionId }, disp) {
    const x = actividadPorId(actividadId);
    if (!x) return celFalla(404, 'La actividad ya no existe.');
    if (periodoCerradoDocente(x.pl.periodoId)) return celFalla(409, 'El periodo está cerrado.', {conflicto:true});
    if (x.a.rubricaId) return celFalla(400, 'Esta actividad requiere valorar con su instrumento.');
    const al = alumnoDeGrupo(x.pl.grupoId, alumnoId);
    if (!al || al.activo === false) return celFalla(404, 'Estudiante no válido.');
    const txt = String(valor ?? '').replace(',', '.').trim();
    const propuesta = txt === '' ? null : Number(txt);
    if (propuesta !== null && (!Number.isFinite(propuesta) || propuesta < +S.config.escalaMin || propuesta > +S.config.escalaMax))
      return celFalla(400, `La nota debe estar entre ${S.config.escalaMin} y ${S.config.escalaMax}.`);
    if (operacionId != null && (typeof operacionId !== 'string' || !ID_SEGURO.test(operacionId)))
      return celFalla(400, 'Identificador de operación no válido.');
    const actual = nota(actividadId, alumnoId);
    const clave = operacionId && JSON.stringify([S.config.identidadAnio,disp?.id,actividadId,alumnoId,operacionId]);
    const conflicto = () => celFalla(409, 'La nota cambió en el computador. Revisa las dos notas en Inicio → Revisar pendientes.', {
      conflicto:true, actual, alumno:nombreAlumno(al), actividad:x.a.nombre
    });
    if (clave && operacionesNotaMovil.has(clave))
      return operacionesNotaMovil.get(clave) === propuesta && actual === propuesta ? celOk() : conflicto();
    // Las páginas antiguas sin una lectura previa solo pueden llenar una casilla vacía.
    if (actual !== propuesta && (notaAnterior === undefined ? actual !== null : notaAnterior !== actual)) return conflicto();
    if (actual !== propuesta) {
      origenNotas('celular');
      registrarNota(actividadId, alumnoId, propuesta);
      guardar();
      refrescarPorCelular(['calificaciones', 'seguimiento']);
    }
    if (clave) {
      operacionesNotaMovil.set(clave,propuesta);
      if (operacionesNotaMovil.size > 4096) operacionesNotaMovil.delete(operacionesNotaMovil.keys().next().value);
    }
    return celOk();
  },
  rubrica({actividadId, alumnoId, seleccion, firma, notaAnterior, seleccionAnterior}) {
    const x = actividadPorId(actividadId), r = x && porId(S.rubricas,x.a.rubricaId);
    if (!r || !alumnoDeGrupo(x.pl.grupoId,alumnoId)) return celFalla(404,'Instrumento o estudiante no disponible.');
    if(periodoCerradoDocente(x.pl.periodoId))return celFalla(409,'El periodo está cerrado.',{conflicto:true});
    if (r.predeterminado && requiereAdaptarEscala(r)) return celFalla(409, 'Adapta la escala del instrumento en el computador.', {conflicto:true});
    if (firma !== JSON.stringify([r.id,r.tipo,r.nombre,r.criterios,r.niveles,r.descriptores])) return celFalla(409,'El instrumento cambió. Vuelve a abrir las notas.',{conflicto:true});
    const actual = S.notasRubrica[actividadId]?.[alumnoId] || {};
    const previo = Object.fromEntries(r.criterios.filter(c => Number.isInteger(actual[c.id])).map(c => [c.id,actual[c.id]]));
    if (nota(actividadId,alumnoId) !== notaAnterior || JSON.stringify(previo) !== JSON.stringify(seleccionAnterior || {})) return celFalla(409,'La valoración cambió en el computador. Revisa antes de calificar.',{conflicto:true});
    if (!seleccion || typeof seleccion !== 'object' || r.criterios.some(c => !Number.isInteger(seleccion[c.id]) || seleccion[c.id]<0 || seleccion[c.id]>=(tipoInstrumento(r)==='cotejo' ? 2 : r.niveles.length))) return celFalla(400,'Completa todos los criterios.');
    const sel = Object.fromEntries(r.criterios.map(c => [c.id,seleccion[c.id]])), n = notaDesdeRubrica(r,sel);
    if (n == null || !nivelesEnEscala(r)) return celFalla(400,'Instrumento no válido para la escala.');
    origenNotas('celular'); registrarValoracion(actividadId,alumnoId,r,sel,redondear(n));
    guardar(); refrescarPorCelular(['calificaciones','seguimiento']); return celOk({nota:redondear(n)});
  },
  diario({grupoId,areaId,fecha,logrado,pendiente,novedades,clima,base,operacionId}) {
    if(!grupoValido(grupoId)||!porId(areasDeGrupo(grupoId),areaId)||!fechaActivaDocente(fecha))return celFalla(400,'Selecciona una clase del año activo.');
    if(typeof operacionId!=='string'||!ID_SEGURO.test(operacionId))return celFalla(400,'Identificador de operación no válido.');
    let d=entradaDiario(grupoId,areaId,fecha);
    if(d?.ultimaOperacionMovil===operacionId)return celOk({diario:diarioMovilDocente(grupoId,areaId,fecha)});
    const anterior=diarioMovilDocente(grupoId,areaId,fecha);
    if(base!==anterior.firma)return celFalla(409,'El diario cambió en el computador. Actualiza y revisa antes de guardar.',{conflicto:true});
    const datos={logrado:String(logrado||'').trim().slice(0,3000),pendiente:String(pendiente||'').trim().slice(0,3000),novedades:String(novedades||'').trim().slice(0,3000),clima:Object.hasOwn(CLIMA_DIARIO,clima)?clima:''};
    if(!Object.values(datos).some(Boolean))return celFalla(400,'Registra al menos una observación.');
    if(!d){d={id:uid(),creado:new Date().toISOString(),grupoId,areaId,fecha};S.diario.push(d);}
    Object.assign(d,datos,{ultimaOperacionMovil:operacionId});const p=planDeClase(grupoId,areaId,fecha);if(p)d.planeacionId=p.id;
    guardar();refrescarPorCelular(['diario','inicio','miClase']);return celOk({diario:diarioMovilDocente(grupoId,areaId,fecha)});
  },
  progreso({grupoId,areaId,alumnoId,periodoId}) {
    if(!alumnoDeGrupo(grupoId,alumnoId)||!porId(areasDeGrupo(grupoId),areaId)||!porId(S.config.periodos,periodoId))return celFalla(404,'Estudiante, área o periodo no disponible.');
    const pl=buscarPlanilla(grupoId,areaId,periodoId),per=porId(S.config.periodos,periodoId);
    const evidencias=registrosRuta({grupoId,areaId,periodoId},alumnoId);
    return celOk({cantidadEvidencias:evidencias.length,ultimoPaso:evidencias[0]?.siguiente||'',nota:pl?notaFinal(pl,alumnoId):null,asistencia:asistenciaAlumno(alumnoId,grupoId,per),competencias:(S.competenciasDocente||[]).filter(c=>c.grupoId===grupoId&&c.areaId===areaId&&c.periodoId===periodoId).map(c=>({nombre:c.nombre,...resultadoCompetenciaDocente(c,alumnoId)}))});
  },
  evidencia(cuerpo, dispositivo) {
    return aplicarEnvioCelular('evidencia',cuerpo,dispositivo,()=>{
      const error=registrarEvidenciaRuta(cuerpo,'celular');
      if(error) return celFalla(409,error,{conflicto:true});
      refrescarPorCelular(['seguimiento','calificaciones']);
      return celOk();
    });
  },
  anotacion(cuerpo, dispositivo) {
    return aplicarEnvioCelular('anotacion', cuerpo, dispositivo, () => {
      let { grupoId, areaId, alumnoId, tipo, texto } = cuerpo;
      texto = String(texto || '').trim().slice(0, 2000);
      if (!texto) return celFalla(400, 'Escribe la anotación.');
      if (!grupoValido(grupoId)) return celFalla(404, 'Grupo no válido.');
      const fecha = cuerpo.fecha || hoyISO();
      if(cuerpo.fecha && !fechaActivaDocente(fecha))return celFalla(400,'Fecha de la anotación no válida.');
      if (alumnoId) {
        if (!alumnoDeGrupo(grupoId, alumnoId)) return celFalla(404, 'Estudiante no válido.');
        (S.anotaciones ||= []).push({ id: uid(), alumnoId, grupoId, areaId: areaId || '', fecha, tipo: TIPOS_ANOTACION[tipo] ? tipo : 'general', texto, origen: 'celular', creada: new Date().toISOString() });
      } else {
        // Anotación del grupo: va a las novedades del diario de campo de la clase de hoy
        let d = entradaDiario(grupoId, areaId || '', fecha);
        if (!d) { d = { id: uid(), creado: new Date().toISOString(), grupoId, areaId: areaId || '', fecha, clima: '', logrado: '', pendiente: '', novedades: '' }; S.diario.push(d); }
        d.novedades = [d.novedades, texto].filter(Boolean).join('\n');
      }
      guardar(); refrescarPorCelular(['seguimiento', 'diario', 'inicio']);
      return celOk();
    });
  },
  puntos(cuerpo, dispositivo) {
    return aplicarEnvioCelular('puntos', cuerpo, dispositivo, () => {
      let { grupoId, alumnoId, motivo } = cuerpo;
      if (!alumnoDeGrupo(grupoId, alumnoId)) return celFalla(404, 'Estudiante no válido.');
      const m = motivosPuntos()[+motivo];
      if (!m) return celFalla(400, 'Motivo no válido.');
      darPuntos(grupoId, ['a:' + alumnoId], m.p, m.t);
      refrescarPorCelular(['gamificacion']);
      return celOk({ puntos: puntosAlumno(juego(grupoId), alumnoId) });
    });
  },
  entrega({ actividadId, alumnoId, estado, fecha, estadoAnterior }) {
    const x = actividadPorId(actividadId);
    if (!x) return celFalla(404, 'La actividad ya no existe.');
    if(periodoCerradoDocente(x.pl.periodoId))return celFalla(409,'El periodo está cerrado.',{conflicto:true});
    if (!alumnoDeGrupo(x.pl.grupoId, alumnoId)) return celFalla(404, 'Estudiante no válido.');
    if (estado && !Object.hasOwn(ESTADOS_ENTREGA, estado)) return celFalla(400, 'Estado no válido.');
    if (fecha != null && (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isoLocal(deISO(fecha)) !== fecha)) return celFalla(400, 'Fecha de entrega no válida.');
    const actual = entrega(actividadId,alumnoId) || '';
    if (actual === estado) return celOk();
    if (actual !== (estadoAnterior ?? '')) return conflictoEstadoMovil(actual, alumnoId, 'Entrega · ' + x.a.nombre);
    registrarEntrega(actividadId, alumnoId, estado, fecha || hoyISO());
    guardar(); refrescarPorCelular(['calificaciones', 'seguimiento', 'miClase', 'inicio']);
    return celOk();
  },
  // Foto tomada con el celular: hoja de respuestas (se califica al instante) o trabajo de un estudiante (va a la retroalimentación)
  async foto({ tipo, imagen, pruebaId, alumnoId, actividadId, grupoId, contextoAnio }) {
    const anterior = S;
    if (typeof imagen !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imagen)) return celFalla(400, 'La imagen no es válida.');
    const img = new Image();
    img.src = imagen;
    try { await img.decode(); } catch { return celFalla(400, 'No se pudo abrir la foto.'); }
    if (S !== anterior || ui.archivo || cambioAnioEnCurso || S.config.identidadAnio !== contextoAnio) return celFalla(409,'El año lectivo cambió.',{otroAnio:true});
    if (tipo === 'omr') {
      const p = porId(S.pruebas, pruebaId);
      if (!p) return celFalla(404, 'La prueba ya no existe.');
      const { n, ops } = datosOMR(p);
      const r = leerHojaOMR(img, n, ops);
      if (!r.ok) return celFalla(422, 'No se encontraron las 4 marcas de la hoja. Toma la foto de frente, con buena luz, y que se vea la hoja completa.');
      const a = alumnoHojaOMR(p,r) || (alumnoId && alumnosDe(p.grupoId).find(x => x.id === alumnoId));
      if (!a) return celFalla(409, 'No se pudo verificar la lista de impresión. Confirma el nombre escrito en la hoja.', {revisarHoja:true});
      registrarOMR(p, a, r, 'celular');
      refrescarPorCelular(['pruebaEditor', 'pruebas']);
      const res = resultadoAlumno(p, a.id);
      return celOk({ nombre: nombreAlumno(a), nota: fmtNota(res?.nota), correctas: res?.correctas ?? 0, total: preguntasCerradas(p).length, multiples: r.multiples || 0 });
    }
    const al = alumnoDeGrupo(grupoId, alumnoId);
    if (!al) return celFalla(404, 'Estudiante no válido.');
    const url = imagen.startsWith('data:image/jpeg') ? imagen : (() => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/jpeg', 0.85); })();
    if ((CEL.fotos ||= []).length >= 40) return celFalla(429, 'Hay 40 fotos sin revisar en el computador. Úsalas o descártalas antes de enviar más.');
    CEL.fotos.push({ id: uid(), alumnoId, grupoId, actividadId: actividadPorId(actividadId) ? actividadId : '', url, fecha: new Date().toISOString() });
    avisoFotoCelular();
    return celOk();
  },
  pendiente(cuerpo, dispositivo) {
    return aplicarEnvioCelular('pendiente', cuerpo, dispositivo, () => {
      let { texto, fecha } = cuerpo;
      texto = String(texto || '').trim().slice(0, 500);
      if (!texto) return celFalla(400, 'Escribe el pendiente.');
      S.pendientes.push({ id: uid(), texto, fecha: /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : '', hecho: false, creado: hoyISO() });
      guardar(); refrescarPorCelular(['inicio']);
      return celOk();
    });
  },
  pendienteHecho({ id }) {
    const p = porId(S.pendientes, id);
    if (!p) return celFalla(404, 'El pendiente ya no existe.');
    p.hecho = true; p.hechoEl = hoyISO();
    guardar(); refrescarPorCelular(['inicio']);
    return celOk();
  },
  desvincular(_b, disp) {
    configCelular().dispositivos = configCelular().dispositivos.filter((d) => d.id !== disp.id);
    guardar(); if (ui.vista === 'configuracion') render();
    return celOk();
  },
};

// ---------- Anotaciones de los estudiantes (también se pueden hacer en el PC) ----------
function tarjetaAnotaciones(alumnoId, grupoId) {
  const lista = historialAnotaciones(alumnoId);
  return `<div class="tarjeta"><h3>Seguimiento disciplinario y anotaciones</h3><div class="fila">
    <button class="btn pequeno" onclick="dialogoAnotacion('${alumnoId}','${grupoId}','positiva')">＋ Anotación positiva</button>
    <button class="btn pequeno" onclick="dialogoSituacion('${alumnoId}','${grupoId}')">＋ Situación de convivencia</button>
    <button class="btn pequeno" onclick="dialogoAnotacion('${alumnoId}','${grupoId}')">Otra anotación</button>
    <button class="btn pequeno" onclick="exportarHistorialAnotaciones('${alumnoId}')" ${lista.length ? '' : 'disabled'}>Exportar historial a Word</button></div>
    ${lista.length ? `<ul class="lista-simple">${lista.map((x) => `<li><div><b>${esc(tipoDeAnotacion(x))}</b> · ${esc(fechaCorta(x.fecha))}${x.areaId ? ' · ' + esc(nombreArea(x.areaId)) : ''}${x.origen === 'celular' ? ' · 📱' : ''}<br>${esc(x.texto)}
      ${x.situacion ? `<p style="white-space:pre-wrap">${esc(detalleSituacion(x))}</p><button class="btn pequeno" onclick="dialogoSeguimientoSituacion('${x.id}')">Agregar seguimiento</button>` : ''}</div>
      <button class="icono" title="Eliminar" onclick="eliminarAnotacion('${x.id}')">🗑️</button></li>`).join('')}</ul>`
      : '<p class="ayuda">Este estudiante aún no tiene anotaciones.</p>'}</div>`;
}
function dialogoAnotacion(alumnoId, grupoId, tipo = 'general') {
  abrirModal(`<h2>${tipo === 'positiva' ? 'Anotación positiva' : 'Anotación'}</h2>
    <div class="campo"><label>Tipo</label><select id="an-tipo">${Object.entries(TIPOS_ANOTACION).map(([k, t]) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="campo"><label>Área (opcional)</label><select id="an-area">${opcionesAreas('', '—', areasDeGrupo(grupoId))}</select></div>
    <div class="campo"><label>Anotación</label><textarea id="an-texto" rows="3"></textarea></div>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarAnotacion('${alumnoId}','${grupoId}')">Guardar</button></div>`);
}
function guardarAnotacion(alumnoId, grupoId) {
  const texto = document.getElementById('an-texto').value.trim();
  if (!texto) return aviso('Escribe la anotación', 'error');
  (S.anotaciones ||= []).push({ id: uid(), alumnoId, grupoId, areaId: document.getElementById('an-area').value, fecha: hoyISO(), tipo: document.getElementById('an-tipo').value, texto, origen: 'pc', creada: new Date().toISOString() });
  guardar(); cerrarModal(); render();
}
async function eliminarAnotacion(id) {
  if (!(await confirmar('¿Eliminar esta anotación?'))) return;
  S.anotaciones = S.anotaciones.filter((x) => x.id !== id); guardar(); render();
}

// ---------- Configuración ----------
function tarjetaCelular() {
  const cfg = configCelular();
  const ahora = new Date().toISOString();
  const lista = cfg.dispositivos || [];
  return `<div class="tarjeta" id="tarjeta-celular"><div class="cabecera"><h2 style="margin:0">📱 Celular del docente</h2>
      <button class="btn primario" onclick="dialogoVincularCelular()">＋ Vincular un celular</button></div>
    <p class="ayuda">Para trabajar sin conexión, prepara la jornada desde el teléfono y abre su acceso guardado. Elige un permiso que cubra esa fecha y sincroniza al volver a la red.</p>
    <p class="ayuda">Usa tu celular como extensión del computador durante la clase: asistencia, notas, anotaciones, puntos de gamificación, tu planeación de hoy, estudiante al azar y pendientes. Funciona sin internet, en la misma red que el computador, mientras el programa esté abierto.</p>
    <p>${CEL.activo ? '🟢 Disponible para los celulares autorizados.' : '⚪ Apagado.'}
      ${CEL.activo ? '<button class="btn pequeno" onclick="configCelular().apagado=true;guardar();activarCelular(false).then(render)">Apagar</button>' : lista.some((d) => !d.expira || d.expira > ahora) ? '<button class="btn pequeno" onclick="configCelular().apagado=false;guardar();activarCelular(true).then(render)">Encender</button>' : ''}</p>
    ${lista.length ? `<table class="tabla"><thead><tr><th>Celular</th><th>Vinculado</th><th>Autorización</th><th>Último uso</th><th></th></tr></thead><tbody>
      ${lista.map((d) => { const vencido = d.expira && d.expira < ahora; return `<tr><td>📱 ${esc(d.nombre)}</td><td>${esc(new Date(d.creado).toLocaleDateString('es-CO'))}</td>
        <td>${vencido ? '<span class="chip borrador">Vencida</span>' : esc(textoVence(d.expira))}</td><td>${d.ultimo ? esc(new Date(d.ultimo).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : '—'}</td>
        <td style="white-space:nowrap"><select style="width:auto" onchange="extenderCelular('${d.id}',this.value)"><option value="">Cambiar autorización…</option>${DURACIONES_CEL.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>
        <button class="btn pequeno peligro" onclick="desautorizarCelular('${d.id}')">Desautorizar</button></td></tr>`; }).join('')}
      </tbody></table>` : '<p class="ayuda">No hay celulares vinculados.</p>'}
    <p class="ayuda">Duración predeterminada al vincular: <select style="width:auto" onchange="configCelular().duracion=this.value;guardar()">${DURACIONES_CEL.map(([k, t]) => `<option value="${k}" ${cfg.duracion === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      · Si pierdes el celular, desautorízalo aquí.</p></div>`;
}
function extenderCelular(id, duracion) {
  const d = porId(configCelular().dispositivos, id);
  if (!d || !duracion) return;
  d.expira = vencimientoCel(duracion);
  guardar();
  if (!CEL.activo && configCelular().apagado !== true) activarCelular(true).then(render); else render();
  aviso('Autorización actualizada', 'ok');
}
async function desautorizarCelular(id) {
  if (!(await confirmar('¿Desautorizar este celular? Para volver a usarlo habrá que vincularlo de nuevo.', { boton: 'Desautorizar', papelera: false }))) return;
  configCelular().dispositivos = configCelular().dispositivos.filter((d) => d.id !== id);
  guardar();
  if (!dispositivosVigentes().length && CEL.activo) await activarCelular(false);
  render();
}

// ---------- Fotos de trabajos tomadas con el celular ----------
// Quedan en memoria (no se guardan en los datos) hasta que el docente las usa en la retroalimentación con IA.
function avisoFotoCelular() {
  document.querySelectorAll('.aviso-fotos').forEach((x) => x.remove());
  const n = (CEL.fotos || []).length;
  if (!n) return;
  const el = document.createElement('div');
  el.className = 'aviso aviso-fotos';
  el.innerHTML = `📷 ${n} foto(s) de trabajos desde el celular. <button class="aviso-accion" onclick="this.parentNode.remove();verFotosCelular()">Ver</button>`;
  document.getElementById('avisos').appendChild(el);
  setTimeout(() => el.remove(), 15000);
}
function verFotosCelular() {
  const fotos = CEL.fotos || [];
  abrirModal(`<h2>📷 Fotos de trabajos desde el celular</h2>
    ${fotos.length ? `<div class="rejilla r3">${fotos.map((f) => { const a = porId(S.alumnos, f.alumnoId), x = f.actividadId && actividadPorId(f.actividadId); return `<div class="tarjeta" style="padding:8px">
      <img src="${f.url}" style="width:100%;max-height:180px;object-fit:contain;border-radius:6px;background:#000">
      <p style="margin:6px 0"><b>${esc(a ? nombreAlumno(a) : 'Estudiante')}</b><br><span class="ayuda">${x ? esc(x.a.nombre) + ' · ' : ''}${esc(new Date(f.fecha).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }))}</span></p>
      <div class="fila"><button class="btn pequeno primario" onclick="retroDesdeFoto('${f.id}')">✍️ Retroalimentación IA</button><button class="icono" title="Descartar" onclick="CEL.fotos=CEL.fotos.filter((y)=>y.id!=='${f.id}');verFotosCelular()">🗑️</button></div></div>`; }).join('')}</div>`
      : '<p class="ayuda">No hay fotos pendientes.</p>'}
    <p class="ayuda">Las fotos no se guardan en tus datos: úsalas antes de cerrar el programa.</p>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`, { ancho: true });
}
function retroDesdeFoto(id) {
  const f = (CEL.fotos || []).find((x) => x.id === id);
  if (!f) return;
  const x = f.actividadId && actividadPorId(f.actividadId);
  const per = x ? x.pl.periodoId : (periodoDeFecha(hoyISO()) || S.config.periodos[0])?.id;
  const areaId = x ? x.pl.areaId : (ui.cal?.grupoId === f.grupoId && ui.cal.areaId) || areasDeGrupo(f.grupoId)[0]?.id || '';
  ui.cal = { grupoId: f.grupoId, areaId, periodoId: per, pestana: 'planilla' };
  cerrarModal(); ir('calificaciones');
  dialogoRetro(f.actividadId, f.alumnoId);
  window._retro.imagenes.push({ tipo: 'image/jpeg', datos: f.url.split(',')[1], url: f.url });
  pintarFotosRetro();
  CEL.fotos = CEL.fotos.filter((y) => y.id !== id);
}
