// Recorrido del banco de instrumentos y compatibilidad con registros anteriores.
const {fs,path,assert,abrir,sembrar,nuevaCarpeta,esperarGuardado,datos,prueba,terminar}=require('./util');
(async()=>{
  await prueba('Banco: menú, catálogo, pesos, simulación, historial y exportaciones editables',async()=>{
    const dir=nuevaCarpeta(), {app,w,errores}=await abrir(dir);
    try {
      await sembrar(w);
      await w.evaluate(()=>ir('instrumentos'));
      await w.waitForSelector('#ins-buscar');
      assert.ok(await w.locator('#nav').getByText('Banco de instrumentos',{exact:true}).count());
      const resultados=await w.evaluate(()=>{
        const ids=['ins-programacion','ins-laboratorio','ins-investigacion-fuentes','ins-presentacion-digital','ins-seguridad-digital','ins-portafolio-aprendizaje'];
        const semilla=ids.every(id=>porId(S.rubricas,id));
        editarRubrica();Object.assign(rubricaEnEdicion,{tipo:'rubrica',nombre:'Instrumento de prueba ponderado',areaCatalogo:'Tecnología',gradoCatalogo:'7',categoria:'Proyectos',competenciaCatalogo:'Diseño de algoritmos',etiquetas:'programación, algoritmos',criterios:[{id:'crit-a',nombre:'Algoritmo',peso:3},{id:'crit-b',nombre:'Documentación',peso:1}],niveles:[{nombre:'Superior',valor:5},{nombre:'Bajo',valor:1}],descriptores:{'crit-a':['Funciona','Incompleto'],'crit-b':['Clara','Incompleta']}});
        guardarRubrica();
        const r=S.rubricas.find(r=>r.nombre==='Instrumento de prueba ponderado');
        const sel={'crit-a':0,'crit-b':1};
        const notas=[notaDesdeRubrica(r,sel),notaDesdeRubrica({...r,tipo:'escala'},sel),notaDesdeRubrica({...r,tipo:'cotejo'},{'crit-a':1,'crit-b':0}),notaDesdeRubrica({...r,criterios:r.criterios.map(({peso,...c})=>c)},sel),notaDesdeRubrica(r,{'crit-a':0}),notaDesdeRubrica({...r,criterios:[{...r.criterios[0],peso:-1},r.criterios[1]]},sel)];
        const nuevo=validarInstrumentoImportado(instrumentoIntercambio(r));
        let invalido=false;try{validarInstrumentoImportado({...instrumentoIntercambio(r),niveles:[{nombre:'Alto',valor:20},{nombre:'Bajo',valor:1}]});}catch{invalido=true;}
        alternarFavoritoInstrumento(r.id);
        filtrarBancoInstrumento('texto','diseño algoritmos');filtrarBancoInstrumento('favoritos',true);
        const hallados=instrumentosFiltrados().map(x=>x.id);
        return {id:r.id,semilla,notas,invalido,hallados,huella:huellaIntercambioInstrumento(r)===huellaIntercambioInstrumento(nuevo),ids:nuevo.id!==r.id&&nuevo.criterios[0].id!==r.criterios[0].id};
      });
      assert.ok(resultados.semilla);assert.deepStrictEqual(resultados.notas,[4,4,4,3,null,null]);assert.ok(resultados.invalido&&resultados.huella&&resultados.ids);assert.deepStrictEqual(resultados.hallados,[resultados.id]);
      await w.evaluate(id=>simularInstrumento(id),resultados.id);
      await w.locator('[data-ins-sim]').nth(0).selectOption('0');
      await w.locator('[data-ins-sim]').nth(1).selectOption('1');
      assert.match(await w.locator('#ins-nota-sim').textContent(),/Nota: 4([,.]0)? \/ 5/);
      await w.evaluate(id=>{
        cerrarModal();const r=porId(S.rubricas,id),per=S.config.periodos[0];
        S.planillas.push({id:'pi',grupoId:'g1',areaId:'a1',periodoId:per.id,criterios:[{id:'ci',nombre:'Componente',peso:100,actividades:[{id:'actins',nombre:'Taller',rubricaId:id}]}]});
        registrarValoracion('actins','al0',r,{'crit-a':0,'crit-b':1},4);
        const instrumento=ACCIONES_CEL.notas({actividadId:'actins'}).datos.instrumento;
        const movil=ACCIONES_CEL.rubrica({actividadId:'actins',alumnoId:'al1',seleccion:{'crit-a':0,'crit-b':1},firma:instrumento.firma,notaAnterior:null,seleccionAnterior:{}});
        if(movil.codigo!==200||movil.datos.nota!==4||nota('actins','al1')!==4)throw Error('El celular no calculó la ponderación: '+JSON.stringify(movil));
        editarRubrica(id);rubricaEnEdicion.criterios[0].peso=1;guardarRubrica();
      },resultados.id);
      const hist=await w.evaluate(id=>({nota:nota('actins','al0'),peso:S.historialInstrumentos[id][0].instrumento.criterios[0].peso,registro:S.notasRubrica.actins.al0._historial[0].instrumento.criterios[0].peso}),resultados.id);
      assert.deepStrictEqual(hist,{nota:4,peso:3,registro:3});
      await w.evaluate(id=>{const v=S.historialInstrumentos[id][0];copiarVersionInstrumento(id,v.id);guardarRubrica();},resultados.id);
      assert.ok(await w.evaluate(()=>S.rubricas.some(r=>r.nombre.includes('versión recuperada')&&r.criterios[0].peso===3)));
      for(const [tipo,ext] of [['word','docx'],['excel','xlsx'],['pdf','pdf'],['paquete','planeador']]){
        const dest=path.join(dir,'instrumento.'+ext);
        await app.evaluate(({dialog,shell},ruta)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:ruta});shell.openPath=async()=>'';shell.showItemInFolder=()=>{};},dest);
        await w.evaluate(([id,t])=>exportarInstrumentoBanco(id,t),[resultados.id,tipo]);
        assert.ok(fs.existsSync(dest)&&fs.statSync(dest).size>100,tipo);
        if(ext==='pdf')assert.strictEqual(fs.readFileSync(dest).subarray(0,4).toString(),'%PDF');
        if(ext==='docx'||ext==='xlsx')assert.strictEqual(fs.readFileSync(dest).subarray(0,2).toString(),'PK');
        if(ext==='planeador'){const d=JSON.parse(fs.readFileSync(dest));assert.ok(d.soloInstrumentos&&d.rubricas.length===1);assert.ok(!('notas'in d)&&!('alumnos'in d));}
      }
      const d=JSON.parse(fs.readFileSync(path.join(dir,'instrumento.planeador')));
      await w.evaluate(d=>mostrarImportacionBancoInstrumentos(d.rubricas),d);
      assert.strictEqual(await w.locator('[data-ins-import]').count(),0,'No duplica un instrumento idéntico');
      await w.evaluate(()=>cerrarModal());
      await esperarGuardado(w);
      const persistido=datos(dir);
      assert.ok(persistido.historialInstrumentos[resultados.id].length&&persistido.rubricas.find(r=>r.id===resultados.id).favorito);
      const archivo=await w.evaluate(async()=>{const a=await api.aniosArchivar(textoEstado());if(!a.ok)throw Error(a.error);return a.meta.id;});
      const recuperados=await w.evaluate(async id=>{const d=await api.aniosLeer(id),r=d.rubricas.find(x=>x.nombre.includes('versión recuperada'));S.rubricas=S.rubricas.filter(x=>x.id!==r.id);guardar();mostrarImportacionBancoInstrumentos([r]);confirmarImportacionInstrumentos();return S.rubricas.filter(x=>x.nombre===r.nombre).length;},archivo);
      assert.strictEqual(recuperados,1,'Recuperación del instrumento desde archivo anual');
      assert.deepStrictEqual(errores,[]);
    } finally {await app.close();}
  });
  await prueba('IA: genera un borrador de escala que solo se guarda tras aprobarlo',async()=>{
    const dir=nuevaCarpeta(),{app,w,errores}=await abrir(dir);
    try {
      await sembrar(w);
      await app.evaluate(({ipcMain})=>{ipcMain.removeHandler('ia:sugerir');ipcMain.handle('ia:sugerir',(_e,p)=>p.tarea==='instrumento'?{ok:true,datos:{nombre:'Escala de prueba IA',criterios:[{nombre:'Participa'},{nombre:'Cumple acuerdos'}]}}:{ok:false,error:'Tarea inesperada'});});
      const n=await w.evaluate(()=>{S.config.ia={proveedor:'local',claves:{},modelos:{},url:''};return S.rubricas.length;});
      await w.evaluate(()=>{ir('instrumentos');abrirModal('<h2>Prueba IA</h2><select id="ia-ins-tipo"><option value="escala">Escala</option></select><input id="ia-ins-area" value="Tecnología"><input id="ia-ins-grado" value="7"><input id="ia-ins-tema" value="Proyecto"><input id="ia-ins-objetivo" value="Colaborar"><button id="ia-ins-generar">Generar</button><div id="ia-ins-error"></div>');return generarIAInstrumento();});
      assert.strictEqual(await w.evaluate(()=>S.rubricas.length),n);
      assert.strictEqual(await w.evaluate(()=>rubricaEnEdicion.tipo),'escala');
      await w.evaluate(()=>guardarRubrica());
      assert.strictEqual(await w.evaluate(()=>S.rubricas.length),n+1);
      assert.deepStrictEqual(errores,[]);
    }finally{await app.close();}
  });
  terminar();
})();
