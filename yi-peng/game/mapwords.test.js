import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {KINDS,Room,advances,along,chains,clusters,finder,fold,layout,measured,shortName,signs,soonest} from './mapwords.js'

const J=f=>JSON.parse(readFileSync(new URL('../city/'+f,import.meta.url),'utf8'))
// About as wide as the real letters: every cluster 0.62 of its height.
const measure=(text,size=12)=>clusters(text).length*size*.62
const road=(n,p,k='residential')=>({n,p,k})
const hit=(a,b,pad=0)=>a[0]<b[2]-pad&&a[2]>b[0]+pad&&a[1]<b[3]-pad&&a[3]>b[1]+pad

describe('Thai letters',()=>{
  test('a consonant keeps its vowel and its tone mark',()=>{
    for(const text of ['น้ำปิง','ถนนราชดำเนิน','แจ่งกู่เฮือง','วัดป่าพร้าวใน','ก๊ะต๊ำ']){
      const c=clusters(text);expect(c.join('')).toBe(text)
      for(const g of c)expect(g,text).not.toMatch(/^[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/)
    }
    expect(clusters('น้ำ').length).toBe(1)
  })
  test('a long name goes into two lines between two words, and a short one stays whole',()=>{
    const long='โรงพยาบาลมหาราชนครเชียงใหม่ (สวนดอก)',m=t=>measure(t),two=fold(long,130,m)
    expect(two.length).toBe(2);expect(two.join('').replaceAll(' ','')).toBe(long.replaceAll(' ',''))
    expect(Math.max(...two.map(m))).toBeLessThan(m(long)*.75);expect(two[1]).not.toMatch(/^[)ๆฯ\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/)
    expect(fold('วัดพระสิงห์',130,m)).toEqual(['วัดพระสิงห์'])
  })
  test('a lane is called by its number where there is no room for more',()=>{
    expect(shortName('ถนนมูลเมือง ซอย 7ก')).toBe('ซอย 7ก');expect(shortName('ถนนราชดำเนิน ซอย7')).toBe('ซอย 7');expect(shortName('ถนนราชดำเนิน')).toBe('ถนนราชดำเนิน')
  })
})

describe('names along streets',()=>{
  test('pieces with one name become one line, whatever their direction, straight on where the street forks',()=>{
    const [a,...more]=chains([road('ถนน ก',[[0,0],[50,0]]),road('ถนน ก',[[100,0],[50,0]]),road('ถนน ก',[[100,0],[160,5]]),road('ถนน ก',[[100,0],[100,60]]),road('ถนน ข',[[0,9],[9,9]])])
    expect(a.n).toBe('ถนน ก');expect(Math.round(a.length)).toBe(160);expect(a.p.length).toBe(4)
    expect(more.map(l=>l.n+Math.round(l.length)).sort()).toEqual(['ถนน ก60','ถนน ข9'])
  })
  test('a text on a straight line is written in one piece, from left to right even if the street runs the other way',()=>{
    const w=advances('ถนนท่าแพ',12,measure),wide=w.at(-1)
    for(const p of [[[0,0],[300,0]],[[300,0],[0,0]]]){const a=along(measured(p),150,wide,w);expect(a.flat).toBe(true);expect(Math.abs(a.turn)).toBeLessThan(1e-6);expect(a.glyphs[0][0]).toBeLessThan(a.glyphs.at(-1)[0]);expect(a.x).toBeCloseTo(150)}
    expect(along(measured([[0,0],[wide-4,0]]),20,wide,w)).toBeNull()
  })
  test('on a bend every letter lies on the line; round a corner nothing is written',()=>{
    const arc=Array.from({length:40},(_,i)=>[200*Math.sin(i/39*1.2),-200*Math.cos(i/39*1.2)]),w=advances('ถนนห้วยแก้ว',13,measure),line=measured(arc),a=along(line,line.length/2,w.at(-1),w)
    expect(a.flat).toBe(false);for(const [x,y] of a.glyphs)expect(Math.abs(Math.hypot(x,y)-200)).toBeLessThan(.6)
    const corner=measured([[0,0],[80,0],[80,80]]);expect(along(corner,80,w.at(-1),w)).toBeNull()
  })
})

test('two boxes never share a spot of the page',()=>{
  const r=new Room();r.take([0,0,50,10]);expect(r.free([40,5,60,20])).toBe(false);expect(r.free([51,0,60,10])).toBe(true);expect(r.free([51,0,60,10],3)).toBe(false);expect(r.free([-900,-900,-800,-890])).toBe(true)
})
test('big grounds show their name from farther away than small ones',()=>{
  for(const k of ['temple','school','hospital','park']){expect(soonest(k,30000)).toBeLessThan(soonest(k,5000));expect(soonest(k,5000)).toBeLessThan(soonest(k,0))}
})

// The real town, as far as its data lie here.
const city=J('city.json'),extra=J('maplabels.json')
let sights=[];try{sights=J('places.json').places}catch{}
const stub=[{id:'phrasingh',n:'วัดพระสิงห์',en:'Wat Phra Singh',kind:'temple',at:[-474,-32]},{id:'thaphae',n:'ประตูท่าแพ',en:'Tha Phae Gate',kind:'gate',at:[777,59],zone:'thaphae'},{id:'airport',n:'ท่าอากาศยานเชียงใหม่',en:'Airport',kind:'airport',at:[-1875,2136]}]
const zones=[{id:'thaphae',name:'ประตูท่าแพ',at:[790,60]},{id:'sea',name:'ทะเลเชียงใหม่ (ฝัน)',at:[-2360,4400]}]
const marks=signs(sights.length?sights:stub,extra,zones),streets=chains(city.roads),brooks=extra.water.map(([n,,row])=>{let x=0,z=0;const p=[];for(let i=0;i<row.length;i+=2){x+=row[i];z+=row[i+1];p.push([x/10,z/10])}const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);return {n,p,wide:/^แม่น้ำ/.test(n)?9:6,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}})

describe('the map of the real town',()=>{
  test('no place stands on it twice, and the six modelled ones are all there',()=>{
    for(const n of ['วัดพระสิงห์','ประตูท่าแพ'])expect(marks.filter(s=>s.n===n&&!s.town).length,n).toBe(1)
    expect(marks.filter(s=>s.kind==='airport').length).toBe(1);for(const z of zones)expect(marks.some(s=>s.zone===z)).toBe(true)
    for(const s of marks)if(s.kind!=='truck')expect(KINDS[s.kind],s.kind).toBeDefined()
  })
  test('at every scale no name lies over another, and it is quick',()=>{
    for(const c of [.06,.12,.3,.62,1.1,2,4]){
      const t=performance.now(),plan=layout({signs:marks,streets,brooks,view:{x:80,z:-20,c,w:1380,h:830},more:150,measure}),ms=performance.now()-t
      const boxes=[...plan.signs.flatMap(s=>s.lines.length?[s.box,...s.dot?[s.dot]:[]]:[s.dot]),...plan.lines.flatMap(l=>l.boxes.map(b=>Object.assign(b,{of:l})))]
      let over=0;for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if((!boxes[i].of||boxes[i].of!==boxes[j].of)&&hit(boxes[i],boxes[j],.01))over++
      expect(over,'scale '+c).toBe(0);expect(plan.signs.length+plan.lines.length,'scale '+c).toBeGreaterThan(9);expect(ms).toBeLessThan(120)
    }
  })
  test('the modelled places keep their lanterns from every distance at which they do not cover each other',()=>{
    for(const c of [.12,.3,1]){
      const plan=layout({signs:marks,streets,brooks,view:{x:80,z:-20,c,w:1380,h:830},more:150,measure,avoid:[[800,61,17]]})
      for(const s of marks)if(s.zone&&Math.abs(s.x-80)*c<680&&Math.abs(s.z+20)*c<400)expect(plan.signs.some(p=>p.sign===s),s.n+' '+c).toBe(true)
    }
  })
  test('nothing is written where the player stands, and a name keeps its side while the map moves a little',()=>{
    const view={x:80,z:-20,c:.62,w:1380,h:830},at=[343,24,17],plan=layout({signs:marks,streets,brooks,view,more:150,measure,avoid:[at]})
    const me=[(at[0]-view.x)*view.c-17,(at[1]-view.z)*view.c-17,(at[0]-view.x)*view.c+17,(at[1]-view.z)*view.c+17]
    for(const s of plan.signs)if(s.lines.length)expect(hit(s.box,me)).toBe(false);for(const l of plan.lines)for(const b of l.boxes)expect(hit(b,me)).toBe(false)
    const next=layout({signs:marks,streets,brooks,view:{...view,x:view.x+30,z:view.z+12},more:150,measure}),was=layout({signs:marks,streets,brooks,view,more:150,measure})
    const side=new Map(was.signs.map(s=>[s.sign,s.side]));let same=0,all=0
    for(const s of next.signs)if(side.has(s.sign)&&Math.abs(s.x)<600&&Math.abs(s.y)<350){all++;if(side.get(s.sign)===s.side)same++}
    expect(all).toBeGreaterThan(15);expect(same/all).toBeGreaterThan(.9)
  })
  test('the search finds by Thai and English, without tone marks and without the word for street or temple',()=>{
    const find=finder(marks,streets,extra.streets),first=q=>find(q)[0]?.n
    expect(first('ท่าแพ')).toBe('ประตูท่าแพ');expect(first('พระสิงห์')).toMatch(/พระสิงห์/);expect(first('ถนนราชดำเนิน')).toBe('ถนนราชดำเนิน')
    expect(find('chiang man').map(r=>r.n)).toContain('วัดเชียงมั่น');expect(find('วัดเชียงมัน').map(r=>r.n)).toContain('วัดเชียงมั่น');expect(find('nimman').length).toBeGreaterThan(0)
    expect(find('')).toEqual([]);expect(find('ฮฮฮฮ')).toEqual([])
  })
})
