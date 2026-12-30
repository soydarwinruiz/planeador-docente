const {assert,fs,path,abrir,sembrar,nuevaCarpeta,esperarGuardado,datos,prueba,terminar}=require('./util');
(async()=>{
  await prueba('Cierre, recuperación, competencias, clic derecho, documentos y QR formativo',async()=>{
    const dir=nuevaCarpeta(),{app,w,errores}=await abrir(dir);
    try{
      await sembrar(w);
      const x=await w.evaluate(()=>{
        const per=S.config.periodos[0],pl=obtenerPlanilla('g1','a1',per.id),a=pl.criterios[0].actividades[0];
        if(!a)throw Error('Sin actividad de prueba');
        a.rubricaId='';registrarNota(a.id,'al0',4);guardar();
        S.competenciasDocente.push({id:'comp-prueba',grupoId:'g1',areaId:'a1',periodoId:per.id,nombre:'Resolver problemas',actividades:[a.id],planeaciones:[]});
        guardar();return {pid:per.id,act:a.id};
      });await esperarGuardado(w);
      const comp=await w.evaluate(()=>{const c=porId(S.competenciasDocente,'comp-prueba');return [resultadoCompetenciaDocente(c,'al0'),resultadoCompetenciaDocente(c,'al1'),resumenIAContextoDocente({grupoId:'g1',areaId:'a1',periodoId:c.periodoId})];});
      assert.equal(comp[0].promedio,4);assert.equal(comp[1].promedio,null);assert.ok(!JSON.stringify(comp[2]).includes('Nombre0'));
      await w.evaluate(id=>{ir('calificaciones');cambiarCierreDocente(id);document.getElementById('cierre-motivo').value='Cierre de prueba';return confirmarCierreDocente(id,false);},x.pid);
      await esperarGuardado(w);
      assert.equal(await w.evaluate(id=>periodoCerradoDocente(id),x.pid),true);
      const protegido=await w.evaluate(({act,pid})=>{
        registrarNota(act,'al0',1);
        const cel=ACCIONES_CEL.nota({actividadId:act,alumnoId:'al0',valor:'2'});
        S.notas[act].al0=2;guardar();
        return {n:nota(act,'al0'),cel:cel.codigo,alterados:cierresAlteradosDocente(S),def:notaFinal(buscarPlanilla('g1','a1',pid),'al0')};
      },x);
      assert.equal(protegido.n,4);assert.equal(protegido.cel,409);assert.deepEqual(protegido.alterados,[]);assert.ok(protegido.def!=null);
      await w.evaluate(id=>{cerrarModal();cambiarCierreDocente(id);document.getElementById('cierre-motivo').value='Corrección';return confirmarCierreDocente(id,true);},x.pid);
      await w.evaluate(({act})=>{cerrarModal();registrarNota(act,'al0',3);guardar();},x);
      await esperarGuardado(w);assert.equal(datos(dir).notas[x.act].al0,3);
      await w.evaluate(()=>{ir('documentosDocente');nuevoDocumentoDocente('acta');cambiarDocumentoDocente('titulo','Acta de prueba');cambiarBloqueDocumento(0,'texto','Acuerdos');agregarBloqueDocumento('tabla');guardarDocumentoDocente();});
      const doc=await w.evaluate(()=>S.documentosDocente[0].id);
      await w.locator('[data-tiza-contexto="documento"]').first().click({button:'right'});
      assert.ok(await w.locator('.tiza-contextual').isVisible());await w.keyboard.press('Escape');
      for(const [tipo,ext] of [['word','docx'],['pdf','pdf']]){
        const destino=path.join(dir,'acta.'+ext);await app.evaluate(({dialog,shell},ruta)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:ruta});shell.openPath=async()=>'';shell.showItemInFolder=()=>{};},destino);
        await w.evaluate(([doc,tipo])=>exportarDocumentoDocente(doc,tipo),[doc,tipo]);assert.ok(fs.existsSync(destino)&&fs.statSync(destino).size>100);
      }
      const form=await w.evaluate(()=>{
        const r={id:'ri',nombre:'Prueba',tipo:'cotejo',criterios:[{id:'c-a',nombre:'Uno',peso:3},{id:'c-b',nombre:'Dos',peso:1}],niveles:[],descriptores:{}},f={modo:'co',instrumento:r,min:1,max:5};
        const p={instrumentoFormativo:f,preguntas:preguntasDesdeInstrumentoDocente(f),paresActividad:{al0:'al1'},registros:{}};
        p.registros.al0={entregado:true,valores:{[p.preguntas[0].id]:'1',[p.preguntas[1].id]:'0'}};
        return resultadosFormativosDocente(p);
      });
      assert.deepEqual(form,[{evaluador:'al0',destino:'al1',nota:4}]);
      const movil=await w.evaluate(()=>{
        const fecha=S.config.periodos[0].inicio,d=diarioMovilDocente('g1','a1',fecha),b={grupoId:'g1',areaId:'a1',fecha,logrado:'Actividad realizada',pendiente:'Repasar',novedades:'',clima:'bien',base:d.firma,operacionId:'test-op'};
        const r=ACCIONES_CEL.diario(b),repetida=ACCIONES_CEL.diario(b),conflicto=ACCIONES_CEL.diario({...b,operacionId:'otro-op'});
        return [r.codigo,repetida.codigo,conflicto.codigo,entradaDiario('g1','a1',fecha)?.logrado];
      });
      assert.deepEqual(movil,[200,200,409,'Actividad realizada']);await esperarGuardado(w);assert.deepStrictEqual(errores,[]);
    }finally{await app.close();}
  });
  await prueba('De la planeación a la ficha y al plan de apoyo con persistencia',async()=>{
    const dir=nuevaCarpeta(),{app,w,errores}=await abrir(dir);
    try{
      await sembrar(w);
      const fecha=await w.evaluate(()=>{
        const per=S.config.periodos[0];
        S.planeaciones.push({id:'ej',titulo:'Proporciones',tipo:'sesion',estado:'borrador',grupoId:'g1',areaId:'a1',
          periodoId:per.id,criterios:[],sesiones:[nuevaSesion(per.inicio)],objetivo:'Interpretar una razón'});
        editarPlaneacion('ej');return per.inicio;
      });
      const pulsar=t=>w.getByText(t,{exact:true}).first().click({timeout:6500});
      await pulsar('Estrategias y ajustes de inclusión');await pulsar('Añadir sin reemplazar');
      await pulsar('Competencias vinculadas (0)');await pulsar('+ Competencia vinculada');
      assert.ok(await w.locator('[data-cd-plan]').isChecked());
      await w.fill('#cd-nombre','Razonamiento');await w.click('#modal .primario');
      await pulsar('Evaluar este grupo');await pulsar('+ Nueva evidencia');
      await w.selectOption('#ruta-al','al0');await w.fill('#ruta-fecha',fecha);
      await w.selectOption('#ruta-nivel','apoyo');await w.selectOption('#ruta-comp',{index:1});
      await w.fill('#ruta-texto','Explica la relación entre las cantidades.');
      await w.fill('#ruta-paso','Ensayar con dos recetas distintas.');
      await pulsar('Guardar evidencia');await pulsar('Ficha integral');
      await pulsar('Crear plan de apoyo');await pulsar('Listo');
      await esperarGuardado(w);
      const d=datos(dir);
      assert.equal(d.evidenciasAula[0].competencia,'Razonamiento');
      assert.equal(d.planesApoyo[0].actividades,'Ensayar con dos recetas distintas.');
      assert.ok(d.planeaciones.find(p=>p.id==='ej').ajustes);
      await w.evaluate(()=>{ui.seg.alumnoId='';render()});
      const buscar=w.getByPlaceholder('Buscar estudiante o motivo');
      await buscar.fill('inexistente');assert.ok(!await w.locator('.ruta-item:visible').count());
      await buscar.fill('apoyo');await pulsar('Ver ficha');
      assert.equal(await w.evaluate(()=>ui.seg.alumnoId),'al0');
      assert.deepStrictEqual(errores,[]);
    }finally{await app.close();}
  });
  await prueba('Planeación adaptativa, ajuste DUA, mapa y captura móvil sin red',async()=>{
    const dir=nuevaCarpeta(),{app,w,errores}=await abrir(dir);
    try{
      await sembrar(w);w.setDefaultTimeout(12000);
      const fecha=await w.evaluate(()=>{
        const per=S.config.periodos[0],fecha=lunesDe(sumarDias(per.inicio,6));
        S.alumnos[0].piar=true;obtenerPiar('al0');
        const c={grupoId:'g1',areaId:'a1',periodoId:per.id};
        S.horario={bloques:[{id:'bl',inicio:'07:00',fin:'07:55'}],celdas:{'1|bl':c}};
        const s=nuevaSesion(fecha);s.exploracion='Ejemplo';s.exploracionAlumno='Explica el procedimiento.';
        S.planeaciones.push({...c,id:'clase',titulo:'Razones',tipo:'sesion',estado:'borrador',criterios:[],fechaInicio:fecha,fechaFin:fecha,sesiones:[s]});
        S.competenciasDocente.push({...c,id:'com',nombre:'Proporciones',actividades:[],planeaciones:['clase']});
        abrirAdaptativaTiza('g1','a1',fecha);return fecha;
      });
      await w.locator('td button[data-id="clase"]').first().click();
      await w.getByText('Identificar barreras y apoyos',{exact:true}).click();
      await w.selectOption('#dua-banco','lectura');await w.selectOption('#dua-al','al0');
      await w.click('#modal .primario');
      await w.locator('.ruta details').filter({hasText:'valoraciones'}).locator('summary').first().click();
      await w.getByText('Valorar el ajuste',{exact:true}).click();
      await w.selectOption('#ruta-al','al0');await w.fill('#ruta-fecha',fecha);
      await w.selectOption('#ruta-impacto','parcial');await w.selectOption('#ruta-nivel','proceso');
      await w.selectOption('#ruta-comp','com');await w.fill('#ruta-texto','Compara cantidades.');
      await w.click('#modal .primario');
      await w.evaluate(()=>abrirAnalisisTiza(S.planeaciones[0]));
      assert.equal(await w.locator('.mapa-proceso').count(),1);
      const red=await w.evaluate(async()=>{dialogoVincularCelular();await generarVinculo();return {pin:CEL.pin,puerto:CEL.conexion.puerto}});
      const [tel]=await Promise.all([app.waitForEvent('window',{timeout:12000}),app.evaluate(({BrowserWindow})=>{
        global.simuladorTiza=new BrowserWindow({width:390,height:810,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}});
        global.simuladorTiza.loadURL('about:blank');
      })]);
      tel.setDefaultTimeout(12000);
      tel.on('pageerror',e=>errores.push(e.message));
      await tel.goto('http://127.0.0.1:'+red.puerto+'/cel');
      await tel.fill('#pin',red.pin);await tel.click('button:has-text("Vincular")');
      await tel.click('summary:has-text("Preparar un día")');
      await tel.fill('#jornada-fecha',fecha);await tel.click('#jornada-preparar');
      await tel.waitForSelector('button:has-text("Ver jornada guardada")');
      await tel.evaluate(()=>{window.redReal=window.fetch;window.fetch=()=>Promise.reject(Error('Desconectado'));return cargarInicio()});
      await tel.click('button.clase');await tel.click('nav >> text=Evidencia');
      await tel.selectOption('#em-al','al1');await tel.selectOption('#em-nivel','logrado');
      await tel.fill('#em-texto','Explicación gráfica');
      await tel.click('summary:has-text("Fotografiar")');
      await tel.evaluate(async()=>{
        const c=document.createElement('canvas');c.width=120;c.height=240;
        c.getContext('2d').fillText('Trabajo',20,30);
        const archivo=await new Promise(r=>c.toBlob(r,'image/jpeg'));
        await fotoEvidenciaTiza({files:[archivo]});
      });
      await tel.check('#em-documento');await tel.waitForSelector('#em-preview');
      await tel.click('button:has-text("Registrar evidencia")');
      await tel.waitForFunction(()=>!enviando&&cola.length===1);
      await tel.evaluate(()=>{window.fetch=window.redReal;window.dispatchEvent(new Event('online'))});
      await w.waitForFunction(()=>S.evidenciasAula.length===2);
      await esperarGuardado(w);
      const d=datos(dir);assert.equal(d.evidenciasAula[0].impactoDua,'parcial');
      assert.match(d.evidenciasAula[1].foto,/^data:image\/jpeg;base64,/);
      assert.equal(d.evidenciasAula[1].alumnoId,'al1');assert.deepStrictEqual(errores,[]);
    }finally{await app.close();}
  });

  terminar();
})();
