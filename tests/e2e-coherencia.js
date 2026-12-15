const { fs, path, assert, abrir, sembrar, nuevaCarpeta, prueba, terminar } = require('./util');

(async () => {
  await prueba('Coherencia entre entregas, riesgo, cierre, traslados y cambio de año', async () => {
    const dir = nuevaCarpeta();
    const salida = path.join(dir, 'cierre.docx');
    const { app, w, errores } = await abrir(dir);
    try {
      await sembrar(w);
      await app.evaluate(({ dialog, shell }, ruta) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: ruta });
        shell.openPath = async () => '';
      }, salida);
      const r = await w.evaluate(async () => {
        const per = S.config.periodos.at(-1);
        const c = ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId: per.id };
        const al = S.alumnos[0];
        const pl = obtenerPlanilla('g1', 'a1', per.id);
        pl.criterios = [{ nombre: 'Talleres', peso: 100, id: uid(), actividades: ['a', 'b', 'c'].map(id => ({ id, nombre: id, fecha: hoyISO() })) }];
        registrarEntrega('b', al.id, 'E');
        registrarEntrega('c', al.id, 'T');
        const colores = [100, 10, 5].map(max => {
          Object.assign(S.config, { escalaMin: 1, escalaMax: max, notaAprobacion: max * 0.6 });
          registrarNota('a', al.id, 0.8 * max);
          return riesgoAlumno('g1', 'a1', per.id, al.id).estado;
        });
        const boletin = datosObservacion(c, al);
        const comunicado = variablesComunicado(c, al);
        const apoyo = dificultadesDe('g1', 'a1', per.id, al.id);
        per.inicio = '2026-10-01'; per.fin = '2026-12-31';
        for (const k of ['g1|a1', 'g1|a2']) S.asistencia[k] = { '2026-10-20': { al0: 'P' } };
        const d = datosInformeCierre(per.id, ['g1']);
        dialogoInformeCierre();
        const sel = document.getElementById('inf-per'), texto = document.getElementById('inf-logros');
        const periodo = sel.value === per.id;
        texto.value = 'Trabajo en equipo'; texto.oninput();
        sel.value = S.config.periodos[0].id; sel.onchange();
        sel.value = per.id; sel.onchange();
        await generarInformeCierre(true);
        const preview = document.getElementById('inf-preview').textContent;
        await generarInformeCierre();

        // Una nota de periodo para cada estudiante no resuelve todas sus actividades.
        for (const estudiante of alumnosDe('g1')) {
          registrarNota('a', estudiante.id, 4);
          registrarNota('b', estudiante.id, 4);
          registrarNota('c', estudiante.id, 4);
        }
        const actividades = pl.criterios[0].actividades;
        actividades.push({ id: 'por-vencer', nombre: 'Futura', fecha: sumarDias(hoyISO(), 1) });
        const conFutura = datosInformeCierre(per.id, ['g1']).cobertura[0].at(-1);
        actividades.push({ id: 'vencida', nombre: 'Vencida', fecha: sumarDias(hoyISO(), -1) });
        registrarEntrega('vencida', al.id, 'N');
        const conVencida = datosInformeCierre(per.id, ['g1']).cobertura[0].slice(-2);
        actividades.pop();
        borrarEntregasActividad('vencida');

        S.grupos.push({ ...S.grupos[0], id: 'g2', nombre: 'B' });
        const otro = obtenerPlanilla('g2', 'a1', per.id);
        otro.criterios = [{ id: uid(), nombre: 'Talleres', peso: 100, actividades: [{ id: 'd', nombre: 'a' }, { id: 'e', nombre: 'b' }, { id: 'f', nombre: 'c' }] }];
        registrarNota('b', al.id, 3);
        registrarNota('c', al.id, null);
        guardarDatoEntrega(S.fechasEntregas, 'c', al.id, '2026-10-19');
        registrarEntrega('por-vencer', al.id, 'E', '2026-10-18');
        registrarNota('e', al.id, 5);
        moverAlumno(al.id);
        document.getElementById('m-grupo').value = 'g2';
        document.getElementById('m-copiar').checked = true;
        const mover = trasladarAlumno(al.id);
        responderConfirmacion(true); await mover;
        const traslado = [al.grupoId, nota('a', al.id), nota('d', al.id), nota('e', al.id), S.traslados?.[0].notas.length];
        const pendientesTraslado = S.traslados[0].entregas.map(f => [f.actividad, f.estado, f.fechaEntrega, f.destino]);
        const entregaCopiada = [nota('f', al.id), entrega('f', al.id), fechaDeEntrega('f', al.id), porCalificar('f', al.id)];
        historialTraslados(al.id);
        const historial = document.getElementById('modal').textContent;
        cerrarModal();
        horario().celdas.test = { grupoId: 'g2', areaId: 'a1' };
        const archivar = eliminarArea('a1');
        responderConfirmacion(true); await archivar;
        const archivo = [S.areas[0].archivada, !!horario().celdas.test, datosInformeCierre(per.id, ['g2']).resultados.length];
        await eliminarArea('a1');
        horario().celdas.test = { grupoId: 'g1', areaId: 'a1' };
        const borrar = eliminarGrupo('g1');
        responderConfirmacion(true); await borrar;
        const grupo = [!!horario().celdas.test, S.grupos.length, S.traslados[0].notas[0].valor];
        const elemento = { id: 'anterior', anio: S.config.anio, fecha: '2020-01-01T00:00:00Z', etiqueta: 'Elemento de la papelera anterior', ops: [] };
        S.papelera.push(elemento);
        await nuevoAnio();
        for (const caja of document.querySelectorAll('[data-na]')) caja.checked = false;
        await ejecutarNuevoAnio();
        const papeleraNueva = S.papelera.length;
        const meta = (await api.aniosListar())[0];
        const guardada = (await api.aniosLeer(meta.id)).papelera.find(e => e.id === elemento.id);
        await consultarAnio(meta.id);
        const papeleraArchivada = RENDERS.papelera();
        await recuperarPapelera(elemento.id);
        const sigueArchivada = S.papelera.some(e => e.id === elemento.id);
        salirDeArchivo(false);
        S.papelera.push({ ...elemento, id: 'actual', anio: S.config.anio });
        const independiente = (await api.aniosLeer(meta.id)).papelera.every(e => e.id !== 'actual');
        S.papelera = [];
        return { grupo, colores, pendientes: [boletin.pendientes, boletin.porCalificar, comunicado.pendientes, apoyo.length],
          cobertura: d.cobertura[0].slice(2), asistencia: d.asistencia[0][1], periodo, preview, traslado, archivo,
          conFutura, conVencida, pendientesTraslado, entregaCopiada, historial, guardada, papeleraArchivada, sigueArchivada, independiente,
          nuevo: [papeleraNueva, S.eventos.filter(e => e.tipo === 'festivo').length] };
      });
      const zip = await require('jszip').loadAsync(fs.readFileSync(salida));
      const xml = await zip.file('word/document.xml').async('string');
      for (const dato of ['INFORME INCOMPLETO', 'Trabajo en equipo', '4%', '100%', 'Sin evaluar', 'Vencidas por entregar']) assert(xml.includes(dato), dato);
      assert.deepStrictEqual(r.colores, ['verde', 'verde', 'verde']);
      assert.deepStrictEqual(r.pendientes, [0, 2, 0, 0]);
      assert.deepStrictEqual(r.cobertura, ['25', '1', '24', '1', '0', '4%', '2', '72', 'Incompleto']);
      assert.strictEqual(r.conFutura, 'Completo');
      assert.deepStrictEqual(r.conVencida, ['25', 'Incompleto']);
      assert.strictEqual(r.asistencia, '2');
      assert(r.periodo);
      assert.match(r.preview, /Trabajo en equipo/);
      assert.match(r.preview, /100%/);
      assert.deepStrictEqual(r.traslado, ['g2', 4, 4, 5, 2]);
      assert.deepStrictEqual(r.pendientesTraslado, [['c', 'T', '2026-10-19', 'f'], ['Futura', 'E', '2026-10-18', '']]);
      assert.deepStrictEqual(r.entregaCopiada, [null, 'T', '2026-10-19', true]);
      assert.match(r.historial, /Pendiente de calificación · 2026-10-19/);
      assert.deepStrictEqual(r.archivo, [true, false, 1]);
      assert.deepStrictEqual(r.grupo, [false, 1, 4]);
      assert.deepStrictEqual(r.nuevo, [0, 18]);
      assert.strictEqual(r.guardada.id, 'anterior');
      assert.strictEqual(r.guardada.fecha, '2020-01-01T00:00:00Z');
      assert.match(r.papeleraArchivada, /Elemento de la papelera anterior/);
      assert.doesNotMatch(r.papeleraArchivada, /recuperarPapelera|vaciarPapelera|se borra en/);
      assert(r.sigueArchivada && r.independiente);
      assert.deepStrictEqual(errores, []);
    } finally { await app.close(); }
  });
  terminar();
})();
