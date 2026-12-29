const {test}=require('node:test')
const assert=require('node:assert/strict')
const {downloads}=require('../first-run.cjs')
test('First launch fetches all catalogs, navigation and ten 3D maps',()=>{
 const jobs=downloads(()=>false)
 assert.equal(jobs[0][0],'atlas.cjs')
 assert.deepEqual(jobs[1].slice(0,2),['sync.cjs',['pve','regular','pvp-season']])
 assert.equal(jobs.filter(([script])=>script==='models.cjs').length,10)
})
test('A second launch skips existing data and can resume interrupted downloads',()=>{
 assert.deepEqual(downloads(file=>file!=='streets/model/tiles.json'),[])
 const jobs=downloads(file=>!['woods/model/tiles.json','regular.json','reserve/nav3d.bin'].includes(file))
 assert.deepEqual(jobs.map(([script,args])=>[script,...args]),[['atlas.cjs'],['sync.cjs','regular'],['models.cjs','woods']])
})
test('Rebuild exit lists after restoring missing POIs',()=>{
 const jobs=downloads(file=>file!=='customs/pois.json')
 assert.deepEqual(jobs.map(([script,args])=>[script,...args]),[['atlas.cjs'],['sync.cjs','pve','regular','pvp-season']])
 for(const mode of ['pve','regular','pvp-season']){
  const {exits}=require('../data/'+mode+'.json')
  assert.ok(exits.customs.some(e=>e.name==='Crossroads'),mode)
  assert.ok(exits.woods.length>1,mode)
 }
})
