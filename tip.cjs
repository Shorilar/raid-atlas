// All placement after the OCR boundary is in Electron display-independent pixels.
function parseItem(line,convert){
 const m=/^item ([a-f0-9]{24}) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+)$/.exec(line)
 if(!m)return
 const [x,y,r,b,px,py]=m.slice(2).map(Number)
 if(r<=x||b<=y)return
 return {id:m[1],start:convert({x,y}),end:convert({x:r-1,y:b-1}),cursor:convert({x:px,y:py})}
}
function placeTip({start:s,end:e,cursor:p},area,width,height){
 const gap=7,clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
 const x=clamp(s.x,area.x,area.x+area.width-width)
 const choices=[[x,e.y+gap],[x,s.y-height-gap],[e.x+gap,s.y],[s.x-width-gap,s.y]]
 let best=Infinity,result
 for(const [cx,cy] of choices){
  const x=clamp(cx,area.x,area.x+area.width-width),y=clamp(cy,area.y,area.y+area.height-height)
  const overlaps=x<e.x&&x+width>s.x&&y<e.y&&y+height>s.y
  const cursor=x<p.x+14&&x+width>p.x-8&&y<p.y+20&&y+height>p.y-8
  const cost=Number(overlaps)*10000+Number(cursor)*5000+Math.hypot(cx-x,cy-y)
  if(cost<best){best=cost;result={x,y,width,height}}
 }
 return result
}
module.exports={parseItem,placeTip}
