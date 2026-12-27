// The three commands of Blender that everything is built with: G moves, R turns, S sizes. A letter, then an axis, then a number
// if one likes: "S Y 1.9" reads "size, along Y, 1.9 times". Pointer places are in dots of the page, everything else in metres.
import {Quaternion,Vector3} from 'three'

// Blender's names: Z is up, Y runs away from whoever stands in front.
export const AXES={X:new Vector3(1,0,0),Y:new Vector3(0,0,-1),Z:new Vector3(0,1,0)}
const PART={X:'x',Y:'z',Z:'y'}
const NAMES={G:'ย้าย',R:'หมุน',S:'ขนาด'},UNIT={G:' ม.',R:'°',S:' เท่า'}

// `eye`: where the camera looks from, as its right, up and back directions, how many metres one dot is at the thing, where the
// middle of the thing is on the page, and `flat(v)`: how far a vector of one metre reaches on the page.
export function begin(kind,thing,at,eye){
  return {kind,axis:null,typed:'',from:{...at},now:{...at},eye,
    position:thing.position.clone(),quaternion:thing.quaternion.clone(),scale:thing.scale.clone()}
}
const angle=(p,c)=>Math.atan2(c.y-p.y,p.x-c.x)*180/Math.PI
const wrap=d=>((d+540)%360)-180

export function amount(op){
  const {kind,axis,from,now,eye}=op,number=op.typed===''||op.typed==='-'?NaN:Number(op.typed)
  if(Number.isFinite(number))return number
  if(kind==='G'){
    if(!axis)return Math.hypot(now.x-from.x,now.y-from.y)*eye.metres
    const a=eye.flat(AXES[axis]),long=a.x*a.x+a.y*a.y
    // Straight into the picture nobody can pull anything.
    return long<4?0:((now.x-from.x)*a.x+(now.y-from.y)*a.y)/long
  }
  if(kind==='R'){
    // As Blender counts: a free turn with the clock is positive, a turn about an axis goes by the right hand.
    const turn=wrap(angle(now,eye.centre)-angle(from,eye.centre))
    return !axis||AXES[axis].dot(eye.back)<0?-turn:turn
  }
  const far=p=>Math.max(24,Math.hypot(p.x-eye.centre.x,p.y-eye.centre.y))
  return far(now)/far(from)
}

export function result(op){
  const n=amount(op),{kind,axis,eye}=op,typed=op.typed!==''&&op.typed!=='-'
  const position=op.position.clone(),quaternion=op.quaternion.clone(),scale=op.scale.clone()
  if(kind==='G'){
    if(axis||typed)position.addScaledVector(AXES[axis??'X'],n)
    else position.addScaledVector(eye.right,(op.now.x-op.from.x)*eye.metres).addScaledVector(eye.up,(op.from.y-op.now.y)*eye.metres)
  }else if(kind==='R'){
    quaternion.premultiply(new Quaternion().setFromAxisAngle(axis?AXES[axis]:eye.back.clone().negate(),n*Math.PI/180))
  }else if(axis)scale[PART[axis]]*=n
  else scale.multiplyScalar(n)
  return {position,quaternion,scale}
}

// Letters X Y Z choose an axis, the same letter again lets it go. Digits build a number.
export function press(op,key){
  if('XYZ'.includes(key))op.axis=op.axis===key?null:key
  else if(key==='Backspace')op.typed=op.typed.slice(0,-1)
  else if(key==='-')op.typed=op.typed.startsWith('-')?op.typed.slice(1):'-'+op.typed
  else if(/^[0-9]$/.test(key)||key==='.'&&!op.typed.includes('.'))op.typed+=key
  else return false
  return true
}
export function words(op){
  const n=op.typed!==''?op.typed:amount(op).toFixed(op.kind==='R'?0:2)
  return [NAMES[op.kind],op.axis?'แกน '+op.axis:null,n+UNIT[op.kind]].filter(Boolean).join('  ·  ')
}
