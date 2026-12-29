// Subdivide in world space so a long boundary follows slopes as the camera turns.
function elevation(p,tiles,land){
 for(const {x0,z0,count,size,heights} of tiles){
  const u=(p.x+x0+size)*count/size,v=(z0+size-p.z)*count/size
  if(u<0||v<0||u>count||v>count)continue
  const col=Math.min(count-1,Math.floor(u)),row=Math.min(count-1,Math.floor(v))
  const i=row*(count+1)+col,tx=u-col,tz=v-row
  const lerp=j=>heights[j]*(1-tx)+heights[j+1]*tx
  return lerp(i)*(1-tz)+lerp(i+count+1)*tz
 }
 const i=Math.floor((p.x-land.x0)/land.step),j=Math.floor((p.z-land.z0)/land.step)
 const y=i>=0&&i<land.w&&j>=0&&j<land.t?land.y[j*land.w+i]:null
 return y!=null&&y>-999?y:p.y
}
export function boundaries(fields,tiles,land){
 return fields.map(poly=>{
  const points=[]
  poly.forEach((a,i)=>{
   const b=poly[(i+1)%poly.length]
   const n=Math.min(400,Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/5)))
   for(let j=0;j<n;j++){
    const t=j/n,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t}
    p.y=elevation(p,tiles,land)
    points.push(p)
   }
  })
  return points
 })
}
export function drawMines(ctx,state,xy,w,h){
 const {drawing,land,mines}=state
 if(!mines?.length)return
 const tiles=drawing.tiles
 if(drawing.mineSource!==mines||drawing.mineTiles!==tiles){
  drawing.mineLines=boundaries(mines,tiles||[],land)
  drawing.mineSource=mines;drawing.mineTiles=tiles
 }
 ctx.save()
 ctx.lineJoin='round'
 const area=new Path2D()
 for(const poly of drawing.mineLines){
  const points=poly.map(xy)
  if(points.every(([x])=>x<0)||points.every(([x])=>x>w)||points.every(([,y])=>y<0)||points.every(([,y])=>y>h))continue
  area.moveTo(...points[0])
  for(let i=1;i<points.length;i++)area.lineTo(...points[i])
  area.closePath()
 }
 ctx.fillStyle='rgba(222,30,44,.39)';ctx.fill(area)
 ctx.lineWidth=1.6;ctx.strokeStyle='#ff5961';ctx.stroke(area)
 ctx.clip(area)
 ctx.beginPath()
 for(let i=-h;i<w;i+=10){ctx.moveTo(i,h);ctx.lineTo(i+h,0)}
 ctx.strokeStyle='rgba(255,146,134,.55)';ctx.lineWidth=1.4;ctx.stroke()
 ctx.restore()
}
