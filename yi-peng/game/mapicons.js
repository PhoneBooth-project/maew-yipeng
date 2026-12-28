// The little signs of the city map: one shape for every kind of place, 24 by 24, painted white on a round badge. The same strings
// serve the canvas (Path2D) and the cards of the page (svg). Holes come from the even-odd rule.
export const ICONS={
  // Three roofs, one over the other, with the crooked horn at the tip.
  temple:'M12 1.6l.9 3.2 6.1 4.7h-2.3l3.5 4.3h-2.4l3.4 4.4H19V22h-5v-3.6a2 2 0 0 0-4 0V22H5v-3.8H2.8l3.4-4.4H3.8l3.5-4.3H5l6.1-4.7z',
  gate:'M2.5 5h2.2v2h1.8V5h2.2v3h6.6V5h2.2v2h1.8V5h2.2v16h-6.2v-5.6a3.3 3.3 0 0 0-6.6 0V21H2.5z',
  corner:'M4 4h3v2.4h2.4V4h5.2v2.4H17V4h3v6.2l-2 1.6v5.4l2 1.6V21H4v-2.2l2-1.6v-5.4l-2-1.6z',
  monument:'M12 2.2a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2zM9.4 7.2h5.2l1.2 6.6h-2v2.4h-3.6v-2.4h-2zM7 17.4h10v2h1.8V22H5.2v-2.6H7z',
  museum:'M12 2.6l9.4 5.2v2H2.6v-2zM4.6 11.2h2.8v6.4H4.6zM10.6 11.2h2.8v6.4h-2.8zM16.6 11.2h2.8v6.4h-2.8zM2.6 18.9h18.8v2.5H2.6z',
  market:'M4.4 3h15.2L22 9.4a2.5 2.5 0 0 1-3.3 2.2 2.8 2.8 0 0 1-4.4.3 3 3 0 0 1-4.6 0 2.8 2.8 0 0 1-4.4-.3A2.5 2.5 0 0 1 2 9.4zM4.2 13.6h15.6V21H4.2zM7 15.6V21h4v-5.4z',
  park:'M12 1.8a5.6 5.6 0 0 1 4.9 8.3 4.7 4.7 0 0 1-1.6 9.1h-2v3h-2.6v-3h-2a4.7 4.7 0 0 1-1.6-9.1A5.6 5.6 0 0 1 12 1.8z',
  bridge:'M1.6 7.4h20.8v3.2h-1.2v8.2h-3a6.2 6.2 0 0 0-12.4 0h-3v-8.2H1.6z',
  mountain:'M1.6 20.4L9.2 5.6l4.4 7.6 2.2-3.2 6.6 10.4z',
  dream:'M2 8.6c3.4-4.2 6.6 3.2 10 0s6.6 3.2 10 0v3.7c-3.4 3.2-6.6-3.2-10 0s-6.6-4.2-10 0zM2 15c3.4-4.2 6.6 3.2 10 0s6.6 3.2 10 0v3.7c-3.4 3.2-6.6-3.2-10 0s-6.6-4.2-10 0z',
  school:'M12 3.8L1.2 9.4 12 15l7.6-4v6h2.2V9.4zM5.2 13.2V17c3.8 3.2 9.8 3.2 13.6 0v-3.8L12 16.8z',
  hospital:'M9.3 2.8h5.4v6.5h6.5v5.4h-6.5v6.5H9.3v-6.5H2.8V9.3h6.5z',
  civic:'M11 1.8h6.4v3.6H13v2.2l8.4 4.2v2.2H2.6v-2.2L11 7.6zM4.6 15.2h2.8v4H4.6zM10.6 15.2h2.8v4h-2.8zM16.6 15.2h2.8v4h-2.8zM2.6 20h18.8v2.2H2.6z',
  station:'M7.4 2.4h9.2a3.2 3.2 0 0 1 3.2 3.2v9.6a3.2 3.2 0 0 1-3 3.2l2 3.2h-2.7l-1.2-2H9.1l-1.2 2H5.2l2-3.2a3.2 3.2 0 0 1-3-3.2V5.6a3.2 3.2 0 0 1 3.2-3.2zM7 5.6v5h10v-5zM8.4 13.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM15.6 13.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
  airport:'M12 1.6c1 0 1.7 1.1 1.7 2.8v4.4l7.9 4.7v2.4l-7.9-2.4v4.6l2.4 1.8v1.7L12 20.4l-4.1 1.2v-1.7l2.4-1.8v-4.6l-7.9 2.4v-2.4l7.9-4.7V4.4c0-1.7.7-2.8 1.7-2.8z',
  church:'M10.4 1.8h3.2v4.6h4.8v3.2h-4.8v12.6h-3.2V9.6H5.6V6.4h4.8z',
  mosque:'M14.6 2.6a9.6 9.6 0 1 0 7 13A8 8 0 1 1 14.6 2.6zM18 6.4l.9 2 2.1.2-1.6 1.5.5 2.1-1.9-1.1-1.9 1.1.5-2.1L15 8.6l2.1-.2z',
  shrine:'M2 6.4q10-5.6 20 0l-1 3h-2V21h-3.2v-6.4H8.2V21H5V9.4H3zM8.2 9.4v2.2h7.6V9.4z',
  water:'M12 2c4.2 5.4 6.8 9 6.8 12.6a6.8 6.8 0 0 1-13.6 0C5.2 11 7.8 7.4 12 2z',
  // A drop over the waves, and a cloud with what falls out of it.
  flood:'M12 1.6c3 3.9 4.9 6.5 4.9 9.1a4.9 4.9 0 0 1-9.8 0c0-2.6 1.9-5.2 4.9-9.1zM2 16.6c3.4-2.2 6.6 1.8 10 0s6.6 1.8 10 0v2.2c-3.4 1.8-6.6-2.2-10 0s-6.6-2.2-10 0zM2 20.4c3.4-2.2 6.6 1.8 10 0s6.6 1.8 10 0v2.2c-3.4 1.8-6.6-2.2-10 0s-6.6-2.2-10 0z',
  dust:'M7.2 14.4a4.7 4.7 0 0 1-.5-9.3 6 6 0 0 1 11.3 1.4 4 4 0 0 1-.6 7.9zM6 16.6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM12 17.4a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zM17.8 16.4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
  ruin:'M4 21.4v-3.6h2.2v-3.2l1.6-1V9.4l2-2.6 1.4 2.8h1.6l1 3.4 2 1.2v3.6H20v3.6z',
  truck:'M5.6 4.4h12.8a2.4 2.4 0 0 1 2.4 2.4v10.6h-1.9a2.6 2.6 0 0 1-5.1 0h-3.6a2.6 2.6 0 0 1-5.1 0H3.2V6.8a2.4 2.4 0 0 1 2.4-2.4zM5.4 7v4.4h5.4V7zM13.2 7v4.4h5.4V7z',
  town:'M3 21V10.6l5-4 5 4V13h8v8zM6.4 12.4v2h3.2v-2zM6.4 16.4v2h3.2v-2zM15 15.4v2h3v-2z',
  street:'M8.8 2.6h2.4L10.6 7h2.8l-.6-4.4h2.4L19 21.4h-4.2l-.6-5H9.8l-.6 5H5zM10.3 9.4L10 14h4l-.3-4.6z',
  pin:'M12 1.8a7.4 7.4 0 0 1 7.4 7.4c0 5.4-7.4 13-7.4 13S4.6 14.6 4.6 9.2A7.4 7.4 0 0 1 12 1.8zM12 6.4a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z',
}
Object.assign(ICONS,{university:ICONS.school,place:ICONS.pin,village:ICONS.town,city:ICONS.town,lane:ICONS.street})
// Signs of the page itself, drawn with a line.
export const TOOLS={
  search:'M10.8 4a6.8 6.8 0 1 1 0 13.6 6.8 6.8 0 0 1 0-13.6M15.8 15.8L21 21',
  close:'M5.5 5.5l13 13M18.5 5.5l-13 13',nearer:'M12 5v14M5 12h14',farther:'M5 12h14',
  me:'M12 7.6a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4',
  layers:'M12 3.2l9 5-9 5-9-5zM3.6 12.6L12 17.2l8.4-4.6M3.6 16.8l8.4 4.6 8.4-4.6',
}
export const svg=(name,size=20,cls='')=>'<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'"'+(cls?' class="'+cls+'"':'')+' aria-hidden="true">'+(ICONS[name]
  ?'<path fill="currentColor" fill-rule="evenodd" d="'+ICONS[name]+'"/>'
  :'<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="'+TOOLS[name]+'"/>')+'</svg>'
const paths={}
// White on a round badge with a white rim; the middle is where the pen stands.
export function badge(g,name,r,ink,{rim='#ffffff',glyph='#ffffff',thick=1.6,scale=1.24}={}){
  g.beginPath();g.arc(0,0,r+thick,0,7);g.fillStyle=rim;g.fill()
  g.beginPath();g.arc(0,0,r,0,7);g.fillStyle=ink;g.fill()
  const p=paths[name]??=new Path2D(ICONS[name]??ICONS.pin),k=r*scale/24
  g.save();g.scale(k,k);g.translate(-12,-12);g.fillStyle=glyph;g.fill(p,'evenodd');g.restore()
}
