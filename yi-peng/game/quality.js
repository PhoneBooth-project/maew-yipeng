export const QUALITY_FRAMES = 90
export const QUALITY_LIMIT_MS = 24
export const QUALITY_TIERS = ['full','ratio','coat','lite']
// After the first seconds: the length of a look, and how many calm looks it takes to try the finer picture again.
export const WATCH_FRAMES = 150
export const WATCH_CALM = 6
// The finer picture, for a screen with small dots and a chip that has time left. ratio: dots of the picture for one CSS pixel.
// width: the most dots across. late: milliseconds after which a picture comes too late. It comes when at most `calm` of the
// last `look` pictures were late, and goes when more than `most` were, a sixth of a second after the trouble began. After
// `tries` failures it stays away.
export const FINE = {ratio:1.5,width:2560,late:20,look:40,calm:1,most:4,tries:2}

export function median(values){
  if(!values.length)return 0
  const sorted=values.slice().sort((a,b)=>a-b), middle=sorted.length>>1
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2
}

/**
 * Frame-time quality ladder. Call start() when walking starts and frame(deltaMs)
 * once per rendered frame. Each downgrade gets a new, independent sample window.
 *
 * Then the watch goes on, for a phone that gets hot or a Mac that has other work to do at the same time. It takes away only
 * sharpness and hair, never as far as the lite look, and gives them back after a calm while. A try that fails doubles the wait.
 *
 * offer(width) asks for the finer picture on a page that wide: after loading, and again at another place. The only judge is
 * whether the pictures come in time. The clock of the chip is none: with little to do the chip runs slowly, and the same
 * picture takes three times as long. The change itself costs one picture of 15 ms.
 */
export function createQualityController({
  renderer=null, post=null, mirror=null, traffic=null, coat=null,
  resize=()=>{}, onTier=()=>{},
  lite=false, touch=false,
  pixelRatio=globalThis.devicePixelRatio||1,
  frames=QUALITY_FRAMES, limit=QUALITY_LIMIT_MS,
}={}){
  const initialRatio=Math.max(.5,Math.min(pixelRatio,touch?1.5:1))
  let tier=lite?3:0, running=false, settled=Boolean(lite), lastMedian=0, currentCoat=coat, currentRatio=initialRatio
  let samples=[], calm=0, patience=WATCH_CALM, trying=false
  let finer=false, asked=false, failed=0, recent=[], lateOnes=0

  // The reduced picture has three quarters of the dots across, however many that are: on a wide screen the ratio alone would
  // change nothing, because the picture has a greatest width.
  function setRatio(share=tier>=1?.75:1){
    const ratio=finer?Math.min(pixelRatio,FINE.ratio):initialRatio
    currentRatio=ratio*share
    if(post?.setPixelRatio)post.setPixelRatio(ratio,share,finer?FINE.width:undefined)
    else{renderer?.setPixelRatio?.(currentRatio);resize()}
  }
  function offer(width){
    const usual=Math.min(initialRatio,1920/width),better=Math.min(pixelRatio,FINE.ratio,FINE.width/width)
    asked=!(tier||touch||finer||failed>=FINE.tries||better<usual*1.1)
    return state()
  }
  function fine(value){
    finer=value;asked=false;recent=[];lateOnes=0
    setRatio()
    onTier(state())
  }
  // One picture more, on the title flight too. Says whether the finer picture had to go.
  function check(milliseconds){
    if(!finer&&!asked||milliseconds>=400)return false
    const late=milliseconds>FINE.late
    recent.push(late);lateOnes+=late
    if(recent.length>FINE.look)lateOnes-=recent.shift()
    if(!finer){
      if(recent.length===FINE.look&&lateOnes<=FINE.calm)fine(true)
      return false
    }
    if(lateOnes<=FINE.most)return false
    fine(false);failed++;samples=[]
    return true
  }
  function setCoat(value){
    currentCoat=value
    if(currentCoat?.layers)currentCoat.layers(tier>=3?4:tier>=2?8:16)
    return currentCoat
  }
  function applyLite(){
    post?.setLite?.(true)
    mirror?.setLite?.(true)
    traffic?.setLite?.(true)
  }
  function apply(next){
    tier=Math.max(tier,Math.min(3,next));asked=false
    if(tier===1)setRatio()
    if(tier===2)currentCoat?.layers?.(8)
    if(tier===3){currentCoat?.layers?.(4);applyLite();settled=true;running=false}
    samples=[]
    onTier(state())
    return state()
  }
  function state(){
    return {tier,name:finer&&!tier?'fine':QUALITY_TIERS[tier],running,settled,median:lastMedian,sampleCount:samples.length,pixelRatio:currentRatio,lite:tier===3}
  }
  function start(){
    samples=[];lastMedian=0
    if(tier===3){settled=true;running=false;return state()}
    settled=false;running=true
    return state()
  }
  function step(next){
    tier=next;asked=false
    setRatio()
    currentCoat?.layers?.(tier>=2?8:16)
    onTier(state())
  }
  function watch(){
    lastMedian=median(samples)
    samples=[]
    if(lastMedian>limit){
      calm=0
      if(tier>=2)return
      if(trying)patience*=2
      trying=false
      step(tier+1)
    }else if(tier>0){
      if(lastMedian>limit*.8){calm=0;return}
      if(++calm<patience)return
      calm=0;trying=true
      step(tier-1)
    }else if(trying&&++calm>=WATCH_CALM){trying=false;calm=0;patience=WATCH_CALM}
  }
  function frame(milliseconds){
    if(!Number.isFinite(milliseconds)||milliseconds<=0||check(milliseconds))return state()
    // A long gap is a hidden tab or a page being loaded, not a slow picture.
    if(settled&&tier<3){
      if(milliseconds<400&&samples.push(milliseconds)>=WATCH_FRAMES)watch()
      return state()
    }
    if(!running)return state()
    samples.push(milliseconds)
    if(samples.length<frames)return state()
    lastMedian=median(samples)
    if(lastMedian>limit&&tier<3)return apply(tier+1)
    samples=[];running=false;settled=true
    onTier(state())
    return state()
  }
  setRatio()
  if(currentCoat)setCoat(currentCoat)
  if(lite)applyLite()
  return {start,frame,check,state,setCoat,offer,get running(){return running},get lite(){return tier===3}}
}
