// ================= Plantillas de planeación por grado o grupo =================
// Una plantilla guarda los datos que se repiten en cada planeación de un grado o grupo
// (identificación, diversidad del aula, fundamentación general…). Al crear una planeación
// se aplica automáticamente la plantilla más específica: grupo + área > grupo > grado + área > grado.

const CAMPOS_PLANTILLA = [
  { id: 'identificacion', sec: 'Identificación', campos: [
    { k: 'duracion', t: 'Duración', ph: 'Ej.: 2 horas académicas', linea: true },
    { k: 'minutosSesion', t: 'Minutos por sesión', ph: '55', linea: true, num: true },
    { k: 'numEstudiantes', t: 'Número de estudiantes', ph: 'Se calcula del grupo si lo dejas vacío', linea: true, num: true },
    { k: 'locativos', t: 'Locativos', ph: 'Ej.: Aula de clase y/o sala de cómputo', linea: true },
    { k: 'recursos', t: 'Recursos', ph: 'Ej.: PC (docente), proyector, tablero, marcadores', linea: true },
  ] },
  { id: 'diversidad', sec: 'Diversidad del aula', campos: [
    { k: 'estilos', t: 'Estilos de aprendizaje', ph: 'Cómo aprende mejor el grupo…' },
    { k: 'gustos', t: 'Los gustos', ph: 'Intereses y actividades que motivan al grupo…' },
    { k: 'caracteristicas', t: 'Características del grupo, dificultades y barreras para el aprendizaje y la participación', ph: 'Atención, convivencia, lectura, ritmos, barreras…' },
    { k: 'ajustes', t: 'Ajustes y apoyos', ph: '• Rutinas claras\n• Instrucciones de una en una…', banco: true },
  ] },
  { id: 'fundamentacion', sec: 'Fundamentación', campos: [
    { k: 'componentes', t: 'Componentes del área' },
    { k: 'competencias', t: 'Competencias' },
    { k: 'tme', t: 'Métodos, técnicas y estrategias', banco: true },
  ] },
  { id: 'evaluacion', sec: 'Evaluación', campos: [
    { k: 'evaluacion', t: 'Técnicas e instrumentos de evaluación', banco: true },
  ] },
  { id: 'metodologia', sec: 'Acciones metodológicas', campos: [] },
  { id: 'adicionales', sec: 'Bibliografía y observaciones', campos: [
    { k: 'bibliografia', t: 'Bibliografía y/o cibergrafía' },
  ] },
];
const CLAVES_PLANTILLA = CAMPOS_PLANTILLA.flatMap((s) => s.campos.map((c) => c.k));

function nuevaPlantilla(datos = {}) {
  const p = { id: uid(), nombre: '', alcance: 'grado', grado: 6, grupoId: '', areaId: '', tipoPlan: 'sesion' };
  CLAVES_PLANTILLA.forEach((k) => { p[k] = ''; });
  return Object.assign(p, structuredClone(datos.id ? {} : S.config.plantillaBase || {}), datos);
}
function descripcionAlcance(t) {
  const quien = t.alcance === 'grupo' ? `Grupo ${nombreGrupoId(t.grupoId)}` : `Grado ${t.grado}°`;
  return quien + (t.areaId ? ` · ${nombreArea(t.areaId)}` : ' · todas las áreas');
}
function nombrePlantilla(t) { return t.nombre || descripcionAlcance(t); }

// Convierte el antiguo "perfil de diversidad" de cada grupo en una plantilla de grupo
function migrarPlantillas() {
  S.plantillas ||= [];
  for (const g of S.grupos) {
    if (!g.diversidad || !Object.values(g.diversidad).some(Boolean)) continue;
    if (!S.plantillas.some((t) => t.alcance === 'grupo' && t.grupoId === g.id && !t.areaId)) {
      S.plantillas.push(nuevaPlantilla({ nombre: `Plantilla ${nombreGrupo(g)}`, alcance: 'grupo', grupoId: g.id, grado: g.grado, ...g.diversidad }));
    }
    delete g.diversidad;
  }
}

// La plantilla más específica para un grupo y un área
function plantillasPara(grupoId, areaId) {
  const g = porId(S.grupos, grupoId);
  const puntaje = (t) => {
    if (t.areaId && t.areaId !== areaId) return -1;
    if (t.alcance === 'grupo') return t.grupoId === grupoId ? (t.areaId ? 4 : 3) : -1;
    return g && +t.grado === +g.grado ? (t.areaId ? 2 : 1) : -1;
  };
  return S.plantillas.map((t) => ({ t, s: puntaje(t) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s || Number(!!a.t.seccionesLibres) - Number(!!b.t.seccionesLibres)).map((x) => x.t);
}
function plantillaSugerida(grupoId, areaId) { return plantillasPara(grupoId, areaId)[0] || null; }

function aplicarPlantilla(p, t, reemplazar = false) {
  if (!t) return 0;
  p.editarFormato = !!t.editarFormato;
  p.mostrarConsigna = !!t.mostrarConsigna;
  p.seccionesBase = t.seccionesBase ? [...t.seccionesBase] : (t.seccionesLibres ? [] : undefined);
  if (t.seccionesLibres) {
    const previas = p.seccionesLibres || [];
    const nuevas = structuredClone(t.seccionesLibres);
    for (const seccion of nuevas) {
      const previa = previas.find(s => s.id === seccion.id);
      if (!previa || reemplazar) continue;
      for (const campo of seccion.campos) {
        const anterior = previa.campos.find(c => c.id === campo.id);
        if (anterior?.valor) campo.valor = anterior.valor;
      }
      seccion.campos.push(...previa.campos.filter(c => c.valor && !seccion.campos.some(n => n.id === c.id)));
    }
    if (!reemplazar) nuevas.push(...previas.filter(s => s.campos.some(c => c.valor) && !nuevas.some(n => n.id === s.id)));
    p.seccionesLibres = nuevas;
  } else if (reemplazar) delete p.seccionesLibres;
  if (t.camposPropios) {
    p.camposPropios ||= [];
    for (const campo of t.camposPropios) {
      const existente = p.camposPropios.find(c => c.nombre === campo.nombre && (c.seccion || 'adicionales') === (campo.seccion || 'adicionales'));
      if (!existente) p.camposPropios.push({...campo}); else if (reemplazar || !existente.valor) existente.valor = campo.valor;
    }
  }
  if (reemplazar || !p.ocultosFormato) p.ocultosFormato = [...(t.ocultosFormato || [])];
  let n = (t.seccionesLibres || []).reduce((total,s) => total + s.campos.length,0);
  for (const k of CLAVES_PLANTILLA) {
    if (k === 'minutosSesion' || k === 'numEstudiantes') continue;
    if (t[k] && (reemplazar || !p[k])) { p[k] = t[k]; n++; }
  }
  if (+t.minutosSesion) (p.sesiones || []).forEach((s) => { if (reemplazar || !s.duracion || s.duracion === 55) s.duracion = +t.minutosSesion; });
  if (+t.numEstudiantes) p.numEstudiantes = +t.numEstudiantes;
  p.plantillaId = t.id;
  return n;
}
function numEstudiantesPlan(p) {
  const n = p.grupoId ? alumnosDe(p.grupoId).length : 0;
  return n || +p.numEstudiantes || '';
}

// ---------- Vista ----------
RENDERS.plantillas = () => {
  const lista = [...S.plantillas].sort((a, b) => (+a.grado - +b.grado) || nombrePlantilla(a).localeCompare(nombrePlantilla(b), 'es'));
  return `
  <div class="cabecera"><div><h1>Plantillas de planeación</h1>
    <p class="sub">Crea tu propio formato o parte del de Tiza. Elige la plantilla al crear una planeación.</p></div>
    <div class="acciones"><button class="btn" onclick="ir('planeaciones')">← Planeaciones</button>
      ${S.grupos.length ? `<button class="btn" onclick="crearPlantillasPorGrado()" title="Crea una plantilla vacía por cada grado de tus grupos que aún no tenga">＋ Una por cada grado</button>` : ''}
      <button class="btn" onclick="editarPlantilla()">Usar formato de Tiza</button>
      <button class="btn primario" onclick="editarPlantilla(null,{seccionesLibres:[]})">Crear desde cero</button></div></div>
  ${lista.length ? `<div class="banco">${lista.map((t) => {
    const usos = S.planeaciones.filter((p) => p.plantillaId === t.id).length;
    return `<div class="tarjeta">
      <div><span class="chip ${t.alcance === 'grupo' ? 'sesion' : 'semanal'}">${t.alcance === 'grupo' ? 'Por grupo' : 'Por grado'}</span> <span class="chip">${esc(descripcionAlcance(t))}</span></div>
      <div class="tit">${esc(nombrePlantilla(t))}</div>
      <div class="ayuda">${[t.duracion, t.numEstudiantes ? t.numEstudiantes + ' estudiantes' : (t.alcance === 'grupo' ? alumnosDe(t.grupoId).length + ' estudiantes' : ''), t.locativos].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="ayuda">${t.seccionesLibres ? t.seccionesLibres.map(s => esc(s.nombre)).join(' · ') : esc((t.gustos || t.estilos || '').slice(0, 140))}</div>
      <div class="pie"><button class="btn pequeno primario" onclick="editarPlantilla('${t.id}')">✏️ Editar</button>
        <button class="btn pequeno" onclick="duplicarPlantilla('${t.id}')">📑 Duplicar</button>
        <button class="btn pequeno peligro" onclick="eliminarPlantilla('${t.id}')">🗑️</button>
        ${usos ? `<span class="ayuda">Usada en ${usos} planeación(es)</span>` : ''}</div>
    </div>`;
  }).join('')}</div>`
    : `<div class="tarjeta vacio"><div class="grande">📋</div>Aún no tienes plantillas.<br>Crea una por cada grado (por ejemplo, "Sexto") o por cada grupo (por ejemplo, "601").<br><br>
      <button class="btn primario" onclick="editarPlantilla(null,{seccionesLibres:[]})">＋ Crear la primera plantilla desde cero</button>
</div>`}`;
};

function crearPlantillasPorGrado() {
  const nombres = { 1: 'Primero', 2: 'Segundo', 3: 'Tercero', 4: 'Cuarto', 5: 'Quinto', 6: 'Sexto', 7: 'Séptimo', 8: 'Octavo', 9: 'Noveno', 10: 'Décimo', 11: 'Undécimo' };
  let n = 0;
  for (const gr of [...new Set(S.grupos.map((g) => +g.grado))].sort((a, b) => a - b)) {
    if (S.plantillas.some((t) => t.alcance === 'grado' && +t.grado === gr && !t.areaId)) continue;
    S.plantillas.push(nuevaPlantilla({ nombre: `Plantilla ${nombres[gr] || gr + '°'}`, alcance: 'grado', grado: gr }));
    n++;
  }
  guardar(); render();
  aviso(`Se crearon ${n} plantilla(s). Complétalas con los datos de cada grado.`, 'ok');
}

let plantillaEnEdicion = null;
let destinoEditorFormato = '';
const seccionesBaseDisponibles = [
  ...CAMPOS_PLANTILLA, {id:'malla', sec:'Malla curricular'}, {id:'pei', sec:'Orientaciones del PEI'}
];
function incluyeSeccionBase(formato, id) {
  return formato.seccionesBase?.includes(id) ?? !formato.seccionesLibres;
}
function permiteEditarFormato(p) {
  const origen = porId(S.plantillas,p.plantillaId);
  return origen ? !!origen.editarFormato : !!p.editarFormato;
}
function consignaVisible(p) {
  return p.mostrarConsigna ?? p.sesiones?.some(s => MOMENTOS.some(m => s[m.k + 'Alumno']?.trim())) ?? false;
}
function elegirSeccionBase(id, visible) {
  const t = plantillaEnEdicion;
  const seleccion = seccionesBaseDisponibles.filter(s => s.id === id ? visible : incluyeSeccionBase(t,s.id));
  t.seccionesBase = seleccion.map(s => s.id);
  const modal = document.getElementById('modal');
  const scroll = modal.scrollTop;
  dibujarEditorPlantilla();
  document.getElementById('selector-secciones-base').open = true;
  modal.scrollTop = scroll;
}
function editarBaseConfigurada() {
  destinoEditorFormato = 'base';
  plantillaEnEdicion = nuevaPlantilla();
  dibujarEditorPlantilla();
}
function editarEstructuraLibrePlan(id) {
  const p = porId(S.planeaciones,id);
  if (!p || !permiteEditarFormato(p)) return;
  destinoEditorFormato = 'plan';
  plantillaEnEdicion = structuredClone(p);
  dibujarEditorPlantilla();
}
function editarPlantilla(id, datos) {
  destinoEditorFormato = '';
  plantillaEnEdicion = id ? structuredClone(porId(S.plantillas, id)) : nuevaPlantilla(datos || {});
  if (datos?.seccionesLibres && !datos.id) plantillaEnEdicion.seccionesBase = [];
  dibujarEditorPlantilla();
}
function dibujarEditorPlantilla() {
  const t = plantillaEnEdicion;
  const grupos = [...S.grupos].sort(ordenGrupos);
  const nGrupo = t.alcance === 'grupo' && t.grupoId ? alumnosDe(t.grupoId).length : 0;
  const campo = (c) => {
    if (t.ocultosFormato?.includes(c.k)) return '';
    const val = esc(t[c.k] || '');
    const ph = c.k === 'numEstudiantes' && nGrupo ? `${nGrupo} (según la lista del grupo)` : c.ph || '';
    const lbl = `${esc(c.t)}${c.banco ? botonBanco('pt-' + c.k, c.k === 'evaluacion' ? 'valoracion' : '') : ''}`;
    return c.linea
      ? `<div class="campo"><label>${lbl}</label><input id="pt-${c.k}" ${c.num ? 'type="number" min="0"' : ''} value="${val}" placeholder="${esc(ph)}" oninput="plantillaEnEdicion['${c.k}']=this.value"></div>`
      : `<div class="campo"><label>${lbl}</label><textarea id="pt-${c.k}" placeholder="${esc(ph)}" oninput="plantillaEnEdicion['${c.k}']=this.value">${val}</textarea></div>`;
  };
  abrirModal(`<h2>${destinoEditorFormato === 'base' ? 'Plantilla base de Tiza' : destinoEditorFormato === 'plan' ? 'Formato de esta planeación' : (porId(S.plantillas, t.id) ? 'Editar' : 'Nueva') + ' plantilla de planeación'}</h2>
    ${!destinoEditorFormato ? `
    <div class="rejilla r4">
      <div class="campo" style="grid-column: span 2"><label>Nombre</label><input value="${esc(t.nombre)}" placeholder="Ej.: Plantilla Sexto" oninput="plantillaEnEdicion.nombre=this.value"></div>
      <div class="campo"><label>Se aplica a</label><select onchange="plantillaEnEdicion.alcance=this.value;dibujarEditorPlantilla()">
        <option value="grado" ${t.alcance === 'grado' ? 'selected' : ''}>Todo un grado</option><option value="grupo" ${t.alcance === 'grupo' ? 'selected' : ''}>Un grupo</option></select></div>
      ${t.alcance === 'grado'
        ? `<div class="campo"><label>Grado</label><select onchange="plantillaEnEdicion.grado=+this.value">${GRADOS.map((g) => `<option value="${g}" ${+t.grado === g ? 'selected' : ''}>${g}°</option>`).join('')}</select></div>`
        : `<div class="campo"><label>Grupo</label><select onchange="plantillaEnEdicion.grupoId=this.value;plantillaEnEdicion.grado=(porId(S.grupos,this.value)||{}).grado||plantillaEnEdicion.grado;dibujarEditorPlantilla()">${opciones(grupos, t.grupoId, { vacio: 'Selecciona…', texto: nombreGrupo })}</select></div>`}
      <div class="campo"><label>Área (opcional)</label><select onchange="plantillaEnEdicion.areaId=this.value">${opcionesAreas(t.areaId, 'Todas las áreas')}</select></div>
    </div>` : ''}
    ${destinoEditorFormato !== 'plan' ? `<div class="campo"><label>Tipo de planeación por defecto</label><select onchange="plantillaEnEdicion.tipoPlan=this.value">${Object.entries(TIPOS_PLAN).map(([k, v]) => `<option value="${k}" ${t.tipoPlan === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <label><input type="checkbox" ${t.editarFormato ? 'checked' : ''} onchange="plantillaEnEdicion.editarFormato=this.checked"> Permitir personalizar campos en las planeaciones creadas con esta plantilla</label>` : ''}
    <details class="tarjeta" id="selector-secciones-base" ${t.seccionesLibres && !t.seccionesLibres.length ? 'open' : ''}><summary>Elegir secciones del formato de Tiza</summary>
      <div class="formato-opciones">${seccionesBaseDisponibles.map(s => `<label><input type="checkbox" ${incluyeSeccionBase(t,s.id) ? 'checked' : ''} onchange="elegirSeccionBase('${s.id}',this.checked)"> ${esc(s.sec)}</label>`).join('')}</div></details>
    ${t.seccionesLibres ? constructorPlantillaLibre(t) : ''}
    ${CAMPOS_PLANTILLA.filter(s => destinoEditorFormato !== 'plan' && incluyeSeccionBase(t,s.id)).map((s) => `<h3>${s.sec}</h3><div class="rejilla ${s.campos.some((c) => c.linea) ? 'r3' : 'r2'}">${s.campos.map(campo).join('')}</div>${editorFormatoClase(t,true,s.id)}`).join('')}
    <div class="botones pie-plantilla"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="guardarPlantilla()">${destinoEditorFormato ? 'Guardar cambios' : 'Guardar plantilla'}</button></div>`, { ancho: true });
}
function constructorPlantillaLibre(t) {
  const acciones = (i,j,pos,total) => {
    const boton = (texto,accion) => `<button type="button" class="btn pequeno" onclick="modificarFormatoLibre(${i},${j},'${accion}')">${texto}</button>`;
    return `<div class="fila">${pos > 0 ? boton('Subir','subir') : ''}${pos + 1 < total ? boton('Bajar','bajar') : ''}
      ${boton(j < 0 ? 'Quitar sección' : 'Quitar campo','quitar')}</div>`;
  };
  return `<h3>Secciones de la plantilla</h3>
    ${t.seccionesLibres.map((s,i) => `<section class="tarjeta">
      <label>Nombre de la sección<input id="libre-s-${i}" value="${esc(s.nombre)}" oninput="plantillaEnEdicion.seccionesLibres[${i}].nombre=this.value"></label>
      ${acciones(i,-1,i,t.seccionesLibres.length)}
      ${s.campos.map((c,j) => `<div class="campo-libre">
        <label>Nombre del campo<input id="libre-c-${i}-${j}" value="${esc(c.nombre)}" oninput="plantillaEnEdicion.seccionesLibres[${i}].campos[${j}].nombre=this.value"></label>
        <label>Texto inicial (opcional)<textarea oninput="plantillaEnEdicion.seccionesLibres[${i}].campos[${j}].valor=this.value">${esc(c.valor)}</textarea></label>
        ${acciones(i,j,j,s.campos.length)}</div>`).join('')}
      <button class="btn" onclick="modificarFormatoLibre(${i},-1,'campo')">Añadir campo</button>
    </section>`).join('')}
    <button class="btn" onclick="modificarFormatoLibre(-1,-1,'seccion')">Añadir sección</button>`;
}
function modificarFormatoLibre(i,j,accion) {
  const secciones = plantillaEnEdicion.seccionesLibres;
  const lista = j < 0 ? secciones : secciones[i].campos;
  const pos = j < 0 ? i : j;
  let foco;
  if (accion === 'seccion') {
    secciones.push({id:uid(),nombre:'',campos:[]});
    foco = 'libre-s-' + (secciones.length - 1);
  } else if (accion === 'campo') {
    const campos = secciones[i].campos;
    campos.push({id:uid(),nombre:'',valor:''});
    foco = `libre-c-${i}-${campos.length-1}`;
  } else if (accion === 'quitar') lista.splice(pos,1);
  else {
    const destino = pos + (accion === 'subir' ? -1 : 1);
    lista.splice(destino,0,lista.splice(pos,1)[0]);
    foco = j < 0 ? 'libre-s-' + destino : `libre-c-${i}-${destino}`;
  }
  const modal = document.getElementById('modal');
  const scroll = modal.scrollTop;
  dibujarEditorPlantilla();
  modal.scrollTop = scroll;
  document.getElementById(foco)?.focus();
}
function guardarPlantilla() {
  const t = plantillaEnEdicion;
  if (t.seccionesLibres?.some(s => !s.nombre.trim() || s.campos.some(c => !c.nombre.trim()))) return aviso('Escribe el nombre de cada sección y campo.', 'error');
  if (destinoEditorFormato) {
    if (destinoEditorFormato === 'base') {
      const { id, nombre, alcance, grado, grupoId, areaId, ...formato } = t;
      S.config.plantillaBase = formato;
    } else {
      const p = porId(S.planeaciones,t.id);
      if (!p || !permiteEditarFormato(p)) return;
      p.seccionesLibres = t.seccionesLibres;
      p.seccionesBase = t.seccionesBase;
      tocarPlan(p);
    }
    guardar(); cerrarModal(); render(); return;
  }
  if (t.alcance === 'grupo' && !t.grupoId) return aviso('Selecciona el grupo', 'error');
  if (t.alcance === 'grupo') t.grado = (porId(S.grupos, t.grupoId) || {}).grado || t.grado;
  const choca = !t.seccionesLibres && S.plantillas.find((x) => !x.seccionesLibres && x.id !== t.id && x.alcance === t.alcance && (x.areaId || '') === (t.areaId || '') && (t.alcance === 'grupo' ? x.grupoId === t.grupoId : +x.grado === +t.grado));
  if (choca) return aviso(`Ya existe una plantilla para ${descripcionAlcance(t)}: "${nombrePlantilla(choca)}". Edítala en lugar de crear otra.`, 'error');
  if (!t.nombre.trim()) t.nombre = 'Plantilla ' + descripcionAlcance(t);
  const i = S.plantillas.findIndex((x) => x.id === t.id);
  if (i >= 0) S.plantillas[i] = t; else S.plantillas.push(t);
  guardar(); cerrarModal(); render();
  aviso('Plantilla guardada', 'ok');
}
function duplicarPlantilla(id) {
  const t = structuredClone(porId(S.plantillas, id));
  t.id = uid(); t.nombre += ' (copia)';
  if (t.alcance === 'grado') t.grado = Math.min(11, +t.grado + 1);
  editarPlantilla(null, t);
  plantillaEnEdicion.id = t.id;
}
async function eliminarPlantilla(id) {
  if (!(await confirmar(`¿Eliminar la plantilla "${nombrePlantilla(porId(S.plantillas, id))}"? Las planeaciones ya creadas no cambian.`))) return;
  S.plantillas = S.plantillas.filter((t) => t.id !== id);
  guardar(); render();
}

// ---------- Desde el editor de una planeación ----------
function dialogoAplicarPlantilla(planId) {
  const p = porId(S.planeaciones, planId);
  const sug = plantillasPara(p.grupoId, p.areaId);
  const otras = S.plantillas.filter((t) => !sug.includes(t));
  if (!S.plantillas.length) {
    abrirModal(`<h2>Plantillas</h2><p>Aún no tienes plantillas. Puedes crear una a partir de esta planeación con <b>"Guardar como plantilla"</b>.</p>
      <div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`);
    return;
  }
  abrirModal(`<h2>Aplicar una plantilla</h2>
    <div class="campo"><label>Plantilla</label><select id="m-pt" onchange="previsualizarPlantilla('${planId}')">
      ${sug.length ? `<optgroup label="Para este grupo y área">${sug.map((t) => `<option value="${t.id}">${esc(nombrePlantilla(t))} — ${esc(descripcionAlcance(t))}</option>`).join('')}</optgroup>` : ''}
      ${otras.length ? `<optgroup label="Otras">${otras.map((t) => `<option value="${t.id}">${esc(nombrePlantilla(t))} — ${esc(descripcionAlcance(t))}</option>`).join('')}</optgroup>` : ''}
    </select></div>
    <label>Cómo aplicar la plantilla<select id="m-pt-modo" onchange="previsualizarPlantilla('${planId}')"><option value="contenido">Copiar contenido a campos vacíos</option><option value="formato">Adoptar la estructura de la plantilla</option></select></label>
    <p id="m-pt-previa" style="white-space:pre-line"></p>
    <div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="ejecutarAplicarPlantilla('${planId}')">Aplicar</button></div>`);
  previsualizarPlantilla(planId);
}
function copiarContenidoPlantilla(p,t) {
  let n = 0;
  for (const s of CAMPOS_PLANTILLA.filter(s => incluyeSeccionBase(p,s.id))) {
    for (const {k} of s.campos) {
      if (p.ocultosFormato?.includes(k) || !t[k]) continue;
      if (k === 'minutosSesion') {
        for (const ses of p.sesiones || []) if (!ses.duracion) { ses.duracion = +t[k]; n++; }
      } else if (!p[k]) { p[k] = t[k]; n++; }
    }
  }
  for (const c of p.camposPropios || []) {
    if (c.valor || !incluyeSeccionBase(p,c.seccion || 'adicionales')) continue;
    const origen = t.camposPropios?.find(x => x.nombre === c.nombre && (x.seccion || 'adicionales') === (c.seccion || 'adicionales'));
    if (origen?.valor) { c.valor = origen.valor; n++; }
  }
  for (const s of p.seccionesLibres || []) {
    const origen = t.seccionesLibres?.find(x => x.id === s.id);
    for (const c of s.campos) {
      const valor = origen?.campos.find(x => x.id === c.id)?.valor;
      if (!c.valor && valor) { c.valor = valor; n++; }
    }
  }
  return n;
}
function adoptarFormatoPlantilla(p,t) {
  // Conserva secciones propias con trabajo ya escrito cuando se adopta una base.
  if (!t.seccionesLibres && p.seccionesLibres) {
    p.seccionesLibres = p.seccionesLibres.filter(s => s.campos.some(c => c.valor));
    if (!p.seccionesLibres.length) delete p.seccionesLibres;
  }
  const formato = {...t, seccionesBase:seccionesBaseDisponibles.filter(s => incluyeSeccionBase(t,s.id)).map(s => s.id)};
  p.ocultosFormato = [...(t.ocultosFormato || [])];
  const duraciones = (p.sesiones || []).map(s => s.duracion);
  const alumnos = p.numEstudiantes;
  aplicarPlantilla(p,formato);
  duraciones.forEach((v,i) => { if (v) p.sesiones[i].duracion = v; });
  if (alumnos) p.numEstudiantes = alumnos;
}
function previsualizarPlantilla(planId) {
  const p = porId(S.planeaciones,planId);
  const t = porId(S.plantillas,document.getElementById('m-pt').value);
  const copia = structuredClone(p);
  const adoptar = document.getElementById('m-pt-modo').value === 'formato';
  const n = adoptar ? adoptarFormatoPlantilla(copia,t) : copiarContenidoPlantilla(copia,t);
  const secciones = seccionesBaseDisponibles.filter(s => incluyeSeccionBase(copia,s.id) && (s.id !== 'pei' || S.config.peiOrientaciones?.trim())).map(s => s.sec);
  const ocultos = [];
  for (const s of CAMPOS_PLANTILLA) {
    const campos = [...s.campos.map(c => [c.k,c.t]),...(CAMPOS_PLAN_POR_SECCION[s.id] || [])];
    for (const [k,nombre] of campos) if (copia[k] && (!incluyeSeccionBase(copia,s.id) || copia.ocultosFormato?.includes(k))) ocultos.push(nombre);
  }
  for (const c of copia.camposPropios || []) if (c.valor && !incluyeSeccionBase(copia,c.seccion || 'adicionales')) ocultos.push(c.nombre);
  if (copia.sesiones?.length && !incluyeSeccionBase(copia,'metodologia')) ocultos.push('Sesiones y momentos de clase');
  if (copia.criterios?.length && !incluyeSeccionBase(copia,'evaluacion')) ocultos.push('Criterios de evaluación');
  if (copia.rubricaIds?.length && !incluyeSeccionBase(copia,'evaluacion')) ocultos.push('Rúbricas vinculadas');
  document.getElementById('m-pt-previa').textContent = [
    adoptar ? 'Se conservará el contenido escrito.' : `Se llenarán ${n} campos vacíos del formato actual.`,
    'Secciones visibles: ' + [...(copia.seccionesLibres || []).map(s => s.nombre),...secciones].join(', '),
    ocultos.length ? 'Contenido que quedará oculto: ' + ocultos.join(', ') : ''
  ].filter(Boolean).join('\n');
}
function ejecutarAplicarPlantilla(planId) {
  const p = porId(S.planeaciones,planId);
  const t = porId(S.plantillas,document.getElementById('m-pt').value);
  if (document.getElementById('m-pt-modo').value === 'formato') adoptarFormatoPlantilla(p,t);
  else copiarContenidoPlantilla(p,t);
  tocarPlan(p); cerrarModal(); render(); aviso('Planeación actualizada','ok');
}
function guardarComoPlantilla(planId) {
  const p = porId(S.planeaciones, planId);
  const g = porId(S.grupos, p.grupoId);
  const existente = p.plantillaId && porId(S.plantillas, p.plantillaId);
  const base = existente ? structuredClone(existente) : nuevaPlantilla({
    alcance: g ? 'grupo' : 'grado', grupoId: g ? g.id : '', grado: g ? g.grado : (p.gradoOrigen || 6),
    nombre: g ? `Plantilla ${nombreGrupo(g)}` : '', tipoPlan: p.tipo,
  });
  CLAVES_PLANTILLA.forEach((k) => { if (k !== 'minutosSesion' && k !== 'numEstudiantes' && p[k]) base[k] = p[k]; });
  if (p.sesiones?.[0]?.duracion) base.minutosSesion = p.sesiones[0].duracion;
  if (p.seccionesLibres) base.seccionesLibres = structuredClone(p.seccionesLibres);
  else delete base.seccionesLibres;
  base.seccionesBase = p.seccionesBase?.slice();
  base.editarFormato = !!p.editarFormato;
  base.mostrarConsigna = consignaVisible(p);
  base.camposPropios = structuredClone(p.camposPropios || []);
  base.ocultosFormato = [...(p.ocultosFormato || [])];
  editarPlantilla(null, base);
  plantillaEnEdicion.id = base.id;
}

// Estos campos pueden ocultarse sin perder los valores guardados.
const CAMPOS_PLAN_POR_SECCION = {
  identificacion: [['titulo','Tema / título'], ['tipo','Tipo'], ['estado','Estado'], ['grupoId','Grado / grupo'], ['areaId','Área / asignatura'], ['periodoId','Período'], ['fechaInicio','Fecha de inicio'], ['fechaFin','Fecha de finalización']],
  fundamentacion: [['estandares','Estándares'], ['dba','DBA'], ['evidencias','Evidencias'], ['unidad','Unidad'], ['objetivo','Objetivo'], ['pregunta','Pregunta problematizadora'], ['desempenoSaber','Saber'], ['desempenoHacer','Hacer'], ['desempenoSer','Ser']],
  adicionales: [['observaciones','Observaciones']],
};
function editorFormatoClase(p, plantilla, seccion) {
  const grupo = CAMPOS_PLANTILLA.find(s => s.id === seccion);
  const campos = grupo.campos.filter(c => plantilla || c.k !== 'minutosSesion').map(c => [c.k,c.t]).concat(CAMPOS_PLAN_POR_SECCION[seccion] || []);
  const id = `formato-${plantilla}-${seccion}`;
  const propios = (p.camposPropios || []).map((campo,i) => ({campo,i})).filter(({campo}) => (campo.seccion || 'adicionales') === seccion);
  const valores = `<div class="formato-propios">${propios.map(({campo,i}) => `<div class="campo"><label for="${id}-valor-${i}">${esc(campo.nombre)}</label><textarea id="${id}-valor-${i}" oninput="valorCampoClase(${plantilla},${i},this.value)">${esc(campo.valor)}</textarea></div>`).join('')}</div>
  `;
  if (!plantilla && !permiteEditarFormato(p)) return valores;
  return valores + `<details class="formato-ajustes" id="${id}"><summary>Personalizar campos de ${esc(grupo.sec)}</summary>
    ${seccion === 'metodologia' ? `<label><input type="checkbox" ${consignaVisible(p) ? 'checked' : ''} onchange="objetoFormatoClase(${plantilla}).mostrarConsigna=this.checked;refrescarFormatoClase(${plantilla})"> Consigna para proyectar al estudiante</label>` : ''}
    <div class="formato-opciones">${campos.map(([k,t]) => `<label><input type="checkbox" ${p.ocultosFormato?.includes(k) ? '' : 'checked'} onchange="visibilidadCampoClase(${plantilla},'${k}',this.checked)"> ${esc(t)}</label>`).join('')}</div>
    <form class="formato-alta" onsubmit="event.preventDefault();agregarCampoClase(${plantilla},'${seccion}')"><label>Nombre del campo nuevo<input required name="nombreCampo" id="${id}-nombre"></label><button class="btn" type="submit">Agregar campo</button></form>
    ${propios.map(({campo,i}) => `<button class="btn pequeno" onclick="quitarCampoClase(${plantilla},${i})">Quitar «${esc(campo.nombre)}»</button>`).join(' ')}
    </details>`;
}
function objetoFormatoClase(plantilla) { return plantilla ? plantillaEnEdicion : porId(S.planeaciones,ui.params.id); }
function refrescarFormatoClase(plantilla) {
  const modal = document.getElementById('modal');
  const contenedor = plantilla ? modal : document.getElementById('contenido');
  const activos = [...contenedor.querySelectorAll('.formato-ajustes[open]')].map(el => ({id:el.id, nombre:el.querySelector('input[name=nombreCampo]').value}));
  const scroll = modal.scrollTop;
  const foco = document.activeElement;
  const panel = foco.closest('.formato-ajustes');
  const indice = panel ? [...panel.querySelectorAll('input,button')].indexOf(foco) : -1;
  if (plantilla) dibujarEditorPlantilla(); else { tocarPlan(objetoFormatoClase(false)); render(); }
  for (const {id,nombre} of activos) {
    document.getElementById(id).open = true;
    document.getElementById(id + '-nombre').value = nombre;
  }
  if (plantilla) modal.scrollTop = scroll;
  document.getElementById(panel?.id)?.querySelectorAll('input,button')[indice]?.focus({preventScroll:true});
}
function visibilidadCampoClase(plantilla,k,visible) {
  const p = objetoFormatoClase(plantilla), ocultos = new Set(p.ocultosFormato || []);
  if (visible) ocultos.delete(k); else ocultos.add(k);
  p.ocultosFormato = [...ocultos]; refrescarFormatoClase(plantilla);
}
function agregarCampoClase(plantilla,seccion) {
  const nombre = document.getElementById(`formato-${plantilla}-${seccion}-nombre`).value.trim();
  if (!nombre) return aviso('Escribe el nombre del campo.','error');
  const p = objetoFormatoClase(plantilla);
  const repetido = p.camposPropios?.some(c => (c.seccion || 'adicionales') === seccion && c.nombre.localeCompare(nombre, 'es', {sensitivity:'accent'}) === 0);
  if (repetido) return aviso('Ese campo ya existe en esta sección.', 'error');
  document.getElementById(`formato-${plantilla}-${seccion}-nombre`).value = '';
  (p.camposPropios ||= []).push({nombre,valor:'',seccion}); refrescarFormatoClase(plantilla);
}
function valorCampoClase(plantilla,i,valor) {
  const p = objetoFormatoClase(plantilla);
  p.camposPropios[i].valor = valor;
  if (!plantilla) tocarPlan(p);
}
function quitarCampoClase(plantilla,i) {
  objetoFormatoClase(plantilla).camposPropios.splice(i,1); refrescarFormatoClase(plantilla);
}
