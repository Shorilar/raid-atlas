const {test}=require('node:test')
const assert=require('node:assert/strict')
const {placeTip,parseItem}=require('../tip.cjs')
const {ammoInfo}=require('../sync.cjs')
test('Fiyatı eksik sezon teklifinde günlük en düşük fiyat anlık fiyat sayılmaz',()=>{
 const result=require('../sync.cjs').priceInfo({lastOfferCount:2,lastLowPrice:null,low24hPrice:13666})
 assert.equal(result.price,0)
 assert.equal(result.fee,null)
})
const key='item 6aa2f6565d82e97ee9076820 '
test('Kart, yükseklik değişince isim kutusundan uzaklaşmaz',()=>{
 const anchor=parseItem(key+'259 604 371 643 251 647',p=>p)
 for(const height of [112,181,267]){
  const b=placeTip(anchor,{x:0,y:0,width:800,height:750},352,height)
  assert.equal(b.y+b.height,597)
  assert.equal(b.x,259)
 }
})
test('Sol monitör, ölçek ve üst köşe',()=>{
 const anchor=parseItem(key+'-1880 2 -1480 60 -1890 16',p=>({x:Math.round(p.x/1.25),y:Math.round(p.y/1.25)}))
 const b=placeTip(anchor,{x:-1536,y:0,width:1536,height:810},352,222)
 assert.equal(b.x,-1504)
 assert.equal(b.y,54)
 assert.equal(parseItem(key+'0 0 9 3',p=>p),undefined)
})
test('Sağ altta kart, imleci veya etiketi kapatmaz',()=>{
 const a=parseItem(key+'1480 962 1916 1000 1914 970',p=>p)
 const b=placeTip(a,{x:0,y:0,width:1920,height:1040},352,225)
 assert.ok(b.x+b.width<=1920 && b.y+b.height<a.start.y)
})
test('Mühimmat değerleri sıfırları korur, verisiz eşya için tahmin yapmaz',()=>{
 const properties={propertiesType:'ItemPropertiesAmmo',penetrationPower:0,armorDamage:0,projectileCount:8,damage:26,initialSpeed:388}
 const info=ammoInfo({properties})
 assert.equal(info.penetrationPower,0)
 assert.equal(info.projectileCount,8)
 assert.equal(info.damage,26)
 assert.equal(ammoInfo({}),undefined)
 assert.equal(ammoInfo({properties:{propertiesType:'ItemPropertiesAmmo'}}),undefined)
})
