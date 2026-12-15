// IA local de verdad: instala el motor llama.cpp y un modelo pequeño desde una carpeta (como una USB), genera una
// sugerencia sin internet, rechaza un archivo alterado y se desinstala. Necesita los archivos en TIZA_IA_LOCAL_CACHE
// (las pruebas de GitHub los descargan y los guardan en caché; ver .github/workflows/pruebas.yml).
const { fs, path, assert, abrir, esperarGuardado, nuevaCarpeta, prueba, sembrar, terminar } = require('./util');

const CACHE = process.env.TIZA_IA_LOCAL_CACHE;
const MOTOR = process.platform === 'win32' ? 'llama-b12815-bin-win-cpu-x64.zip' : 'llama-b12815-bin-ubuntu-x64.tar.gz';
const MODELO = 'Qwen3-0.6B-Q8_0.gguf';

(async () => {
  if (!CACHE || !fs.existsSync(path.join(CACHE, MOTOR)) || !fs.existsSync(path.join(CACHE, MODELO))) {
    console.log(`– IA local: se omite (faltan ${MOTOR} y ${MODELO} en TIZA_IA_LOCAL_CACHE)`);
    return terminar();
  }

  await prueba('IA local: se instala desde una carpeta, genera una planeación sin internet y se desinstala', async () => {
    const dir = nuevaCarpeta();
    const { app, w, errores } = await abrir(dir);
    await sembrar(w);
    // Instalar desde una carpeta (como una USB): se copia y se verifica la huella de cada archivo
    await app.evaluate(({ dialog }, ruta) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [ruta] }); }, CACHE);
    await w.evaluate(() => { cerrarModal(); S.config.ia = { ...S.config.ia, proveedor: 'local' }; irAConfig('ia'); });
    await w.waitForFunction(() => IA_LOCAL.estado && !IA_LOCAL.estado.instalado, null, { timeout: 15000 });
    await w.evaluate(() => instalarIALocal('prueba', true));
    const est = await w.evaluate(() => IA_LOCAL.estado);
    assert.ok(est.instalado, 'no quedó instalada');
    assert.strictEqual(await w.evaluate(() => S.config.ia.proveedor), 'local');
    // Probar conexión y generar una planeación real con el motor local
    await w.evaluate(() => {
      window.fasesDePrueba = [];
      api.alEstadoSolicitudLocal(({ fase }) => window.fasesDePrueba.push(fase));
    });
    const prob = await w.evaluate(() => api.sugerirIA({ ia: S.config.ia, tarea: 'prueba', contexto: '' }));
    assert.ok(prob.ok, 'probar conexión: ' + prob.error);
    const nucleo=await w.evaluate(()=>api.iaLocalEstado());assert.ok(nucleo.nucleo?.pid&&nucleo.nucleo.running,'El motor debe estar en el núcleo independiente.');
    // Un proceso Node distinto (como otro programa de escritorio) usa el mismo motor real.
    const {createClient}=require('../nucleo-ia'),otro=createClient({root:path.join(dir,'nucleo-pruebas')});
    const exe=process.platform==='win32'?path.join(dir,'ia-local','motor-b12815','llama-server.exe'):path.join(dir,'ia-local','motor-b12815','llama-b12815','llama-server');
    const respuesta=await otro.chat({engine:exe,model:path.join(dir,'ia-local','archivos',MODELO)},{messages:[{role:'system',content:'Devuelve solo JSON.'},{role:'user',content:'Responde exactamente {"ok":true}'}],stream:false,max_tokens:60},AbortSignal.timeout(60000));
    assert.ok(respuesta.ok,'Segundo cliente: '+respuesta.status);
    const json=await respuesta.json();assert.ok(json.choices?.[0]?.message?.content);
    const compartido=await otro.status();assert.equal(compartido.pid,nucleo.nucleo.pid);assert.equal(compartido.enginePid,nucleo.nucleo.enginePid);
    await w.waitForFunction(() => window.fasesDePrueba.includes('Respuesta lista'));
    assert.ok(await w.evaluate(() => window.fasesDePrueba.some((f) => f.startsWith('Generando la respuesta'))), 'faltó el avance real de la generación');
    const id = await w.evaluate(() => {
      nuevaPlaneacion(); document.getElementById('m-titulo').value = 'Fracciones equivalentes'; crearPlaneacion(); cerrarModal();
      return S.planeaciones.at(-1).id;
    });
    const t0 = Date.now();
    await w.evaluate(async (id) => { dialogoIA(id); document.querySelectorAll('.m-ia').forEach((c) => { c.checked = c.value === 'objetivo'; }); document.getElementById('m-ia-crit').checked = false; document.getElementById('m-ia-ses').checked = false; await ejecutarIA(id); }, id);
    const p = await w.evaluate((id) => ({ objetivo: porId(S.planeaciones, id).objetivo, error: document.getElementById('m-ia-error')?.textContent || '' }), id);
    assert.ok(p.objetivo && p.objetivo.length > 10, `la IA local no llenó el objetivo (${p.error})`);
    console.log(`    objetivo generado en ${Date.now() - t0} ms: ${p.objetivo.slice(0, 90)}…`);
    // Imágenes: aviso claro
    const img = await w.evaluate(() => api.sugerirIA({ ia: S.config.ia, tarea: 'retro', contexto: 'x', imagenes: [{ tipo: 'image/png', datos: 'AA==' }] }));
    assert.ok(!img.ok && /imágenes/.test(img.error));
    // Quitar: se borra todo
    await w.evaluate(() => { window.confirmar = async () => true; return quitarIALocal(); });
    await esperarGuardado(w);
    const fin = await w.evaluate(async () => ({ estado: await api.iaLocalEstado(), proveedor: S.config.ia.proveedor }));
    await app.close();
    assert.ok(!fin.estado.instalado);
    assert.notStrictEqual(fin.proveedor, 'local');
    assert.ok(!fs.existsSync(path.join(dir, 'ia-local')), 'no se borró la carpeta de la IA local');
    assert.deepStrictEqual(errores, []);
  }, 300); // Incluye copia y verificación de 639 MB, arranque e inferencia real.

  await prueba('IA local: un archivo alterado (mismo tamaño, contenido distinto) se rechaza y se borra', async () => {
    const dir = nuevaCarpeta();
    const usb = nuevaCarpeta();
    fs.copyFileSync(path.join(CACHE, MOTOR), path.join(usb, MOTOR));
    const b = fs.readFileSync(path.join(usb, MOTOR)); b[b.length - 100] ^= 0xff; fs.writeFileSync(path.join(usb, MOTOR), b);
    const { app, w } = await abrir(dir);
    await app.evaluate(({ dialog }, ruta) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [ruta] }); }, usb);
    // Sin la caché de pruebas, solo con la USB alterada
    let r;try{r=await w.evaluate(() => api.iaLocalInstalar({ modelo: 'prueba', desdeCarpeta: true }));}finally{await app.close();}
    assert.ok(!r.ok && /no coincide con el original/.test(r.error), 'aceptó un archivo alterado: ' + JSON.stringify(r));
    assert.ok(!fs.readdirSync(path.join(dir, 'ia-local', 'archivos')).some((f) => f.startsWith('llama')), 'el archivo alterado quedó guardado');
  });

  terminar();
})();
