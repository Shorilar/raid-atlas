const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {parse,shot,scene,scan}=require('../logs.cjs'),{load}=require('../nav.cjs'),{maps}=require('../atlas.cjs')
test('Gerçek bildirim biçiminde text aynı olsa da sonuç doğru okunur',()=>{
 const stamp='2026-01-12 10:11:12.000|v|Info|'
 const id='657315ddab5a49b71f098853'
 for(const [type,code,status] of [[10,'description','active'],[11,'failMessageText','failed'],[12,'successMessageText','done']]){
 const result=parse(stamp+'application|Session mode: Pve',stamp+'push-notifications|\n'+JSON.stringify({message:{type,text:'quest started',templateId:id+' '+code}}))
 assert.equal(result[1].state,status);assert.equal(result[1].quest,id)
 }
 assert.equal(parse('',stamp+'{"message":{"type":10,"templateId":"'+id+' successMessageText"}}').length,0)
})
test('Aynı oturumda mod geçişi ile raid sonu ayrılır',t=>{
 const dir=fs.mkdtempSync(path.resolve(__dirname,'logs-')),sub=path.join(dir,'log_2026')
 fs.mkdirSync(sub)
 const file=path.join(sub,'application_000.log'),push=path.join(sub,'push-notifications_000.log')
 t.after(()=>{fs.unlinkSync(file);fs.unlinkSync(push);fs.rmdirSync(sub);fs.rmdirSync(dir)})
 const stamp=n=>'2026-01-01 10:11:0'+n+'.000|v|Info|application|'
 const id='657315ddab5a49b71f098853'
 fs.writeFileSync(file,[stamp(0)+'Session mode: Pve',stamp(2)+'Session mode: PvpSeason',stamp(4)+'scene preset path:maps/rezerv_base_preset.bundle',stamp(5)+'GameStarted:0',stamp(6)+'Init: pstrGameVersion'].join('\n'))
 fs.writeFileSync(push,stamp(1)+'\n{"message":{"type":12,"templateId":"'+id+' successMessageText"}}\n'+stamp(3)+'\n{"message":{"type":10,"templateId":"'+id+' description"}}')
 const s=scan(dir)
 assert.equal(s.profiles.pve[id].state,'done');assert.equal(s.profiles['pvp-season'][id].state,'active');assert.equal(s.lastMap,'reserve');assert.equal(s.raid,null)
 assert.equal(scene('shopping_mall'),'interchange');assert.equal(scene('sandbox_high_preset'),'groundzero')
})
test('Aynı gün 4 ve 14 saatli oturumlarda son raid ve konumu korunur',t=>{
 const root=fs.mkdtempSync(path.resolve(__dirname,'logs-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const now=new Date('2026-12-29T15:10:00')
 t.mock.timers.enable({apis:['Date'],now})
 for(const [folder,hour,map] of [['4-42-47','04','laboratory'],['14-39-22','14','woods']]){
  const dir=path.join(root,'log_2026.12.29_'+folder+'_1.4.0')
  fs.mkdirSync(dir)
  const lines=['Session mode: Pve','scene preset path:maps/'+map+'_preset.bundle','GameStarted:0']
  if(hour==='04')lines.push('GameFinished:')
  fs.writeFileSync(path.join(dir,'application.log'),lines.map((line,i)=>'2026-12-29 '+hour+':45:0'+i+'.000|application|'+line).join('\n'))
 }
 const raid=scan(root).raid
 assert.deepEqual(raid,{mode:'pve',map:'woods',time:Date.parse('2026-12-29T14:45:02')})
 const name='2026-12-29[15-08]_436.88, -18.58, 360.93_0, 0, 0, 1_12.98 (0).png'
 const file=path.join(root,name)
 fs.writeFileSync(file,'')
 fs.utimesSync(file,now,now)
 assert.equal(require('../logs.cjs').latest(root,raid.time).x,-436.88)
})
test('Ekran görüntüsü konum ve yön dönüşümü',()=>{
 assert.equal(shot('test.png'),undefined)
 const p=shot('2026-12-01[12-01]_240.43, -1.21, -65.63_0, 0.70710678, 0, 0.70710678_17.12 (0).png')
 assert.equal(p.x,-240.43);assert.equal(p.z,-65.63);assert.ok(Math.abs(p.angle+Math.PI/2)<0.001)
})
for(const k of Object.keys(maps))test(k+' için doğuş, arazi ve çıkış noktaları',()=>{
 const n=load(k),s=n.summary,p=s.spawns[0]
 assert.ok(s.places.length&&s.loot.length&&s.exits.length)
 assert.ok(Number.isFinite(p.x)&&s.exits.every(e=>Number.isFinite(e.z)))
 assert.ok(n.terrain().width>20)
})
test('Kataloglar ve fiyatlar mod bazında mevcut',()=>{
 for(const k of ['regular','pve','pvp-season']){
  const {items,tasks}=require('../data/'+k+'.json')
  assert.ok(items.length>1000&&tasks.length>200)
  // The seasonal feed can have no lastLowPrice for any key.
  assert.ok(items.some(i=>i.maps.length&&i.best),k+' anahtar haritası ve tüccar')
  assert.ok(items.some(i=>i.price>0&&i.best),k+' flea ve tüccar fiyatı')
  assert.ok(tasks.some(q=>q.objectives.some(o=>o.points.length&&o.text)))
 }
})
