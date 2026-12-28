import {describe,expect,test} from 'bun:test'
import {CELLS,EXACT,ROW,ROWS,area,boxes,cellAt,doors,frontSides,heading,mixed,plan,shopCell,units} from './house-plan.js'

const square=[[0,0],[12,0],[12,8],[0,8]],turnedBy=(p,a)=>p.map(([x,z])=>[x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a)])
describe('what a house looks like',()=>{
  test('64 pictures, each of them in use, sixteen places in every row',()=>{
    expect(CELLS.length).toBe(64);expect(new Set(CELLS).size).toBe(64)
    const used=new Set(Object.values(ROWS).flat());for(const n of ['noodle_shop','balcony_plants','temple_door','teak_balcony','corrugated_wall'])expect(used.has(CELLS.indexOf(n)),n).toBeTrue()
    expect(ROW.length).toBeLessThanOrEqual(EXACT)
  })
  test('numbers mix the same way every time and spread evenly',()=>{
    expect(mixed(1,2,3)).toBe(mixed(1,2,3));const n=Array(10).fill(0);for(let i=0;i<20000;i++)n[mixed(i,3,7)%10]++
    for(const k of n)expect(Math.abs(k-2000)).toBeLessThan(200)
    expect(Number.isInteger(mixed(65535,40,30))&&mixed(65535,40,30)>=0).toBeTrue()
  })
  test('one storey of a row looks alike, but not all of it',()=>{
    let same=0,all=0
    for(let seed=0;seed<400;seed++){const list=Array.from({length:8},(_,u)=>cellAt(seed,u,1,ROW.indexOf('rooms'))),most=Math.max(...list.map(c=>list.filter(v=>v===c).length));same+=most;all+=8}
    expect(same/all).toBeGreaterThan(.62);expect(same/all).toBeLessThan(.92);expect(cellAt(5,2,0,EXACT+9)).toBe(9)
  })
  test('a turned house knows its direction, and one box is enough for it',()=>{
    for(const a of [0,.1,.4,-.3]){
      const p=turnedBy(square,a),[b,...rest]=boxes(p);expect(rest.length).toBe(0);expect(Math.abs(Math.sin(4*(heading(p)-a)))).toBeLessThan(1e-6)
      expect([b.w,b.d].map(v=>Math.round(v)).sort((x,y)=>x-y)).toEqual([8,12]);const [mx,mz]=turnedBy([[6,4]],a)[0];expect(b.x).toBeCloseTo(mx,5);expect(b.z).toBeCloseTo(mz,5)
    }
  })
  test('an L gets two roofs that cover it and nothing else',()=>{
    const L=[[0,0],[20,0],[20,6],[8,6],[8,18],[0,18]],list=boxes(L);expect(list.length).toBe(2)
    expect(list.reduce((s,b)=>s+b.w*b.d,0)).toBeCloseTo(Math.abs(area(L)),4)
    const U=[[0,0],[30,0],[30,20],[22,20],[22,8],[8,8],[8,20],[0,20]];expect(boxes(turnedBy(U,.2)).length).toBe(3)
  })
  test('only sides that look at a street are fronts, whichever way round the outline runs',()=>{
    const street=[{a:[-50,-6],b:[60,-6],half:3,road:{k:'tertiary'}}],near=()=>street
    const one=frontSides(square,near),two=frontSides([...square].reverse(),near)
    expect(one.fronts.map(v=>v>=0)).toEqual([true,false,false,false]);expect(one.busy).toBeTrue();expect(two.fronts.filter(v=>v>=0).length).toBe(1)
    expect(two.fronts[2]).toBeCloseTo(3);expect(frontSides(square,()=>[]).fronts.every(v=>v<0)).toBeTrue()
  })
  test('the five busy old-town streets get modern open fronts, but their sois and Nimman do not',()=>{
    const by=name=>frontSides(square,()=>[{a:[-50,-6],b:[60,-6],half:3,road:{k:'residential',n:name}}])
    for(const name of ['ถนนราชดำเนิน','Ratchadamnoen Road','Ratvithi Road','ถนนมูลเมือง','Moon Muang Rd.','ถนน ท่าแพ','Tha Phae Road','ถนนลอยเคราะห์','Loi Kroh Road'])expect(by(name).modern,name).toBeTrue()
    for(const name of ['ถนนราชดำเนิน ซอย 2','Nimman Road','ถนนนิมมานเหมินท์','ถนนลอยเคราะห์ 4','ถนนลอยเคราะห์2','ถนนลอยเคราะห์ 3','ราชดำเนินน้า 1','ราชดำเนินน้า 2'])expect(by(name).modern,name).toBeFalse()
    const p=plan({id:1,points:square,height:7,known:'row',fronts:[3,-1,-1,-1],modern:true})
    expect(ROW[p.sides[0].ground]).toBe('modern');expect(ROWS.modern.filter(i=>/shutter|gate/.test(CELLS[i])).length).toBe(0)
    expect(ROWS.shops.filter(i=>/shutter|gate/.test(CELLS[i])).length).toBeLessThan(ROWS.shut.filter(i=>/shutter|gate/.test(CELLS[i])).length)
  })
  test('a house by the main street is a row of shops, a small one in the yard a shed, a high one a tower',()=>{
    let rows=0;for(let id=0;id<300;id++)rows+=plan({id,points:square,height:7,fronts:[3,-1,-1,-1],busy:true}).kind==='row'
    expect(rows).toBeGreaterThan(210);expect(plan({id:4,points:[[0,0],[5,0],[5,5],[0,5]],height:3}).kind).toBe('hut')
    const t=plan({id:9,points:square,height:30});expect(t.kind).toBe('tower');expect(t.top).toBe('flat');expect(t.storeys).toBe(10)
    const s=plan({id:9,points:square,height:4,known:'school',floors:3});expect(s.storeys).toBe(3);expect(s.height).toBeGreaterThan(8.6)
    const back=plan({id:3,points:square,height:6});expect(back.sides.filter(v=>v.front).length).toBe(1)
  })
  test('tiles from the picture stay tiles, whatever the house is',()=>{for(let id=0;id<60;id++){const p=plan({id,points:square,height:7,roof:1+16*7});expect(p.top).toBe('tiles');expect(p.roof[0]).toBeGreaterThan(p.roof[2]*3)}})
  test('shops go to the nearest unit at the street and never share one',()=>{
    const p=plan({id:1,points:[[0,0],[24,0],[24,9],[0,9]],height:7,fronts:[2,-1,-1,-1]}),list=doors([[0,0],[24,0],[24,9],[0,9]],p.sides,[{word:'coffee',x:2,z:1},{word:'massage',x:2.5,z:.4},{word:'laundry',x:23,z:5}])
    expect(list.map(d=>[d.side,d.unit,d.word])).toEqual([[0,0,'coffee'],[0,1,'massage'],[0,5,'laundry']]);expect(CELLS[shopCell('laundry')]).toBe('laundry_machines')
    expect(units(1.5).part).toBeTrue();expect(units(9)).toEqual({n:2,part:false})
  })
  test('every 2026 shop kind has a recognisable open wall picture',()=>{
    const words='specialtycoffee cafe brunch bakery bubbletea vegan khaosoi northern japanese korean pizza burger icecream cowork hostel boutiquehotel guesthouse yoga fitness massage nails barber clinic dentist pharmacy optician phones computer convenience supermarket clothes secondhand crafts books flowers pets laundry scooters tours bank exchange printshop language gallery juice noodles beauty spa restaurant hotel coffee minimart thaifood breakfast haircut glasses motorbikes gifts copies sushi tailor fruit grocery market'.split(' ')
    for(const word of words)expect(CELLS[shopCell(word)],word).not.toBe('shutter_half_open')
  })
  test('a known old teak house stays teak even beside a modern street',()=>{
    const p=plan({id:7,points:square,height:7,known:'teak',fronts:[3,-1,-1,-1],busy:true,modern:true})
    expect(p.kind).toBe('teak');expect(ROW[p.sides[0].ground]).toBe('teak')
  })
})
