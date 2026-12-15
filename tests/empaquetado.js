// Abre el programa ya empaquetado (como lo instala el docente) y comprueba que arranca, guarda y crea la base de datos.
// Uso: node tests/empaquetado.js <ejecutable>   (p. ej. dist/win-unpacked/Tiza.exe o dist/linux-unpacked/planeador-docente)
// Detecta errores que las demás pruebas no ven, como un archivo que falta en la lista del instalador.
const { _electron } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const exe = path.resolve(process.argv[2] || '');
  if (!fs.existsSync(exe)) throw new Error('No existe el ejecutable: ' + exe);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tiza-empaquetado-'));
  const app = await _electron.launch({ executablePath: exe, args: ['--no-sandbox'], env: { ...process.env, PLANEADOR_DATA_DIR: dir, TIZA_LLAVE_PLANA: '1' } });
  const w = await app.firstWindow({ timeout: 60000 });
  const errores = [];
  w.on('pageerror', (e) => errores.push(e.message));
  await w.waitForFunction(() => typeof S !== 'undefined' && S, null, { timeout: 60000 });
  const r = await w.evaluate(async (enWindows) => {
    cerrarModal();
    S.config.institucion = 'IE Empaquetada';
    guardar(); await new Promise((ok) => setTimeout(ok, 600)); await cadenaGuardado;
    for (const v of Object.keys(RENDERS).filter((k) => !k.endsWith('_despues'))) ir(v, {});
    S.config.voz = { proveedor: 'gemini', modelo: 'modelo-de-prueba' }; // configuración anterior a la elección de modo
    ir('configuracion', {});
    const selectorVoz = document.getElementById('voz-modo');
    if (selectorVoz?.value !== (enWindows ? 'windows' : 'ia')) throw new Error('Modo de dictado predeterminado incorrecto');
    if (typeof api.activarDictadoWindows !== 'function') throw new Error('Falta la integración con el dictado de Windows');
    const comprobarAtajo = (atajo) => {
      const campo = document.createElement('textarea');
      document.body.appendChild(campo);
      campo.focus();
      if (!botonVoz().title.includes(atajo)) throw new Error('Atajo incorrecto en el micrófono: ' + botonVoz().title);
      campo.remove();
    };
    comprobarAtajo(enWindows ? 'Windows + H' : 'Ctrl + Shift + D');
    selectorVoz.value = 'ia';
    selectorVoz.dispatchEvent(new Event('change', { bubbles: true }));
    if (modoVoz() !== 'ia' || proveedorVoz() !== 'gemini' || S.config.voz.modelo !== 'modelo-de-prueba') {
      throw new Error('No se conservó el proveedor de transcripción al elegir dictado con IA');
    }
    comprobarAtajo('Ctrl + Shift + D');
    const ial = await api.iaLocalEstado(); // el módulo de la IA local va en el instalador
    if (!ial || !ial.modelos) throw new Error('La IA local no responde en el programa empaquetado');
    const nucleo=await api.iaLocalComprobarNucleo();
    if(!nucleo.ok||!nucleo.estado.nucleo?.pid)throw Error('Núcleo empaquetado no arranca: '+nucleo.error);
    const detener=await api.iaLocalDetenerNucleo();if(!detener.ok)throw Error(detener.error);
    return { version: (await api.infoVersion()).version, empaquetado: !!(await api.infoVersion()).instalada || !!(await api.infoVersion()).portable };
  }, process.platform === 'win32');
  await app.close();
  if (!fs.existsSync(path.join(dir, 'tiza.db'))) throw new Error('No se creó la base de datos');
  // Windows: las bibliotecas de Visual C++ para el motor de la IA local van en el instalador
  if (process.platform === 'win32') {
    require('node:child_process').execFileSync(path.join(path.dirname(exe), 'resources', 'DictadoTiza.exe'), ['--comprobar'], { timeout: 10000 });
    const vc = path.join(path.dirname(exe), 'resources', 'vcrt');
    for (const f of ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll']) if (!fs.existsSync(path.join(vc, f))) throw new Error('Falta ' + f + ' en el instalador (resources/vcrt)');
  }
  if (errores.length) throw new Error('Errores en la interfaz: ' + errores.join(' | '));
  console.log(`✓ Programa empaquetado ${r.version}: abre, muestra todas las pantallas y guarda en la base de datos`);
})().catch((e) => { console.error('✗ El programa empaquetado no funciona: ' + e.message.split('\n')[0]); process.exit(1); });
