// Se usa en el editor, en el servidor y en el navegador del participante.
// Los saltos solo avanzan. Solo cuentan las preguntas del recorrido elegido.
function recorridoActividad(preguntas, respuestas) {
  const ruta = [];
  for (let i = 0; i < preguntas.length; i++) {
    const q = preguntas[i];
    ruta.push(q);
    if (q.tipo !== 'decision') continue;
    const v = respuestas[q.id];
    if (v == null || v === '') break;
    const salto = (q.saltos || [])[v];
    if (salto === 'fin') break;
    const j = preguntas.findIndex(x => x.id === salto);
    if (j > i) i = j - 1;
  }
  return ruta;
}
function respuestaCompleta(q, v) {
  if (Array.isArray(v)) {
    if (q.tipo === 'varias') return v.length > 0;
    if (q.tipo === 'zona') return v.length === 2;
    const n = q.tipo === 'huecos' ? q.enunciado.split('___').length - 1 : q.opciones.length;
    return v.length === n && v.every(x => String(x).trim() !== '');
  }
  return v != null && String(v).trim() !== '';
}
// Los índices de elección viajan como cadenas, las secuencias como listas de textos.
function valorActividadValido(q, v) {
  if (v === '') return true;
  const opcion = x => typeof x === 'string' && q.opciones.some((_,i) => String(i) === x);
  const unica = a => new Set(a).size === a.length;
  switch (q.tipo) {
    case 'abierta': case 'salida': case 'corta':
      return typeof v === 'string' && v.length <= 3000;
    case 'desliza':
      return typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) && +v >= q.min && +v <= q.max;
    case 'zona':
      return Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(x) && x >= 0 && x <= 100);
    case 'varias':
      return Array.isArray(v) && unica(v) && v.every(opcion);
    case 'orden': case 'secuencia':
      return Array.isArray(v) && unica(v) && v.length <= q.opciones.length && v.every(x => q.opciones.includes(x));
    case 'pares':
      return Array.isArray(v) && v.length === q.opciones.length && v.every(x => x === '' || q.pares.includes(x));
    case 'huecos':
      return Array.isArray(v) && v.length === q.enunciado.split('___').length - 1 && v.every(x => typeof x === 'string' && x.length <= 300);
    default: return opcion(v);
  }
}
if (typeof module !== 'undefined') module.exports = { recorridoActividad, respuestaCompleta, valorActividadValido };
