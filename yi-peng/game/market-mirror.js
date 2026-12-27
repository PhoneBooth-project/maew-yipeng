import {Scene,InstancedMesh,Matrix4,Vector3} from 'three'

// The street batches use world coordinates. Keep their shared geometry and
// materials, with a separate prefix of instances for this camera only.
function reflectedBatch(source) {
  const {geometry,material,count}=source
  const nearby=/^(LEAF_|M_(flora|frangipani|pottery|basket|oil_clay|market_teak))/.test(material.name)
  const copy=new InstancedMesh(geometry,material,count)
  const matrix=new Matrix4(),center=new Vector3()
  const entries=[]
  for(let i=0;i<count;i++){
    source.getMatrixAt(i,matrix)
    entries.push({center:geometry.boundingSphere.center.clone().applyMatrix4(matrix),
      radius:geometry.boundingSphere.radius*matrix.getMaxScaleOnAxis(),matrix:matrix.clone()})
  }
  copy.frustumCulled=false
  return (camera,pixels)=>{
    let n=0
    for(const item of entries){
      const distance=center.subVectors(item.center,camera.position).length()
      if(nearby&&distance-item.radius>25 || item.radius*pixels<distance)continue
      copy.setMatrixAt(n++,item.matrix)
    }
    copy.count=n
    if(n)copy.instanceMatrix.needsUpdate=true
    return n?copy:null
  }
}

// This secondary render list borrows objects, never reparents them. Avoid
// traversing the city, terrain and five other sites behind the market stalls.
export function marketMirror(scene,street) {
  const view=new Scene(),batches=new Map(),position=new Vector3()
  view.fog=scene.fog
  for(const mesh of street.children)
    if(mesh.isInstancedMesh)batches.set(mesh,reflectedBatch(mesh))
  return (camera,height)=>{
    const list=view.children
    list.length=0
    for(const obj of scene.children){
      if(!obj.visible)continue
      if(obj.isLight||obj.isPoints||obj.renderOrder===-1000||/^(SiameseKitten|yaisai|yaisri)$/.test(obj.name))list.push(obj)
      if(obj.name==='CityLife')for(const person of obj.children)
        if(person.visible&&person.position.distanceToSquared(camera.position)<625)list.push(person)
    }
    // A projected radius of one pixel is a two-pixel diameter.
    const pixels=.5*height*camera.projectionMatrix.elements[5]
    for(const obj of street.children){
      if(!obj.visible||obj.material?.defines?.PUDDLE)continue
      const batch=batches.get(obj)
      if(batch){
        const subset=batch(camera,pixels)
        if(subset)list.push(subset)
      }else{
        const size=obj.userData.featureSize
        if(size!==undefined){
          position.copy(obj.geometry.boundingSphere.center).applyMatrix4(obj.matrixWorld)
          if(size*pixels<position.distanceTo(camera.position))continue
        }
        list.push(obj)
      }
    }
    return view
  }
}
