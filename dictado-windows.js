// Envía Windows + H únicamente mientras la ventana de Tiza esté en primer plano.
const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');
const ejecutar = promisify(execFile);

const codigo = `
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class DictadoTiza {
    [StructLayout(LayoutKind.Sequential)]
    struct Entrada {
        public uint tipo;
        public Datos datos;
    }

    [StructLayout(LayoutKind.Explicit)]
    struct Datos {
        [FieldOffset(0)] public Tecla tecla;
        [FieldOffset(0)] public Raton raton;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Tecla {
        public ushort virtualKey, scan;
        public uint flags, tiempo;
        public UIntPtr extra;
    }

    // La unión INPUT de Windows debe tener espacio para MOUSEINPUT.
    [StructLayout(LayoutKind.Sequential)]
    struct Raton {
        public int x, y;
        public uint datos, flags, tiempo;
        public UIntPtr extra;
    }

    [DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    static extern short GetAsyncKeyState(int tecla);
    [DllImport("user32.dll", SetLastError = true)]
    static extern uint SendInput(uint cantidad, Entrada[] entradas, int tamano);

    static Entrada Evento(ushort tecla, bool soltar) {
        return new Entrada {
            tipo = 1,
            datos = new Datos {
                tecla = new Tecla { virtualKey = tecla, flags = (tecla == 0x5B ? 1u : 0u) | (soltar ? 2u : 0u) }
            }
        };
    }

    static bool ModificadoresPulsados() {
        return ((GetAsyncKeyState(0x10) | GetAsyncKeyState(0x11) | GetAsyncKeyState(0x12)
            | GetAsyncKeyState(0x5B) | GetAsyncKeyState(0x5C)) & 0x8000) != 0;
    }

    public static bool Abrir(long ventana) {
        IntPtr objetivo = new IntPtr(ventana);
        for (int i = 0; i < 50 && GetForegroundWindow() == objetivo && ModificadoresPulsados(); i++)
            Thread.Sleep(20);
        if (GetForegroundWindow() != objetivo || ModificadoresPulsados()) return false;

        Entrada[] teclas = { Evento(0x5B, false), Evento(0x48, false), Evento(0x48, true), Evento(0x5B, true) };
        int tamano = Marshal.SizeOf(typeof(Entrada));
        uint enviadas = SendInput((uint)teclas.Length, teclas, tamano);
        if (enviadas == teclas.Length) return true;
        if (enviadas > 0)
            SendInput(2, new[] { Evento(0x48, true), Evento(0x5B, true) }, tamano);
        return false;
    }
}
`;

async function abrirDictadoWindows(ventana) {
  const identificador = ventana.getNativeWindowHandle();
  const hwnd = identificador.length === 8 ? identificador.readBigInt64LE() : BigInt(identificador.readInt32LE());
  const comando = `$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
${codigo}
'@
if (-not [DictadoTiza]::Abrir(${hwnd})) { exit 1 }`;
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  await ejecutar(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(comando, 'utf16le').toString('base64')], {
    windowsHide: true,
    timeout: 10000,
  });
}

module.exports = { abrirDictadoWindows };
