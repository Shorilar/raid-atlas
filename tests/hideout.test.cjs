const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {scan}=require('../logs.cjs')
const {armorInfo,modes}=require('../sync.cjs')

test('Sığınak seviyesi yalnızca açık kayıttan alınır ve modlar karışmaz',async t=>{
 const root=fs.mkdtempSync(path.resolve(__dirname,'logs-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const dir=path.join(root,'log_2026')
 fs.mkdirSync(dir)
 const line=(n,event)=>'2026-01-01 10:11:0'+n+'.000|v|Info|'+event+'\n'
 fs.writeFileSync(path.join(dir,'application.log'),line(0,'Session mode: Pve')+line(4,'Session mode: PvpSeason'))
 fs.writeFileSync(path.join(dir,'backend_000.log'),
  line(1,'{"data":{"Hideout":{"Areas":[{"type":10,"level":1,"constructing":true},{"type":0,"level":2}]}}}')+
  line(2,'{"Action":"HideoutUpgrade","areaType":10,"level":2}')+
  line(3,'EFT.Hideout.AreaData:Upgrade(Boolean)')+
  line(6,'/client/hideout/areas {"Hideout":{"Areas":[{"type":10,"level":3}]}}'))
 fs.writeFileSync(path.join(dir,'hideout.log'),line(5,'{"type":"HideoutUpgradeComplete","areaType":10,"level":2}')+
  line(7,'{"type":"HideoutUpgradeComplete","areaType":10,"level":3,"success":false}'))
 const {hideoutLevels}=await import('../ui/needs.mjs')
 const {hideout}=scan(root),{stations}=require('../data/pve.json')
 assert.deepEqual(hideoutLevels(stations,hideout.pve),{Workbench:1,Vents:2})
 assert.deepEqual(hideoutLevels(stations,hideout['pvp-season']),{Workbench:2})
 assert.deepEqual(hideout.regular,{})
})

test('Bolts yalnızca seçilen seviyenin üstündeki kullanımları gösterir',async()=>{
 const {remainingUpgrades}=await import('../ui/needs.mjs')
 const bolts=require('../data/pve.json').items.find(i=>i.name==='Bolts')
 const left=remainingUpgrades(bolts,{Gym:1},{Workbench:1,Stash:4})
 assert.deepEqual(left.filter(([name])=>name==='Workbench'),[['Workbench',2,10]])
 assert.ok(!left.some(([h])=>h==='Gym'||h==='Stash'))
 assert.deepEqual(remainingUpgrades(bolts,{},{}),bolts.hide)
})

test('Zırh ve plaka sınıfları mod kataloglarında sayısal ve ayrı',()=>{
 assert.equal(armorInfo({properties:{class:0}}),undefined)
 assert.equal(armorInfo({properties:{armorDamage:5}}),undefined)
 for(const key of Object.keys(modes)){
  const d=require('../data/'+key+'.json')
  assert.ok(d.items.every(i=>i.hide.every(([h,l])=>d.stations.some(s=>s.name===h&&s.max>=l))))
  assert.deepEqual(d.items.find(i=>i.name==='SAPI level III+ ballistic plate').armor,{level:5,plate:true})
  assert.deepEqual(d.items.find(i=>i.name==='CQC Osprey MK4A plate carrier (Protection, MTP)').armor,{level:5,carrier:true,soft:[3]})
  assert.equal(d.items.find(i=>i.name==='PACA Soft Armor').armor.level,2)
 }
})
