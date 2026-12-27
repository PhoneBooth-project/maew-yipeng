// Aircraft made of numbers: a jet with two engines, about as large as most that land here, one with propellers, and a small one with a single
// propeller for the player. No real type is copied to the last bolt, and no airline exists that paints them like this.
//
// Metres. The nose points towards +z, the left wing towards +x, and the wheels of the main gear stand at (0,0,0). Every face has corners of its
// own. The fourth number of a colour says what it is: 1 paint of a fixed colour, .75 paint in the colour of this aircraft, .5 a cabin window,
// .25 a lamp that is always lit.
import {BufferAttribute,BufferGeometry,Color} from 'three'

const {sin,cos,PI,abs,max,min,hypot}=Math,TAU=2*PI
const FIXED=1,OWN=.75,CABIN=.5,LAMP=.25
const ink=hex=>new Color(hex).toArray()
const WHITE=ink(0xe9ecee),BELLY=ink(0xb4babd),DARK=ink(0x14181c),METAL=ink(0x9aa1a5),STEEL=ink(0x6d7478),TYRE=ink(0x1a1b1d),GLASS=ink(0x1b2731),LINE=ink(0xa9b0b4),GOLD=ink(0xe0a43a),PAPER=ink(0xff9a45)

function maker(){
  const pos=[],nor=[],col=[]
  let paint=WHITE,kind=FIXED
  const put=(p,n)=>{pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2]);col.push(paint[0],paint[1],paint[2],kind)}
  const flat=(a,b,c)=>{const u=b.map((v,i)=>v-a[i]),v=c.map((w,i)=>w-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=hypot(...n)||1;return n.map(x=>x/l)}
  const k={
    pos,nor,col,
    use(p,what=FIXED,draw){const a=paint,b=kind;paint=p;kind=what;if(draw){draw();paint=a;kind=b}return k},
    tri(a,b,c,na,nb,nc){const n=na?null:flat(a,b,c);put(a,na??n);put(b,nb??n);put(c,nc??n)},
    quad(a,b,c,d,n){k.tri(a,b,c,...n?[n[0],n[1],n[2]]:[]);k.tri(a,c,d,...n?[n[0],n[2],n[3]]:[])},
    // A body along z: rings [z, middle height, half width, half height, how far the lower half hangs deeper]. `colour(z,y,angle)` may paint each piece.
    body(rings,n,colour,x0=0){
      const at=(r,i)=>{const a=i/n*TAU,s=sin(a),c=cos(a),[z,y,w,h,deep=0]=r;return [x0+w*s,y+(c>0?h:h+deep)*c,z]}
      const normal=(j,i)=>{
        const r=rings[j],p=rings[max(0,j-1)],q=rings[min(rings.length-1,j+1)],a=i/n*TAU,s=sin(a),c=cos(a),dz=(p[0]-q[0])||1e-6
        // The slope of the skin along the body tilts the normal towards nose or tail.
        const slope=-((p[2]-q[2])*s*s+(p[3]-q[3])*c*c+(p[1]-q[1])*c)/dz,l=hypot(s/r[2],c/r[3])||1,v=[s/r[2]/l,c/r[3]/l,slope],m=hypot(...v)
        return v.map(e=>e/m)
      }
      for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
        const a=rings[j-1],b=rings[j],mid=(i+.5)/n*TAU,c=colour?.((a[0]+b[0])/2,cos(mid),mid)
        const draw=()=>k.quad(at(a,i),at(a,i+1),at(b,i+1),at(b,i),[normal(j-1,i),normal(j-1,i+1),normal(j,i+1),normal(j,i)])
        c?k.use(c[0],c[1]??FIXED,draw):draw()
      }
    },
    // A wing, fin or tailplane: stations [[x,y] of the middle, z in front, z behind, thickness]. `up`: the direction of the thickness.
    wing(stations,up=[0,1,0]){
      const cut=([[x,y],front,back,thick])=>{
        const L=front-back,p=(f,t)=>[x+up[0]*t*thick,y+up[1]*t*thick,front-L*f]
        return [p(0,0),p(.12,.42),p(.4,.5),p(.75,.26),p(1,0),p(.7,-.2),p(.35,-.4),p(.1,-.34)]
      }
      for(let s=1;s<stations.length;s++){const a=cut(stations[s-1]),b=cut(stations[s]),m=a.length;for(let i=0;i<m;i++)k.both(a[i],a[(i+1)%m],b[(i+1)%m],b[i])}
      const end=cut(stations.at(-1));for(let i=1;i<end.length-1;i++)k.both(end[0],end[i],end[i+1])
    },
    // Which way round a face of a wing goes depends on its side: the one that looks away from the middle of the cut is right.
    middle:null,
    both(a,b,c,d){
      const n=flat(a,b,c),m=[0,1,2].map(i=>(a[i]+b[i]+c[i])/3),o=k.middle?.(m)??m,out=n[0]*(m[0]-o[0])+n[1]*(m[1]-o[1])+n[2]*(m[2]-o[2])
      if(out>=0)d?k.quad(a,b,c,d):k.tri(a,b,c);else d?k.quad(d,c,b,a):k.tri(c,b,a)
    },
    box(x0,x1,y0,y1,z0,z1){
      const p=(x,y,z)=>[x,y,z]
      k.quad(p(x0,y1,z0),p(x0,y1,z1),p(x1,y1,z1),p(x1,y1,z0));k.quad(p(x0,y0,z1),p(x0,y0,z0),p(x1,y0,z0),p(x1,y0,z1))
      k.quad(p(x0,y0,z1),p(x1,y0,z1),p(x1,y1,z1),p(x0,y1,z1));k.quad(p(x1,y0,z0),p(x0,y0,z0),p(x0,y1,z0),p(x1,y1,z0))
      k.quad(p(x1,y0,z1),p(x1,y0,z0),p(x1,y1,z0),p(x1,y1,z1));k.quad(p(x0,y0,z0),p(x0,y0,z1),p(x0,y1,z1),p(x0,y1,z0))
    },
    // A wheel with its axle along x.
    wheel(x,y,z,r,wide,n){
      const ring=(q,a)=>[x+q*wide/2,y+r*sin(a),z+r*cos(a)]
      for(let i=0;i<n;i++){
        const a=i/n*TAU,b=(i+1)/n*TAU
        k.use(TYRE,FIXED,()=>k.quad(ring(1,a),ring(1,b),ring(-1,b),ring(-1,a)))
        for(const s of [1,-1]){const c=[x+s*wide/2,y,z],h=v=>[x+s*wide*.51,y+r*.55*sin(v),z+r*.55*cos(v)],p=ring(s,a),q=ring(s,b);k.use(TYRE,FIXED,()=>s>0?k.quad(p,h(a),h(b),q):k.quad(q,h(b),h(a),p));k.use(i%2?METAL:STEEL,FIXED,()=>s>0?k.tri(c,h(b),h(a)):k.tri(c,h(a),h(b)))}
      }
    },
    rod(a,b,r,n=6){
      const d=[0,1,2].map(i=>b[i]-a[i]),l=hypot(...d)||1,t=d.map(v=>v/l),h=abs(t[1])>.9?[1,0,0]:[0,1,0]
      const u=[t[1]*h[2]-t[2]*h[1],t[2]*h[0]-t[0]*h[2],t[0]*h[1]-t[1]*h[0]],m=hypot(...u),e=u.map(v=>v/m),f=[t[1]*e[2]-t[2]*e[1],t[2]*e[0]-t[0]*e[2],t[0]*e[1]-t[1]*e[0]]
      const at=(p,i)=>{const w=i/n*TAU;return p.map((v,j)=>v+r*(cos(w)*e[j]+sin(w)*f[j]))}
      for(let i=0;i<n;i++)k.quad(at(a,i),at(a,i+1),at(b,i+1),at(b,i))
    },
    geometry(){
      const g=new BufferGeometry()
      g.setAttribute('position',new BufferAttribute(Float32Array.from(pos),3))
      g.setAttribute('normal',new BufferAttribute(Int8Array.from(nor.flatMap((v,i)=>i%3===2?[Math.round(v*127),0]:[Math.round(v*127)])),4,true))
      // Square roots, so that dark colours stay apart in eight bits: the shader squares them again.
      g.setAttribute('paint',new BufferAttribute(Uint8Array.from(col.map((v,i)=>Math.round((i%4===3?v:Math.sqrt(v))*255))),4,true))
      g.computeBoundingBox();g.computeBoundingSphere()
      return g
    }
  }
  return k
}

// ---------------------------------------------------------------- the jet
// wheels: metres from the main gear to the nose gear. nose, tail: how far they reach. engines: [x, y, z] of the middle of each. top: its highest point.
export const TYPES={
  jet:{long:37.6,span:35.4,nose:17.75,tail:19.85,wheels:12.64,wide:3.95,top:11.7,high:5.95,engines:[[5.75,1.6,2],[-5.75,1.6,2]],engine:1.25,belly:1.75},
  prop:{long:27.1,span:27,nose:12.6,tail:14.5,wheels:10.8,wide:2.87,top:7.65,high:3.55,engines:[[4.05,3.1,1.4],[-4.05,3.1,1.4]],engine:.5,belly:.8},
  small:{long:8.3,span:11,nose:2.55,tail:5.75,wheels:1.65,wide:1.1,top:2.72,high:2.3,engines:[[0,1.35,2]],engine:.3,belly:.6}
}
const lantern=(k,x,y,z,s,side)=>{
  // A paper lantern on the fin: the festival of the town, and nobody's sign.
  const out=[[-.32,-1],[-.52,-.55],[-.6,.1],[-.42,.72],[0,1],[.42,.72],[.6,.1],[.52,-.55],[.32,-1]].map(([a,b])=>[x,y+b*s,z+a*s]),c=[x,y,z]
  k.use(PAPER,FIXED,()=>{for(let i=0;i<out.length;i++){const a=out[i],b=out[(i+1)%out.length];side>0?k.tri(c,a,b):k.tri(c,b,a)}})
  const f=[x+side*.012,y-s*.72,z];k.use(GOLD,FIXED,()=>{const p=[[-.2,0],[0,.62],[.2,0],[0,-.16]].map(([a,b])=>[f[0],f[1]+b*s,f[2]+a*s]);side>0?k.quad(p[0],p[1],p[2],p[3]):k.quad(p[3],p[2],p[1],p[0])})
}
function jet(near){
  const k=maker(),n=near?28:12,Y=3.87
  const rings=near?[[17.75,3.38,.04,.04],[17.62,3.38,.3,.28],[17.2,3.41,.78,.72],[16.7,3.46,1.1,1.05],[16.25,3.52,1.31,1.3],[15.75,3.58,1.48,1.49],[15.2,3.65,1.63,1.68],[14.5,3.73,1.78,1.86],[13.6,3.81,1.89,2],[12.4,Y,1.96,2.06],[11,Y,1.975,2.07],[5,Y,1.975,2.07],[-1,Y,1.975,2.07],[-6.8,Y,1.975,2.07],[-8.8,3.94,1.94,1.99],[-10.8,4.1,1.82,1.82],[-12.8,4.32,1.6,1.57],[-14.8,4.58,1.28,1.26],[-16.8,4.84,.9,.9],[-18.4,5.03,.58,.6],[-19.5,5.14,.32,.36],[-19.85,5.17,.14,.18]]
    :[[17.75,3.38,.05,.05],[17,3.43,.95,.9],[15.7,3.6,1.5,1.5],[13.6,3.81,1.89,2],[11,Y,1.975,2.07],[-6.8,Y,1.975,2.07],[-12.8,4.32,1.6,1.57],[-16.8,4.84,.9,.9],[-19.85,5.17,.14,.18]]
  k.body(rings,n,(z,c)=>z>15.2&&z<16.3&&c>.28&&c<.86?[GLASS]:z<-10.8-(1-c)*2.2&&z>-19.4?[WHITE,OWN]:c<-.62?[BELLY]:null)
  // The belly between the wings, a little fuller.
  k.use(BELLY,FIXED,()=>k.body([[6.4,2.72,.3,.1],[5,2.62,1.7,.72],[2.5,2.55,2.12,.9],[-2,2.55,2.12,.9],[-4.8,2.62,1.75,.75],[-6.6,2.75,.3,.1]],near?14:8))
  for(const s of [1,-1]){
    k.use(ink(0xc3c9cc),FIXED,()=>k.wing([[[s*1.5,2.62],3.8,-3.45,.8],[[s*6.4,3.05],1.15,-3.15,.5],[[s*12,3.54],-1.75,-4.75,.32],[[s*17,3.98],-4.45,-5.95,.17]]))
    k.use(WHITE,OWN,()=>k.wing([[[s*17,3.98],-4.5,-5.95,.16],[[s*17.45,4.55],-5,-6.2,.12],[[s*17.7,6.1],-6,-6.75,.08]],[s,.25,0]))
    k.use(WHITE,FIXED,()=>k.wing([[[s*.6,5.35],-14.2,-18,.34],[[s*6.22,5.95],-17.3,-18.95,.13]]))
    // Engine: a cowl with a bright lip, the fan behind it, the hot pipe at the end.
    const x=s*5.75,y=1.62,m=near?20:10
    k.body([[4.25,y,.98,.98],[4.02,y,1.12,1.12]],m,()=>[METAL],x)
    k.use(WHITE,OWN,()=>k.body([[4.02,y,1.12,1.12],[3.3,y,1.22,1.22],[2,y,1.25,1.25],[.8,y,1.14,1.14],[-.1,y,.94,.94]],m,null,x))
    k.body([[-.1,y,.94,.94],[-.12,y,.6,.6],[-.75,y,.52,.52]],m,()=>[STEEL],x);k.body([[-.6,y,.38,.38],[-1.35,y,.05,.05]],near?10:6,()=>[STEEL],x)
    k.use(DARK,FIXED,()=>{for(let i=0;i<m;i++){const a=i/m*TAU,b=(i+1)/m*TAU,p=(v,r,z)=>[x+r*sin(v),y+r*cos(v),z];k.quad(p(a,.98,4.25),p(b,.98,4.25),p(b,.9,3.7),p(a,.9,3.7));k.tri([x,y,3.68],p(b,.9,3.7),p(a,.9,3.7))}})
    if(near)k.use(STEEL,FIXED,()=>{for(let i=0;i<14;i++){const a=i/14*TAU,p=(v,r,z)=>[x+r*sin(v),y+r*cos(v),z];k.tri([x,y,3.74],p(a+.2,.88,3.74),p(a,.88,3.8));k.tri([x,y,3.74],p(a,.88,3.8),p(a+.2,.88,3.74))}})
    k.body([[4,y,.03,.03],[3.72,y,.3,.3]],near?10:6,()=>[WHITE],x)
    k.use(BELLY,FIXED,()=>k.wing([[[x,2.75],3,-.6,.34],[[x-s*.05,3.2],1.6,-2.2,.3]],[1,0,0]))
    if(near)for(const [f,z,l] of [[4.2,-3.2,1.9],[8.6,-3.9,1.7],[12.2,-4.9,1.4]])k.use(BELLY,FIXED,()=>k.body([[z+l*.7,2.72+f*.088,.02,.02],[z+l*.35,2.66+f*.088,.15,.2],[z-l*.2,2.68+f*.088,.13,.17],[z-l*.6,2.8+f*.088,.02,.02]],6,null,s*f))
  }
  k.use(WHITE,OWN,()=>k.wing([[[0,5.5],-10.9,-18.1,.42],[[0,6.6],-13,-18.3,.38],[[0,11.7],-17.1,-19.35,.16]],[1,0,0]))
  for(const s of [1,-1])if(near)lantern(k,s*.21,8.4,-16.5,1.15,s)
  if(near)for(const s of [1,-1]){
    const skin=(z,y,out=.012)=>{const h=(y-Y)/2.07;return [s*(1.975*Math.sqrt(max(0,1-h*h))+out),y,z]}
    const pane=(z,y,w,h)=>{const a=skin(z+w,y-h),b=skin(z-w,y-h),c=skin(z-w,y+h),d=skin(z+w,y+h);s>0?k.quad(a,b,c,d):k.quad(b,a,d,c)}
    // Seats by the window: thirty-eight of them, but none where a door is.
    for(let i=0;i<38;i++){const z=11-i*.533;if(abs(z-1.2)<.5||abs(z-.2)<.4)continue;k.use(GLASS,CABIN,()=>pane(z,4.32,.12,.18))}
    for(const [z,w,h,y] of [[12.6,.42,.95,3.95],[1.2,.27,.5,4.25],[.2,.27,.5,4.25],[-9.6,.38,.9,4.1]]){const e=.025;k.use(LINE,FIXED,()=>{pane(z+w,y,e,h);pane(z-w,y,e,h);pane(z,y+h,w,e);pane(z,y-h,w,e)})}
  }
  return k.geometry()
}
// Wheels and legs apart: in the air they fold away.
function jetGear(near){
  const k=maker(),n=near?18:9
  for(const s of [1,-1]){for(const o of [.45,-.45])k.wheel(s*3.8+o*1.02,.58,0,.58,.42,n);k.use(METAL,FIXED,()=>{k.rod([s*3.8,.58,0],[s*3.6,2.6,.1],.13);k.rod([s*3.8,1,0],[s*2.5,2.5,.3],.07);k.rod([s*3.35,.58,0],[s*4.25,.58,0],.08)});k.use(BELLY,FIXED,()=>k.box(s*4.05-.03,s*4.05+.03,1.35,2.6,-.5,.5))}
  for(const o of [.24,-.24])k.wheel(o,.38,12.64,.38,.2,n)
  k.use(METAL,FIXED,()=>{k.rod([0,.38,12.64],[0,2.3,12.5],.1);k.rod([0,1.2,12.6],[0,2.2,13.6],.05);k.rod([-.26,.38,12.64],[.26,.38,12.64],.06)})
  k.use(WHITE,FIXED,()=>{for(const s of [1,-1])k.box(s*.42-.02,s*.42+.02,1.25,2.05,11.5,13.2)})
  k.use(ink(0xfff6da),LAMP,()=>k.box(-.16,.16,1.55,1.75,12.75,12.8))
  return k.geometry()
}
// ---------------------------------------------------------------- the one with propellers
function prop(near){
  const k=maker(),n=near?24:10,Y=2.12
  k.body(near?[[12.6,1.72,.04,.04],[12.45,1.72,.24,.22],[12,1.76,.56,.52],[11.4,1.83,.86,.82],[10.8,1.91,1.06,1.03],[10.2,1.98,1.2,1.17],[9.3,2.06,1.34,1.29],[8,Y,1.42,1.33],[0,Y,1.435,1.34],[-5,Y,1.435,1.34],[-7,2.24,1.36,1.25],[-9,2.5,1.12,1.02],[-11,2.82,.78,.72],[-13,3.1,.42,.42],[-14.5,3.3,.1,.12]]
    :[[12.6,1.72,.05,.05],[11.4,1.83,.86,.82],[9.3,2.06,1.34,1.29],[0,Y,1.435,1.34],[-5,Y,1.435,1.34],[-9,2.5,1.12,1.02],[-14.5,3.3,.1,.12]],n,(z,c)=>z>10.2&&z<11.4&&c>.2&&c<.85?[GLASS]:z<-6-(1-c)*1.6?[WHITE,OWN]:c<-.6?[BELLY]:null)
  k.use(BELLY,FIXED,()=>{for(const s of [1,-1])k.body([[2.2,1.35,.1,.1],[1,1.2,.62,.52],[-1.6,1.2,.62,.52],[-3,1.4,.1,.1]],near?10:6,null,s*1.35)})
  for(const s of [1,-1]){
    k.use(ink(0xc3c9cc),FIXED,()=>k.wing([[[s*.2,3.5],1.55,-1.05,.46],[[s*4.9,3.55],1.5,-1.05,.42],[[s*13.5,3.82],.8,-.75,.2]]))
    k.use(WHITE,FIXED,()=>k.wing([[[s*.1,7.45],-12.2,-13.9,.26],[[s*3.65,7.5],-12.75,-13.8,.12]]))
    k.use(WHITE,OWN,()=>k.body([[3.35,3.05,.3,.36],[2.9,3.02,.46,.55],[1.6,3,.5,.62],[-.6,3.05,.46,.56],[-2.4,3.2,.12,.16]],near?14:8,null,s*4.05))
    k.body([[3.95,3.08,.03,.03],[3.72,3.08,.18,.18],[3.35,3.05,.26,.26]],near?10:6,()=>[METAL],s*4.05)
  }
  k.use(WHITE,OWN,()=>k.wing([[[0,3.1],-8.6,-13.4,.36],[[0,4.4],-10.7,-13.6,.3],[[0,7.6],-12,-14,.2]],[1,0,0]))
  for(const s of [1,-1])if(near){
    lantern(k,s*.17,5.75,-12.35,.72,s)
    const pane=(z,y,w,h)=>{const c=(y-Y)/1.34,x=s*(1.435*Math.sqrt(1-c*c)+.012);s>0?k.quad([x,y-h,z+w],[x,y-h,z-w],[x,y+h,z-w],[x,y+h,z+w]):k.quad([x,y-h,z-w],[x,y-h,z+w],[x,y+h,z+w],[x,y+h,z-w])}
    for(let i=0;i<17;i++)k.use(GLASS,CABIN,()=>pane(7.6-i*.76,2.4,.14,.2))
    for(const z of [8.6,-6])k.use(LINE,FIXED,()=>{for(const o of [.36,-.36])pane(z+o,2.1,.02,.75);pane(z,2.85,.36,.02);pane(z,1.35,.36,.02)})
  }
  return k.geometry()
}
function propGear(near){
  const k=maker(),n=near?16:8
  for(const s of [1,-1]){for(const o of [.22,-.22])k.wheel(s*2.05+o,.42,0,.42,.26,n);k.use(METAL,FIXED,()=>{k.rod([s*2.05,.42,0],[s*1.6,1.3,.1],.09);k.rod([s*1.75,.42,0],[s*2.35,.42,0],.06)})}
  for(const o of [.17,-.17])k.wheel(o,.29,10.8,.29,.14,n)
  k.use(METAL,FIXED,()=>k.rod([0,.29,10.8],[0,1.2,10.7],.07));k.use(ink(0xfff6da),LAMP,()=>k.box(-.12,.12,.9,1.05,10.86,10.9))
  return k.geometry()
}
// ---------------------------------------------------------------- the small one, high wing, one propeller, two seats that everybody wants
function small(near){
  const k=maker(),n=near?18:10
  k.body([[2.55,1.32,.1,.1],[2.5,1.32,.36,.34],[2.1,1.33,.47,.43],[1.4,1.34,.53,.47],[.95,1.34,.55,.5]],n,(z,c)=>c<-.55?[BELLY]:[WHITE,OWN])
  k.body([[.95,1.34,.55,.5],[.35,1.5,.56,.62],[-.6,1.5,.56,.64],[-1.3,1.45,.5,.58],[-2.4,1.42,.36,.4],[-4.2,1.42,.18,.22],[-5.75,1.45,.05,.08]],n,(z,c)=>z<.95&&z>.3&&c>.1?[GLASS]:z<.3&&z>-1.25&&c>.12&&c<.82?[GLASS]:c<-.55?[BELLY]:z<-3.4?[WHITE,OWN]:null)
  for(const s of [1,-1]){
    k.use(WHITE,FIXED,()=>k.wing([[[s*.05,2.12],.62,-.98,.24],[[s*3,2.17],.62,-.98,.22],[[s*5.5,2.24],.42,-.72,.12]]))
    k.use(WHITE,OWN,()=>k.wing([[[s*4.7,2.225],.5,-.8,.15],[[s*5.52,2.245],.42,-.72,.13]]))
    k.use(METAL,FIXED,()=>k.rod([s*.5,1.02,-.05],[s*2.55,2.1,-.1],.035,5))
    k.use(WHITE,FIXED,()=>k.wing([[[s*.04,1.5],-4.55,-5.55,.09],[[s*1.7,1.5],-4.85,-5.5,.06]]))
    k.wheel(s*1.1,.24,0,.24,.15,near?14:8);k.use(METAL,FIXED,()=>k.rod([s*.4,.92,-.02],[s*1.06,.26,0],.04,5))
    k.use(WHITE,OWN,()=>k.body([[.38,.32,.02,.05],[.12,.34,.11,.17],[-.16,.34,.11,.16],[-.52,.33,.02,.04]],8,null,s*1.1))
  }
  k.use(WHITE,OWN,()=>k.wing([[[0,1.5],-3.9,-5.6,.1],[[0,2.72],-5,-5.75,.06]],[1,0,0]))
  k.wheel(0,.2,1.65,.2,.13,near?14:8);k.use(METAL,FIXED,()=>k.rod([0,.22,1.65],[0,1,1.75],.035,5));k.use(ink(0xfff6da),LAMP,()=>k.box(-.09,.09,1.08,1.2,2.5,2.53))
  return k.geometry()
}
// A propeller around (0,0,0): the blades when it stands, and a thin disc for when it turns so fast that nobody sees them.
export function blades(count,radius,wide){
  const k=maker()
  k.use(DARK,FIXED,()=>{for(let i=0;i<count;i++){const a=i/count*TAU,s=sin(a),c=cos(a),p=(r,w,z)=>[r*s+w*c,r*c-w*s,z];for(const back of [0,1]){const q=[p(radius*.1,wide*.35,.03),p(radius*.45,wide*.6,.06),p(radius,wide*.3,.02),p(radius,-wide*.25,-.02),p(radius*.45,-wide*.55,-.05),p(radius*.1,-wide*.35,-.03)];if(back)q.reverse();for(let j=1;j<5;j++)k.tri(q[0],q[j],q[j+1])}}})
  k.use(GOLD,FIXED,()=>{for(let i=0;i<count;i++){const a=i/count*TAU,s=sin(a),c=cos(a),p=(r,w,z)=>[r*s+w*c,r*c-w*s,z];k.quad(p(radius*.9,wide*.33,.04),p(radius,wide*.3,.035),p(radius,-wide*.25,.02),p(radius*.9,-wide*.28,.02))}})
  return k.geometry()
}
const BUILD={jet:[jet,jetGear],prop:[prop,propGear],small:[small,null]}
export const hull=(kind,near=true)=>BUILD[kind][0](near)
export const gear=(kind,near=true)=>BUILD[kind][1]?.(near)??null
export const PAINT={fixed:FIXED,own:OWN,cabin:CABIN,lamp:LAMP}
// Two colours in the paint box for each aircraft. The names of the festival's things: lantern, moat, teak, jasmine, lotus, night.
export const LIVERIES=[0xe07a1f,0x1f6f78,0x8c3b2a,0xd9a441,0xb84a78,0x2f3f7f]
