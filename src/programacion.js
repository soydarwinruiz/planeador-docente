// ================= Programación evaluativa e instrumentos de evaluación =================

const COMPONENTES_POR_DEFECTO = [
  { nombre: 'Evaluaciones', peso: 25, actividades: [{ nombre: 'Evaluación 1' }, { nombre: 'Evaluación 2' }, { nombre: 'Evaluación 3' }, { nombre: 'Evaluación 4' }] },
  { nombre: 'Consultas o investigaciones', peso: 15, actividades: [{ nombre: 'Consulta 1' }, { nombre: 'Consulta 2' }] },
  { nombre: 'Actividades de aplicación', peso: 25, actividades: [{ nombre: 'Actividad de aplicación 1' }, { nombre: 'Actividad de aplicación 2' }] },
  { nombre: 'Actitudinal', peso: 15, actividades: [{ nombre: 'Autoevaluación', rubricaId: 'ins-autoevaluacion' }, { nombre: 'Coevaluación', rubricaId: 'ins-coevaluacion' }, { nombre: 'Heteroevaluación', rubricaId: 'ins-heteroevaluacion' }] },
  { nombre: 'Prueba final de periodo', peso: 20, actividades: [{ nombre: 'Prueba final' }] },
];

const TIPOS_INSTRUMENTO = {
  rubrica: { nombre: 'Rúbrica', ayuda: 'Criterios × niveles de desempeño con descriptores. Para ensayos, exposiciones, proyectos, debates.' },
  escala: { nombre: 'Escala de valoración', ayuda: 'Grado o frecuencia (Siempre, Casi siempre…). Para participación, trabajo colaborativo, autoevaluación.' },
  cotejo: { nombre: 'Lista de cotejo', ayuda: 'Sí / No: verifica que se cumplan pasos o elementos. Para técnicas de búsqueda, comprensión, representación y procedimientos.' },
};
function tipoInstrumento(r) { return r?.tipo || 'rubrica'; }

// ---------- Instrumentos predeterminados ----------
function valorNivel(nombre) {
  const d = S.config.desempenos.find((x) => x.nombre === nombre);
  if (!d) return 0;
  return nombre === S.config.desempenos[S.config.desempenos.length - 1].nombre ? +d.hasta : redondear((+d.desde + +d.hasta) / 2);
}
function nivelesDesempeno() { return [...S.config.desempenos].reverse().map((d) => ({ nombre: d.nombre, valor: valorNivel(d.nombre) })); }
function nivelesFrecuencia() {
  const n = nivelesDesempeno();
  return ['Siempre', 'Casi siempre', 'A veces', 'Nunca'].map((t, i) => ({ nombre: t, valor: n[Math.min(i, n.length - 1)].valor }));
}
const INSTRUMENTOS_INICIALES = {
  version: 3,
  items: [
    { id: 'ins-exposicion', tipo: 'rubrica', nombre: 'Rúbrica – Exposición oral', tecnicas: 'Exposición, panel, foro, conversatorio, sustentación',
      criterios: [
        ['Dominio del tema', 'Explica con precisión y profundidad; responde preguntas con seguridad.', 'Explica con claridad; responde la mayoría de preguntas.', 'Explica de forma general; lee buena parte del material.', 'Muestra poco dominio; lee todo o no logra explicar.'],
        ['Organización y secuencia', 'Presenta introducción, desarrollo y cierre muy bien articulados.', 'Sigue un orden lógico con pequeñas fallas.', 'El orden es irregular y cuesta seguir las ideas.', 'Las ideas aparecen sin orden.'],
        ['Expresión oral', 'Voz clara, vocabulario técnico y buen contacto visual.', 'Voz clara y vocabulario adecuado.', 'A veces no se escucha o usa muletillas frecuentes.', 'Difícil de escuchar o comprender.'],
        ['Apoyos visuales', 'Material creativo, legible y que enriquece la explicación.', 'Material legible y pertinente.', 'Material con exceso de texto o poco legible.', 'Sin material o no corresponde al tema.'],
        ['Manejo del tiempo', 'Se ajusta exactamente al tiempo asignado.', 'Se desvía poco del tiempo.', 'Se queda corto o se excede notablemente.', 'No logra completar la presentación.'],
      ] },
    { id: 'ins-debate', tipo: 'rubrica', nombre: 'Rúbrica – Debate', tecnicas: 'Debate, mesa redonda, discusión argumentada',
      criterios: [
        ['Sustentación de la postura', 'Contrasta evidencias y explica por qué respaldan su tesis.', 'Sostiene su tesis con evidencia pertinente.', 'Expone una postura con un ejemplo parcialmente relacionado.', 'Expresa una opinión sin justificarla.'],
        ['Respuesta a los argumentos', 'Reconoce un punto válido y responde a la objeción con evidencia.', 'Retoma el argumento anterior y formula una respuesta pertinente.', 'Menciona el argumento anterior sin responder a la objeción.', 'Interviene sin retomar el argumento planteado.'],
        ['Escucha y participación', 'Respeta los turnos, sintetiza aportes ajenos y facilita la participación.', 'Respeta los turnos y escucha a sus interlocutores.', 'Necesita recordatorios para respetar turnos o escuchar.', 'Interrumpe repetidamente y omite los acuerdos de participación.'],
      ] },
    { id: 'ins-escrito', tipo: 'rubrica', nombre: 'Rúbrica – Producción escrita (ensayo / informe)', tecnicas: 'Ensayo argumentativo, informe, reseña, artículo',
      criterios: [
        ['Idea central o tesis', 'Tesis clara, original y sostenida en todo el texto.', 'Tesis clara y mantenida.', 'Tesis poco clara o se pierde.', 'No presenta idea central.'],
        ['Argumentación y fuentes', 'Argumentos sólidos con fuentes confiables bien citadas.', 'Argumentos adecuados con fuentes citadas.', 'Argumentos débiles o fuentes sin citar.', 'Sin argumentos ni fuentes.'],
        ['Estructura y coherencia', 'Párrafos bien conectados con introducción, desarrollo y conclusión.', 'Estructura completa con algunas fallas de conexión.', 'Estructura incompleta.', 'Texto desordenado.'],
        ['Ortografía y redacción', 'Sin errores; redacción fluida.', 'Pocos errores que no afectan la comprensión.', 'Errores frecuentes.', 'Errores que impiden comprender.'],
      ] },
    { id: 'ins-proyecto', tipo: 'rubrica', nombre: 'Rúbrica – Proyecto o producto', tecnicas: 'Método de proyectos, prototipo, maqueta, investigación STEAM',
      criterios: [
        ['Planeación', 'Plan completo con objetivos, pasos, recursos y tiempos.', 'Plan con la mayoría de elementos.', 'Plan incompleto.', 'Sin planeación.'],
        ['Proceso', 'Registra avances, corrige errores y trabaja de forma autónoma.', 'Registra avances con poca orientación.', 'Avanza solo con orientación constante.', 'No evidencia proceso.'],
        ['Producto final', 'Cumple todos los requisitos y aporta soluciones creativas.', 'Cumple los requisitos.', 'Cumple parcialmente.', 'No cumple o no lo entrega.'],
        ['Sustentación', 'Explica el proceso y defiende sus decisiones con argumentos.', 'Explica el proceso con claridad.', 'Explicación incompleta.', 'No logra explicar su trabajo.'],
      ] },
    { id:'ins-programacion', tipo:'rubrica', nombre:'Rúbrica – Programación y pensamiento computacional', tecnicas:'Algoritmos, programación, robótica, solución de problemas', criterios:[
      ['Comprensión del problema','Define entradas, salidas, restricciones y casos límite.','Define entradas, salidas y requisitos principales.','Identifica parte de los requisitos con ayuda.','No identifica los requisitos principales.'],
      ['Algoritmo y funcionamiento','Solución correcta, explicada y probada en casos variados.','Solución funcional para los casos previstos.','Solución parcial que requiere correcciones.','No desarrolla una solución funcional.'],
      ['Pruebas y depuración','Diseña pruebas, registra errores y justifica correcciones.','Prueba y corrige los errores principales.','Realiza pocas pruebas o necesita apoyo continuo.','No presenta pruebas ni correcciones.'],
      ['Documentación','Explica las decisiones y permite reproducir la solución.','Documenta los pasos principales.','Documentación incompleta.','No documenta el proceso.']
    ] },
    { id:'ins-laboratorio', tipo:'rubrica', nombre:'Rúbrica – Informe de laboratorio', tecnicas:'Experimentación, ciencias, investigación', criterios:[
      ['Pregunta e hipótesis','Relaciona hipótesis comprobable con la pregunta y variables.','Formula hipótesis y pregunta coherentes.','Pregunta o hipótesis imprecisa.','No formula pregunta ni hipótesis.'],
      ['Método y registro','Describe método reproducible y registra datos con unidades.','Describe el método y registra datos suficientes.','Registro o método incompleto.','No presenta método ni datos utilizables.'],
      ['Análisis y conclusiones','Interpreta resultados, reconoce límites y contrasta hipótesis.','Interpreta resultados y contrasta hipótesis.','Describe resultados sin relacionarlos claramente.','No interpreta la evidencia.']
    ] },
    { id:'ins-investigacion-fuentes', tipo:'rubrica', nombre:'Rúbrica – Investigación y alfabetización informacional', tecnicas:'Investigación escolar, búsqueda de información, proyectos', criterios:[
      ['Pregunta','Pregunta delimitada, viable y relevante.','Pregunta clara y viable.','Pregunta demasiado amplia o poco clara.','No formula pregunta.'],
      ['Fuentes','Contrasta fuentes pertinentes, evalúa fiabilidad y cita.','Usa fuentes pertinentes y las cita.','Fuentes escasas o citas incompletas.','No identifica fuentes.'],
      ['Síntesis','Integra evidencia, distingue hechos y opiniones y justifica conclusiones.','Sintetiza evidencia y presenta conclusiones coherentes.','Resume sin relacionar claramente la evidencia.','Copia información sin síntesis ni conclusión.']
    ] },
    { id:'ins-presentacion-digital',tipo:'cotejo',nombre:'Lista de cotejo – Presentación digital accesible',tecnicas:'Presentaciones, infografía, contenido digital',indicadores:['El contenido responde al objetivo','Incluye fuentes de imágenes y datos','Texto legible y contraste suficiente','Organización clara y coherente','Recursos visuales pertinentes','Verifica que el archivo abre correctamente'] },
    { id:'ins-seguridad-digital',tipo:'cotejo',nombre:'Lista de cotejo – Ciudadanía y seguridad digital',tecnicas:'Tecnología e informática, ciudadanía digital',indicadores:['Protege datos personales','Comprueba la fiabilidad de enlaces y fuentes','Respeta la autoría y las licencias','Usa comunicación respetuosa','Identifica y comunica posibles riesgos'] },
    { id:'ins-portafolio-aprendizaje',tipo:'escala',nombre:'Escala – Portafolio y autorregulación',tecnicas:'Portafolio estudiantil, seguimiento formativo',indicadores:['Organiza evidencias de aprendizaje','Explica qué ha aprendido','Identifica dificultades concretas','Propone acciones de mejora','Revisa sus avances y ajustes'] },
    { id:'ins-organizador', tipo: 'cotejo', nombre: 'Lista de cotejo – Organizador gráfico', tecnicas: 'Mapa conceptual, mapa mental, cuadro sinóptico, cuadro comparativo, línea de tiempo',
      indicadores: ['Incluye el concepto o tema central', 'Jerarquiza las ideas de lo general a lo particular', 'Usa palabras enlace o conectores adecuados', 'Las relaciones entre conceptos son correctas', 'Es legible, ordenado y creativo', 'Lo entrega en el tiempo acordado'] },
    { id: 'ins-procedimiento', tipo: 'cotejo', nombre: 'Lista de cotejo – Práctica procedimental', tecnicas: 'Prácticas de laboratorio, sala de cómputo, taller, demostración',
      indicadores: ['Sigue las instrucciones dadas', 'Usa herramientas y equipos de forma segura', 'Realiza los pasos en el orden correcto', 'Registra datos o resultados', 'Obtiene el resultado esperado', 'Deja el espacio de trabajo ordenado'] },
    { id: 'ins-consulta', tipo: 'cotejo', nombre: 'Lista de cotejo – Consulta o investigación', tecnicas: 'Búsqueda bibliográfica, búsqueda en internet, fichaje, entrevista, encuesta',
      indicadores: ['Responde a la pregunta o tema planteado', 'Usa al menos dos fuentes confiables', 'Cita las fuentes consultadas', 'Explica con sus propias palabras', 'Presenta conclusiones', 'Cumple el formato y la fecha de entrega'] },
    { id: 'ins-colaborativo', tipo: 'escala', nombre: 'Escala de valoración – Trabajo colaborativo', tecnicas: 'Trabajo en equipo, ABP, estudio de casos, debates',
      indicadores: ['Aporta ideas al equipo', 'Escucha y respeta las opiniones de los demás', 'Cumple el rol asignado', 'Ayuda a sus compañeros', 'Termina las tareas a tiempo'] },
    { id: 'ins-autoevaluacion', tipo: 'escala', nombre: 'Escala – Autoevaluación', tecnicas: 'Autoevaluación del componente actitudinal',
      indicadores: ['Asisto puntualmente a clase', 'Traigo los materiales necesarios', 'Participo activamente', 'Cumplo con mis tareas y compromisos', 'Respeto a mis compañeros y al docente', 'Me esfuerzo por mejorar'] },
    { id: 'ins-coevaluacion', tipo: 'escala', nombre: 'Escala – Coevaluación', tecnicas: 'Coevaluación entre pares',
      indicadores: ['Mi compañero(a) participa en las actividades', 'Respeta las opiniones del grupo', 'Cumple con lo que le corresponde', 'Aporta al logro del equipo'] },
    { id: 'ins-heteroevaluacion', tipo: 'escala', nombre: 'Escala – Heteroevaluación (docente)', tecnicas: 'Valoración del docente sobre el componente actitudinal',
      indicadores: ['Puntualidad y asistencia', 'Responsabilidad con tareas y materiales', 'Participación e interés', 'Respeto y convivencia', 'Trabajo autónomo'] },
  ],
};
// La configuración inicial se abre después de crear el banco. Solo se actualizan
// niveles prediseñados intactos y sin uso. Las demás plantillas se adaptan en copia.
function nivelesPlantillaActual(r) {
  return tipoInstrumento(r) === 'escala' ? nivelesFrecuencia() : nivelesDesempeno();
}
function requiereAdaptarEscala(r) {
  if (tipoInstrumento(r) === 'cotejo' || !r.niveles?.length) return false;
  return !nivelesEnEscala(r) || Math.max(...r.niveles.map(n => n.valor)) < +S.config.notaAprobacion ||
    (r.predeterminado && !S.historialInstrumentos?.[r.id]?.length &&
      r.niveles.some((n,i) => tipoInstrumento(r) === 'rubrica' &&
        S.config.desempenos.some(d=>d.nombre===n.nombre) && desempeno(n.valor)!==n.nombre));
}
function sincronizarBancoEscala() {
  if (ui.archivo || !S.config.desempenos?.length) return;
  const usados = new Set(S.planillas.flatMap(p => p.criterios.flatMap(c => c.actividades.map(a => a.rubricaId))));
  for (const r of S.rubricas) {
    if (!r.predeterminado || usados.has(r.id) || tipoInstrumento(r) === 'cotejo' ||
        S.historialInstrumentos?.[r.id]?.length || !INSTRUMENTOS_INICIALES.items.some(x => x.id === r.id && x.tipo === r.tipo)) continue;
    const niveles = nivelesPlantillaActual(r);
    if (r.niveles?.length !== niveles.length || !niveles.every((n,i) => r.niveles[i].nombre === n.nombre)) continue;
    const intacta = Object.values(ESCALAS).some(e => e.desempenos.length === r.niveles.length && e.desempenos.slice().reverse().every((d,i) => {
      const f = 10 ** e.decimales;
      return r.niveles[i].valor === (i === 0 ? d[2] : Math.round((d[1]+d[2])*f/2)/f);
    }));
    if (intacta && niveles.every(n=>n.valor >= S.config.escalaMin && n.valor <= S.config.escalaMax) &&
        niveles[0]?.valor === +S.config.escalaMax) r.niveles = niveles;
  }
}
function adaptarInstrumentoEscala(id) {
  const r = porId(S.rubricas,id);
  if (!r || ui.archivo || tipoInstrumento(r) === 'cotejo') return;
  editarRubrica(id,null,true);
  const nuevos = nivelesPlantillaActual(r);
  const valores = r.niveles.map(n=>n.valor);
  const min = Math.min(...valores), max = Math.max(...valores);
  rubricaEnEdicion.niveles = r.niveles.map(n=>{
    const igual = nuevos.find(x=>x.nombre===n.nombre);
    if (igual) return {...igual};
    const valor = max === min ? +S.config.escalaMin : redondear(+S.config.escalaMin +
      (n.valor-min)*(S.config.escalaMax-S.config.escalaMin)/(max-min));
    return {...n,valor};
  });
  dibujarEditorRubrica();
  aviso('Revisa los niveles antes de guardar la copia. Las actividades anteriores conservan su instrumento.');
}
function sembrarInstrumentos() {
  if ((S.instrumentosSemilla || 0) >= INSTRUMENTOS_INICIALES.version) return sincronizarBancoEscala();
  const existentes = new Set(S.rubricas.map((r) => r.id));
  const eliminados = new Set(S.instrumentosEliminados || []);
  for (const t of INSTRUMENTOS_INICIALES.items) {
    if (existentes.has(t.id) || eliminados.has(t.id)) continue;
    const r = { id: t.id, tipo: t.tipo, nombre: t.nombre, tecnicas: t.tecnicas, descripcion: '', predeterminado: true, criterios: [], niveles: [], descriptores: {} };
    if (t.tipo === 'rubrica') {
      r.niveles = nivelesDesempeno();
      t.criterios.forEach(([nombre, ...desc]) => { const id = uid(); r.criterios.push({ id, nombre }); r.descriptores[id] = desc; });
    } else {
      if (t.tipo === 'escala') r.niveles = nivelesFrecuencia();
      t.indicadores.forEach((nombre) => r.criterios.push({ id: uid(), nombre }));
    }
    S.rubricas.push(r);
  }
  // Completa categorías de los instrumentos integrados sin sobrescribir la organización del docente.
  const categorias = {'ins-exposicion':'Comunicación oral','ins-debate':'Argumentación','ins-escrito':'Producción escrita','ins-proyecto':'Proyectos','ins-programacion':'Tecnología y programación','ins-laboratorio':'Experimentación','ins-investigacion-fuentes':'Investigación','ins-presentacion-digital':'Producción digital','ins-seguridad-digital':'Ciudadanía digital','ins-portafolio-aprendizaje':'Evaluación formativa','ins-organizador':'Organizadores gráficos','ins-procedimiento':'Procedimientos','ins-consulta':'Investigación','ins-colaborativo':'Trabajo colaborativo','ins-autoevaluacion':'Autoevaluación','ins-coevaluacion':'Coevaluación','ins-heteroevaluacion':'Heteroevaluación'};
  for(const r of S.rubricas.filter(r=>r.predeterminado)){
    if(!r.categoria&&categorias[r.id])r.categoria=categorias[r.id];
    if(!r.areaCatalogo&&['ins-programacion','ins-presentacion-digital','ins-seguridad-digital'].includes(r.id))r.areaCatalogo='Tecnología e informática';
    if(!r.areaCatalogo&&r.id==='ins-laboratorio')r.areaCatalogo='Ciencias naturales';
  }
  S.instrumentosSemilla = INSTRUMENTOS_INICIALES.version;
}

// ---------- Cálculo de notas con instrumentos ----------
// Un criterio antiguo sin peso equivale a 1. Los pesos relativos se normalizan al 100%.
function pesoInstrumento(c) { return c.peso == null ? 1 : Number(c.peso); }
function pesosInstrumentoValidos(r) {
  return Array.isArray(r.criterios) && r.criterios.length>0 && r.criterios.every(c=>Number.isFinite(pesoInstrumento(c)) && pesoInstrumento(c)>0 && pesoInstrumento(c)<=1000);
}
function porcentajeInstrumento(r,c) {
  const suma=r.criterios.reduce((s,x)=>s+pesoInstrumento(x),0);
  return suma>0 ? 100*pesoInstrumento(c)/suma : 0;
}
function notaDesdeRubrica(r, sel) {
  if (!r || !pesosInstrumentoValidos(r) || !nivelesEnEscala(r)) return null;
  const cotejo=tipoInstrumento(r)==='cotejo', min=+S.config.escalaMin, max=+S.config.escalaMax;
  let suma=0,pesos=0;
  for(const c of r.criterios) {
    const i=sel?.[c.id], peso=pesoInstrumento(c);
    if(!Number.isInteger(i) || i<0 || (cotejo ? i>1 : !r.niveles[i])) return null;
    suma+=peso*(cotejo ? min+(max-min)*i : +r.niveles[i].valor);pesos+=peso;
  }
  return suma/pesos;
}
function nivelesEnEscala(r) {
  return tipoInstrumento(r) === 'cotejo' || (Array.isArray(r.niveles) && r.niveles.length>=2 && r.niveles.every(n =>
    Number.isFinite(n.valor) && n.valor >= S.config.escalaMin && n.valor <= S.config.escalaMax));
}
function avisoEscalaInstrumento() {
  return aviso(`Usa valores entre ${S.config.escalaMin} y ${S.config.escalaMax}, según el SIEE.`, 'error');
}
function detalleInstrumento(r, seleccion, valor, fecha) {
  const criterios = r.criterios.map(c => {
    const i = seleccion[c.id];
    const nivel = tipoInstrumento(r) === 'cotejo' ? ['No','Sí'][i] : r.niveles[i]?.nombre;
    return {nombre:c.nombre, peso:pesoInstrumento(c), nivel:nivel || 'Sin registrar', descriptor:r.descriptores?.[c.id]?.[i] || ''};
  });
  const indices = Object.fromEntries(r.criterios.map(c => [c.id, seleccion[c.id]]));
  return {nombre:r.nombre, nota:valor, fecha, criterios, instrumento:structuredClone(r), seleccion:indices};
}
function archivarSeleccion(actId,r) {
  if(periodoCerradoDocente(periodoActividadDocente(actId)))return;
  if (!r) return;
  for (const [al,sel] of Object.entries(S.notasRubrica[actId] || {})) {
    const historial = sel._historial || [];
    if (!historial.length && Object.keys(sel).length && nota(actId,al) != null) {
      historial.push(detalleInstrumento(r,sel,nota(actId,al),''));
    }
    S.notasRubrica[actId][al] = {_historial:historial};
  }
}
function registrarValoracion(actId,al,r,sel,valor,usarSeleccion = true) {
  if(!permitirActividadDocente(actId))return false;
  const notas = (S.notasRubrica[actId] ||= {});
  const previo = notas[al];
  const historial = previo?._historial || [];
  const anterior = porId(S.rubricas,buscarActividad(actId)?.rubricaId);
  if (previo && anterior && !historial.length && nota(actId,al) != null) {
    historial.push(detalleInstrumento(anterior,previo,nota(actId,al),''));
  }
  historial.push(detalleInstrumento(r,sel,valor,new Date().toISOString()));
  notas[al] = {...(usarSeleccion ? sel : {}), _historial:historial};
  registrarNota(actId, al, valor, { desdeInstrumento: true });
}
function buscarActividad(actId) {
  for (const pl of S.planillas) for (const c of pl.criterios) for (const a of c.actividades) if (a.id === actId) return a;
  return null;
}

// ---------- Opciones de técnicas e instrumentos ----------
function opcionesTecnicas(sel) {
  const tecnicas = S.bancoPedagogico.filter((x) => x.tipo === 'tecnica' || x.tipo === 'metodologia');
  const grupos = {};
  tecnicas.forEach((t) => { const g = t.tipo === 'metodologia' ? 'Métodos' : (t.clasificacion || 'Otras técnicas'); (grupos[g] ||= []).push(t); });
  return `<option value="">—</option>` + Object.entries(grupos).map(([g, ts]) => `<optgroup label="${esc(g)}">${ts.map((t) => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc((t.codigo ? t.codigo + ' ' : '') + t.nombre)}</option>`).join('')}</optgroup>`).join('');
}
function opcionesInstrumentos(sel, vacio = 'Nota directa') {
  return `<option value="">${esc(vacio)}</option>` + Object.entries(TIPOS_INSTRUMENTO).map(([k, v]) => {
    const lista = S.rubricas.filter((r) => tipoInstrumento(r) === k).sort(ordenInstrumentosBanco);
    return lista.length ? `<optgroup label="${v.nombre}">${lista.map((r) => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${r.favorito?'★ ':''}${esc(r.nombre)}</option>`).join('')}</optgroup>` : '';
  }).join('');
}
// Según el Tratado (cap. 4): el instrumento debe corresponder con la técnica usada.
function instrumentoSugerido(tecnicaId) {
  const t = porId(S.bancoPedagogico, tecnicaId);
  if (!t) return '';
  if (t.tipo === 'metodologia') return 'rubrica';
  const c = t.clasificacion || '';
  if (/Tipo [123]/.test(c)) return 'cotejo';
  if (/4A/.test(c)) return 'escala';
  return 'rubrica';
}

// ---------- Programación evaluativa ----------
function vistaProgramacion(c) {
  if (!c.grupoId || !c.areaId || !c.periodoId) return '<div class="tarjeta vacio">Selecciona grupo, área y periodo.</div>';
  const pl = obtenerPlanilla(c.grupoId, c.areaId, c.periodoId);
  const suma = pl.criterios.reduce((s, x) => s + (+x.peso || 0), 0);
  const per = porId(S.config.periodos, c.periodoId);
  return `
  <div class="fila" style="justify-content:space-between;margin-bottom:12px">
    <span class="ayuda">Organiza los componentes y actividades evaluativas del periodo${per?.inicio ? ` (${esc(fechaCorta(per.inicio))} – ${esc(fechaCorta(per.fin))})` : ''}. Los porcentajes de los componentes deben sumar 100%.</span>
    <div class="fila">
      <button class="btn" onclick="dialogoCopiarProgramacion('${pl.id}')">📑 Copiar a otros grupos</button>
      <button class="btn" onclick="copiarEstructura('${pl.id}')">Traer de otra planilla</button>
      <button class="btn primario" onclick="exportarProgramacion('${pl.id}')">📄 Exportar para padres (Word)</button>
    </div></div>
  <div class="alerta ${suma === 100 ? 'info' : ''}">Total: <b>${suma}%</b>${suma === 100 ? ' ✔' : ' — los componentes deberían sumar 100%.'}</div>
  ${pl.criterios.map((cr, ci) => `<div class="tarjeta">
    <div class="cabecera" style="align-items:center">
      <div class="fila" style="flex:1;flex-wrap:nowrap"><input value="${esc(cr.nombre)}" style="font-weight:600;font-size:15px;max-width:380px" onchange="cambiarComponente('${pl.id}','${cr.id}','nombre',this.value)">
        <input type="number" min="0" max="100" value="${esc(cr.peso)}" style="width:80px" onchange="cambiarComponente('${pl.id}','${cr.id}','peso',+this.value);render()"> %</div>
      <div class="fila">
        ${ci > 0 ? `<button class="icono" title="Subir" onclick="moverComponente('${pl.id}',${ci},-1)">⬆️</button>` : ''}
        <button class="btn pequeno primario" onclick="agregarActividadProgramada('${pl.id}','${cr.id}')">＋ Actividad</button>
        <button class="icono" title="Eliminar componente" onclick="eliminarCriterio('${pl.id}','${cr.id}')">🗑️</button></div></div>
    ${cr.actividades.length ? `<table class="tabla"><thead><tr><th style="width:22%">Actividad</th><th style="width:130px">Fecha</th><th>Descripción</th><th style="width:20%">Técnica / método</th><th style="width:20%">Instrumento</th><th></th></tr></thead><tbody>
      ${cr.actividades.map((a) => {
        const sug = instrumentoSugerido(a.tecnicaId);
        const actual = porId(S.rubricas, a.rubricaId);
        const nNotas = Object.keys(S.notas[a.id] || {}).length;
        return `<tr>
        <td><input value="${esc(a.nombre)}" onchange="cambiarActividad('${a.id}','nombre',this.value)">${nNotas ? `<div class="ayuda">${nNotas} nota(s)</div>` : ''}</td>
        <td><input type="date" value="${esc(a.fecha || '')}" onchange="cambiarActividad('${a.id}','fecha',this.value)"></td>
        <td><input value="${esc(a.descripcion || '')}" placeholder="¿Qué harán los estudiantes?" onchange="cambiarActividad('${a.id}','descripcion',this.value)"></td>
        <td><select onchange="cambiarActividad('${a.id}','tecnicaId',this.value);render()">${opcionesTecnicas(a.tecnicaId)}</select></td>
        <td><select onchange="cambiarInstrumentoActividad('${a.id}',this.value)">${opcionesInstrumentos(a.rubricaId)}</select>
          ${sug && tipoInstrumento(actual) !== sug ? `<div class="ayuda">Sugerido para esta técnica: <b>${TIPOS_INSTRUMENTO[sug].nombre.toLowerCase()}</b></div>` : ''}</td>
        <td>${calificacionesDe(a.id) ? `<span class="icono" title="Tiene ${calificacionesDe(a.id)} estudiante(s) calificado(s): no se puede eliminar" style="cursor:help">🔒</span>` : `<button class="icono" title="Eliminar actividad" onclick="eliminarActividad('${pl.id}','${cr.id}','${a.id}')">🗑️</button>`}</td></tr>`;
      }).join('')}
    </tbody></table>` : '<p class="ayuda">Sin actividades.</p>'}
    <p class="ayuda" style="margin-bottom:0">La nota del componente es el promedio de sus actividades${cr.actividades.length ? ` (cada una vale ${fmtNota((+cr.peso || 0) / cr.actividades.length)}% de la nota del periodo)` : ''}.</p>
  </div>`).join('')}
  <button class="btn" onclick="agregarCriterio('${pl.id}')">＋ Componente</button>`;
}
function cambiarComponente(plId, crId, k, v) {
  if(!permitirPlanillaDocente(plId))return; porId(porId(S.planillas, plId).criterios, crId)[k] = v; guardar(); }
function moverComponente(plId, i, d) {
  if(!permitirPlanillaDocente(plId))return; const cs = porId(S.planillas, plId).criterios; const [x] = cs.splice(i, 1); cs.splice(i + d, 0, x); guardar(); render(); }
function cambiarActividad(actId, k, v) {
  if(!permitirActividadDocente(actId))return; buscarActividad(actId)[k] = v; guardar(); }
async function cambiarInstrumentoActividad(actId, rubId) {
  const a = buscarActividad(actId);
  if (await asignarInstrumentoActividad(a,rubId)) guardar();
  render();
}
async function asignarInstrumentoActividad(a,rubId) {
  if(!a||!permitirActividadDocente(a.id))return false;
  if (a.rubricaId === rubId) return true;
  if (calificacionesDe(a.id) && !(await confirmar('El nuevo instrumento se usará al volver a calificar. Las notas y valoraciones anteriores quedan en el historial. ¿Cambiarlo?',{boton:'Cambiar',peligro:false}))) return false;
  archivarSeleccion(a.id,porId(S.rubricas,a.rubricaId));
  a.rubricaId = rubId;
  return true;
}
function agregarActividadProgramada(plId, crId) {
  if(!permitirPlanillaDocente(plId))return;
  const cr = porId(porId(S.planillas, plId).criterios, crId);
  cr.actividades.push({ id: uid(), nombre: `${cr.nombre.split(' ')[0]} ${cr.actividades.length + 1}`, fecha: '', descripcion: '', rubricaId: '', tecnicaId: '' });
  guardar(); render();
}

function dialogoCopiarProgramacion(plId) {
  const pl = porId(S.planillas, plId);
  const grupos = S.grupos.filter((g) => g.id !== pl.grupoId).sort(ordenGrupos);
  abrirModal(`<h2>Copiar programación a otros grupos</h2>
    <p class="ayuda">Se copian los componentes, porcentajes y actividades de ${esc(nombreArea(pl.areaId))} – ${esc(nombrePeriodo(pl.periodoId))} (sin notas). Los grupos que ya tengan notas en ese periodo no se modifican.</p>
    ${grupos.length ? grupos.map((g) => `<label style="font-weight:normal;color:inherit;font-size:14px;display:block;margin:4px 0"><input type="checkbox" class="m-g" value="${g.id}" ${areasDeGrupo(g.id).some((a) => a.id === pl.areaId) ? 'checked' : ''}> ${esc(nombreGrupo(g))}</label>`).join('') : '<p>No hay otros grupos.</p>'}
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="copiarProgramacion('${plId}')">Copiar</button></div>`);
}
function copiarProgramacion(plId) {
  if(!permitirPlanillaDocente(plId))return;
  const pl = porId(S.planillas, plId);
  let ok = 0; const omitidos = [];
  for (const el of document.querySelectorAll('.m-g:checked')) {
    const dest = obtenerPlanilla(el.value, pl.areaId, pl.periodoId);
    const tieneNotas = dest.criterios.some((c) => c.actividades.some((a) => Object.keys(S.notas[a.id] || {}).length));
    if (tieneNotas) { omitidos.push(nombreGrupoId(el.value)); continue; }
    dest.criterios = pl.criterios.map((c) => ({ ...c, id: uid(), actividades: c.actividades.map((a) => ({ ...a, id: uid() })) }));
    ok++;
  }
  guardar(); cerrarModal(); render();
  aviso(`Programación copiada a ${ok} grupo(s)${omitidos.length ? `. Omitidos por tener notas: ${omitidos.join(', ')}` : ''}`, omitidos.length ? '' : 'ok');
}

async function exportarProgramacion(plId) {
  const pl = porId(S.planillas, plId);
  const g = porId(S.grupos, pl.grupoId);
  const per = porId(S.config.periodos, pl.periodoId);
  const datos = {
    grupoNombre: nombreGrupo(g), areaNombre: nombreArea(pl.areaId), periodoNombre: per?.nombre || '',
    fechas: per?.inicio ? `${fechaCorta(per.inicio)} – ${fechaCorta(per.fin)}` : '',
    escala: `${S.config.escalaMin} a ${S.config.escalaMax}`, aprobacion: String(S.config.notaAprobacion),
    desempenos: [...S.config.desempenos].reverse().map((d) => [d.nombre, `${fmtNota(d.desde)} – ${fmtNota(d.hasta)}`]),
    componentes: pl.criterios.map((c) => ({
      nombre: c.nombre, peso: c.peso,
      actividades: c.actividades.map((a) => {
        const ins = porId(S.rubricas, a.rubricaId);
        const tec = porId(S.bancoPedagogico, a.tecnicaId);
        return { nombre: a.nombre, fecha: a.fecha ? fechaCorta(a.fecha) : 'Por definir', descripcion: a.descripcion || '',
          evalua: [tec ? tec.nombre : '', ins ? `${TIPOS_INSTRUMENTO[tipoInstrumento(ins)].nombre}: ${ins.nombre.replace(/^[^–]*–\s*/, '')}` : ''].filter(Boolean).join('\n') };
      }),
    })),
  };
  const r = await api.exportarWordCurricular('programacion', `Programación evaluativa ${datos.areaNombre} ${g?.nombre || ''} ${datos.periodoNombre}`, { config: S.config, datos });
  if (r.ok) aviso('Documento de Word creado', 'ok'); else if (r.error) aviso('No se pudo exportar: ' + r.error, 'error');
}

// ---------- Banco de instrumentos ----------
function vistaRubricas() { return vistaBancoInstrumentos(); }

let rubricaEnEdicion = null;
let alGuardarInstrumento = null;
function editarRubrica(id, alGuardar = null, comoCopia = false) {
  if(ui.archivo) return id ? simularInstrumento(id) : aviso('Año en solo lectura','error');
  alGuardarInstrumento = alGuardar;
  rubricaEnEdicion = id ? structuredClone(porId(S.rubricas, id)) : {
    id: null, tipo: 'rubrica', nombre: '', tecnicas: '', descripcion: '',
    criterios: [{ id: uid(), nombre: '' }, { id: uid(), nombre: '' }, { id: uid(), nombre: '' }],
    niveles: nivelesDesempeno(), descriptores: {},
  };
  if (comoCopia) {
    rubricaEnEdicion.id = null;
    rubricaEnEdicion.predeterminado = false;
    rubricaEnEdicion.favorito = false;
    rubricaEnEdicion.nombre += ' (adaptación)';
  }
  rubricaEnEdicion.tipo ||= 'rubrica';
  dibujarEditorRubrica();
}
function cambiarTipoInstrumento(t) {
  const r = rubricaEnEdicion;
  r.tipo = t;
  if (t === 'escala') r.niveles = nivelesFrecuencia();
  if (t === 'rubrica' && (!r.niveles.length || r.niveles[0].nombre === 'Siempre')) r.niveles = nivelesDesempeno();
  dibujarEditorRubrica();
}
function dibujarEditorRubrica() {
  const r = rubricaEnEdicion;
  const t = tipoInstrumento(r);
  const etiqueta = t === 'rubrica' ? 'Criterio' : 'Indicador';
  abrirModal(`<h2>${r.id ? 'Editar' : 'Nuevo'} instrumento de evaluación</h2>
    <div class="rejilla" style="grid-template-columns: 1fr 2fr">
      <div class="campo"><label>Tipo</label><select onchange="cambiarTipoInstrumento(this.value)">${Object.entries(TIPOS_INSTRUMENTO).map(([k, v]) => `<option value="${k}" ${t === k ? 'selected' : ''}>${v.nombre}</option>`).join('')}</select></div>
      <div class="campo"><label>Nombre</label><input value="${esc(r.nombre)}" oninput="rubricaEnEdicion.nombre=this.value" placeholder="Ej.: Rúbrica de exposición oral"></div>
    </div>
    <p class="ayuda" style="margin-top:-6px">${TIPOS_INSTRUMENTO[t].ayuda}</p>
    <div class="campo"><label>Técnicas o actividades con las que se usa</label><input value="${esc(r.tecnicas || '')}" oninput="rubricaEnEdicion.tecnicas=this.value" placeholder="Ej.: Exposición, debate, foro"></div>
    ${camposCatalogoInstrumento(r)}
    <p class="ayuda">Peso relativo por criterio (mayor que 0, hasta 1000; admite decimales): todos con 1 pesan igual; 3 y 1 equivalen a 75% y 25%.</p>
    ${t === 'cotejo' ? `
      <table class="tabla"><thead><tr><th>Indicador (se marca Sí o No)</th><th>Peso</th><th></th></tr></thead><tbody>
      ${r.criterios.map((c, ci) => `<tr><td><input value="${esc(c.nombre)}" oninput="rubricaEnEdicion.criterios[${ci}].nombre=this.value"></td>
        <td style="width:100px">${campoPesoInstrumento(c,ci)}</td><td style="width:40px">${r.criterios.length > 1 ? `<button class="icono" onclick="rubricaEnEdicion.criterios.splice(${ci},1);dibujarEditorRubrica()">🗑️</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <p class="ayuda">La nota es proporcional al peso de los indicadores cumplidos: todos = ${S.config.escalaMax}, ninguno = ${S.config.escalaMin}.</p>`
    : `<div style="overflow-x:auto"><table class="tabla rubrica"><thead><tr><th style="min-width:160px">${etiqueta}</th><th style="min-width:80px">Peso</th>
      ${r.niveles.map((n, i) => `<th style="min-width:${t === 'rubrica' ? 150 : 110}px"><input value="${esc(n.nombre)}" oninput="rubricaEnEdicion.niveles[${i}].nombre=this.value" style="margin-bottom:4px">
        <div class="fila" style="flex-wrap:nowrap">Valor <input type="number" step="0.1" value="${esc(n.valor)}" oninput="rubricaEnEdicion.niveles[${i}].valor=this.valueAsNumber" style="width:70px">
        ${r.niveles.length > 2 ? `<button class="icono" onclick="rubricaEnEdicion.niveles.splice(${i},1);Object.values(rubricaEnEdicion.descriptores).forEach(d=>d.splice(${i},1));dibujarEditorRubrica()">✖</button>` : ''}</div></th>`).join('')}
      <th><button class="btn pequeno" onclick="rubricaEnEdicion.niveles.push({nombre:'Nivel',valor:${S.config.escalaMin}});dibujarEditorRubrica()">＋ Nivel</button></th></tr></thead><tbody>
      ${r.criterios.map((c, ci) => `<tr><td><input value="${esc(c.nombre)}" oninput="rubricaEnEdicion.criterios[${ci}].nombre=this.value"></td>
        <td>${campoPesoInstrumento(c,ci)}</td>${r.niveles.map((_, ni) => t === 'rubrica' ? `<td><textarea oninput="(rubricaEnEdicion.descriptores['${c.id}'] ||= [])[${ni}]=this.value" placeholder="Descriptor…">${esc(r.descriptores?.[c.id]?.[ni] || '')}</textarea></td>` : '<td class="num ayuda">☐</td>').join('')}
        <td>${r.criterios.length > 1 ? `<button class="icono" onclick="rubricaEnEdicion.criterios.splice(${ci},1);dibujarEditorRubrica()">🗑️</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`}
    <button class="btn pequeno" onclick="rubricaEnEdicion.criterios.push({id:uid(),nombre:''});dibujarEditorRubrica()">＋ ${etiqueta}</button>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarRubrica()">Guardar</button></div>`, { ancho: true });
}
function guardarRubrica() {
  const r = rubricaEnEdicion;
  if(!r || ui.archivo || !Object.hasOwn(TIPOS_INSTRUMENTO,tipoInstrumento(r)))return;
  if (!nivelesEnEscala(r)) return avisoEscalaInstrumento();
  if (!r.nombre.trim()) return aviso('Ponle un nombre al instrumento', 'error');
  r.criterios = r.criterios.filter((c) => c.nombre.trim());
  if (!r.criterios.length) return aviso(`Agrega al menos un ${r.tipo === 'rubrica' ? 'criterio' : 'indicador'}`, 'error');
  if (!pesosInstrumentoValidos(r)) return aviso('Cada peso debe ser un número mayor que cero y hasta 1000.','error');
  if (r.tipo !== 'cotejo' && r.niveles.some(n=>!String(n.nombre||'').trim())) return aviso('Pon un nombre a todos los niveles.','error');
  if(ui.archivo) return;
  normalizarCatalogoInstrumento(r);
  if(r.tipo==='cotejo'){r.niveles=[];r.descriptores={};}
  r.descriptores=Object.fromEntries(r.criterios.filter(c=>r.descriptores?.[c.id]).map(c=>[c.id,r.descriptores[c.id]]));
  if (r.id) {
    const i = S.rubricas.findIndex((x) => x.id === r.id);
    const anterior = S.rubricas[i];
    if (i < 0) return aviso('El instrumento ya no existe.','error');
    if(instrumentoCerradoDocente(r.id)&&firmaCalculoInstrumento(anterior)!==firmaCalculoInstrumento(r))return aviso('Este instrumento se usa en un periodo cerrado. Duplica para modificar sus criterios.','error');
    if (JSON.stringify(anterior) !== JSON.stringify(r)) {
      registrarVersionInstrumento(anterior);
      if (firmaCalculoInstrumento(anterior)!==firmaCalculoInstrumento(r)) {
        for (const pl of S.planillas) for (const c of pl.criterios) for (const a of c.actividades) {
          if (a.rubricaId === r.id) archivarSeleccion(a.id,anterior);
        }
      }
    }
    S.rubricas[i] = r;
  } else { r.id = uid(); S.rubricas.push(r); }
  if (alGuardarInstrumento) alGuardarInstrumento(r);
  alGuardarInstrumento = null;
  guardar(); cerrarModal(); render();
}
function duplicarRubrica(id) {
  if(ui.archivo)return;
  const r = structuredClone(porId(S.rubricas, id));
  r.id = uid(); r.nombre += ' (copia)'; r.predeterminado = false; r.favorito=false;
  S.rubricas.push(r); guardar(); render();
}
async function eliminarRubrica(id) {
  if(instrumentoCerradoDocente(id))return aviso('Este instrumento se usa en un periodo cerrado. Reábrelo antes de eliminarlo.','error');
  if(ui.archivo)return;
  const usos = S.planillas.flatMap((p) => p.criterios.flatMap((c) => c.actividades)).filter((a) => a.rubricaId === id);
  if (!(await confirmar(`¿Eliminar este instrumento?${usos.length ? ` Se usa en ${usos.length} actividad(es); sus notas se conservan como notas directas.` : ''}`))) return;
  usos.forEach((a) => { archivarSeleccion(a.id,porId(S.rubricas,id)); a.rubricaId = ''; });
  const r = porId(S.rubricas, id);
  if (r.predeterminado) (S.instrumentosEliminados ||= []).push(id);
  for (const p of S.planeaciones) {
    if (p.rubricaIds?.includes(id)) p.rubricaIds = p.rubricaIds.filter(rid => rid !== id);
  }
  S.rubricas = S.rubricas.filter((x) => x.id !== id);
  delete S.historialInstrumentos?.[id];
  guardar(); render();
}

// ---------- Calificar con un instrumento ----------
let seleccionRubrica = {};
function calificarConRubrica(actId, alumnoId) {
  if(!permitirActividadDocente(actId))return;
  const a = buscarActividad(actId);
  const r = porId(S.rubricas, a.rubricaId);
  if (!r) return aviso('El instrumento de esta actividad ya no existe', 'error');
  if (requiereAdaptarEscala(r) && r.predeterminado) {
    return aviso('Revisa la escala en el banco de instrumentos. Crea una copia adaptada y asígnala a la actividad antes de calificar.', 'error');
  }
  seleccionRubrica = { ...(S.notasRubrica[actId]?.[alumnoId] || {}) };
  delete seleccionRubrica._historial;
  const al = porId(S.alumnos, alumnoId);
  const t = tipoInstrumento(r);
  const dibujar = () => {
    const n = notaDesdeRubrica(r, seleccionRubrica);
    const cuerpo = t === 'cotejo'
      ? `<table class="tabla"><tbody>${r.criterios.map((c) => `<tr><td>${esc(c.nombre)} <span class="ayuda">(${porcentajeInstrumento(r,c).toFixed(1)}%)</span></td><td style="width:150px;white-space:nowrap">
          <button class="btn pequeno ${seleccionRubrica[c.id] === 1 ? 'primario' : ''}" onclick="seleccionRubrica['${c.id}']=1;window._dibRub()">✔ Sí</button>
          <button class="btn pequeno ${seleccionRubrica[c.id] === 0 ? 'peligro' : ''}" style="${seleccionRubrica[c.id] === 0 ? 'background:#fdecec' : ''}" onclick="seleccionRubrica['${c.id}']=0;window._dibRub()">✖ No</button></td></tr>`).join('')}</tbody></table>
          <button class="btn pequeno" style="margin-top:8px" onclick="${r.criterios.map((c) => `seleccionRubrica['${c.id}']=1`).join(';')};window._dibRub()">Marcar todo como Sí</button>`
      : `<div class="rejilla" style="grid-template-columns: repeat(${Math.min(r.criterios.length, t === 'escala' ? 2 : 3)}, 1fr)">
        ${r.criterios.map((c) => `<div><h3>${esc(c.nombre)} <span class="ayuda">(${porcentajeInstrumento(r,c).toFixed(1)}%)</span></h3>${r.niveles.map((nv, i) => `<button class="nivel-btn ${seleccionRubrica[c.id] === i ? 'sel' : ''}" onclick="seleccionRubrica['${c.id}']=${i};window._dibRub()"><b>${esc(nv.nombre)} (${esc(nv.valor)})</b>${r.descriptores?.[c.id]?.[i] ? '<br>' + esc(r.descriptores[c.id][i]) : ''}</button>`).join('')}</div>`).join('')}
        </div>`;
    abrirModal(`<h2>${esc(a.nombre)} – ${esc(nombreAlumno(al))}</h2><p class="ayuda">${TIPOS_INSTRUMENTO[t].nombre}: ${esc(r.nombre)}</p>
      ${cuerpo}
      <h3>Nota: <span class="${claseNota(n)}">${fmtNota(n)}</span> ${chipDesempeno(n)}</h3>
      <div class="botones"><button class="btn peligro" style="margin-right:auto" onclick="guardarNotaRubrica('${actId}','${alumnoId}',true)">Borrar calificación</button>
        <button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarNotaRubrica('${actId}','${alumnoId}')">Guardar</button></div>`, { ancho: true });
  };
  window._dibRub = dibujar;
  dibujar();
}
function guardarNotaRubrica(actId, alumnoId, borrar = false) {
  if(!permitirActividadDocente(actId))return;
  const r = porId(S.rubricas, buscarActividad(actId).rubricaId);
  S.notasRubrica[actId] ||= {};
  if (borrar) { origenNotas('rubrica'); registrarNota(actId, alumnoId, null); }
  else {
    const n = notaDesdeRubrica(r, seleccionRubrica);
    if (n == null) return aviso(tipoInstrumento(r) === 'cotejo' ? 'Marca Sí o No en cada indicador' : 'Selecciona un nivel en cada criterio', 'error');
    if (!nivelesEnEscala(r)) return avisoEscalaInstrumento();
    origenNotas('rubrica');
    registrarValoracion(actId,alumnoId,r,seleccionRubrica,redondear(n));
  }
  guardar(); cerrarModal(); render();
}
