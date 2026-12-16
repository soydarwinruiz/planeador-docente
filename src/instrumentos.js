// Banco único de instrumentos: catálogo, búsqueda, versiones, importación y exportación.
RENDERS.instrumentos = () => '<div class="cabecera"><div><h1>Banco de instrumentos</h1><p class="sub">Crea una vez y reutiliza en cualquier grupo, área, periodo o año nuevo.</p></div></div>'+flexLista()+vistaBancoInstrumentos();
function ordenInstrumentosBanco(a,b){return Number(!!b.favorito)-Number(!!a.favorito)||String(a.nombre).localeCompare(String(b.nombre),'es');}
function textoBusquedaInstrumento(r){return [r.nombre,r.tecnicas,r.descripcion,r.categoria,r.areaCatalogo,r.gradoCatalogo,r.competenciaCatalogo,...(Array.isArray(r.etiquetas)?r.etiquetas:[]),...(r.criterios||[]).map(c=>c.nombre)].filter(Boolean).join(' ');}
function filtrosBancoInstrumento(){return ui.bancoInstrumentos||={texto:'',tipo:'',area:'',grado:'',categoria:'',favoritos:false};}
function catalogoInstrumentoOpciones(campo,sel,todos){const vals=[...new Set(S.rubricas.map(r=>r[campo]).filter(x=>typeof x==='string'&&x.trim()))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));return '<option value="">'+todos+'</option>'+vals.map(v=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(v)+'</option>').join('');}
function instrumentosFiltrados(){
  const f=filtrosBancoInstrumento(),q=normalizar(f.texto).split(/\s+/).filter(Boolean);
  return S.rubricas.filter(r=>(!f.tipo||tipoInstrumento(r)===f.tipo)&&(!f.area||r.areaCatalogo===f.area)&&(!f.grado||r.gradoCatalogo===f.grado)&&(!f.categoria||r.categoria===f.categoria)&&(!f.favoritos||r.favorito)&&q.every(w=>normalizar(textoBusquedaInstrumento(r)).includes(w))).sort(ordenInstrumentosBanco);
}
function vistaBancoInstrumentos(){
  const f=filtrosBancoInstrumento();
  return '<div class="tarjeta"><div class="fila" style="justify-content:space-between"><div><b>Biblioteca reutilizable</b><p class="ayuda">Los instrumentos se guardan en el banco. Asígnalos a una actividad en Programación evaluativa o vincúlalos a una planeación. Se conservan al iniciar otro año.</p></div><div class="fila">'+(!ui.archivo?'<button class="btn primario" onclick="editarRubrica()">＋ Nuevo instrumento</button><button class="btn ia" onclick="dialogoIAInstrumento()">✨ Crear con IA</button><button class="btn" onclick="importarBancoInstrumentos()">Importar</button><button class="btn" onclick="elegirAnioInstrumentos()">Desde año archivado</button>':'')+'<button class="btn" onclick="exportarBancoInstrumentos()">Exportar selección filtrada</button></div></div><div class="filtros"><div style="flex:1;min-width:200px"><label>Buscar</label><input id="ins-buscar" value="'+esc(f.texto)+'" placeholder="Nombre, criterio, competencia o etiqueta…" oninput="filtrarBancoInstrumento(\'texto\',this.value)"></div><div><label>Tipo</label><select onchange="filtrarBancoInstrumento(\'tipo\',this.value)"><option value="">Todos los tipos</option>'+Object.entries(TIPOS_INSTRUMENTO).map(([k,t])=>'<option value="'+k+'" '+(f.tipo===k?'selected':'')+'>'+esc(t.nombre)+'</option>').join('')+'</select></div><div><label>Área</label><select onchange="filtrarBancoInstrumento(\'area\',this.value)">'+catalogoInstrumentoOpciones('areaCatalogo',f.area,'Todas')+'</select></div><div><label>Grado</label><select onchange="filtrarBancoInstrumento(\'grado\',this.value)">'+catalogoInstrumentoOpciones('gradoCatalogo',f.grado,'Todos')+'</select></div><div><label>Categoría</label><select onchange="filtrarBancoInstrumento(\'categoria\',this.value)">'+catalogoInstrumentoOpciones('categoria',f.categoria,'Todas')+'</select></div><label><input type="checkbox" '+(f.favoritos?'checked':'')+' onchange="filtrarBancoInstrumento(\'favoritos\',this.checked)"> Favoritos</label><button class="btn pequeno" onclick="limpiarFiltrosInstrumentos()">Limpiar filtros</button></div></div><div id="ins-resultados">'+htmlResultadosInstrumentos()+'</div>';
}
function filtrarBancoInstrumento(k,v){filtrosBancoInstrumento()[k]=v;const el=document.getElementById('ins-resultados');if(el)el.innerHTML=htmlResultadosInstrumentos();}
function limpiarFiltrosInstrumentos(){delete ui.bancoInstrumentos;render();}
function htmlResultadosInstrumentos(){
  const lista=instrumentosFiltrados();
  return '<p class="ayuda">'+lista.length+' de '+S.rubricas.length+' instrumentos</p>'+(lista.length?'<div class="ins-banco-grid">'+lista.map(r=>{
    const id=esc(r.id),t=tipoInstrumento(r),usos=S.planillas.reduce((s,p)=>s+p.criterios.reduce((n,c)=>n+c.actividades.filter(a=>a.rubricaId===r.id).length,0),0);
    const avisoEscala = !ui.archivo && requiereAdaptarEscala(r)
      ? `<div class="alerta">Revisa los niveles de este instrumento para la escala vigente.
        <button class="btn pequeno" onclick="adaptarInstrumentoEscala('${id}')">Crear copia adaptada</button></div>` : '';
    const meta=[r.areaCatalogo,r.gradoCatalogo?'Grado '+r.gradoCatalogo:'',r.categoria,...(Array.isArray(r.etiquetas)?r.etiquetas:[])].filter(Boolean);
    return '<article class="tarjeta" data-tiza-contexto="instrumento" data-tiza-id="'+id+'"><div class="fila" style="justify-content:space-between"><span class="chip">'+esc(TIPOS_INSTRUMENTO[t]?.nombre||t)+'</span>'+(!ui.archivo?'<button class="icono" title="Favorito" aria-label="Alternar favorito" onclick="alternarFavoritoInstrumento(\''+id+'\')">'+(r.favorito?'★':'☆')+'</button>':'')+'</div><h3>'+esc(r.nombre)+'</h3>'+avisoEscala+'<div class="ins-meta">'+meta.map(m=>'<span class="chip">'+esc(m)+'</span>').join('')+'</div><p class="ayuda">'+r.criterios.length+' criterios o indicadores · '+usos+' actividades vinculadas'+(r.predeterminado?' · Prediseñado':'')+'</p>'+(r.tecnicas?'<p>'+esc(r.tecnicas)+'</p>':'')+(r.competenciaCatalogo?'<p class="ayuda">Competencia: '+esc(r.competenciaCatalogo)+'</p>':'')+'<div class="fila"><button class="btn pequeno" onclick="simularInstrumento(\''+id+'\')">Vista previa y simulador</button>'+(!ui.archivo?'<button class="btn pequeno" onclick="editarRubrica(\''+id+'\')">Editar</button><button class="btn pequeno" onclick="duplicarRubrica(\''+id+'\')">Duplicar</button><button class="btn pequeno" onclick="verHistorialInstrumento(\''+id+'\')">Versiones</button><button class="btn pequeno" onclick="dialogoFormativoDocente(\''+id+'\')">Auto/coevaluación QR</button>':'')+'<button class="btn pequeno" onclick="dialogoExportarInstrumento(\''+id+'\')">Exportar</button>'+(!ui.archivo?'<button class="icono" title="Eliminar" onclick="eliminarRubrica(\''+id+'\')">🗑️</button>':'')+'</div></article>';
  }).join('')+'</div>':'<div class="tarjeta vacio">No hay instrumentos que coincidan con estos filtros.</div>');
}
function alternarFavoritoInstrumento(id){if(ui.archivo)return;const r=porId(S.rubricas,id);if(!r)return;r.favorito=!r.favorito;guardar();const el=document.getElementById('ins-resultados');if(el)el.innerHTML=htmlResultadosInstrumentos();}
function textoCatalogoInstrumento(v,max=250){return typeof v==='string'?v.trim().slice(0,max):'';}
function etiquetasInstrumento(v){return [...new Set((Array.isArray(v)?v:String(v||'').split(',')).map(x=>textoCatalogoInstrumento(x,60)).filter(Boolean))].slice(0,20);}
function normalizarCatalogoInstrumento(r){for(const k of ['areaCatalogo','gradoCatalogo','categoria','competenciaCatalogo'])r[k]=textoCatalogoInstrumento(r[k],k==='competenciaCatalogo'?1000:150);r.etiquetas=etiquetasInstrumento(r.etiquetas);}
function camposCatalogoInstrumento(r){
  const campos=[['areaCatalogo','Área (texto libre)','Ej.: Tecnología e informática'],['gradoCatalogo','Grado o nivel','Ej.: 8'],['categoria','Categoría','Ej.: Proyectos'],['competenciaCatalogo','Competencia o aprendizaje esperado','Ej.: Soluciona problemas mediante algoritmos']];
  return '<details open><summary>Organización en el banco</summary><div class="rejilla r2">'+campos.map(([k,t,ph])=>'<label>'+t+'<input value="'+esc(r[k]||'')+'" placeholder="'+esc(ph)+'" oninput="rubricaEnEdicion.'+k+'=this.value"></label>').join('')+'<label>Etiquetas separadas por coma<input value="'+esc(Array.isArray(r.etiquetas)?r.etiquetas.join(', '):r.etiquetas||'')+'" oninput="rubricaEnEdicion.etiquetas=this.value" placeholder="ABP, programación, proyecto"></label><label>Descripción / instrucciones<textarea oninput="rubricaEnEdicion.descripcion=this.value">'+esc(r.descripcion||'')+'</textarea></label></div></details>';
}
function campoPesoInstrumento(c,ci){return '<input type="number" min="0.01" max="1000" step="any" style="width:82px" aria-label="Peso del criterio '+(ci+1)+'" value="'+esc(pesoInstrumento(c))+'" oninput="rubricaEnEdicion.criterios['+ci+'].peso=this.valueAsNumber">';}
function firmaCalculoInstrumento(r){return JSON.stringify([tipoInstrumento(r),r.criterios.map(c=>[c.id,c.nombre,pesoInstrumento(c)]),r.niveles,r.descriptores]);}
function registrarVersionInstrumento(r){
  const h=(S.historialInstrumentos||={})[r.id]||[];
  h.unshift({id:uid(),fecha:new Date().toISOString(),instrumento:structuredClone(r)});h.splice(25);S.historialInstrumentos[r.id]=h;
}
function verHistorialInstrumento(id){
  const r=porId(S.rubricas,id),h=S.historialInstrumentos?.[id]||[];if(!r)return;
  abrirModal('<h2>Historial · '+esc(r.nombre)+'</h2><p>Hasta 25 versiones previas. Recuperar una versión abre una copia independiente para revisar y guardar; no cambia las actividades ni las notas ya registradas.</p>'+(h.length?'<ul class="lista-simple">'+h.map(v=>'<li><div><b>'+esc(v.instrumento.nombre)+'</b><br>'+esc(new Date(v.fecha).toLocaleString('es-CO'))+'</div><button class="btn pequeno" onclick="copiarVersionInstrumento(\''+esc(id)+'\',\''+esc(v.id)+'\')">Recuperar como copia</button></li>').join('')+'</ul>':'<p>Aún no hay modificaciones guardadas.</p>')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>');
}
function copiarVersionInstrumento(id,vid){if(ui.archivo)return;const v=(S.historialInstrumentos?.[id]||[]).find(x=>x.id===vid);if(!v)return;const c=structuredClone(v.instrumento);c.id=uid();c.predeterminado=false;c.favorito=false;c.nombre+=' (versión recuperada)';c.id=null;alGuardarInstrumento=null;rubricaEnEdicion=c;dibujarEditorRubrica();}
function tablaInstrumentoExportable(r){
  const t=tipoInstrumento(r),niv=t==='cotejo'?[{nombre:'Sí'},{nombre:'No'}]:r.niveles;
  const cab=[t==='rubrica'?'Criterio':'Indicador','Peso (%)',...niv.map(n=>n.valor==null?n.nombre:n.nombre+' ('+n.valor+')')];
  const filas=r.criterios.map(c=>[c.nombre,Number(porcentajeInstrumento(r,c).toFixed(2)),...niv.map((n,i)=>t==='rubrica'?r.descriptores?.[c.id]?.[i]||'':'☐')]);
  return {cab,filas};
}
function simularInstrumento(id){
  const r=porId(S.rubricas,id);if(!r)return;
  const t=tipoInstrumento(r),niv=t==='cotejo'?[{nombre:'No',valor:+S.config.escalaMin},{nombre:'Sí',valor:+S.config.escalaMax}]:r.niveles;
  const {cab,filas}=tablaInstrumentoExportable(r);
  abrirModal('<h2>'+esc(r.nombre)+'</h2><p>'+esc(TIPOS_INSTRUMENTO[t].nombre)+' · '+esc(r.descripcion||r.tecnicas||'')+'</p><div class="envoltura-tabla"><table class="tabla"><thead><tr>'+cab.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+filas.map(f=>'<tr>'+f.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><h3>Simulador de calificación</h3><p class="ayuda">Ensaya una valoración sin seleccionar estudiantes ni guardar notas. Se aplica la misma fórmula que en computador y celular.</p>'+r.criterios.map(c=>'<label>'+esc(c.nombre)+' ('+porcentajeInstrumento(r,c).toFixed(1)+'%)<select data-ins-sim="'+esc(c.id)+'" onchange="actualizarSimuladorInstrumento(\''+esc(id)+'\')"><option value="">Seleccionar</option>'+niv.map((n,i)=>'<option value="'+i+'">'+esc(n.nombre+' ('+n.valor+')')+'</option>').join('')+'</select></label>').join('')+'<h3 id="ins-nota-sim">Nota: —</h3><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn" onclick="dialogoExportarInstrumento(\''+esc(id)+'\')">Exportar</button></div>',{ancho:true});
}
function actualizarSimuladorInstrumento(id){const r=porId(S.rubricas,id);if(!r)return;const sel=Object.fromEntries([...document.querySelectorAll('[data-ins-sim]')].filter(e=>e.value!=='').map(e=>[e.dataset.insSim,+e.value]));const n=notaDesdeRubrica(r,sel);document.getElementById('ins-nota-sim').textContent=n==null?'Nota: — (completa los criterios y verifica la escala)':'Nota: '+fmtNota(redondear(n))+' / '+S.config.escalaMax;}
function dialogoExportarInstrumento(id){
  const r=porId(S.rubricas,id);if(!r)return;
  abrirModal('<h2>Exportar · '+esc(r.nombre)+'</h2><p>Descarga una plantilla para imprimir o un archivo reutilizable. No contiene calificaciones ni datos de estudiantes. Revisa los textos libres antes de compartir.</p><div class="fila">'+[['word','Word'],['excel','Excel'],['pdf','PDF'],['paquete','Paquete editable (.planeador)']].map(([k,t])=>'<button class="btn" onclick="exportarInstrumentoBanco(\''+esc(id)+'\',\''+k+'\')">'+t+'</button>').join('')+'</div><div class="botones"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>');
}
function instrumentoIntercambio(r){
  const o={id:r.id,tipo:tipoInstrumento(r),nombre:r.nombre,tecnicas:r.tecnicas||'',descripcion:r.descripcion||'',criterios:r.criterios.map(c=>({id:c.id,nombre:c.nombre,peso:pesoInstrumento(c)})),niveles:(r.niveles||[]).map(n=>({nombre:n.nombre,valor:n.valor})),descriptores:Object.fromEntries(r.criterios.map(c=>[c.id,(r.niveles||[]).map((_,j)=>String(r.descriptores?.[c.id]?.[j]??''))]))};
  for(const k of ['areaCatalogo','gradoCatalogo','categoria','competenciaCatalogo'])o[k]=textoCatalogoInstrumento(r[k],1000);o.etiquetas=etiquetasInstrumento(r.etiquetas);return o;
}
async function exportarBancoInstrumentos(id){
  const lista=id?[porId(S.rubricas,id)].filter(Boolean):instrumentosFiltrados();
  if(!lista.length)return aviso('No hay instrumentos para exportar.','error');
  const d={formato:'paquete-planeador',version:1,soloInstrumentos:true,fecha:hoyISO(),rubricas:lista.map(instrumentoIntercambio)};
  try{const r=await api.exportarPaquete(id?lista[0].nombre:'Banco de instrumentos',d);if(r.ok)aviso('Paquete exportado','ok');else if(r.error)aviso(r.error,'error');}catch(e){aviso(e.message,'error');}
}
async function exportarInstrumentoBanco(id,tipo){
  const r=porId(S.rubricas,id);if(!r)return;if(tipo==='paquete')return exportarBancoInstrumentos(id);
  const {cab,filas}=tablaInstrumentoExportable(r),ident=[['Estudiante','________________________________'],['Grupo y fecha','________________________________'],['Instrucciones',r.descripcion||r.tecnicas||'Marca el nivel alcanzado por cada criterio.']];
  try{
    let res;
    if(tipo==='excel')res=await api.guardarExcel({nombre:r.nombre,filas:[cab,...filas,['Estudiante / grupo',''],['Observaciones','']],institucion:S.config.institucion,docente:S.config.docente});
    else if(tipo==='word')res=await api.exportarWordCurricular('tabla',r.nombre,{config:S.config,titulo:r.nombre,subtitulo:TIPOS_INSTRUMENTO[tipoInstrumento(r)].nombre,ident,columnas:cab.map((t,i)=>({t,ancho:i===0?25:i===1?10:65/(cab.length-2)})),filas,horizontal:true});
    else if(tipo==='pdf'){
      const html='<!doctype html><html lang="es"><meta charset="utf-8"><style>@page{margin:12mm}body{font:11pt Arial,sans-serif;color:#172b3d}h1{font-size:18pt}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #9eaab5;padding:6px;vertical-align:top;overflow-wrap:anywhere}th{background:#e4ebf1}thead{display:table-header-group}tr{break-inside:avoid}</style><h1>'+esc(r.nombre)+'</h1><p>'+esc(S.config.institucion||'')+'</p>'+ident.map(([a,b])=>'<p><b>'+esc(a)+': </b>'+esc(b)+'</p>').join('')+'<table><thead><tr>'+cab.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+filas.map(f=>'<tr>'+f.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table><p>Observaciones: __________________________________________________________</p></html>';
      res=await api.guardarPDF({nombre:r.nombre,html,horizontal:true});
    }
    if(res?.ok)aviso('Instrumento exportado','ok');else if(res?.error)aviso(res.error,'error');
  }catch(e){aviso(e.message,'error');}
}
// Solo se copian campos pedagógicos permitidos. Los IDs se regeneran, no se sobrescriben instrumentos.
function validarInstrumentoImportado(x){
  if(!x||!Object.hasOwn(TIPOS_INSTRUMENTO,tipoInstrumento(x))||!textoCatalogoInstrumento(x.nombre,200)||!Array.isArray(x.criterios)||!x.criterios.length||x.criterios.length>100)throw Error('Instrumento incompleto o no válido.');
  const t=tipoInstrumento(x),niv=t==='cotejo'?[]:x.niveles;
  if(!Array.isArray(niv)||niv.length>20||(t!=='cotejo'&&(niv.length<2||niv.some(n=>!n||!textoCatalogoInstrumento(n.nombre,100)||!Number.isFinite(n.valor)||n.valor<+S.config.escalaMin||n.valor>+S.config.escalaMax))))throw Error('Los niveles no corresponden a la escala institucional.');
  const r={id:uid(),tipo:t,nombre:textoCatalogoInstrumento(x.nombre,200),tecnicas:textoCatalogoInstrumento(x.tecnicas,1000),descripcion:textoCatalogoInstrumento(x.descripcion,4000),criterios:[],niveles:niv.map(n=>({nombre:textoCatalogoInstrumento(n.nombre,100),valor:n.valor})),descriptores:{},predeterminado:false};
  const ids=new Set();
  for(const c of x.criterios){
    if(!c||!textoCatalogoInstrumento(c.nombre,250)||typeof c.id!=='string'||ids.has(c.id)||!Number.isFinite(pesoInstrumento(c))||pesoInstrumento(c)<=0||pesoInstrumento(c)>1000)throw Error('Criterios o pesos no válidos.');
    ids.add(c.id);const id=uid();r.criterios.push({id,nombre:textoCatalogoInstrumento(c.nombre,250),peso:pesoInstrumento(c)});
    if(t==='rubrica'){const desc=x.descriptores&&Object.hasOwn(x.descriptores,c.id)?x.descriptores[c.id]:[];if(!Array.isArray(desc))throw Error('Descriptores no válidos.');r.descriptores[id]=niv.map((_,i)=>textoCatalogoInstrumento(desc[i],2000));}
  }
  for(const k of ['areaCatalogo','gradoCatalogo','categoria','competenciaCatalogo','etiquetas'])r[k]=x[k];normalizarCatalogoInstrumento(r);return r;
}
function huellaIntercambioInstrumento(r){
  return JSON.stringify([tipoInstrumento(r),normalizar(r.nombre).replace(/ \(importado\)$/,''),r.criterios.map(c=>[c.nombre,pesoInstrumento(c),tipoInstrumento(r)==='rubrica'?(r.niveles||[]).map((_,j)=>String(r.descriptores?.[c.id]?.[j]||'')):[]]),tipoInstrumento(r)==='cotejo'?[]:r.niveles||[],r.tecnicas||'',r.descripcion||'',r.areaCatalogo||'',r.gradoCatalogo||'',r.categoria||'',r.competenciaCatalogo||'',etiquetasInstrumento(r.etiquetas)]);
}
async function importarBancoInstrumentos(){
  if(ui.archivo)return;
  try{const estado=S,res=await api.abrirPaquete();if(S!==estado||ui.archivo)return;if(!res.ok){if(res.error)aviso(res.error,'error');return;}
    mostrarImportacionBancoInstrumentos(res.datos?.rubricas);
  }catch(e){aviso(e.message,'error');}
}
async function elegirAnioInstrumentos(){
  if(ui.archivo)return;
  try{
    const estado=S,lista=await api.aniosListar();if(S!==estado||ui.archivo)return;
    abrirModal('<h2>Recuperar instrumentos de un archivo anual</h2><p>Incorpora instrumentos de otro año sin reactivarlo ni modificar sus calificaciones.</p><label>Año archivado<select id="ins-anio-archivo"><option value="">Seleccionar…</option>'+lista.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.anio)+' · '+esc(m.institucion||'')+' · '+esc(fechaCorta(m.archivado.slice(0,10)))+'</option>').join('')+'</select></label><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn primario" onclick="leerAnioInstrumentos()">Revisar instrumentos</button></div>');
  }catch(e){aviso(e.message,'error');}
}
async function leerAnioInstrumentos(){
  if(ui.archivo)return;const el=document.getElementById('ins-anio-archivo'),id=el.value,estado=S;if(!id)return aviso('Selecciona un archivo.','error');
  try{const d=await api.aniosLeer(id);if(S!==estado||ui.archivo||document.getElementById('ins-anio-archivo')!==el)return;mostrarImportacionBancoInstrumentos(d.rubricas);}catch(e){aviso(e.message,'error');}
}
function mostrarImportacionBancoInstrumentos(lista){
  if(ui.archivo)return;
  try{
    if(!Array.isArray(lista)||!lista.length||lista.length>500)return aviso('El archivo no contiene entre 1 y 500 instrumentos.','error');
    const validos=[],errores=[],vistos=new Set(S.rubricas.map(huellaIntercambioInstrumento));
    for(const x of lista){try{const r=validarInstrumentoImportado(x),h=huellaIntercambioInstrumento(r);if(vistos.has(h)){errores.push(r.nombre+': ya existe un instrumento idéntico.');continue;}vistos.add(h);validos.push(r);}catch(e){errores.push(textoCatalogoInstrumento(x?.nombre,200)+': '+e.message);}}
    ui.importacionInstrumentos={estado:S,validos};
    abrirModal('<h2>Importar instrumentos</h2><p>'+validos.length+' válidos · '+errores.length+' omitidos. Los seleccionados se agregan como copias; ningún instrumento ni nota se reemplaza.</p><div style="max-height:45vh;overflow:auto">'+validos.map((x,i)=>'<label><input type="checkbox" data-ins-import="'+i+'" checked> '+esc(x.nombre)+'</label>').join('')+'</div>'+ (errores.length?'<details><summary>Ver incompatibilidades</summary><ul>'+errores.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></details>':'')+'<div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button>'+(validos.length?'<button class="btn primario" onclick="confirmarImportacionInstrumentos()">Agregar seleccionados</button>':'')+'</div>',{ancho:true});
  }catch(e){aviso(e.message,'error');}
}
function confirmarImportacionInstrumentos(){
  const d=ui.importacionInstrumentos;if(ui.archivo||!d||d.estado!==S)return;
  const lista=[...document.querySelectorAll('[data-ins-import]:checked')].map(e=>d.validos[+e.dataset.insImport]).filter(Boolean);if(!lista.length)return aviso('Selecciona al menos un instrumento.','error');
  const existentes=new Set(S.rubricas.map(huellaIntercambioInstrumento));let n=0;
  for(const r of lista){const h=huellaIntercambioInstrumento(r);if(existentes.has(h))continue;existentes.add(h);if(S.rubricas.some(x=>normalizar(x.nombre)===normalizar(r.nombre)))r.nombre+=' (importado)';S.rubricas.push(r);n++;}
  delete ui.importacionInstrumentos;guardar();cerrarModal();limpiarFiltrosInstrumentos();aviso(n+' instrumentos importados','ok');
}
function dialogoIAInstrumento(){
  if(ui.archivo||sinIA())return;
  abrirModal('<h2>Crear instrumento con IA</h2><p class="ayuda">Escribe solo información pedagógica general, sin nombres, notas ni datos sensibles de estudiantes. Se abrirá un borrador editable; nada se guarda hasta que lo revises.</p><label>Tipo<select id="ia-ins-tipo">'+Object.entries(TIPOS_INSTRUMENTO).map(([k,t])=>'<option value="'+k+'">'+esc(t.nombre)+'</option>').join('')+'</select></label><div class="rejilla r2"><label>Área<input id="ia-ins-area"></label><label>Grado<input id="ia-ins-grado"></label></div><label>Actividad o producto<input id="ia-ins-tema" placeholder="Ej.: crear un programa que resuelva un problema"></label><label>Competencia / objetivo<textarea id="ia-ins-objetivo"></textarea></label><div id="ia-ins-error"></div><div class="botones"><button class="btn" onclick="cerrarModal()">Cancelar</button><button id="ia-ins-generar" class="btn ia" onclick="generarIAInstrumento()">Generar borrador</button></div>');
}
async function generarIAInstrumento(){
  const get=k=>document.getElementById('ia-ins-'+k).value.trim(),t=get('tipo'),area=get('area'),grado=get('grado'),tema=get('tema'),obj=get('objetivo');
  if(!tema||!obj)return aviso('Indica actividad y objetivo.','error');
  const niv=t==='cotejo'?[]:t==='escala'?nivelesFrecuencia():nivelesDesempeno(),estado=S,b=document.getElementById('ia-ins-generar');b.disabled=true;b.textContent='Generando…';
  const contexto=['Tipo: '+TIPOS_INSTRUMENTO[t].nombre,'Área: '+area,'Grado: '+grado,'Actividad: '+tema,'Objetivo: '+obj,'Niveles en orden: '+niv.map(n=>n.nombre).join(', ')].join('\n');
  try{
    const res=await api.sugerirIA({ia:S.config.ia,contexto,tarea:'instrumento'});
    if(S!==estado||ui.archivo||document.getElementById('ia-ins-generar')!==b)return;
    if(!res.ok)throw Error(res.error||'La IA no respondió.');
    const lista=res.datos?.criterios;if(!Array.isArray(lista)||!lista.length)throw Error('La respuesta no contiene criterios.');
    const r={id:null,tipo:t,nombre:textoCatalogoInstrumento(res.datos.nombre,200)||TIPOS_INSTRUMENTO[t].nombre+' – '+tema,tecnicas:tema,descripcion:'',areaCatalogo:area,gradoCatalogo:grado,competenciaCatalogo:obj,criterios:[],niveles:niv,descriptores:{}};
    for(const c of lista.slice(0,12)){const nombre=textoCatalogoInstrumento(c?.nombre,250);if(!nombre)continue;const id=uid();r.criterios.push({id,nombre,peso:1});if(t==='rubrica')r.descriptores[id]=niv.map((_,i)=>textoCatalogoInstrumento(c.descriptores?.[i],2000));}
    if(!r.criterios.length)throw Error('No hay criterios utilizables.');
    alGuardarInstrumento=null;rubricaEnEdicion=r;dibujarEditorRubrica();aviso('Borrador listo. Revisa los criterios y guarda si estás de acuerdo.','ok');
  }catch(e){if(document.getElementById('ia-ins-generar')===b){b.disabled=false;b.textContent='Generar borrador';document.getElementById('ia-ins-error').textContent=e.message;}}
}
