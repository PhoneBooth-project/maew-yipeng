import * as T from 'three'

const BOX_EDGES=[
  [0,1],[0,2],[0,4],[1,3],[1,5],[2,3],
  [2,6],[3,7],[4,5],[4,6],[5,7],[6,7],
]
const EPSILON=1e-7

function fanBoxes(geometry){
  const position=geometry?.getAttribute('position')
  const edge=geometry?.getAttribute('puddleEdge')
  if(!position||!edge||position.count!==edge.count)return []
  const index=geometry.index,triangles=index?index.count:position.count
  const boxes=new Map()
  for(let i=0;i+2<triangles;i+=3){
    const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j)
    const centres=ids.filter(id=>edge.getX(id)<.5)
    if(centres.length!==1)continue
    const centre=centres[0]
    // Indexed fans share a centre index. The position key also groups a
    // non-indexed fan whose centre was duplicated for each triangle.
    const key=index?centre:`${position.getX(centre)},${position.getY(centre)},${position.getZ(centre)}`
    let box=boxes.get(key)
    if(!box)boxes.set(key,box=new T.Box3().makeEmpty())
    for(const id of ids)box.expandByPoint(new T.Vector3().fromBufferAttribute(position,id))
  }
  return [...boxes.values()]
}

function clippedSegment(a,b,extent){
  let lo=0,hi=1
  // Positive values are inside the homogeneous near and far planes.
  for(let plane=0;plane<2;plane++){
    const fa=plane?a.w-a.z:a.z+a.w,fb=plane?b.w-b.z:b.z+b.w,delta=fb-fa
    if(fa<0&&fb<0)return
    if(fa<0)lo=Math.max(lo,-fa/delta)
    else if(fb<0)hi=Math.min(hi,-fa/delta)
  }
  if(lo>hi)return
  let t=lo
  for(let endpoint=0;endpoint<(hi>lo+EPSILON?2:1);endpoint++){
    const w=a.w+(b.w-a.w)*t
    if(w>EPSILON){
      const x=(a.x+(b.x-a.x)*t)/w,y=(a.y+(b.y-a.y)*t)/w
      extent[0]=Math.min(extent[0],x);extent[1]=Math.max(extent[1],x)
      extent[2]=Math.min(extent[2],y);extent[3]=Math.max(extent[3],y)
    }
    t=hi
  }
}

/**
 * Cache the local bounds of each puddle fan and return a projected scissor
 * query. The result uses WebGL's bottom-left pixel origin.
 */
export function createPuddleBounds(mesh){
  const boxes=fanBoxes(mesh?.geometry)
  const mvp=new T.Matrix4(),corners=Array.from({length:8},()=>new T.Vector4())
  const extent=new Float64Array(4)
  return (mirrorCamera,width,height)=>{
    width=Math.floor(width);height=Math.floor(height)
    if(!mirrorCamera||width<=0||height<=0||boxes.length===0)return null
    mesh.updateWorldMatrix(true,false)
    mirrorCamera.updateMatrixWorld(true)
    mvp.multiplyMatrices(mirrorCamera.projectionMatrix,mirrorCamera.matrixWorldInverse).multiply(mesh.matrixWorld)
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(const box of boxes){
      const flat=Math.abs(box.max.y-box.min.y)<EPSILON,count=flat?4:8
      let nearInside=false,farInside=false
      for(let i=0;i<count;i++){
        const id=flat?(i<2?i:i+2):i,corner=corners[id]
        corner.set(
          id&1?box.max.x:box.min.x,
          id&2?box.max.y:box.min.y,
          id&4?box.max.z:box.min.z,
          1
        ).applyMatrix4(mvp)
        nearInside ||= corner.z+corner.w>=0
        farInside ||= corner.w-corner.z>=0
      }
      if(!nearInside||!farInside)continue
      extent[0]=extent[2]=Infinity;extent[1]=extent[3]=-Infinity
      if(flat){
        // Puddles are planar, so their four x/z corners are sufficient.
        clippedSegment(corners[0],corners[1],extent)
        clippedSegment(corners[1],corners[5],extent)
        clippedSegment(corners[5],corners[4],extent)
        clippedSegment(corners[4],corners[0],extent)
      }else for(let i=0;i<BOX_EDGES.length;i++){
        const edge=BOX_EDGES[i]
        clippedSegment(corners[edge[0]],corners[edge[1]],extent)
      }
      const minX=extent[0],maxX=extent[1],minY=extent[2],maxY=extent[3]
      if(!Number.isFinite(minX))continue
      if(minX>1||maxX<-1||minY>1||maxY<-1)continue
      left=Math.min(left,(Math.max(-1,minX)+1)*width*.5)
      right=Math.max(right,(Math.min(1,maxX)+1)*width*.5)
      bottom=Math.min(bottom,(Math.max(-1,minY)+1)*height*.5)
      top=Math.max(top,(Math.min(1,maxY)+1)*height*.5)
    }
    if(!Number.isFinite(left))return null
    const padding=6
    const x=Math.max(0,Math.floor(left-padding)),y=Math.max(0,Math.floor(bottom-padding))
    const maxX=Math.min(width,Math.ceil(right+padding)),maxY=Math.min(height,Math.ceil(top+padding))
    return maxX>x&&maxY>y?{x,y,width:maxX-x,height:maxY-y}:null
  }
}
