const path = require('node:path');
const { promisify } = require('node:util');
const ejecutar = promisify(require('node:child_process').execFile);

async function abrirDictadoWindows(ventana) {
  const { app } = require('electron');
  const exe = app.isPackaged ? path.join(process.resourcesPath, 'DictadoTiza.exe')
    : await require('./scripts/preparar-dictado').compilar();
  const id = ventana.getNativeWindowHandle();
  const hwnd = id.length === 8 ? id.readBigInt64LE() : id.readInt32LE();
  await ejecutar(exe, [String(hwnd)], { windowsHide: true, timeout: 5000 });
}

module.exports = { abrirDictadoWindows };
