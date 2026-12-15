const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBridge,validRequest,promptFor,authorized}=require('../puente-pizarra');
test('valida entrada y autentica sin exponer datos',()=>{
  assert.deepEqual(validRequest({mode:'mindmap',topic:'  Agua  '}),{mode:'mindmap',topic:'Agua'});
  for(const input of [{mode:'__proto__',topic:'x'},{mode:'mindmap',topic:'x'.repeat(1501)},{}])assert.throws(()=>validRequest(input));
  assert.equal(authorized('Bearer abc','abc'),true);assert.equal(authorized('Bearer xyz','abc'),false);
  assert.ok(promptFor({mode:'lesson',topic:'Agua'}).prompt.includes('Agua'));
});
test('puente HTTP de loopback: permiso, token, generación y cierre',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tiza-puente-'));let allowed=true;
  const bridge=createBridge({directory:dir,allowed:()=>allowed,modelState:()=>({instalado:true,nombre:'Prueba'}),generate:async(system,prompt)=>JSON.stringify({titulo:'Agua',nodos:[{id:'n1',texto:'Agua',padre:null},{id:'n2',texto:'Ciclo',padre:'n1'}]})});
  t.after(async()=>{await bridge.stop();fs.rmSync(dir,{recursive:true,force:true});});
  await bridge.start();const file=path.join(dir,'puente-pizarra.json'),d=JSON.parse(fs.readFileSync(file)),url='http://127.0.0.1:'+d.port,h={Authorization:'Bearer '+d.token};
  assert.equal((await fetch(url+'/status')).status,401);
  assert.equal((await fetch(url+'/status',{headers:{...h,Origin:'http://example.com'}})).status,401);
  assert.equal((await fetch(url+'/status',{headers:h})).status,200);
  const post=body=>fetch(url+'/generate',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post({mode:'invalid',topic:'x'})).status,400);
  const r=await post({mode:'mindmap',topic:'Agua'});assert.equal(r.status,200);assert.equal(JSON.parse((await r.json()).result).titulo,'Agua');
  allowed=false;assert.equal((await fetch(url+'/status',{headers:h})).status,403);
  await bridge.stop();assert.equal(fs.existsSync(file),false);
});
