// Este código se incluye en la página local del participante. Compatible con navegadores ES2019.
function participar() {
  let todas = [], cola = Promise.resolve(), cerrando = false;
  const texto = v => esc(String(v == null ? '' : v));
  function ruta() {
    datos.preguntas = datos.vivo ? [datos.pregunta] : recorridoActividad(todas, datos.respuestas);
    actual = Math.min(actual, datos.preguntas.length - 1);
  }
  function estadoEnvio() {
    if (previa) return 'Vista previa';
    if (datos.vivo && Object.keys(pendientes).some(id=>id!==datos.pregunta.id))
      return 'Falta enviar una respuesta anterior. Pide al docente que regrese a esa pregunta.';
    if (Object.keys(pendientes).length) return 'Pendiente de confirmación…';
    return datos.respuestas[datos.preguntas[actual].id] != null ? 'Guardado' : 'Sin responder';
  }
  function guardar(v, repintar) {
    if (datos.pausa || datos.suspendida || entregando) return;
    const q = datos.preguntas[actual];
    if (v === '') delete datos.respuestas[q.id]; else datos.respuestas[q.id] = v;
    if (q.tipo === 'decision') {
      ruta();
      for (const k of Object.keys(datos.respuestas)) {
        if (!datos.preguntas.some(x => x.id === k)) { delete datos.respuestas[k]; delete pendientes[k]; }
      }
    }
    pendientes[q.id] = v; guardarLocal();
    if ($('#guardado')) $('#guardado').textContent = 'Guardando…';
    clearTimeout(guardar.temporizador);
    if (repintar) { sincronizar(); mostrar(); }
    else guardar.temporizador = setTimeout(sincronizar, datos.vivo ? 100 : 300);
  }
  function sincronizar() {
    cola = cola.then(async () => {
      if (entregando || datos.suspendida) return;
      for (const [qid, valor] of Object.entries(pendientes)) {
        if (pendientes[qid] !== valor || (datos.vivo && qid!==datos.pregunta.id)) continue;
        try {
          await api('/api/responder', { token: datos.token, qid, valor });
          if (pendientes[qid] === valor) { delete pendientes[qid]; guardarLocal(); }
        } catch (e) {
          if (e.codigo===401 || e.codigo===403) { revisarEstado(); break; }
          if (e.codigo === 409) aviso(e.message+' Hay una respuesta sin confirmar.');
          else { aviso(e.codigo ? e.message : 'Sin conexión. Reintentando guardar…'); break; }
        }
      }
      if ($('#guardado')) $('#guardado').textContent = estadoEnvio();
    });
    return cola;
  }
  async function finalizar(automatico) {
    if (cerrando || datos.pausa || datos.suspendida || entregando) return;
    cerrando = true;
    await sincronizar();
    if (Object.keys(pendientes).length) {
      cerrando = false;
      return aviso('Faltan respuestas por guardar. Revisa tu conexión y vuelve a entregar.');
    }
    if (!datos.pausa && !datos.suspendida) await entregar(automatico);
    cerrando = false;
  }
  function control(q, v) {
    const lista = Array.isArray(v) ? v : [];
    const imagen = url => url ? `<img class="ilustracion" src="${esc(url)}" alt="">` : '';
    if (['abierta','salida','corta'].includes(q.tipo))
      return `<textarea aria-label="Respuesta" rows="${q.tipo === 'corta' ? 2 : 6}" maxlength="3000" oninput="actividad.guardar(this.value,false)" placeholder="Escribe aquí">${texto(v)}</textarea>`;
    if (q.tipo === 'huecos') return q.enunciado.split('___').map((t,i) =>
      (i ? `<input class="hueco" aria-label="Espacio ${i}" maxlength="300" value="${texto(lista[i-1])}" oninput="actividad.parte(${i-1},this.value)">` : '') + esc(t)).join('');
    if (q.tipo === 'pares') return q.opciones.map((o,i) =>
      `<label>${esc(o)}<select onchange="actividad.parte(${i},this.value)"><option value="">Elige la pareja</option>${q.pares.map(x => `<option ${x === lista[i] ? 'selected' : ''} value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>`).join('');
    if (q.tipo === 'orden' || q.tipo === 'secuencia') return '<p>Toca los elementos en orden. Toca uno numerado para retirarlo.</p>' +
      lista.map((x,i) => `<button class="op sel" onclick="actividad.orden(${i},false)">${i+1}. ${esc(x)} ×</button>`).join('') +
      q.opciones.map((o,i) => lista.includes(o) ? '' : `<button class="op" onclick="actividad.orden(${i},true)">${esc(o)}</button>`).join('');
    if (q.tipo === 'desliza') return `<p>Desliza entre ${q.min} y ${q.max}</p>
      <input type="range" aria-label="Valor" min="${q.min}" max="${q.max}" step="${q.paso}" value="${texto(v == null ? q.min : v)}" oninput="document.getElementById('valor').textContent=this.value;actividad.guardar(this.value,false)">
      <button class="sec" onclick="actividad.guardar(this.previousElementSibling.value,true)">Confirmar <b id="valor">${texto(v == null ? q.min : v)}</b></button>`;
    if (q.tipo === 'zona') return `<p>Toca el punto en la imagen.</p><div class="mapa" onclick="actividad.zona(event,this)">${imagen(q.imagen)}
      ${lista.length ? `<i style="left:${lista[0]}%;top:${lista[1]}%"></i>` : ''}</div>`;
    return (q.tipo === 'varias' ? '<p>Selecciona todas las opciones que correspondan.</p>' : '') +
      q.opciones.map((o,i) => {
        const sel = q.tipo === 'varias' ? lista.includes(String(i)) : v === String(i);
        return `<button class="op ${sel ? 'sel' : ''}" aria-pressed="${sel}" onclick="actividad.marcar('${i}')">
          <span class="l">${sel ? '✓' : i+1}</span><span>${imagen((q.imagenes || [])[i])}${esc(o)}</span></button>`;
      }).join('');
  }
  function mostrar() {
    const q = datos.preguntas[actual];
    const v = datos.respuestas[q.id];
    const n = datos.vivo ? datos.paso : actual;
    const fin = n === (datos.vivo ? datos.cantidad : datos.preguntas.length)-1;
    $('#app').innerHTML = `<div class="tarjeta"><div class="ayuda">${datos.vivo ? 'En vivo · ' : ''}Pregunta ${n+1} · <span id="guardado" role="status">${estadoEnvio()}</span></div>
      ${q.contexto ? `<p class="contexto">${esc(q.contexto)}</p>` : ''}
      ${q.tipo === 'co' ? `<p>Valora a <b>${esc(datos.par)}</b></p>` : ''}
      <p class="enunciado">${q.tipo === 'huecos' ? 'Completa los espacios' : esc(q.enunciado)}</p>
      ${control(q,v)}
      <div class="nav">${datos.vivo ? '' : `<button class="sec" ${!actual ? 'disabled' : ''} onclick="actividad.ir(-1)">Anterior</button>`}
      ${fin ? '<button class="primario" onclick="actividad.revisar()">Revisar</button>' :
        datos.vivo ? '<p class="ayuda">Tu docente pasará a la siguiente pregunta.</p>' : '<button class="primario" onclick="actividad.ir(1)">Siguiente</button>'}</div></div>`;
  }
  function revisarActividad() {
    if (datos.preguntas.some(q => q.tipo === 'decision' && !respuestaCompleta(q,datos.respuestas[q.id]))) return aviso('Elige un camino para continuar.');
    const faltan = datos.preguntas.filter(q => !respuestaCompleta(q,datos.respuestas[q.id])).length;
    $('#app').innerHTML = `<div class="tarjeta"><h1>Revisar y entregar</h1>${faltan ? `<p>Preguntas incompletas: ${faltan}</p>` : ''}
      ${datos.preguntas.map((q,i) => `<button class="op" onclick="actividad.ir(${i-actual})">${respuestaCompleta(q,datos.respuestas[q.id]) ? '✓' : '○'} ${esc(q.enunciado)}</button>`).join('')}
      <p class="ayuda">Al entregar se cierran tus respuestas.</p><button class="primario" onclick="actividad.finalizar()">Entregar</button></div>`;
  }
  return {
    iniciar() {
      todas = datos.preguntas;
      for (const [id,v] of Object.entries(pendientes)) {
        if (v==='') delete datos.respuestas[id]; else datos.respuestas[id]=v;
      }
      if (datos.interactiva) ruta();
      else {
        const primera=datos.preguntas.findIndex(q=>!datos.respuestas[q.id]);
        actual=primera<0?datos.preguntas.length-1:primera;
      }
      if (datos.vivo || Object.keys(datos.respuestas).length) pintar();
      else pantallaInstrucciones();
      if (previa) return;
      if (datos.pausa) revisarEstado();
      else if (Object.keys(pendientes).length) sincronizar();
      setInterval(revisarEstado, datos.vivo ? 900 : 1600);
      setInterval(reloj,500);
      setInterval(() => { if (!entregando && Object.keys(pendientes).length) sincronizar(); },3000);
    },
    async avanzar(e) {
      datos.pausa=e.pausa;
      $('#app').inert=!!e.pausa;
      let cartel=$('#pausa');
      if (e.pausa && !cartel) {
        cartel=document.createElement('div');
        cartel.id='pausa'; cartel.className='tarjeta'; cartel.setAttribute('role','status');
        cartel.style.cssText='position:sticky;top:0;z-index:10';
        cartel.textContent='En pausa · Confirmando tus respuestas…';
        $('#app').before(cartel);
      } else if (!e.pausa && cartel) cartel.remove();
      if (e.pregunta && e.paso !== datos.paso) {
        datos.paso = e.paso; datos.pregunta = e.pregunta;
        ruta(); mostrar(); window.scrollTo(0,0);
      }
      if (e.pausa && datos.confirmada!==e.pausa) {
        await sincronizar();
        if (Object.keys(pendientes).length) {
          cartel.textContent=estadoEnvio();
          return;
        }
        await api('/api/confirmar',{token:datos.token,pausa:e.pausa});
        datos.confirmada=e.pausa;
        cartel.textContent='En pausa · El computador recibió tus respuestas.';
      } else if (!e.pausa && Object.keys(pendientes).length) sincronizar();
    },
    guardar, mostrar, estadoEnvio, finalizar, revisar:revisarActividad,
    ir(d) { sincronizar(); actual = Math.max(0, Math.min(datos.preguntas.length-1, actual + d)); mostrar(); window.scrollTo(0,0); },
    parte(i,x) {
      const q = datos.preguntas[actual];
      const valores = (datos.respuestas[q.id] || Array(q.tipo === 'pares' ? q.opciones.length : q.enunciado.split('___').length-1).fill('')).slice();
      valores[i] = x; guardar(valores,false);
    },
    marcar(i) {
      const q = datos.preguntas[actual], v = datos.respuestas[q.id];
      if (q.tipo !== 'varias') return guardar(i,true);
      const lista = v || [];
      guardar(lista.includes(i) ? lista.filter(x => x !== i) : lista.concat(i),true);
    },
    orden(i,agregar) {
      const q = datos.preguntas[actual], v = datos.respuestas[q.id] || [];
      guardar(agregar ? v.concat(q.opciones[i]) : v.filter((_,j) => i !== j),true);
    },
    zona(ev,el) {
      const b = el.getBoundingClientRect();
      guardar([(ev.clientX-b.left)*100/b.width,(ev.clientY-b.top)*100/b.height],true);
    }
  };
}
module.exports = participar;
