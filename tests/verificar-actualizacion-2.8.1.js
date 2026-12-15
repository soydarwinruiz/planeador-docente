const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { _electron } = require('playwright-core');

const exe = process.env.TIZA_UPGRADE_EXE;
const resources = path.join(path.dirname(exe), 'resources');
const asar = path.join(resources, 'app.asar');
const profile = path.join(process.env.APPDATA, 'Planeador Docente');

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

async function open(version) {
  const app = await _electron.launch({ executablePath: exe, args: ['--no-sandbox'], timeout: 30000 });
  try {
    const window = await app.firstWindow({ timeout: 30000 });
    await window.waitForFunction(() => typeof S !== 'undefined' && S, null, { timeout: 30000 });
    const info = await window.evaluate(() => api.infoVersion());
    assert.equal(info.version, version);
    assert.equal(info.instalada, true);
    assert.equal(info.portable, false);
    const dataPath = await app.evaluate(({ app }) => app.getPath('userData'));
    assert.equal(path.resolve(dataPath).toLowerCase(), path.resolve(profile).toLowerCase());
    return { app, window };
  } catch (error) {
    await app.close();
    throw error;
  }
}

async function snapshot(window) {
  return window.evaluate(async () => {
    const archive = (await api.aniosListar()).find(a => a.institucion === 'IE Actualización');
    const archived = archive && await api.aniosLeer(archive.id);
    return {
      institution: S.config.institucion,
      group: S.grupos.find(g => g.id === 'g-prueba')?.nombre,
      student: S.alumnos.find(a => a.id === 'al-prueba')?.nombres,
      grade: nota('act-nota', 'al-prueba'),
      attendance: S.asistencia['g-prueba|area-prueba']?.['2026-10-20']?.['al-prueba'],
      delivery: entrega('act-entrega', 'al-prueba'),
      date: fechaDeEntrega('act-entrega', 'al-prueba'),
      pendingGrade: porCalificar('act-entrega', 'al-prueba'),
      trash: S.papelera.some(e => e.ops.some(o => o.id === 'evento-prueba')),
      archive: archived?.notas?.['act-nota']?.['al-prueba'],
    };
  });
}

async function verify() {
  assert.equal(process.platform, 'win32');
  assert(!process.env.PLANEADOR_DATA_DIR && !process.env.TIZA_LLAVE_PLANA);
  assert(!fs.existsSync(path.join(profile, 'tiza.db')), 'El runner ya tiene una base de datos');
  const oldApp = sha256(asar);
  const { app: old, window } = await open('2.8.0');
  let saved;
  try {
    await window.evaluate(async () => {
      cerrarModal();
      Object.assign(S.config, { institucion: 'IE Actualización', configurado: true });
      S.areas.push({ id: 'area-prueba', nombre: 'Matemáticas' });
      S.grupos.push({ id: 'g-prueba', grado: 7, nombre: '7 A', areas: [{ areaId: 'area-prueba', horas: 4 }] });
      S.alumnos.push({ id: 'al-prueba', grupoId: 'g-prueba', nombres: 'Lina', apellidos: 'Prueba', activo: true });
      const pl = obtenerPlanilla('g-prueba', 'area-prueba', S.config.periodos[0].id);
      pl.criterios = [{ id: 'talleres', nombre: 'Talleres', peso: 100, actividades: [
        { id: 'act-nota', nombre: 'Primera actividad', fecha: '2026-10-20' },
        { id: 'act-entrega', nombre: 'Segunda actividad', fecha: '2026-10-21' },
      ] }];
      registrarNota('act-nota', 'al-prueba', 4.25);
      registrarEntrega('act-entrega', 'al-prueba', 'T', '2026-10-22');
      S.asistencia['g-prueba|area-prueba'] = { '2026-10-20': { 'al-prueba': 'P' } };
      S.eventos.push({ id: 'evento-prueba', titulo: 'Evento eliminado', fecha: '2026-10-24', tipo: 'evento' });
      iniciarPapelera('Evento de prueba');
      S.eventos.pop();
      guardar();
    });
    await window.waitForFunction(() => !temporizadorGuardado);
    await window.evaluate(async () => {
      await cadenaGuardado;
      if (reintentoGuardado.n) throw new Error('No se guardaron los datos de prueba');
      const result = await api.aniosArchivar(textoEstado());
      if (!result.ok) throw new Error(result.error || 'No se archivó el año');
    });
    saved = await snapshot(window);
    assert.deepEqual(saved, {
      institution: 'IE Actualización', group: '7 A', student: 'Lina', grade: 4.25, attendance: 'P',
      delivery: 'T', date: '2026-10-22', pendingGrade: true, trash: true, archive: 4.25,
    });
    const key = JSON.parse(fs.readFileSync(path.join(profile, 'llave.dat'), 'utf8'));
    assert.equal(key.modo, 'windows');
    console.log('2.8.0 guardó los datos en el perfil predeterminado con la clave protegida por Windows');

    const notice = window.locator('#banda-act');
    await notice.waitFor({ timeout: 45000 });
    assert.match(await notice.innerText(), /2\.8\.1/);
    console.log('La aplicación detectó 2.8.1 al iniciar, sin una búsqueda manual');
    await notice.click();
    await window.locator('#estado-act').getByRole('button', { name: 'Descargar e instalar' }).click();
    await window.waitForFunction(() => ['lista', 'error'].includes(estadoAct.fase), null, { timeout: 180000 });
    const state = await window.evaluate(() => estadoAct);
    assert.equal(state.fase, 'lista', state.error);
    assert.equal(state.version, '2.8.1');
    const download = path.join(process.env.LOCALAPPDATA, 'planeador-docente-updater', 'pending', 'Tiza-Setup-2.8.1.exe');
    assert.equal(sha256(download), '913e719bc86c233055422314b09c30480de670765a73bf27784ce8ee97474b2b');
    console.log('El botón descargó el instalador publicado y su huella SHA-256 coincidió');
  } finally {
    await old.close();
  }

  let replaced = false;
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    try { replaced = fs.statSync(asar).size > 0 && sha256(asar) !== oldApp; } catch (error) {
      if (!['ENOENT', 'EBUSY', 'EPERM'].includes(error.code)) throw error;
    }
    if (replaced && fs.existsSync(exe)) break;
    await pause(1500);
  }
  assert(replaced, 'El actualizador no reemplazó la aplicación al cerrar 2.8.0');
  const { app, window: updated } = await open('2.8.1');
  try {
    assert.deepEqual(await snapshot(updated), saved, 'Los datos no coinciden después de actualizar');
    assert(fs.existsSync(path.join(profile, 'tiza.db')));
    console.log('2.8.1 abrió el mismo perfil y conservó institución, grupo, estudiante, nota, asistencia, entrega con fecha, papelera activa y año archivado');
  } finally {
    await app.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
