const {assert,abrir,sembrar,nuevaCarpeta,esperarGuardado,prueba,terminar}=require('./util');
(async()=>{
  await prueba('IA de la pizarra integrada: borrador revisable y objetos editables',async()=>{
    const dir=nuevaCarpeta(),{app,w,errores}=await abrir(dir);
    try{
      await sembrar(w);
      await app.evaluate(({ipcMain,Menu})=>{
        if(Menu.getApplicationMenu().getMenuItemById('pizarra-ia-share'))throw Error('El permiso antiguo sigue visible.');
        ipcMain.removeHandler('ia:sugerir');ipcMain.handle('ia:sugerir',(_e,p)=>{
          if(p.tarea!=='pizarra'||p.ia.proveedor!=='local')return {ok:false,error:'Proveedor incorrecto'};
          return {ok:true,datos:{titulo:'Agua',nodos:[{id:'n1',texto:'Ciclo del agua',padre:null},{id:'n2',texto:'Evaporación',padre:'n1'},{id:'n3',texto:'Precipitación',padre:'n1'}]}};
        });
      });
      const id=await w.evaluate(()=>{const t=pzNuevoTablero({titulo:'Clase'});guardar();pzAbrir(t.id);return t.id;});
      await w.waitForFunction(()=>PZ.listo);
      await w.evaluate(()=>pzDialogoIA());await w.locator('#pz-ia-tema').fill('Ciclo del agua');await w.locator('#pz-ia-generar').click();
      await w.waitForSelector('#pz-ia-titulo');assert.equal(await w.locator('[data-pz-ia-nodo]').count(),3);
      await w.locator('[data-pz-ia-nodo="1"]').fill('Evaporación revisada');
      await w.evaluate(()=>pzInsertarIA());
      await w.waitForFunction(id=>porId(S.pizarras,id).items.some(i=>i.text==='Evaporación revisada'),id);
      const items=await w.evaluate(id=>porId(S.pizarras,id).items,id);
      assert.equal(items.filter(i=>i.type==='connector').length,2);
      assert.equal(items.filter(i=>i.type==='shape').length,3);
      const valid=await w.evaluate(()=>{try{pzRecursoValido({titulo:'X',nodos:[{id:'a',texto:'a',padre:null},{id:'b',texto:'b',padre:'b'}]});return false;}catch{return true;}});
      assert.equal(valid,true);await esperarGuardado(w);assert.deepEqual(errores,[]);
    }finally{await app.close();}
  });terminar();
})();
