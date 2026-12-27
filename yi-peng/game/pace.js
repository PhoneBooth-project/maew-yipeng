// Even pictures instead of as many as possible. A screen with 120 refreshes a second would get 80 uneven pictures, and that
// looks like stutter (and heats the machine): it gets exactly every second refresh, 60 even ones. Screens up to 100 Hz get
// every refresh.
const MOST=1000/58
export function pacer(){
  const fastest=[]
  let before=0,drawn=-Infinity,refresh=1000/60
  return {
    get refresh(){return refresh},
    get every(){return Math.max(1,Math.floor(MOST/refresh+.05))},
    // The refresh is the third shortest gap ever seen, so that a stray one does not count. A slow picture only makes gaps longer.
    due(now){
      const gap=now-before
      before=now
      if(gap>3.5&&gap<40&&(fastest.length<3||gap<fastest[2])){
        fastest.push(gap);fastest.sort((a,b)=>a-b);fastest.length=Math.min(3,fastest.length)
        if(fastest.length===3)refresh=fastest[2]
      }
      if(now-drawn<(this.every-.5)*refresh)return false
      drawn=now
      return true
    }
  }
}
