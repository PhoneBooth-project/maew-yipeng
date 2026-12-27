// What is worth drawing from here. The city is 16 km wide: without this every picture would hold all its lamps, all its road
// paint and every stone of the other places, twice when the ground is wet.
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,Vector3} from 'three'

// The layer of everything that no mirror needs to draw: what lies flat on the ground or stands far away.
export const UNSEEN=1

// The room is used up by turning (.26), by looking down (.1) and by the steps in between (.06 for a spot 50 m away).
const ROOM=.44,TURN=Math.cos(.26)
// A cone around the view on the map, with room for turning, so that the lists need not be packed again for every picture.
export function sight(step=3){
  const dir=new Vector3()
  let x=Infinity,y=Infinity,z=Infinity,dx=0,dz=1,wide=0,edge=-1
  return {
    // True when the camera went on or turned far enough to look again.
    moved(camera){
      camera.getWorldDirection(dir)
      const p=camera.position,flat=Math.hypot(dir.x,dir.z)||1e-6
      const up=Math.tan((camera.fov??54)*Math.PI/360),side=up*(camera.aspect??1)
      // Looking down opens the cone on the ground. As soon as the spot under the camera is in the picture, it is everything around.
      const ahead=flat-up*Math.abs(dir.y),half=ahead>0?Math.atan2(side,ahead)+ROOM:Math.PI
      const nx=dir.x/flat,nz=dir.z/flat
      if((p.x-x)**2+(p.y-y)**2+(p.z-z)**2<step*step&&Math.abs(half-wide)<.1&&(edge===-1||nx*dx+nz*dz>TURN))return false
      x=p.x;y=p.y;z=p.z;dx=nx;dz=nz;wide=half
      edge=half>=Math.PI?-1:Math.cos(half)
      return true
    },
    get x(){return x},get y(){return y},get z(){return z},
    // The square of the distance on the map, or -1 for a spot behind the camera or too far away. What is close always counts.
    // A thing that reaches out around its spot, like a crown, says how far.
    far(px,pz,most,reach=0){
      const ax=px-x,az=pz-z,d=ax*ax+az*az
      if(d>most*most)return -1
      return d<2500||edge===-1||ax*dx+az*dz+reach>=edge*Math.sqrt(d)?d:-1
    }
  }
}

// Roads and their paint are long lists of four-cornered pieces. One mesh for every square of the map, so that three.js
// leaves out the squares behind the camera.
export function inSquares(whole,material,size,name){
  const group=new Group(),squares=new Map(),{position}=whole.attributes,names=Object.keys(whole.attributes)
  group.name=name
  const corners=whole.index.array
  for(let i=0;i<corners.length;i+=6){
    const a=corners[i],c=corners[i+2],key=Math.floor((position.getX(a)+position.getX(c))/2/size)+','+Math.floor((position.getZ(a)+position.getZ(c))/2/size)
    if(!squares.has(key))squares.set(key,[])
    squares.get(key).push(a)
  }
  for(const list of squares.values()){
    const g=new BufferGeometry(),index=[]
    for(const n of names){
      const from=whole.attributes[n],values=new Float32Array(list.length*4*from.itemSize)
      list.forEach((a,i)=>values.set(from.array.subarray(a*from.itemSize,(a+4)*from.itemSize),i*4*from.itemSize))
      g.setAttribute(n,new Float32BufferAttribute(values,from.itemSize))
    }
    for(let i=0;i<list.length;i++)index.push(4*i,4*i+1,4*i+2,4*i,4*i+2,4*i+3)
    g.setIndex(index);g.computeBoundingSphere()
    group.add(new Mesh(g,material))
  }
  return group
}

// Down in a street, the houses hide everything of another place but its highest things. Very far away only the tall ones are
// more than a few pixels, and from the air the ground: without it the hole in the city map under a place shows.
export function worthDrawing(mesh,place,camera,low,lite=false){
  const data=mesh.userData,distance=place.pos.distanceTo(camera.position)
  if(distance<245||data.featureSize===undefined)return true
  if(data.top===undefined){
    mesh.updateWorldMatrix(true,false)
    if(mesh.isInstancedMesh)mesh.computeBoundingBox()
    else if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    data.top=(mesh.isInstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox).clone().applyMatrix4(mesh.matrixWorld).max.y
  }
  if(data.far)return distance>2500
  if(data.featureSize<=distance*(lite?.008:.004))return false
  if(distance>2500)return Math.max(data.top-place.pos.y,2*data.featureSize*(camera.position.y-place.pos.y)/distance)>distance*.004
  return !low||distance<420||data.top-camera.position.y>distance*.03
}
