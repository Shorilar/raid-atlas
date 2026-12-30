const fs=require('node:fs')
module.exports=async(w,app,mini,startRaid,toggle,tip,readItem,focusTest,exitList)=>{
 const save=(s)=>fs.appendFileSync('cache/smoke.txt',s+'\n')
 fs.writeFileSync('cache/smoke.txt','')
 w.webContents.on('console-message',e=>{if(!e.message?.includes('ERR_'))save(e.message)})
 tip.webContents.on('console-message',e=>{if(e.level==='error')save(e.message)})
 const wait=n=>new Promise(r=>setTimeout(r,n)),run=s=>w.webContents.executeJavaScript(s)
 const click=sel=>run(`document.querySelector('${sel}').click()`)
 const snap=async name=>{await wait(650);fs.writeFileSync('cache/'+name+'.png',(await w.webContents.capturePage()).toPNG());save(name+' '+await run('document.body.innerText.slice(0,260)'))}
 try{
  await new Promise(r=>w.webContents.once('did-finish-load',r))
  for(let i=0;i<80&&!await run('document.body.dataset.ready');i++)await wait(150)
  if(process.argv.includes('--quality')){
   const shots=await run(`(async()=>{
    const {render3D,resetScene}=await import('./scene.js')
    const shots={}
    const maps=${JSON.stringify(process.argv.includes('--all-maps')?Object.keys(require('./atlas.cjs').maps):['customs','woods'])}
    for(const map of maps){
     const state={drawing:{map},cfg:{three:true},land:await window.atlas.call('geo',map,'terrain',[null])}
     const frame=async(name,center,zoom,mini=false,angle=0,pitch=.81)=>{
      const canvas=document.createElement('canvas')
      canvas.width=mini?544:1152;canvas.height=mini?544:672
      const ctx=canvas.getContext('2d')
      if(mini)ctx.scale(2,2)
      const draw=()=>{
       ctx.fillStyle='#10191d';ctx.fillRect(0,0,canvas.width,canvas.height)
       render3D(ctx,state,center,zoom,pitch,draw,mini,{c:Math.cos(angle),s:Math.sin(angle)})
      }
      draw()
      for(let i=0;i<240&&(!state.drawing.loaded||state.drawing.pending);i++)await new Promise(r=>setTimeout(r,50))
      if(!state.cfg.three||!state.drawing.loaded||state.drawing.pending||!state.drawing.environment)throw Error(map+' 3D failed')
      if(canvas.toDataURL().length<20000)throw Error(map+' empty render')
      shots[name]=canvas.toDataURL().split(',')[1]
     }
     if(map==='customs'){
      await frame('customs',{x:-107,y:2,z:0},7)
      await frame('site',{x:-166,y:2,z:-13},7,false,Math.PI-.33,1.01)
      await frame('tanks',{x:-138,y:1,z:-4},25)
      await frame('mini',{x:-107,y:2,z:0},1.65,true)
     }else if(map==='woods'){
      await frame('woods',{x:40,y:10,z:-255},3.5)
      await frame('overview',{x:50,y:5,z:-260},.72)
     }else{
      const d=state.land
      const ys=Array.from(d.y).filter(y=>y>-999).sort((a,b)=>a-b)
      await frame(map,{x:d.cx,y:ys[ys.length>>1],z:d.cz},Math.min(1050/d.width,820/d.depth))
     }
     resetScene()
    }
    return shots
   })()`)
   for(const [name,data] of Object.entries(shots))fs.writeFileSync('cache/quality-'+name+'.png',Buffer.from(data,'base64'))
   save('Quality OK');app.quit();return
  }
  await snap('setup');await click('[data-c=finish]');await wait(800);await snap('hub')
  await click('[data-c=page][data-v=settings]');await snap('settings')
  await click('.hideoutPanel summary')
  await run(`(()=>{
   const field=document.querySelector('[data-station=Workbench]')
   field.value='l2'
   field.dispatchEvent(new Event('change',{bubbles:true}))
  })()`)
  await snap('hideout')
  if(!await run("window.atlas.call('boot').then(s=>s.cfg.profiles[s.cfg.mode].hide.Workbench===2)"))throw Error('Workbench level not saved')
  const switchLanguage=async lang=>{
   await run(`(()=>{const el=document.querySelector('#language');el.value='${lang}';el.dispatchEvent(new Event('change',{bubbles:true}))})()`)
   for(let i=0;i<40&&!await run("document.querySelector('h1').textContent==='"+(lang==='en'?'Settings':'Ayarlar')+"'");i++)await wait(50)
   if(!await run(`window.atlas.call('boot').then(s=>document.documentElement.lang==='${lang}'&&s.cfg.language==='${lang}'&&s.cfg.profiles[s.cfg.mode].hide.Workbench===2)`))throw Error('Language persistence')
  }
  await switchLanguage('en')
  await snap('settings-en')
  if(!await run("document.body.innerText.includes('Key bindings')&&document.querySelector('[data-station=Workbench]').value==='l2'"))throw Error('English settings')
  for(const [page,label] of [['home','Dashboard'],['quests','Quests'],['items','Item guide'],['map','NAVIGATION']]){
   await click('[data-c=page][data-v='+page+']')
   await snap(page+'-en')
   if(!await run(`document.querySelector('main').innerText.includes('${label}')`))throw Error(page+' English')
  }
  await click('[data-c=page][data-v=settings]')
  await switchLanguage('tr')
  await click('[data-c=page][data-v=quests]')
  await snap('quests-tr')
  await click('[data-c=page][data-v=items]')
  await run(`(()=>{const q=document.querySelector('#search');q.value='Bolts';q.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await snap('items-tr')
  if(!await run("document.querySelector('main').innerText.includes('Bolts')&&!document.querySelector('main').innerText.includes('Cıvatalar')"))throw Error('Item names changed')
  await click('[data-c=page][data-v=settings]')
  save('English navigation and Turkish restore OK')
  if(await run("!!document.querySelector('[data-set=track],[data-range^=ghost]') || document.body.innerText.includes('Ghost')"))throw Error('Retired tracking controls are visible')
  await click('[data-c=bind][data-v=world]')
  await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'F8',code:'F8',ctrlKey:true,shiftKey:true,bubbles:true}))")
  await wait(200)
  if(!await run("window.atlas.call('boot').then(s=>s.cfg.keys.world==='Ctrl+Shift+F8')"))throw Error('Key binding failed')
  await click('[data-c=defaults]')
  await click('[data-c=action][data-v=move]')
  await wait(200);mini.setPosition(130,150)
  await mini.webContents.executeJavaScript("document.querySelector('button').click()")
  await wait(200)
  if(!await run("window.atlas.call('boot').then(s=>s.cfg.miniAt?.x===130)"))throw Error('position failed')
  await click('[data-c=corner][data-v="3"]')
  let other
  if(focusTest){
   const {BrowserWindow}=require('electron')
   other=new BrowserWindow({title:'EscapeFromTarkov · Raid Atlas input test',width:360,height:120,show:false})
   await other.loadURL('data:text/html,<title>EscapeFromTarkov - Raid Atlas input test</title><body style="background:%23101619;color:white">Raid Atlas - Odak testi</body>')
   other.show();other.focus();await wait(150)
   if(!other.isFocused())throw Error('Test window did not get focus')
  }
  await toggle();await wait(250)
  if(!await run("!!document.querySelector('#world')"))throw Error('Map toggle failed')
  if(focusTest){
   if(!w.isFocused()||!await run('document.hasFocus()'))throw Error('Map not focused')
   const xy=await run("(()=>{const b=document.querySelector('#world').getBoundingClientRect();return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()")
   for(const button of ['left','right']){
    for(const type of ['mouseDown','mouseUp'])w.webContents.sendInputEvent({type,button,clickCount:1,...xy})
    await wait(130)
    const n=await run("window.atlas.call('boot').then(s=>s.cfg.marks[s.cfg.map]?.length)")
    if(n!==(button==='left'?1:0))throw Error('Marker '+button+' failed '+n)
   }
  }
  await toggle();await wait(150)
  if(focusTest){
   if(!other.isFocused())throw Error('Return focus failed, minimized='+w.isMinimized()+' title='+other.getTitle()+' mapFocus='+w.isFocused())
   await toggle();await wait(200)
   if(!w.isFocused()||!await run("!!document.querySelector('#world')"))throw Error('Reopen failed')
   w.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'})
   w.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'})
   await wait(450)
   if(!other.isFocused()||!w.isMinimized())throw Error('Escape return failed')
   other.destroy();w.hide()
   save('Foreground, marker add/remove, reopen and Escape return focus OK')
  }
  if(!await run("!!document.querySelector('[data-c=defaults]')"))throw Error('Return failed')
  save('Position / binding / toggle OK')
  if(!await run("document.querySelector('[data-set=ocr]').checked"))await click('[data-set=ocr]')
  const mode=await run("window.atlas.call('boot').then(s=>s.cfg.mode)")
  const cards=require('./data/'+mode+'.json').items
  await switchLanguage('en')
  if(process.argv.includes('--gallery')){
   const capture=async(name,rect)=>{
    // Flush the previous frame of the hidden test window.
    await w.webContents.capturePage()
    await wait(250)
    const image=await w.webContents.capturePage(rect)
    fs.writeFileSync('cache/gallery-'+name+'.png',image.toPNG())
   }
   await click('[data-c=page][data-v=home]')
   await wait(900)
   for(const [name,index] of [['progress',1],['promo',3]]){
    const bounds=await run(`(()=>{const {x,y,width,height}=document.querySelectorAll('.dash>.card')[${index}].getBoundingClientRect();return {x:Math.floor(x),y:Math.floor(y),width:Math.ceil(width),height:Math.ceil(height)}})()`)
    await capture(name,bounds)
   }
   for(const [name,short] of [['ammo','M855A1'],['carrier','Osprey MK4A (P)'],['plate','SAPI III+'],['key','Dorm 220'],['bolts','Bolts']]){
    const item=cards.find(i=>i.short===short)
    readItem('item '+item.id+' 259 604 371 643 251 647',mode)
    await wait(650)
    const card=await tip.webContents.executeJavaScript('document.body.innerText')
    if(!card.includes(item.name)||name==='key'&&!card.includes('Chemical'))throw Error('Incomplete gallery card '+card)
    fs.writeFileSync('cache/gallery-'+name+'.png',(await tip.webContents.capturePage()).toPNG())
    readItem('hide',mode)
   }
   await click('[data-c=page][data-v=map]')
   await wait(1900)
   const rect=await run(`(()=>{
    const c=document.querySelector('#world'),hit=c.hits.find(h=>h.goal?.title==='Chumming')
    c.onpointermove({offsetX:hit.x,offsetY:hit.y})
    const tip=document.querySelector('#goalTip')
    if(tip.hidden)throw Error('Missing tooltip')
    const box=tip.getBoundingClientRect(),world=c.getBoundingClientRect()
    return {x:Math.round(Math.max(world.left,Math.min(world.right-550,box.x+box.width/2-275))),y:Math.round(Math.min(world.bottom-330,box.y-180)),width:550,height:330}
   })()`)
   await wait(100)
   await capture('goal',rect)
   await run(`(()=>{const s=document.querySelector('#map');s.value='woods';s.dispatchEvent(new Event('change',{bubbles:true}))})()`)
   await wait(1000)
   await click('[data-c=dim][data-v="3D"]')
   await wait(2700)
   const bounds=await run(`(()=>{
    const c=document.querySelector('#world')
    const buttons=[...document.querySelectorAll('.transit')]
    if(!buttons.some(b=>b.innerText.includes('Transit to Factory'))||!c.hits.some(h=>h.title==='Transit to Factory'))throw Error('Missing Woods transit')
    const {x,y,width,height}=c.getBoundingClientRect()
    return {x:Math.round(x),y:Math.round(y),width:Math.floor(width),height:Math.floor(height)}
   })()`)
   await capture('woods',bounds)
   for(const [label,x,y,z,zoom] of [['usec',-327,21,-481,1.25],['west',-535,10,-175,.48],['power',-525,-4,-61,1.15],['depot',610,8,140,.55]]){
    await run(`(async()=>{const chart=await import('./chart.js')
     chart.focus({x:${x},y:${y},z:${z}})
     document.querySelector('#world').zoom(${zoom})
    })()`)
    await wait(1100)
    await capture('mines-'+label,bounds)
   }
   await click('[data-c=showTransit][data-v="0"]')
   await wait(500)
   if(!await run("document.querySelector('#world').hits.some(h=>h.title==='Transit to Factory'&&Math.abs(h.x-document.querySelector('#world').clientWidth/2)<2)"))throw Error('Transit focus')
   if(process.argv.includes('--hazards')){
    for(const [map,label,x,y,z,zoom] of [
     ['customs','rail',-175,5,-260,.75],['customs','boat',-38,0,165,.65],
     ['interchange','river',-570,27,73,.6],['reserve','exit',-80,-10,-265,.4],
     ['streets','klimov',240,5,42,.75],['groundzero','mira',-212,18,-38,.8]
    ]){
     await run(`(()=>{const s=document.querySelector('#map');s.value='${map}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`)
     await wait(2300)
     await run(`(async()=>{const chart=await import('./chart.js')
      chart.focus({x:${x},y:${y},z:${z}})
      document.querySelector('#world').zoom(${zoom})
     })()`)
     await wait(1400)
     await capture('mines-'+label,bounds)
    }
   }
   save('Gallery OK');app.quit();return
  }
  const bolt=cards.find(i=>i.short==='Bolts')
  readItem('item '+bolt.id+' 259 604 371 643 251 647',mode)
  await wait(500)
  const english=await tip.webContents.executeJavaScript('document.body.innerText')
  if(!['TRADER','HIDEOUT','Bolts','24h avg.'].every(label=>english.includes(label)))throw Error('English item card '+english)
  fs.writeFileSync('cache/price-en.png',(await tip.webContents.capturePage()).toPNG())
  readItem('hide',mode)
  await switchLanguage('tr')
  for(const [name,short] of [['bolts','Bolts'],['carrier','Osprey MK4A (P)'],['plate','SAPI III+'],['key','ZB-1013'],['ammo','M855A1'],['afak','AFAK'],['g28','G28'],['water',cards.find(i=>i.name==='Aquamari water bottle with filter').short],['rebel','RedRebel'],['marker',cards.find(i=>i.name==='MS2000 Marker').short]]){
   const item=cards.find(i=>i.short===short&&(short!=='G28'||i.name.endsWith('marksman rifle')))
   readItem('item '+item.id+' 259 604 371 643 251 647',mode)
   let contents=''
   for(let i=0;i<40&&!contents.includes(item.name);i++){
    await wait(50)
    contents=await tip.webContents.executeJavaScript("document.body.innerText")
   }
   await wait(100)
   if(name==='bolts'){
    const count=await tip.webContents.executeJavaScript("document.querySelectorAll('.hideLine').length")
    if(contents.includes('Workbench')||!contents.includes('Water Collector')||count!==item.hide.filter(([h])=>h!=='Workbench').length)throw Error('Hideout rows '+contents)
   }
   if(item.armor&&!await tip.webContents.executeJavaScript(`document.querySelector('.armor strong')?.innerText==='${item.armor.level}'`))throw Error('Armor class missing '+contents)
   if(/Key Partner|Building Foundations/.test(contents))throw Error('Generic sale on card')
   if(!contents.includes(item.name)||item.ammo&&!contents.includes('Penetration'))throw Error(name+' card missing '+contents)
   if(await tip.webContents.executeJavaScript("document.querySelector('article').getBoundingClientRect().height>innerHeight+1"))throw Error('Card overflow '+name)
   await tip.webContents.capturePage();await wait(120)
   fs.writeFileSync('cache/price-'+name+'.png',(await tip.webContents.capturePage()).toPNG())
   save(name+' '+JSON.stringify(tip.getBounds())+' '+contents.slice(0,75))
   readItem('hide',mode)
  }
  await click('[data-c=page][data-v=map]');await snap('map')
  const hovered=await run(`(()=>{
   const c=document.querySelector('#world'),tip=document.querySelector('#goalTip')
   const hit=c.hits.find(h=>h.goal)
   if(!hit)return false
   c.onpointermove({offsetX:hit.x,offsetY:hit.y})
   if(tip.hidden||!tip.innerText.includes(hit.goal.text))throw Error('Missing objective on hover')
   return true
  })()`)
  if(hovered){
   await snap('quest-hover')
   if(!await run("document.querySelector('#world').onpointerleave();document.querySelector('#goalTip').hidden"))throw Error('Hover did not clear')
  }
  await run("let f=document.querySelector('#spawn');f.selectedIndex=1;f.dispatchEvent(new Event('change',{bubbles:true}))")
  await wait(1700);await snap('spawn')
  async function snapMini(k){
   await mini.webContents.capturePage();await wait(500);fs.writeFileSync('cache/'+k+'.png',(await mini.webContents.capturePage()).toPNG())
  }
  await snapMini('mini')
  await click('[data-v=zoomIn]');await click('[data-v=zoomIn]');await snapMini('zoomed')
  await click('[data-c=dim]:nth-child(3)');await wait(3500);await snap('three');await snapMini('mini3d')
  await click('[data-c=trees]')
  if(await run("document.querySelector('[data-c=trees]').classList.contains('on')"))throw Error('Trees toggle')
  await click('[data-c=trees]')
  const choose=async(id,value)=>run(`(()=>{const t=document.querySelector('#${id}');t.value='${value}';t.dispatchEvent(new Event('change',{bubbles:true}))})()`)
  await choose('room',await run("Array.from(document.querySelector('#room').options).find(o=>o.text==='3-story dorms').value"))
  await wait(1800);await snap('room3d')
  await choose('roomFloor','l1');await snap('roomSecond')
  await choose('room','')
  const polikhim='[data-c=seeGoal][data-v="66ab97a5c74ce045d6c32578"]'
  if(await run(`!!document.querySelector('${polikhim}')`)){
   await click(polikhim);await wait(1200);await snap('polikhim')
   await run(`(()=>{
    const c=document.querySelector('#world'),tip=document.querySelector('#goalTip')
    const targets=c.hits.filter(h=>h.goal?.id==='66ab97a5c74ce045d6c32578')
    for(const hit of targets){
     const points=[[hit.x,hit.y]]
     if(hit.label)points.push([hit.label.tx,hit.label.ty])
     for(const [offsetX,offsetY] of points){
      c.onpointermove({offsetX,offsetY})
      if(tip.hidden||!tip.innerText.includes(hit.goal.text))throw Error('Missing description on quest point or label')
     }
    }
    c.onpointerleave()
   })()`)
   await click('[data-c=fit]')
  }
  await wait(1100)
  save(await run("document.querySelector('.side').innerText.slice(0,390)"))
  save(await run("window.atlas.call('boot').then(s=>'F12 '+s.hotkey+' backup '+s.backup)"))
  await click('[data-c=dim]:nth-child(2)')
  const dir=startRaid()
  await wait(1500)
  const shot='2026-12-25[16-54]_180.50, 4.32, 167.4_0, 0, 0, 1_13.39 (0).png'
  const file=require('node:path').join(dir,shot)
  const check=async()=>mini.webContents.executeJavaScript("document.querySelector('small')?.innerText||''")
  if(!(await check()).includes('ekran görüntüsü al'))throw Error('Missing raid overview before first shot')
  await snapMini('waiting')
  for(const enabled of [false,true]){
   w.webContents.send('event','action','mini')
   await wait(200)
   if(await run("window.atlas.call('boot').then(s=>s.cfg.mini)")!==enabled)throw Error('Minimap shortcut')
  }
  save('Raid overview + minimap toggle OK')
  const baseline=await check(),now=Date.now()
  fs.writeFileSync(file,'')
  for(let i=0;i<100&&await check()===baseline;i++)await wait(15)
  save('Shot '+(Date.now()-now)+'ms · '+await check())
  if(!(await check()).includes('2. kat'))throw Error('Screenshot floor not updated')
  const measured=await check()
  if(!/^Ölçüm \d{2}:\d{2}:\d{2}/.test(measured))throw Error('Missing measurement time '+measured)
  await snapMini('dorms')
  exitList(['Crossroads','ZB-1011'])
  await wait(450)
  if(!await run("document.querySelectorAll('.exitRow').length===2 && document.querySelector('.raidExits').innerText.includes('Crossroads') && !document.querySelector('[data-v=plan]')"))throw Error('Exit list')
  if(!await run("['Crossroads','ZB-1011'].every(name=>document.querySelector('#world').hits.some(h=>h.title.startsWith(name)))"))throw Error('Missing exit labels on upper floors')
  const hint=()=>mini.webContents.executeJavaScript("document.querySelector('b').textContent")
  if(/Crossroads|ZB-1011/.test(await hint()))throw Error('Distant exit in minimap footer')
  await snap('indoor')
  await click('[data-c=route]')
  await run("for(const offsetX of [40,95]){const c=document.querySelector('#world'); c.onpointerup({offsetX:c.width/2+offsetX,offsetY:c.height/2,button:0})}")
  await wait(600)
  if(!await run("document.querySelector('.side').innerText.includes('Rota · 2 işaret · ≈')"))throw Error('No waypoint route')
  await snap('route')
  await click('[data-c=nextPin]')
  await click('[data-c=undo]')
  if(await check()!==measured)throw Error('Measurement changed between screenshots')
  const next=require('node:path').join(dir,shot.replace('4.32','7.40'))
  fs.writeFileSync(next,'')
  for(let i=0;i<100&&!(await check()).includes('3. kat');i++)await wait(20)
  if(!(await check()).includes('3. kat'))throw Error('Second shot did not update floor '+await check())
  fs.unlinkSync(next)
  save('Active exits + timestamp + floor update OK')
  const nearFile=require('node:path').join(dir,shot.replace('180.50, 4.32, 167.4','-310.33, 2.19, -86.39'))
  fs.writeFileSync(nearFile,'')
  for(let i=0;i<80&&!(await hint()).includes('Crossroads');i++)await wait(30)
  if(!(await hint()).includes('26 m · Crossroads'))throw Error('Nearby exit missing '+await hint())
  await snapMini('near-exit')
  fs.unlinkSync(nearFile)
  save('Near and distant exit display OK')
  fs.unlinkSync(file);fs.rmdirSync(dir)
  for(const key of ['reserve','labs','factory','groundzero','interchange','lighthouse','woods','shoreline','streets','terminal']){
   await run(`document.querySelector('#map').value='${key}';document.querySelector('#map').dispatchEvent(new Event('change',{bubbles:true}))`)
   for(let i=0;i<60&&!await run("!!document.querySelector('#floor option[value=base]')");i++)await wait(100)
   if(!await run("!!document.querySelector('#floor option[value=base]')"))throw Error(key+' failed')
   save(key+' SVG OK')
  }
  await click('[data-c=dim]:nth-child(3)');await wait(200)
  save(await run("document.querySelector('#toast').textContent"))
  const woods=startRaid('woods')
  const woodShot=require('node:path').join(woods,'2026-12-29[15-08]_436.88, -18.58, 360.93_-0.00737, 0.83539, -0.01120, -0.54949_12.98 (0).png')
  fs.writeFileSync(woodShot,'')
  for(let i=0;i<100&&!/^Ölçüm .*Woods/.test(await check());i++)await wait(60)
  if(!/^Ölçüm .*Woods/.test(await check()))throw Error('Woods shot during map load '+await check())
  await click('[data-c=dim]:nth-child(3)')
  await wait(1800);await snapMini('woods-measured')
  const exits=['Factory Gate','Bridge V-Ex','Outskirts','Power Line Passage (Flare)']
  exitList(exits.slice(0,1));exitList(exits.slice(1));exitList(['Factory Gate']);exitList([])
  const allVisible=()=>run(`document.querySelectorAll('.exitRow').length===4&&${JSON.stringify(exits)}.every(name=>document.querySelector('#world').hits.some(h=>h.title.startsWith(name)))`)
  for(let i=0;i<50&&!await allVisible();i++)await wait(100)
  if(!await allVisible()){
   await snap('woods-exits-failed')
   throw Error('Lost an active Woods exit '+await run(`JSON.stringify([[...document.querySelectorAll('.exitRow')].map(b=>b.innerText),document.querySelector('#world').hits.map(h=>h.title).filter(t=>${JSON.stringify(exits)}.some(e=>t.startsWith(e)))])`))
  }
  const range=async(k,v)=>run(`(()=>{const t=document.querySelector('[data-range="${k}"]');t.value=${v};t.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await range('radius',20);await range('opacity',.5)
  const close=woodShot.replace('436.88, -18.58, 360.93','-69.87, 26.01, -428.06')
  fs.writeFileSync(close,'')
  await wait(900);await snapMini('woods-close')
  if(!await mini.webContents.executeJavaScript("document.querySelector('.marks').naturalWidth===528 && getComputedStyle(document.querySelector('.terrain')).opacity==='0.5'"))throw Error('Minimap overlays')
  if((await hint()).includes('Factory Gate'))throw Error('Factory Gate beyond 40 m')
  await range('radius',80);await range('opacity',1)
  await wait(1000);await snapMini('woods-goal');await snap('woods-exits')
  fs.unlinkSync(close)
  save('Woods four active exits + high resolution overlay OK')
  const camp=woodShot.replace('436.88, -18.58, 360.93','286.9, 22.9, -486.0')
  fs.writeFileSync(camp,'')
  await wait(450);await snapMini('woods-label3d')
  await click('[data-c=dim]:nth-child(2)')
  await wait(450);await snapMini('woods-label')
  fs.unlinkSync(camp)
  fs.unlinkSync(woodShot);fs.rmdirSync(woods)
  save('Woods screenshot during map load OK')
  save('OK')
 }catch(e){save(e.stack);process.exitCode=1}
 app.quit()
}

// Public screenshots must not expose local sessions, installation paths or progress.
module.exports.gallery=(sample,tasks)=>{
 const names=['Chumming','Chemical - Part 1','Background Check','Delivery From the Past','Pharmacist','The Extortionist','Golden Swag']
 sample.folder='Demo';sample.mode='pve';sample.seen=['pve'];sample.total=3
 for(const t of tasks.filter(t=>names.includes(t.name)))sample.profiles.pve[t.id]={state:'active',time:1}
 for(const t of tasks.filter(t=>!names.includes(t.name)).slice(0,42))sample.profiles.pve[t.id]={state:'done',time:1}
 return sample
}
