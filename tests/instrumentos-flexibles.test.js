const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../src/instrumentos-flexibles.js'),'utf8'),ctx);
test('Todas las plantillas son válidas',()=>assert.equal(vm.runInContext('FLEX_PRESETS.length===25 && FLEX_PRESETS.every(t=>!flexValidar(t))',ctx),true));
test('Ponderación, incompletos y cualitativos',()=>{const t={nombre:'Mixto',campos:[{nombre:'A',tipo:'opcion',opciones:'Sí | 100\nNo | 0',peso:3},{nombre:'B',tipo:'puntaje',peso:1},{nombre:'C',tipo:'texto',peso:0}]};assert.equal(ctx.flexNota(t,['0','0','texto'],1,5),4);assert.equal(ctx.flexNota(t,['1','100',''],1,5),2);assert.equal(ctx.flexNota(t,['0','',''],1,5),null);assert.equal(ctx.flexNota(t,['0','101',''],1,5),null);assert.equal(ctx.flexNota({nombre:'Registro',campos:[{nombre:'Evidencia',tipo:'texto',peso:0}]},['texto'],1,5),null);assert.ok(ctx.flexValidar({nombre:'Mal',campos:[{nombre:'X',tipo:'texto',peso:1}]}));});
