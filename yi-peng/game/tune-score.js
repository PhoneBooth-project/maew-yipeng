// A note is heard once; only a completed phrase or umbrella row earns a star.
export function tuneScore(notes,pads,phrases){
  const taken=new Uint8Array(notes.length),bounced=new Uint8Array(pads.length)
  const counts=new Uint16Array(phrases.length),rows=new Map(),finished=new Set()
  const owners=new Int32Array(notes.length).fill(-1)
  for(let i=0;i<phrases.length;i++){
    const p=phrases[i]
    for(let j=p.first;j<=p.last;j++)owners[j]=i
  }
  for(const p of pads)rows.set(p.row,(rows.get(p.row)??0)+1)
  let cursor=0,stars=0,caught=0,passed=0,completeCaught=0
  return {
    get stars(){return stars},get caught(){return caught},get passed(){return passed},
    get phrase(){return cursor},get have(){return counts[cursor]??0},
    get share(){return passed?completeCaught/passed:0},
    catch(index){
      if(!notes[index]||taken[index])return false
      taken[index]=1;notes[index].collected=true;caught++
      const owner=owners[index]
      if(owner>=0)counts[owner]++
      return true
    },
    pass(d){
      const whole=[]
      // A fast ride can cross two boundaries between pictures.
      while(cursor<phrases.length&&d>phrases[cursor].to){
        const p=phrases[cursor],have=counts[cursor]
        passed+=p.last-p.first+1;completeCaught+=have
        if(have>=p.need){stars++;whole.push(cursor)}
        cursor++
      }
      return whole
    },
    bounce(index){
      const pad=pads[index]
      if(!pad||bounced[index])return false
      bounced[index]=1
      const left=rows.get(pad.row)-1;rows.set(pad.row,left)
      if(left||finished.has(pad.row))return false
      finished.add(pad.row);stars++;return true
    }
  }
}

// An unfinished last phrase cannot inflate the best score above 100%.
export function rideBest(best,score){
  const share=score.share
  return score.passed>=8&&share>=.5&&share>best+.005?share:null
}
