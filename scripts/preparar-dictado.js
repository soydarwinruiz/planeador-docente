// Compila en Windows antes de empaquetar. En desarrollo reutiliza el binario vigente.
const fs = require('node:fs/promises');
const path = require('node:path');
const ejecutar = require('node:util').promisify(require('node:child_process').execFile);

async function compilar() {
  const fuente = path.join(__dirname, 'DictadoTiza.cs');
  const dir = path.join(__dirname, '..', 'build', 'dictado');
  const exe = path.join(dir, 'DictadoTiza.exe');
  const salida = await fs.stat(exe).catch(() => null);
  if (salida && salida.mtimeMs >= (await fs.stat(fuente)).mtimeMs) return exe;
  await fs.mkdir(dir, { recursive: true });
  const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  await ejecutar(csc, ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/out:' + exe, fuente], { windowsHide: true });
  return exe;
}

module.exports = async (contexto) => {
  if (contexto.electronPlatformName === 'win32') await compilar();
};
module.exports.compilar = compilar;
