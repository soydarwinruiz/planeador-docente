// El panel sigue la solicitud aunque el docente cierre el formulario que la inició.
let relojSolicitudLocal = null;
api.alEstadoSolicitudLocal(({ fase, terminado }) => {
  const panel = document.getElementById('estado-solicitud-local');
  const boton = panel.querySelector('button');
  const tiempo = panel.querySelector('small');
  if (terminado) {
    clearInterval(relojSolicitudLocal);
    relojSolicitudLocal = null;
  } else if (relojSolicitudLocal === null) {
    const inicio = Date.now();
    tiempo.textContent = '0:00';
    relojSolicitudLocal = setInterval(() => {
      const segundos = Math.floor((Date.now() - inicio) / 1000);
      tiempo.textContent = Math.floor(segundos / 60) + ':' + String(segundos % 60).padStart(2, '0');
    }, 1000);
  }
  panel.hidden = false;
  panel.querySelector('p').textContent = fase;
  boton.disabled = false;
  boton.textContent = terminado ? 'Cerrar' : 'Cancelar solicitud';
  boton.onclick = terminado ? () => { panel.hidden = true; } : () => {
    boton.disabled = true;
    api.cancelarSolicitudLocal();
  };
});
