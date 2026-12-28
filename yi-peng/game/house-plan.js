// What a house of the map looks like: its walls floor by floor, its roof, its colours. No drawing here: houses.js does that, and the
// parts that stand out from a wall (houses-near.js) ask the same questions, so that an awning hangs over the shop one sees.
//
// A wall is divided into units of about four metres, a storey is about three metres high, and every unit of every storey shows one
// picture of the sheet city/facades/colour.webp. Which one is worked out from whole numbers, here and in the shader alike.
export const CELLS=[
  'shutter_grey','shutter_green','shutter_half_open','folding_steel_gate','folding_teak_doors','shutter_two_small','garage_gate','plain_door_and_window',
  'noodle_shop','coffee_glass','coffee_teak','grocery','fruit_stall','bakery','bar_restaurant_open','convenience_glass',
  'massage','laundry_machines','motorbike_rental','tour_desk','pharmacy','tailor_clothes','barber','bookshop_gifts',
  'guesthouse_lobby','hotel_glass_lobby','house_porch','garden_wall_with_gate','teak_house_ground','office_glass','clinic','blank_wall_meters',
  'windows_three_ac','windows_grille','balcony_steel_rail','balcony_plants','vent_blocks_window','louvre_glass','teak_shutters','closed_wall_ac',
  'hotel_balcony','hotel_window','glass_big','french_windows','brick_arch','office_band','balcony_concrete','laundry_line',
  'teak_boards_window','teak_boards','teak_balcony','school_corridor','school_windows','temple_wall_window','temple_wall','temple_door',
  'plaster_blank','plaster_stained','plaster_pipe_ac','brick_bare','block_wall','corrugated_wall','small_window','painted_two_tone']
export const cellOf=name=>{const i=CELLS.indexOf(name);if(i<0)throw new Error('no such picture: '+name);return i}
// Which pictures a kind of wall shows, and how often: sixteen places each. The first rows are for the ground, the others for the floors above.
const often=list=>Object.entries(list).flatMap(([name,n])=>Array(n).fill(cellOf(name)))
export const ROWS={
  shops:often({shutter_grey:1,shutter_half_open:1,noodle_shop:1,coffee_glass:2,grocery:1,massage:1,tour_desk:1,tailor_clothes:1,barber:1,bookshop_gifts:1,folding_teak_doors:1,bakery:1,convenience_glass:1,laundry_machines:1,clinic:1}),
  modern:often({coffee_glass:3,coffee_teak:2,convenience_glass:2,bakery:1,massage:1,laundry_machines:1,office_glass:1,clinic:1,bookshop_gifts:1,tailor_clothes:1,hotel_glass_lobby:1,bar_restaurant_open:1}),
  shut:often({shutter_grey:5,shutter_green:2,folding_steel_gate:3,shutter_two_small:2,garage_gate:1,plain_door_and_window:2,shutter_half_open:1}),
  home:often({house_porch:4,plain_door_and_window:4,garden_wall_with_gate:3,garage_gate:3,blank_wall_meters:2}),
  lobby:often({guesthouse_lobby:5,hotel_glass_lobby:2,house_porch:3,coffee_teak:2,plain_door_and_window:2,garden_wall_with_gate:2}),
  teak:often({teak_house_ground:7,folding_teak_doors:6,coffee_teak:3}),
  desk:often({office_glass:6,plain_door_and_window:4,clinic:1,hotel_glass_lobby:1,blank_wall_meters:4}),
  lessons:often({school_windows:9,plain_door_and_window:5,blank_wall_meters:2}),
  shrine:often({temple_wall_window:7,temple_wall:7,temple_door:2}),
  stalls:often({fruit_stall:5,grocery:5,noodle_shop:3,tailor_clothes:2,shutter_half_open:1}),
  court:often({french_windows:10,folding_teak_doors:4,plain_door_and_window:2}),
  gallery:often({teak_shutters:11,french_windows:5}),
  back:often({plaster_blank:4,plaster_stained:4,plaster_pipe_ac:2,small_window:3,blank_wall_meters:2,painted_two_tone:1}),
  shed:often({corrugated_wall:6,block_wall:5,brick_bare:2,plaster_stained:3}),
  rooms:often({windows_three_ac:5,windows_grille:2,balcony_steel_rail:2,balcony_plants:2,vent_blocks_window:2,louvre_glass:2,closed_wall_ac:1}),
  bedrooms:often({louvre_glass:4,windows_grille:3,windows_three_ac:3,teak_shutters:2,balcony_plants:2,small_window:1,balcony_concrete:1}),
  guests:often({hotel_balcony:4,hotel_window:4,french_windows:2,balcony_concrete:2,balcony_plants:1,brick_arch:1,glass_big:2}),
  boards:often({teak_boards_window:8,teak_boards:3,teak_balcony:5}),
  bands:often({office_band:9,glass_big:3,windows_three_ac:4}),
  classes:often({school_corridor:11,school_windows:5}),
  gilt:often({temple_wall_window:8,temple_wall:8}),
  rear:often({plaster_blank:5,plaster_stained:4,plaster_pipe_ac:2,small_window:3,closed_wall_ac:1,laundry_line:1}),
}
export const ROW=Object.keys(ROWS)
for(const [name,row] of Object.entries(ROWS))if(row.length!==16)throw new Error(name+' has '+row.length+' places')
const rowOf=Object.fromEntries(ROW.map((name,i)=>[name,i]))
// Codes above the rows: one picture for sure, and the surfaces of roofs.
export const EXACT=64,TILES=200,METAL=201,SLAB=202,DARK=203

// Whole numbers only, so that the shader comes to the same answer (townMix in houses.js).
export function mixed(a,b,c){
  let h=(Math.imul(a,374761393)+Math.imul(b,668265263)+Math.imul(c,2246822519|0))>>>0
  h=Math.imul(h^(h>>>13),1274126177)>>>0
  return (h^(h>>>16))>>>0
}
// Most units of one storey look alike, as they do in a row that was built in one go. `loose`: of 100 units so many go their own way.
export const LOOSE={ground:62,upper:26}
export function cellAt(seed,unit,floor,code){
  if(code>=EXACT)return code-EXACT
  const own=mixed(seed,unit+1,floor+1),same=mixed(seed,0,floor?1:0)
  return ROWS[ROW[code]][(own%100<(floor?LOOSE.upper:LOOSE.ground)?own>>>8:same>>>8)%16]
}

// ---------- shape
export const area=p=>p.reduce((s,[x,z],i)=>{const [u,v]=p[(i+1)%p.length];return s+x*v-u*z},0)/2
// The direction most of its walls keep to, 0 up to a right angle.
export function heading(points){
  let sin=0,cos=0
  for(let i=0;i<points.length;i++){
    const [a,b]=points[i],[c,d]=points[(i+1)%points.length],l=Math.hypot(c-a,d-b),t=Math.atan2(d-b,c-a)*4
    sin+=l*Math.sin(t);cos+=l*Math.cos(t)
  }
  return Math.atan2(sin,cos)/4
}
// A house as at most three upright boxes that lie along its main direction: a roof goes on each of them. [{x, z, w, d, turn}], w along `turn`.
export function boxes(points,most=3){
  const turn=heading(points),c=Math.cos(turn),s=Math.sin(turn),local=points.map(([x,z])=>[x*c+z*s,z*c-x*s])
  const back=(x0,z0,x1,z1)=>{const u=(x0+x1)/2,v=(z0+z1)/2;return {x:u*c-v*s,z:v*c+u*s,w:x1-x0,d:z1-z0,turn}}
  const steps=k=>{
    const v=[...new Set(local.map(p=>p[k]))].sort((a,b)=>a-b),out=[v[0]]
    for(const x of v)if(x-out.at(-1)>.7)out.push(x)
    if(out.length>1)out[out.length-1]=v.at(-1)
    return out
  }
  const X=steps(0),Z=steps(1),whole=Math.abs(area(local)),frame=(X.at(-1)-X[0])*(Z.at(-1)-Z[0])
  if(X.length<2||Z.length<2)return []
  if(whole>.8*frame||X.length>14||Z.length>14)return [back(X[0],Z[0],X.at(-1),Z.at(-1))]
  const inside=(x,z)=>{let k=false;for(let i=0,j=local.length-1;i<local.length;j=i++){const [a,b]=local[i],[u,v]=local[j];if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))k=!k}return k}
  const nx=X.length-1,nz=Z.length-1,full=Array.from({length:nx},(_,i)=>Array.from({length:nz},(_,j)=>inside((X[i]+X[i+1])/2,(Z[j]+Z[j+1])/2)?1:0)),list=[]
  let left=0
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)left+=full[i][j]*(X[i+1]-X[i])*(Z[j+1]-Z[j])
  const all=left
  while(list.length<most&&left>all*.1){
    let best=null,size=0
    for(let a=0;a<nx;a++)for(let b=0;b<nz;b++){
      if(!full[a][b])continue
      let deep=nz
      for(let i=a;i<nx;i++){
        let j=b;while(j<deep&&full[i][j])j++
        deep=j;if(deep===b)break
        const k=(X[i+1]-X[a])*(Z[deep]-Z[b])
        if(k>size){size=k;best=[a,b,i+1,deep]}
      }
    }
    if(!best||size<9)break
    list.push(back(X[best[0]],Z[best[1]],X[best[2]],Z[best[3]]))
    for(let i=best[0];i<best[2];i++)for(let j=best[1];j<best[3];j++)full[i][j]=0
    left-=size
  }
  return list.length?list:[back(X[0],Z[0],X.at(-1),Z.at(-1))]
}

// ---------- colours, in even light
const WALLS={
  // Chiang Mai in 2026: clean white and warm grey next to sage, terracotta, sand, dusty rose, blue grey and the dark lofts of the cafes.
  row:[[.64,.63,.60],[.62,.60,.55],[.37,.36,.34],[.33,.41,.31],[.52,.28,.19],[.60,.50,.33],[.15,.155,.16],[.56,.40,.35],[.28,.37,.41],[.64,.63,.60]],
  house:[[.64,.63,.60],[.60,.54,.42],[.40,.385,.36],[.34,.42,.32],[.53,.31,.22],[.62,.60,.55]],
  stay:[[.64,.63,.60],[.50,.45,.38],[.46,.25,.16],[.20,.20,.20],[.35,.42,.34],[.62,.60,.55]],
  plain:[[.50,.485,.45],[.58,.56,.50],[.44,.43,.41]],
  temple:[[.66,.64,.58]],
  court:[[.64,.60,.48]],
}
// By the classes of city/roofs.bin.
const ROOFS=[[.42,.150,.048],[.300,.080,.040],[.185,.082,.048],[.098,.062,.046],[.56,.56,.545],[.375,.375,.365],[.235,.235,.232],[.125,.126,.130],[.385,.320,.235],[.070,.150,.350],[.070,.190,.125]]

// Everything about one house. fronts: for every side how far it is to the street it looks at, or -1; busy: a main street; modern: one of the five busy old-town streets.
export function plan({id,points,height,temple=false,roof=6,known='',floors=0,fronts=[],busy=false,modern=false}){
  const seed=mixed(id,17,5)&65535,dice=k=>mixed(id,k,91)%1000/1000,size=Math.abs(area(points)),open=fronts.some(f=>f>=0)
  const kind=known||(temple?'temple':height>=17?'tower':size<42?'hut':size>1100&&height<10?'hall':height>12.5?dice(1)<.6?'stay':'row':open&&dice(1)<(busy?.82:.42)?'row':dice(2)<.12?'teak':'house')
  const storeys=Math.max(1,floors||Math.round(height/(kind==='tower'||kind==='stay'?3.15:3.35))),tall=floors?Math.max(height,floors*2.9):Math.max(2.7,height)
  const walls=WALLS[{row:'row',house:'house',teak:'house',hut:'plain',hall:'plain',office:'plain',school:'plain',temple:'temple',stay:'stay',tower:'stay',colonial:'court',market:'plain'}[kind]??'row'],wall=walls[Math.floor(dice(3)*walls.length)].map(v=>v*(.9+.18*dice(4)))
  const [ground,upper]={row:modern?['modern','rooms']:busy?['shops','rooms']:['shut','rooms'],house:['home','bedrooms'],teak:['teak','boards'],stay:['lobby','guests'],tower:['desk','guests'],office:['desk','bands'],school:['lessons','classes'],market:['stalls','bands'],colonial:['court','gallery'],temple:size>420?['lessons','classes']:['shrine','gilt'],hall:['shut','bands'],hut:['shed','shed']}[kind]??['shut','rooms']
  // A market and a house that everybody comes to see show their face on every side.
  const all=kind==='market'||kind==='colonial'||known==='teak'
  const behind=kind==='temple'&&size<420?['shrine','gilt']:kind==='teak'?['back','boards']:kind==='school'||kind==='temple'?['lessons','classes']:kind==='hut'?['shed','shed']:kind==='tower'||kind==='stay'&&dice(5)<.5?['back','guests']:['back','rear']
  // Roofs. Tiles lie on a slope; the bright and the grey ones are concrete or sheet metal. Under trees nobody sees them from above: a guess.
  let tone=roof&15
  const shade=.86+.28*((roof>>4)/15)
  if(tone===11)tone=[2,6,5,8,3,7][Math.floor(dice(6)*6)]
  if((kind==='colonial'||known==='teak')&&tone>3)tone=1
  if(kind==='temple'&&tone>3)tone=dice(7)<.6?2:1
  const tiled=tone<4||tone===8&&kind==='house',flatTop=!tiled&&(kind==='tower'||kind==='office'||kind==='school'&&dice(8)<.4||tall>5&&(kind==='row'||kind==='stay')&&dice(8)<.62)
  const top=flatTop?'flat':tiled?'tiles':'metal'
  return {id,seed,kind,storeys,height:tall,step:tall/storeys,wall,roof:ROOFS[tone].map(v=>v*shade),top,slope:top==='tiles'?kind==='temple'?.66:.5+.12*dice(9):.14+.08*dice(9),gable:kind==='temple'||kind==='teak'||top==='metal'||dice(10)<.35,
    // For every side: what the ground shows and what the floors above show.
    sides:points.map((_,i)=>{const f=all||(fronts[i]??-1)>=0||!open&&i===longest(points);return {front:f,ground:rowOf[f?ground:behind[0]],upper:rowOf[f?upper:behind[1]]}})}
}
function longest(p){let best=0,l=0;for(let i=0;i<p.length;i++){const d=Math.hypot(p[(i+1)%p.length][0]-p[i][0],p[(i+1)%p.length][1]-p[i][1]);if(d>l){l=d;best=i}}return best}
// How many units a wall has, and whether it is too short for a whole one: then it shows only a part of a plain picture.
export const units=length=>length<2.7?{n:length/4,part:true}:{n:Math.max(1,Math.round(length/4)),part:false}

const MODERN_STREETS=new Set(['ราชดำเนิน','ราชวิถี','มูลเมือง','ท่าแพ','ลอยเคราะห์','ratchadamnoen','ratvithi','ratwithi','ratchawithi','moonmuang','thaphae','loikroh'])
// Match the named main road itself, not a soi, numbered branch, or a similarly spelt lane.
const modernStreet=name=>{
  let key=String(name??'').normalize('NFC').trim().toLowerCase().replace(/^ถนน\s*/,'').replace(/\s+(?:road|rd\.?)$/,'')
  key=key.replace(/\s+/g,'')
  return MODERN_STREETS.has(key)
}

// Which picture stands for a kind of shop, as city/shops.json names them.
const SHOP={noodles:'noodle_shop',khaosoi:'noodle_shop',thaifood:'noodle_shop',chickenrice:'noodle_shop',northern:'noodle_shop',northernfood:'noodle_shop',seafood:'bar_restaurant_open',grill:'bar_restaurant_open',breakfast:'bar_restaurant_open',brunch:'coffee_teak',indian:'bar_restaurant_open',restaurant:'bar_restaurant_open',pizza:'bar_restaurant_open',burger:'bar_restaurant_open',sushi:'coffee_teak',japanese:'coffee_teak',korean:'bar_restaurant_open',vegan:'coffee_teak',
  coffee:'coffee_glass',cafe:'coffee_glass',specialtycoffee:'coffee_glass',specialty_coffee:'coffee_glass',bakery:'bakery',icecream:'bakery',bubbletea:'fruit_stall',bubble_tea:'fruit_stall',juice:'fruit_stall',fruit:'fruit_stall',minimart:'convenience_glass',convenience:'convenience_glass',supermarket:'convenience_glass',grocery:'grocery',market:'grocery',massage:'massage',spa:'massage',yoga:'office_glass',fitness:'office_glass',laundry:'laundry_machines',haircut:'barber',barber:'barber',beauty:'barber',nails:'barber',tattoo:'barber',tours:'tour_desk',exchange:'tour_desk',cars:'tour_desk',
  motorbikes:'motorbike_rental',scooters:'motorbike_rental',bicycles:'motorbike_rental',garage:'motorbike_rental',pharmacy:'pharmacy',clinic:'clinic',dentist:'clinic',vet:'clinic',pets:'grocery',tailor:'tailor_clothes',clothes:'tailor_clothes',secondhand:'tailor_clothes',second_hand:'tailor_clothes',gifts:'bookshop_gifts',crafts:'bookshop_gifts',silver:'bookshop_gifts',books:'bookshop_gifts',gallery:'bookshop_gifts',pottery:'bookshop_gifts',furniture:'bookshop_gifts',glasses:'bookshop_gifts',optician:'bookshop_gifts',photo:'bookshop_gifts',phones:'bookshop_gifts',computer:'bookshop_gifts',hardware:'grocery',copies:'bookshop_gifts',printshop:'bookshop_gifts',music:'bookshop_gifts',flowers:'fruit_stall',
  guesthouse:'guesthouse_lobby',hostel:'guesthouse_lobby',hotel:'hotel_glass_lobby',boutiquehotel:'hotel_glass_lobby',boutique_hotel:'hotel_glass_lobby',bank:'office_glass',post:'office_glass',police:'office_glass',language:'office_glass',languageschool:'office_glass',schooloflanguages:'office_glass',cowork:'office_glass',internet:'office_glass',cooking:'coffee_teak',museum:'folding_teak_doors',library:'office_glass',kindergarten:'plain_door_and_window',muaythai:'shutter_half_open'}
export const shopCell=word=>cellOf(SHOP[word]??'shutter_half_open')
// Sorts the shops of one house to the units of its sides: [{side, unit, word}]. Two shops never share a unit.
export function doors(points,sides,shops){
  const taken=new Set(),out=[]
  for(const {word,x,z} of shops){
    const spots=[]
    for(let i=0;i<points.length;i++){
      if(!sides[i].front)continue
      const [a,b]=points[i],[c,d]=points[(i+1)%points.length],l=Math.hypot(c-a,d-b),{n,part}=units(l)
      if(part)continue
      for(let u=0;u<n;u++){const t=(u+.5)/n;spots.push([Math.hypot(a+(c-a)*t-x,b+(d-b)*t-z),i,u])}
    }
    spots.sort((p,q)=>p[0]-q[0])
    const free=spots.find(([,i,u])=>!taken.has(i+' '+u))
    if(!free)continue
    taken.add(free[1]+' '+free[2]);out.push({side:free[1],unit:free[2],word})
  }
  return out
}
// Which sides look at a street: from the middle of the wall, how far to the edge of the carriageway, or -1.
export function frontSides(points,streets,reach=9){
  const turned=area(points)<0?1:-1
  let busy=false,modern=false
  const list=points.map(([a,b],i)=>{
    const [c,d]=points[(i+1)%points.length],l=Math.hypot(c-a,d-b)
    if(l<2.2)return -1
    const x=(a+c)/2,z=(b+d)/2,nx=-(d-b)/l*turned,nz=(c-a)/l*turned
    let best=-1
    for(const {a:[p,q],b:[r,s],half,road} of streets(x,z,reach+7)){
      const u=r-p,v=s-q,t=Math.max(0,Math.min(1,((x-p)*u+(z-q)*v)/(u*u+v*v||1))),dx=p+u*t-x,dz=q+v*t-z,far=Math.hypot(dx,dz),gap=Math.max(0,far-half)
      if(gap>reach||dx*nx+dz*nz<.55*far)continue
      if(best<0||gap<best)best=gap
      if(gap<7){
        if(!/^(residential|unclassified|service)/.test(road?.k??''))busy=true
        if(modernStreet(road?.n))modern=busy=true
      }
    }
    return best
  })
  return {fronts:list,busy,modern}
}
