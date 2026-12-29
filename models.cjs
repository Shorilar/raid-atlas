const fs=require('node:fs'),{source,maps}=require('./atlas.cjs')
async function fetchData(url){
 for(let i=0;i<3;i++)try{
  const r=await fetch(url,{signal:AbortSignal.timeout(45000)})
  if(!r.ok)throw Error(r.status+' '+url)
  return Buffer.from(await r.arrayBuffer())
 }catch(e){if(i===2)throw e}
}
async function download(k){
 if(!Object.hasOwn(maps,k))throw Error('Harita tanınamadı')
 const path='data/'+k+'/model/'
 fs.mkdirSync(path,{recursive:true})
 const html=(await fetchData(source(k))).toString()
 const pack=JSON.parse(html.match(/P:(\{.+?\}),data:/)[1])
 const {far,parts}=pack.levels['0.30']
 const base=source(k)+(pack.format==='map-shapes-2'?'shapes/':'pack/')
 if(!['map-shapes-2','eft-pack-2'].includes(pack.format)||far.length!==parts.length)throw Error('Paket biçimi tanınamadı')
 const tasks=[...far,...parts]
 let replaced=0
 async function next(){
 while(tasks.length){
  let [name,size]=tasks.shift()
  if(!/^[fgn][\w.-]+\.bin$/.test(name))throw Error(name)
  const existing=fs.existsSync(path+name)&&fs.statSync(path+name).size===size
  if(existing&&!process.argv.includes('--verify'))continue
  const b=await fetchData(base+name)
  if(b.length!==size)throw Error('Dosya eksik '+name)
  if(existing&&fs.readFileSync(path+name).equals(b))continue
  fs.writeFileSync(path+name+'.part',b)
  fs.renameSync(path+name+'.part',path+name)
  replaced++
 }}
 await Promise.all([next(),next(),next()])
 const manifest=far.map(([name,size],i)=>({far:name,size,near:parts[i][0],nearSize:parts[i][1]}))
 for(const {near,far} of manifest)await require('./model.cjs').decode({near:path+near,far:path+far})
 fs.writeFileSync(path+'high.json.part',JSON.stringify(manifest))
 fs.renameSync(path+'high.json.part',path+'high.json')
 console.log(k,'0.30',far.length+parts.length,'updated',replaced)
 const tileData=html.match(/data:(\{"tiles":.+?\}),F:/)
 const {tiles=[],water=[],waterShapes=[]}=tileData?JSON.parse(tileData[1]):{}
 const [forest,outline,area]=await Promise.all(['trees.json','outline.png','area.png'].map(f=>fetchData(source(k)+'look/'+f)))
 const {trees,edge,grass,flat}=JSON.parse(forest)
 const frame=html.match(/const MX0=-\((-?\d+)\),MZ0=-\((-?\d+)\)/)
 if(!frame||!Array.isArray(trees)||[outline,area].some(b=>b.toString('ascii',1,4)!=='PNG'))throw Error('Çevre verisi geçersiz')
 const x0=-Number(frame[1]),z0=-Number(frame[2]),w=area.readUInt32BE(16),h=area.readUInt32BE(20)
 fs.writeFileSync(path+'outline.png',outline)
 fs.writeFileSync(path+'area.png',area)
 fs.writeFileSync(path+'environment.json',JSON.stringify({x0,z0,w,h,trees,edge,grass,flat,water,waterShapes}))
 console.log(k,'vegetation',trees.length,'water',water.length+waterShapes.length)
 if(!tiles.length||!pack.terrain)return
 for(const t of tiles){
  if(!/^(?:look\/)?[\w.-]+\.jpg$/.test(t.tex))throw Error('Doku dosyası tanınamadı')
  const url=source(k)+t.tex
  t.tex=t.tex.replace('look/','')
  const image=await fetchData(url)
  if(image[0]!==255||image[1]!==216)throw Error('Geçersiz arazi dokusu')
  fs.writeFileSync(path+t.tex,image)
 }
 const [name,size]=pack.terrain
 if(!/^(?:t|ground)\.[\w]+\.bin$/.test(name))throw Error('Arazi verisi tanınamadı')
 const height=await fetchData(base+name)
 if(height.length!==size)throw Error('Eksik yükseklik verisi')
 fs.writeFileSync(path+'heights.bin',height)
 fs.writeFileSync(path+'tiles.json',JSON.stringify(tiles))
 console.log(k,'terrain',tiles.length)
}
const keys=process.argv.slice(2).filter(k=>k!=='--verify')
;(async()=>{for(const k of keys.length?keys:Object.keys(maps))await download(k).catch(e=>{console.error(k,e.message);process.exitCode=1})})()
