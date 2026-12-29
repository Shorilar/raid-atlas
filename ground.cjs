// Terrain tile heights for the overview. Coarse grid plus residuals on marked cells.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib')
module.exports=function ground(map){
 const root=path.join(__dirname,'data',map,'model')
 if(!fs.existsSync(path.join(root,'tiles.json')))return []
 const tiles=JSON.parse(fs.readFileSync(path.join(root,'tiles.json')))
 const buf=zlib.gunzipSync(fs.readFileSync(path.join(root,'heights.bin')))
 let at=8+buf.readUInt32LE(4)
 const descriptors=JSON.parse(buf.toString('utf8',8,at)).t
 function next(length){
  const part=buf.subarray(at,at+length)
  at+=Math.ceil(length/4)*4
  return part
 }
 const out=[]
 for(const [idx,h] of descriptors.entries()){
  const {x0,z0,y0,n,size,hmax,tex}=tiles[idx]
  const g=h.cn,raw=new Uint16Array(g*g)
  const hi=next(raw.length),lo=next(raw.length)
  for(let i=0;i<raw.length;i++){
   const previous=i%g?raw[i-1]:i?raw[i-g]:0
   raw[i]=previous+hi[i]*256+lo[i]
  }
  if(!h.r)continue
  const y=new Uint16Array(n*n)
  for(let row=0;row<n;row++){
   const j=Math.min(g-2,row>>4),b=row/16-j
   for(let col=0;col<n;col++){
    const i=Math.min(g-2,col>>4),a=col/16-i,k=j*g+i
    y[row*n+col]=Math.round((raw[k]*(1-a)+raw[k+1]*a)*(1-b)+(raw[k+g]*(1-a)+raw[k+g+1]*a)*b)
   }
  }
  const [x,z,w,d]=h.r,upper=next(h.n),lower=next(h.n)
  let run=0,end=h.runs[0],k=0
  for(let row=0;row<d;row++)for(let col=0;col<w;col++){
   const index=row*w+col
   while(index>=end&&run<h.runs.length-1)end+=h.runs[++run]
   if(!(run&1))continue
   const p=(z+row)*n+x+col
   const a=col?y[p-1]:row?y[p-n]:h.s,b=row?y[p-n]:a,c=col&&row?y[p-n-1]:b
   const prediction=Math.max(Math.min(a,b),Math.min(Math.max(a,b),a+b-c))
   const delta=upper[k]*256+lower[k++]
   y[p]=prediction+((delta>>>1)^-(delta&1))
  }
  if(k!==h.n)throw Error('Arazi yükseklikleri eksik')
  const count=n-1,heights=new Float32Array(y.length)
  for(let i=0;i<y.length;i++)heights[i]=y0+y[y.length-1-i]*hmax/65535
  out.push({x0,z0,size,count,heights,tex})
 }
 return out
}
