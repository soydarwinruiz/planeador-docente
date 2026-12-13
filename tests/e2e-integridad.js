// Regresiones de pruebas, calificaciones y materiales compartidos.
const { abrir, sembrar, esperarGuardado, nuevaCarpeta, prueba, terminar, assert, fs, path } = require('./util');
const { sembrarPlanilla } = require('./e2e-productividad');

function caso(nombre, comprobar) {
  return prueba(nombre, async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    try {
      await sembrar(w);
      const per = await sembrarPlanilla(w);
      await w.evaluate(periodoId => {
        cerrarModal();
        ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId, pestana: 'planilla' };
        ir('calificaciones');
        S.pruebas.push({ id: 'pr', tipo: 'taller', titulo: 'Taller', grupoId: 'g1', areaId: 'a1', periodoId,
          preguntas: [nuevaPregunta('multiple', { correcta: 'A' }), nuevaPregunta('abierta', { id: 'texto' })],
          respuestas: {}, abiertas: {} });
      }, per);
      await comprobar(w, app, dir);
      await esperarGuardado(w);
      assert.deepStrictEqual(errores, []);
    } finally { await app.close(); }
  });
}

(async () => {
  await caso('Las preguntas quedan protegidas tras recibir respuestas y se puede editar una copia', async w => {
    const r = await w.evaluate(() => {
      const p = S.pruebas[0];
      p.preguntas[1] = nuevaPregunta('multiple', { correcta: 'B' });
      p.respuestas.al0 = 'AB';
      moverPregunta(p.id, 0, 1);
      cambiarPregunta(p.id, p.preguntas[0].id, 'correcta', 'C');
      agregarPregunta(p.id, 'multiple');
      duplicarPrueba(p.id);
      const copia = S.pruebas[1];
      moverPregunta(copia.id, 0, 1);
      return [resultadoAlumno(p, 'al0').nota, p.preguntas.length, copia.preguntas[0].correcta, copia.respuestas];
    });
    assert.deepStrictEqual(r, [5, 2, 'B', {}]);
  });

  await caso('Una abierta pendiente no sobrescribe una nota previa y un cero explícito sí cuenta', async w => {
    const r = await w.evaluate(() => {
      const p = S.pruebas[0];
      p.respuestas.al0 = 'A';
      p.abiertasTexto = { al0: { texto: 'Respuesta abierta' } };
      p.qr = { al0: { entregado: true } };
      abrirModal(tarjetaEnviarPlanilla(p));
      document.getElementById('pr-act').value = 'act1';
      enviarNotasPrueba(p.id, p.periodoId);
      const antes = [nota('act1','al0'), resultadoAlumno(p, 'al0').pendientes, analisisPrueba(p).res.length];
      ponerPuntosAbierta(p.id, 'al0', 'texto', '0');
      enviarNotasPrueba(p.id, p.periodoId);
      const btn=document.getElementById('act-aplicar');
      if (!btn.disabled || nota('act1','al0')!==3) throw Error('El reemplazo debe ser explícito');
      document.getElementById('act-reemplazar').click();
      btn.click();
      return [...antes, nota('act1','al0'), analisisPrueba(p).res.length];
    });
    assert.deepStrictEqual(r, [3, 1, 0, 2.5, 1]);
  });

  await caso('Una prueba de solo texto conserva la entrega al reiniciar la sesión QR', async w => {
    const red = await w.evaluate(async () => {
      S.pruebas[0].preguntas.shift();
      ui.qrOp = { pin: true, barajar: true };
      await abrirPruebaQR('pr');
      return { ...await api.conexionAula('prueba'), pin: porId(S.alumnos,'al0').pin };
    });
    const enviar = async (ruta, datos) => {
      const respuesta = await fetch('http://127.0.0.1:' + red.puerto + '/api/' + ruta, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos)
      });
      assert.strictEqual(respuesta.status, 200);
      return respuesta.json();
    };
    const { token } = await enviar('ingresar', { c: red.codigo, alumnoId: 'al0', pin: red.pin });
    await enviar('responder', { token, qid: 'texto', valor: 'Mi solución' });
    await enviar('entregar', { token });
    await w.waitForFunction(() => S.pruebas[0].qr?.al0?.entregado);
    const e = await w.evaluate(async () => {
      await api.qrDetener(); sesionQR = null;
      await abrirPruebaQR('pr');
      const estado = sesionQR.alumnos.al0;
      await api.qrDetener(); sesionQR = null;
      return estado;
    });
    assert.strictEqual(e.entregado, true);
    assert.strictEqual(e.textos.texto, 'Mi solución');
  });

  await caso('La retroalimentación conserva ediciones y descarta resultados ajenos o tardíos', async (w, app) => {
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('ia:sugerir');
      ipcMain.handle('ia:sugerir', () => ({ ok: true, datos: {
        criterios: Array.from({ length: 3 }, () => ({ nivel: 0 })), retroalimentacion: 'Para A'
      } }));
    });
    const r = await w.evaluate(async () => {
      buscarActividad('act2').rubricaId = 'ins-debate';
      S.config.ia = { ...S.config.ia, proveedor: 'gemini', claves: { gemini: 'prueba' } };
      const cambiar = (el, v) => { el.value = v; el.dispatchEvent(new Event('change')); };
      dialogoRetro('act2', 'al0');
      document.getElementById('rt-texto').value = 'Texto A';
      await evaluarRetro();
      document.getElementById('rt-ret').value = 'Edición del docente';
      cambiar(document.querySelector('#rt-resultado select'), '1');
      const texto = document.getElementById('rt-ret').value;
      cambiar(document.getElementById('rt-al'), 'al1');
      guardarRetro(false);
      const limpio = !document.getElementById('rt-texto').value && !_retro.resultado;
      document.getElementById('rt-texto').value = 'Texto B';
      const pendiente = evaluarRetro();
      cambiar(document.getElementById('rt-act'), 'act1');
      await pendiente;
      return [texto, limpio, nota('act2', 'al1'), !!retroDe('act2','al1'), !!_retro.resultado];
    });
    assert.deepStrictEqual(r, ['Edición del docente', true, null, false, false]);
  });

  await caso('Restaurar y guardar la rúbrica conserva los niveles y la fecha de entrega', async w => {
    await w.evaluate(() => {
      buscarActividad('act2').rubricaId = 'ins-debate';
      registrarEntrega('act2','al0','E','2026-12-07');
      window.calificarNivel = nivel => {
        calificarConRubrica('act2','al0');
        for (const c of porId(S.rubricas,'ins-debate').criterios) seleccionRubrica[c.id] = nivel;
        guardarNotaRubrica('act2','al0');
      };
      calificarNivel(0);
    });
    await esperarGuardado(w);
    await w.evaluate(() => calificarNivel(3));
    await esperarGuardado(w);
    const r = await w.evaluate(() => {
      verHistorialNota('act2','al0');
      document.querySelector('#modal tbody button').click();
      const restaurada = nota('act2','al0');
      calificarConRubrica('act2','al0');
      guardarNotaRubrica('act2','al0');
      const guardada = nota('act2','al0');
      registrarNota('act2','al0', 3.5);
      calificarConRubrica('act2','al0');
      const criterios = Object.keys(seleccionRubrica).length;
      guardarNotaRubrica('act2','al0',true);
      return [restaurada, guardada, fechaDeEntrega('act2','al0'), criterios, S.notasRubrica.act2.al0._historial.length];
    });
    assert.deepStrictEqual(r, [5, 5, '2026-12-07', 0, 4]);
  });

  await caso('Copiar la diversidad de otro grupo conserva el formato y los contenidos', async w => {
    const resultado = await w.evaluate(() => {
      nuevaPlaneacion(); crearPlaneacion();
      const plan = S.planeaciones.at(-1);
      Object.assign(plan, { grupoId: 'g1', areaId: 'a1', seccionesBase: [], seccionesLibres: [
        { id: 's', nombre: 'Laboratorio', campos: [{ id: 'c', nombre: 'Resultado', valor: 'Texto del docente' }] }
      ] });
      S.grupos.push({ ...S.grupos[0], id: 'g2', nombre: 'B' });
      S.plantillas.push(nuevaPlantilla({ alcance: 'grupo', grupoId: 'g2', nombre: 'B', gustos: 'Arte' }));
      dialogoOtrosGrupos(plan.id); crearEnOtrosGrupos(plan.id);
      const copia = S.planeaciones.at(-1);
      return [copia.grupoId, copia.gustos, copia.seccionesLibres[0].campos[0].valor, copia.seccionesBase];
    });
    assert.deepStrictEqual(resultado, ['g2', 'Arte', 'Texto del docente', []]);
  });

  await caso('Compartir, duplicar y cambiar de año excluye resultados y la importación restablece enlaces', async (w, app, dir) => {
    const archivo = path.join(dir, 'material.planeador');
    await app.evaluate(({ dialog, shell }, f) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
      shell.showItemInFolder = () => {};
    }, archivo);
    await w.evaluate(async () => {
      nuevaPlaneacion(); crearPlaneacion();
      const plan = S.planeaciones.at(-1);
      Object.assign(plan, { rubricaIds: ['propia','ins-debate'], ajustes: 'Dato privado' });
      S.rubricas.push({ ...structuredClone(porId(S.rubricas, 'ins-debate')), id: 'propia', predeterminado: false });
      S.fichas.push({ ...nuevaFicha('guia'), id: 'ficha', planeacionId: plan.id });
      Object.assign(S.pruebas[0], { planeacionId: plan.id, respuestas: { al0: 'A' }, abiertas: { al0: { texto: 1 } },
        abiertasTexto: { al0: { texto: 'Dato privado' } }, qr: { al0: { entregado: true } } });
      dialogoExportarPaquete(); await exportarPaquete();
    });
    const paquete = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    assert.ok(!JSON.stringify(paquete).includes('Dato privado'));
    assert.ok(!JSON.stringify(paquete.pruebas).includes('al0'));
    const r = await w.evaluate(async () => {
      cerrarModal(); ir('inicio');
      await importarPaquete();
      // También al abrir paquetes antiguos con respuestas residuales.
      window._paquete.pruebas[0].abiertasTexto = { al0: { texto: 'Dato anterior' } };
      ejecutarImportacion();
      const plan = S.planeaciones.at(-1);
      const vinculadas = rubricasDelPlan(plan).map(r => r.id);
      const relaciones = [vinculadas[0] === S.rubricas.at(-1).id, vinculadas[1] === 'ins-debate',
        S.fichas.at(-1).planeacionId === plan.id, S.pruebas.at(-1).planeacionId === plan.id];
      duplicarPrueba('pr');
      const limpia = p => !p.qr && !p.abiertasTexto && !Object.keys(p.respuestas).length && !Object.keys(p.abiertas).length;
      const copias = S.pruebas.slice(1).every(limpia);
      const original = S.pruebas[0];
      aplicarNuevoAnio({ pruebas: true });
      return [...relaciones, copias, S.pruebas.every(limpia), original.abiertasTexto.al0.texto];
    });
    assert.deepStrictEqual(r, [true, true, true, true, true, true, 'Dato privado']);
  });

  terminar();
})();
