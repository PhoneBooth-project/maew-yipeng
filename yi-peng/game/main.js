import * as T from 'three'
import {online,myPose,visitGround,gameUrl} from './online.js' // online
import {crowd,colors} from './crowd.js' // online
import {readBuildings} from './buildings.js'
import {createHouses,readRoofs} from './houses.js'
import {createNear,plainParts} from './houses-near.js'
import {createCitySkin,greenery,kitTree} from './city.js'
import {createTraffic,SOUTHERN_ROAD,ROOF_HEIGHT,SEAT_BACK} from './traffic.js'
import {CollisionWorld} from './collision.js'
import {createKitten,BODIES,DASH} from './kitten.js'
import {furCoat} from '../kitten/fur.js'
import {clamp,contains,elevation,geography,reserved,smooth} from './geography.js'
import {atWheel,lightScene,nextHour,pipeline,reflection} from './light.js'
import {marketMirror} from './market-mirror.js'
import {createPuddleBounds} from './puddle-bounds.js'
import {makeSurface} from './surfaces.js'
import {makeTerrain} from './terrain.js'
import {createHillRoads,railing} from './hillroads.js'
import {HILLS} from './beds.js'
import {createForest,woods} from './forest.js'
import {json,readPlaces,mountPlaces} from './places.js'
import {lanternSky} from './lanterns.js'
import {createAudio,wakeSound} from './audio.js'
import {panels} from './panels.js'
import {life} from './life.js'
import {streetLife} from './streets.js'
import {createOldTown,footpath,solids} from './oldtown.js'
import {createCrossings,redWatch} from './crossings.js'
import {createStations} from './stations.js'
import {againstOneWay,createArrows} from './oneway.js'
import {createTemples,templeSolids} from './temples.js'
import {createScenery} from './scenery.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {quest,effects} from './quest.js'
import {chase,finale,photoCamera,viewAngle} from './camera.js'
import {boardingAction,canChauffeur,FINGER,drift,gamepadY} from './pads.js'
import {mouseLook} from './mouse.js'
import {grannies,faceValley} from './granny.js'
import {friends,SAI,SRI,CAT} from './friends.js'
import {errand,pick,rings,walkView,HIGH} from './view.js'
import {pawPrints} from './pawprints.js'
import {UNSEEN,worthDrawing} from './sight.js'
import {DEPTH} from './depth.js'
import {pacer} from './pace.js'
import {chat} from './chat.js'
import {staysWhole} from './veil.js'
import {lampBounce,candleNiche,lightEastStalls,coatLight} from './warmth.js'
import {pondLeaves,gildChedi} from './pond.js'
import {updateDream} from './dream.js'
import {createQualityController} from './quality.js'
import {loading} from './loading.js'
import {frameMeter} from './fps.js'
import {mapTiles,miniMap} from './minimap.js'
import {mapInk} from './mapink.js'
import {createDrone,EDGE,FAST,skyline} from './drone.js'
import {RIVER} from './wheel.js'
import {postIndex} from './posts.js'
import {guide as makeGuide} from './guide.js'
import {guideLine} from './guide-line.js'
import {along,feet,laneOf,readPaths,spread,wheels} from './route.js'
import {conductor,nextRideStops,showing,viewpoint} from './tours.js'
import {rideStars} from './ride-stars.js'
import {rideTune,umbrellaRoom} from './ride-tune.js'
import {createAirport,site} from './airport.js'
import {WINGS} from './wings.js'
import {bringPhoto,bringWest,photo as satellite,photoStep} from './photo.js'

const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search)
const manual=query.has('inspect') && query.has('manual')
const lite=query.get('lite')==='1'
const gate=loading($('start'),$('load-line'),$('curtain'))
const bytes=async name=>(await fetch('./city/'+name+'.bin')).arrayBuffer()
const [words,book]=await Promise.all([json('./game/texts.th.json'),json('./postcards/cards.th.json')])
document.title=(document.querySelector('h1').textContent=words.title).replaceAll('\u2060','')
const welcomeCredit=document.querySelector('.credit'),creditLink=document.createElement('a')
welcomeCredit.append(words.credit+' · ',creditLink)
creditLink.textContent=words.credit_link;creditLink.href='./city/NOTICE.md';creditLink.target='_blank';creditLink.rel='license noopener'
gate.words=words
const keys=new Set(),audio=createAudio()
// Suspend the entire graph, including the looping beds and scheduled notes.
// A user mute lives on the gain bus and survives tab switches.
function audioVisibility(){
  const ctx=audio.context
  if(!ctx||ctx.state==='closed')return
  if(document.hidden)ctx.suspend().catch(console.warn)
  else ctx.resume().catch(console.warn)
}
document.addEventListener('visibilitychange',audioVisibility)
wakeSound(audio)
// Whoever presses something while the city still loads begins as soon as it is there.
const early=()=>{if(!ready)queued=true}
addEventListener('keydown',early,{once:true})
addEventListener('pointerdown',early,{once:true})
let started=false,ready=false,queued=false,elapsed=0,mode='walk'
// For how many pictures the big map has been lying over the town.
let covered=0
const renderer=new T.WebGLRenderer({canvas:$('world'),...DEPTH,powerPreference:'high-performance'})
renderer.debug.onShaderError=(gl,program,vs,fs)=>{
  const log=gl.getShaderInfoLog(vs)+gl.getShaderInfoLog(fs)+gl.getProgramInfoLog(program)
  window.errors.push(log)
  console.error(log)
}
const camera=new T.PerspectiveCamera(54,1,.055,30000)
camera.layers.enable(UNSEEN)
const scene=new T.Scene(),post=pipeline(renderer,lite)
const rideStarField=rideStars(scene,audio)
function resize(){
  camera.aspect=(innerWidth||1440)/(innerHeight||900)
  if(mode!=='photo')camera.fov=viewAngle(camera.aspect)
  camera.updateProjectionMatrix()
  post.size(innerWidth||1440,innerHeight||900)
  covered=0
}
addEventListener('resize',resize)
resize()
// The walls of the houses: a sheet of pictures, and what shines in them after dark. Seen from an angle they need a sharp eye.
const sheet=(name,colour=true)=>new T.TextureLoader().loadAsync('./city/'+name+'.webp').then(t=>{
  t.flipY=false;t.anisotropy=lite?2:8;if(colour)t.colorSpace=T.SRGBColorSpace
  return t
})
const [world,city,coast,hill,grid,binary,look,town,seenRoofs,shops,walls,lamps,plaster,rooms,signs,plates,leafy,boards,holy,lanna,parts,tracks,wooded]=await Promise.all([
  json('./world.json'),json('./city/city.json'),json('./city/coast.json'),json('./city/hill.json'),
  bytes('hill'),bytes('buildings'),json('./lib/look.json',true),json('./city/oldtown.json'),bytes('roofs'),json('./city/shops.json'),sheet('facades/colour'+(lite?'-half':'')),sheet('facades/light'+(lite?'-half':'')),sheet('facades/mask-half',false),lite?null:sheet('facades/depth-half',false),json('./city/signs/signs.json'),sheet('signs/streets'),bytes('green'),sheet('signs/shops'),json('./city/temples.json'),json('./city/lanna/lanna.json'),new GLTFLoader().loadAsync('./city/facades/parts.glb').then(g=>g.scene,()=>null),json('./city/paths.json'),bytes('woods')
])
// The way to the airport's terminal is a street like the others. Its trees are planted with those of the city.
city.roads.push(...site.roads)
const places=await readPlaces(world), place=id=>places.find(p=>p.id===id)
// What the maps show beside streets and houses: the places one may go to, and the names and grounds of the town.
const [sights,signposts]=await Promise.all([json('./city/places.json',true),json('./city/maplabels.json',true)])
await gate.step('places')
const geo=geography(city,coast,elevation(hill,new Int16Array(grid)),reserved(places.filter(p=>p.root)))
const light=lightScene(scene,look),mirror=reflection(renderer,scene,light,lite),surface=makeSurface(light,geo)
light.day.ground=geo.groundAt
const outlines=readBuildings(binary)
// No house of the map and no pole where one of the six places stands, nor on the ground of the airport.
const taken=(x,z)=>geo.insideCut(x,z)||site.covers(x,z)
// On the footpaths of the old town feet and wheels stand a kerb higher.
const raised=footpath(town)
const collision=new CollisionWorld({...geo,heightAt:(x,z)=>geo.groundAt(x,z)+raised(x,z)}).addBuildingOutlines(outlines,{insideCut:taken}).addOutlines(solids(town)).addOutlines(templeSolids(holy,lanna.models).filter(o=>!geo.insideCut(o.polygon[0].x,o.polygon[0].z)))
faceValley(places)
lightEastStalls(place('street'))
const stops=mountPlaces(places,scene,collision,surface)
gildChedi(place('chediluang'),light)
const canopy=pondLeaves(scene,places,{lite})
candleNiche(place('doisuthep'))
const warmKitten=lampBounce(scene,places)
await gate.step('streets')
// Cars that pass the temple on the mountain drive on its own road, which lies a little higher than the hill in the bend.
const roadLevel=(x,z)=>{const g=geo.groundAt(x,z),f=x<HILLS&&geo.ownFloor(x,z)?collision.floorHeight(x,z,g+2.5):null;return f&&f.y>g-1?f.y:g}
const trafficPromise=createTraffic(scene,{...geo,groundAt:roadLevel,city,world,lite,stops,collision,light:light.u,signals:town.signals})
const tiles=makeTerrain(scene,city,geo,surface),old=createOldTown(town,scene,{lite})
await gate.step('trees')
const buildings=createHouses(outlines,scene,{...geo,insideCut:taken,lite,roofs:readRoofs(seenRoofs,outlines.n),shops,skip:new Set(holy.skip),streets:geo.nearbyStreets,sheet:walls,light:lamps,mask:plaster,depth:rooms})
const beyond=[SOUTHERN_ROAD].map(p=>({p,k:'secondary',lanes:2,one:false,keep:true})),roads=[...city.roads,...beyond]
// The temples come a moment later: nobody has to wait for them.
let temples=null
new GLTFLoader().loadAsync('./city/lanna/lanna.glb').then(({scene:models})=>{temples=createTemples(scene,{file:holy,sizes:lanna.models,models,groundAt:geo.groundAt,insideCut:geo.insideCut,lite})}).catch(console.warn)
const scenery=createScenery(scene,{surface,collision,houses:buildings,temples:()=>temples,groundAt:geo.groundAt})
const near=createNear(buildings,scene,{parts:parts??plainParts(),signs,plates:boards,groundAt:geo.groundAt,raised,box:town.box,lite})
// In the old town every tree of the map stands, the rows along the moat too.
const inTown=([x,z])=>x>town.box[0]&&x<town.box[2]&&z>town.box[1]&&z<town.box[3],trees=[...city.trees.filter(t=>!inTown(t)),...town.trees]
const skin=createCitySkin({...city,roads,trees},scene,{...geo,insideCut:geo.crowded,lite,green:greenery(leafy),town:town.box,isWater:geo.wet,buildings:outlines,treeModel:kitTree(places),bare:site.covers,planted:site.trees})
// The roads of the mountain and the ground they lie in, as fine as somebody near can see.
const hills=createHillRoads(scene,geo,{tiles,land:tiles.material,tar:skin.roads.children[0].material,paint:skin.lanes.children[0].material,water:surface('POND'),lite})
// The forest up there. No tree within a few steps of a house.
const forest=createForest(scene,geo,woods(wooded),{near:(x,z)=>collision.nearbyPolygons(x,z,3.5).length>0,kit:skin.trees.near,lite})
const kerbs=streetLife(scene,{...geo,crowded:(x,z)=>geo.crowded(x,z)||site.covers(x,z)},collision,lite,{box:town.box,raised})
const traffic=await trafficPromise
const corners=createCrossings({town,signs,plates,plan:traffic.crossings},scene,{raised,groundAt:geo.groundAt,streets:city.roads,lite})
// A shader is made while nobody waits for it, and for a picture like the one it is drawn into: for another one it would be made again.
const trial=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
async function prepare(group){
  const seen=new Set()
  for(const o of group.children){
    const kind=o.material&&o.material.uuid+Boolean(o.isInstancedMesh)
    if(kind&&seen.has(kind))continue
    seen.add(kind)
    const before=renderer.getRenderTarget()
    renderer.setRenderTarget(trial)
    let made
    try{made=renderer.compileAsync(o,camera,scene)}finally{renderer.setRenderTarget(before)}
    await made
  }
}
// The small aircraft stands at the north end of the apron, before the first gate.
const port=createAirport(scene,{geo,collision,light:light.u,lite,prepare,known:()=>traffic.hangar(city3,{x:-1966,y:0,z:1966,yaw:-1.3})})
collision.movers=(x,z,reach)=>{const cars=traffic.bodies(x,z,reach),planes=port.bodies(x,z,reach);return planes.length?cars.concat(planes):cars}
const quality=createQualityController({post,mirror,traffic,lite,
  touch:navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches})
const sky=lanternSky(scene,light,places,lite)
const kitten=createKitten({modelUrl:"./kitten/kitten.glb",position:place('thaphae').spawn.clone(),yaw:place('thaphae').marks.find(m=>m.name==='SPAWN')?.yaw??-Math.PI/2})
scene.add(kitten.group)
kitten.loaded.then(model=>{
  if(model) {
    kitten.coat=furCoat(model,{layers:lite?4:16})
    kitten.coat?.mesh.layers.set(UNSEEN)
    quality.setCoat(kitten.coat)
    kitten.lighting=coatLight(kitten.coat,model)
    model.traverse(o=>{if(o.isMesh)staysWhole(o.material).needsUpdate=true})
  }
})
const shadow=new T.Mesh(new T.PlaneGeometry(1.38,1.78).rotateX(-Math.PI/2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{day:light.u.day},
  vertexShader:`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 v;
  void main(){
    v=uv-.5;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
  }`,
  fragmentShader:`
  #include <logdepthbuf_pars_fragment>
  varying vec2 v;
  void main(){
    #include <logdepthbuf_fragment>
    #ifdef DAY
      // The sun draws the shadow now. This is only the dark under the paws.
      gl_FragColor=vec4(.02,.018,.022,.46*(1.-smoothstep(0.,.30,length(v))));
    #else
    gl_FragColor=vec4(.009,.004,.016,.83*(1.-smoothstep(0.,.48,length(v))));
    #endif
  }`
}))
scene.add(shadow)
const people=grannies(scene,places,shadow)
people.fit(camera.aspect)
addEventListener('resize',()=>people.fit(camera.aspect))
const talk=chat($('talk'),camera,[...people.pair,kitten],words.talk,words.names),crew=friends(people,collision,camera,talk,kitten)
const view=walkView(camera,kitten,(...line)=>collision.clipCamera(...line,true),geo.groundAt,(x,z,y)=>collision.floorHeight(x,z,y))

let toastUntil=0,introTime=-1,hour=0,nearby=null,prompt=null,ending=null
let takePhoto=false,rideCam=null,rideDestination=null,returnMode='walk'
const photo=photoCamera(camera)
let store
if(!query.has('inspect')) try{store=localStorage}catch{}
let tuneBest=null
const rideSong=rideTune({audio,words:words.tune,store,say(text,seconds,kind){if(kind==='best')tuneBest=text;else say(text,seconds)}})
const floorAt=(x,z,y)=>collision.floorHeight(x,z,y)
const trip=errand(),ring=rings(scene),paws=pawPrints(scene,floorAt)
// What stands over the ground beside houses: trees, and the aircraft at the airport.
const tall={over:(x,z,y)=>Math.max(skin.trees?.over(x,z,y)??-Infinity,forest.over(x,z,y),port.over(x,z))}
const drone=createDrone(scene,camera,collision,geo,traffic,tall)
// What a car in hand asks of the city, see wheel.js.
const roofs=skyline(collision,geo,tall),LIMITS=EDGE.map(v=>v-Math.sign(v)*400)
const stations=createStations(scene,sights?.places??[],{floor:(x,z)=>collision.floorHeight(x,z,1500)?.y??geo.groundAt(x,z),light})
scene.add(createArrows(city.roads,{groundAt:geo.groundAt,skip:geo.insideCut,lite}))
const posts=postIndex([...stations.posts.map(p=>[p.x,p.z,p.r]),...skin.trees.spots.map(([x,z])=>[x,z,.34]),...Array.from({length:skin.lamps.spots.length/3},(_,i)=>[skin.lamps.spots[3*i],skin.lamps.spots[3*i+2],.1]),...corners.posts.map(p=>[p.x,p.z,.14])])
const rails=railing(geo)
const city3={edge:LIMITS,top:(x,z,y)=>Math.max(roofs(x,z,y),temples?.top(x,z)??-Infinity),aside:(p,r)=>{const q=collision.pushOut(p,r);return p.y-geo.groundAt(p.x,p.z)<2.4?forest.aside(rails(posts(q,r),r),r):q},
  floor(x,z,y){const f=collision.floorHeight(x,z,y);return f&&(f.scene||!geo.isWater(x,z))?f.y:null},
  // A released steering wheel eases toward the nearest lane in the direction the car already faces.
  lane(x,z,yaw){
    const net=nets.wheels(),a=Math.sin(yaw),b=Math.cos(yaw),near=net.near(x,z,10).filter(s=>net.ux[s.edge]*a+net.uz[s.edge]*b>.2)[0]
    if(!near)return null
    const o=laneOf(net.way(near.edge));return {x:near.x+net.uz[near.edge]*o,z:near.z-net.ux[near.edge]*o,hx:net.ux[near.edge],hz:net.uz[near.edge]}
  }}
// And what the boat asks. The river ends where a bridge is too low for its roof.
const afloat=(x,z)=>geo.wet(x,z)&&!geo.onRoad(x,z,4)
const river={water:(x,z)=>afloat(x,z)?RIVER:null,aside(p,r){
  let {x,z}=p
  for(let i=0;i<14;i++){
    let ax=0,az=0
    for(let k=0;k<12;k++){const a=k*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);if(!afloat(x+dx*r,z+dz*r)){ax-=dx;az-=dz}}
    const n=Math.hypot(ax,az)
    if(n<.1)break
    x+=.12*ax/n;z+=.12*az/n
  }
  return collision.pushOut({x,y:p.y,z},r)
}}
// The guide: the streets as wheels and as feet know them, whoever takes one there, and what it asks of the game.
const lazily=make=>{let it;return ()=>it??=make()},nets={feet:lazily(()=>feet(roads,readPaths(tracks),geo.insideCut)),wheels:lazily(()=>wheels(traffic.graph,beyond))}
nets.feet();nets.wheels()
const lead=makeGuide({world:collision,room:city3,traffic,nets,wet:geo.isWater,act:{
  at:()=>kitten.position,seated:()=>mode==='roof',
  rail(it){rideSong.start(it,it?umbrellaRoom(it,traffic.crossings):null);rideStarField.clear()},
  summon(q){
    if(!traffic.summon(city3,{x:q.x,y:q.y+13,z:q.z,yaw:q.yaw}))return false
    called=true;ring.add({x:q.x,y:q.y,z:q.z},{from:2.1,to:.5,seconds:1.6,color:'#8ff6f0'});return true
  },
  board(){
    const o=traffic.own.find(o=>o.kind==='tuktuk');if(!o||!traffic.mount(o.id))return false
    mode='roof';rideCam=chase(camera,collision);halting=false;return true
  },
  leave(){dismount();return mode==='walk'},
  people:()=>others.near,body:()=>kitten.body,
  // At once to a place that is far away: with the car to its kerb, or on foot to its door.
  jump(goal,kerb){
    const car=traffic.mine
    if(kerb&&car){const [x,z,yaw]=kerb;Object.assign(car,{x,z,y:city3.floor(x,z,1500)??0,yaw,vx:0,vz:0,vy:0,air:false})}
    else{
      if(mode==='roof'){traffic.dismount();kitten.leaveRide();mode='walk'}
      const [x,z]=goal.door,yaw=goal.look?Math.atan2(goal.look[0]-x,goal.look[1]-z):kitten.yaw
      kitten.setPosition(x,collision.floorHeight(x,z,1500)?.y??0,z,yaw);view.cut();view.yaw=yaw;crew.gather(kitten.position,yaw)
    }
    waterCheck=0;quality.offer(innerWidth)
  },
  hop(x,y,z){kitten.setPosition(x,y,z);ring.add({x,y,z},{from:.2,to:1.2,seconds:.6,color:'#8ff6f0'})},
  honk(kind){audio.honk(kind);if(elapsed>hornTold){hornTold=elapsed+60;talk.tell('horn',-1,1)}},
  said(kind,goal,job){
    const name=nameOf(goal)
    if(kind==='there'){if(tours.arrived(goal,job))return;say(words.guide.there.replace('{p}',name),3.4);if(goal.id)tours.look(goal)}
    else if(kind==='lost')say(words.guide.lost,4)
    else if(kind==='paused')say(words.guide[touchscreen?'paused_touch':'paused'],3)
  }}})
const nameOf=goal=>goal?.n??words.guide.spot
const way=guideLine(scene,(x,z,y)=>collision.floorHeight(x,z,y)?.y??null),film=showing(camera)
const visitedRideSights=new Set()
const tours=conductor({guide:lead,places:sights.places,act:{
  show(p){ui.guide.caption(p);if(p){if(tours.roams)visitedRideSights.add(p.id);film.start(sightOf(p));talk.hush()}else film.stop()},
  hour:setHour,done(t){if(!t.roam)say(words.guide.tour_done,4.5);else if(mode==='roof')roam()}}})
// Who holds the wheel: the player, or the granny who drives them round the town, from one sight to the next, for as long as they like.
function roam(){
  const car=traffic.mine??traffic.riderPose();if(!car)return
  tours.start({id:'roam',roam:true,how:'car',until:'kerb',stops:nextRideStops(sights.places,car,visitedRideSights)},kitten.position)
}
const chauffeur={
  get kind(){const p=mode==='roof'&&traffic.riderPose();return p?traffic.mine?.kind??traffic.fleet[p.index]?.kind??null:null},
  // 'auto', 'self', 'driver' (nobody has taken the wheel yet), or null: not in a car.
  get who(){const {kind}=this;return !canChauffeur(kind)?null:lead.leads||tours.showing?'auto':traffic.mine?'self':'driver'},
  // The player takes the wheel. A ride without a goal is over then; a way to a place one has chosen stays on the map.
  yield(){if(tours.roams){tours.stop();film.stop();say(words.pilot.off,2.2)}else tours.pause()},
  set(want){
    const {who}=this
    if(!who){if(mode==='roof')say(words.pilot.not,2.6);return}
    want??=who==='auto'?'self':'auto'
    if(want===who)return
    if(want==='self'){if(who==='auto')this.yield();else if(traffic.takeWheel(city3))once('start',5.5);return}
    halting=false
    if(lead.paused||tours.held)tours.resume();else roam()
    if(lead.on)say(words.pilot[touchscreen?'on_touch':'on'],5)
  }}
// At the end of a way without a tour one look at the place as well.
const sightOf=p=>viewpoint(collision,geo.groundAt,p,(x,z)=>skin.trees.over(x,z,1e4))
tours.look=p=>{visitedRideSights.add(p.id);const until=elapsed+(p.fact?9:5);ui.guide.caption(p);film.start(sightOf(p));sightUntil=until}
let sightUntil=0
// It lies behind the landing stage of the iron bridge, its bow down the river.
if(place('ping')){const {x,z}=place('ping').pos;traffic.moor(river,{x:x+36.6,z:z+27.8,yaw:0})}
let endingCardAt=Infinity,barAt=0
const hunt=quest(places,sky,audio,words,say,store,(p,t)=>ui.cards.award(p,t),(here,all)=>{
  crew.both('cheer');crew.show('cheer')
  talk.tell(!all?'all_done':!here?'place_done':'found',-1,here?2:3)
})
const fx=effects(places)
fx.add(scene)
const updateLife=life(scene,places,(x,z,y)=>collision.floorHeight(x,z,y))
const streetGroup=place('street').group
const rain=streetGroup.children.find(o=>o.material?.defines?.PUDDLE)
const puddles=rain&&!lite?{list:marketMirror(scene,streetGroup),bounds:createPuddleBounds(rain)}:null
const visitors=online({url:gameUrl(location,query),store,words:words.online, // online
  me:()=>myPose(kitten,traffic,kitten.sitting&&ridePose,drone,crew.hero), // online
  on:{colors,count:text=>{$('company').textContent=text},visit:p=>{ // online
    const spot=visitGround(p,collision,kitten.position);if(!spot)return // online
    ui.close();drone.stop();ui.fly(false);traffic.dismount();traffic.finishRide();kitten.leaveRide();mode='walk' // online
    put(spot.x,spot.y,spot.z,spot.yaw)}}}) // online
const others=crowd({scene,camera,kitten,people,traffic,shadow,layer:$('talk'),words:words.online}) // online
const ink=mapInk({...city,roads},outlines,geo,coast,signposts)
const ui=panels(words,places,{...city,roads},kitten,{
  atlas:{ink,geo,labels:signposts,sights:sights?.places??[]},
  key,travel,get mouse(){return mouse},zoom:photo.fov,roll:photo.roll,time:setHour,
  look:(dx,dy)=>fingerLook(dx,dy),hour:()=>hour,save:()=>{takePhoto=true},pilot:who=>chauffeur.set(who),
  place(id){const p=sights.places.find(p=>p.id===id);if(p)ui.guide.card(p)},spot:(x,z)=>ui.guide.card(spotAt(x,z)),guide:()=>asked,
  online:visitors,live:()=>({route:lead.route(),players:visitors.players,who:['sai','sri','cat'][crew.who],friends:crew.feet,cars:traffic.drivers,fleet:traffic.fleet,count:traffic.count,kitten:{...at(kitten.position),yaw:kitten.yaw},drone:drone.on?{...at(drone.at),yaw:drone.yaw}:null}) // online
},book)
// What the panel of the guide shows and asks for.
function spotAt(x,z){const s=nets.feet().near(x,z,60).find(s=>nets.feet().way(s.edge).n);return {id:null,n:s?words.guide.near.replace('{s}',nets.feet().way(s.edge).n):words.guide.spot,door:[x,z],kerb:null}}
let reach=null
const rowing=()=>mode==='roof'&&traffic.mine?.kind==='boat'
const asked={places:sights.places,tours:words.guide.trips.map(t=>({...t,what:words.guide['trip_'+t.how].replace('{n}',t.stops.length)})),
  get state(){return lead.on||tours.tour?{name:nameOf(tours.place),paused:lead.paused||tours.held}:null},
  // Somebody in the boat is as good as on foot: from the nearest bank.
  get seated(){return mode==='roof'},get inCar(){return traffic.mine?.kind??null},
  // From here to there: on foot, and by car.
  far(p){
    const at=kitten.position,{seated}=asked
    if(!reach||Math.hypot(reach.x-at.x,reach.z-at.z)>8||reach.seated!==seated){
      const [x,z]=rowing()?lead.stand([at.x,at.z]):[at.x,at.z]
      reach={x:at.x,z:at.z,seated,
        foot:spread(nets.feet(),nets.feet().near(x,z,90).slice(0,12).map(s=>({edge:s.edge,at:s.at,cost:s.off}))),
        car:spread(nets.wheels(),nets.wheels().near(x,z,300).slice(0,40).map(s=>({edge:s.edge,at:s.at,cost:s.off/4})))}
    }
    const goals=(net,x,z,far)=>net.near(x,z,far).slice(0,8).map(s=>({edge:s.edge,at:s.at,cost:s.off})),[dx,dz]=p.tail?.[0]??p.door
    const walk=reach.foot.to(goals(nets.feet(),dx,dz,p.id?30:80)),k=lead.kerbOf(p)??p.door,car=reach.car.to(goals(nets.wheels(),k[0],k[1],p.kerb?12:200))
    return {walk:walk&&{metres:walk.metres,seconds:walk.metres/4.9},car:car&&{metres:car.metres,seconds:car.metres/8.2+(seated?8:26)}}
  },
  go(p,how){if(mode==='truck'){afterRide=()=>asked.go(p,how);return}tours.stop();if(rowing()&&how!=='car')dismount();if(!lead.go(p,how))say(words.guide.lost,4);else heard()},
  tour(id){if(mode==='truck'){afterRide=()=>asked.tour(id);return}const t=words.guide.trips.find(t=>t.id===id);if(rowing()&&t?.how!=='car')dismount();if(t){tours.start(t,kitten.position);heard()}},
  stop(){tours.stop()},resume(){tours.resume()},skip(){tours.skip()},faster(){lead.faster()},arrive(){lead.arrive()}}
let afterRide=null
const heard=()=>{try{store?.setItem('yi-peng-guide','1')}catch{}}
audio.changed=()=>ui.setAudio(audio.heard)
audio.changed()
const at=({x,z})=>({x,z})
const mini=miniMap($('mini'),mapTiles(ink),geo,places,words.near,words.places,traffic,sights?.places)
const meter=frameMeter($('fps'),words.fps,()=>({quality:quality.state().name,cars:active}),store)
$('fps').title=words.keys.fps
function say(text,seconds=3){
  $('toast').textContent=text
  toastUntil=elapsed+seconds
}
function start(){
  if(!ready){queued=true;return}
  if(started) return
  started=true
  if(document.documentElement.dataset.alone===undefined)visitors.start() // online
  quality.start()
  crew.start(kitten.position)
  talk.tell('start',-1,2)
  waterCheck=0
  $('welcome').hidden=true
  $('play').hidden=false
  document.body.classList.add('playing')
  if(touchscreen)stayAwake()
  else mouse.take()
  introTime=elapsed
  // The first look is over the shoulder, at the gate. Whoever prefers the view from above gets there from it.
  if(prefersHigh)riseAt=elapsed+(touchscreen?1.4:.1)
}
// A phone dims after half a minute without a touch. Not in the middle of a walk, please.
const touchscreen=document.body.classList.contains('touch')
function stayAwake(){if(started&&!document.hidden)navigator.wakeLock?.request('screen').catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(touchscreen)stayAwake()})
// Somebody else is played, or the view changes: main things of a walk that a key, a button or a tap can ask for.
let prefersHigh=(store?.getItem('yi-peng-view')??(touchscreen?'high':'behind'))==='high',riseAt=Infinity,callAt=0
function lookFrom(high){
  riseAt=Infinity
  if(view.high===high)return
  view.change(()=>{view.high=high})
  prefersHigh=high
  try{store?.setItem('yi-peng-view',high?'high':'behind')}catch{}
}
// Back to the usual angle behind whoever is played.
function focus(){view.change(()=>{view.yaw=kitten.yaw;view.pitch=.15;view.zoom=3.35;view.steep=HIGH.pitch;view.range=HIGH.range})}
function become(who){
  if(mode!=='walk')return
  if(drone.on){if(!drone.coming)fly();if(who===crew.who)return}
  if(who===crew.who){focus();return}
  const spot=crew.take(who,kitten)
  if(!spot)return
  trip.stop()
  view.change(()=>{
    kitten.body=who===CAT?BODIES.cat:BODIES.granny
    view.tall=who!==CAT
    kitten.setPosition(spot.x,spot.y,spot.z,spot.yaw)
  })
  ring.add(spot,{from:.2,to:.95,seconds:.7})
  talk.tell('take_'+['sai','sri','cat'][who],who,2)
}
// The kitten meows, a granny calls. Paw prints show the way to the nearest lantern that is still missing here, or to the red truck.
function call(){
  if(mode!=='walk'||drone.on||elapsed<callAt)return
  callAt=elapsed+CALL
  const {who}=crew,pos=kitten.position,left=nearby?.items.filter(m=>m.model)??[]
  if(who===CAT){audio.meow();kitten.idleTime=0}
  else crew.show(who===SAI?'film':'wave',2.2)
  for(let i=0;i<3;i++)ring.add(pos,{from:.3,to:3.4,seconds:1,delay:i*.17,color:'#ffb055'})
  const to=left.length&&nearby.pos.distanceTo(pos)<155?left.map(m=>m.pos).reduce((a,b)=>a.distanceToSquared(pos)<b.distanceToSquared(pos)?a:b):nearby?.stop
  const shown=to&&paws.show(pos,to)
  talk.tell((shown?left.length?'way_':'truck_way_':'call_')+['sai','sri','cat'][who],who,2)
}
const CALL=8
// The first W, A, S or D on a roof takes the wheel, and the same keys drive from then on. E brings the car to a stand before
// anybody gets off, out of the air as well.
const sawRed=traffic.crossings?redWatch(traffic.crossings):()=>false
let halting=false,shaken=0,angry=null,lowAt=0,hornTold=0,sprung=false,inTheAir=false
const against=againstOneWay(nets.wheels())
const told=new Set()
const once=(name,seconds)=>{if(!told.has(name)){told.add(name);say(words.drive[name+(touchscreen?'_touch':'')],seconds)}}
let passed=false,passTold=0
function drive(dt,input){
  const idle=drone.on||ui.open,asked=!idle&&Boolean(input.x||input.z),led=lead.leads&&lead.stage==='drive'
  if(!traffic.mine){
    if(!(asked||led)||!traffic.takeWheel(city3))return traffic.riderPose()
    if(!led)talk.tell('drive',-1,2)
  }
  const car=traffic.mine,plane=car.kind==='plane',floats=plane||car.kind==='tuktuk'
  if(!led||halting)rideSong.finish()
  const high=!idle&&(keys.has('Space')||ui.touch.jump),low=!idle&&(keys.has('KeyQ')||ui.touch.lower),was=car.air
  // Q: over whoever is in the way. A tuk-tuk leaps from the ground as well.
  const spring=!led&&!idle&&!plane&&car.kind!=='boat'&&!car.air&&(keys.has('KeyQ')||ui.touch.dash);if(spring&&!sprung)car.hop();sprung=spring
  if(car.leap&&!inTheAir){audio.dash?.();talk.tell('hop',-1,1)}inTheAir=Boolean(car.leap)
  if(!led&&!plane&&car.kind!=='boat'&&!car.air&&against(car,dt)&&!talk.tell('wrong_way',-1,2))say(words.drive.wrong,3)
  if(!led)once(car.kind==='boat'||floats?car.kind:'start',5.5)
  if(halting&&(asked||high||low))halting=false
  const still=Math.abs(car.speed)<.8
  if(led&&!halting)for(let i=0;i<lead.pace&&traffic.mine===car;i++){
    const guided=lead.drive(dt,car,{...input,turn:input.x,sway:input.x,gas:input.z,fast:input.z>0,hop:input.jump})
    if(!guided?.rail)car.step(dt,guided??{hand:!car.air})
  }
  else car.step(dt,idle?{hand:!car.air}:halting?{gas:still?0:-Math.sign(car.speed),hand:true,down:1}
    :{gas:input.z,turn:input.x,hand:high&&!floats,up:Number(floats&&high),down:Number(floats&&low)})
  car.x=clamp(car.x,LIMITS[0],LIMITS[2]);car.z=clamp(car.z,LIMITS[1],LIMITS[3])
  rideStarField.update(led&&!halting?(car.kind==='tuktuk'?rideSong.rail:lead.leg?.rail):null,car,elapsed)
  traffic.follow(camera.position)
  if(car.air&&!was)talk.tell(plane?'fly':'lift',-1,2)
  // When the granny at the wheel passes somebody, she says so. Not every time.
  const passes=led&&lead.passing;if(passes&&!passed&&elapsed>passTold){passTold=elapsed+40;talk.tell('pass',-1,1)}passed=passes
  if(plane){
    if(!car.air&&car.speed>WINGS.lift&&!high)once('plane_up',3)
    if(car.held&&elapsed>lowAt){lowAt=elapsed+6;say(words.drive.no_strip,3)}
    if(car.touch){audio.bump(1.5+car.touch);shaken=.14}
  }
  if(car.hit>2.2){
    audio.bump(car.hit);shaken=Math.min(1,car.hit/11)
    if(car.hit>5&&!led)talk.tell('bump',-1,2)
    if(touchscreen)navigator.vibrate?.(Math.min(60,car.hit*6))
    // Whoever was run into says so.
    const other=traffic.nearestVehicle(car.x+car.hx*2,car.z+car.hz*2,2.6)
    if(other&&!angry)angry={kind:other.kind,at:elapsed+.45}
  }
  if(angry&&elapsed>angry.at+2.5)angry=null
  else if(angry&&!angry.done&&elapsed>angry.at){angry.done=true;audio.honk(angry.kind)}
  if(!car.air&&sawRed(car,traffic.lights?.time??0))talk.tell('red',-1,2)
  if(car.wet&&car.kind!=='boat')say(words.drive.water,1.6)
  // Before a low bridge the boat stands still, and somebody has to say why.
  if(car.kind==='boat'&&input.z>0&&Math.abs(car.speed)<1.4&&elapsed>lowAt&&geo.onRoad(car.x+car.hx*12,car.z+car.hz*12,3)){lowAt=elapsed+6;say(words.drive.low,3)}
  if(halting){
    if(!car.air&&still){halting=false;if(dismount()!==false)return null}
    if(car.air&&!car.free&&car.vy>-.4&&car.height<14){halting=false;say(words.drive.no_ground,2.6)}
  }
  return traffic.riderPose()
}
// The tuk-tuk comes down from the sky, onto the nearest open spot in front of whoever called.
function summon(){
  if(mode!=='walk'||drone.on)return
  const {x,y,z}=kitten.position,level=collision.floorHeight(x,z,y+.4)?.y??y,yaw=view.yaw
  for(const far of [3.4,4.6,6.5])for(const turn of [.6,-.6,1.25,-1.25,0,2.3,-2.3,Math.PI]){
    const px=x+Math.sin(yaw+turn)*far,pz=z+Math.cos(yaw+turn)*far,floor=city3.floor(px,pz,level+1)
    if(floor===null||Math.abs(floor-level)>.9||roofs(px,pz,floor+3)>floor+.8)continue
    // Not onto somebody's head.
    if(crew.feet.some(p=>Math.hypot(p.x-px,p.z-pz)<2.5))continue
    if([-1,0,1].some(o=>{
      const p={x:px+Math.sin(yaw)*o,y:floor,z:pz+Math.cos(yaw)*o},q=city3.aside(p,.85)
      return Math.hypot(q.x-p.x,q.z-p.z)>.05
    }))continue
    if(traffic.summon(city3,{x:px,y:floor+13,z:pz,yaw})){
      called=true;try{store?.setItem('yi-peng-tuktuk','1')}catch{}
      say(words.drive.coming,3.2);talk.tell('tuktuk',-1,2)
      ring.add({x:px,y:floor,z:pz},{from:2.1,to:.5,seconds:1.6,color:'#ffcf7a'})
    }
    return
  }
  say(words.drive.no_room,2.6)
}
// Puts whoever is played somewhere else, and the others beside.
function put(x,y,z,yaw){
  waterCheck=0
  tours.stop();film.stop();ui.guide.caption(null)
  trip.stop();view.cut()
  view.yaw=yaw
  kitten.setPosition(x,y,z,yaw)
  crew.gather(kitten.position,yaw)
}
function setHour(t){hour=t;light.hour(t)}
function arrive(p){
  // What they said at the last place stays there. A talk on the way goes on.
  if(mode!=='truck')talk.hush()
  const mark=p.marks.find(m=>m.name==='SPAWN')
  view.pitch=.15
  kitten.leaveRide()
  traffic.finishRide()
  mode='walk'
  put(...p.spawn.toArray(),mark?.yaw??-Math.PI/2)
  // What was too much for the chip at the last place may be fine at this one.
  quality.offer(innerWidth)
  say(p.root?words.places[p.id]:words.coming)
  // Asked for during the ride: from here on.
  $('blink').classList.remove('shut')
  if(afterRide){const go=afterRide;afterRide=null;go()}
}
function travel(origin,destination){
  const ride=traffic.beginRide([origin.stop.x,origin.stop.z],destination.id,70)
  if(!ride.active){arrive(destination);return}
  tours.stop()
  mode='truck';rideCam=chase(camera,collision);rideDestination=destination
  talk.hush();talk.tell('truck',-1,2)
}
// The drone starts beside the kitten. From the roof of a car it films that car, as in the traffic map of the city.
let ridePose=null
function fly(){
  if(drone.on){
    if(drone.coming)return
    if(mode==='walk')drone.land(kitten.position,view.yaw,view.pose)
    else{drone.stop();rideCam=chase(camera,collision)}
    ui.fly(false)
    return
  }
  keys.clear();trip.stop()
  const riding=mode==='roof'||mode==='truck'
  // Over the walking street hang strings of lanterns, up to nine metres high.
  const strings=contains(place('street').rect,kitten.position.x,kitten.position.z)
  drone.launch(kitten.position,view.yaw,riding?{pose:()=>ridePose}:null,strings?10.5:0)
  if(!riding)kitten.idleTime=Math.max(kitten.idleTime,4.5)
  ui.fly(true)
  if(!riding)talk.tell('drone',-1,2)
  say(touchscreen?words.drone.up_touch:words.drone.up,4.5)
}
function dismount(){
  const pos=kitten.position,{radius}=kitten.body,level=traffic.mine?.y??geo.groundAt(pos.x,pos.z),boat=traffic.mine?.kind==='boat'
  let found=false,far=null
  if(traffic.mine?.air){const p=lead.landing();if(!p)return false;pos.set(p.x,p.y,p.z);found=true}
  // Beside the car where there is room, as low as the road the car is on.
  for(const p of traffic.doorsteps(radius+.12)){
    if(found)break
    const floor=collision.floorHeight(p.x,p.z,pos.y+.25)
    if(!floor||!floor.scene&&geo.isWater(p.x,p.z)||Math.abs(floor.y-level)>(boat?1.75:1.2))continue
    const at=new T.Vector3(p.x,floor.y,p.z)
    if(collision.resolve(at,new T.Vector3(),radius).position.distanceTo(at)<.05){pos.copy(at);found=true;break}
  }
  // Nobody jumps into the river, and nobody has to row to the bank first: from the middle it is one step onto the nearest one.
  if(boat&&!found){
    const [x,z]=lead.stand([pos.x,pos.z]);far=Math.atan2(x-pos.x,z-pos.z)
    pos.set(x,collision.floorHeight(x,z,1500)?.y??0,z)
  }
  traffic.dismount()
  rideSong.finish()
  rideStarField.update(null,null)
  kitten.leaveRide()
  mode='walk';halting=false
  if(far!==null){traffic.boatHome();say(words.drive.landed,3)}
  if(tours.roams)tours.stop()
  const floor=collision.floorHeight(pos.x,pos.z,pos.y+.25)
  if(!floor||geo.isWater(pos.x,pos.z))return arrive(nearby)
  kitten.setPosition(pos.x,floor.y,pos.z,far??kitten.yaw)
  view.yaw=kitten.yaw
  if(far!==null){view.cut();crew.gather(kitten.position,far);waterCheck=0;quality.offer(innerWidth)}
}
function use(){
  if(drone.on){
    const id=drone.candidate
    if(drone.following)drone.follow(null)
    else if(id!==null)drone.follow({pose:()=>traffic.pose(id)})
    return
  }
  if(mode==='truck'){traffic.skipRide();arrive(rideDestination);return}
  if(mode==='roof'){
    const car=traffic.mine
    // Off the ride without a goal: the car stops, and then one gets off.
    if(tours.roams){tours.stop();film.stop();if(car&&Math.abs(car.speed)>1.2){halting=true;return}}
    else if(lead.leads){tours.pause();return}
    if(car?.kind==='plane'&&car.air)say(words.drive[touchscreen?'first_touch':'first'],4)
    else if(car&&!rowing()&&(car.air||Math.abs(car.speed)>1.2))halting=!halting
    else dismount()
    return
  }
  if(mode!=='walk')return
  const {x,z}=kitten.position
  const origin=places.find(p=>Math.hypot(x-p.stop.x,z-p.stop.z)<5.5)
  if(origin){ui.ride(origin);return}
  const hit=traffic.nearestVehicle(x,z)
  if(hit&&traffic.mount(hit.index)){
    mode='roof'
    rideCam=chase(camera,collision)
    halting=false
    const aboard=boardingAction({hasGoal:lead.on,paused:lead.paused})
    if(aboard==='resume')lead.resume()
    else if(aboard==='roam')roam()
    if(hit.kind!=='boat')once('offer',4)
    talk.tell(hit.kind==='boat'||hit.kind==='plane'||hit.kind==='scooter'?hit.kind:hit.kind==='songthaew'?'truck':'inside',-1,2)
  }
}
function key(name){
  if(!started)start()
  if(name==='escape'){
    if(ui.open)ui.close()
    else if(mode==='photo')key('photo')
    else if(drone.on)fly()
    else if(mode==='truck'||mode==='roof')use()
    else ui.help()
    return
  }
  if(name==='map'||name==='help'||name==='album'){keys.clear();ui[name]();return}
  if(name==='guide'){keys.clear();if(!ui.open&&(lead.paused||tours.held))tours.resume();else ui.guide.list();return}
  if(name==='faster'){lead.faster();return}
  if(name==='pilot'){if(!ui.open)chauffeur.set();return}
  if(name==='sound'){
    say(audio.toggle()?words.sound_on:words.sound_off,1.5)
    return
  }
  if(name==='fps'){meter.toggle();return}
  if(name==='friends'){keys.clear();ui.friends();return}
  if(ui.open) return
  if(name==='ride-exit'){
    // The small exit asks to stop and get out, even while a guide holds the wheel.
    if(mode==='roof'&&lead.leads)chauffeur.yield()
    use();return
  }
  if(name in ROLES)become(ROLES[name])
  else if(name==='who')become((crew.who+1)%3)
  else if(name==='view'){if(mode==='walk'&&!drone.on){lookFrom(!view.high);say(view.high?words.view.high:words.view.behind,1.8)}}
  else if(name==='focus'){if(mode==='walk'&&!drone.on)focus()}
  else if(name==='call'){if(traffic.mine&&mode==='roof'){audio.honk(traffic.mine.kind);if(!rowing()){traffic.honk();if(traffic.mine.kind!=='plane'&&elapsed>hornTold){hornTold=elapsed+45;talk.tell('horn',-1,1)}}}else call()}
  else if(name==='tuktuk')summon()
  else if(name==='drone'){
    if(mode==='walk'||mode==='roof'||mode==='truck')fly()
  }else if(name==='time'){
    setHour(nextHour(hour))
    say(Object.values(words.time)[hour],1.5)
  }else if(name==='use')use()
  else if(name==='photo' && mode!=='finale'){
    if(mode==='photo'){
      mode=returnMode
      $('photo').hidden=true;$('play').hidden=false
      document.body.classList.remove('shooting')
      photo.fov(viewAngle(camera.aspect))
    }else{
      returnMode=mode;mode='photo';photo.enter()
      document.body.classList.add('shooting')
      $('play').hidden=true
      ui.photo()
    }
  }
}
$('start').onclick=start
const ROLES={cat:CAT,sai:SAI,sri:SRI}
const shortcuts={Digit1:'cat',Digit2:'sai',Digit3:'sri',Digit4:'drone',KeyV:'view',KeyC:'focus',KeyR:'call',KeyO:'friends',KeyE:'use',KeyM:'map',KeyB:'album',KeyH:'help',KeyP:'photo',KeyN:'sound',KeyF:'drone',KeyG:'tuktuk',KeyI:'fps',KeyJ:'guide',KeyK:'faster',KeyX:'pilot',Escape:'escape'}
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey) return
  if(!started)start()
  if(e.repeat)return
  if(ui.cards.turn(e.code)){e.preventDefault();return}
  if(ui.open&&!shortcuts[e.code])return
  if(e.code==='Space'&&mode==='photo'){
    e.preventDefault();$('photo').hidden=!$('photo').hidden;return
  }
  if(e.code==='Enter'&&mode==='photo'){takePhoto=true;return}
  if(e.code==='KeyT'){
    e.preventDefault();key(mode==='roof'?'pilot':'time');return
  }
  if(shortcuts[e.code]&&!(mode==='photo'&&e.code==='KeyE')){
    e.preventDefault()
    key(shortcuts[e.code])
    return
  }
  if(!ui.open)keys.add(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>keys.clear())
const canvas=$('world')
// One finger or the mouse looks around, two fingers move the camera nearer or farther. The distances are measured here:
// Safari on a phone reports no movementX for a finger.
const fingers=new Map()
let looked=-9,tapped=0
function lookBy(dx,dy){
  looked=elapsed
  if(mode==='photo')return photo.move(dx,dy)
  if(drone.on)return drone.turn(dx,dy)
  if(mode==='roof'||mode==='truck')return rideCam.turn(dx,dy)
  view.turn(dx,dy)
}
const fingerLook=(dx,dy)=>lookBy(dx*FINGER[0],dy*FINGER[1])
function nearer(d){
  if(mode==='photo')photo.fov(camera.fov+d*.025)
  else if(drone.on)drone.wheel(d)
  else view.nearer(d)
}
canvas.onpointerdown=e=>{
  if(!started||mouse.held)return
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:performance.now(),far:0,alone:!fingers.size})
}
// A short tap that has not moved: on somebody of the crew, to play that one; from above also on the ground, to walk there.
canvas.onpointerup=e=>{
  const f=fingers.get(e.pointerId)
  if(!f||!f.alone||f.far>9||e.button>0||ui.open)return
  const u=e.clientX/innerWidth*2-1,v=1-e.clientY/innerHeight*2,quick=performance.now()-f.t<330&&mode==='walk'&&!drone.on
  const who=quick?crew.under(u,v):null
  if(who!==null){become(who);return}
  if(e.pointerType==='mouse')mouse.take()
  // Two quick taps of a finger: the camera behind the hero.
  else if(quick&&!view.high){const t=performance.now();if(t-tapped<340){tapped=0;focus()}else tapped=t}
  if(!view.high||!quick)return
  const spot=pick(camera,u,v,kitten.position.y,floorAt)
  if(!spot)return
  trip.go(spot);ring.add(spot,{from:.75,to:.16,seconds:.55})
}
canvas.onpointermove=e=>{
  const spot=fingers.get(e.pointerId)
  if(!spot)return
  const {x,y}=spot,other=[...fingers.values()].find(f=>f!==spot)
  spot.x=e.clientX;spot.y=e.clientY
  spot.far=Math.max(spot.far,Math.hypot(spot.x-spot.x0,spot.y-spot.y0));if(other)spot.alone=other.alone=false
  if(other)nearer((Math.hypot(x-other.x,y-other.y)-Math.hypot(spot.x-other.x,spot.y-other.y))*2.6)
  else if(e.pointerType==='mouse'){lookBy(...mouse.grip(spot.x-x,spot.y-y));if(spot.far>60)mouse.dragged()}
  else fingerLook(spot.x-x,spot.y-y)
}
canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
canvas.oncontextmenu=e=>e.preventDefault()
// Turned by the mouse the camera of a ride stays where it is; a finger lets go, and it swings back behind the car.
const WALK=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const mouse=mouseLook(canvas,{store,turn:lookBy,
  // Seen from above the mouse points at the ground, and a photo has its sliders.
  allowed:()=>started&&!ui.open&&(mode==='walk'?drone.on||!view.high:mode==='roof'||mode==='truck'),
  walking:()=>WALK.some(k=>keys.has(k)),
  changed:held=>document.body.classList.toggle('held',held),
  told(held){if(held)say(words.mouse.held,3);else if($('toast').textContent===words.mouse.held)toastUntil=0},
  asked:()=>say(words.mouse.ask,2.5),
  press:()=>{if(prompt)key('use')}})
canvas.onwheel=e=>nearer(e.deltaY)
function savePNG(){
  canvas.toBlob(blob=>{
    if(!blob)return
    const link=document.createElement('a')
    link.download='yi-peng-'+Date.now()+'.png'
    link.href=URL.createObjectURL(blob)
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  },'image/png')
}

// A high pass from the ridge, a turn over the moat, then the west-facing gate.
const v=(x,y,z)=>new T.Vector3(x,y,z)
const landing=view.pose(),spawn=kitten.position
const track=new T.CatmullRomCurve3([v(-6560,1090,-1770),v(-4470,770,-1380),v(-560,620,-1580),v(1320,420,-620),v(1160,201,110),v(896,71,78),v(spawn.x+26,16,spawn.z+1),landing.eye])
const aim=new T.CatmullRomCurve3([v(0,90,100),v(140,15,60),v(790,0,60),v(790,0,60),v(790,10,60),v(790,4,60),v(778,4,60),landing.target])
// Finish the broad skyline under the welcome screen, before the first flight.
// Near shop detail still streams in small batches along the player's route.
await gate.step('houses')
while(old.pending){old.more(40);await gate.part(0)}
for(let i=0;i<15&&buildings.pending;i++){
  buildings.more((lite?1100:2250)/15)
  await gate.part((i+1)/15)
}
let westward=false,wide=0
let last=performance.now(),nearWater=null,waterCheck=0,active=0,hinted=false,offered=false,called=false,moored=false,showed=false
const qa=query.has('inspect')?{scene,camera,kitten,granny:people.pair[0],people,crew,talk,canopy,quality,places,geo,old,hills,forest,traffic,drone,mini,meter,gate,collision,buildings,light,renderer,tiles,sky,keys,skin,hunt,port,satellite,ui,key,travel,arrive,audio,
  online:visitors,crowd:others, // online
  get elapsed(){return elapsed},get active(){return active},get mode(){return mode},
  setHour,travel,guide:lead,tours,chauffeur,film,way,sights,nets,view,become,call,lookFrom,trip,paws,rideNotes:rideStarField,rideTune:rideSong, face(angle){view.yaw=angle},
  setView(eye,target){start();mode='fixed';camera.position.set(...eye);camera.lookAt(...target)},
  walk(x,y,z,angle){start();mode='walk';waterCheck=0;kitten.setPosition(x,y,z,angle);if(angle!==undefined)view.yaw=angle},
  tick(ms=16.667){frame(last+ms)}, seek(t){elapsed=t;waterCheck=0},start}:null
const facing=new T.Vector3(),toTheRight=new T.Vector3(),onFoot=[null],pace=pacer()
// Whom an aircraft has to look out for: the one who is played, both grannies, whoever is there online, and what one of us drives or has left there.
const inTheWay=()=>!started?[]:[mode==='walk'?kitten.position:null,...crew.feet,...others.near,...traffic.own.map(o=>o.car.height>8?null:o.car)].filter(Boolean)
let waits=-1
let gamepadYDown=false
// The floor of the car under the kitten. It sits 1.1 m behind the middle of a red truck's roof.
function under(pose){
  const kind=pose.kind??(pose.index===undefined?'songthaew':traffic.fleet[pose.index].kind),open=kind in SEAT_BACK&&kind!=='scooter',back=SEAT_BACK[kind]??0
  const rise=pose.car?pose.car.air?0:-Math.tan(pose.car.pitch):pose.rise??0,at=pose.floor??{x:pose.x+back*pose.hx,y:pose.y-ROOF_HEIGHT[kind]+back*rise,z:pose.z+back*pose.hz}
  return {...at,hx:pose.hx,hz:pose.hz,rise,open,kind}
}
function frame(now){
  if(!manual) requestAnimationFrame(frame)
  if(!manual && document.hidden) {last=now;return}
  if(!manual && !pace.due(now))return
  const delta=now-last
  if(quality.lite && delta<32) return
  // Keep the occupied vehicle in the simulation while riding on its roof.
  if(!started)quality.check(delta)
  else if((!quality.running||mode!=='roof'||traffic.mine)&&!ui.open)quality.frame(delta)
  last=now
  meter.frame(now)
  const dt=Math.min(.065,Math.max(.001,delta*.001))
  elapsed+=dt
  light.u.clockTime.value=elapsed
  photoStep(dt)
  // Cars give way to the kitten and to both grannies. A photo stops the traffic.
  onFoot[0]=mode==='walk'&&started?kitten.position:null
  // Whoever is led along a street does not run after the cars in it.
  traffic.runner=onFoot[0]&&!drone.on&&!ui.open&&!lead.leads?kitten:null
  traffic.clear=onFoot[0]&&!drone.on&&!film.on?view.focus:null
  traffic.walkers=onFoot[0]?onFoot.concat(crew.feet):crew.feet
  if(others.near.length)traffic.walkers=traffic.walkers.concat(others.near) // online
  active=traffic.update(mode==='photo'?0:dt,camera)
  sky.update(elapsed,dt)
  if(!started){
    if(audio.started&&!document.hidden) audio.update(dt,{title:true,place:null,hour})
    kitten.animate(dt,0,true,false)
    const k=clamp(elapsed/15,0,1)
    const t=k<.83?k:.83+.17*(1-(1-(k-.83)/.17)**2)
    camera.position.copy(track.getPoint(t))
    camera.lookAt(aim.getPoint(t))
  } else {
    ui.cards.tick(elapsed)
    if(elapsed>=endingCardAt&&!ui.open&&mode==='walk'){
      endingCardAt=Infinity
      keys.clear()
      ui.cards.sea()
    }
    const held=(a,b)=>Number(keys.has(a)||keys.has(b))
    const y=gamepadY(Array.from(navigator.getGamepads?.()??[]).find(Boolean),gamepadYDown);gamepadYDown=y.down
    if(y.pressed&&mode==='roof')key('pilot')
    mouse.step()
    if(rideCam)rideCam.steady=mouse.held
    if(touchscreen&&mode==='walk'&&!drone.on&&!ui.open&&elapsed-looked>1.1&&!fingers.size)
      if(!view.high)view.yaw+=drift(view.yaw,kitten.yaw,ui.touch.power*(ui.touch.run?1.5:1),dt)
    if(touchscreen)ui.hints(elapsed-introTime,looked>0)
    const input={x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+ui.touch.x,
      z:held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+ui.touch.z,cameraYaw:view.yaw,
      run:held('ShiftLeft','ShiftRight')||ui.touch.run,jump:keys.has('Space')||ui.touch.jump,dash:keys.has('KeyQ')||ui.touch.dash}
    let motion={}
    const pos=kitten.position,flying=drone.on&&mode!=='photo'&&mode!=='finale',rest={x:0,z:0,cameraYaw:view.yaw}
    nearby=places.reduce((a,b)=>a.pos.distanceToSquared(pos)<b.pos.distanceToSquared(pos)?a:b)
    const local=nearby.pos.distanceTo(pos)<155
    const score=$('score')
    if(rideSong.rail&&(mode!=='roof'||rideSong.rail!==lead.leg?.rail)){rideSong.finish();rideStarField.clear()}
    const wheel=mode==='roof'&&!flying?traffic.mine:null
    score.hidden=!wheel&&(!local||mode!=='walk'||flying)
    if(!score.hidden) {
      const text=wheel?words.drive[wheel.air?'high':'speed'].replace('{v}',wheel.kmh).replace('{h}',Math.round(wheel.height))+'  ·  ★ '+(wheel.kind==='tuktuk'?rideSong.count:rideStarField.count)+(rideSong.goal?'  ·  '+rideSong.goal:'')
        :words.places[nearby.id]+' · '+(nearby.root?nearby.count+' / 5':words.coming)
      if(score.textContent!==text)score.textContent=text
    }
    prompt=null
    if(!ui.open){
      // A hand on the stick, and the player leads again. The way stays where it is.
      if(mode==='walk'&&(input.x||input.z||input.jump||input.dash)&&!flying&&(lead.leads||tours.showing||film.on)){if(lead.leads||tours.showing)chauffeur.yield();film.stop();sightUntil=0;ui.guide.caption(null)}
      if(mode==='walk'||mode==='roof'){lead.update(dt,mode);tours.update(dt)}
      if(sightUntil&&elapsed>sightUntil){sightUntil=0;film.stop();ui.guide.caption(null)}
      if(mode==='walk'){
        if(elapsed>=riseAt)lookFrom(true)
        if(input.x||input.z||input.jump||flying)trip.stop()
        const steer=way=>{const s=Math.sin(view.yaw),c=Math.cos(view.yaw);input.x=way.z*s-way.x*c;input.z=way.x*s+way.z*c;input.run=way.run}
        let led=lead.walk(dt,pos,Math.hypot(kitten.velocity.x,kitten.velocity.z));const step=led??trip.step(pos,dt)
        if(step)steer(led||!input.run?step:{...step,run:true})
        motion=kitten.update(dt,flying&&!led?rest:input,collision)
        // Faster: the same steps, several in one picture, and the others come along.
        for(let i=1;led&&i<lead.pace;i++){
          crew.update(dt,pos,view.yaw);led=lead.walk(dt,pos,Math.hypot(kitten.velocity.x,kitten.velocity.z));if(led){steer(led);motion=kitten.update(dt,input,collision)}
        }
        if(led&&!view.high&&!flying&&elapsed-looked>1.7){
          // The view follows whoever is led, slowly, and looks a little ahead round the corner.
          const l=lead.leg,q=l?.path&&along(l.path,l.d+5.5);if(q){const off=Math.atan2(q.x-pos.x,q.z-pos.z)-view.yaw,turn=Math.atan2(Math.sin(off),Math.cos(off));view.yaw+=clamp(turn*(1-Math.exp(-dt*1.9*Math.sqrt(lead.pace))),-1.15*dt*lead.pace**.6,1.15*dt*lead.pace**.6)}
        }
        if(motion.dashed)audio.dash()
        if(motion.water&&!led){trip.stop();if(!talk.tell('water'))say(words.water,1.5)}
        view.look(dt)
        const {x,z}=pos
        if(!flying&&!lead.leads&&!film.on){
          if(places.some(p=>Math.hypot(x-p.stop.x,z-p.stop.z)<5.5))prompt=words.ride
          else{const near=traffic.nearestVehicle(x,z);if(near)prompt=near.kind==='boat'?words.drive.board:near.kind==='plane'?words.drive.fly:words.hop}
          if(traffic.waiting!==waits){waits=traffic.waiting;if(waits>=0&&!prompt)say(words.waits,2.2)}
        }
      }else if(mode==='roof'||mode==='truck'){
        const truck=mode==='truck'
        const pose=ridePose=truck?traffic.updateRide(dt):drive(dt,input)
        if(mode==='walk')rideCam=null
        else if(!pose)dismount()
        else if(truck&&!pose.active)arrive(rideDestination)
        else{
          // A cut in the film of the ride: dark for a moment.
          if(truck){if(pose.leapt){rideCam=chase(camera,collision);hills.finish(pose.x,pose.z)}$('blink').classList.toggle('shut',pose.gap!==null&&pose.gap<.42)}
          kitten.setRidePose(pose,Math.atan2(pose.hx,pose.hz))
          kitten.animate(dt)
          rideCam(dt*(lead.leads&&!truck?Math.min(3,lead.pace):1),pose,truck,traffic.mine,lead.leads&&lead.stage==='drive')
          if(shaken>.01){
            shaken*=Math.exp(-dt*7)
            camera.position.y+=shaken*.16*Math.sin(elapsed*47);camera.rotation.z+=shaken*.02*Math.sin(elapsed*39)
          }
          prompt=truck?words.ride_skip:halting?words.drive.halting:traffic.mine?.kind==='boat'?words.drive.ashore:traffic.mine?.air?words.drive.land:traffic.mine?.kind==='plane'?words.drive.off:words.ride_off
        }
        if(mode==='walk')ridePose=null
        else if(lead.leads&&!tours.roams)prompt=null
      }else if(mode==='photo'){
        photo.update(dt,input,held('KeyE','PageUp')-held('KeyQ','PageDown')+Number(ui.touch.jump)-Number(ui.touch.lower))
      }else if(mode==='finale'){
        kitten.animate(dt)
        if(ending(dt)){
          kitten.idleTime=0
          hunt.state.finish();mode='walk';ending=null
          $('tools').hidden=false
          document.body.classList.remove('film')
          say(words.end,6)
          endingCardAt=toastUntil
        }
      }
    }
    if(flying&&!ui.open){
      const up=held('Space','PageUp')-held('KeyQ','PageDown')+Number(ui.touch.jump)-Number(ui.touch.lower)
      const still=drone.update(dt,input,up)
      prompt=drone.following?words.drone.free:drone.candidate===null?null:words.drone.follow
      if(!still)ui.fly(false)
    }
    const trigger=hunt.update(pos,elapsed,dt,mode==='walk'&&!ui.open&&!drone.on)
    if(trigger){
      setHour(1)
      mode='finale'
      $('tools').hidden=true
      document.body.classList.add('film')
      const seat=people.placements.finale
      crew.finale();talk.hush()
      kitten.body=BODIES.cat;view.tall=false
      trip.stop();view.cut();view.yaw=seat.yaw
      kitten.setPosition(...seat.kitten.toArray(),seat.yaw)
      kitten.idleTime=6
      ending=finale(camera,trigger,sky,words,say,seat)
      ending(0)
    }
    if(audio.started&&!document.hidden){
      const movement=mode==='photo'?returnMode:mode
      const beach=nearby.id==='sea'&&geo.shore(pos.x,pos.z)<25
      const water=waterCheck===0?geo.proximity(flying?drone.at:pos,85):nearWater
      const over=flying?places.reduce((a,b)=>a.pos.distanceToSquared(drone.at)<b.pos.distanceToSquared(drone.at)?a:b):nearby
      audio.update(dt,{
        place:mode==='finale'?'doisuthep':over.id,hour,
        found:places.reduce((total,p)=>total+p.count,0),finale:mode==='finale',
        riding:movement==='truck'||movement==='roof',wheel:Boolean(traffic.mine),
        speed:motion.speed??0,grounded:motion.grounded??false,
        surface:beach?'sand':'stone',
        river:water===-1.4?.8:0,sea:water===-2?1:0
      })
    }
    const hand=mode==='roof'?traffic.mine:null
    audio.drive(hand&&!ui.open?{kind:hand.kind,speed:hand.speed,gas:drone.on?0:input.z,slide:hand.slide,lamps:hand.lamps,air:hand.air,thrust:hand.thrust}:null)
    audio.aircraft(port.sounds(camera.position,toTheRight.setFromMatrixColumn(camera.matrixWorld,0),elapsed))
    ui.wheel(hand&&!drone.on?hand.kind:null);ui.pilot(drone.on?null:chauffeur.who)
    ui.prompt(prompt);ui.act({word:prompt,photo:mode==='photo',drone:drone.on,ride:mode==='roof'||mode==='truck',led:lead.leads&&lead.stage==='drive',kind:traffic.mine?.kind})
    ui.crew(drone.on?'drone':['sai','sri','cat'][crew.who],{view:view.high,dash:kitten.tired/DASH.rest,call:(callAt-elapsed)/CALL})
    ring.update(dt);paws.update(dt)
    // Before a station of FloodBoy or DustBoy the grannies say what it does.
    if(mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0&&elapsed-introTime>4){const s=stations.news(pos,elapsed);if(s)talk.tell(s.kind,-1,2)}
    if(!moored&&nearby.id==='ping'&&nearby.pos.distanceTo(pos)<90&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0&&elapsed-introTime>4){moored=true;say(words.drive.hint_boat,5)}
    if(!showed&&traffic.wings&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0&&Math.hypot(traffic.wings.x-pos.x,traffic.wings.z-pos.z)<70){showed=true;say(words.drive.hint_plane,5)}
    if(!called&&hinted&&elapsed-introTime>44&&!lead.on&&!tours.tour&&!film.on&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0){
      called=true
      if(!store?.getItem('yi-peng-tuktuk'))say(words.drive[touchscreen?'hint_touch':'hint'],6)
    }
    if(!offered&&hinted&&elapsed-introTime>86&&!lead.on&&!tours.tour&&!film.on&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0){
      offered=true;if(!store?.getItem('yi-peng-guide'))say(words.guide[touchscreen?'hint_touch':'hint'],6)
    }
    if(!hinted&&elapsed-introTime>17&&!lead.on&&!tours.tour&&!film.on&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0){
      hinted=true
      if(!store?.getItem('yi-peng-hint')){say(touchscreen?words.who_hint_touch:words.who_hint,6);try{store?.setItem('yi-peng-hint','1')}catch{}}
    }
    way.update(ui.open?0:dt,mode==='walk'||mode==='roof'?lead.job?.legs[lead.job.i]:null,pos,{day:light.u.day.value,wheels:mode==='roof',goal:lead.job?{x:lead.job.legs.at(-1).to[0],z:lead.job.legs.at(-1).to[1]}:null})
    if(!ui.open)film.update(dt)
    if(elapsed>=barAt){
      barAt=elapsed+.15
      const on=lead.on||tours.tour,p=tours.place;ui.guide.show(on&&mode!=='photo'&&mode!=='finale'&&mode!=='truck'?{name:nameOf(p),turn:lead.turn(),left:lead.left(),paused:lead.paused||tours.held,pace:lead.pace,tour:tours.number,roam:tours.roams,showing:tours.showing,waiting:lead.red?'red':lead.stage==='call'?'call':lead.stage==='off'?'off':lead.leg&&!lead.leg.path?'thinking':null}:null)
    }
    visitors.update();others.update(dt,visitors.near);mini.players=visitors.players // online
    ui.tick(now)
    if(!$('play').hidden){
      const eye=flying?drone.at:pos
      camera.getWorldDirection(facing)
      const route=lead.route();mini.draw(now,flying?{route,x:eye.x,z:eye.z,view:Math.atan2(facing.x,facing.z),body:drone.yaw,span:clamp(170+drone.height*2.4,170,4600),
        home:{x:pos.x,z:pos.z,yaw:kitten.yaw},flight:{height:drone.height,speed:drone.speed}}
        :{route,x:eye.x,z:eye.z,view:mode==='walk'?view.yaw:kitten.yaw,body:kitten.yaw,span:mode==='truck'?420:mode==='roof'?210+(hand?.air?170:0)+3*(hand?.kmh??0):130,friends:crew.feet})
    }
  }
  const pos=kitten.position,night=light.u.night.value
  const riding=(mode==='roof'||mode==='truck'||mode==='photo'&&returnMode!=='walk')&&ridePose
  traffic.hang(mode==='photo'?0:dt,elapsed)
  crew.update(dt,pos,view.yaw,{air:drone.on?drone.at:null,photo:mode==='photo',film:mode==='finale',ride:riding?under(ridePose):null})
  talk.update(dt,{place:nearby&&nearby.root&&nearby.pos.distanceTo(pos)<120?nearby.id:null,
    calm:started&&(riding||kitten.velocity.lengthSq()<6),hide:!started||ui.open||mode==='photo'||mode==='finale'||film.part>.5,aside:Boolean(riding)})
  document.body.classList.toggle('riding',mode==='truck'||mode==='roof')
  // The faster the drone, the wider the view and the louder the wind.
  const rushing=drone.on&&mode!=='photo'&&mode!=='finale'?drone.speed:0,goal=smooth((rushing-34)/(FAST-34))
  audio.gale(ui.open?0:rushing)
  // The ridge of the mountain comes into sight: its picture is fetched.
  if(!westward&&started&&(camera.position.x<-5200||camera.position.y>420)){westward=true;bringWest().catch(e=>console.warn('west',e))}
  if(goal||wide){wide=goal||wide>.002?wide+(goal-wide)*(1-Math.exp(-dt/.35)):0;if(mode!=='photo'){camera.fov=viewAngle(camera.aspect)*(1+.17*wide);camera.updateProjectionMatrix()}}
  const terrace=mode==='finale'||crew.mode==='bench'&&pos.distanceToSquared(people.placements.finale.bench)<9
  light.open(!started||drone.on||film.on?0:mode==='walk'?view.open:mode==='roof'&&traffic.mine&&rideCam?atWheel(rideCam.far):0)
  const tuk=riding&&traffic.mine?.kind==='tuktuk'?traffic.mine:null,deck=riding&&traffic.mine?.kind==='boat'?traffic.mine:null
  const wattage=warmKitten(pos,night,terrace,elapsed,dt,camera.position,tuk?{x:tuk.x,y:tuk.y+3.5,z:tuk.z,power:3+4.5*tuk.lamps}:deck&&{x:deck.x-deck.hx*1.9,y:deck.y+4.2,z:deck.z-deck.hz*1.9,power:2.6})
  if(kitten.lighting){
    const market=contains(place('street').rect,pos.x,pos.z)
    const candles=Math.abs(pos.x-163.5)<23&&Math.abs(pos.z-74.6)<15
    kitten.lighting.bounce.value=Math.min(1,wattage/9)*(terrace?1:tuk||deck?.7:market?.65:candles?.73:0)
    kitten.lighting.sunset.value=contains(place('ping').rect,pos.x,pos.z)?Math.max(0,1-hour):0
  }
  port.update(camera,{dt:mode==='photo'?0:dt,clock:elapsed,day:light.u.day.value,pixels:canvas.height,people:inTheWay(),small:traffic.wings})
  // Under the big map nobody sees the town. It rests, and the map moves the more smoothly.
  covered=ui.covers?covered+1:0
  if(covered<3)drawWorld(now)
  if(takePhoto){takePhoto=false;savePNG()}
  if(!ready){
    ready=true
    gate.done()
    bringPhoto({size:lite?1024:undefined}).catch(e=>console.warn('photo',e))
    if(qa) qa.readyAt=performance.now()
    if(queued) start()
  }
}
// The kitten's hair is 2 to 4 cm long. From some steps away that is a few pixels and needs fewer layers.
const HAIR=.03
function drawWorld(now){
  canopy.update(camera,elapsed)
  fx.update(elapsed,camera)
  updateLife(elapsed,kitten.position,camera)
  if(updateLife.startled)audio.pigeons()
  // While a granny is played, friends.js moves the kitten and says whether it is there.
  const cat=kitten.group.position,far=cat.distanceToSquared(camera.position)
  kitten.group.visible=(!kitten.away||kitten.group.visible)&&far<140**2
  if(kitten.coat){
    kitten.coat.mesh.visible=far<20**2
    kitten.coat.seen(HAIR*canvas.height/(2*Math.tan(camera.fov*Math.PI/360)*Math.sqrt(far)))
  }
  shadow.visible=kitten.group.visible&&!kitten.sitting
  shadow.position.copy(cat)
  shadow.position.y=(collision.floorHeight(cat.x,cat.z,cat.y+.35)?.y??cat.y)+.064
  shadow.rotation.y=kitten.group.rotation.y
  const low=camera.position.y-geo.groundAt(camera.position.x,camera.position.z)<14
  for(const p of places){
    const distance=p.pos.distanceTo(camera.position)
    p.group.visible=p.root?distance<14000:distance<750
    if(p.root)for(const mesh of p.group.children){
      // The lit iron bridge is seen from far along the river, and so is its picture in the water.
      mesh.layers.set(distance<(p.id==='ping'?700:245)?0:UNSEEN)
      if(mesh.userData.featureSize!==undefined)mesh.visible=worthDrawing(mesh,p,camera,low,quality.lite)
    }
    if(p.ring) p.ring.position.y=p.pos.y+.15+.08*Math.sin(elapsed*2)
  }
  if(elapsed>toastUntil){if(tuneBest){say(tuneBest,3);tuneBest=null}else $('toast').textContent=''}
  const underEye=geo.groundAt(camera.position.x,camera.position.z);hills.update(camera,underEye);forest.update(camera,underEye)
  buildings.update(camera,light.u.day.value>.7&&satellite.photoOn.value>=1?6200:undefined)
  // Evening, night, early morning, day: how many of the lamps in the houses burn.
  const late=[1,.8,.3,0]
  buildings.material.userData.uniforms.houseOn.value=late[Math.floor(hour)]+(hour%1&&(late[Math.ceil(hour)]-late[Math.floor(hour)])*(hour%1))
  if(buildings.pending)buildings.more(started?1.7:2.5)
  skin.update(camera,now)
  old.update(camera)
  near.update(camera,hour)
  temples?.update(camera,hour)
  if(started)scenery.update(camera)
  corners.update(camera,traffic.lights?.time??0,light.u.day.value)
  stations.update(camera)
  kerbs.update(camera,light.u.night.value)
  if(elapsed>=waterCheck){
    // By day the plaza is dry, and water that is far away needs no mirror.
    nearWater=geo.proximity(camera.position,light.u.day.value>0?48:85)
    waterCheck=elapsed+.25
  }
  const wetStreet=nearWater===-1.4 && camera.position.y<14 &&
    !!place('thaphae').root && contains(place('thaphae').rect,camera.position.x,camera.position.z)
  const market=place('street')
  const wetLane=market.root&&camera.position.y<14&&contains(market.rect,camera.position.x,camera.position.z)
  updateDream(scene,light,place('sea'),camera,hour,quality.lite)
  const pond=place('chediluang').root&&camera.position.y<28&&Math.hypot(camera.position.x-163.5,camera.position.z-74.6)<68
  // By day the streets are dry. Only river, moat, pond and sea are a mirror.
  const dry=light.u.day.value>0
  mirror(camera,pond?.10:dry?wetLane?null:nearWater:wetLane?.025:wetStreet?0:nearWater,wetLane&&!dry?puddles:null)
  post.render(scene,camera)
}

// Everything once behind the curtain. A graphics chip prepares a shader, a picture or a shape when it is first drawn, and on the
// walk that was a hitch at every new place.
async function rehearse(){
  const shown=places.filter(p=>p.root)
  for(const [i,p] of shown.entries()){
    const yaw=p.marks.find(m=>m.name==='SPAWN')?.yaw??-Math.PI/2
    for(let turn=0;turn<4;turn++){
      const a=yaw+turn*Math.PI/2
      camera.position.set(p.spawn.x-3.3*Math.sin(a),p.spawn.y+1.6,p.spawn.z-3.3*Math.cos(a))
      camera.lookAt(p.spawn.x,p.spawn.y+1,p.spawn.z)
      camera.updateMatrixWorld()
      waterCheck=0
      drawWorld(performance.now())
    }
    await gate.part((i+1)/shown.length)
  }
  // Night, and the drone, come later than all places.
  setHour(1)
  drone.at.copy(camera.position).add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(4))
  drone.group.visible=drone.ring.visible=true
  drawWorld(performance.now())
  drone.stop();setHour(0)
  // The finer picture comes by itself on the title flight, as soon as the pictures come in time.
  quality.offer(innerWidth)
}
// The endpoint of the welcome flight.
function land(){
  camera.position.copy(landing.eye)
  camera.lookAt(landing.target)
  camera.updateMatrixWorld()
  waterCheck=0
}

// Prepare the initial skinned pose, plaza materials, and wet mirror before
// making Start available.
await gate.step('kitten')
await kitten.loaded
kitten.animate(.001)
await gate.step('light')
await rehearse()
land()
drawWorld(performance.now())
waterCheck=0
last=performance.now()
if(qa) window.game=qa
if(!manual) frame(last+34)
