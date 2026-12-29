const {test}=require('node:test')
const assert=require('node:assert/strict')
const {downloads}=require('../first-run.cjs')
test('First launch fetches all catalogs, navigation and ten 3D maps',()=>{
 const jobs=downloads(()=>false)
 assert.deepEqual(jobs[0][1],['pve','regular','pvp-season'])
 assert.equal(jobs[1][0],'atlas.cjs')
 assert.equal(jobs.filter(([script])=>script==='models.cjs').length,10)
})
test('A second launch skips existing data and can resume interrupted downloads',()=>{
 assert.deepEqual(downloads(file=>file!=='streets/model/tiles.json'),[])
 const jobs=downloads(file=>!['woods/model/tiles.json','regular.json','reserve/nav3d.bin'].includes(file))
 assert.deepEqual(jobs.map(([script,args])=>[script,...args]),[['sync.cjs','regular'],['atlas.cjs'],['models.cjs','woods']])
})
