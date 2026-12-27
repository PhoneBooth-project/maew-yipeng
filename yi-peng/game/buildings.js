import { BufferGeometry, DoubleSide, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from "three";
import { UNSEEN } from "./sight.js";
export function readBuildings(file) {
  const bytes = new Uint8Array(file), head = new DataView(file);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== "CMB1") throw new Error("Invalid Chiang Mai building file");
  const n = head.getUint32(4, true), corners = head.getUint32(8, true);
  let at = 12;
  const whole = () => { let value = 0, shift = 0, byte; do { byte = bytes[at++]; value |= (byte & 127) << shift; shift += 7; } while (byte > 127); return value; };
  const signed = () => { const value = whole(); return value & 1 ? -(value + 1) / 2 : value / 2; };
  const start = new Uint32Array(n + 1), xz = new Float32Array(corners * 2), height = new Float32Array(n), flag = new Uint8Array(n);
  let firstX = 0, firstZ = 0, corner = 0;
  for (let i = 0; i < n; i++) {
    let x = (firstX += signed()), z = (firstZ += signed());
    const count = whole(), packed = whole(); height[i] = (packed >> 2) / 10; flag[i] = packed & 3;
    for (let k = 0; k < count; k++) { if (k) { x += signed(); z += signed(); } xz[corner * 2] = x / 10; xz[corner * 2 + 1] = z / 10; corner++; }
    start[i + 1] = corner;
  }
  if (corner !== corners || at !== bytes.length) throw new Error("Broken Chiang Mai building file");
  return { n, start, xz, height, flag };
}
const TILE = 500, FAR = 4500, FAR_SHARE = 0.4;
const palette = {
  wall: [0.54, 0.47, 0.38], pale: [0.73, 0.66, 0.55], gold: [0.9, 0.58, 0.11], templeOrange: [0.66, 0.18, 0.055], templeGreen: [0.055, 0.27, 0.17], shop: [0.085, 0.055, 0.045], shadow: [0.16, 0.09, 0.055],
};
const HOUSE_ROOF_COLORS = [[0.43, 0.12, 0.065], [0.29, 0.13, 0.075], [0.19, 0.16, 0.15], [0.34, 0.2, 0.12]];
const TURQUOISE_ROOF = [0.12, 0.27, 0.26];
const seeded = (n) => ((Math.imul(n + 1, 2654435761) >>> 0) % 10000) / 10000;
export function roofColorForId(id) {
  return ((id * 7 + 3) % 15 === 0)
    ? TURQUOISE_ROOF
    : HOUSE_ROOF_COLORS[Math.abs(id) % HOUSE_ROOF_COLORS.length];
}
const inCut = (x, z, cuts, insideCut) => Boolean(insideCut?.(x, z)) || cuts.some((c) => x >= c[0] && x <= c[2] && z >= c[1] && z <= c[3]);
const area = (p) => p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0) * 0.5;
const vertex = (part, x, y, z, c, facade = null) => {
  part.p.push(x, y, z); part.c.push(...c);
  if (!part.f) part.f = [];
  if (facade) part.f.push(facade[0], facade[1], facade[2], facade[3] + Math.min(999, facade[4]) / 1000);
  else part.f.push(0, 0, 0, 0);
  return part.p.length / 3 - 1;
};
const quad = (part, a, b, c, d, reverse = false) => reverse ? part.i.push(a, c, b, a, d, c) : part.i.push(a, b, c, a, c, d);

function geometry(part) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(part.p, 3));
  g.setAttribute("color", new Float32BufferAttribute(part.c, 3));
  g.setAttribute("facade", new Float32BufferAttribute(part.f, 4));
  g.setIndex(part.i);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function bounds(points) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, sx: maxX - minX, sz: maxZ - minZ };
}

function addGlowEaves(part, points, y, clockwise) {
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length, a = vertex(part, points[i][0], y - 0.09, points[i][1], palette.gold), b = vertex(part, points[j][0], y - 0.09, points[j][1], palette.gold), c = vertex(part, points[j][0], y + 0.09, points[j][1], palette.gold), d = vertex(part, points[i][0], y + 0.09, points[i][1], palette.gold);
    quad(part, a, b, c, d, !clockwise);
  }
}

function addRoof(part, glowPart, points, y, temple, id) {
  const b = bounds(points), clockwise = area(points) < 0, color = temple ? palette.templeOrange : roofColorForId(id);
  const longX = b.sx >= b.sz, rise = Math.min(temple ? 5.4 : 3.4, Math.max(0.75, Math.min(b.sx, b.sz) * 0.32));
  // Ridge endpoints follow the footprint's long dimension. Each eave connects to its nearer ridge end, producing a real hip silhouette.
  const half = Math.max(0, (longX ? b.sx : b.sz) * 0.5 - Math.min(b.sx, b.sz) * 0.5);
  const r1x = b.x + (longX ? -half : 0), r1z = b.z + (longX ? 0 : -half);
  const r2x = b.x + (longX ? half : 0), r2z = b.z + (longX ? 0 : half);
  const r1 = vertex(part, r1x, y + rise, r1z, color, temple ? null : [longX ? r1x - b.x : r1z - b.z, rise, id + 0.37, 3, rise]);
  const r2 = vertex(part, r2x, y + rise, r2z, color, temple ? null : [longX ? r2x - b.x : r2z - b.z, rise, id + 0.37, 3, rise]);
  const eaveCoords = points.map(([x, z]) => {
    const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz) || 1;
    return [x + dx / l * (temple ? 0.72 : 0.42), z + dz / l * (temple ? 0.72 : 0.42)];
  });
  const eaves = eaveCoords.map(([x, z]) => vertex(part, x, y, z, color, temple ? null : [longX ? x - b.x : z - b.z, 0, id + 0.37, 3, rise]));
  const nearerRidge = points.map(([x, z]) => {
    const d1 = (x - (b.x + (longX ? -half : 0))) ** 2 + (z - (b.z + (longX ? 0 : -half))) ** 2;
    const d2 = (x - (b.x + (longX ? half : 0))) ** 2 + (z - (b.z + (longX ? 0 : half))) ** 2;
    return d1 < d2 ? r1 : r2;
  });
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const ri = nearerRidge[i], rj = nearerRidge[j];
    if (ri === rj) clockwise ? part.i.push(ri, eaves[i], eaves[j]) : part.i.push(ri, eaves[j], eaves[i]);
    else quad(part, eaves[i], eaves[j], rj, ri, !clockwise);
  }
  if (temple) {
    addGlowEaves(glowPart, eaveCoords, y, clockwise);
    // Burnt orange, deep temple green and gold make the worship roofs read as jewels from the mountain.
    for (const [scale, lift, tierColor] of [[0.69, rise * 0.38, palette.templeGreen], [0.42, rise * 0.66, palette.gold]]) {
      const tier = points.map(([x, z]) => [b.x + (x - b.x) * scale, b.z + (z - b.z) * scale]);
      const base = tier.map(([x, z]) => vertex(part, x, y + lift, z, tierColor));
      const apex = vertex(part, b.x, y + lift + rise * 0.31, b.z, tierColor);
      for (let i = 0; i < base.length; i++) clockwise ? part.i.push(apex, base[i], base[(i + 1) % base.length]) : part.i.push(apex, base[(i + 1) % base.length], base[i]);
      addGlowEaves(glowPart, tier, y + lift, clockwise);
    }
  }
}

// A folded door and a lantern share the shop mesh. The recessed display
// uses the view ray to slide the rear shelves behind the door jambs.
function shopMaterial() {
  const mat=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.92});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 facade;
      varying vec3 shopUV;`).replace("#include <begin_vertex>",`#include <begin_vertex>
      shopUV=vec3(facade.xy,facade.w);`);
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>
      varying vec3 shopUV;`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      if(shopUV.z>4.5){
        float hot=exp(-7.*pow(abs(shopUV.y-.34),2.));
        #ifdef DAY
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.33,.11),day);
        totalEmissiveRadiance+=vec3(2.8,1.03,.18)*(.42+.76*hot)*(1.-day);
        #else
        totalEmissiveRadiance+=vec3(2.8,1.03,.18)*(.42+.76*hot);
        #endif
      }else if(shopUV.z>3.5){
        vec2 uv=shopUV.xy;
        float rim=smoothstep(.0,.12,min(uv.x,1.-uv.x))*smoothstep(.0,.14,uv.y);
        vec3 view=normalize(vViewPosition);
        vec2 rack=uv+view.xy*.034;
        vec2 cell=fract(rack*vec2(13.,3.));
        float shelf=step(.88,cell.y)*step(rack.y,.68);
        float jars=step(.13,cell.x)*step(cell.x,.87)*step(.06,cell.y)*step(cell.y,.63)*step(rack.y,.68);
        float frame=step(.96,fract(uv.x*4.));
        float shade=(1.-.72*shelf-.44*jars)*(1.-frame*.88);
        float warm=1.-smoothstep(.07,.5,length((uv-vec2(.45,.74))*vec2(.9,.72)));
        #ifdef DAY
        // The shop is open and lies in the shade.
        totalEmissiveRadiance+=mix(vec3(1.68,.66,.15)*(.5+warm*.96),vec3(.17,.13,.10),day)*shade*rim;
        #else
        totalEmissiveRadiance+=vec3(1.68,.66,.15)*(.5+warm*.96)*shade*rim;
        #endif
        diffuseColor.rgb*=.35*shade;
      }`);
  };
  return mat;
}

function shopLamp(part,a,dx,dz,nx,nz,height){
  const x=a[0]+dx*.67+nx*18, z=a[1]+dz*.67+nz*18;
  const rings=[[.065,-.46],[.19,-.39],[.208,-.124],[.077,-.034],[.016,.1]];
  for(let r=1;r<rings.length;r++)for(let i=0;i<8;i++){
    const v=(j,k)=>{
      const [radius,h]=rings[k], angle=j*Math.PI/4;
      return vertex(part,x+Math.cos(angle)*radius,height+h,z+Math.sin(angle)*radius,
        r===4?palette.shop:[.6,.17,.027],r===4?null:[0,(h+.46)/.426,0,5,0]);
    };
    quad(part,v(i,r-1),v(i+1,r-1),v(i+1,r),v(i,r));
  }
}

function addBuilding(parts, points, height, temple, id, groundAt, detailed) {
  const clockwise = area(points) < 0, b = bounds(points), base = groundAt(b.x, b.z);
  const shade = 0.84 + seeded(id) * 0.22, raw = temple ? palette.pale : seeded(id + 17) > 0.73 ? palette.pale : palette.wall, wall = raw.map((v) => v * shade);
  const shopSide = points.map((a, side) => {
    const c = points[(side + 1) % points.length];
    return !temple && height < 11 && Math.hypot(c[0] - a[0], c[1] - a[1]) > 5 && seeded(id + side * 101) > 0.45;
  });
  if (!detailed) {
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      const a = points[i], c = points[j], dx = c[0] - a[0], dz = c[1] - a[1], length = Math.hypot(dx, dz) || 1;
      const kind = shopSide[i] ? 2 : 1, seed = seeded(id) * 103.7 + i * 0.173;
      const at = (t, y) => vertex(parts.body, a[0] + dx * t, y, a[1] + dz * t, wall, [t * length, y - base, seed, kind, height]);
      const aBottom = at(0, groundAt(a[0], a[1])), cBottom = at(1, groundAt(c[0], c[1]));
      const aTop = at(0, base + height), cTop = at(1, base + height);
      quad(parts.body, aBottom, cBottom, cTop, aTop, !clockwise);
    }
    // A narrow dark band gives every roof weight and keeps tall hotel façades from reading as blank slabs.
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length, a = points[i], c = points[j], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * (clockwise ? 1 : -1) * 0.025, nz = dx / l * (clockwise ? 1 : -1) * 0.025;
      const p0 = vertex(parts.body, a[0] + nx, base + height - 0.42, a[1] + nz, palette.shadow), p1 = vertex(parts.body, c[0] + nx, base + height - 0.42, c[1] + nz, palette.shadow), p2 = vertex(parts.body, c[0] + nx, base + height, c[1] + nz, palette.shadow), p3 = vertex(parts.body, a[0] + nx, base + height, a[1] + nz, palette.shadow);
      quad(parts.body, p0, p1, p2, p3, !clockwise);
    }
    addRoof(parts.body, parts.glow, points, base + height, temple, id);
    return;
  }
  for (let side = 0; side < points.length; side++) {
    const a = points[side], c = points[(side + 1) % points.length], dx = c[0] - a[0], dz = c[1] - a[1], length = Math.hypot(dx, dz), count = Math.min(7, Math.floor(length / 3.2));
    if (!count) continue;
    const ux = dx / length, uz = dz / length, nx = -uz * (clockwise ? 1 : -1) * 0.045, nz = ux * (clockwise ? 1 : -1) * 0.045;
    if (shopSide[side]) {
      // Leave the low-detail wall intact behind each set of folding shop doors.
      const insetX = nx * .5, insetZ = nz * .5, y0 = base + 0.08, y1 = base + Math.min(2.8, height * 0.55), q = [];
      const open=(id+side)%3===1;
      if(open) {
        const jamb=(t,y)=>vertex(parts.shops,a[0]+dx*t+insetX,y,a[1]+dz*t+insetZ,
          palette.shop,[(t-.12)/.76,(y-y0)/(y1-y0),0,4,0]);
        q.push(jamb(.12,y0),jamb(.88,y0),jamb(.88,y1),jamb(.12,y1));
        shopLamp(parts.shops,a,dx,dz,nx,nz,y1);
      } else q.push(vertex(parts.shops, a[0] + dx * 0.12 + insetX, y0, a[1] + dz * 0.12 + insetZ, palette.shop), vertex(parts.shops, a[0] + dx * 0.88 + insetX, y0, a[1] + dz * 0.88 + insetZ, palette.shop), vertex(parts.shops, a[0] + dx * 0.88 + insetX, y1, a[1] + dz * 0.88 + insetZ, palette.shop), vertex(parts.shops, a[0] + dx * 0.12 + insetX, y1, a[1] + dz * 0.12 + insetZ, palette.shop));
      quad(parts.shops, ...q, !clockwise);
      // Folding timber doors: shallow alternating leaves, hinges and a central latch remain one batched mesh.
      for (let fold = 0; fold <= 6; fold++) {
        const t = open ? (fold<3 ? .12+fold*.034 : .88-(6-fold)*.034) : 0.12 + fold * (0.76 / 6), railColor = fold === 3 ? palette.pale : palette.shadow;
        const px = a[0] + dx * t + insetX + nx * 0.25, pz = a[1] + dz * t + insetZ + nz * 0.25, half = open ? .014*length : 0.018 + (fold === 3 ? 0.014 : 0);
        const v0 = vertex(parts.shops, px - ux * half, y0 + 0.05, pz - uz * half, railColor), v1 = vertex(parts.shops, px + ux * half, y0 + 0.05, pz + uz * half, railColor), v2 = vertex(parts.shops, px + ux * half, y1 - 0.06, pz + uz * half, railColor), v3 = vertex(parts.shops, px - ux * half, y1 - 0.06, pz - uz * half, railColor);
        quad(parts.shops, v0, v1, v2, v3, !clockwise);
      }
      const awningA = seeded(id + side * 71) > 0.5 ? [0.55, 0.12, 0.065] : [0.76, 0.49, 0.18], awningB = awningA.map((v) => v * 0.58), ox = nx / 0.045 * 0.68, oz = nz / 0.045 * 0.68;
      for (let stripe = 0; stripe < 6; stripe++) {
        const t0 = 0.08 + stripe * 0.14, t1 = t0 + 0.14, awning = stripe % 2 ? awningB : awningA, canopy = [];
        canopy.push(vertex(parts.shops, a[0] + dx * t0 + nx, y1 + 0.14, a[1] + dz * t0 + nz, awning), vertex(parts.shops, a[0] + dx * t1 + nx, y1 + 0.14, a[1] + dz * t1 + nz, awning), vertex(parts.shops, a[0] + dx * t1 + ox, y1 - 0.08, a[1] + dz * t1 + oz, awning), vertex(parts.shops, a[0] + dx * t0 + ox, y1 - 0.08, a[1] + dz * t0 + oz, awning));
        quad(parts.shops, ...canopy, !clockwise);
      }
    }
  }
}

function buildingDuskShader(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 facade;\nvarying vec3 vBuildingPosition;\nvarying vec3 vBuildingWorldPosition;\nvarying vec3 vBuildingNormal;\nvarying vec4 vFacade;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBuildingPosition = position;\nvBuildingWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;\nvBuildingNormal = normal;\nvFacade = facade;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBuildingPosition;\nvarying vec3 vBuildingWorldPosition;\nvarying vec3 vBuildingNormal;\nvarying vec4 vFacade;\nfloat buildingHash(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }\nfloat buildingBand(float value,float at,float width){ return 1.0-smoothstep(width,width*1.8,abs(value-at)); }")
      .replace("#include <color_fragment>", `#include <color_fragment>
float buildingWall = 1.0 - smoothstep(0.28, 0.62, abs(vBuildingNormal.y));
float buildingFoot = 1.0 - smoothstep(0.12, 1.05, vFacade.y);
diffuseColor.rgb *= (1.0 - buildingWall * buildingFoot * 0.48) * (1.0 - buildingWall * 0.23);
float buildingDistance = length(vBuildingWorldPosition - cameraPosition);
float buildingCameraHeight = cameraPosition.y - (vBuildingWorldPosition.y - vFacade.y);
float buildingNear = (1.0 - smoothstep(70.0, 90.0, buildingDistance)) * (1.0 - smoothstep(11.0, 22.0, buildingCameraHeight));
vec2 buildingRidePoint=vBuildingWorldPosition.xz;
float laneZ=355.+84.*clamp((buildingRidePoint.x-780.)/300.,0.,1.)
  +26.*clamp((buildingRidePoint.x-1080.)/260.,0.,1.)
  +25.*clamp((buildingRidePoint.x-1340.)/336.,0.,1.)
  -14.*clamp((buildingRidePoint.x-1676.)/264.,0.,1.);
float buildingRideDistance=max(abs(buildingRidePoint.y-laneZ),abs(buildingRidePoint.x-1360.)-580.);
float buildingRide=1.-smoothstep(78.,126.,buildingRideDistance);
buildingNear=max(buildingNear,buildingRide*(1.-smoothstep(112.,152.,buildingDistance))*(1.-smoothstep(11.,22.,buildingCameraHeight)));
float buildingSurface = floor(vFacade.w + 0.001);
float buildingFacadeHeight = fract(vFacade.w) * 1000.0;
float buildingFacadeWall = step(0.5, buildingSurface) * (1.0 - step(2.5, buildingSurface));
float tower = buildingFacadeWall * step(18.,buildingFacadeHeight);
buildingNear *= 1.-tower;
vec2 room = vec2(vFacade.x/3.18,(vFacade.y-.54)/3.);
vec2 suite = floor(room);
vec2 roomUV = fract(room);
float topEdge=buildingFacadeHeight-vFacade.y;
float hotelWindow=tower*step(.17,roomUV.x)*step(roomUV.x,.83)*step(.27,roomUV.y)*step(roomUV.y,.78)
  * step(1.,suite.y)*step(1.12,topEdge);
if(tower>.5){
  float band=1.-smoothstep(.04,.12,min(roomUV.y,1.-roomUV.y));
  float parapet=1.-smoothstep(.64,.73,topEdge);
  diffuseColor.rgb*=vec3(.78,.81,.84)*(1.-.27*band-.41*parapet);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.078,.108),hotelWindow);
  diffuseColor.rgb+=vec3(.14,.12,.1)*buildingBand(topEdge,.96,.095);
}
vec2 buildingCell = fract(vec2(vFacade.x / 2.75, (vFacade.y - 0.45) / 2.75));
vec2 buildingCellId = floor(vec2(vFacade.x / 2.75, (vFacade.y - 0.45) / 2.75));
float buildingWindow = step(0.18, buildingCell.x) * step(buildingCell.x, 0.82) * step(0.22, buildingCell.y) * step(buildingCell.y, 0.72);
float buildingBrightness = floor(buildingHash(buildingCellId + vec2(vFacade.z * 1.71, vFacade.z * 0.37)) * 5.0) / 4.0;
float buildingRideLit=buildingRide*step(.24,buildingHash(buildingCellId+vec2(vFacade.z*2.31,17.)));
buildingBrightness=max(buildingBrightness,.72*buildingRideLit);
#ifdef DAY
buildingBrightness*=1.-day;
#endif
buildingWindow *= 1. - step(1.5,buildingSurface)*(1.-step(2.86,vFacade.y));
float buildingCurtain = buildingWindow * (step(buildingCell.x, 0.34) + step(0.66, buildingCell.x));
vec3 buildingGlass = mix(vec3(0.035,0.055,0.075), vec3(0.86,0.34,0.075), buildingBrightness);
buildingGlass = mix(buildingGlass, vec3(0.25,0.055,0.045), clamp(buildingCurtain,0.0,1.0) * (0.34 + 0.32 * buildingHash(vec2(vFacade.z,2.0))));
diffuseColor.rgb = mix(diffuseColor.rgb, buildingGlass, buildingNear * buildingFacadeWall * buildingWindow * 0.86);
float buildingSill = step(0.13,buildingCell.x)*step(buildingCell.x,0.87)*buildingBand(buildingCell.y,0.19,0.018);
float buildingFrame = buildingWindow*(buildingBand(buildingCell.x,0.5,0.018)+buildingBand(buildingCell.y,0.47,0.016));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.065,0.038,0.026),buildingNear*buildingFacadeWall*clamp(buildingSill+buildingFrame,0.0,1.0)*0.9);
float buildingFirstFloor = step(1.0, buildingCellId.y) * (1.0-step(2.0, buildingCellId.y));
float buildingShutter = buildingFirstFloor * step(0.22,buildingCell.y) * step(buildingCell.y,0.72) * (step(0.08,buildingCell.x)*step(buildingCell.x,0.17) + step(0.83,buildingCell.x)*step(buildingCell.x,0.92));
vec3 buildingShutterColor = mix(vec3(0.18,0.075,0.035),vec3(0.12,0.23,0.18),step(0.5,buildingHash(vec2(vFacade.z,9.0))));
diffuseColor.rgb = mix(diffuseColor.rgb, buildingShutterColor, buildingNear * buildingFacadeWall * clamp(buildingShutter,0.0,1.0));
float buildingBalcony = buildingBand(vFacade.y,3.12,0.035) + buildingBand(vFacade.y,4.05,0.032) + step(3.15,vFacade.y)*step(vFacade.y,4.05)*buildingBand(fract(vFacade.x/0.42),0.5,0.09);
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.075,0.045,0.03),buildingNear*buildingFacadeWall*clamp(buildingBalcony,0.0,1.0)*0.85);
float buildingEaveStain = (1.0-smoothstep(0.08,1.05,buildingFacadeHeight-vFacade.y)) * (0.22+0.3*buildingHash(vec2(floor(vFacade.x*1.7),vFacade.z)));
float wallFinish=buildingHash(floor(vFacade.xy*vec2(24.,31.)));
diffuseColor.rgb *= 1.0-buildingNear*buildingFacadeWall*(buildingEaveStain + .075*wallFinish);
float buildingRoof = step(2.5,buildingSurface);
float buildingTileSeam = 1.0-smoothstep(0.025,0.07,min(fract(vFacade.x/0.58),1.0-fract(vFacade.x/0.58)));
float buildingTileCourse = 1.0-smoothstep(0.025,0.065,min(fract(vFacade.y/0.31),1.0-fract(vFacade.y/0.31)));
diffuseColor.rgb *= 1.0-buildingNear*buildingRoof*clamp(buildingTileSeam*0.2+buildingTileCourse*0.32,0.0,0.42);
float buildingRidge = 1.0-smoothstep(0.11,0.29,buildingFacadeHeight-vFacade.y);
diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*1.28+vec3(0.035,0.012,0.004),buildingNear*buildingRoof*buildingRidge*0.75);
#ifdef DAY
// In plain light one sees that no two roofs are alike: old brown tiles, new red ones, and grey zinc, some of it bright.
float buildingOwn=buildingHash(vec2(floor(vFacade.z)*1.37,5.3)),buildingAge=buildingHash(vec2(floor(vFacade.z)*.71,11.9));
vec3 buildingTop=diffuseColor.rgb*mix(.52,.86,buildingAge);
buildingTop=mix(buildingTop,vec3(.20,.21,.21)*mix(.8,2.,buildingAge),step(.66,buildingOwn)*.92);
buildingTop=mix(buildingTop,vec3(.30,.085,.045)*mix(.8,1.25,buildingAge),step(buildingOwn,.16)*.8);
diffuseColor.rgb=mix(diffuseColor.rgb,buildingTop,day*buildingRoof);
#endif`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
// In every row of six rooms at most one adjacent pair is lit. Choose
// a different pair per floor and wing, with the occasional unoccupied group.
vec2 wing=vec2(floor(suite.x/6.)+vFacade.z,suite.y);
float pair=floor(buildingHash(wing)*3.8);
float on=hotelWindow*(1.-step(.5,abs(pair-floor(mod(suite.x,6.)*.5))));
#ifdef DAY
on*=1.-day;
#endif
float mood=buildingHash(wing+vec2(9.,15.));
vec3 roomLight=mood<.25?vec3(.36,.49,.65):mood<.50?vec3(.89,.81,.63):
               mood<.75?vec3(.89,.45,.20):vec3(1.13,.72,.36);
totalEmissiveRadiance+=roomLight*on*(1.-.86*smoothstep(200.,2300.,buildingDistance));
float buildingNearLight = buildingNear * buildingFacadeWall * buildingWindow * buildingBrightness * (1.-step(.001,buildingFrame+buildingSill+buildingBalcony));
totalEmissiveRadiance += vec3(1.65,0.69,0.16) * buildingNearLight * (0.38 + 0.62 * (1.0-clamp(buildingCurtain,0.0,1.0))) * 0.95;
float buildingAxis = abs(vBuildingNormal.x) > abs(vBuildingNormal.z) ? vBuildingPosition.z : vBuildingPosition.x;
vec2 buildingFarCell = fract(vec2(buildingAxis / 3.15, (vBuildingPosition.y - 0.3) / 2.85));
float buildingFarRect = step(0.2, buildingFarCell.x) * step(buildingFarCell.x, 0.79) * step(0.22, buildingFarCell.y) * step(buildingFarCell.y, 0.68);
vec2 buildingFarId = floor(vec2(buildingAxis / 3.15, (vBuildingPosition.y - 0.3) / 2.85));
float buildingFarLit = step(0.34, buildingHash(buildingFarId + floor(vBuildingPosition.xz * 0.013)));
#ifdef DAY
// By day a window is a dark room with the sky in its pane.
float buildingPane=(1.-tower)*buildingWall*buildingFarRect*smoothstep(82.,112.,buildingDistance)*(1.-.55*smoothstep(500.,2200.,buildingDistance));
buildingFarLit*=1.-day;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.050,.058,.062),day*buildingPane*.80);
vec3 buildingLook=normalize(airRay),buildingFace=normalize(cross(dFdx(airRay),dFdy(airRay)));
buildingFace*=dot(buildingFace,buildingLook)>0.?-1.:1.;
float buildingGloss=max(buildingPane*.75,max(hotelWindow,buildingNear*buildingFacadeWall*buildingWindow*(1.-clamp(buildingCurtain,0.,1.)*.5)));
totalEmissiveRadiance+=day*buildingGloss*dayMirror(reflect(buildingLook,buildingFace))*(.10+.55*pow(1.-clamp(-dot(buildingLook,buildingFace),0.,1.),4.));
#endif
totalEmissiveRadiance += vec3(1.0, 0.37, 0.075) * (1.-tower) * buildingWall * buildingFarRect * buildingFarLit * 1.12 * smoothstep(82.0,112.0,buildingDistance) * (1.0-0.82*smoothstep(710.0,2400.0,buildingDistance));`)
      .replace("#include <fog_fragment>", `#include <fog_fragment>
#if defined(USE_FOG) && !defined(DAY)
  vec3 hotelAir=mix(vec3(.29,.25,.35),vec3(.022,.04,.13),NIGHT_PART);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,hotelAir,tower*.38*smoothstep(80.,670.,buildingDistance));
#endif`);
  };
  material.customProgramCacheKey = () => "chiang-mai-buildings-dusk-v4-loy-kroh";
  return material;
}

export function createBuildings(data, scene, options = {}) {
  const { cuts = [], insideCut, groundAt = () => 0, lite = false } = options, group = new Group();
  group.name = "CITY_BUILDINGS"; scene.add(group);
  const buckets = new Map();
  for (let id = 0; id < data.n; id++) {
    const a = data.start[id], b = data.start[id + 1]; if (b - a < 3) continue;
    const points = []; for (let j = a; j < b; j++) points.push([data.xz[j * 2], data.xz[j * 2 + 1]]);
    const center = bounds(points); if (inCut(center.x, center.z, cuts, insideCut)) continue;
    const key = `${Math.floor(center.x / TILE)},${Math.floor(center.z / TILE)}`;
    let bucket = buckets.get(key); if (!bucket) { bucket = { x: (Math.floor(center.x / TILE) + 0.5) * TILE, z: (Math.floor(center.z / TILE) + 0.5) * TILE, rows: [], group: null }; buckets.set(key, bucket); }
    bucket.rows.push({ id, points, center });
  }
  const pending = [...buckets.values()], detailQueue = [], tiles = [], bodyMat = buildingDuskShader(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true })), shopMat = shopMaterial(), templeGlowMat = new MeshStandardMaterial({ vertexColors: true, emissive: new Color(0xffa62b), emissiveIntensity: lite ? 1.25 : 2.2, roughness: 0.28, metalness: 0.18 });
  let cameraX = 0, cameraZ = 0, visible = 0;
  // The biggest houses first. From kilometres away only those are drawn: a house of six metres is a pixel there, and behind the big ones.
  const size = ({ id, center }) => (center.sx + center.sz) * Math.max(2.8, data.height[id]);
  const build = (bucket) => {
    bucket.rows.sort((a, b) => size(b) - size(a));
    let few = 0;
    const parts = { body: { p: [], c: [], i: [] }, glow: { p: [], c: [], i: [] }, shops: { p: [], c: [], i: [] } };
    for (const [i, row] of bucket.rows.entries()) {
      addBuilding(parts, row.points, Math.max(2.8, data.height[row.id]), Boolean(data.flag[row.id] & 1), row.id, groundAt, false); visible++;
      if (i < bucket.rows.length * FAR_SHARE) few = parts.body.i.length;
    }
    const tile = new Group(); tile.name = "CITY_BUILDING_TILE"; tile.userData = { x: bucket.x, z: bucket.z, bucket, detailed: false, detailQueued: false, detailParts: 0 };
    if (parts.body.i.length) { const m = new Mesh(geometry(parts.body), bodyMat); m.receiveShadow = true; m.castShadow = Math.hypot(bucket.x, bucket.z) < 500; m.userData.few = few; tile.add(m); }
    if (parts.glow.i.length) { const m = new Mesh(geometry(parts.glow), templeGlowMat); m.name = "TEMPLE_GLOW_EAVES"; tile.add(m); }
    bucket.group = tile; tiles.push(tile); group.add(tile);
  };
  const buildDetails = ({ tile, start }) => {
    const parts = { body: { p: [], c: [], i: [] }, glow: { p: [], c: [], i: [] }, shops: { p: [], c: [], i: [] } };
    const batch = lite ? 80 : 60, rows = tile.userData.bucket.rows, end = Math.min(rows.length, start + batch);
    for (let i = start; i < end; i++) { const row = rows[i]; addBuilding(parts, row.points, Math.max(2.8, data.height[row.id]), Boolean(data.flag[row.id] & 1), row.id, groundAt, true); }
    if (parts.shops.i.length) { const m = new Mesh(geometry(parts.shops), shopMat); m.name = "DETAIL_SHOPS"; tile.add(m); }
    tile.userData.detailParts++;
    if (end < rows.length) detailQueue.push({ tile, start: end });
    else { tile.userData.detailed = true; tile.userData.detailQueued = false; }
  };
  const evictDetails = (tile) => {
    for (const child of [...tile.children]) if (/^DETAIL_/.test(child.name)) { child.geometry.dispose(); tile.remove(child); }
    tile.userData.detailed = false; tile.userData.detailQueued = false; tile.userData.detailParts = 0;
  };
  return {
    group, total: data.n, get visible() { return visible; }, get pending() { return pending.length + detailQueue.length; },
    more(milliseconds = lite ? 2.5 : 5) {
      const started = performance.now();
      while ((detailQueue.length || pending.length) && performance.now() - started < milliseconds) {
        if (detailQueue.length) { buildDetails(detailQueue.shift()); continue; }
        let nearest = 0, distance = Infinity;
        for (let i = 0; i < pending.length; i++) { const d = (pending[i].x - cameraX) ** 2 + (pending[i].z - cameraZ) ** 2; if (d < distance) { distance = d; nearest = i; } }
        build(pending.splice(nearest, 1)[0]);
      }
      return pending.length + detailQueue.length;
    },
    update(camera, time = 0) {
      // Gilded eaves shine by themselves in the evening only.
      templeGlowMat.emissiveIntensity = (lite ? 1.25 : 2.2) * (1 - (scene.userData?.day?.amount ?? 0));
      if (camera) { cameraX = camera.position.x; cameraZ = camera.position.z; }
      const lowView = (camera?.position.y || 0) < groundAt(cameraX, cameraZ) + 22;
      for (const tile of tiles) {
        // Distance to the tile edge keeps near facades correct at 500 m bucket boundaries.
        const d = Math.hypot(Math.max(0, Math.abs(tile.userData.x - cameraX) - TILE * 0.5), Math.max(0, Math.abs(tile.userData.z - cameraZ) - TILE * 0.5));
        tile.visible = (camera?.position.y || 0) > 120 || d < (lite ? 1200 : 1600);
        const detailLoad = lite ? 80 : 105, detailEvict = lite ? 170 : 225;
        if (d < detailLoad && (camera?.position.y || 0) < 70 && !tile.userData.detailed && !tile.userData.detailQueued) { tile.userData.detailQueued = true; detailQueue.push({ tile, start: 0 }); }
        else if (d > detailEvict && (tile.userData.detailed || tile.userData.detailParts)) { for (let i = detailQueue.length - 1; i >= 0; i--) if (detailQueue[i].tile === tile) detailQueue.splice(i, 1); evictDetails(tile); }
        else if (d > detailEvict && tile.userData.detailQueued) { for (let i = detailQueue.length - 1; i >= 0; i--) if (detailQueue[i].tile === tile) detailQueue.splice(i, 1); tile.userData.detailQueued = false; }
        for (const child of tile.children) {
          // The houses farther off are behind these in every reflection.
          child.layers.set(d < 420 ? 0 : UNSEEN);
          if (child.userData.few) child.geometry.setDrawRange(0, d > FAR ? child.userData.few : Infinity);
          // Near windows now live in the body shader, avoiding thousands of glowing-square fragments and an extra draw.
          if (child.name === "DETAIL_SHOPS") child.visible = d < (lite ? 75 : 105) && lowView;
        }
      }
    },
    dispose() { group.traverse((o) => o.geometry?.dispose()); bodyMat.dispose(); shopMat.dispose(); templeGlowMat.dispose(); group.removeFromParent(); },
  };
}
