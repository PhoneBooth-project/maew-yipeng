// The welcome screen's progress. One number, made of what has really happened: the bytes that have arrived, counted against
// the server's list of files, and the building steps that are finished, weighted by the time each took on a fast laptop.
const BYTES=.66
export const STEPS={places:420,streets:760,houses:3000,trees:900,kitten:120,light:900}

export function share(got,total,done){
  const work=Object.values(STEPS).reduce((a,b)=>a+b,0)
  return BYTES*(total?Math.min(1,got/total):0)+(1-BYTES)*Math.min(1,done/work)
}

export function loading(button,line,curtain){
  // The game may live in a folder of a site: names on the list are counted from there.
  const home=globalThis.location?new URL('.',location.href).pathname:'/'
  const plain=globalThis.fetch,label=button.querySelector('b'),times={}
  const arrived=new Map()
  let files=null,total=0,done=0,words=null,step=null,since=performance.now(),over=false,shown=''
  function show(){
    if(over)return
    let got=0
    if(files)for(const [name,size] of arrived)got+=Math.min(size,files[name]??0)
    const p=share(got,total,done+(step?STEPS[step.name]*step.part:0))
    const text=(words?.loading??label.textContent)+(words?'  '+Math.floor(p*100)+'%':'')
    const mega=n=>Math.round(n/1e6)
    const below=!words?'':step?words.load[step.name]:words.load.city.replace('{n}',mega(got)).replace('{total}',mega(total))
    if(shown===text+below)return
    shown=text+below
    label.textContent=text;line.textContent=below
    button.style.setProperty('--load',(p*100).toFixed(1)+'%')
  }
  function fail(e){
    if(over)return
    over=true
    console.error('start',e?.reason??e?.message??e)
    button.classList.add('failed')
    button.disabled=false
    label.textContent=words?.load.failed??'โหลดไม่ครบ แตะเพื่อลองใหม่'
    line.textContent=''
    button.onclick=()=>location.reload()
  }
  addEventListener('error',fail)
  addEventListener('unhandledrejection',fail)
  // Every loader of the game ends in fetch, so one counter here sees them all. Pictures inside a model are fetched a second
  // time from memory (blob:) and are not on the server's list.
  globalThis.fetch=async(...request)=>{
    const answer=await plain(...request)
    if(over||!answer.ok||!answer.body)return answer
    const name=new URL(request[0].url??request[0],location.href).pathname.replace(home,'')
    if(files&&!(name in files))return answer
    arrived.set(name,0)
    const counter=new TransformStream({transform(chunk,out){arrived.set(name,arrived.get(name)+chunk.byteLength);show();out.enqueue(chunk)}})
    return new Response(answer.body.pipeThrough(counter),{status:answer.status,statusText:answer.statusText,headers:answer.headers})
  }
  plain('./game/files.json').then(r=>r.ok?r.json():{}).then(list=>{
    files=list;total=Object.values(list).reduce((a,b)=>a+b,0);show()
  }).catch(()=>{})
  // Give the browser one picture between two long pieces of work. A hidden tab paints nothing and must not wait for it.
  const paint=()=>document.hidden?Promise.resolve():new Promise(next=>{
    const late=setTimeout(next,80)
    requestAnimationFrame(()=>setTimeout(()=>{clearTimeout(late);next()}))
  })
  function close(){
    const now=performance.now()
    times[step?.name??'download']=Math.round(now-since);since=now
    if(step)done+=STEPS[step.name]
    step=null
  }
  return {times,
    set words(value){words=value;show()},
    async step(name){close();step={name,part:0};show();await paint()},
    async part(value){step.part=value;show();await paint()},
    done(){
      if(over)return false
      close();over=true
      globalThis.fetch=plain
      removeEventListener('error',fail);removeEventListener('unhandledrejection',fail)
      button.style.removeProperty('--load')
      line.textContent='';button.disabled=false
      label.textContent=words.start
      curtain.classList.add('open')
      return true
    }
  }
}
