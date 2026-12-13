const { fs, path, assert, abrir, sembrar, nuevaCarpeta, esperarGuardado, prueba, terminar } = require('./util');
const { sembrarPlanilla } = require('./e2e-productividad');

async function conectar(app,w,ancho,anonima=false) {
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
  if (!anonima) await movil.locator('#lista button').first().click();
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
      cerrarModal(); enviarActividad(p,'act2'); document.getElementById('act-aplicar').click();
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
      window.cambio=pasarActividad(1);
      return texto;
    });
    assert.ok(estado.includes('1 respuesta') && !estado.includes('Apellido'));
    await w.locator('#act-continuar').click();
    await w.evaluate(async()=>{ await window.cambio; cerrarModal(); });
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
      enviarActividad(p,'act2'); document.getElementById('act-aplicar').click();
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

  await escenario('Cambio en vivo espera al dispositivo y conserva la respuesta que iba en camino',async(w,app)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0]; configurarActividad(p,'vivo');
      p.preguntas=[{...preguntaAula('abierta'),enunciado:'Explica'},preguntaAula('auto')];
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,375);
    let liberar;
    const pausa=new Promise(ok=>liberar=ok);
    await m.route('**/api/responder',async route=>{ await pausa; await route.continue(); });
    const inicio=m.waitForRequest('**/api/responder');
    await m.locator('textarea').fill('Respuesta en camino');
    await inicio;
    await w.evaluate(()=>{ window.avance=pasarActividad(1); });
    await m.locator('#pausa').waitFor();
    assert.strictEqual(await w.evaluate(()=>S.pruebas[0].pasoVivo||0),0);
    liberar();
    await w.locator('#act-continuar').waitFor();
    assert.ok(await w.evaluate(()=>Object.values(S.pruebas[0].registros)[0].valores[S.pruebas[0].preguntas[0].id]==='Respuesta en camino'));
    await w.locator('#act-continuar').click();
    await m.getByText(/Muy alto/).waitFor();
    await w.evaluate(()=>cerrarModal());
    await w.getByRole('button',{name:'Pausar',exact:true}).click();
    await m.locator('#pausa').waitFor();
    await w.getByRole('button',{name:'Reanudar'}).click();
    await m.locator('#pausa').waitFor({state:'detached'});
    await w.evaluate(()=>{window.cierre=cerrarPruebaQR();});
    await w.locator('#act-continuar').waitFor();
    await w.getByText('Seguir esperando').click();
    assert.ok(await w.evaluate(async()=>{await window.cierre;return sesionQR.abierta&&!sesionQR.pausa;}));
  });
  await escenario('Borrador sin red, recarga, reintento y limpieza al entregar',async(w,app)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0]; p.preguntas=[{...preguntaAula('abierta'),enunciado:'Explica'}];
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,390);
    await m.getByText('Comenzar').click();
    await m.route('**/api/responder',route=>route.abort());
    await m.locator('textarea').fill('Recuperada');
    await m.getByText(/Sin conexión/).waitFor();
    await m.reload();
    await m.locator('textarea').waitFor();
    assert.strictEqual(await m.locator('textarea').inputValue(),'Recuperada');
    assert.ok(await m.evaluate(()=>!leerLocal().pin && Object.keys(pendientes).length===1));
    await m.unroute('**/api/responder');
    await m.getByText('Guardado',{exact:true}).waitFor();
    await m.getByText('Revisar',{exact:true}).click();
    await m.getByText('Entregar',{exact:true}).click();
    await m.getByText('¡Prueba entregada!').waitFor();
    assert.strictEqual(await m.evaluate(()=>leerLocal()),null);
  });
  await escenario('Vista previa sin registros y encuesta sin nombres ni PIN',async(w,app)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0]; configurarActividad(p,'encuesta');
      p.preguntas=[{...preguntaAula('encuesta'),enunciado:'¿Qué prefieres?',opciones:['Uno','Dos']}];
      anonimatoEncuesta(p.id,true); await previaActividad(p.id);
    });
    const marco=w.frameLocator('iframe[title="Vista previa"]');
    await marco.getByText('Comenzar').click({timeout:8000});
    await marco.getByText('Uno',{exact:true}).click();
    await marco.getByText('Revisar',{exact:true}).click();
    await marco.getByText('Entregar',{exact:true}).click();
    await marco.getByText('Fin de la vista previa').waitFor();
    assert.ok(await w.evaluate(async()=>{
      cerrarModal();
      const p=S.pruebas[0]; const limpio=!sesionQR && !p.registros;
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id); return limpio;
    }));
    const m=await conectar(app,w,390,true);
    await m.getByText('Comenzar').click();
    assert.ok(await m.evaluate(()=>!info.alumnos.length&&!info.requierePin));
    await m.getByText('Dos',{exact:true}).click();
    await m.getByText('Revisar',{exact:true}).click();
    await m.getByText('Entregar',{exact:true}).click();
    await m.getByText('¡Prueba entregada!').waitFor();
    assert.ok(await w.evaluate(()=>{
      const p=S.pruebas[0], filas=resultadosActividad(p);
      return filas.length===1 && !porId(S.alumnos,filas[0].a.id) && !filas[0].r.nota &&
        !JSON.stringify(p.listadoAula).includes('Apellido') && !pruebaSinResultados(p).listadoAula;
    }));
  });
  await escenario('El equipo conserva su entrega histórica, respeta notas previas y permite planear el refuerzo',async w=>{
    const res=await w.evaluate(async()=>{
      const p=S.pruebas[0]; p.modalidad='equipos';
      asignarEquipos(p.id); document.getElementById('guardar-equipos').click();
      const q={...preguntaAula('pares'),enunciado:'Une',opciones:['A','B','C','D','E'],pares:['a','b','c','d','e'],puntos:5,parcial:true,competencia:'Relacionar'};
      p.preguntas=[q];
      await abrirPruebaQR(p.id);
      const a=participantesAula(p)[0];
      p.registros={[a.id]:{entregado:true,valores:{[q.id]:['a','b','c','d','a']}}};
      const parcial=resultadoAula(p,a.id).total;
      p.registros[a.id].valores[q.id]=['a','a','a','a','a'];
      porId(S.alumnos,a.id).activo=false;
      registrarNota('act2',a.miembros[1].id,3.5);
      enviarActividad(p,'act2'); document.getElementById('act-aplicar').click();
      const notas=a.miembros.map(m=>nota('act2',m.id));
      planDeRefuerzo(p.id);document.getElementById('act-llevar').click();crearPlaneacion();
      const plan=S.planeaciones.at(-1);
      return [parcial,resultadosActividad(p).length,notas,plan.refuerzoActividad,plan.grupoId,plan.areaId];
    });
    assert.deepStrictEqual(res,[4,1,[null,3.5,1],'Retomar · Relacionar (20%)','g1','a1']);
  });
  await escenario('Una respuesta fuera de turno nunca se muestra como guardada y se recupera al regresar',async(w,app)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0]; configurarActividad(p,'vivo');
      p.preguntas=[{...preguntaAula('abierta'),enunciado:'Explica'},preguntaAula('auto')];
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,375);
    let liberar;
    const pausa=new Promise(ok=>liberar=ok);
    await m.route('**/api/responder',async route=>{await pausa;await route.continue();});
    const inicio=m.waitForRequest('**/api/responder');
    await m.locator('textarea').fill('Mi borrador');
    await inicio;
    await w.evaluate(()=>api.qrPaso(sesionQR.codigo,1));
    liberar();
    await m.getByText(/Muy alto/).waitFor();
    assert.match(await m.locator('#guardado').innerText(),/Falta enviar/);
    await w.evaluate(()=>api.qrPaso(sesionQR.codigo,0));
    await m.getByText('Guardado',{exact:true}).waitFor();
    assert.strictEqual(await m.locator('textarea').inputValue(),'Mi borrador');
    assert.strictEqual(await w.evaluate(()=>Object.values(S.pruebas[0].registros)[0].valores[S.pruebas[0].preguntas[0].id]),'Mi borrador');
  });
  await escenario('La prueba tradicional conserva dos textos rápidos y espera la conexión para entregar',async(w,app)=>{
    await w.evaluate(async()=>{
      const p=S.pruebas[0]; p.interactiva=false;
      p.preguntas=['Primera','Segunda'].map(enunciado=>({...nuevaPregunta('abierta'),enunciado}));
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
    });
    const m=await conectar(app,w,375);
    await m.getByText('Comenzar').click();
    await m.route('**/api/responder',route=>route.abort());
    const orden=await m.evaluate(()=>datos.preguntas.map(q=>q.id));
    await m.locator('#txt').fill('Respuesta uno');
    await m.getByText(/Siguiente/).click();
    await m.locator('#txt').fill('Respuesta dos');
    await m.getByText('Revisar y entregar').click();
    await m.getByText('Entregar',{exact:true}).click();
    await m.getByText(/Faltan respuestas por guardar/).waitFor();
    assert.strictEqual(await m.evaluate(()=>Object.keys(leerLocal().pendientes).length),2);
    await m.reload();
    await m.locator('#txt').waitFor();
    assert.strictEqual(await m.locator('#txt').inputValue(),'Respuesta dos');
    await m.unroute('**/api/responder');
    await m.getByText('Revisar y entregar').click();
    await m.getByText('Entregar',{exact:true}).click();
    await m.getByText('¡Prueba entregada!').waitFor();
    await w.waitForFunction(()=>Object.values(S.pruebas[0].qr||{}).some(e=>e.entregado));
    const recibidas=await w.evaluate(()=>Object.values(S.pruebas[0].abiertasTexto)[0]);
    assert.deepStrictEqual(orden.map(id=>recibidas[id]),['Respuesta uno','Respuesta dos']);
  });
  await escenario('Reabrir recupera un borrador desconectado y conserva las entregas voluntarias',async(w,app)=>{
    const red=await w.evaluate(async()=>{
      const p=S.pruebas[0]; p.preguntas=[{...preguntaAula('abierta'),enunciado:'Explica'}];
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
      return api.conexionAula('prueba');
    });
    const base='http://127.0.0.1:'+red.puerto+'/api/';
    const post=async (ruta,cuerpo)=>fetch(base+ruta,{method:'POST',body:JSON.stringify(cuerpo)});
    const lista=await (await fetch(base+'info?c='+red.codigo)).json();
    const ajeno={c:red.codigo,alumnoId:lista.alumnos[1].id};
    const otro=await (await post('ingresar',ajeno)).json();
    assert.strictEqual((await post('entregar',{token:otro.token})).status,200);
    const m=await conectar(app,w,390);
    await m.getByText('Comenzar').click();
    await m.route('**/api/responder',route=>route.abort());
    await m.locator('textarea').fill('Antes del cierre');
    await w.evaluate(()=>api.qrCerrar());
    await m.locator('#suspendida').waitFor();
    assert.ok((await m.locator('#suspendida').innerText()).includes('cambios sin enviar'));
    await m.unroute('**/api/responder');
    await w.evaluate(()=>reabrirPruebaQR(5));
    await m.getByText('Guardado',{exact:true}).waitFor();
    assert.strictEqual((await post('ingresar',ajeno)).status,409);
    assert.strictEqual(await w.evaluate(()=>Object.values(S.pruebas[0].registros).find(r=>!r.entregado).valores[S.pruebas[0].preguntas[0].id]),'Antes del cierre');
    const otra=await conectar(app,w,375);
    await otra.locator('textarea').waitFor();
    await m.getByText(/Esta pestaña ya no está conectada/).waitFor();
    assert.strictEqual(await m.locator('#app').evaluate(x=>x.inert),true);
    assert.strictEqual(await otra.locator('textarea').inputValue(),'Antes del cierre');
  });
  await escenario('Los PIN permanecen ocultos y al proyectar se vuelve al modo privado',async w=>{
    const datos=await w.evaluate(async()=>{
      const p=S.pruebas[0]; ui.qrOp.pin=true;p.preguntas=[preguntaAula('auto')];
      abrirActividad(p.id,'celulares'); await abrirPruebaQR(p.id);
      const visible=()=>[...document.querySelectorAll('table code')].some(x=>/^[0-9]{4}$/.test(x.textContent));
      const antes=visible();
      respuestasRecibidas(p.id,p.preguntas[0].id);
      if (!document.querySelector('#modal table td')?.textContent.includes('Apellido')) throw Error('Falta el listado privado');
      cerrarModal();
      [...document.querySelectorAll('button')].find(b=>b.textContent==='Ver PIN').click();
      const durante=visible();proyectarActividad();
      return [antes,durante,visible(),document.getElementById('act-proyector').innerText.includes('Apellido'),getComputedStyle(document.getElementById('avisos')).visibility];
    });
    assert.deepStrictEqual(datos,[false,true,false,false,'hidden']);
  });
  terminar();
})();
