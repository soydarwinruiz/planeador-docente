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
        S.grupos.push({ ...S.grupos[0], id: 'g2', nombre: 'B' });
        const otro = obtenerPlanilla('g2', 'a1', per.id);
        otro.criterios = [{ id: uid(), nombre: 'Talleres', peso: 100, actividades: [{ id: 'd', nombre: 'a' }, { id: 'e', nombre: 'b' }] }];
        registrarNota('b', al.id, 3);
        registrarNota('e', al.id, 5);
        moverAlumno(al.id);
        document.getElementById('m-grupo').value = 'g2';
        document.getElementById('m-copiar').checked = true;
        const mover = trasladarAlumno(al.id);
        responderConfirmacion(true); await mover;
        const traslado = [al.grupoId, nota('a', al.id), nota('d', al.id), nota('e', al.id), S.traslados?.[0].notas.length];
        horario().celdas.test = { grupoId: 'g2', areaId: 'a1' };
        const archivar = eliminarArea('a1');
        responderConfirmacion(true); await archivar;
        const archivo = [S.areas[0].archivada, !!horario().celdas.test, datosInformeCierre(per.id, ['g2']).resultados.length];
        await eliminarArea('a1');
        horario().celdas.test = { grupoId: 'g1', areaId: 'a1' };
        const borrar = eliminarGrupo('g1');
        responderConfirmacion(true); await borrar;
        const grupo = [!!horario().celdas.test, S.grupos.length, S.traslados[0].notas[0].valor];
        S.papelera.push({ id: 'anterior', ops: [] });
        aplicarNuevoAnio({});
        return { grupo, colores, pendientes: [boletin.pendientes, boletin.porCalificar, comunicado.pendientes, apoyo.length],
          cobertura: d.cobertura[0].slice(2), asistencia: d.asistencia[0][1], periodo, preview, traslado, archivo,
          nuevo: [S.papelera.length, S.eventos.filter(e => e.tipo === 'festivo').length] };
      });
      const zip = await require('jszip').loadAsync(fs.readFileSync(salida));
      const xml = await zip.file('word/document.xml').async('string');
      for (const dato of ['INFORME INCOMPLETO', 'Trabajo en equipo', '4%', '100%', 'Sin evaluar']) assert(xml.includes(dato), dato);
      assert.deepStrictEqual(r.colores, ['verde', 'verde', 'verde']);
      assert.deepStrictEqual(r.pendientes, [0, 2, 0, 0]);
      assert.deepStrictEqual(r.cobertura, ['25', '1', '24', '1', '0', '4%', '2', 'Incompleto']);
      assert.strictEqual(r.asistencia, '2');
      assert(r.periodo);
      assert.match(r.preview, /Trabajo en equipo/);
      assert.match(r.preview, /100%/);
      assert.deepStrictEqual(r.traslado, ['g2', 4, 4, 5, 2]);
      assert.deepStrictEqual(r.archivo, [true, false, 1]);
      assert.deepStrictEqual(r.grupo, [false, 1, 4]);
      assert.deepStrictEqual(r.nuevo, [0, 18]);
      assert.deepStrictEqual(errores, []);
    } finally { await app.close(); }
  });
  terminar();
})();
