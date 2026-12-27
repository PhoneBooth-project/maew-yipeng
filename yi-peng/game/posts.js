// Trunks, lamp posts and traffic lights: round things that a car runs into. They stand still, so one list for the whole city will do.
export function postIndex(list,cell=12){
  const cells=new Map(),key=(i,j)=>i*8192+j
  for(const [x,z,r] of list){const k=key(Math.floor(x/cell),Math.floor(z/cell));if(!cells.has(k))cells.set(k,[]);cells.get(k).push(x,z,r)}
  // Where something round with the radius r has to stand to be clear of them.
  return (p,r)=>{
    let {x,z}=p
    const far=r+1
    for(let i=Math.floor((x-far)/cell);i<=Math.floor((x+far)/cell);i++)for(let j=Math.floor((z-far)/cell);j<=Math.floor((z+far)/cell);j++){
      const near=cells.get(key(i,j))
      if(near)for(let k=0;k<near.length;k+=3){
        const dx=x-near[k],dz=z-near[k+1],least=r+near[k+2],d=Math.hypot(dx,dz)
        if(d>=least)continue
        const s=d>1e-6?least/d:0
        x=near[k]+(s?dx*s:least);z=near[k+1]+(s?dz*s:0)
      }
    }
    return x===p.x&&z===p.z?p:{x,y:p.y,z}
  }
}
