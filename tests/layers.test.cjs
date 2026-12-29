const {test}=require('node:test')
const assert=require('node:assert/strict')
const {mapLayers,modes}=require('../sync.cjs')
test('Transits and mine outlines share the EFT X conversion and never include sniper areas',()=>{
 const position={x:13,y:4,z:-17},outline=[position,{x:34,y:0,z:14},{x:25,y:4,z:7}]
 const m={transits:[{map:'target',position,description:'raw_DESC'}],hazards:[{hazardType:'sniper',outline},{hazardType:'minefield',outline},{hazardType:'minefield',outline:[]}]}
 const {transits,mines}=mapLayers(m,{raw_DESC:'raw_DESC',name:'End of the Line'},{target:{name:'name'}})
 assert.deepEqual(transits,[{name:'Transit to End of the Line',x:-13,y:4,z:-17}])
 assert.equal(mines.length,1)
 assert.deepEqual(mines[0][0],{x:-13,y:4,z:-17})
})
test('Every mode loads named Woods transits and outdoor minefields',()=>{
 for(const mode of Object.keys(modes)){
  const {layers}=require('../data/'+mode+'.json')
  assert.equal(Object.keys(layers).length,10)
  assert.ok(layers.woods.transits.some(t=>t.name==='Transit to Factory'))
  assert.ok(layers.woods.mines.length&&layers.lighthouse.mines.length)
  assert.deepEqual(layers.factory.mines,[])
  for(const layer of Object.values(layers))for(const t of layer.transits)assert.doesNotMatch(t.name,/_DESC|…/)
 }
})
test('Projected mine edges sample terrain at the correct orientation and stay inside the map grid',async()=>{
 const {boundaries}=await import('../ui/minefields.mjs')
 const poly=[{x:-10,z:10,y:0},{x:0,z:10,y:0},{x:0,z:0,y:0},{x:-10,z:0,y:0}]
 const tile={x0:0,z0:0,count:1,size:10,heights:[10,20,30,40]}
 assert.deepEqual(boundaries([poly],[tile],{})[0].map(p=>p.y),[10,15,20,30,40,35,30,20])
})
