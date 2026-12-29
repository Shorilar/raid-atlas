const test=require('node:test'),assert=require('node:assert/strict')
const {createRouter}=require('../route.cjs')
function router(rows){
 const nx=rows[0].length,nz=rows.length,off=[0],h=[]
 for(const v of rows.join('')){
  if(v!=='.')h.push(32768+Number(v))
  off.push(h.length)
 }
 return createRouter({nx,nz,cell:1,x0:0,z0:0,off,h,height:i=>h[i]-32768})
}
const p=(x,z,y=0)=>({x:x+.5,z:z+.5,y})
test('Rota işaret sırasını korur ve duvarın çevresinden geçer',()=>{
 const a=p(0,0),b=p(4,0),c=p(4,2)
 const legs=router(['00.00','00.00','00000'])([a,b,c])
 assert.deepEqual(legs.map(l=>l.path.at(-1)),[b,c])
 assert.ok(legs.every(l=>!l.direct))
 assert.ok(legs[0].path.some(q=>q.z===2.5))
})
test('Kat farkı ve kapalı çapraz geçiş için kesik çizgi kullanılır',()=>{
 assert.ok(router(['0.','.0'])([p(0,0),p(1,1)])[0].direct)
 assert.ok(router(['0033'])([p(0,0),p(3,0,3)])[0].direct)
})
test('Customs harita verisi üzerinde yürüyüş rotası bulunur',()=>{
 const n=require('../nav.cjs').load('customs')
 const [leg]=n.route(n.summary.spawns.slice(0,2))
 assert.ok(!leg.direct&&leg.path.length>3)
})
