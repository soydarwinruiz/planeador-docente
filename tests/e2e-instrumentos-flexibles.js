const {assert,abrir,sembrar,nuevaCarpeta,esperarGuardado,datos,prueba,terminar}=require('./util');

(async()=>{
  await prueba('Instrumentos flexibles: plantilla, registro cualitativo, nota ponderada y persistencia',async()=>{
    const dir=nuevaCarpeta(),{app,w,errores}=await abrir(dir);
    try{
      await sembrar(w);
      await w.evaluate(()=>{cerrarModal();ir('instrumentos');});
      await w.locator('#modal-fondo.oculto').waitFor({state:'attached'});
      await w.getByRole('button',{name:'＋ Nuevo flexible',exact:true}).click();
      await w.getByRole('button',{name:'Registro anecdótico',exact:true}).click();
      await w.getByRole('button',{name:'Guardar instrumento',exact:true}).click();
      await w.evaluate(()=>flexAplicar(S.instrumentosFlexibles[0].id));
      await w.locator('#flex-grupo').selectOption('g1');
      await w.locator('#flex-alumno').selectOption('al0');
      await w.evaluate(()=>{document.getElementById('flex-periodo').value=S.config.periodos[0].id;document.getElementById('flex-fecha').value=S.config.periodos[0].inicio;flexRespuesta(0,'Observación de prueba');flexGuardarValoracion();});
      assert.equal(await w.evaluate(()=>S.valoracionesFlexibles[0].nota),null);
      await w.evaluate(()=>{flexDesdePlantilla(FLEX_PRESETS.findIndex(t=>t.nombre==='Lista de cotejo ponderada'));flexGuardar();flexAplicar(S.instrumentosFlexibles.find(t=>t.nombre==='Lista de cotejo ponderada').id);});
      await w.locator('#flex-grupo').selectOption('g1');
      await w.locator('#flex-alumno').selectOption('al1');
      await w.evaluate(()=>{document.getElementById('flex-periodo').value=S.config.periodos[0].id;document.getElementById('flex-fecha').value=S.config.periodos[0].inicio;flexRespuesta(0,'0');});
      await w.getByRole('button',{name:'Guardar borrador',exact:true}).click();
      const borrador=await w.evaluate(()=>S.valoracionesFlexibles[1]);
      assert.equal(borrador.borrador,true);
      assert.equal(borrador.nota,null);
      await w.evaluate(id=>flexAplicar('',id),borrador.id);
      assert.equal(await w.locator('#flex-alumno').inputValue(),'al1');
      await w.evaluate(()=>flexRespuesta(1,'1'));
      await w.getByRole('button',{name:'Finalizar valoración',exact:true}).click();
      assert.equal(await w.evaluate(()=>S.valoracionesFlexibles[1].id),borrador.id);
      assert.equal(await w.evaluate(()=>S.valoracionesFlexibles[1].nota),4);
      await w.evaluate(()=>{
        const r=S.valoracionesFlexibles[1],per=S.config.periodos[0];
        S.planillas.push({id:'flex-pl',grupoId:'g1',areaId:'a1',periodoId:per.id,criterios:[{id:'flex-cr',nombre:'Desempeño',peso:100,actividades:[{id:'flex-act-vacia',nombre:'Actividad libre'},{id:'flex-act-ocupada',nombre:'Actividad ocupada'}]}]});
        registrarNota('flex-act-ocupada','al1',3);
        if(flexActividades(r).some(a=>a.id==='flex-act-ocupada'))throw Error('Una nota existente aparece como destino');
        flexVincular(r.id);
        document.getElementById('flex-act').value='flex-act-vacia';
        return flexEnviar(r.id);
      });
      assert.equal(await w.evaluate(()=>nota('flex-act-vacia','al1')),4);
      assert.equal(await w.evaluate(()=>nota('flex-act-ocupada','al1')),3);
      await esperarGuardado(w);
      const d=datos(dir);
      assert.equal(d.instrumentosFlexibles.length,2);
      assert.equal(d.valoracionesFlexibles.length,2);
      assert.equal(d.valoracionesFlexibles[1].actividadId,'flex-act-vacia');
      assert.deepStrictEqual(errores,[]);
    }finally{await app.close();}
  });
  terminar();
})();
