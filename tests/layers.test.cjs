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
const fields=import('../ui/minefields.mjs')
test('Flare extraction and associated sniper trigger are separate source shapes',()=>{
 const outline=rect(0,0,6,2),trigger=rect(3,0,6,2)
 const {flares}=mapLayers({
  extracts:['exit','signal'].map(name=>({name,outline,position:{y:3}})),
  hazards:[trigger,rect(10,0,1,1)].map(outline=>({hazardType:'sniper',outline}))
 },{exit:'Road (Flare)',signal:'Old Gas Station (green flare)'},{})
 assert.equal(flares.length,1)
 assert.equal(flares[0].sniper.length,1)
 assert.deepEqual(flares[0].sniper[0][1],{x:-9,y:3,z:0})
 assert.deepEqual(flares[0].extraction[1],{x:-6,y:3,z:0})
})
test('Clipping removes offshore fields and keeps both sides of a terrain notch',async()=>{
 const {mergeFields}=await fields
 const border=[[[0,0],[10,0],[10,10],[6,10],[6,3],[3,3],[3,10],[0,10]]]
 const merged=mergeFields([rect(-2,4,16,8),rect(11,1,2,2)],border)
 assert.equal(merged.length,2)
 const covered=(x,z)=>merged.flat().some(r=>inside([x,z],r))
 assert.ok(covered(2,6)&&covered(7,6))
 assert.ok(!covered(4,6)&&!covered(11,6)&&!covered(12,2))
 assert.deepEqual(mergeFields([rect(1,2,1,1)],[]),[])
})
test('Real mine, Flare and sniper polygons stay within the corresponding 3D terrain',async()=>{
 const {mergeFields,exitAnchor}=await fields
 const layers=require('../data/pve.json').layers
 for(const key of ['customs','woods','interchange','streets','groundzero']){
  assert.ok(layers[key].flares.some(f=>f.extraction.length>=3&&f.sniper.length),key)
 }
 for(const [key,{mines,flares}] of Object.entries(layers)){
  if(!mines.length&&!flares.length)continue
  const env=require('../data/'+key+'/model/environment.json')
  const border=env.edge.map(r=>r.map(([x,z])=>[x+env.x0,z+env.z0]))
  for(const f of flares){
   const {x,z}=exitAnchor(f,border,mines)
   assert.ok(border.some(edge=>inside([x,z],edge)),key+' icon off map')
   assert.ok(inside([x,z],f.extraction.map(p=>[p.x,p.z])),key+' icon beyond exit')
   assert.ok(!mines.some(r=>inside([x,z],r.map(p=>[p.x,p.z]))),key+' icon in minefield')
  }
  for(const group of [mines,...flares.flatMap(f=>[[f.extraction],f.sniper])]){
   const rings=mergeFields(group,border).flat()
   assert.ok(rings.length,key)
   for(const r of rings)for(let i=1;i<r.length;i++){
    const [x,z]=r[i-1],[a,b]=r[i],s=1e-7/Math.hypot(a-x,b-z)
    const p=[(a+x)/2-(b-z)*s,(b+z)/2+(a-x)*s]
    assert.ok(border.some(edge=>inside(p,edge)),key+' beyond terrain')
   }
  }
 }
})
function rect(x,z,w,h){
 return [[x,z],[x+w,z],[x+w,z+h],[x,z+h]].map(([x,z])=>({x,z,y:1}))
}
function inside(point,ring){
 const [x,z]=point
 let hit=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j]
  if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit
 }
 return hit
}
test('Mine union keeps holes, recesses, and narrow gaps while dropping shared seams',async()=>{
 const {mergeFields}=await fields
 const frame=[rect(0,0,1,6),rect(5,0,1,6),rect(0,0,6,1),rect(0,5,6,1).reverse()]
 const joined=mergeFields([...frame,rect(6,0,3,1),rect(9.001,0,1,1)])
 assert.equal(joined.length,2)
 assert.equal(joined[0].length,2)
 const covered=(x,z)=>joined.flat().filter(r=>inside([x,z],r)).length%2
 assert.ok(covered(.5,.5))
 assert.ok(!covered(3,3))
 assert.ok(!covered(7,2))
 assert.ok(!covered(9.0005,.5))
 assert.ok(covered(9.0015,.5))
 assert.equal(mergeFields([rect(0,0,1,2),rect(1,0,1,2)])[0][0].length,5)
})
test('Every merged border separates the original mine footprints from unmarked space',async()=>{
 const {mergeFields}=await fields
 for(const [key,{mines}] of Object.entries(require('../data/pve.json').layers)){
  const original=mines.map(poly=>poly.map(p=>[p.x,p.z]))
  const marked=p=>original.some(r=>inside(p,r))
  const rings=mergeFields(mines).flat()
  for(const ring of rings)for(let i=1;i<ring.length;i++){
   const [x,z]=ring[i-1],[a,b]=ring[i],dx=a-x,dz=b-z
   const d=Math.hypot(dx,dz),off=Math.min(.001,d/100)/d
   for(const t of [.1,.5,.9]){
    const p=[x+t*dx,z+t*dz]
    assert.ok(marked([p[0]-dz*off,p[1]+dx*off]),key+' outside source')
    assert.ok(!marked([p[0]+dz*off,p[1]-dx*off]),key+' internal seam')
   }
  }
  for(const r of original)for(let i=0;i<r.length;i++){
   const [x,z]=r[i],[a,b]=r[(i+1)%r.length]
   for(const t of [.1,.5,.9])for(const sign of [-1,1]){
    const k=.001*sign/Math.hypot(a-x,b-z)
    const p=[x+(a-x)*t-(b-z)*k,z+(b-z)*t+(a-x)*k]
    assert.equal(rings.filter(o=>inside(p,o)).length%2,Number(marked(p)),key+' shifted boundary')
   }
  }
 }
})
test('3D borders split on actual ground triangles and follow mesh detail changes',async()=>{
 const {boundaries,onGround}=await fields
 const {PlaneGeometry}=await import('three')
 const mesh={geometry:new PlaneGeometry(10,10,1,1)}
 const grid={left:-10,top:10,width:10,depth:10,cols:2,rows:2,span:2,patches:[mesh]}
 const [line]=boundaries([rect(-10,2,10,6)],[grid])
 const top=line.filter(p=>p.z===8)
 assert.deepEqual(top.map(p=>Math.round(p.x)).sort((a,b)=>a-b),[-10,-7,-5,-2,0])
 const diagonal=top.find(p=>Math.abs(p.x+2)<1e-6)
 const y=mesh.geometry.attributes.position
 ;[0,20,10,0].forEach((v,i)=>y.setY(i,v))
 assert.equal(onGround(diagonal).y,18)
 mesh.geometry=new PlaneGeometry(10,10,2,2)
 mesh.geometry.attributes.position.setY(2,40)
 assert.ok(Math.abs(onGround(diagonal).y-24)<1e-6)
})
