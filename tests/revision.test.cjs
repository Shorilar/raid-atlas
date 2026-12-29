const {test}=require('node:test'),assert=require('node:assert/strict'),{defaults,encode}=require('../controls.cjs')
const {priceInfo}=require('../sync.cjs'),{load}=require('../nav.cjs'),{files,decode}=require('../model.cjs')
const drawings=require('../maps2d/maps.json').flatMap(x=>x.maps).filter(m=>m.projection==='interactive')
test('Kısayol ataması ve kaldırma',()=>{
 assert.match(encode(defaults),/world:123:0/)
 assert.match(encode({...defaults,world:'Ctrl+Alt+Q'}),/world:81:5/)
 assert.doesNotMatch(encode({...defaults,world:''}),/world:/)
})
test('Flea komisyonu ve satış engeli',()=>{
 const market={enabled:true,sellOfferFeeRate:.05,sellRequirementFeeRate:.05},item={basePrice:50000,lastLowPrice:50000,avg24hPrice:55500,lastOfferCount:2}
 assert.equal(priceInfo(item,market).fee,5000)
 assert.equal(priceInfo({...item,types:['noFlea']},market).price,0)
 assert.equal(priceInfo({...item,lastOfferCount:0},market).price,0)
 assert.equal(priceInfo({...item,lastOfferCount:0},market).avg,55500)
})
test('2D koordinat dönüşümü tıklamayla tersine çevrilebilir',async()=>{
 const {prepare,project,invert}=await import('../ui/geo.mjs')
 for(const meta of drawings.filter(m=>m.svgPath||m.key==='the-lab')){
  const g=prepare(meta),p={x:-156,z:22},q=project(g,p)
  assert.deepEqual(invert(g,q.u,q.v),p)
  assert.ok(g.rect.w>1&&g.rect.h>1)
 }
})
test('Customs yurt katları sadece bina içinde seçilir',async()=>{
 const {floorAt,prepare}=await import('../ui/geo.mjs')
 const g=prepare(drawings.find(m=>m.key==='customs'))
 for(const [y,name] of [[1.4,'base'],[4.32,'0'],[7.4,'1']])assert.equal(floorAt(g,{x:-180.5,z:167.4,y}),name)
 assert.equal(floorAt(g,{x:-157,z:170,y:4.32}),'base')
 const b=load('customs').floor({x:-180.5,z:167.4,y:4.32,time:Date.now()})
 assert.equal(b.level,1);assert.ok(b.detail.pixels.some(x=>x>0))
})
test('Her Caleb paketindeki geometri okunur, Terminal 2D kalır',async()=>{
 for(const map of Object.keys(require('../atlas.cjs').maps)){
  assert.ok(files(map).length)
  for(const file of files(map)){
   const {pos,color,index}=await decode(file)
   assert.equal(color.length,pos.length)
   assert.ok(pos.every(Number.isFinite))
   assert.ok(index.every(i=>i*3<pos.length))
  }
 }
 assert.deepEqual(files('terminal'),[])
})
