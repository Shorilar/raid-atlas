const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {maps}=require('../atlas.cjs')
const {files}=require('../model.cjs')

test('3D haritalarda model, bitki, su ve sınır verileri aynı koordinat sisteminde',()=>{
 for(const map of Object.keys(maps)){
  const dir='../data/'+map+'/'
  const nav=require(dir+'nav3d.json')
  const e=require(dir+'model/environment.json')
  assert.ok(files(map).length,map)
  assert.deepEqual([e.x0,e.z0,e.w,e.h],[nav.x0,nav.z0,nav.nx*nav.cell,nav.nz*nav.cell],map)
  for(const [name,scale] of [['area',1],['outline',2]]){
   const data=fs.readFileSync(require.resolve(dir+'model/'+name+'.png'))
   assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[e.w*scale,e.h*scale],map)
  }
  for(const [x,y,z,h,r,kind,color] of e.trees){
   assert.ok([x,y,z,h,r].every(Number.isFinite)&&h>=0&&r>0,map)
   assert.ok([0,1,2,3].includes(kind)&&/^[a-f0-9]{6}$/i.test(color),map)
  }
  for(const {v,t} of e.waterShapes){
   assert.equal(t.length%3,0)
   assert.ok(t.every(i=>i>=0&&i*3<v.length))
  }
 }
})
test('Customs ve Woods yerleşimleri örneklenmiş model sayısını korur',async()=>{
 const {forest,forestDetail}=await import('../ui/scenery.js')
 for(const k of ['customs','woods']){
  const {trees}=require('../data/'+k+'/model/environment.json')
  const group=forest([...trees,[0,0,0,0,.17,2,'7a828a']])
  assert.ok(trees.length>1000)
  assert.equal(group.children.reduce((n,m)=>n+m.count,0),trees.length)
  const first=group.children[0]
  const [x,y,z]=trees[0]
  const p=first.instanceMatrix.array
  assert.ok(Math.hypot(p[12]-x,p[13]-y,p[14]+z)<.1)
  forestDetail(group,{x,z},8)
  assert.equal(first.geometry,first.fine)
  forestDetail(group,{x,z},.75)
  assert.equal(first.geometry,first.coarse)
 }
})
