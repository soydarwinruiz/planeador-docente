// ================= Control de entregas y nota por lote =================
// S.entregas = { actividadId: { alumnoId: 'E' (entregó) | 'T' (tarde) | 'N' (no entregó) } }
// Las entregas alimentan las actividades pendientes del seguimiento y de los comunicados a padres.

const ESTADOS_ENTREGA = { E: { t: 'Entregó', ico: '✔' }, T: { t: 'Tarde', ico: '⏰' }, N: { t: 'No entregó', ico: '✖' } };
function entrega(actId, alumnoId) { return S.entregas?.[actId]?.[alumnoId] || ''; }
// Una actividad está pendiente si se marcó "no entregó", o si ya pasó su fecha y no tiene nota ni entrega
function porCalificar(id, alumnoId) {
  return ['E', 'T'].includes(entrega(id, alumnoId)) && nota(id, alumnoId) == null;
}
function balanceEntregas(pl, alumnoId) {
  const actividades = pl?.criterios.flatMap(c => c.actividades) || [];
  const hoy = hoyISO();
  return {
    pendientes: actividades.filter(a => actividadPendiente(a, alumnoId, hoy)).length,
    porCalificar: actividades.filter(a => porCalificar(a.id, alumnoId)).length,
  };
}
function indicadoresEntregas({ pendientes, porCalificar }) {
  return [
    pendientes && `<span class="chip borrador">Por entregar · ${pendientes}</span>`,
    porCalificar && `<span class="chip sesion">Por calificar · ${porCalificar}</span>`,
  ].filter(Boolean).join(' ');
}
function actividadPendiente(a, alumnoId, hoy = hoyISO()) {
  const e = entrega(a.id, alumnoId);
  if (e === 'N') return true;
  if (e === 'E' || e === 'T') return false;
  return !!a.fecha && a.fecha <= hoy && nota(a.id, alumnoId) == null;
}
function borrarEntregasActividad(actId) {
  delete S.entregas?.[actId];
  delete S.fechasEntregas?.[actId];
}
function borrarEntregasAlumno(alumnoId) {
  for (const mapa of [S.entregas, S.fechasEntregas]) {
    for (const actId of Object.keys(mapa || {})) guardarDatoEntrega(mapa, actId, alumnoId, '');
  }
}
function fechaDeEntrega(actId, alumnoId) {
  return S.fechasEntregas?.[actId]?.[alumnoId] || '';
}
function resumenEntrega(actId, alumnoId) {
  const estado = entrega(actId, alumnoId);
  const fecha = fechaDeEntrega(actId, alumnoId);
  return [porCalificar(actId, alumnoId) ? 'Recibida · pendiente de calificación' : ESTADOS_ENTREGA[estado]?.t || 'Sin marcar', fecha].filter(Boolean).join(' · ');
}
function guardarDatoEntrega(mapa, actId, alumnoId, valor) {
  if (valor) (mapa[actId] ||= {})[alumnoId] = valor;
  else if (mapa[actId]) {
    delete mapa[actId][alumnoId];
    if (!Object.keys(mapa[actId]).length) delete mapa[actId];
  }
}
// Al cambiar entre entregada y tarde se conserva incluso una fecha antigua desconocida.
function registrarEntrega(actId, alumnoId, estado, dia = hoyISO()) {
  if(!permitirActividadDocente(actId))return false;
  const anterior = entrega(actId, alumnoId);
  const recibida = estado === 'E' || estado === 'T';
  const fecha = anterior === 'E' || anterior === 'T' ? fechaDeEntrega(actId, alumnoId) : dia;
  guardarDatoEntrega(S.entregas ||= {}, actId, alumnoId, estado);
  guardarDatoEntrega(S.fechasEntregas ||= {}, actId, alumnoId, recibida ? fecha : '');
}
function cambioDeEntregas(actId, aplicar) {
  if(!permitirActividadDocente(actId))return;
  cambioReversible('Entregas actualizadas',
    () => [S.entregas[actId], S.fechasEntregas[actId], !!buscarActividad(actId)], aplicar, ([estados, fechas]) => {
      if (estados) S.entregas[actId] = estados; else delete S.entregas[actId];
      if (fechas) S.fechasEntregas[actId] = fechas; else delete S.fechasEntregas[actId];
    });
}
function corregirFechaEntrega(actId, alumnoId, fecha) {
  if (!['E', 'T'].includes(entrega(actId, alumnoId))) return;
  cambioDeEntregas(actId, () => guardarDatoEntrega(S.fechasEntregas, actId, alumnoId, fecha));
  guardar();
}
function marcarEntrega(actId, alumnoId, estado) {
  cambioDeEntregas(actId, () => registrarEntrega(actId, alumnoId, entrega(actId, alumnoId) === estado ? '' : estado));
  guardar();
}

function vistaEntregas(c) {
  if (!c.grupoId || !c.areaId || !c.periodoId) return '<div class="tarjeta vacio">Selecciona grupo, área y periodo.</div>';
  const pl = buscarPlanilla(c.grupoId, c.areaId, c.periodoId);
  const acts = pl ? pl.criterios.flatMap((cr) => cr.actividades.map((a) => ({ a, cr }))) : [];
  if (!acts.length) return '<div class="tarjeta vacio">Este periodo aún no tiene actividades. Créalas en la programación evaluativa.</div>';
  const e = (ui.ent ||= { actId: '', sel: {}, nota: '', a: 'seleccionados', respetar: true });
  if (!acts.some((x) => x.a.id === e.actId)) {
    const hoy = hoyISO();
    e.actId = (acts.filter((x) => x.a.fecha && x.a.fecha <= hoy).sort((x, y) => y.a.fecha.localeCompare(x.a.fecha))[0] || acts[0]).a.id;
    e.sel = {};
  }
  const { a, cr } = acts.find((x) => x.a.id === e.actId);
  const alumnos = alumnosDe(c.grupoId);
  const cuenta = { E: 0, T: 0, N: 0 };
  alumnos.forEach((al) => { const x = entrega(a.id, al.id); if (cuenta[x] != null) cuenta[x]++; });
  return `<div class="filtros tarjeta">
      <div style="flex:1;min-width:260px"><label>Actividad</label><select onchange="ui.ent.actId=this.value;ui.ent.sel={};render()">${acts.map((x) => `<option value="${x.a.id}" ${x.a.id === e.actId ? 'selected' : ''}>${esc(x.cr.nombre)} · ${esc(x.a.nombre)}${x.a.fecha ? ' (' + esc(fechaCorta(x.a.fecha)) + ')' : ''}</option>`).join('')}</select></div>
      <div class="ayuda" style="align-self:end">✔ ${cuenta.E} entregaron · ⏰ ${cuenta.T} tarde · ✖ ${cuenta.N} no entregaron · ${alumnos.length - cuenta.E - cuenta.T - cuenta.N} sin marcar</div>
      <div>${indicadoresEntregas({
        pendientes: alumnos.filter(al => actividadPendiente(a, al.id)).length,
        porCalificar: alumnos.filter(al => porCalificar(a.id, al.id)).length,
      })}</div>
    </div>
    <div class="tarjeta">
      <div class="fila" style="margin-bottom:10px">
        <button class="btn" onclick="entregasTodos('E')">✔ Todos entregaron</button>
        <button class="btn" onclick="entregasTodos('N')">✖ Los que faltan: no entregaron</button>
        <span style="flex:1"></span>
        <b>Nota por lote:</b>
        <input type="number" step="0.1" min="${S.config.escalaMin}" max="${S.config.escalaMax}" style="width:80px" value="${esc(e.nota)}" placeholder="Nota" oninput="ui.ent.nota=this.value" ${a.rubricaId ? 'disabled title="Se califica con rúbrica"' : ''}>
        <select style="width:auto" onchange="ui.ent.a=this.value">${[['seleccionados', 'a los seleccionados'], ['E', 'a los que entregaron'], ['T', 'a los que entregaron tarde'], ['N', 'a los que no entregaron'], ['sinNota', 'a todos los que no tienen nota']].map(([k, t]) => `<option value="${k}" ${e.a === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <label style="font-weight:normal;color:inherit;font-size:13px"><input type="checkbox" ${e.respetar ? 'checked' : ''} onchange="ui.ent.respetar=this.checked"> no cambiar las notas que ya están</label>
        <button class="btn primario" onclick="aplicarNotaLote()" ${a.rubricaId ? 'disabled' : ''}>Aplicar</button>
      </div>
      <table class="tabla"><thead><tr><th style="width:32px"><input type="checkbox" title="Seleccionar todos" onchange="alumnosDe(ui.cal.grupoId).forEach((x)=>{ui.ent.sel[x.id]=this.checked});render()"></th><th>Estudiante</th><th>Entrega</th><th>Fecha de entrega</th><th class="num">Nota</th></tr></thead><tbody>
      ${alumnos.map((al, i) => { const x = entrega(a.id, al.id), n = nota(a.id, al.id); return `<tr><td><input type="checkbox" ${e.sel[al.id] ? 'checked' : ''} onchange="ui.ent.sel['${al.id}']=this.checked"></td>
        <td>${i + 1}. ${esc(nombreAlumno(al))}</td>
        <td class="asis" style="white-space:nowrap">${Object.entries(ESTADOS_ENTREGA).map(([k, v]) => `<button class="${k === 'E' ? 'P' : k === 'T' ? 'T' : 'A'} ${x === k ? 'on' : ''}" title="${v.t}" onclick="marcarEntrega('${a.id}','${al.id}','${k}');render()">${v.ico}</button>`).join('')}${porCalificar(a.id, al.id) ? '<span class="chip sesion">Por calificar</span>' : ''}</td>
        <td>${x === 'E' || x === 'T' ? `<input aria-label="Fecha de entrega de ${esc(nombreAlumno(al))}" type="date" value="${esc(fechaDeEntrega(a.id, al.id))}" onchange="corregirFechaEntrega('${a.id}','${al.id}',this.value)">` : '—'}</td>
        <td class="nota">${a.rubricaId ? `<button class="btn pequeno" onclick="calificarConRubrica('${a.id}','${al.id}')">${n == null ? 'Calificar' : fmtNota(n)}</button>`
          : `<input type="number" step="0.1" style="width:90px" class="${claseNota(n)}" value="${n == null ? '' : n}" data-fila="${i}" data-col="0" onchange="ponerNota('${a.id}','${al.id}',this)" onkeydown="navegarNotas(event,this)" oncontextmenu="event.preventDefault();verHistorialNota('${a.id}','${al.id}')">`}</td></tr>`; }).join('')}
      </tbody></table>
      <p class="ayuda">Componente: ${esc(cr.nombre)}. Lo marcado como "no entregó" aparece en las actividades pendientes del seguimiento y en los comunicados a padres. Las entregas también se marcan desde el celular.</p>
    </div>`;
}
function entregasTodos(estado) {
  const actId = ui.ent.actId;
  cambioDeEntregas(actId, () => {
    for (const al of alumnosDe(ui.cal.grupoId)) {
      if (!entrega(actId, al.id)) registrarEntrega(actId, al.id, estado);
    }
  });
  guardar(); render();
}
function aplicarNotaLote() {
  const e = ui.ent;
  const v = +String(e.nota).replace(',', '.');
  if (e.nota === '' || isNaN(v) || v < +S.config.escalaMin || v > +S.config.escalaMax) return aviso(`Escribe una nota entre ${S.config.escalaMin} y ${S.config.escalaMax}`, 'error');
  const destino = alumnosDe(ui.cal.grupoId).filter((al) => e.a === 'seleccionados' ? e.sel[al.id] : e.a === 'sinNota' ? nota(e.actId, al.id) == null : entrega(e.actId, al.id) === e.a);
  const aplicar = destino.filter((al) => !e.respetar || nota(e.actId, al.id) == null);
  if (!aplicar.length) return aviso(destino.length ? 'Todos ya tienen nota (desmarca "no cambiar las notas que ya están" para reemplazarlas).' : 'No hay estudiantes en ese grupo de la lista.', 'error');
  origenNotas('lote');
  cambioDeNotas(e.actId, () => aplicar.forEach((al) => registrarNota(e.actId, al.id, v)));
  guardar(); render();
  aviso(`Nota ${fmtNota(v)} puesta a ${aplicar.length} estudiante(s)`, 'ok');
}
