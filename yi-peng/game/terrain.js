import * as T from 'three'
import {beach,contains,smooth} from './geography.js'
import {UNSEEN} from './sight.js'

function geometry(points,indices){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  if(indices) geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// A fragment discard at the shoreline cut can lose individual MSAA samples
// against the exported mesh. Join real edges and tuck a narrow lip underneath.
export function seaPlane(cut){
  if(!cut)return new T.PlaneGeometry(50000,50000).rotateX(-Math.PI/2)
  const [west,north,east,south]=cut
  const points=[],faces=[]
  function ring(x,z,u,v,y){
    const first=points.length/3
    points.push(x,y,z, u,y,z, u,y,v, x,y,v)
    if(first)for(let i=0;i<4;i++){
      const a=first+i,b=first+(i+1)%4
      faces.push(a-4,a,b-4,b-4,a,b)
    }
  }
  ring(-25000,-25000,25000,25000,0)
  ring(west,north,east,south,0)
  ring(west+2,north+2,east-2,south-2,-.08)
  return geometry(points,faces)
}

export function makeTerrain(scene,city,geo,surface){
  const land=surface('LAND')
  Object.assign(land,{stencilWrite:true,stencilFunc:T.NotEqualStencilFunc,stencilRef:1,stencilWriteMask:0})
  const add=(geo,mat,order=0)=>{
    const mesh=new T.Mesh(geo,mat)
    mesh.renderOrder=order
    scene.add(mesh)
    return mesh
  }
  // Refine shore cells to resolve both sides of the 32 m tidal strip.
  const tiles=[]
  for(let tx=-16000; tx<6400; tx+=1600) for(let tz=-9600;tz<6400;tz+=1600){
    const vertices=[],indices=[],ids=new Map()
    function vertex(x,z){
      const key=x*50000+z
      if(ids.has(key)) return ids.get(key)
      const d=geo.shore(x,z), y=beach(d)+geo.hill(x,z)*smooth(d/18)
      const id=vertices.length/3
      vertices.push(x,y,z)
      ids.set(key,id)
      return id
    }
    function cell(x,z,w){
      const d=geo.shore(x+w/2,z+w/2)
      if(d< -w*.78-14) return
      if(w>5 && Math.abs(d)<w*.78+19){
        const half=w/2
        cell(x,z,half);cell(x+half,z,half);cell(x,z+half,half);cell(x+half,z+half,half)
        return
      }
      const a=vertex(x,z),b=vertex(x+w,z),c=vertex(x,z+w),e=vertex(x+w,z+w)
      indices.push(a,c,b,b,c,e)
    }
    for(let x=tx;x<tx+1600;x+=40)for(let z=tz;z<tz+1600;z+=40)cell(x,z,40)
    if(!indices.length)continue
    const tile=add(geometry(vertices,indices),land)
    // Only hills rise into a reflection.
    if(!vertices.some((v,i)=>i%3===1&&v>12))tile.layers.set(UNSEEN)
    tiles.push(tile)
  }

  // Stencil only the actual bank openings. Depth then reveals the river at -1.4 m.
  const positions=[],banks=[],indices=[]
  for(const polygon of city.water) {
    if(polygon.length<3) continue
    const shape=polygon.map(([x,z])=>new T.Vector2(x,z))
    const triangles=T.ShapeUtils.triangulateShape(shape,[])
    const start=positions.length/3
    for(const [a,b,c] of triangles) indices.push(start+a,start+b,start+c)
    for(let i=0;i<shape.length;i++) {
      const {x,y:z}=shape[i],{x:u,y:v}=shape[(i+1)%shape.length]
      positions.push(x,0,z)
      banks.push(x,0,z,u,0,v,x,-1.72,z,u,0,v,u,-1.72,v,x,-1.72,z)
    }
  }
  const mask=geometry(positions,indices)
  const stencil=new T.MeshBasicMaterial({side:T.DoubleSide,stencilWrite:true,stencilRef:1,stencilZPass:T.ReplaceStencilOp,
    depthTest:false,depthWrite:false,colorWrite:false})
  add(mask,stencil,-900).layers.set(UNSEEN)
  const water=surface('WATER')
  const river=add(mask,water)
  river.position.y=-1.4
  river.layers.set(UNSEEN)
  add(geometry(banks),surface('BANK'))
  // The exported shallows fill the sea cut. Only this distant continuation
  // shares their wind field. The higher river and moat retain city shading.
  const ocean=surface('SEA')
  const origin=ocean.uniforms.seaOrigin.value
  const seaIndex=geo.cuts.findIndex(r=>contains(r,origin.x,origin.y))
  if(seaIndex>=0){
    const cuts=ocean.uniforms.cuts.value.slice()
    cuts[seaIndex]=new T.Vector4(1,1,0,0)
    ocean.uniforms.cuts={value:cuts}
  }
  const sea=add(seaPlane(geo.cuts[seaIndex]),ocean)
  sea.position.y=-2
  sea.renderOrder=1
  sea.layers.set(UNSEEN)
  return tiles
}
