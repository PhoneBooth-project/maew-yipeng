// Unlocks use the same saved five lanterns as the lights at each place.
export function unlockedCards(places,book) {
  return places.flatMap(p=>p.count===5 ? book.cards[p.id].map(([title,label,story],i)=>({
    id:p.id,number:i+1,title,label,story,file:'./postcards/'+p.id+'-'+(i+1)
  })) : [])
}

export function albumView(places,words,book,{panel,open,button,element,icon}) {
  let current=null,preview=null,hideAt=0
  const unlocked=()=>unlockedCards(places,book)
  function picture(parent,card,small) {
    const image=element('img',parent)
    image.alt=card.title
    image.src=card.file+(small?'-s':'')+'.webp'
    return image
  }
  function album(){
    if(!open('album',book.title))return
    current=null
    const cards=unlocked()
    const intro=element('div',panel,'','collection')
    element('span',intro,book.made)
    element('span',intro,cards.length+' / '+places.length*3)
    for(const place of places){
      const row=element('section',panel,'','card-row')
      const name=element('h3',row,words.places[place.id])
      const local=cards.filter(c=>c.id===place.id)
      if(!local.length)element('small',name,place.count+' / 5')
      for(let i=0;i<3;i++){
        const card=local[i]
        const b=button(row,'',()=>card&&show(card))
        b.className='stamp'
        if(card){
          b.title=book.open+' · '+card.title
          picture(b,card,true)
        }else{
          icon(b,'lantern',book.locked)
          b.setAttribute('aria-disabled','true')
          b.tabIndex=-1
        }
      }
    }
    panel.scrollTop=0
  }
  function show(card){
    if(!card)return
    preview?.remove()
    preview=null
    if(panel.dataset.page!=='picture'||!panel.open){
      open('picture',book.open)
      const dismiss=panel.querySelector('header button')
      const back=button(panel.firstChild,'',album)
      icon(back,'album',book.title)
      panel.firstChild.prepend(back)
      dismiss.title=words.photo.back
      const arrows=[[-1,'left'],[1,'right']]
      for(const [dir,name] of arrows){
        const b=button(panel,'',()=>step(dir))
        b.className='page-turn '+name
        icon(b,name,dir<0?'←':'→')
      }
      const band=element('footer',panel)
      band.setAttribute('aria-live','polite')
      element('h2',band)
      element('span',band)
      element('p',band)
      element('a',band,book.save)
    }
    current=card
    const previous=panel.querySelector('img')
    const image=picture(panel,card,false)
    previous?.remove()
    const [title,label,story,save]=panel.querySelector('footer').children
    title.textContent=card.title
    label.textContent=card.label
    story.textContent=card.story
    save.href=image.src
    save.download=card.file.split('/').pop()+'.webp'
    panel.scrollTop=0
  }
  function step(dir){
    const cards=unlocked()
    const at=cards.findIndex(c=>c.file===current.file)
    show(cards[(at+dir+cards.length)%cards.length])
  }
  function turn(code){
    if(!panel.open||panel.dataset.page!=='picture')return false
    if(code!=='ArrowLeft'&&code!=='ArrowRight')return false
    step(code==='ArrowLeft'?-1:1)
    return true
  }
  function first(id){return unlocked().find(c=>c.id===id)}
  function award(p,t){
    const card=first(p.id)
    if(!card)return
    preview?.remove()
    preview=button(document.getElementById('play'),'',()=>show(card))
    preview.id='new-card'
    preview.title=book.open
    picture(preview,card,true)
    element('span',preview,book.new).setAttribute('role','status')
    hideAt=t+4
  }
  function tick(t){
    if(preview&&t>=hideAt){preview.remove();preview=null}
  }
  return {album,turn,award,tick,sea:()=>show(first('sea'))}
}
