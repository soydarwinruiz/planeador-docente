// Sugerencias con IA. Proveedores: Claude (Anthropic), OpenAI, Google Gemini o cualquier API compatible con OpenAI.
// Solo funciona con internet (salvo un servidor local como Ollama) y una clave de API configurada.
const Anthropic = require('@anthropic-ai/sdk');

const SISTEMA = `Eres un asesor pedagógico experto en educación básica primaria, básica secundaria y media en Colombia (grados 1° a 11°). Adapta el lenguaje, la complejidad y las actividades a la edad y el grado indicados.
Conoces los Estándares Básicos de Competencias, los Derechos Básicos de Aprendizaje (DBA), los Lineamientos Curriculares del MEN,
el Decreto 1290 de 2009 (evaluación) y el Decreto 1421 de 2017 (educación inclusiva, PIAR y ajustes razonables).
Redactas en español de Colombia, con lenguaje claro, concreto y realizable en un aula pública con recursos limitados.
Si se describen la identificación (recursos, locativos, duración, número de estudiantes) y la diversidad del aula (estilos de aprendizaje, gustos, características, barreras, ajustes y apoyos, necesidades PIAR), tenlos SIEMPRE presentes: propone actividades, mediaciones, agrupamientos y evaluación realizables con esos recursos y espacios, conectadas con los gustos del grupo, y con los ajustes y apoyos incorporados en la clase (no como un anexo aparte).
No inventes códigos ni números de DBA: si no estás seguro del número exacto, describe el aprendizaje sin numerarlo.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto antes ni después y sin bloques de código.`;

function extraerJSON(texto) {
  texto = String(texto || '').replace(/<think>[\s\S]*?<\/think>/g, ''); // modelos locales que "piensan en voz alta" (qwen3, deepseek-r1)
  const inicio = texto.indexOf('{');
  const fin = texto.lastIndexOf('}');
  if (inicio === -1 || fin === -1) throw new Error('La respuesta de la IA no tuvo el formato esperado.');
  return JSON.parse(texto.slice(inicio, fin + 1));
}

function promptMalla(contexto, numItems) {
  return `Datos para la malla curricular:
${contexto}

Propón ${numItems} ejes temáticos / unidades para este periodo, coherentes con los referentes del MEN para el área y grado.
Devuelve un JSON con:
- "pregunta": una pregunta problematizadora para el periodo.
- "items": arreglo de ${numItems} objetos, cada uno con las claves (todas texto, usa viñetas "• " cuando ayude):
  "eje" (nombre corto del eje temático o unidad), "contenidos", "estandares", "dba", "competencias",
  "desempenoSaber", "desempenoHacer", "desempenoSer", "evidencias", y "horas" (número entero de horas sugeridas).`;
}

function promptPlanArea(contexto, campos) {
  return `Datos del plan de área:
${contexto}

Redacta un borrador para estas secciones del plan de área institucional: ${campos.join(', ')}.
Devuelve un JSON con solo esas claves (cada valor es texto de uno a tres párrafos o viñetas "• "):
- "diagnostico": diagnóstico del área (resultados, fortalezas y dificultades típicas; deja marcadores [completar] donde se requieran datos reales de la institución).
- "justificacion": justificación e importancia del área.
- "objetivoGeneral": objetivo general del área.
- "referentes": marco legal y referentes (Ley 115 de 1994, lineamientos, estándares, DBA, Decreto 1290, Decreto 1421, etc.).
- "enfoque": enfoque pedagógico y didáctico.
- "metodologia": metodología y estrategias.
- "evaluacion": criterios y estrategias de evaluación según el Decreto 1290.
- "recursos": recursos.
- "inclusion": estrategias de inclusión (DUA, PIAR, ajustes razonables).
- "transversales": articulación con proyectos transversales.
- "bibliografia": bibliografía y webgrafía sugerida (solo documentos que existan con certeza).`;
}

const PROVEEDORES = {
  anthropic: { nombre: 'Claude (Anthropic)', modelo: 'claude-opus-5-5' },
  openai: { nombre: 'ChatGPT (OpenAI)', modelo: 'gpt-5-mini' },
  gemini: { nombre: 'Gemini (Google)', modelo: 'gemini-flash-latest' },
  local: { nombre: 'IA local (en este equipo)', modelo: '' }, // alias que Google mantiene apuntando a su Flash más reciente
  compatible: { nombre: 'Compatible con OpenAI', modelo: '' },
};

// Las solicitudes salen por la red de Chromium (net.fetch): respeta el proxy del colegio configurado en Windows,
// que el fetch de Node ignora. Fuera de Electron (pruebas) se usa el fetch normal.
const redElectron = (() => { try { const { net } = require('electron'); return net && typeof net.fetch === 'function' ? net.fetch.bind(net) : null; } catch { return null; } })();
// Límite de tiempo firme: no depende de que la red respete la señal de cancelación
function pedirRed(url, opciones = {}, ms = 180000) {
  let t;
  const limite = new Promise((_, mal) => { t = setTimeout(() => mal(Object.assign(new Error('Tiempo agotado'), { name: 'TimeoutError' })), ms); });
  return Promise.race([(redElectron || globalThis.fetch)(url, opciones), limite]).finally(() => clearTimeout(t));
}
class ErrorIA extends Error { constructor(m, estado) { super(m); this.estado = estado; } }
const PASAJERO = new Set([500, 502, 503, 504, 529]); // saturación o falla momentánea del servicio: vale la pena reintentar
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const RESPUESTA_LARGA = 'La respuesta de la IA fue demasiado larga y quedó incompleta. Pide menos sesiones, ítems o secciones a la vez.';

async function llamarAnthropic({ clave, modelo }, sistema, prompt, imagenes = []) {
  const client = new Anthropic({ apiKey: clave, maxRetries: 2, timeout: 180000, ...(redElectron ? { fetch: redElectron } : {}) });
  try {
    const r = await client.beta.messages.create({
      model: modelo || PROVEEDORES.anthropic.modelo,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: sistema,
      messages: [{ role: 'user', content: imagenes.length ? [...imagenes.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.tipo, data: i.datos } })), { type: 'text', text: prompt }] : prompt }],
    });
    if (r.stop_reason === 'refusal') throw new ErrorIA('La IA no pudo generar esta sugerencia. Ajusta el tema e inténtalo de nuevo.');
    if (r.stop_reason === 'max_tokens') throw new ErrorIA(RESPUESTA_LARGA);
    return r.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  } catch (e) {
    if (e instanceof ErrorIA) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ErrorIA('La clave de API de Claude no es válida.');
    if (e instanceof Anthropic.NotFoundError) throw new ErrorIA(`El modelo "${modelo}" no existe o tu cuenta no tiene acceso.`);
    if (e instanceof Anthropic.RateLimitError) throw new ErrorIA('Se alcanzó el límite de uso de la API. Espera un momento.');
    if (e instanceof Anthropic.APIConnectionError) throw new ErrorIA('No hay conexión a internet o el servicio no responde.');
    if (e instanceof Anthropic.APIError) throw new ErrorIA(`Error del servicio de IA (${e.status}): ${e.message}`);
    throw e;
  }
}

// Si el servicio está saturado (503 y similares) se reintenta dos veces, esperando un poco más cada vez
// Un modelo local (Ollama, LM Studio) en un computador sin tarjeta gráfica puede tardar varios minutos
const esLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.|10\.)/i.test(url);
async function pedirJSON(url, opciones, esperas = [2000, 6000]) {
  let r;
  for (let intento = 0; ; intento++) {
    try {
      const ms = opciones.limite || (esLocal(url) ? 900000 : 180000);
      r = await pedirRed(url, { ...opciones, signal: AbortSignal.timeout(ms) }, ms);
    } catch (e) {
      if (esLocal(url) && e.name !== 'TimeoutError') throw new ErrorIA('No se pudo contactar el modelo local (' + (e.cause?.code || e.message) + '). Verifica que Ollama o LM Studio estén abiertos y que la dirección sea correcta.');
      throw new ErrorIA(e.name === 'TimeoutError' ? 'El servicio tardó demasiado en responder.' : 'No hay conexión a internet o no se pudo contactar el servicio (' + (e.cause?.code || e.message) + ').');
    }
    if (!PASAJERO.has(r.status) || intento >= esperas.length) break;
    await r.text().catch(() => '');
    await pausa(esperas[intento]);
  }
  const texto = await r.text();
  let datos = null;
  try { datos = JSON.parse(texto); } catch { /* respuesta no JSON */ }
  if (!r.ok) {
    const msg = datos?.error?.message || datos?.message || texto.slice(0, 300);
    // Google: el proyecto de la clave no tiene el nivel gratuito (pide activar la facturación)
    if (/free tier is not available|set up billing|billing (is )?(not )?enabled|billing account/i.test(msg)) throw new ErrorIA('Google no ofrece el uso gratuito de Gemini para el proyecto de esta clave y pide activar la facturación. Opciones: 1) en aistudio.google.com crea una clave nueva eligiendo "Crear clave en un proyecto nuevo"; 2) activa la facturación de ese proyecto en Google Cloud (se cobra por uso); 3) usa otro proveedor o la IA local con Ollama.', r.status);
    if (r.status === 401 || r.status === 403) throw new ErrorIA('La clave de API no es válida o no tiene permisos. ' + msg, r.status);
    if (r.status === 404) throw new ErrorIA('No se encontró el modelo o la dirección del servicio. ' + msg, r.status);
    if (r.status === 429) throw new ErrorIA('Se alcanzó el límite de uso o no hay saldo en la cuenta. ' + msg, r.status);
    if (PASAJERO.has(r.status)) throw new ErrorIA(`El servicio de IA está saturado o con fallas en este momento (${r.status}); se reintentó varias veces. Suele pasar en minutos: vuelve a intentarlo o prueba otro modelo. (${msg})`, r.status);
    throw new ErrorIA(`Error del servicio de IA (${r.status}): ${msg}`, r.status);
  }
  return datos;
}

async function llamarCompatibleOpenAI({ clave, modelo, url, json = false }, sistema, prompt, imagenes = []) {
  const base = (url || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (clave) headers.Authorization = `Bearer ${clave}`;
  const datos = await pedirJSON(`${base}/chat/completions`, {
    method: 'POST', headers,
    body: JSON.stringify({ model: modelo, messages: [{ role: 'system', content: sistema }, { role: 'user', content: imagenes.length ? [{ type: 'text', text: prompt }, ...imagenes.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.tipo};base64,${i.datos}` } }))] : prompt }], ...(json ? { response_format: { type: 'json_object' } } : {}) }),
  });
  const texto = datos?.choices?.[0]?.message?.content;
  if (datos?.choices?.[0]?.finish_reason === 'length') throw new ErrorIA(RESPUESTA_LARGA);
  if (!texto) throw new ErrorIA('El servicio respondió sin contenido.');
  return texto;
}

// Google retira modelos con frecuencia ("no longer available to new users"). Si el modelo no existe o sigue saturado,
// se consulta la lista de modelos de la cuenta y se usa el Flash estable más reciente.
let geminiElegido = null;
// Claves de Gemini: las clásicas empiezan por "AIza"; AI Studio ahora entrega claves nuevas que empiezan por "AQ.".
// Según la cuenta, Google acepta estas en el encabezado, en la dirección (?key=) o como "Bearer": se prueban las tres
// (solo si Google rechaza la autenticación) y se recuerda la que funcionó.
const AUTH_GEMINI = ['encabezado', 'direccion', 'bearer'];
let authGemini = null;
function conClave(url, opciones, clave, modo) {
  const headers = { ...(opciones.headers || {}) };
  delete headers['x-goog-api-key'];
  if (modo === 'encabezado') headers['x-goog-api-key'] = clave;
  if (modo === 'bearer') headers.Authorization = `Bearer ${clave}`;
  const u = modo === 'direccion' ? `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(clave)}` : url;
  return [u, { ...opciones, headers }];
}
async function pedirGeminiJSON(url, opciones, clave, esperas) {
  const nueva = /^AQ\./.test(clave);
  const modos = nueva ? [...new Set([authGemini || 'encabezado', ...AUTH_GEMINI])] : ['encabezado'];
  let primero = null;
  for (const modo of modos) {
    try {
      const d = await pedirJSON(...conClave(url, opciones, clave, modo), esperas);
      if (nueva) authGemini = modo;
      return d;
    } catch (e) {
      if (!(e instanceof ErrorIA) || ![400, 401, 403].includes(e.estado) || /facturación/.test(e.message)) throw e;
      primero ||= e;
    }
  }
  if (nueva) throw new ErrorIA(`Tu clave es del tipo nuevo de Google (empieza por "AQ.") y Google la rechazó de todas las formas posibles. Muchas cuentas tienen este problema con las claves nuevas. Qué hacer: en console.cloud.google.com → APIs y servicios → Credenciales → "Crear credenciales" → "Clave de API", y restríngela a "Generative Language API"; pega esa clave aquí. (Detalle de Google: ${primero.message})`, primero.estado);
  throw primero;
}
async function modeloGeminiDisponible(clave, evitar) {
  if (geminiElegido && geminiElegido !== evitar) return geminiElegido;
  const d = await pedirGeminiJSON('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { limite: 30000 }, clave, []);
  const nombres = (d?.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => String(m.name || '').replace(/^models\//, '')).filter((n) => n && n !== evitar);
  const version = (n) => parseFloat(n.match(/^gemini-(\d+(?:\.\d+)?)/)?.[1] || 0);
  const mejor = (re) => nombres.filter((n) => re.test(n)).sort((a, b) => version(b) - version(a))[0];
  geminiElegido = mejor(/^gemini-\d+(\.\d+)?-flash$/) || (nombres.includes('gemini-flash-latest') && 'gemini-flash-latest') || mejor(/^gemini-\d+(\.\d+)?-flash(-preview)?(-\d{2}-\d{4})?$/) || mejor(/^gemini-.*flash/) || null;
  return geminiElegido;
}
async function pedirGemini(clave, modelo, cuerpo) {
  const url = (m) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;
  const opciones = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) };
  const inicial = modelo || geminiElegido || PROVEEDORES.gemini.modelo;
  try { return await pedirGeminiJSON(url(inicial), opciones, clave); } catch (e) {
    if (!(e instanceof ErrorIA) || !(e.estado === 404 || PASAJERO.has(e.estado))) throw e;
    let otro = null;
    try { otro = await modeloGeminiDisponible(clave, inicial); } catch { /* sin lista: se informa el error original */ }
    if (!otro) throw e;
    try { return await pedirGeminiJSON(url(otro), opciones, clave); } catch (e2) { throw e.estado === 404 ? e2 : e; }
  }
}
async function llamarGemini({ clave, modelo }, sistema, prompt, imagenes = []) {
  const datos = await pedirGemini(clave, modelo, {
    systemInstruction: { parts: [{ text: sistema }] },
    contents: [{ role: 'user', parts: [{ text: prompt }, ...imagenes.map((i) => ({ inlineData: { mimeType: i.tipo, data: i.datos } }))] }],
    generationConfig: { responseMimeType: 'application/json' },
  });
  const cand = datos?.candidates?.[0];
  const texto = (cand?.content?.parts || []).map((p) => p.text || '').join('');
  if (cand?.finishReason === 'MAX_TOKENS') throw new ErrorIA(RESPUESTA_LARGA);
  if (!texto) throw new ErrorIA(cand?.finishReason === 'SAFETY' ? 'Gemini bloqueó la respuesta por sus filtros de seguridad.' : 'Gemini respondió sin contenido.');
  return texto;
}

// llama.cpp envía eventos SSE. Solo se muestra el avance del texto de respuesta.
async function generarLocal(nucleo, sistema, prompt, signal, informar) {
  const limite = AbortSignal.timeout(900000);
  // El límite de inactividad se renueva solo cuando llega texto útil.
  const inactivo = new AbortController();
  const cancelar = AbortSignal.any([signal,limite,inactivo.signal].filter(Boolean));
  const inicio = Date.now();
  let ultimoTexto = 0, ultimoEstado = 0;
  const vigilar = setInterval(() => {
    const segundos = Math.floor((Date.now()-(ultimoTexto || ultimoEstado || inicio))/1000);
    if (segundos >= (ultimoTexto ? 90 : 150)) inactivo.abort();
    else if (segundos >= 15) informar(ultimoTexto ? `Sin texto nuevo durante ${segundos} s · esperando al modelo` :
      `Procesando la solicitud · ${segundos} s sin recibir el primer texto. Si tarda demasiado, prueba con menos campos.`);
  }, 3000);
  try {
    const respuesta = await nucleo.chat({model:'local',stream:true,messages:[{role:'system',content:sistema},{role:'user',content:prompt}]},cancelar);
    if (!respuesta.ok) throw new ErrorIA('El motor local rechazó la solicitud (HTTP ' + respuesta.status + '). ' + (await respuesta.text()).slice(0, 400));
    const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
    let texto = '', pendiente = '', ultimoAviso = 0;
    try {
      while (true) {
        const { value, done } = await lector.read();
        pendiente += done ? '\n' : value;
        const lineas = pendiente.split('\n');
        pendiente = lineas.pop();
        for (const linea of lineas) {
          if (!linea.startsWith('data:')) continue;
          const dato = linea.slice(5).trim();
          if (dato === '[DONE]') {
            if (!texto) throw new ErrorIA('El motor local terminó sin generar texto.');
            informar('Revisando la respuesta');
            return texto;
          }
          const evento = JSON.parse(dato);
          if(typeof evento.nucleo==='string'){ultimoEstado=Date.now();informar(evento.nucleo);continue;}
          if (evento.error) throw new ErrorIA(evento.error.message || 'El motor local informó de un error.');
          const eleccion = evento.choices?.[0];
          if (eleccion?.finish_reason === 'length') throw new ErrorIA(RESPUESTA_LARGA);
          if (eleccion?.delta?.content) {
            ultimoTexto=Date.now();
            texto += eleccion.delta.content;
            if (Date.now() - ultimoAviso >= 500) {
              informar('Generando la respuesta · ' + texto.length + ' caracteres');
              ultimoAviso = Date.now();
            }
          }
        }
        if (done) throw new ErrorIA('Se interrumpió la respuesta del motor local. Vuelve a intentarlo.');
      }
    } finally { await lector.cancel().catch(() => {}); }
  } catch (e) {
    if (signal?.aborted) throw new ErrorIA('Solicitud cancelada.');
    if (inactivo.signal.aborted) throw new ErrorIA((ultimoTexto ? 'El modelo dejó de generar texto durante 90 segundos.' : 'El motor cargó, pero no produjo texto en 150 segundos.') + ' Prueba con menos campos o con el modelo ligero. Puedes volver a intentarlo.');
    if (limite.aborted) throw new ErrorIA('El motor local agotó el tiempo de respuesta. Prueba con menos campos o con el modelo ligero.');
    if (e instanceof ErrorIA) throw e;
    throw new ErrorIA('No se pudo leer la respuesta del motor local: ' + e.message);
  } finally { clearInterval(vigilar); }
}

async function llamarModelo(ia, sistema, prompt, imagenes = [], { signal, informar = () => {} } = {}) {
  const p = ia.proveedor || 'anthropic';
  const cfg = { clave: (ia.claves?.[p] || '').trim(), modelo: (ia.modelos?.[p] || PROVEEDORES[p]?.modelo || '').trim(), url: (ia.url || '').trim() };
  if (p === 'local') {
    // IA local: el motor se enciende si hace falta; responde siempre en JSON (no lee imágenes)
    informar('Comprobando el motor local');
    if (imagenes.length) throw new ErrorIA('La IA local no puede leer imágenes. Para esto usa un proveedor en línea (Gemini, Claude o ChatGPT).');
    let nucleo;
    try { nucleo = await require('./ia-local').asegurar(signal, informar); } catch (e) { throw new ErrorIA(e.message); }
    informar('Núcleo conectado · solicitando generación');
    return generarLocal(nucleo, sistema, prompt, signal, informar);
  }
  if (p !== 'compatible' && !cfg.clave) throw new ErrorIA(`Falta la clave de API de ${PROVEEDORES[p]?.nombre || p}. Configúrala en Configuración > Inteligencia artificial.`);
  if (p === 'compatible' && (!cfg.url || !cfg.modelo)) throw new ErrorIA('Para un servicio compatible con OpenAI indica la dirección (URL) y el nombre del modelo.');
  if (p === 'anthropic') return llamarAnthropic(cfg, sistema, prompt, imagenes);
  if (p === 'gemini') return llamarGemini({ ...cfg, modelo: (ia.modelos?.gemini || '').trim() }, sistema, prompt, imagenes);
  if (p === 'openai') return llamarCompatibleOpenAI({ ...cfg, url: 'https://api.openai.com/v1' }, sistema, prompt, imagenes);
  return llamarCompatibleOpenAI(cfg, sistema, prompt, imagenes);
}

function promptClase(contexto, campos, numSesiones, local) {
  const sesionesTxt = numSesiones > 0
    ? `- "sesiones": un arreglo de exactamente ${numSesiones} objetos, cada uno con "titulo" y los momentos "exploracion", "estructuracion", "practica", "transferencia", "valoracion" (acciones concretas con tiempos aproximados y preguntas orientadoras) y sus mediaciones "exploracionMed", "estructuracionMed", "practicaMed", "transferenciaMed", "valoracionMed" (recursos o materiales didácticos de cada momento).`
    : '';
  const otros = campos.filter((c) => c !== 'criterios');
  const base = `Datos de la planeación:
${contexto}

Genera un borrador para estos campos: ${[...otros, ...(campos.includes('criterios') ? ['criterios'] : []), ...(numSesiones ? ['sesiones'] : [])].join(', ')}.
Devuelve un JSON con solo esas claves (los valores de texto pueden usar saltos de línea y viñetas "• "):
- "componentes": componentes o ejes del área que se trabajan.
- "competencias": competencias a desarrollar.
- "estandares": estándares básicos de competencias pertinentes.
- "dba": Derechos Básicos de Aprendizaje relacionados (si el área los tiene).
- "evidencias": evidencias de aprendizaje.
- "objetivo": objetivo de aprendizaje de la clase.
- "pregunta": situación o pregunta problematizadora.
- "tme": método rector, técnicas y estrategias didácticas que se usarán.
- "desempenoSaber", "desempenoHacer", "desempenoSer": indicadores de desempeño (saber, hacer, ser).
- "recursos": recursos generales.
- "evaluacion": técnicas e instrumentos de evaluación (alineados con las técnicas usadas).
- "ajustes": ajustes y apoyos para la diversidad del aula y PIAR.
- "bibliografia": bibliografía o cibergrafía (solo fuentes que existan con certeza).
- "criterios": arreglo de 3 a 4 objetos con "criterio", "superior", "alto", "basico", "bajo" (descriptor observable de cada nivel de desempeño).
${sesionesTxt}`;
  if (!local) return base;
  // Compactar las instrucciones de salida sin recortar lo escrito por el docente.
  const desde=base.lastIndexOf('\n- "componentes":');
  const claves=numSesiones?[...campos,'sesiones']:campos;
  return base.slice(0,desde)+'\n'+base.slice(desde).split('\n')
    .filter(linea=>claves.some(c=>linea.split(':')[0].includes('"'+c+'"'))).join('\n');
}

async function sugerirConIA({ ia, contexto, campos = [], numSesiones = 0, tarea = 'clase', numItems = 3, imagenes = [] }, opciones) {
  if (!ia) return { ok: false, error: 'Configura la inteligencia artificial en Configuración.' };
  const prompt = tarea === 'malla' ? promptMalla(contexto, numItems)
    : tarea === 'planArea' ? promptPlanArea(contexto, campos)
    : tarea === 'evaluarProyecto' ? `Redacta una evaluación de este proyecto docente a partir de los avances registrados. Vincula los resultados con los criterios, distingue actividades pendientes y realizadas, señala las evidencias que faltan y no inventes resultados. Devuelve JSON con un único campo de texto "evaluacion".\n${contexto}`
    : tarea === 'proyecto' ? `Ayuda al docente a planificar este proyecto o centro de interés en Colombia. Usa el contexto como referencia. Devuelve JSON con "plan" (actividades realizables, secuencia, tiempos y recursos) y "criterios" (criterios observables para evaluar).
${contexto}`
    : tarea === 'apoyo' ? `Datos del plan de apoyo (Decreto 1290) para un estudiante con desempeño bajo:\n${contexto}\n\nPropón un plan de apoyo realizable en casa y en clase en 2 a 3 semanas. Devuelve un JSON con:\n- "actividades": 3 a 5 actividades numeradas, concretas y graduales (de repaso a aplicación), con lo que debe entregar en cada una y una sustentación final.\n- "recursos": materiales y recursos accesibles.\n- "criterios": criterios de evaluación observables del plan.`
    : tarea === 'prueba' ? 'Responde exactamente con este JSON: {"ok": true}'
    : tarea === 'boletin' ? `Redacta la observación del boletín de periodo para cada estudiante (identificados como E1, E2…; no conoces sus nombres).
${contexto}

Reglas: 2 a 3 oraciones (máximo 55 palabras) por estudiante, en tercera persona, tono respetuoso y motivador, sin repetir la nota numérica.
Empieza con el marcador {nombre} (se reemplazará por el nombre real). Incluye una fortaleza concreta del área, un aspecto por mejorar si lo hay y una recomendación práctica para el estudiante y su familia.
Varía la redacción entre estudiantes. Devuelve un JSON: {"observaciones": {"E1": "...", "E2": "..."}}`
    : tarea === 'retro' ? `Evalúa el trabajo de un estudiante con el instrumento indicado y escribe una retroalimentación formativa.
${contexto}

${imagenes.length ? 'El trabajo está en la(s) imagen(es) adjunta(s): primero transcríbelo con fidelidad (si algo no se entiende, escribe [ilegible]). ' : ''}Sé justo y basa cada valoración en evidencias concretas del trabajo. Si el trabajo no corresponde a la consigna, dilo.
Devuelve un JSON con:
- "transcripcion": ${imagenes.length ? 'el texto del trabajo tal como está escrito' : '""'},
- "criterios": arreglo con un objeto por criterio, en el mismo orden: {"criterio": "nombre", "nivel": número del nivel elegido empezando en 0 según la lista dada (en lista de cotejo usa 1 = sí cumple, 0 = no cumple), "evidencia": "frase corta citando o describiendo lo que justifica el nivel"},
- "fortalezas": 2 o 3 viñetas "• " con lo que hizo bien,
- "mejoras": 2 o 3 viñetas "• " con lo que debe mejorar y cómo,
- "retroalimentacion": mensaje para el estudiante en segunda persona (tú), cálido, concreto y motivador, de 60 a 120 palabras, sin mencionar la nota numérica.`
    : tarea === 'pizarra' ? `Crea un recurso didáctico visual en español, apropiado para la enseñanza. El contexto contiene el tipo de recurso, tema y opcionalmente objetivo o fragmento de la planeación. Devuelve exclusivamente JSON {"titulo":"Título","nodos":[{"id":"n1","texto":"idea central","padre":null},{"id":"n2","texto":"idea relacionada","padre":"n1"}]}. Crea entre 4 y 16 nodos, una sola raíz, identificadores únicos alfanuméricos, padres antes de hijos, sin ciclos. Cada texto breve, máximo 240 caracteres. Para diagramas de flujo usa una secuencia clara, para mapas jerarquía conceptual, para actividades pasos y valoración. Sin HTML, código ni datos personales. Contexto:\n${contexto}`
    : tarea === 'asistenteDocente' ? `Eres un asistente pedagógico local. Responde en español de Colombia usando exclusivamente los datos recibidos para afirmar resultados. Distingue datos, límites y propuestas. No inventes cifras, referentes ni normas. Devuelve únicamente JSON {"respuesta":"análisis breve y acciones","titulo":"título sugerido","secciones":[{"titulo":"sección","texto":"borrador utilizable"}]}. No asignes notas ni ejecutes acciones. Contexto:\n${contexto}`
    : tarea === 'instrumento' ? `Diseña un instrumento de evaluación reutilizable para educación básica o media de Colombia.
${contexto}
Formula criterios o indicadores observables, pertinentes al objetivo y adecuados al grado. Devuelve únicamente JSON con {"nombre":"Nombre del instrumento","criterios":[{"nombre":"Criterio observable","descriptores":["Descriptor por nivel en el orden solicitado, solo si es rúbrica"]}]}. Entre 3 y 8 criterios. En escala y lista de cotejo no inventes niveles; omite los descriptores. En rúbrica, distingue calidad de desempeño en cada nivel. No asignes notas a personas ni inventes referentes oficiales.`
    : tarea === 'rubrica' ? `Diseña una rúbrica analítica para valorar la actividad o el producto principal de esta sesión de clase.
${contexto}

Usa de 4 a 6 criterios observables y coherentes con el objetivo y los desempeños. Para cada criterio escribe un descriptor por cada nivel de desempeño indicado, en el mismo orden (de mayor a menor), concreto y que se pueda observar, en lenguaje claro para el grado.
Devuelve un JSON: {"nombre": "Rúbrica – (producto)", "producto": "qué se valora (exposición, taller, maqueta…)", "criterios": [{"nombre": "criterio", "descriptores": ["nivel más alto", "…", "nivel más bajo"]}]}`
    : tarea === 'ficha' ? `Prepara el contenido de una ficha de trabajo imprimible para estudiantes.
${contexto}

Usa vocabulario adecuado a la edad y al grado. Devuelve un JSON con solo las claves del tipo pedido:
- sopa: {"palabras": ["10 a 14 palabras clave del tema, una sola palabra cada una, sin tildes problemáticas"]}
- crucigrama: {"pistas": [{"palabra": "UNA PALABRA SIN ESPACIOS", "pista": "definición o pregunta corta"}]} (8 a 12)
- emparejar: {"pares": [{"a": "término o pregunta", "b": "definición o respuesta"}]} (6 a 10)
- completar: {"texto": "párrafo de 80 a 150 palabras sobre el tema donde las 6 a 10 palabras clave que el estudiante debe completar van entre asteriscos, por ejemplo: la *fotosíntesis* ocurre en las *hojas*"}
- guia: {"objetivo": "", "explicacion": "explicación clara y breve del tema con ejemplos", "ejemplos": "1 a 3 ejemplos resueltos", "actividades": ["4 a 6 actividades graduales, de lo simple a lo complejo"], "reto": "una actividad de profundización", "autoevaluacion": ["3 a 4 afirmaciones del tipo 'Puedo...'"]}`
    : tarea === 'saber' ? `Diseña preguntas para evaluar en el aula con el estilo de las pruebas Saber del ICFES.
${contexto}

Cada pregunta de selección múltiple con única respuesta debe tener: un "contexto" (situación, texto corto, tabla descrita en texto o caso; puede repetirse exactamente igual en varias preguntas si comparten el mismo contexto), un "enunciado" claro, 4 "opciones" plausibles sin "todas/ninguna de las anteriores", la letra "correcta" (A, B, C o D, variando la posición), la "competencia" o evidencia que evalúa y una "explicacion" breve de por qué es correcta y por qué fallan los distractores.
Las preguntas abiertas tienen "contexto", "enunciado" y "respuesta" (respuesta esperada o criterios de calificación).
Devuelve un JSON: {"instrucciones": "instrucciones para el estudiante", "preguntas": [{"tipo": "multiple" o "abierta", "contexto": "", "enunciado": "", "opciones": ["", "", "", ""], "correcta": "A", "competencia": "", "explicacion": "", "respuesta": ""}]}`
    : promptClase(contexto, campos, numSesiones, ia.proveedor==='local');
  try {
    const sistema=ia.proveedor==='local' && tarea==='prueba' ? 'Devuelve solo JSON.' : SISTEMA;
    const texto = await llamarModelo(ia, sistema, prompt, imagenes, opciones);
    return { ok: true, datos: extraerJSON(texto) };
  } catch (e) {
    if (e instanceof ErrorIA) return { ok: false, error: e.message };
    if (e instanceof SyntaxError) return { ok: false, error: 'La respuesta de la IA no tuvo el formato esperado. Inténtalo de nuevo o prueba otro modelo.' };
    return { ok: false, error: e.message };
  }
}

// ---------- Transcripción de voz (dictado) ----------
// audio: WAV mono 16 kHz en base64. Usa OpenAI, Gemini o un servicio compatible (p. ej. Groq con whisper-large-v3).
async function transcribirAudio({ ia, voz = {}, audio }) {
  try {
    const p = voz.proveedor && voz.proveedor !== 'auto' ? voz.proveedor
      : ia.claves?.openai ? 'openai' : ia.claves?.gemini ? 'gemini' : (ia.url && ia.proveedor === 'compatible') ? 'compatible' : '';
    if (!p) return { ok: false, error: 'Para dictar con la app se necesita una clave de OpenAI o de Gemini (o un servicio compatible) en Configuración → Inteligencia artificial. También puedes usar el dictado de Windows: tecla Windows + H.' };
    const buf = Buffer.from(audio, 'base64');
    if (p === 'gemini') {
      const clave = (ia.claves?.gemini || '').trim();
      if (!clave) return { ok: false, error: 'Falta la clave de Gemini.' };
      const d = await pedirGemini(clave, (voz.modelo || ia.modelos?.gemini || '').trim(), { contents: [{ role: 'user', parts: [{ text: 'Transcribe literalmente este audio en español de Colombia, con puntuación correcta. Responde solo con el texto transcrito, sin comillas ni comentarios.' }, { inlineData: { mimeType: 'audio/wav', data: audio } }] }] });
      return { ok: true, texto: (d?.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('').trim() };
    }
    const base = p === 'openai' ? 'https://api.openai.com/v1' : (ia.url || '').replace(/\/+$/, '');
    const clave = (p === 'openai' ? ia.claves?.openai : ia.claves?.compatible || '') || '';
    const modelo = voz.modelo || (p === 'openai' ? 'gpt-4o-mini-transcribe' : 'whisper-large-v3');
    const form = new FormData();
    form.append('file', new Blob([buf], { type: 'audio/wav' }), 'dictado.wav');
    form.append('model', modelo);
    form.append('language', 'es');
    const headers = clave ? { Authorization: `Bearer ${clave.trim()}` } : {};
    const d = await pedirJSON(`${base}/audio/transcriptions`, { method: 'POST', headers, body: form });
    return { ok: true, texto: String(d?.text || '').trim() };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ---------- Modelos disponibles para la clave del docente (para elegir de una lista) ----------
// Se consultan al proveedor cuando hay internet; la interfaz guarda la última lista para verla sin conexión.
const versionDe = (id) => (String(id).match(/(\d+(?:\.\d+)?)/) || [0, 0])[1] * 1;
async function listarModelos({ ia = {}, proveedor } = {}) {
  try {
    const p = proveedor || ia.proveedor || 'anthropic';
    const clave = (ia.claves?.[p] || '').trim();
    if (p === 'local') { const e = require('./ia-local').estado(); return e.instalado ? { ok: true, modelos: [{ id: e.nombre, nombre: 'instalado en este equipo' }] } : { ok: false, error: 'La IA local no está instalada.' }; }
    if (p !== 'compatible' && !clave) return { ok: false, error: 'Primero pega la clave de API.' };
    let modelos = [];
    if (p === 'gemini') {
      const d = await pedirGeminiJSON('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { limite: 30000 }, clave, []);
      modelos = (d?.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => ({ id: String(m.name || '').replace(/^models\//, ''), nombre: String(m.displayName || '') }))
        .filter((m) => /^gemini/.test(m.id) && !/(embedding|tts|image|live|audio|aqa|robotics|computer-use|native)/i.test(m.id))
        .sort((a, b) => versionDe(b.id) - versionDe(a.id) || /pro/.test(a.id) - /pro/.test(b.id) || a.id.localeCompare(b.id));
    } else if (p === 'anthropic') {
      const d = await pedirJSON('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01' }, limite: 30000 }, []);
      modelos = (d?.data || []).map((m) => ({ id: String(m.id || ''), nombre: String(m.display_name || '') })); // ya vienen del más nuevo al más antiguo
    } else {
      const base = p === 'openai' ? 'https://api.openai.com/v1' : String(ia.url || '').trim().replace(/\/+$/, '');
      if (!base) return { ok: false, error: 'Primero escribe la dirección (URL) del servicio.' };
      const d = await pedirJSON(`${base}/models`, { headers: clave ? { Authorization: `Bearer ${clave}` } : {}, limite: 30000 }, []);
      modelos = (Array.isArray(d?.data) ? d.data : Array.isArray(d?.models) ? d.models : []).map((m) => ({ id: String(m.id || m.name || ''), nombre: '', creado: +m.created || 0 }));
      if (p === 'openai') modelos = modelos.filter((m) => /^(gpt|o\d|chatgpt)/.test(m.id) && !/(embedding|whisper|tts|dall-e|image|audio|realtime|transcribe|search|moderation|instruct)/i.test(m.id));
      modelos.sort((a, b) => b.creado - a.creado || a.id.localeCompare(b.id));
    }
    const vistos = new Set();
    modelos = modelos.filter((m) => m.id && m.id.length <= 120 && !vistos.has(m.id) && vistos.add(m.id)).slice(0, 80).map(({ id, nombre }) => ({ id, nombre: nombre.slice(0, 120) }));
    if (!modelos.length) return { ok: false, error: 'El proveedor no devolvió modelos para esta clave.' };
    return { ok: true, modelos };
  } catch (e) { return { ok: false, error: e.message }; }
}

module.exports = { sugerirConIA, transcribirAudio, listarModelos, PROVEEDORES };
