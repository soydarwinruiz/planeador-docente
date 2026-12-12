const { fs, path, assert, abrir, sembrar, nuevaCarpeta, esperarGuardado, prueba, terminar } = require('./util');
const { sembrarPlanilla } = require('./e2e-productividad');

async function conectar(app,w,ancho) {
  const red = await w.evaluate(async () => {
    const r = await api.conexionAula('prueba');
    return 'http://127.0.0.1:'+r.puerto+'/?c='+r.codigo;
  });
  const [movil]=await Promise.all([app.waitForEvent('window',{timeout:12000}),app.evaluate(({BrowserWindow},width)=>{
    const b=new BrowserWindow({width,height:760,show:true,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
    global.ventanaParticipante=b; b.loadURL('about:blank');
  },ancho)]);
  movil.setDefaultTimeout(15000);
  await movil.goto(red);
  await movil.locator('#lista button').first().click();
  await movil.locator('#entrar').click();
  return movil;
}
function escenario(nombre,fn) {
  return prueba(nombre,async()=>{
    const dir=nuevaCarpeta();
    const {app,w,errores}=await abrir(dir);
    try {
      await sembrar(w);
      const per=await sembrarPlanilla(w);
      await w.evaluate(per=>{
        cerrarModal(); ir('pruebas'); nuevaPrueba();
        document.getElementById('pr-grupo').value='g1';
        document.getElementById('pr-area').value='a1';
        document.getElementById('pr-periodo').value=per;
        document.getElementById('pr-titulo').value='Ciclo del agua';
        crearPrueba(); ui.qrOp={pin:false};
      },per);
      await fn(w,app,dir);
      await esperarGuardado(w);
      assert.deepStrictEqual(errores,[]);
    } finally { await app.close(); }
  });
}
(async()=>{
  await escenario('Actividad mixta en pantalla estrecha, entrega, revisión, planilla e informe',async(w,app,dir)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0];
      editarItemAula(p.id,'vf');
      document.getElementById('it-enunciado').value='El agua se evapora';
      document.querySelector('#it-opciones input[type=radio]').click();
      document.getElementById('it-guardar').click();
      const agregar=(tipo,props)=>p.preguntas.push(Object.assign(preguntaAula(tipo),{enunciado:tipo},props));
      agregar('varias',{opciones:['Nube','Lluvia','Roca'],correctas:['0','1']});
      agregar('huecos',{enunciado:'Forma ___',respuesta:'líquida|liquida'});
      agregar('pares',{opciones:['Hielo','Vapor'],pares:['Sólido','Gas']});
      agregar('orden',{opciones:['Primero','Después']});
      agregar('valoracion',{});
      agregar('abierta',{});
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,375);
    const siguiente=()=>m.getByText('Siguiente',{exact:true}).click();
    const opcion=t=>m.locator('.op').filter({hasText:t}).first().click();
    await m.getByText('Comenzar').click();
    assert.ok(await m.evaluate(()=>datos.preguntas.every(q=>!('correcta' in q || 'correctas' in q || 'respuesta' in q || 'centro' in q))));
    await opcion('Verdadero');await siguiente();
    await opcion('Nube'); await opcion('Lluvia');await siguiente();
    await m.locator('.hueco').fill('Líquida');await siguiente();
    await m.locator('select').first().selectOption('Sólido'); await m.locator('select').last().selectOption('Gas');await siguiente();
    await opcion('Primero');await opcion('Después');await siguiente();
    await opcion('Muy alto');await siguiente();
    await m.locator('textarea').fill('Mi respuesta');
    await m.getByText('Revisar',{exact:true}).click();
    await m.getByText('Entregar',{exact:true}).click();
    await m.getByText('¡Prueba entregada!').waitFor();
    await w.waitForFunction(()=>Object.values(S.pruebas[0].registros||{}).some(x=>x.entregado));
    const archivo=path.join(dir,'informe.docx');
    await app.evaluate(({dialog,shell},f)=>{
      dialog.showSaveDialog=async()=>({canceled:false,filePath:f});
      shell.openPath=async()=>'';
      shell.showItemInFolder=()=>{};
    },archivo);
    const res=await w.evaluate(async()=>{
      const p=S.pruebas[0], a=participantesAula(p)[0], q=p.preguntas.at(-1);
      abrirActividad(p.id,'calificar');
      const r=resultadoAula(p,a.id);
      valorarAula(p.id,a.id,q.id);
      document.getElementById('act-puntos').value='1';
      document.getElementById('act-guardar').click();
      cerrarModal(); enviarActividad(p,'act2');
      const doc=await exportarActividad(p.id,a.id);
      return [r.total,r.max,r.pendientes,r.nota,nota('act2',a.id),doc.ok];
    });
    assert.deepStrictEqual(res,[5,6,1,null,5,true]);
    assert.ok(fs.statSync(archivo).size>500);
  });

  await escenario('En vivo solo muestra la pregunta actual y los sondeos no generan notas',async(w,app)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0];
      configurarActividad(p,'vivo');
      p.preguntas=[{...preguntaAula('voto'),enunciado:'Elige',opciones:['Agua','Aire']}, preguntaAula('auto')];
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,820);
    await m.getByText('Agua',{exact:true}).click();
    await w.waitForFunction(()=>Object.values(S.pruebas[0].registros||{}).some(r=>Object.keys(r.valores).length));
    const estado=await w.evaluate(async()=>{
      proyectarActividad();
      const texto=document.getElementById('act-proyector').textContent;
      await pasarActividad(1); cerrarModal();
      return texto;
    });
    assert.ok(estado.includes('1 respuesta') && !estado.includes('Apellido'));
    await m.getByText(/Muy alto/).click();
    await m.getByText('Revisar',{exact:true}).click();await m.getByText('Entregar',{exact:true}).click();
    await m.getByText('¡Prueba entregada!').waitFor();
    const nota=await w.evaluate(()=>resultadosActividad(S.pruebas[0])[0].r.nota);
    assert.strictEqual(nota,null);
  });

  await escenario('Equipos, saltos, valoración y privacidad de la copia',async w=>{
    const r=await w.evaluate(()=>{
      const p=S.pruebas[0]; p.modalidad='equipos';
      asignarEquipos(p.id); document.getElementById('guardar-equipos').click();
      const a=participantesAula(p)[0];
      const fin={...preguntaAula('corta'),enunciado:'Resultado',respuesta:'uno'};
      const decision={...preguntaAula('decision'),enunciado:'Elige',opciones:['Ir','Salir'],saltos:[fin.id,'fin']};
      p.preguntas=[decision,{...preguntaAula('abierta'),enunciado:'Otra'},fin];
      p.registros={[a.id]:{entregado:true,valores:{[decision.id]:'0',[fin.id]:'Uno'}}};
      enviarActividad(p,'act2');
      duplicarPrueba(p.id);
      const copia=S.pruebas.at(-1);
      return [a.miembros.map(m=>nota('act2',m.id)),copia.preguntas[0].saltos[0]===copia.preguntas[2].id,
        !!copia.registros,!!copia.equipos,resultadoAula(p,a.id).max];
    });
    assert.deepStrictEqual(r,[[5,5,5],true,false,false,1]);
  });
  await escenario('Imagen, coordenadas, deslizador, reconexión y cierre sin duplicar respuestas',async(w,app)=>{
    await w.evaluate(()=>{
      const p=S.pruebas[0];
      editarItemAula(p.id,'zona');
      document.getElementById('it-enunciado').value='Señala el centro';
    });
    await w.locator('#modal input[type=file]').setInputFiles(path.join(__dirname,'../build/icon.png'));
    await w.locator('#it-mapa img').click({timeout:10000});
    await w.locator('#it-guardar').click();
    await w.evaluate(async()=>{
      const p=S.pruebas[0];
      const imagen=p.preguntas[0].imagen;
      p.preguntas.push({...preguntaAula('imagen'),enunciado:'Elige A',opciones:['Opción A','Opción B'],imagenes:[imagen,imagen],correcta:'A'},
        {...preguntaAula('desliza'),enunciado:'Encuentra 50'});
      abrirActividad(p.id,'celulares');
      await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,390);
    await m.getByText('Comenzar').click();
    await m.locator('.mapa img').click();
    await m.getByText('Siguiente',{exact:true}).click();
    await m.getByText('Opción A',{exact:true}).click();
    await m.waitForFunction(()=>Object.keys(pendientes).length===0);
    await m.reload();
    await m.locator('.mapa i').waitFor();
    await m.getByText('Siguiente',{exact:true}).click();
    await m.locator('.op.sel').waitFor();
    await m.getByText('Siguiente',{exact:true}).click();
    await m.locator('input[type=range]').evaluate(x=>{ x.value='50'; x.dispatchEvent(new Event('input')); });
    await m.waitForFunction(()=>Object.keys(pendientes).length===0);
    await w.evaluate(()=>api.qrCerrar());
    await w.waitForFunction(()=>resultadosActividad(S.pruebas[0]).length===1);
    const nota=await w.evaluate(()=>resultadosActividad(S.pruebas[0])[0].r.nota);
    assert.strictEqual(nota,5);
  });

  await escenario('Los formatos informativos, la revisión con instrumento y el cierre respetan la escala',async w=>{
    const salida=await w.evaluate(()=>{
      const p=S.pruebas[0], a=participantesAula(p)[0];
      const q={...preguntaAula('abierta'), enunciado:'Explica',rubricaId:'ins-debate'};
      const secuencia={...preguntaAula('secuencia'),enunciado:'Orden',opciones:['A','B'],competencia:'Procesos'};
      const encuesta={...preguntaAula('encuesta'),enunciado:'Preferencia',opciones:['Uno','Dos']};
      p.preguntas=[q,secuencia,encuesta];
      p.registros={[a.id]:{entregado:true,valores:{[q.id]:'Una explicación',[secuencia.id]:['B','A'],[encuesta.id]:'0'}}};
      valorarAula(p.id,a.id,q.id);
      for (const s of document.querySelectorAll('.act-criterio')) s.value='0';
      document.getElementById('act-guardar').click();
      const r=resultadoAula(p,a.id);
      cerrarModal();
      ui.mc={grupoId:p.grupoId,areaId:p.areaId,fecha:hoyISO()};
      abrirCierreClase(); incorporarActividad(p.id);
      const pendiente=document.getElementById('mc-retomar').value;
      const limpia=pruebaSinResultados(p);
      return [r.total,r.max,r.pendientes,r.nota,pendiente.includes('Procesos'),!JSON.stringify(limpia).includes('Una explicación'),
        Object.keys(TIPOS_AULA).every(t=>puntosAula({formato:'encuesta'},preguntaAula(t))===0)];
    });
    assert.deepStrictEqual(salida,[1,2,0,2.5,true,true,true]);
  });

  terminar();
})();
