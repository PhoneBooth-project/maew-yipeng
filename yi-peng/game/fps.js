// Pictures a second as the player gets them. The mean alone hides a stall, so the slowest picture of the last two seconds
// stands beside it and the small graph shows every one of the last sixty.
export function frameStats(size=512){
  const at=new Float64Array(size),took=new Float32Array(size)
  let n=0,last=0
  return {
    add(now){
      if(last&&now-last<1000){at[n%size]=now;took[n%size]=now-last;n++}
      last=now
    },
    read(now=last,span=1000){
      let frames=0,sum=0,slow=0
      for(let i=n-1;i>=Math.max(0,n-size);i--){
        const age=now-at[i%size]
        if(age>=2*span)break
        slow=Math.max(slow,took[i%size])
        if(age<span){frames++;sum+=took[i%size]}
      }
      return {fps:sum?Math.round(frames*1000/sum):0,mean:frames?sum/frames:0,slow}
    },
    recent(count){return Array.from({length:Math.min(count,n,size)},(_,i,a)=>took[(n-1-i)%size]).reverse()}
  }
}
export const colour=ms=>ms<=17.5?'#8ff0b4':ms<=34?'#ffd397':'#ff8367'

export function frameMeter(el,words,details,store){
  const stats=frameStats(),bars=60
  el.innerHTML='<canvas></canvas><b></b><small></small>'
  const [canvas,number,more]=el.children,g=canvas.getContext('2d')
  const sharp=Math.min(2,devicePixelRatio||1)
  canvas.width=bars*2*sharp;canvas.height=22*sharp
  let shownAt=0
  const keep=()=>{try{store?.setItem('yi-peng-fps',el.hidden?'off':el.classList.contains('open')?'more':'on')}catch{}}
  let state='on'
  try{state=store?.getItem('yi-peng-fps')??'on'}catch{}
  el.hidden=state==='off';el.classList.toggle('open',state==='more')
  el.onclick=()=>{el.classList.toggle('open');keep();shownAt=0}
  return {stats,
    toggle(){el.hidden=!el.hidden;keep();return !el.hidden},
    frame(now){
      stats.add(now)
      if(el.hidden||now-shownAt<250)return
      shownAt=now
      const {fps,mean,slow}=stats.read()
      if(!fps)return
      number.textContent=fps+' FPS'
      number.style.color=colour(1000/fps)
      const w=canvas.width/bars,h=canvas.height
      g.clearRect(0,0,canvas.width,h)
      stats.recent(bars).forEach((ms,i,all)=>{
        const tall=Math.max(1,Math.min(1,ms/50)*h)
        g.fillStyle=colour(ms)
        g.fillRect((bars-all.length+i)*w,h-tall,w-sharp*.6,tall)
      })
      if(el.classList.contains('open')){
        const d=details()
        more.textContent=words.line.replace('{mean}',mean.toFixed(1)).replace('{slow}',Math.round(slow))+'\n'+words[d.quality]+' · '+words.cars.replace('{n}',d.cars.toLocaleString('en'))
      }else more.textContent=''
    }
  }
}
