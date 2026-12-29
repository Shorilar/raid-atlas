import * as T from '../node_modules/three/build/three.module.js'

// Positions use the map's X axis. Three's forward axis is negative Z.
export async function environment(map){
 const data=await window.atlas.call('model',map,-3)
 if(!data)return null
 const load=async name=>{
  const tex=await new T.TextureLoader().loadAsync('../data/'+map+'/model/'+name+'.png')
  tex.flipY=false
  tex.generateMipmaps=false
  tex.minFilter=tex.magFilter=T.LinearFilter
  return tex
 }
 const [outline,area]=await Promise.all([load('outline'),load('area')])
 return {...data,outline,area}
}

// Each silhouette is shared across the entire forest. Use rounded crowns at
// street level, and a smaller index buffer for the overview.
function shape(kind,close){
 const positions=[],normals=[],colors=[],indices=[]
 function part(g,x,y,z,width,height,tint){
  const {position:p,normal:n}=g.attributes,base=positions.length/3
  for(let i=0;i<p.count;i++){
   const u=p.getX(i),v=p.getY(i),w=p.getZ(i)
   const ripple=kind&&tint===1?1+.06*Math.sin(5*u+3*v)*Math.cos(6*w):1
   positions.push(x+u*width*ripple,y+v*height,z+w*width*ripple)
   normals.push(n.getX(i)/width,n.getY(i)/height,n.getZ(i)/width)
   const tone=tint*(.89+.21*v)
   colors.push(tone,tone,tone)
  }
  for(const i of g.index.array)indices.push(base+i)
  g.dispose()
 }
 if(kind<2)part(new T.CylinderGeometry(.06,.105,1,close?8:4),0,.24,0,1,.55,.34)
 if(!kind){
  const layers=close?5:3
  for(let n=0;n<layers;n++){
   const f=n/(layers-1),bottom=.13+.62*f,h=.25+(.22-.13*f)*(1-f)
   const profile=close?[[0,0],[.92,-.045],[1,.02],[.72,.25],[.28,.72],[.01,1]]:[[0,0],[1,0],[.01,1]]
   part(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),close?14:7),0,bottom,0,1-.68*f,h,.8+.2*f)
  }
 }else{
  const ball=(x,y,z,r,h)=>part(new T.SphereGeometry(1,close?10:6,close?8:4),x,y,z,r,h,1)
  if(kind===1)ball(0,.65,0,.85,.36)
  else ball(0,.39,0,.94,.46)
  if(close&&kind!==3)for(let i=0;i<4;i++){
   const a=i*1.57
   ball(.48*Math.sin(a),(kind===1?.55:.34)+.08*Math.cos(a),.48*Math.cos(a),.52,.23)
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,data] of [['position',positions],['normal',normals],['color',colors]])g.setAttribute(name,new T.Float32BufferAttribute(data,3))
 g.setIndex(indices);g.normalizeNormals()
 return g
}
export function forest(trees){
 const group=new T.Group(),groups=new Map(),shapes=new Map()
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.46})
 for(const t of trees){
  if(t[3]<=0||t[4]<=0)continue
  const key=[Math.floor(t[0]/112),Math.floor(t[2]/112),t[5]].join(',')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(t)
 }
 const item=new T.Object3D(),color=new T.Color()
 for(const list of groups.values()){
  const k=list[0][5]
  if(!shapes.has(k))shapes.set(k,[shape(k,false),shape(k,true)])
  const [coarse,fine]=shapes.get(k)
  const mesh=new T.InstancedMesh(coarse,material,list.length)
  list.forEach(([x,y,z,h,r,,hex],i)=>{
   const phase=Math.sin(x*17.81+z*6.91)
   const width=k===0?T.MathUtils.clamp(r,h*.18,h*.26):Math.min(r,h*(k===1?.44:1.3))
   item.position.set(x,y-.08,-z)
   item.rotation.y=phase*Math.PI
   item.scale.set(width,h,width*(1+.09*phase))
   item.updateMatrix()
   mesh.setMatrixAt(i,item.matrix)
   const gold=parseInt(hex.slice(0,2),16)>parseInt(hex.slice(2,4),16)
   color.set(k===0?0x669650:gold?(phase>.1?0xdeaa50:0xccbd56):0x90a54f)
   mesh.setColorAt(i,color.multiplyScalar(1+.22*phase))
  })
  mesh.computeBoundingSphere()
  mesh.boundingSphere.radius+=4
  mesh.coarse=coarse;mesh.fine=fine;mesh.castShadow=mesh.receiveShadow=true
  group.add(mesh)
 }
 return group
}
export function forestDetail(group,center,zoom){
 for(const m of group.children){
  const b=m.boundingSphere
  const close=zoom>2.8&&Math.hypot(b.center.x-center.x,b.center.z+center.z)<b.radius+210
  m.geometry=close?m.fine:m.coarse
 }
}
// Close the cut edge under the heightfield without covering roads or entrances.
export function terrainEdge(env,tiles){
 const points=[],colors=[],indices=[]
 function elevation(x,z){
  for(const t of tiles){
   const u=(x+t.x0+t.size)/t.size,v=(t.z0+t.size-z)/t.size
   if(u<0||v<0||u>1||v>1)continue
   return t.heights[Math.round(v*t.count)*(t.count+1)+Math.round(u*t.count)]
  }
  return null
 }
 const layers=[[0,0x667d3d],[.9,0x967448],[4,0x73543c],[15,0x423630]]
 for(const edge of env.edge){
  const start=points.length/3,n=edge.length
  const curve=edge.map(([u,v])=>{
   const x=u+env.x0,z=v+env.z0
   return {x,z,y:elevation(x,z)}
  })
  const low=curve.reduce((m,p)=>p.y==null?m:Math.min(m,p.y),Infinity)-12
  if(!Number.isFinite(low))continue
  for(let i=0;i<n;i++){
   const {x,y,z}=curve[i],j=(i+1)%n
   for(const [depth,tint] of layers){
    points.push(x,depth===15?low:(y??low)-depth,-z)
    colors.push(...new T.Color(tint).toArray())
   }
   if(y==null||curve[j].y==null)continue
   for(let l=0;l<layers.length-1;l++){
    const a=start+i*layers.length+l,b=start+j*layers.length+l
    indices.push(a,b,a+1,a+1,b,b+1)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(indices);g.computeVertexNormals()
 return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide}))
}
// A clamped edge texel would otherwise extend coastlines beyond the map.
export function clipOutline(shader){
 shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`
  #include <alphamap_fragment>
  if(any(lessThan(vAlphaMapUv,vec2(0.)))||any(greaterThan(vAlphaMapUv,vec2(1.)))) discard;
 `)
}
export function water(env){
 const group=new T.Group()
 for(const type of ['water','swamp']){
  const points=[],uv=[],indices=[]
  function vertex(x,y,z){
   points.push(x,y,-z)
   uv.push((x-env.x0)/env.w,(z-env.z0)/env.h)
  }
  for(const {v,t,k} of env.waterShapes){
   if(k!==type)continue
   const start=points.length/3
   for(let i=0;i<v.length;i+=3)vertex(v[i],v[i+1],v[i+2])
   for(const j of t)indices.push(start+j)
  }
  if(type==='water')for(const a of env.water){
   const j=points.length/3
   for(const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const axis=i=>a[i]+p*a[i+3]+q*a[i+6]
    vertex(axis(0),axis(1),axis(2))
   }
   indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  if(!indices.length)continue
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({color:type==='water'?0x3087aa:0x436d71,alphaMap:env.outline,alphaTest:.5,roughness:.32,side:T.DoubleSide})
  mat.onBeforeCompile=clipOutline
  const surface=new T.Mesh(g,mat)
  surface.receiveShadow=true;group.add(surface)
 }
 return group
}
