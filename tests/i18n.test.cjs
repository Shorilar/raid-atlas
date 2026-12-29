const {test}=require('node:test')
const assert=require('node:assert/strict')
const i18n=import('../ui/i18n.mjs')

test('Language fallback and dynamic labels',async()=>{
 const {setLanguage,msg,count,notice,floorLabel}=await i18n
 assert.equal(setLanguage('xx'),'tr')
 assert.equal(msg('Ayarlar'),'Ayarlar')
 assert.equal(msg('Workbench'),'Workbench')
 assert.equal(count(2,'işaret'),'2 işaret')
 setLanguage('en')
 assert.equal(msg('Workbench'),'Workbench')
 assert.equal(msg('Ayarlar'),'Settings')
 assert.equal(count(1,'işaret'),'1 marker')
 assert.equal(count(2,'işaret'),'2 markers')
 assert.equal(floorLabel('3. kat'),'Floor 3')
 assert.equal(notice('Loglar okunamadı · file'),'Could not read logs · file')
 assert.equal(notice('Bağlantı sorunu · son kayıt korunuyor'),'Connection problem · Keeping last saved data')
 setLanguage('tr')
})
test('Quest locations and completion IDs survive language changes',async()=>{
 const {localTask,setLanguage}=await i18n
 const {goalsFor,armorStats,requirement}=await import('../ui/needs.mjs')
 for(const mode of ['pve','regular','pvp-season']){
  const data=require('../data/'+mode+'.json')
  const original=data.tasks.find(t=>t.name==='First in Line')
  assert.ok(data.tasks.every(t=>t.objectives.every(o=>o.en&&o.text)))
  setLanguage('tr')
  assert.equal(armorStats({plate:true,level:5})[0][0],'Plate class')
  for(const task of data.tasks){
   const local=localTask(task)
   assert.equal(local.name,task.name)
   for(const obj of local.objectives){
    const item=obj.en.split('item: ')[1]
    if(item)assert.ok(obj.text.includes(item),obj.en)
    for(const map of ['Customs','Shoreline','Ground Zero','Woods','Factory','Lighthouse','Interchange','The Lab','Streets of Tarkov','Reserve']){
     if(obj.en.includes(map))assert.ok(obj.text.includes(map),obj.en)
    }
   }
  }
  const [tr]=goalsFor([localTask(original)],'groundzero',{})
  setLanguage('en')
  const [en]=goalsFor([localTask(original)],'groundzero',{})
  assert.equal(en.id,tr.id)
  assert.deepEqual(en.points,tr.points)
  assert.notEqual(en.text,tr.text)
  assert.equal(en.title,original.name)
  assert.equal(tr.title,original.name)
  assert.ok(!goalsFor([localTask(original)],'groundzero',{[tr.id]:true}).some(g=>g.id===tr.id))
 }
 assert.equal(armorStats({plate:true,level:5})[0][0],'Plate class')
 assert.match(requirement({objectives:[{type:'shoot',bring:['a','b']}],req:[]},'a'),/weapon option/)
 setLanguage('tr')
})
