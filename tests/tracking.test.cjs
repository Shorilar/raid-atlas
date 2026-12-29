const test=require('node:test'),assert=require('node:assert/strict')
test('Aktif hedefler haritaya göre gruplanır ve tamamlananlar gizlenir',async()=>{
 const {goalsFor,requirement}=await import('../ui/needs.mjs')
 const points=[{map:'customs'},{map:'streets'},{map:'streets'}]
 const list=[{id:'a',objectives:[{id:'b',points},{id:'c',points},{id:'d',points,optional:true}]}]
 const goals=goalsFor(list,'streets',{b:true})
 assert.equal(goals.length,1)
 assert.equal(goals[0].points.length,2)
 assert.equal(requirement({objectives:[{type:'sellItem',items:['1','2']}],req:[]},'1'),null)
})
test('Kat güncellemesi tüm bina görselini üretmez',()=>{
 const n=require('../nav.cjs').load('customs'),p={x:-180.5,y:4.32,z:167.4}
 const found=n.track(p)
 assert.ok(found.building)
 assert.equal(found.building.detail,null)
 assert.equal(found.building.level,n.floor(p).level)
})
