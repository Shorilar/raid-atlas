const {test}=require('node:test')
const assert=require('node:assert/strict')

test('Woods dar görüşte hedef yönü ve alan adlarını kenarda tutar',async()=>{
 const {labelAnchor}=await import('../ui/minimap.mjs')
 assert.deepEqual(labelAnchor([130,87],264,18),{x:130,y:87,edge:false,arrow:''})
 assert.deepEqual(labelAnchor([332,-68],264,59),{x:264,y:0,edge:true,arrow:'↗'})
 assert.equal(labelAnchor([132,400],264,74).arrow,'↓')
 assert.equal(labelAnchor([-850,50],264,290),undefined)
})

test('2D plan etiketleri minimapte doğru eksene taşınır, 3D konumlar korunur',async()=>{
 const {mapPlaces}=await import('../ui/minimap.mjs')
 const maps=require('../maps2d/maps.json').flatMap(x=>x.maps)
 const woods=maps.find(m=>m.key==='woods'&&m.projection==='interactive')
 const places=mapPlaces(require('../data/woods/places.json'),woods,{w:0,t:0})
 assert.equal(places.filter(p=>p.name.toUpperCase()==='USEC CAMP').length,1)
 assert.equal(places.find(p=>p.name==='Convoy').x,-200)
 const factory=maps.find(m=>m.key==='factory'&&m.projection==='interactive')
 const office=mapPlaces([],factory,{w:0,t:0}).find(p=>p.name==='Main Office')
 assert.equal(office.bottom,6)
})

test('Woods zemini tam çözünürlüklü yükseklik örneklerini korur',()=>{
 const tiles=require('../ground.cjs')('woods')
 assert.ok(tiles.length)
 for(const t of tiles){
  assert.equal(t.count,1024)
  assert.equal(t.heights.length,1025*1025)
  assert.ok(t.heights.every(Number.isFinite))
 }
})

test('Minimap yalnızca 40 m içindeki, görünür kattaki çıkışları gösterir',async()=>{
 const {nearbyExits}=await import('../ui/minimap.mjs')
 const pos={x:10,z:20}
 const exits=[{x:34,z:52},{x:10,z:60.01},{x:9,z:20},{x:11,z:20,hidden:true},{x:310,z:20}]
 const visible=zoom=>nearbyExits(exits,pos,o=>[90+(o.x-10)*zoom,90+(o.z-20)*zoom],o=>!o.hidden,180)
 assert.deepEqual(visible(.2).map(e=>e.distance),[1,40])
 assert.deepEqual(visible(4).map(e=>e.distance),[1])
})

test('Yer adları simgelere, rotaya ve diğer etiketlere yer bırakır',async()=>{
 const {labelLayout}=await import('../ui/minimap.mjs')
 const layout=labelLayout(264)
 layout.reserve(132,132,13)
 layout.reserve(110,98,4)
 layout.reserveLine([0,166],[264,166])
 const a=layout.place(132,132,74)
 assert.ok(a&&Math.abs(a[1]-132)>22&&Math.abs(a[1]-166)>13)
 assert.ok(Math.abs(a[0]-110)>=37+4+2||Math.abs(a[1]-98)>=8+4+2)
 const b=layout.place(...a,74)
 assert.ok(b&&Math.abs(a[1]-b[1])>=18)
 layout.reserve(132,132,132)
 assert.equal(layout.place(132,132,74),undefined)
})

test('Küçük minimapte kenarlardaki isimler kesilmez',async()=>{
 const {labelLayout}=await import('../ui/minimap.mjs')
 for(const p of [1,179]){
  const [x,y]=labelLayout(180).place(p,p,164,true)
  assert.ok(x>=82&&x<=98&&y>=9&&y<=171)
 }
})
