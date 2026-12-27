import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js'
import {clipFade,walkRate} from './kitten.js'
import {catGait} from './gait.js'
import {ROOF_HEIGHT,SEAT_BACK} from './traffic.js'
import {smallShape} from './aircraft.js'
import {onScreen} from './depth.js'

// Kept in the same order as the coat chooser and the map dots.
export const colors=['#e8d5b1','#c97937','#eee9df','#85898c','#25282c','#704634','#8097a4','#9b5b43']

// The painted fur is already cream and shaded. These linear multipliers lift
// the shadows without adding another light, texture or draw call.
const TINTS=[[1,1,1],[1.4,.56,.23],[1.31,1.56,1.97],[.47,.55,.71],
  [.115,.14,.18],[.42,.25,.17],[.5,.72,1.07],[.8,.38,.25]]
const CAT_CLIPS=['idle','walk','run','jump','sit','idle','idle','idle','idle','idle','idle']
const PERSON_CLIPS=['stand','walk','run','stand','sit','stand','wave','cheer','talk','lookup','film']
const VEHICLES=['','songthaew','car','truck','bus','tuktuk','boat','scooter','plane']
const HEAD=[.94,1.76,1.76]
const V=new T.Vector3()
const personClips=new Map()

const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const safeCoat=n=>Math.max(0,Math.min(colors.length-1,Number(n)||0))
const safeWho=n=>Math.max(0,Math.min(2,Number(n)||0))

function clipList(source,owner){
  if(source?.animations?.length)return source.animations
  if(owner?.animations?.length)return owner.animations
  if(owner?.actions)return Object.values(owner.actions).map(a=>a?.getClip?.()).filter(Boolean)
  return []
}

// The displayed granny is already loaded. This second cached read asks GLTFLoader
// only for bones and animation buffers, so it creates no duplicate mesh or texture.
function loadPersonClips(who){
  if(personClips.has(who))return personClips.get(who)
  const name=who===1?'yaisai':'yaisri',loader=new GLTFLoader()
  loader.register(parser=>({
    name:'animation-only',
    beforeRoot(){for(const node of parser.json.nodes??[]){delete node.mesh;delete node.skin}}
  }))
  const loaded=loader.loadAsync('./people/'+name+'/'+name+'.glb').then(gltf=>gltf.animations)
  personClips.set(who,loaded)
  return loaded
}

function tint(model,coat){
  const changed=[]
  if(!coat)return changed
  const colour=new T.Color(...TINTS[coat])
  model.traverse(o=>{
    if(!o.isMesh)return
    const materials=Array.isArray(o.material)?o.material:[o.material]
    let changedMesh=false
    const next=materials.map(material=>{
      if(material?.name!=='Coat')return material
      const copy=material.clone();copy.color.copy(colour);changed.push(copy);changedMesh=true
      return copy
    })
    if(changedMesh)o.material=Array.isArray(o.material)?next:next[0]
  })
  return changed
}

function makeLabel(layer,name){
  const doc=layer?.ownerDocument??globalThis.document
  if(!layer?.append||!doc?.createElement)return null
  const box=doc.createElement('p'),title=doc.createElement('b'),line=doc.createElement('span')
  box.className='visitor'
  title.textContent=name
  box.append(title,line)
  layer.append(box)
  return {box,line}
}

function vehicleMesh(traffic,kind){
  const name=VEHICLES[kind]
  if(!name)return null
  if(name==='songthaew'&&traffic?.rideTruck?.children?.[0])return traffic.rideTruck.children[0].clone()
  const source=name==='plane'?{geometry:smallShape()}:name==='tuktuk'||name==='boat'?traffic?.[name]:traffic?.meshes?.[name]
  if(!source)return null
  return new T.Mesh(source.geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.1}))
}

function emoteLine(words,kind){
  const line=words?.emotes?.[kind]
  return typeof line==='string'?line:line?.line??''
}

// The crowd owns only remote figures. Their interpolated poses come from online.js.
export function crowd({scene,camera,kitten,people,traffic,shadow=null,layer=null,words={}}){
  const records=new Map(),near=[],placed=[],vehicleMaterials=new Map()
  const droneGeometry=new T.SphereGeometry(.12,7,5)
  const droneMaterial=new T.MeshBasicMaterial({color:0xffd58a,toneMapped:false})
  let clock=0,frame=0,loadError=null

  function sourceFor(who){
    if(!who)return {promise:kitten.loaded,owner:kitten}
    const owner=people?.pair?.[who-1]
    return {promise:owner?.loaded??Promise.resolve(null),owner}
  }

  async function install(record,source,owner){
    if(!record.alive||!source)return
    const model=cloneSkeleton(source)
    const fur=[]
    model.traverse(o=>{if(o.name==='KittenFur')fur.push(o)})
    for(const shell of fur)shell.parent.remove(shell)
    if(!record.who)record.materials=tint(model,record.coat)
    record.root.add(model)
    let clips=clipList(source,owner)
    if(record.who&&!clips.length)clips=await loadPersonClips(record.who)
    if(!record.alive)return
    if(clips.length){
      record.mixer=new T.AnimationMixer(model)
      for(const clip of clips){
        const name=clip.name.toLowerCase(),action=record.mixer.clipAction(clip)
        if(name==='jump'||name==='wave'||name==='cheer'){
          action.setLoop(T.LoopOnce,1)
          action.clampWhenFinished=true
        }
        record.actions[name]=action
      }
    }
    if(!record.who)record.steps=catGait(model,record.root)
    record.ready=true
  }

  function add(player){
    const who=safeWho(player.who),coat=safeCoat(player.coat),root=new T.Group()
    root.name='CROWD_'+player.id
    root.userData.crowdId=player.id
    scene.add(root)
    const record={id:player.id,who,coat,root,label:makeLabel(layer,player.name),actions:{},current:null,mixer:null,
      vehicle:null,vehicleKind:0,drone:null,emote:null,emoteUntil:0,farDt:0,alive:true,ready:false}
    if(shadow){
      record.shadow=shadow.clone()
      record.shadow.position.set(0,.045,0)
      record.shadow.visible=true
      root.add(record.shadow)
    }
    const {promise,owner}=sourceFor(who)
    record.loading=Promise.resolve(promise).then(source=>install(record,source,owner))
      .catch(error=>{loadError??=error})
    records.set(player.id,record)
    return record
  }

  function remove(record){
    record.alive=false
    scene.remove(record.root)
    if(record.drone)scene.remove(record.drone)
    record.label?.box.remove()
    for(const material of record.materials??[])material.dispose()
    const skeletons=new Set()
    record.root.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton)skeletons.add(o.skeleton)})
    for(const skeleton of skeletons)skeleton.dispose()
    records.delete(record.id)
  }

  function ride(record,kind){
    if(record.vehicleKind===kind)return
    if(record.vehicle)record.root.remove(record.vehicle)
    record.vehicle=vehicleMesh(traffic,kind)
    if(record.vehicle&&kind!==1){
      let material=vehicleMaterials.get(kind)
      if(!material){material=record.vehicle.material;vehicleMaterials.set(kind,material)}
      else record.vehicle.material=material
    }
    record.vehicleKind=kind
    if(record.vehicle){
      record.vehicle.name='CROWD_vehicle'
      record.root.add(record.vehicle)
    }
  }

  function drone(record,pose){
    if(!pose){
      if(record.drone)record.drone.visible=false
      return
    }
    if(!record.drone){
      record.drone=new T.Mesh(droneGeometry,droneMaterial)
      record.drone.name='CROWD_drone'
      scene.add(record.drone)
    }
    record.drone.visible=true
    record.drone.position.set(pose.x,pose.y,pose.z)
    record.drone.rotation.y=pose.yaw??0
  }

  function play(record,player,dt,distance){
    if(!record.mixer)return
    let named=(record.who?PERSON_CLIPS:CAT_CLIPS)[player.clip]??(record.who?'stand':'idle')
    // A cat's steps follow from the way it makes, see gait.js.
    if(record.steps&&(named==='walk'||named==='run'))named='idle'
    const fallback=record.who?'stand':'idle',next=record.actions[named]??record.actions[fallback]
    if(next&&next!==record.current){
      const before=record.current?.getClip().name.toLowerCase()
      const fade=record.who?.22:clipFade(before,named)
      next.reset().fadeIn(fade).play()
      record.current?.fadeOut(fade)
      record.current=next
    }
    if(record.current){
      if(record.who&&(named==='walk'||named==='run')){
        const gait=people?.gaits?.[record.who-1]?.[named]
        record.current.timeScale=gait?T.MathUtils.clamp((player.speed??0)*gait.seconds/gait.metres,.45,1.9):1
      }else if(named==='walk')record.current.timeScale=walkRate(player.speed??0)
      else if(named==='run')record.current.timeScale=(player.speed??0)/1.99
      else if(named==='jump')record.current.timeScale=record.current.getClip().duration/(2*Math.sqrt(2*1.1/9.81))
      else record.current.timeScale=1
    }
    record.farDt+=dt
    if(distance<=40||frame%3===0){
      record.steps?.restore()
      record.mixer.update(record.farDt)
      record.steps?.step(record.farDt,{grounded:named!=='jump'&&named!=='sit'&&!player.vehicle})
      record.steps?.apply()
      record.farDt=0
    }
  }

  // The closest friend keeps the space just over their head. Lift each
  // farther tag until its whole rectangle clears the ones already placed.
  function putLabel(record,player,distance,show){
    const label=record.label
    if(!label)return
    const {box,line}=label
    if(player.emote!==record.emote||player.until!==record.until){
      record.emote=player.emote
      record.until=player.until
      if(Number.isInteger(player.emote)){
        line.textContent=emoteLine(words,player.emote)
        record.emoteUntil=clock+3
        label.wide=0
      }
    }
    const emote=clock<record.emoteUntil
    if(label.emote!==emote){
      label.emote=emote
      box.classList.toggle('emote',emote)
      if(!emote)line.textContent=''
      label.wide=0
    }
    if(!show){box.hidden=true;return}
    const visible=onScreen(V.set(player.x,player.y+HEAD[record.who],player.z),camera)&&Math.abs(V.x)<1.15&&Math.abs(V.y)<1.2
    if(box.hidden===visible)box.hidden=!visible
    if(!visible)return
    if(!label.wide){label.wide=box.offsetWidth/2;label.tall=box.offsetHeight+(emote?6:0)}
    const width=globalThis.innerWidth??1,edge=label.wide+5
    const x=T.MathUtils.clamp((V.x*.5+.5)*width,edge,width-edge)
    let y=(.5-V.y*.5)*(globalThis.innerHeight??1)
    for(let i=0;i<placed.length;i++){
      const other=placed[i]
      if(Math.abs(x-other.x)>label.wide+other.wide+4)continue
      if(y<=other.top-4||y-label.tall>=other.bottom+4)continue
      y=other.top-4
      i=-1
    }
    label.x=x
    label.top=y-label.tall
    label.bottom=y
    placed.push(label)
    box.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)'
    box.style.opacity=Math.max(.12,1-distance/72).toFixed(2)
  }

  const api={near,
    update(dt,players=[]){
      clock+=Math.max(0,dt||0);frame++
      const me=kitten.position??kitten.group?.position??{x:0,z:0}
      const ranked=players.map(player=>({player,d2:distance2(player,me)})).filter(p=>p.d2<150**2).sort((a,b)=>a.d2-b.d2)
      const chosen=[],counts=[0,0]
      for(const item of ranked){
        const kind=safeWho(item.player.who)?1:0,limit=kind?6:12
        if(counts[kind]++<limit)chosen.push(item)
      }
      const wanted=new Set(chosen.map(item=>item.player.id))
      for(const record of [...records.values()])if(!wanted.has(record.id))remove(record)
      near.length=0
      for(const {player,d2} of chosen){
        let record=records.get(player.id)
        const who=safeWho(player.who),coat=safeCoat(player.coat)
        if(record&&(record.who!==who||record.coat!==coat)){remove(record);record=null}
        record??=add(player)
        const distance=Math.sqrt(d2),kind=VEHICLES[player.ride]?player.ride:0
        record.root.position.set(player.x,player.y,player.z)
        record.root.rotation.y=player.yaw??0
        ride(record,kind)
        if(record.vehicle)record.vehicle.position.set(0,-(ROOF_HEIGHT[VEHICLES[kind]]??0),SEAT_BACK[VEHICLES[kind]]??0)
        if(record.shadow)record.shadow.visible=!kind
        drone(record,player.drone)
        play(record,player,Math.max(0,dt||0),distance)
        if(!kind)near.push({x:player.x,z:player.z})
      }
      placed.length=0
      for(let i=0;i<chosen.length;i++){
        const {player,d2}=chosen[i]
        putLabel(records.get(player.id),player,Math.sqrt(d2),i<12&&d2<60**2)
      }
      return api
    },
    dispose(){
      for(const record of [...records.values()])remove(record)
      for(const material of vehicleMaterials.values())material.dispose()
      droneGeometry.dispose();droneMaterial.dispose()
    },
    get size(){return records.size},
    get loadError(){return loadError},
    get ready(){return Promise.all([...records.values()].map(record=>record.loading))}
  }
  return api
}
