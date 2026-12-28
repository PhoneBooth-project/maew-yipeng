// What stands out from the walls of the houses close by: boards over the shops, awnings, canopies, balconies, air-conditioners, water
// tanks on the roofs. Which house has what comes from the same plan as its walls (house-plan.js), so a balcony hangs where the
// picture shows one. Each kind of part is one mesh that is drawn many times; only what is near and in front is in the list.
import * as T from 'three'
import {sight} from './sight.js'
import {CELLS,EXACT,ROW,area,boxes,cellAt,cellOf,doors,mixed,shopCell,units} from './house-plan.js'
import {side} from './houses.js'

const LOOKS=[[.62,.60,.55],[.10,.26,.17],[.13,.22,.40],[.42,.07,.05],[.55,.38,.10],[.33,.31,.28]]
// Shops that nobody mapped still say what they are.
const GUESS={noodle_shop:['noodles','khaosoi','chickenrice','thaifood','somtam'],coffee_glass:['coffee'],coffee_teak:['coffee','breakfast'],grocery:['grocery'],fruit_stall:['fruit','juice'],bakery:['bakery','icecream'],bar_restaurant_open:['restaurant','thaifood','grill'],convenience_glass:['minimart'],
  massage:['massage','spa'],laundry_machines:['laundry'],motorbike_rental:['motorbikes','garage'],tour_desk:['tours','exchange'],pharmacy:['pharmacy'],tailor_clothes:['tailor','clothes'],barber:['haircut','beauty'],bookshop_gifts:['gifts','books','copies','silver','photo','glasses'],guesthouse_lobby:['guesthouse','hostel'],hotel_glass_lobby:['hotel'],clinic:['clinic','dentist']}
const BALCONY={balcony_steel_rail:'BALCONY_STEEL',balcony_plants:'BALCONY_STEEL',laundry_line:'BALCONY_STEEL',hotel_balcony:'BALCONY_CONCRETE',balcony_concrete:'BALCONY_CONCRETE',teak_balcony:'BALCONY_TEAK'}
const OPEN=new Set(Object.keys(GUESS).map(cellOf))
const ROUND_UV={x:5.5/128,y:40/192,w:112/128,h:112/192}
export function roundBoardUV(board,u,v){return [(board%16+ROUND_UV.x+u*ROUND_UV.w)/16,.4+(Math.floor(board/16)+ROUND_UV.y+v*ROUND_UV.h)*.15]}

// Everything on one house: [{part, x, y, z, yaw, sx, sy, tint, sign}]. A part looks along +z at yaw 0, its place is where it meets the wall:
// boards by their middle, awnings by their upper edge, balconies by their floor.
export function hangings(points,p,ground,shops=null,number=new Map(),inTown=true,round=new Set()){
  const out=[],turned=area(points)<0?1:-1,placed=shops?doors(points,p.sides,shops):[],{seed,step}=p,dice=(a,b)=>mixed(seed,a+31,b+77)%1000/1000
  const canopy=p.kind==='row'&&dice(1,1)<.55,wall=p.wall.map(v=>v*.95)
  points.forEach((_,i)=>{
    const s=side(points,i,turned),{n,part}=units(s.l),info=p.sides[i]
    if(part||!info.front)return
    const own=(seed+i*977)&65535,yaw=Math.atan2(s.nx,s.nz),w=s.l/n,sx=w/4
    const put=(name,u,y,more={})=>{const t=(u+.5)/n;out.push({part:name,x:s.from[0]+(s.to[0]-s.from[0])*t+s.nx*(more.out??0),y:ground+y,z:s.from[1]+(s.to[1]-s.from[1])*t+s.nz*(more.out??0),yaw,sx,sy:1,tint:null,sign:-1,...more})}
    const known=new Map(placed.filter(d=>d.side===i).map(d=>[s.back?n-1-d.unit:d.unit,d.word]))
    for(let u=0;u<n;u++){
      const word=known.get(u),cell=word?shopCell(word):cellAt(own,u,0,info.ground),name=CELLS[cell],open=OPEN.has(cell),d=dice(i*40+u,3)
      const says=word??(open&&(inTown?d<.55:d<.35)?GUESS[name][Math.floor(d*97)%GUESS[name].length]:null),sign=says?number.get(says)??-1:-1
      if(canopy)put('CANOPY',u,step-.12,{tint:wall})
      if(sign>=0){
        // On the front edge of a canopy, or on the wall above the shop.
        put('SIGN_FLAT',u,Math.min(canopy?step+.5:step-.26,p.height-.42),{sign,out:canopy?.98:.02,sx:Math.min(1,sx*1.12)})
        const high=Math.min(step+1.05,p.height-.8)
        if(high>2.95&&dice(i*40+u,5)<.5)put(round.has(says)?'SIGN_ROUND':'SIGN_BLADE',u-.44,high,{sign,sx:1})
      }
      if(!canopy&&open&&dice(i*40+u,7)<.62){
        // A blind that hangs down is half rolled up: people walk under it.
        const which=Math.floor(dice(i*40+u,8)*13),roll=which===12
        put(roll?'AWNING_ROLL':which%2?'AWNING_PLAIN':'AWNING_STRIPE',u,step-.70,{tint:LOOKS[Math.floor(dice(i,9)*LOOKS.length)],...roll?{sy:.42}:{}})
      }
      if(open&&dice(i*40+u,11)<.34)put('LANTERN_LANNA',u-.5,step-.24,{out:canopy?.25:0,sx:1})
      if(p.kind==='house'&&dice(i*40+u,13)<.35)put('CANOPY_TILES',u,Math.min(step-.2,2.75),{tint:p.roof})
      if((name==='coffee_glass'||name==='coffee_teak'||name==='house_porch'||name==='guesthouse_lobby')&&dice(i*40+u,15)<.5)put('PLANT_ROW',u,0,{out:.05,sx:.8})
      for(let f=1;f<p.storeys;f++){
        const up=CELLS[cellAt(own,u,f,info.upper)],b=BALCONY[up]
        if(b)put(b,u,f*step,{tint:b==='BALCONY_CONCRETE'?wall:null})
        else if(p.kind!=='temple'&&p.kind!=='school'&&!/_ac$/.test(up)&&dice(i*40+u,20+f)<.22)put('AC_UNIT',u+(dice(u,f)<.5?-.28:.28),f*step+.80,{sx:1})
      }
    }
  })
  if(p.top==='flat'){
    const [b]=boxes(points)
    if(b&&b.w>4&&b.d>4){
      const c=Math.cos(b.turn),k=Math.sin(b.turn),at=(u,v)=>({x:b.x+u*c-v*k,z:b.z+v*c+u*k}),top=ground+p.height
      if(dice(2,1)<.62)out.push({part:dice(2,2)<.5?'WATER_TANK_STEEL':'WATER_TANK_BLUE',...at((b.w/2-1.6)*(dice(2,3)<.5?1:-1),(b.d/2-1.6)*(dice(2,4)<.5?1:-1)),y:top,yaw:b.turn,sx:1,sy:1,tint:null,sign:-1})
      if(dice(3,1)<.5)out.push({part:'DISH',...at((b.w/2-1)*(dice(3,3)<.5?1:-1),0),y:top,yaw:2.1,sx:1,sy:1,tint:null,sign:-1})
    }
  }
  return out
}

// A projecting sign is read from both directions along a street. Two opposing faces keep FrontSide materials cheap and, unlike
// DoubleSide, keep the lettering unmirrored on the back. The faces coincide: only the one turned towards the eye is drawn.
function roundSignGeometry(){
  const faces=[new T.CircleGeometry(.56,24).rotateY(Math.PI/2),new T.CircleGeometry(.56,24).rotateY(-Math.PI/2)],g=new T.BufferGeometry(),counts=faces.map(f=>f.attributes.position.count)
  for(const name of ['position','normal','uv']){
    const itemSize=faces[0].attributes[name].itemSize,array=new Float32Array(counts.reduce((n,k)=>n+k,0)*itemSize);let at=0
    for(const face of faces){array.set(face.attributes[name].array,at);at+=face.attributes[name].array.length}
    g.setAttribute(name,new T.BufferAttribute(array,itemSize))
  }
  const index=[];let first=0
  for(const face of faces){for(const i of face.index.array)index.push(i+first);first+=face.attributes.position.count}
  return g.setIndex(index).translate(.02,0,.55)
}

// `parts`: the scene of city/facades/parts.glb. A glowing piece of a part is a mesh of its own beside it.
export function createNear(houses,scene,{parts,signs,plates,groundAt=()=>0,raised=()=>0,box=null,lite=false}){
  const group=new T.Group();group.name='NEAR_HOUSES';scene.add(group)
  const number=new Map(signs.shops.map((w,i)=>[w,i])),round=new Set(signs.round??[]),reach=lite?46:78,most=lite?120:320,lists=new Map(),grid=new Map(),place=new T.Object3D(),white=new T.Color(1,1,1),tone=new T.Color()
  for(const square of houses.squares.values())for(const row of square.rows){
    const key=Math.floor(row.x/40)*4096+Math.floor(row.z/40)
    if(!grid.has(key))grid.set(key,[])
    grid.get(key).push(row)
  }
  // The fourth number of a colour says how much of the tint a corner takes: cloth and plaster do, steel and wood keep theirs.
  const plain=new T.MeshStandardMaterial({vertexColors:true,roughness:.78})
  plain.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
    #if defined(USE_COLOR_ALPHA)&&defined(USE_INSTANCING_COLOR)
      vColor=vec4(color.rgb*mix(vec3(1.),instanceColor.rgb,color.a),1.);
    #endif`)}
  plain.customProgramCacheKey=()=>'house-parts-v2'
  const glow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),shown=new T.MeshStandardMaterial({vertexColors:true,map:plates,emissiveMap:plates,emissive:0xffffff,emissiveIntensity:0,roughness:.6})
  shown.onBeforeCompile=s=>{
    // The boards of the sheet: 8 in a row, 0.05 of its height each; below them the small ones, 16 in a row, 0.15 each.
    // A round board samples the centred 112-pixel square inside a projecting-board cell.
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float board;\nattribute float small;\nvarying float boardFace;')
      .replace('#include <uv_vertex>',`#include <uv_vertex>
      vec2 boardAt=small<.5?(vec2(mod(board,8.),floor(board/8.))+.008+uv*vec2(.984,.95)+vec2(0.,.02))*vec2(.125,.05):vec2(0.,.4)+(vec2(mod(board,16.),floor(board/16.))+(small>1.5?vec2(${ROUND_UV.x},${ROUND_UV.y})+uv*vec2(${ROUND_UV.w},${ROUND_UV.h}):vec2(.016,.010)+uv*vec2(.930,.979)))*vec2(.0625,.15);
      vMapUv=boardAt;vEmissiveMapUv=boardAt;boardFace=step(0.,uv.x);`)
    // Frame, bracket and lamp arms have no place on the sheet: they keep the colour of their corners and give no light.
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float boardFace;').replace('#include <map_fragment>','vec4 boardPaint=diffuseColor;\n#include <map_fragment>\nif(boardFace<.5)diffuseColor=boardPaint;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=step(.5,boardFace);')
  }
  shown.customProgramCacheKey=()=>'shop-boards-v3'
  const meshes={}
  parts?.traverse(o=>{
    if(!o.isMesh)return
    const name=(o.name.match(/^[A-Z_]+?(?=_GLOW|_BOARD|$|[._]\d)/)??[o.name])[0].replace(/_$/,''),kind=/GLOW/.test(o.name)||/GLOW/.test(o.material?.name??'')?'glow':/^SIGN_/.test(name)&&o.geometry.attributes.uv?'board':'plain'
    const g=o.geometry.clone().applyMatrix4(o.matrix)
    // Blender's front, -y, has become +z: the way a part looks at yaw 0.
    if(kind==='board'){g.setAttribute('board',new T.InstancedBufferAttribute(new Float32Array(most),1));g.setAttribute('small',new T.InstancedBufferAttribute(new Float32Array(most).fill(name==='SIGN_BLADE'?1:name==='SIGN_ROUND'?2:0),1))}
    else if(!g.attributes.color)g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(.6),3))
    const m=new T.InstancedMesh(g,{plain,glow,board:shown}[kind],most)
    m.name='NEAR_'+name;m.count=0;m.frustumCulled=false;m.castShadow=kind!=='glow'&&!lite;m.receiveShadow=true
    if(kind!=='glow')m.setColorAt(0,white)
    ;(meshes[name]??=[]).push(m);group.add(m)
  })
  // The original parts file predates round boards. Their simple silhouette is exact enough to build here and costs one shared draw.
  if(!meshes.SIGN_ROUND){
    const g=roundSignGeometry()
    const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
    g.setAttribute('board',new T.InstancedBufferAttribute(new Float32Array(most),1));g.setAttribute('small',new T.InstancedBufferAttribute(new Float32Array(most).fill(2),1))
    const m=new T.InstancedMesh(g,shown,most);m.name='NEAR_SIGN_ROUND';m.count=0;m.frustumCulled=false;m.castShadow=!lite;m.receiveShadow=true;m.setColorAt(0,white)
    meshes.SIGN_ROUND=[m];group.add(m)
  }
  function of(row){
    let list=lists.get(row.id)
    if(!list){
      const {points,plan}=houses.planOf(row),ground=groundAt(row.x,row.z),inTown=box?row.x>box[0]&&row.x<box[2]&&row.z>box[1]&&row.z<box[3]:true
      list=hangings(points,plan,ground,houses.shopsOf(row.id),number,inTown,round).filter(h=>meshes[h.part])
      if(lists.size>900)lists.delete(lists.keys().next().value)
      lists.set(row.id,list)
    }
    return list
  }
  const seen=sight(4)
  return {group,meshes,hangings:of,
    update(camera,hour=0){
      const {x,y,z}=camera.position,low=y-groundAt(x,z)<34
      group.visible=low
      // Boards are lit from within when it gets dark.
      shown.emissiveIntensity=[.55,.72,.12,0][Math.round(hour)]??0
      glow.color.setScalar(hour>2.5?.5:2.2)
      if(!low||!seen.moved(camera))return
      for(const list of Object.values(meshes))for(const m of list)m.count=0
      for(let i=Math.floor((x-reach-20)/40);i<=Math.floor((x+reach+20)/40);i++)for(let j=Math.floor((z-reach-20)/40);j<=Math.floor((z+reach+20)/40);j++)for(const row of grid.get(i*4096+j)??[]){
        if(seen.far(row.x,row.z,reach+row.reach,row.reach+3)<0)continue
        if(houses.isGone?.(row.id))continue
        for(const h of of(row)){
          const d=(h.x-x)**2+(h.z-z)**2
          if(d>reach*reach||d>1200&&/^(PLANT|DISH|AC_)/.test(h.part))continue
          place.position.set(h.x,h.y+(h.part.startsWith('PLANT')?raised(h.x,h.z):0),h.z);place.rotation.set(0,h.yaw,0);place.scale.set(h.sx,h.sy,1);place.updateMatrix()
          for(const m of meshes[h.part]){
            if(m.count>=most)continue
            const k=m.count++;m.setMatrixAt(k,place.matrix)
            if(m.instanceColor)m.setColorAt(k,h.tint?tone.setRGB(...h.tint).multiplyScalar(1.5):white)
            if(m.geometry.attributes.board)m.geometry.attributes.board.setX(k,h.sign)
          }
        }
      }
      for(const list of Object.values(meshes))for(const m of list){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;if(m.geometry.attributes.board)m.geometry.attributes.board.needsUpdate=true}
    }}
}
// Simple shapes under the same names, for tests and for the moment before the modelled ones are there.
export function plainParts(){
  const root=new T.Group(),put=(name,shape,hex)=>{const c=new T.Color(hex),n=shape.attributes.position.count,a=new Float32Array(3*n);for(let i=0;i<n;i++)c.toArray(a,3*i);shape.setAttribute('color',new T.BufferAttribute(a,3));const m=new T.Mesh(shape);m.name=name;root.add(m)}
  const box=(w,h,d,x,y,z)=>new T.BoxGeometry(w,h,d).translate(x,y,z)
  for(const n of ['AWNING_STRIPE','AWNING_PLAIN','AWNING_ROLL'])put(n,new T.PlaneGeometry(3.6,1.3).rotateX(-1.2).translate(0,-.25,.6),0xffffff)
  put('CANOPY',box(4,.12,1.1,0,0,.55),0xffffff);put('CANOPY_TILES',new T.PlaneGeometry(4,1.2).rotateX(-1.1).translate(0,.1,.5),0xffffff)
  for(const n of ['BALCONY_STEEL','BALCONY_CONCRETE','BALCONY_TEAK'])put(n,box(4,.9,.06,0,.5,.92),n==='BALCONY_TEAK'?0x6b452c:n==='BALCONY_STEEL'?0x70757a:0xffffff)
  put('AC_UNIT',box(.8,.55,.3,0,.3,.18),0xd8d8d2);put('WATER_TANK_STEEL',new T.CylinderGeometry(.6,.6,1.7,12).translate(0,.95,0),0xaeb4b8);put('WATER_TANK_BLUE',new T.CylinderGeometry(.62,.62,1.5,12).translate(0,.8,0),0x2b62a8);put('DISH',new T.SphereGeometry(.45,8,4,0,Math.PI*2,0,1).rotateX(1).translate(0,.8,0),0x55595c)
  put('LANTERN_LANNA',new T.OctahedronGeometry(.18).translate(0,-.3,.3),0xffb35a);put('PLANT_ROW',box(1.8,.5,.3,0,.3,.3),0x3f6b34)
  put('SIGN_FLAT',new T.PlaneGeometry(3.2,.8).translate(0,0,.06),0xffffff);put('SIGN_BLADE',new T.PlaneGeometry(.9,1.4).rotateY(Math.PI/2).translate(.02,0,.55),0xffffff);put('SIGN_ROUND',roundSignGeometry(),0xffffff)
  // On a sheet the first row is the top one.
  for(const m of root.children)if(m.name.startsWith('SIGN')){const uv=m.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))}
  return root
}
