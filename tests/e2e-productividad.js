// Pruebas de la versión 1.16: registro de cambios de notas, personalización, configuración por secciones,
// frases rápidas, "Mi clase ahora", entregas, resumen semanal, banco de preguntas, material con IA y cámara del celular.
const { fs, path, assert, abrir, esperarGuardado, datos, registroDe, nuevaCarpeta, prueba, sembrar, terminar } = require('./util');

async function sembrarPlanilla(w) {
  return w.evaluate(() => {
    const per = periodoDeFecha(hoyISO()) || S.config.periodos[0];
    S.planillas.push({ id: 'pl1', grupoId: 'g1', areaId: 'a1', periodoId: per.id, criterios: [{ id: 'c1', nombre: 'Saber', peso: 100, actividades: [{ id: 'act1', nombre: 'Taller', fecha: hoyISO() }, { id: 'act2', nombre: 'Quiz', fecha: hoyISO() }] }] });
    S.notas.act1 = { al0: 3.0, al1: 4.0 };
    guardar();
    return per.id;
  });
}
module.exports = { sembrarPlanilla };

if (require.main === module) (async () => {
  await prueba('Entrega del lunes y rúbrica del martes se conservan al revisar el instrumento el viernes', async () => {
    const dir = nuevaCarpeta();
    const {app,w} = await abrir(dir);
    try {
      await sembrar(w); await sembrarPlanilla(w);
      const r = await w.evaluate(async () => {
        const a = buscarActividad('act1'), al = 'al0';
        a.rubricaId = 'ins-debate';
        registrarEntrega(a.id,al,'E','2026-12-07');
        const rub = porId(S.rubricas,a.rubricaId);
        calificarConRubrica(a.id,al);
        for (const c of rub.criterios) seleccionRubrica[c.id] = 0;
        guardarNotaRubrica(a.id,al);
        const antes = nota(a.id,al);
        editarRubrica(rub.id);
        rubricaEnEdicion.niveles[0].valor = 12;
        guardarRubrica();
        const bloqueado = porId(S.rubricas,rub.id).niveles[0].valor !== 12;
        rubricaEnEdicion.niveles[0].valor = rub.niveles[0].valor;
        rubricaEnEdicion.criterios.push({id:'replica',nombre:'Réplica'});
        guardarRubrica();
        window.confirmar = async () => true;
        editarActividad('pl1','c1',a.id); document.getElementById('m-rub').value = '';
        await guardarActividad('pl1','c1',a.id);
        verHistorialNota(a.id,al);
        return {antes, despues:nota(a.id,al), dia:fechaDeEntrega(a.id,al), bloqueado,
          detalle:document.querySelector('#modal').textContent.includes('Sustentación de la postura')};
      });
      assert.deepStrictEqual(r,{antes:5,despues:5,dia:'2026-12-07',bloqueado:true,detalle:true});
      await esperarGuardado(w);
      assert.strictEqual(datos(dir).notasRubrica.act1.al0._historial[0].criterios.length,3);
    } finally { await app.close(); }
  });

  await prueba('Registro de cambios de notas: guarda antes/después y origen, y permite restaurar', async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    await sembrar(w);
    const per = await sembrarPlanilla(w);
    await esperarGuardado(w);
    await w.evaluate(async () => {
      S.notas.act1.al0 = 3.8; guardar(); await new Promise((r) => setTimeout(r, 450)); await cadenaGuardado;
      origenNotas('importacion'); S.notas.act1.al1 = 2.5; delete S.notas.act1.al0; guardar(); await new Promise((r) => setTimeout(r, 450)); await cadenaGuardado;
      S.recuperaciones[claveRecuperacion('g1', 'a1', S.planillas[0].periodoId)] = { al1: { nota: 3 } }; guardar();
    });
    await esperarGuardado(w);
    const reg = registroDe(dir);
    const al0 = reg.filter((r) => r.act === 'act1' && r.al === 'al0').map((r) => [r.antes, r.despues, r.o]);
    assert.deepStrictEqual(al0, [[null, 3, 'computador'], [3, 3.8, 'computador'], [3.8, null, 'importacion']]);
    assert.ok(reg.some((r) => r.al === 'al1' && r.antes === 4 && r.despues === 2.5 && r.n === 'Taller' && r.g === 'g1'));
    assert.ok(reg.some((r) => r.tipo === 'recuperacion' && r.despues === 3));
    // historial con clic derecho y restaurar
    const r = await w.evaluate((per) => {
      ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId: per, pestana: 'planilla' }; ir('calificaciones');
      document.querySelector('tr[data-al="al0"] input[data-col="0"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      const filas = document.querySelectorAll('#modal tbody tr').length;
      restaurarNotaRegistro('act1', 'al0', 3.8);
      ui.cal.pestana = 'registro'; render();
      return { filas, nota: S.notas.act1.al0, enPestana: document.querySelectorAll('#contenido tbody tr').length };
    }, per);
    assert.deepStrictEqual(r, { filas: 3, nota: 3.8, enPestana: 6 });
    await esperarGuardado(w);
    assert.ok(registroDe(dir).some((x) => x.o === 'restaurada' && x.despues === 3.8));
    await app.close();
    assert.deepStrictEqual(errores, []);
  });

  await prueba('El registro de notas va en su propia tabla y viaja en respaldos y años archivados', async () => {
    const dir = nuevaCarpeta();
    const nube = nuevaCarpeta();
    let { app, w } = await abrir(dir);
    await sembrar(w);
    await sembrarPlanilla(w);
    await w.evaluate(async () => {
      // un año de notas: 25 estudiantes x 400 actividades
      for (let i = 0; i < 400; i++) S.notas['x' + i] = Object.fromEntries(alumnosDe('g1').map((a) => [a.id, 3.5]));
      guardar(); await new Promise((r) => setTimeout(r, 450)); await cadenaGuardado;
    });
    await esperarGuardado(w);
    assert.ok(!('registroNotas' in datos(dir)), 'el registro no debe ir en el estado principal');
    assert.ok(registroDe(dir).length >= 10000);
    const r = await w.evaluate(async (nube) => { await api.configurarNube(nube); const n = await api.respaldarNube(); const a = await api.aniosArchivar(textoEstado()); return { n: n.ok, a: (await api.aniosLeer(a.meta.id)).registroNotas.length }; }, nube);
    await app.close();
    const enNube = JSON.parse(fs.readFileSync(path.join(nube, 'Respaldos Planeador Docente', 'planeador-ultimo.json'), 'utf8')).registroNotas.length;
    assert.ok(r.n && r.a >= 10000 && enNube >= 10000, JSON.stringify({ r, enNube }));
    // al reabrir, el historial sigue disponible
    ({ app, w } = await abrir(dir));
    const h = await w.evaluate(async () => { await new Promise((r) => setTimeout(r, 300)); return historialNota('x5', 'al3').length; });
    await app.close();
    assert.strictEqual(h, 1);
  });

  await prueba('Datos de la 1.16 con el registro dentro de datos.json se migran a la base de datos', async () => {
    const dir = nuevaCarpeta();
    fs.writeFileSync(path.join(dir, 'datos.json'), JSON.stringify({ version: 1, config: { institucion: 'IE', docente: 'Ana', configurado: true }, areas: [], grupos: [], alumnos: [],
      registroNotas: [{ f: '2026-11-20T10:00:00Z', act: 'a1', al: 'b1', antes: null, despues: 4, o: 'computador' }, { f: '2026-11-21T10:00:00Z', act: 'a1', al: 'b1', antes: 4, despues: 4.5, o: 'celular' }] }));
    const { app, w } = await abrir(dir);
    await esperarGuardado(w);
    const h = await w.evaluate(() => historialNota('a1', 'b1').length);
    await app.close();
    assert.strictEqual(h, 2);
    assert.ok(!('registroNotas' in datos(dir)));
    assert.deepStrictEqual(registroDe(dir).map((x) => x.despues), [4, 4.5]);
  });

  await prueba('Carga semanal, centros de interés, menús del docente y novedades', async () => {
    const dir = nuevaCarpeta();
    const { app, w } = await abrir(dir);
    try {
      await sembrar(w);
      const resultado = await w.evaluate(async () => {
        cerrarModal();
        const h = horario(), bloque = h.bloques[0];
        for (const dia of [1, 6]) h.celdas[dia + '|' + bloque.id] = {grupoId: 'g1', areaId: 'a1'};
        const sinSabado = horasSemanales('g1', 'a1');
        h.sabado = true;
        const conSabado = horasSemanales('g1', 'a1');
        bloque.descanso = true;
        const descanso = horasSemanales('g1', 'a1');
        ir('proyectos'); nuevoProyecto();
        document.getElementById('pry-nombre').value = 'Huerta';
        document.getElementById('pry-tipo').value = 'Centro de interés';
        crearProyecto(); participantesProyecto();
        document.querySelector('[name=pry-alumno]').checked = true;
        guardarParticipantesProyecto(); editarTareaProyecto();
        document.getElementById('pry-tarea').value = 'Sembrar';
        document.getElementById('pry-responsable').selectedIndex = 1;
        guardarTareaProyecto(-1);
        editarMenuDocente();
        document.getElementById('menu-nombre').value = 'Mis actividades';
        document.querySelector('[name=menu-modulo][value=proyectos]').checked = true;
        guardarMenuDocente(-1);
        document.querySelector('#nav [title="Mis actividades"]').click();
        document.querySelector('#contenido button').click();
        const vista = ui.vista;
        localStorage.setItem('tiza-version-vista', 'anterior');
        await comprobarNovedades(true);
        const novedades = ui.novedades.novedades.length;
        cerrarNovedades(); await comprobarNovedades(true);
        return {sinSabado, conSabado, descanso, vista, novedades, repetida: !!ui.novedades};
      });
      assert.deepStrictEqual([resultado.sinSabado, resultado.conSabado, resultado.descanso], [1, 2, 0]);
      assert.strictEqual(resultado.vista, 'proyectos');
      assert.ok(resultado.novedades && !resultado.repetida);
      await esperarGuardado(w);
      const proyecto = datos(dir).proyectos[0];
      assert.strictEqual(proyecto.tipo, 'Centro de interés');
      assert.deepStrictEqual(proyecto.alumnos, [proyecto.actividades[0].responsable]);
    } finally { await app.close(); }
  });

  await prueba('Los pendientes con horas aparecen en el calendario y los eventos conservan su lista independiente', async () => {
    const {app,w} = await abrir(nuevaCarpeta());
    try {
      await sembrar(w);
      const resultado = await w.evaluate(() => {
        ir('inicio');
        const fecha = hoyISO();
        document.getElementById('pend-texto').value = 'Revisar cuadernos';
        document.getElementById('pend-fecha').value = fecha;
        document.getElementById('pend-desde').value = '08:00';
        document.getElementById('pend-hasta').value = '09:00';
        document.querySelector('.pend-form').requestSubmit();
        ir('calendario'); dialogoDia(fecha);
        document.getElementById('m-tit').value = 'Reunión institucional';
        document.getElementById('evento-desde').value = '15:30';
        guardarEvento(fecha);
        ui.calMes.vista = 'pendientes';
        render();
        const vista = document.querySelector('.cal').textContent;
        ui.calMes.vista = 'general';
        render();
        return {vista, general:document.querySelector('.cal').textContent, tareas:S.pendientes.map(p => p.texto)};
      });
      assert.match(resultado.vista,/08:00–09:00 Revisar cuadernos/);
      assert.doesNotMatch(resultado.vista,/Reunión institucional/);
      assert.match(resultado.general,/15:30 Reunión institucional/);
      assert.doesNotMatch(resultado.general,/Revisar cuadernos/);
      assert.ok(!resultado.tareas.includes('Reunión institucional'));
    } finally { await app.close(); }
  });

  await prueba('El pendiente conserva espacio al escribir y la plantilla personaliza Identificación', async () => {
    const {app,w} = await abrir(nuevaCarpeta());
    try {
      await w.setViewportSize({width:1280,height:800});
      await sembrar(w);
      await w.evaluate(() => { cerrarModal(); ir('inicio'); });
      const form = w.locator('.pend-form');
      for (const ancho of [320, 600]) {
        const medidas = await form.evaluate((el, ancho) => {
          el.style.width = ancho + 'px';
          return [el.scrollWidth, el.querySelector('#pend-texto').getBoundingClientRect().width];
        }, ancho);
        assert.ok(medidas[0] <= ancho + 1 && medidas[1] >= ancho * .9);
      }
      await w.evaluate(() => {
        nuevaPlaneacion(); crearPlaneacion(); cerrarModal();
        editarPlantilla(null,{grado:7,nombre:'Prueba de campos'});
      });
      await w.getByLabel('Permitir personalizar campos').check();
      const panel = w.locator('#formato-true-identificacion');
      await panel.locator('summary').click();
      await panel.getByLabel('Locativos', {exact:true}).uncheck();
      await panel.getByLabel('Nombre del campo nuevo').fill('Sede');
      await panel.getByRole('button',{name:'Agregar campo'}).click();
      await w.locator('#modal').getByLabel('Sede',{exact:true}).fill('La Esperanza');
      await w.getByRole('button',{name:'Guardar plantilla',exact:true}).click();
      await w.evaluate(() => {
        const p = S.planeaciones.at(-1);
        p.locativos = 'Laboratorio';
        aplicarPlantilla(p,S.plantillas.at(-1),true);
        editarPlaneacion(p.id);
      });
      const identificacion = w.locator('.tarjeta').filter({has:w.getByRole('heading',{name:'Identificación',exact:true})});
      assert.strictEqual(await identificacion.getByLabel('Sede',{exact:true}).inputValue(),'La Esperanza');
      assert.strictEqual(await identificacion.getByPlaceholder('Ej.: Aula de clase y/o sala de cómputo').count(),0);
      await identificacion.locator('.formato-ajustes > summary').click();
      await identificacion.getByLabel('Locativos',{exact:true}).check();
      assert.strictEqual(await identificacion.getByPlaceholder('Ej.: Aula de clase y/o sala de cómputo').inputValue(),'Laboratorio');
      await identificacion.getByRole('button',{name:'Quitar «Sede»'}).click();
      assert.strictEqual(await identificacion.getByLabel('Sede',{exact:true}).count(),0);
    } finally { await app.close(); }
  });

  await prueba('Plantilla desde cero: orden, copia independiente y documento de Word', async () => {
    const dir = nuevaCarpeta();
    const {app,w,errores} = await abrir(dir);
    try {
      await sembrar(w);
      const archivo = path.join(dir,'formato-libre.docx');
      await app.evaluate(({ dialog, shell }, ruta) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: ruta });
        shell.openPath = async () => '';
      }, archivo);
      await w.evaluate(async () => {
        cerrarModal(); ir('plantillas');
        const boton = (contenedor,texto) => [...contenedor.querySelectorAll('button')].find(b => b.textContent.trim() === texto).click();
        const escribir = (el,valor) => { el.value = valor; el.dispatchEvent(new Event('input')); };
        boton(document.querySelector('main'),'Crear desde cero');
        const modal = document.getElementById('modal');
        for (const [nombre,campo] of [['Exploración','Ideas previas'],['Cierre','Reflexión']]) {
          boton(modal,'Añadir sección');
          const seccion = modal.querySelector('section:last-of-type');
          escribir(seccion.querySelector('input'),nombre);
          boton(seccion,'Añadir campo');
          escribir(modal.querySelector('section:last-of-type .campo-libre input'),campo);
        }
        boton(modal.querySelector('section:last-of-type'),'Subir');
        boton(modal,'Guardar plantilla');
        const t = S.plantillas.at(-1);
        nuevaPlaneacion();
        document.getElementById('m-plantilla').value = t.id;
        crearPlaneacion();
        const p = S.planeaciones.at(-1);
        const el = document.getElementById('plan-libre-'+t.seccionesLibres[0].id);
        escribir(el.querySelector('textarea'),'Conectamos las ideas');
        await exportarPlanWord(p.id);
      });
      await esperarGuardado(w);
      assert.strictEqual(await w.locator('#plan-identificacion,#plan-metodos,#plan-herramientas,.formato-ajustes').count(),0);
      const guardado = datos(dir);
      const plan = guardado.planeaciones.at(-1), plantilla = guardado.plantillas.at(-1);
      assert.deepStrictEqual(plan.seccionesLibres.map(s => s.nombre),['Cierre','Exploración']);
      assert.strictEqual(plan.seccionesLibres[0].campos[0].valor,'Conectamos las ideas');
      assert.strictEqual(plantilla.seccionesLibres[0].campos[0].valor,'');
      const zip = await require('jszip').loadAsync(fs.readFileSync(archivo));
      const xml = await zip.file('word/document.xml').async('string');
      assert.match(xml,/CIERRE.*Reflexión.*Conectamos las ideas.*EXPLORACIÓN.*Ideas previas/s);
      assert.doesNotMatch(xml,/Acciones metodológicas|Identificación/i);
      assert.deepStrictEqual(errores,[]);
    } finally { await app.close(); }
  });

  await prueba('La base se guarda en Configuración y un formato mixto conserva únicamente las secciones elegidas', async () => {
    const dir = nuevaCarpeta();
    const {app,w} = await abrir(dir);
    try {
      await sembrar(w);
      const archivo = path.join(dir,'mixto.docx');
      await app.evaluate(({ dialog, shell }, ruta) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: ruta });
        shell.openPath = async () => '';
      }, archivo);
      const resultado = await w.evaluate(async () => {
        ir('configuracion');
        document.querySelector('[onclick="editarBaseConfigurada()"]').click();
        elegirSeccionBase('diversidad',false);
        guardarPlantilla();
        nuevaPlaneacion(); crearPlaneacion();
        const base = !document.getElementById('plan-diversidad') && !!document.getElementById('plan-identificacion');
        const consignaInicial = !!document.querySelector('[oninput*="exploracionAlumno"]');
        editarPlantilla(null,{seccionesLibres:[]});
        elegirSeccionBase('metodologia',true);
        plantillaEnEdicion.mostrarConsigna = true;
        plantillaEnEdicion.seccionesLibres.push({id:'taller',nombre:'Mi taller',campos:[]});
        guardarPlantilla();
        nuevaPlaneacion(); document.getElementById('m-plantilla').value = S.plantillas.at(-1).id; crearPlaneacion();
        const mixto = !!document.getElementById('plan-metodos') && !!document.getElementById('plan-libre-taller');
        const consigna = !!document.querySelector('[oninput*="exploracionAlumno"]');
        const ajustes = document.querySelectorAll('.formato-ajustes').length;
        const p = S.planeaciones.at(-1);
        await exportarPlanWord(p.id);
        editarPlantilla(p.plantillaId); plantillaEnEdicion.editarFormato = true; guardarPlantilla();
        const permiso = !!document.querySelector('#formato-false-metodologia');
        return {base,consignaInicial,mixto,consigna,ajustes,permiso};
      });
      assert.deepStrictEqual(resultado,{base:true,consignaInicial:false,mixto:true,consigna:true,ajustes:0,permiso:true});
      const zip = await require('jszip').loadAsync(fs.readFileSync(archivo));
      const xml = await zip.file('word/document.xml').async('string');
      assert.match(xml,/MI TALLER.*ACCIONES METODOLÓGICAS/s);
      assert.doesNotMatch(xml,/Identificación|Fundamentación/i);
    } finally { await app.close(); }
  });

  await prueba('La planeación abre la sesión elegida y conserva el texto al plegarla', async () => {
    const {app,w} = await abrir(nuevaCarpeta());
    try {
      await sembrar(w);
      const resultado = await w.evaluate(() => {
        nuevaPlaneacion(); crearPlaneacion();
        const p = S.planeaciones.at(-1);
        const inicial = [...document.querySelectorAll('.seccion-plan[open]')].map(el => el.id);
        agregarSesion(p.id);
        const nuevaAbierta = document.querySelector('#plan-sesion-1').open;
        const campo = document.querySelector('#plan-sesion-1 textarea');
        campo.value = 'Comparar dos estrategias';
        campo.dispatchEvent(new Event('input'));
        document.querySelector('#plan-metodos > summary').click();
        const selector = document.querySelector('.plan-atajos select');
        selector.value = 'plan-sesion-1';
        selector.dispatchEvent(new Event('change'));
        render();
        return {inicial,nuevaAbierta, metodos:document.querySelector('#plan-metodos').open,
          sesion:document.querySelector('#plan-sesion-1').open, texto:document.querySelector('#plan-sesion-1 textarea').value};
      });
      assert.deepStrictEqual(resultado,{inicial:['plan-identificacion'],nuevaAbierta:true,metodos:true,sesion:true,texto:'Comparar dos estrategias'});
    } finally { await app.close(); }
  });

  await prueba('Los diálogos caben al ampliar la letra y sus acciones siguen accesibles', async () => {
    const { app, w } = await abrir(nuevaCarpeta());
    try {
      await sembrar(w);
      const periodoId = await sembrarPlanilla(w);
      await w.setViewportSize({ width: 800, height: 500 });
      const fallos = await w.evaluate(async (periodoId) => {
        ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId };
        const visibles = (elemento) => {
          const r = elemento.getBoundingClientRect();
          return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
        };
        const fallos = [];
        for (const zoom of TAMANOS) {
          S.config.apariencia = { ...S.config.apariencia, zoom };
          aplicarApariencia();
          for (const abrir of [editarArea, editarPlantilla, dialogoRetro]) {
            abrir();
            await new Promise((fin) => setTimeout(fin, 50));
            const m = document.getElementById('modal');
            if (!visibles(m) || !visibles(m.querySelector('h2'))) fallos.push([abrir.name, zoom, 'título']);
            m.scrollTop = m.scrollHeight;
            if (!visibles(m.querySelector('.botones button:last-child'))) fallos.push([abrir.name, zoom, 'acciones']);
            cerrarModal();
          }
        }
        return fallos;
      }, periodoId);
      assert.deepStrictEqual(fallos, []);
    } finally { await app.close(); }
  });

  await prueba('Personalización (barra, acento, letra) y configuración por secciones desplegables con buscador', async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    await sembrar(w);
    const r = await w.evaluate(() => {
      ir('configuracion');
      const cerradas = [...document.querySelectorAll('.seccion-config')].every((d) => !d.open);
      const n = document.querySelectorAll('.seccion-config').length;
      cambiarApariencia('colorMenu', '#2e7d32'); cambiarApariencia('colorAcento', '#e53935'); cambiarApariencia('fuente', 'Verdana');
      const menu = getComputedStyle(document.getElementById('menu')).backgroundColor;
      const boton = getComputedStyle(document.querySelector('.btn.primario')).backgroundColor;
      const letra = getComputedStyle(document.body).fontFamily;
      cambiarApariencia('colorMenu', '#e8eef7');
      const claro = document.body.classList.contains('menu-claro');
      cambiarApariencia('colorMenu', 'red;}body{display:none'); // no válido: se ignora
      const ignorado = S.config.apariencia.colorMenu === '#e8eef7';
      document.querySelector('[data-sec="seguridad"] summary').click();
      filtrarConfig('membrete');
      const visibles = [...document.querySelectorAll('.seccion-config')].filter((d) => !d.hidden).map((d) => d.dataset.sec);
      filtrarConfig('');
      restablecerApariencia();
      return { cerradas, n, menu, boton, letra, claro, ignorado, visibles, seguridad: S.config.apariencia.secciones.seguridad, sinColor: !S.config.apariencia.colorMenu };
    });
    await app.close();
    assert.ok(r.cerradas && r.n === 11, JSON.stringify(r));
    assert.strictEqual(r.menu, 'rgb(46, 125, 50)');
    assert.strictEqual(r.boton, 'rgb(229, 57, 53)');
    assert.match(r.letra, /Verdana/);
    assert.ok(r.claro && r.ignorado && r.seguridad && r.sinColor);
    assert.deepStrictEqual(r.visibles, ['institucion']);
    assert.deepStrictEqual(errores, []);
  });

  await prueba('Frases rápidas: ";atajo" + espacio se reemplaza y queda guardado; Ctrl + Espacio inserta desde la lista', async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    await sembrar(w);
    await w.evaluate(() => { frases(); S.config.frases.push({ id: 'f9', atajo: 'obj', texto: 'Reconocer fracciones equivalentes' }); guardar(); abrirDiario('g1', 'a1'); });
    await w.click('#dc-logrado');
    await w.keyboard.type('Hoy: ;obj y repaso ');
    assert.strictEqual(await w.inputValue('#dc-logrado'), 'Hoy: Reconocer fracciones equivalentes y repaso ');
    await w.keyboard.press('Control+Space');
    await w.keyboard.type('refuer');
    await w.keyboard.press('Enter');
    assert.match(await w.inputValue('#dc-logrado'), /repaso Debe reforzar/);
    await w.click('text=Guardar');
    await esperarGuardado(w);
    assert.match(datos(dir).diario[0].logrado, /Reconocer fracciones equivalentes y repaso Debe reforzar/);
    await app.close();
    assert.deepStrictEqual(errores, []);
  });

  await prueba('Una entrega del lunes conserva su fecha al calificar el martes y corregir el viernes', async () => {
    const dir = nuevaCarpeta();
    const { app, w } = await abrir(dir);
    try {
      await sembrar(w);
      const per = await sembrarPlanilla(w);
      await w.clock.setFixedTime(new Date('2026-11-23T12:00:00'));
      await w.evaluate((per) => {
        ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId: per, pestana: 'entregas' };
        ir('calificaciones');
        marcarEntrega('act1', 'al3', 'E');
        (S.entregas.act1 ||= {}).al4 = 'E'; // Registro de una versión sin fechas
      }, per);
      for (const [dia, valor] of [['24', '3'], ['27', '4']]) {
        await w.clock.setFixedTime(new Date(`2026-11-${dia}T12:00:00`));
        await w.evaluate((valor) => ponerNota('act1', 'al3', { value: valor }), valor);
        await esperarGuardado(w);
      }
      assert.strictEqual(datos(dir).fechasEntregas.act1.al3, '2026-11-23');
      assert.deepStrictEqual(registroDe(dir).filter((r) => r.al === 'al3' && r.act === 'act1')
        .map((r) => [r.f.slice(0, 10), r.despues]), [['2026-11-24', 3], ['2026-11-27', 4]]);
      await w.reload();
      await w.waitForFunction(() => typeof S !== 'undefined' && S?.notas?.act1?.al3 === 4);
      const r = await w.evaluate((per) => {
        ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId: per, pestana: 'planilla' };
        const tablas = [];
        exportarExcel = (_nombre, filas) => tablas.push(filas);
        exportarCalificaciones(); exportarRegistroNotas();
        return { tablas, anterior: fechaDeEntrega('act1', 'al4'), estado: entrega('act1', 'al4') };
      }, per);
      for (const filas of r.tablas) assert.ok(filas.some((fila) => fila.includes('2026-11-23')));
      assert.strictEqual(r.anterior, ''); assert.strictEqual(r.estado, 'E');
    } finally { await app.close(); }
  });

  await prueba('Entregas y nota por lote: alimentan pendientes y comunicados; el lote respeta notas existentes', async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    await sembrar(w);
    const per = await sembrarPlanilla(w);
    const r = await w.evaluate((per) => {
      ui.cal = { grupoId: 'g1', areaId: 'a1', periodoId: per, pestana: 'entregas' }; ui.ent = null; ir('calificaciones');
      ui.ent.actId = 'act1';
      marcarEntrega('act1', 'al2', 'N'); marcarEntrega('act1', 'al3', 'T');
      entregasTodos('E');
      const estados = ['al0', 'al2', 'al3', 'al4'].map((x) => entrega('act1', x));
      ui.ent.nota = '4.5'; ui.ent.a = 'E'; ui.ent.respetar = true; aplicarNotaLote();
      const tras = ['al0', 'al1', 'al4', 'al2'].map((x) => S.notas.act1[x] ?? null);
      ui.ent.sel = { al2: true }; ui.ent.nota = '1'; ui.ent.a = 'seleccionados'; aplicarNotaLote();
      ui.com = null; ui.com = contextoCom(); ui.com.grupoId = 'g1'; ui.com.areaId = 'a1'; ui.com.periodoId = per;
      const v = variablesComunicado(ui.com, porId(S.alumnos, 'al2'));
      return { estados, tras, al2: S.notas.act1.al2, pendientes: v.pendientes, html: !!document.querySelector('.asis') };
    }, per);
    await esperarGuardado(w);
    assert.deepStrictEqual(r.estados, ['E', 'N', 'T', 'E']);
    assert.deepStrictEqual(r.tras, [3, 4, 4.5, null], 'el lote no debe pisar notas ni tocar a quien no entregó');
    assert.strictEqual(r.al2, 1);
    assert.strictEqual(r.pendientes, 2, 'act1 (no entregó) y act2 (fecha cumplida sin nota)');
    assert.ok(registroDe(dir).some((x) => x.o === 'lote' && x.despues === 4.5));
    await app.close();
    assert.deepStrictEqual(errores, []);
  });

  await prueba('Mi clase ahora, resumen semanal y proyección de la sesión', async () => {
    const { app, w, errores } = await abrir(nuevaCarpeta());
    await sembrar(w);
    await sembrarPlanilla(w);
    const r = await w.evaluate(() => {
      const hoy = hoyISO();
      S.planeaciones.push({ id: 'p1', titulo: 'Fracciones', grupoId: 'g1', areaId: 'a1', objetivo: 'Comparar fracciones', sesiones: [{ ...nuevaSesion(hoy), id: 's1', titulo: 'Sesión 1', exploracion: 'Nota privada del docente', exploracionAlumno: 'Compara estas fracciones', practica: 'Taller' }] });
      S.pendientes.push({ id: 'pe1', texto: 'Llevar regletas', fecha: hoy, hecho: false });
      ir('inicio');
      const semana = document.querySelector('details.semana').textContent;
      const alertasInicio = document.querySelector('.alertas').textContent;
      const pendientesInicio = document.querySelector('.pend-lista').textContent;
      S.horario = { sabado: true, bloques: [{ id: 'actual', inicio: '00:00', fin: '24:00' }], celdas: {
        [diaSemana(hoy) + '|actual']: { grupoId: 'g1', areaId: 'a1' }
      } };
      abrirMiClase();
      abrirCierreClase();
      document.getElementById('mc-recuento').value = 'Terminamos la comparación de fracciones';
      document.getElementById('mc-retomar').value = 'Retomar con regletas';
      document.querySelector('#modal .primario').click();
      if (ultimoRecuento({ grupoId: 'g1', areaId: 'a1', fecha: sumarDias(hoy, 1) })?.pendiente !== 'Retomar con regletas') throw new Error('No se recuperó el cierre');
      if (ultimoRecuento({ grupoId: 'g1', areaId: 'otra', fecha: sumarDias(hoy, 1) })) throw new Error('Se mezclaron áreas');
      mcTodosPresentes(); mcAsistencia('al0'); // P → A
      mcMomento('p1', 's1', 'exploracion', true);
      proyectarClase(); moverProyeccion(1); const diapo = document.querySelector('#proyeccion .proy-texto').textContent; cerrarProyeccion();
      return { semana, alertasInicio, pendientesInicio, asis: S.asistencia['g1|a1'][hoy].al0, presentes: Object.values(S.asistencia['g1|a1'][hoy]).filter((x) => x === 'P').length,
        hecho: S.planeaciones.at(-1).sesiones[0].hechos.exploracion, diapo, titulo: document.querySelector('#contenido h1').textContent };
    });
    await app.close();
    assert.match(r.semana, /Tu semana/);
    assert.match(r.alertasInicio, /Taller/);
    assert.match(r.pendientesInicio, /Llevar regletas/);
    assert.doesNotMatch(r.semana, /Taller|Llevar regletas/);
    assert.strictEqual(r.asis, 'A');
    assert.strictEqual(r.presentes, 24);
    assert.ok(r.hecho);
    assert.strictEqual(r.diapo, 'Compara estas fracciones');
    assert.match(r.titulo, /7° – A · Matemáticas/);
    assert.deepStrictEqual(errores, []);
  });

  await prueba('Banco de preguntas: reúne sin repetir y arma pruebas', async () => {
    const { app, w, errores } = await abrir(nuevaCarpeta());
    await sembrar(w);
    const r = await w.evaluate(() => {
      const q = (id, e) => ({ id, tipo: 'multiple', contexto: '', enunciado: e, opciones: ['1', '2', '3', '4'], correcta: 'B', competencia: 'Razonamiento' });
      S.pruebas.push({ id: 'pA', titulo: 'A', tipo: 'prueba', areaId: 'a1', grado: 7, grupoId: '', preguntas: [q('q1', '¿Cuánto es 1+1?'), q('q2', '¿Cuánto es 2+2?')], respuestas: {} });
      S.pruebas.push({ id: 'pB', titulo: 'B', tipo: 'prueba', areaId: 'a1', grado: 7, grupoId: '', preguntas: [q('q3', '¿Cuánto es  1+1?'), q('q4', '¿Cuánto es 3+3?')], respuestas: {} });
      const total = bancoPreguntas().length;
      abrirBancoPreguntas(); ui.bq.sel = { q1: true, q4: true }; usarSeleccionBanco();
      const nueva = S.pruebas.at(-1);
      abrirBancoPreguntas('pA'); ui.bq.sel = { q4: true }; usarSeleccionBanco();
      return { total, nueva: nueva.preguntas.map((x) => x.enunciado), idsNuevos: nueva.preguntas.every((x) => !['q1', 'q4'].includes(x.id)), pA: porId(S.pruebas, 'pA').preguntas.length, vista: ui.vista };
    });
    await app.close();
    assert.strictEqual(r.total, 3, 'la pregunta repetida debe aparecer una sola vez');
    assert.deepStrictEqual(r.nueva, ['¿Cuánto es 1+1?', '¿Cuánto es 3+3?']);
    assert.ok(r.idsNuevos);
    assert.strictEqual(r.pA, 3);
    assert.strictEqual(r.vista, 'pruebaEditor');
    assert.deepStrictEqual(errores, []);
  });

  await prueba('Material con IA desde una sesión: guía, quiz de salida y rúbrica', async () => {
    const { app, w, errores } = await abrir(nuevaCarpeta());
    await sembrar(w);
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('ia:sugerir');
      ipcMain.handle('ia:sugerir', (_e, p) => (p.tarea === 'rubrica'
        ? { ok: true, datos: { nombre: 'Rúbrica – Taller de fracciones', producto: 'Taller', criterios: [{ nombre: 'Representa fracciones', descriptores: ['a', 'b', 'c', 'd'] }, { nombre: 'Compara', descriptores: ['e', 'f', 'g', 'h'] }] } }
        : { ok: false, error: 'no simulado' }));
    });
    const r = await w.evaluate(async () => {
      S.config.ia.claves.anthropic = 'sk-prueba';
      S.planeaciones.push({ id: 'p1', titulo: 'Fracciones', grupoId: 'g1', areaId: 'a1', objetivo: 'Comparar fracciones', sesiones: [{ ...nuevaSesion(hoyISO()), id: 's1', titulo: 'Sesión 1', exploracion: 'Pregunta', practica: 'Taller' }] });
      dialogoMaterialSesion('p1', 's1');
      materialGuia('p1', 's1');
      const guia = { tipo: ui.ficha.tipo, det: document.getElementById('fia-det').value };
      dialogoMaterialSesion('p1', 's1');
      materialQuiz('p1', 's1');
      const quiz = { titulo: S.pruebas.at(-1).titulo, mult: document.getElementById('pia-mult').value, grupo: S.pruebas.at(-1).grupoId };
      dialogoMaterialSesion('p1', 's1');
      await materialRubrica('p1', 's1');
      const rub = S.rubricas.at(-1);
      return { guia, quiz, rub: { nombre: rub.nombre, crit: rub.criterios.length, desc: rub.descriptores[rub.criterios[0].id] } };
    });
    await app.close();
    assert.strictEqual(r.guia.tipo, 'guia');
    assert.match(r.guia.det, /Objetivo: Comparar fracciones[\s\S]*Exploración: Pregunta/);
    assert.deepStrictEqual(r.quiz, { titulo: 'Quiz de salida – Sesión 1', mult: '5', grupo: 'g1' });
    assert.deepStrictEqual(r.rub.crit, 2);
    assert.strictEqual(r.rub.nombre, 'Rúbrica – Taller de fracciones');
    assert.deepStrictEqual(r.rub.desc.length, 4);
    assert.deepStrictEqual(errores, []);
  });

  await prueba('La prueba y el celular del docente comparten puerto al abrirse juntos', async () => {
    const {app,w} = await abrir(nuevaCarpeta());
    try {
      await sembrar(w);
      const [docente,examen] = await w.evaluate(() => Promise.all([
        activarCelular(true),
        api.qrIniciar({prueba:{titulo:'Prueba de red',preguntas:[]},alumnos:[],grupo:'A'}),
      ]));
      assert.ok(docente.ok && examen.ok);
      assert.strictEqual(docente.puerto,examen.puerto);
      const base = 'http://127.0.0.1:' + examen.puerto;
      assert.strictEqual((await fetch(base + '/cel')).status,200);
      const info = await (await fetch(base + '/api/info?c=' + examen.codigo)).json();
      assert.strictEqual(info.titulo,'Prueba de red');
      const actual = await w.evaluate(() => api.conexionAula('prueba'));
      assert.strictEqual(actual.codigo,examen.codigo);
      await w.evaluate(() => api.qrDetener());
      assert.strictEqual((await fetch(base + '/cel')).status,200);
    } finally { await app.close(); }
  });

  await prueba('Celular: entregas, fotos de trabajos para la retroalimentación y hoja de respuestas ilegible', async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    await sembrar(w);
    const per = await sembrarPlanilla(w);
    await w.evaluate((id) => {
      Object.assign(porId(S.config.periodos, id), { inicio: hoyISO(), fin: hoyISO() });
    }, per);
    await w.evaluate(() => { dialogoVincularCelular(); return generarVinculo(); });
    const { puerto, pin } = await w.evaluate(() => ({ puerto: CEL.conexion.puerto, pin: CEL.pin }));
    const contexto = await w.evaluate(() => ({anio:S.config.anio,contextoAnio:S.config.identidadAnio}));
    const post = async (accion, cuerpo) => { const r = await fetch(`http://127.0.0.1:${puerto}/cel/api/${accion}`, { method: 'POST', body: JSON.stringify({...contexto,...cuerpo}) }); return { status: r.status, d: await r.json() }; };
    const token = (await post('vincular', { pin })).d.token;
    const ini = await post('inicio', { token });
    assert.ok(ini.d.frases.length >= 3, 'las frases rápidas llegan al celular');
    assert.strictEqual((await post('entrega',{token,contextoAnio:'otro-anio',actividadId:'act1',alumnoId:'al5',estado:'N'})).status,409);
    assert.strictEqual((await post('entrega', { token, actividadId: 'act1', alumnoId: 'al5', estado: 'N' })).status, 200);
    const cl = await post('clase', { token, grupoId: 'g1', areaId: 'a1', fecha: ini.d.fecha });
    assert.strictEqual(cl.d.entregas.act1.al5, 'N');
    const entregaMovil = { token, actividadId: 'act1', alumnoId: 'al5', estado: 'E', estadoAnterior: 'N', fecha: '2026-11-23' };
    assert.strictEqual((await post('entrega', entregaMovil)).status, 200);
    assert.strictEqual((await post('entrega', { ...entregaMovil, estadoAnterior: 'E', estado: 'T', fecha: '2026-11-27' })).status, 200);
    const actual = await post('clase', { token, grupoId: 'g1', areaId: 'a1', fecha: ini.d.fecha });
    assert.strictEqual(actual.d.fechasEntregas.act1.al5, '2026-11-23');
    // foto blanca de 400x300 (sin marcas de hoja de respuestas)
    const foto = await w.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#000'; x.fillText('Mi cuento', 20, 40); return c.toDataURL('image/jpeg', 0.8); });
    await w.evaluate(() => { S.pruebas.push({ id: 'pq', titulo: 'Quiz', tipo: 'prueba', grupoId: 'g1', areaId: 'a1', grado: 7, preguntas: [{ id: 'q1', tipo: 'multiple', enunciado: 'x', opciones: ['a', 'b'], correcta: 'A' }], respuestas: {} }); });
    const omr = await post('foto', { token, tipo: 'omr', pruebaId: 'pq', imagen: foto });
    assert.strictEqual(omr.status, 422);
    assert.match(omr.d.error, /marcas/);
    assert.strictEqual((await post('foto', { token, tipo: 'trabajo', grupoId: 'g1', alumnoId: 'al3', actividadId: 'act1', imagen: foto })).status, 200);
    assert.strictEqual((await post('foto', { token, tipo: 'trabajo', grupoId: 'g1', alumnoId: 'al3', imagen: 'data:text/html;base64,PHNjcmlwdD4=' })).status, 400);
    const retro = await w.evaluate(() => { verFotosCelular(); const n = document.querySelectorAll('#modal img').length; retroDesdeFoto(CEL.fotos[0].id); return { n, imagenes: window._retro.imagenes.length, alumno: window._retro.alumnoId, act: window._retro.actId, quedan: CEL.fotos.length }; });
    assert.deepStrictEqual(retro, { n: 1, imagenes: 1, alumno: 'al3', act: 'act1', quedan: 0 });
    // La página del celular muestra la cámara y el botón de entrega
    await app.evaluate(({ BrowserWindow }, url) => { const b = new BrowserWindow({ width: 400, height: 820 }); b.loadURL(url); }, `http://127.0.0.1:${puerto}/cel`);
    const tel = await app.waitForEvent('window', (p) => p.url().includes('/cel'));
    await tel.waitForSelector('#pin');
    const pin2 = await w.evaluate(() => { cerrarModal(); dialogoVincularCelular(); return generarVinculo().then(() => CEL.pin); });
    await tel.fill('#pin', pin2); await tel.click('button:has-text("Vincular")');
    await tel.waitForSelector('text=Otro grupo o fecha'); await tel.click('button:has-text("Abrir")');
    await tel.click('nav >> text=Notas'); await tel.waitForSelector('button.ent');
    await tel.locator('button.ent').first().click();
    await tel.click('nav >> text=Cámara'); await tel.waitForSelector('text=Tomar foto');
    await w.waitForFunction(() => S.entregas.act1?.al0 === 'E', null, { timeout: 10000 });
    await app.close();
    assert.deepStrictEqual(errores, []);
  });

  await prueba('Celular: una hoja de respuestas fotografiada se califica al instante', async () => {
    const { app, w, errores } = await abrir(nuevaCarpeta());
    await sembrar(w);
    await w.evaluate(() => {
      const preguntas = ['A', 'B', 'C', 'D', 'A'].map((c, i) => ({ id: 'q' + i, tipo: 'multiple', enunciado: 'P' + i, opciones: ['1', '2', '3', '4'], correcta: c }));
      S.pruebas.push({ id: 'pq', titulo: 'Quiz', tipo: 'prueba', grupoId: 'g1', areaId: 'a1', grado: 7, preguntas, respuestas: {} });
    });
    // Se dibuja la hoja con las mismas medidas que la hoja impresa (marcas y burbujas), número de lista 04 y
    // respuestas A, B, C, D, B. Se dibuja directamente en una imagen para no depender del tamaño de la pantalla.
    const foto = await w.evaluate(() => {
      const k = 4, c = document.createElement('canvas'); c.width = Math.round(OMR.pagina.ancho * k); c.height = Math.round(OMR.pagina.alto * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      const m = OMR.marcas, g = geometriaOMR(5, 4);
      x.fillStyle = '#000';
      for (const mx of [m.x0, m.x1]) for (const my of [m.y0, m.y1]) x.fillRect((mx - m.lado / 2) * k, (my - m.lado / 2) * k, m.lado * k, m.lado * k);
      const burbuja = (b, llena) => { x.beginPath(); x.arc((m.x0 + b.u) * k, (m.y0 + b.v) * k, (OMR.burbuja / 2) * k, 0, Math.PI * 2); if (llena) x.fill(); else { x.lineWidth = 1; x.strokeStyle = '#444'; x.stroke(); } };
      const prueba = porId(S.pruebas,'pq');
      prueba.loteOMR = crearLoteOMR(prueba,alumnosDe(prueba.grupoId));
      g.id.forEach((fila,i) => fila.forEach((b,d) => burbuja(b,d === [0,0,4][i])));
      g.serie.forEach((col,i) => burbuja(col[+prueba.loteOMR.serie[i]],true));
      g.resp.forEach((fila, i) => fila.forEach((b, j) => burbuja(b, j === 'ABCDB'.charCodeAt(i) - 65)));
      return c.toDataURL('image/jpeg', 0.9);
    });
    await w.evaluate(() => { dialogoVincularCelular(); return generarVinculo(); });
    const { puerto, pin } = await w.evaluate(() => ({ puerto: CEL.conexion.puerto, pin: CEL.pin }));
    const contexto = await w.evaluate(() => ({anio:S.config.anio,contextoAnio:S.config.identidadAnio}));
    const post = async (accion, cuerpo) => { const r = await fetch(`http://127.0.0.1:${puerto}/cel/api/${accion}`, { method: 'POST', body: JSON.stringify({...contexto,...cuerpo}) }); return { status: r.status, d: await r.json() }; };
    const token = (await post('vincular', { pin })).d.token;
    const r = await post('foto', { token, tipo: 'omr', pruebaId: 'pq', imagen: foto });
    const esperado = await w.evaluate(() => nombreAlumno(alumnosDe('g1')[3]));
    const guardada = await w.evaluate(() => porId(S.pruebas, 'pq').respuestas[alumnosDe('g1')[3].id]);
    await app.close();
    assert.strictEqual(r.status, 200, JSON.stringify(r.d));
    assert.strictEqual(r.d.nombre, esperado);
    assert.deepStrictEqual([r.d.correctas, r.d.total], [4, 5]);
    assert.strictEqual(guardada, 'ABCDB');
    assert.deepStrictEqual(errores, []);
  });

  await prueba('El asistente elige módulos y conserva el orden, los menús personales y los datos al reiniciar', async () => {
    const dir = nuevaCarpeta();
    const {app,w,errores} = await abrir(dir);
    try {
      await w.locator('#modal .editor-jornadas').waitFor();
      const paso = texto => w.locator('#modal .pestanas').getByText(texto).click();
      const panel = w.locator('#selector-modulos');
      await paso('Mi menú');
      await panel.getByText('Uso diario').click();
      assert.ok(await panel.locator('[value=asistencia]').isChecked());
      assert.ok(!await panel.locator('[value=gamificacion]').isChecked());
      await panel.getByText('Solo los fijos').click();
      assert.deepStrictEqual(await w.evaluate(()=>vistasMenu().map(v=>v.id)),['inicio','configuracion']);
      await paso('Listo');
      await w.getByText('Ir a Inicio',{exact:true}).click();
      await sembrar(w);
      await w.evaluate(()=>{
        S.config.menusDocente=[{id:'personal1',nombre:'Mi curso',modulos:['grupos']}];
        S.config.menu.orden=['inicio','personal-personal1','asistencia'];
        abrirAsistente();
      });
      await paso('Mi menú');
      await panel.getByText('Mostrar todos').click();
      assert.strictEqual(await panel.locator('input:not(:checked)').count(),0);
      await paso('Periodos');
      await paso('Mi menú');
      await panel.getByText('Recuperar mi selección inicial').click();
      assert.strictEqual(await panel.locator('input:checked').count(),1);
      await panel.getByRole('button',{name:'Marcar grupo · Gestionar grupos',exact:true}).click();
      await panel.locator('[value=grupos]').uncheck();
      await w.getByText('Terminar después').click();
      await esperarGuardado(w);
      assert.deepStrictEqual(errores,[]);
    } finally { await app.close(); }
    const segunda = await abrir(dir);
    try {
      const v = segunda.w;
      const estado = await v.evaluate(()=>[vistasMenu().map(x=>x.id),S.alumnos.length]);
      assert.deepStrictEqual(estado,[['inicio','personal-personal1','asistencia','diario','comunicados','configuracion'],25]);
      await v.evaluate(()=>irAConfig('apariencia'));
      await v.getByText('Elegir módulos por grupo').click();
      await v.locator('#selector-modulos [value=grupos]').check();
      await v.locator('#modal').getByText('Listo',{exact:true}).click();
      assert.ok(await v.evaluate(()=>vistaVisible('grupos') && S.alumnos.length===25));
      assert.deepStrictEqual(segunda.errores,[]);
    } finally { await segunda.app.close(); }
  });

  terminar();
})();
