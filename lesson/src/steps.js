// Lesson one: a kitten out of simple lumps. Where the lumps belong is measured on the bones of the real kitten, so that the fur
// fits over them in the end. Metres, y up, the kitten looks along z.
import {Euler,Quaternion,Vector3} from 'three'

const v=(x,y,z)=>new Vector3(x,y,z),clamp=x=>Math.min(1,Math.max(0,x))
const goal=(position,{lean=0,scale=v(1,1,1)}={})=>({position,scale,quaternion:new Quaternion().setFromEuler(new Euler(0,0,-lean*Math.PI/180))})
export const EAR=20,LONG=1.86
export const GOAL={
  head:goal(v(0,.572,.215)),
  body:goal(v(0,.345,-.045),{scale:v(1,.95,LONG)}),
  ear:goal(v(.139,.716,.185),{lean:EAR}),
  front:goal(v(.088,.15,.17)),
  hind:goal(v(.1,.15,-.235)),
  tail:goal(v(0,.69,-.45)),
}
export const TAIL_ROOT=v(0,.36,-.25)
// The tail hangs between its root and the lump at its tip, bent as a cat carries it.
export function tailAt(t,tip,out=new Vector3()){
  const a=(1-t)**3,b=3*t*(1-t)**2,c=3*t*t*(1-t),d=t**3
  return out.set(0,0,0).addScaledVector(TAIL_ROOT,a).addScaledVector(v(tip.x*.2,TAIL_ROOT.y+.04,TAIL_ROOT.z-.12),b)
    .addScaledVector(v(tip.x*.8,tip.y-.01,tip.z+.18),c).addScaledVector(tip,d)
}
// How far a turned thing leans to its left, in degrees.
export const lean=q=>{const up=v(0,1,0).applyQuaternion(q);return Math.atan2(up.x,up.y)*180/Math.PI}

// How wrong a lump still is: metres from its place, how much too large or small (0: right), degrees from its turn.
export function off(s,thing){
  const g=GOAL[s.thing],part=k=>Math.abs(Math.log(thing.scale[k]/g.scale[k]))
  return {place:thing.position.distanceTo(g.position),size:part('x')+part('y')+part('z'),turn:s.id==='tail'?0:thing.quaternion.angleTo(g.quaternion)*180/Math.PI}
}
// How well it sits, 0 to 1. `far` is where the thing the task asks for begins; the two others only count when somebody spoils them.
export function fit(s,thing){
  const o=off(s,thing),far={place:.3,size:.7,turn:70,...s.far}
  return clamp(1-o.place/far.place)*clamp(1-o.size/far.size)*clamp(1-o.turn/far.turn)
}
export function good(s,thing){const o=off(s,thing);return o.place<.055&&o.size<.11&&o.turn<6}
// A usual slip gets a word of its own. `touch`: there are no keys under a finger.
export function slip(s,thing,touch=false){
  const o=off(s,thing),back=touch?'กดย้อนแล้วลองใหม่':'กด Ctrl Z แล้วลองใหม่'
  if(s.asks!=='S'){if(o.size>.12)return 'ก้อนนี้ขนาดพอดีอยู่แล้ว ไม่ต้องย่อขยาย '+back}
  else if(thing.scale.x>1.12)return (touch?'อ้วนกลมไปแล้วจ้ะ ลืมเลือกแกน Y หรือเปล่า ':'อ้วนกลมไปแล้วจ้ะ ลืมกด Y หรือเปล่า ')+back
  if(s.asks!=='R'){if(o.turn>8)return 'ขั้นนี้ไม่ต้องหมุนจ้ะ '+back}
  else if(lean(thing.quaternion)<-4)return 'เอียงเข้าหากันแล้ว ลองวนอีกทางนะ'
  if(s.asks!=='G'&&o.place>.05)return 'ก้อนนี้อยู่ถูกที่แล้ว ไม่ต้องย้าย '+back
  return null
}

// `asks`: the command of the task. `keys`: what granny presses, `how` and `touch`: how she says it.
export const STEPS=[
  {id:'head',view:'front',asks:'G',keys:['G'],thing:'head',far:{place:.607},
    title:'วางหัว',say:'เห็นเงาแหมวใสๆ ไหมหลาน ก้อนกลมๆ นี่แหละหัวมัน เอาไปวางให้ตรงเงาหน่อย',
    how:['กด','{G}','แล้วเลื่อนเมาส์ คลิกเพื่อวาง'],touch:'ลากก้อนกลมไปทับเงา',
    learn:'G มาจาก Grab แปลว่าคว้า ใน Blender ก็ปุ่มนี้แหละ'},
  {id:'body',view:'side',asks:'S',keys:['S','Y'],thing:'body',far:{size:Math.log(LONG)},
    title:'ยืดตัว',say:'ตัวแหมวมันยาว แต่ก้อนนี้กลมไป ยืดเฉพาะแนวยาวนะ อย่าให้อ้วนขึ้น',
    how:['กด','{S}','ตามด้วย','{Y}','แล้วเลื่อนเมาส์ออก คลิกเมื่อเต็มเงา'],touch:'เลือกขนาด กับแกน Y แล้วลากออกจากตัว',
    learn:'กดชื่อแกนต่อท้าย คือสั่งให้ทำแค่แนวนั้น จะพิมพ์ตัวเลขตามไปเลยก็ได้'},
  {id:'ear',view:'front',asks:'R',keys:['R'],thing:'ear',far:{turn:EAR*1.3},
    title:'เอียงหู',say:'หูตั้งตรงแบบนี้เหมือนใส่หมวกปาร์ตี้เลย เอียงออกข้างอีกนิด',
    how:['กด','{R}','แล้วเลื่อนเมาส์วนรอบหู คลิกเมื่อตรงเงา'],touch:'เลือกหมุน แล้วลากวนรอบหู',
    learn:'ทำหูข้างเดียวพอ อีกข้างได้มาเอง ใน Blender เรียกว่า Mirror'},
  {id:'legs',view:'side',asks:'G',keys:['Shift','D','Y'],thing:'hind',copy:'front',far:{place:.405},
    title:'ก๊อปขา',say:'ขาหน้ามีแล้ว ขาหลังไม่ต้องปั้นใหม่ ก๊อปเอาสิ ขี้เกียจให้เป็นนะหลาน',
    how:['กด','{Shift}','{D}','ตามด้วย','{Y}','แล้วเลื่อนไปที่ขาหลัง คลิกเพื่อวาง'],touch:'กดปุ่มก๊อป แล้วลากขาไปข้างหลัง',
    learn:'Shift D คือก๊อปแล้วคว้าต่อเลย ได้ขาครบสี่เพราะ Mirror ช่วยอีกแรง'},
  {id:'tail',view:'side',asks:'G',keys:['G'],thing:'tail',far:{place:.481},
    title:'ชูหาง',say:'แหมวอารมณ์ดีหางต้องชู จับปลายหางยกขึ้นหน่อย ที่เหลือมันตามไปเอง',
    how:['กด','{G}','แล้วยกปลายหางขึ้น คลิกเพื่อวาง'],touch:'ลากก้อนปลายหางขึ้นไปตามเงา',
    learn:'ใน Blender หางแบบนี้คือเส้น Curve ขยับปลายจุดเดียว ทั้งเส้นงอตาม'},
]
