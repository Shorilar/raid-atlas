import {msg} from './i18n.mjs'
export function hideoutLevels(stations,records){
 const levels={}
 for(const s of stations||[]){
  const event=[records[s.type],records[s.id]].filter(Boolean).sort((a,b)=>b.time-a.time)[0]
  if(event&&event.level>=0&&event.level<=s.max)levels[s.name]=event.level
 }
 return levels
}

export function remainingUpgrades(item,levels,manual){
 return item.hide.filter(([name,level])=>level>Math.max(levels[name]||0,manual[name]||0))
}

export function armorStats(armor){
 if(!armor)return []
 if(armor.plate)return [['Plate class',armor.level]]
 if(!armor.carrier)return [['Armor class',armor.level]]
 return [['Default armor class',armor.level],['Soft armor',armor.soft.join(' / ')||msg('Yok')]]
}

// A find/hand-in pair refers to the same items. A weapon, key or sale option
// can satisfy an objective without consuming its count in copies of this item.
export function requirement(q,id,done={}){
 const matches=q.objectives.filter(o=>o.items?.includes(id)||o.bring.includes(id))
 const key=q.req.some(r=>r.keys.includes(id))
 const remaining=matches.filter(o=>!done[o.id]&&!(o.type==='sellItem'&&o.items?.length>1))
 if(!remaining.length&&!key)return matches.length?null:''
 const totals={},notes=new Set()
 let any=false
 for(const o of remaining){
  const pool=o.items?.length||o.bring.length
  if(o.type==='shoot'){notes.add(pool>1?msg('silah seçeneği'):msg('silah'));continue}
  if(pool>1)any=true
  if(o.optional)notes.add(msg('isteğe bağlı'))
  totals[o.type]=(totals[o.type]||0)+o.count
 }
 if(key)notes.add(msg('anahtar'))
 const consume=['giveItem','plantItem','mark','useItem'].reduce((s,k)=>s+(totals[k]||0),0)
 const n=Math.max(consume,totals.findItem||0)
 if(any)notes.add(msg('alternatif'))
 return '('+(n||1)+')'+(notes.size?' · '+[...notes].join(', '):'')
}

export function goalsFor(tasks,map,done){
 return tasks.flatMap(t=>t.objectives.filter(o=>!o.optional&&!done[o.id]).map(o=>({
  quest:t.id,id:o.id,title:t.name,text:o.text,name:t.name+' · '+o.text,count:o.count,points:o.points.filter(p=>p.map===map)
 }))).filter(o=>o.points.length)
}

export function targetPoints(goal,visible){
 return goal.points.filter(visible).map((p,i)=>({p,primary:i===0}))
}
