const { abrir, sembrar, prueba, terminar, nuevaCarpeta, assert, esperarGuardado, fs, path } = require('./util');
const { sembrarPlanilla } = require('./e2e-productividad');
const Excel = require('exceljs');

async function escenario(fn, reinicio) {
  const dir = nuevaCarpeta();
  const t = await abrir(dir);
  try {
    await sembrar(t.w);
    await fn(t.w, t.app, dir);
    await esperarGuardado(t.w);
    assert.deepStrictEqual(t.errores, []);
  } finally { await t.app.close(); }
  if (!reinicio) return;
  const b = await abrir(dir);
  try { await reinicio(b.w); assert.deepStrictEqual(b.errores, []); }
  finally { await b.app.close(); }
}
(async () => {
  await prueba('Periodos con notas protegidos en ambos editores y escala válida tras reiniciar', () => escenario(async w => {
    const r = await w.evaluate(async () => {
      const ps = S.config.periodos;
      ps.forEach((p,i) => {
        S.planillas.push({id:'pl'+i,grupoId:'g1',areaId:'a1',periodoId:p.id,criterios:[
          {id:'c'+i,nombre:'Prueba',peso:100,actividades:[{id:'act'+i,nombre:'Tarea',fecha:p.inicio}]}]});
        registrarNota('act'+i,'al0',i===3?5:3);
      });
      guardar();
      await eliminarPeriodo(3);
      abrirAsistente(); ui.wiz.paso=2; dibujarAsistente();
      await generarPeriodos(3,ps[0].inicio,ps[3].fin);
      const pendiente=generarPeriodos(4,ps[0].inicio,ps[3].fin);
      responderConfirmacion(false); await pendiente;
      ui.wiz.paso=3; dibujarAsistente();
      const aprobacion = document.querySelector('#modal input[type=number]');
      aprobacion.value=8; aprobacion.dispatchEvent(new Event('change'));
      return [aprobacion.value,ps===S.config.periodos,notaAnual('g1','a1','al0'),problemasPeriodos()];
    });
    assert.deepStrictEqual(r,['3',true,3.5,[]]);
  },async w => {
    assert.deepStrictEqual(await w.evaluate(()=>[S.config.periodos.length, notaAnual('g1','a1','al0'),S.config.notaAprobacion]),[4,3.5,3]);
  }));

  await prueba('Asistencia anual y Excel coinciden, se ignoran días vacíos y se puede deshacer', () => escenario(async (w,app,dir) => {
    const archivo=path.join(dir,'asistencia.xlsx');
    await app.evaluate(({dialog,shell},ruta)=>{
      dialog.showSaveDialog=async()=>({canceled:false,filePath:ruta});
      shell.openPath=async()=>'';
    },archivo);
    const r=await w.evaluate(async()=>{
      const ps=S.config.periodos;
      const registro=S.asistencia['g1|a1']=Object.fromEntries(ps.map(p=>[p.inicio,{al0:'P'}]));
      registro[ps[0].fin]={};
      asistenciaDe('g1','a1',ps[0].inicio);
      cambiarFechaAsistencia(ps[3].inicio);
      const sigue=ui.asis.periodoId===ps[3].id;
      marcarAsistencia('al0','P');
      const vacio=!registro[ps[3].inicio];
      document.querySelector('#ultimo-cambio button').click();
      const sel=document.querySelector('#contenido .tarjeta .cabecera select');
      sel.value='';sel.dispatchEvent(new Event('change'));
      await exportarAsistencia();
      return [sigue,vacio,ui.asis.periodoId,document.querySelector('#contenido .tarjeta .cabecera + p').innerText];
    });
    assert.deepStrictEqual(r,[true,true,'','4 clase(s) registradas.']);
    const libro=new Excel.Workbook();await libro.xlsx.readFile(archivo);
    assert.strictEqual(libro.worksheets[0].columnCount,9);
    assert.strictEqual(libro.worksheets[0].getCell('F5').value,4);
  }));

  await prueba('Reunión sin suspender, festivos, cruces y fechas de clase al quitar el sábado o indicar descanso', () => escenario(async w=>{
    const r=await w.evaluate(()=>{
      const h=horario(), b=h.bloques[0], lunes='2026-02-02';
      h.sabado=true;ponerCelda(6,b.id,'g1|a1');ir('horario');
      document.querySelector('#contenido .acciones input[type=checkbox]').click();
      const fechas=()=>proximasClases('g1','a1',lunes,1);
      const sabado=fechas();
      ponerCelda(1,b.id,'g1|a1');b.descanso=true;const descanso=fechas();b.descanso=false;
      b.fin='08:00';const cruce=problemasHorario().length;
      ir('calendario');dialogoDia(lunes);document.getElementById('m-tit').value='Reunión';
      guardarEvento(lunes);const reunion=fechas();
      editarEventoAgenda(S.eventos[0].id);
      document.getElementById('evento-suspende').checked=true;guardarEvento(lunes,S.eventos[0].id);
      const suspendida=fechas();
      S.eventos.push({fecha:'2026-02-09',tipo:'festivo'});
      planearClaseDe('g1','a1',lunes);crearPlaneacion();
      return [sabado,descanso,cruce,reunion,suspendida,S.planeaciones[0].fechaInicio];
    });
    assert.deepStrictEqual(r,[[],[],1,['2026-02-02'],['2026-02-09'],'2026-02-16']);
  }));

  await prueba('Inicio y asistente modulares conservan el borrador y los filtros de planeaciones',()=>escenario(async w=>{
    await w.evaluate(()=>{
      S.pendientes.push({id:'p1',texto:'Revisar',hecho:false});ir('inicio');
      abrirAsistente();ui.wiz.paso=1;dibujarAsistente();elegirModulos('ninguno');
    });
    assert.doesNotMatch(await w.locator('#pasos-asistente').innerText(),/Evaluación|Escala/);
    await w.evaluate(()=>cerrarModal());
    assert.doesNotMatch(await w.locator('#contenido').innerText(),/Tomar asistencia|Nueva planeación|Tableros|Ver horario/);
    await w.fill('#pend-texto','Borrador');
    await w.click('.pend-programar summary');await w.fill('#pend-fecha','2026-02-02');await w.fill('#pend-desde','10:30');
    await w.check('.pend-lista input');
    assert.strictEqual(await w.inputValue('#pend-texto'),'Borrador');
    assert.strictEqual(await w.inputValue('#pend-desde'),'10:30');
    await w.click('.pend-form button[type=submit]');
    assert.strictEqual(await w.inputValue('#pend-texto'),'');
    await w.evaluate(()=>{abrirSelectorModulos();elegirModulos('todos');cerrarModal();ir('planeaciones');});
    await w.locator('#contenido .filtros select').first().selectOption('g1');
    const retorno = await w.evaluate(()=>{
      planearClaseDe('g1','a1',hoyISO()); crearPlaneacion();
      const p=S.planeaciones[0];
      for (let i=0;i<40;i++) S.planeaciones.push({...p,id:uid(),titulo:'Tema '+i});
      ir('planeaciones');
      const panel=document.getElementById('contenido');
      panel.scrollTop=240;
      const y=panel.scrollTop;
      editarPlaneacion(p.id);
      panel.querySelector('button[onclick^="volverDesdeEditor"]').click();
      return [ui.vista,ui.filtroPlan.grupoId,y>0 && panel.scrollTop===y];
    });
    assert.deepStrictEqual(retorno,['planeaciones','g1',true]);
  },async w=>{
    assert.strictEqual(await w.evaluate(()=>{ ir('planeaciones');return ui.filtroPlan.grupoId; }),'g1');
  }));

  await prueba('Deshacer conserva la fecha de entrega y respeta una nota posterior del celular',()=>escenario(async w=>{
    const per=await sembrarPlanilla(w);
    const r=await w.evaluate(periodoId=>{
      ui.cal={grupoId:'g1',areaId:'a1',periodoId,pestana:'planilla'};ir('calificaciones');
      const undo=()=>document.querySelector('#ultimo-cambio button').click();
      registrarEntrega('act1','al0','E','2026-02-02');
      marcarEntrega('act1','al0','N');undo();
      ponerNota('act1','al0',{value:'4'});undo();
      const n=nota('act1','al0');
      ponerNota('act1','al0',{value:'4'});
      const edicion={actividadId:'act1',alumnoId:'al0',valor:'4.5'};
      if(ACCIONES_CEL.nota(edicion).codigo!==409)throw Error('Una página antigua sobrescribió la nota');
      if(ACCIONES_CEL.nota({...edicion,notaAnterior:4,operacionId:'nota-prueba-undo'}).codigo!==200)throw Error('No llegó la nota actualizada');
      undo();
      return [fechaDeEntrega('act1','al0'),n,nota('act1','al0')];
    },per);
    assert.deepStrictEqual(r,['2026-02-02',3,4.5]);
  }));

  await prueba('Ficha con título e instrucciones en la vista de impresión y PDF generado',()=>escenario(async(w,app,dir)=>{
    const archivo=path.join(dir,'guia.pdf');
    await app.evaluate(({dialog,shell},ruta)=>{
      dialog.showSaveDialog=async()=>({canceled:false,filePath:ruta});
      shell.openPath=async()=>'';
    },archivo);
    const html=await w.evaluate(async()=>{
      ui.ficha=nuevaFicha('guia');ui.ficha.titulo='Guía de fracciones';ui.ficha.guia.actividades='Dibuja una mitad';
      await exportarFicha();return htmlFicha(ui.ficha);
    });
    assert.match(html,/Guía de fracciones/);assert.match(html,/Dibuja una mitad/);
    assert.strictEqual(fs.readFileSync(archivo).subarray(0,5).toString(),'%PDF-');
  }));
  terminar();
})();
