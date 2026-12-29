import {msg,setLanguage} from './i18n.mjs'
const a=window.atlas
if(location.search.includes('mini')){
 document.body.innerHTML=`<div class="mini"><section><img class="terrain"><img class="marks"></section><b></b><small></small><button>${msg('Yerleşimi kilitle')}</button></div>`
 const el=document.querySelector('div')
 const img=document.querySelector('.terrain'),marks=document.querySelector('.marks')
 a.on((k,d)=>{
  if(k==='edit')el.classList.toggle('editing',d)
  if(k!=='mini')return
  setLanguage(d.language)
  el.dataset.move=msg('Taşı')
  el.querySelector('button').textContent=msg('Yerleşimi kilitle')
  el.style.setProperty('--opacity',d.opacity)
  img.src=d.img
  if(d.marks)marks.src=d.marks
  marks.hidden=!d.marks
  const hint=document.querySelector('b')
  hint.textContent=d.hint
  hint.style.display=d.hint?'block':'none'
  hint.style.color=d.hintColor||''
  document.querySelector('small').textContent=d.info
 })
 document.querySelector('button').onclick=()=>a.call('lock')
 img.draggable=false
 img.onpointerdown=e=>{img.setPointerCapture(e.pointerId);a.call('grab')}
 img.onpointermove=e=>{if(img.hasPointerCapture(e.pointerId))a.call('drag')}
 img.onlostpointercapture=()=>a.call('release')
 document.addEventListener('wheel',e=>a.call('zoom',e.deltaY<0))
}else{
 function add(parent,tag,cls,text){
  const el=document.createElement(tag)
  el.className=cls
  if(text!=null)el.textContent=text
  parent.append(el)
  return el
 }
 a.on((k,d)=>{
  if(k!=='tip')return
  setLanguage(d.card.language)
  const c=d.card,t=document.createElement('article')
  t.className='price'
  const head=add(t,'header','')
  add(head,'span','mode',c.mode)
  add(head,'strong','',c.name)
  const prices=add(t,'section','quotes')
  const flea=add(prices,'section','flea')
  add(flea,'span','','FLEA')
  add(flea,'strong',c.available?'':'closed',c.flea)
  add(flea,'span','sub',msg('24 sa. ort.')+'  '+c.avg)
  const trader=add(prices,'section','trader')
  add(trader,'span','',msg('TÜCCAR'))
  add(trader,'strong','',c.bid)
  add(trader,'span','sub',(c.trader||msg('Teklif yok'))+(c.rub?' · ≈ '+c.rub:''))
  if(c.net){
   const row=add(t,'section','net')
   add(row,'span','','Net ≈ '+c.net)
   add(row,'span','',msg('Komisyon')+' ≈ '+c.fee)
  }
  if(c.ammo.length){
   const stats=add(t,'section','ballistics')
   for(const [key,val] of c.ammo){
    const cell=add(stats,'section','')
    add(cell,'span','',key)
    add(cell,'strong','',val)
   }
  }
  if(c.armor.length){
   const stats=add(t,'section','armor')
   for(const [label,value] of c.armor){
    const stat=add(stats,'section','')
    add(stat,'span','',label)
    add(stat,'strong','',value)
   }
  }
  if(c.maps){
   const row=add(t,'section','detail maps')
   add(row,'span','',msg('Harita'))
   add(row,'strong','',c.maps)
  }
  if(c.quests.length){
   const group=add(t,'section','quests')
   add(group,'span','label',msg('GÖREVLER')+' · '+c.quests.length)
   const list=add(group,'section','questList')
   for(const q of c.quests){
    const row=add(list,'section','questLine')
    add(row,'span','',q.name+' ')
    add(row,'strong','',q.need)
   }
  }
  if(c.hide.length){
   const group=add(t,'section','hide')
   add(group,'span','label','HIDEOUT · '+c.hide.length)
   const list=add(group,'section','hideList')
   for(const [name,level,count] of c.hide){
    const row=add(list,'section','hideLine')
    add(row,'span','',name)
    add(row,'span','level',msg('Sv.')+' '+level)
    add(row,'strong','','× '+count)
   }
  }
  const footer=add(t,'footer','')
  if(!c.quests.length||!c.hide.length)add(footer,'span','',msg(c.quests.length?'Hideout gereksinimi yok':c.hide.length?'Görev yok':'Görev / Hideout gereksinimi yok'))
  if(c.scan)add(footer,'time','',msg('Tarama')+' '+c.scan)
  if(!footer.childElementCount)footer.remove()
  document.body.replaceChildren(t)
  let width=352
  function measure(){
   t.style.width=width+'px'
   return t.getBoundingClientRect().height
  }
  let height=measure()
  if(height>d.maxHeight){
   t.classList.add('compact')
   height=measure()
   if(height>d.maxHeight){
    width=Math.min(680,d.maxWidth)
    t.classList.add('columns')
    height=measure()
   }
   if(height>d.maxHeight){
    t.style.zoom=d.maxHeight/height*.97
    width=Math.ceil(t.getBoundingClientRect().width)
    height=t.getBoundingClientRect().height
   }
  }
  a.call('tipSize',d.token,height,width)
 })
}
