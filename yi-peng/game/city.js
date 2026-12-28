import {
  AdditiveBlending,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Points,
  PointsMaterial,
  OctahedronGeometry,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import {indexStreets,roadWidth as widthFor} from "./geography.js";
import {outside} from "./oldtown.js";
import {HILLS,hilly} from "./beds.js";
import {UNSEEN,inSquares,sight} from "./sight.js";
const cutAt = (x, z, cuts, insideCut) => Boolean(insideCut?.(x, z)) || cuts.some((c) => x >= c[0] && x <= c[2] && z >= c[1] && z <= c[3]);

// Where the sides of a street run at each of its points: half its width to the left and right, longer in a bend, so that the pieces meet.
export function mitres(points, half) {
  return points.map((p, i) => {
    const a = points[i - 1] ?? p, b = points[i + 1] ?? p, unit = ([x, z], [u, v]) => { const l = Math.hypot(u - x, v - z) || 1; return [-(v - z) / l, (u - x) / l]; };
    const m = a === p ? unit(p, b) : unit(a, p), n = b === p ? m : unit(p, b);
    const x = m[0] + n[0], z = m[1] + n[1], l = Math.hypot(x, z) || 1, long = half / Math.max(.45, (x * n[0] + z * n[1]) / l);
    return [x / l * long, z / l * long];
  });
}
// The pieces of a street that are drawn here: none in a modelled place, and only up to the border of the old town.
const pieces = (a, b, town) => town ? outside(a, b, town) : [[0, 1]];

// The roads of the mountain are drawn by hillroads.js.
function makeRibbonGeometry(city, { cuts, insideCut, groundAt, isWater, town = null, shoulder = false }) {
  const position = [], color = [], index = [];
  let bridgeSegments = 0;
  for (const road of city.roads) {
    const width = widthFor(road) + (shoulder ? 1.5 : 0);
    const major = /^(motorway|trunk|primary|secondary)/.test(road.k);
    if (shoulder && !major) continue;
    const sides = mitres(road.p, width * 0.5);
    for (let i = 0; i < road.p.length - 1; i++) for (const [t0, t1] of pieces(road.p[i], road.p[i + 1], town)) {
      if (hilly(road.p[i], road.p[i + 1])) continue;
      const from = road.p[i], to = road.p[i + 1], mix = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], a = mix(t0), b = mix(t1), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (cutAt(mx, mz, cuts, insideCut)) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const plain = [(-dz / length) * width * 0.5, (dx / length) * width * 0.5], n0 = t0 > 0 ? plain : sides[i], n1 = t1 < 1 ? plain : sides[i + 1];
      const bridge = Boolean(isWater?.(mx, mz));
      if (bridge) bridgeSegments++;
      // Collision and terrain surfaces remain the source of truth. The bridge deck only gets the same z-fighting offset as a normal road.
      const lift = shoulder ? 0.015 : 0.04;
      const ay = groundAt(a[0], a[1]) + lift, by = groundAt(b[0], b[1]) + lift;
      const first = position.length / 3;
      position.push(a[0] - n0[0], ay, a[1] - n0[1], a[0] + n0[0], ay, a[1] + n0[1], b[0] + n1[0], by, b[1] + n1[1], b[0] - n1[0], by, b[1] - n1[1]);
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      // As dark as asphalt is in the old town, see oldtown.js.
      const shade = shoulder ? 0.23 : bridge ? 0.165 : major ? 0.135 : 0.15;
      for (let k = 0; k < 4; k++) color.push(shade, shade * 0.98, shade * 0.92);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData.bridgeSegments = bridgeSegments;
  return geometry;
}

function makeLaneGeometry(city, { cuts, insideCut, groundAt, lite, town = null }) {
  const position = [], index = [], dashStep = lite ? 16 : 10, dashLength = lite ? 4.5 : 3.8, halfWidth = 0.085;
  for (const road of city.roads) {
    const lanes = road.lanes || (road.one ? 1 : 2);
    if (road.w && road.w < 5) continue;
    if (lanes < 2 || !/^(motorway|trunk|primary|secondary|tertiary|residential)/.test(road.k)) continue;
    for (let i = 0; i < road.p.length - 1; i++) {
      const a = road.p[i], b = road.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < dashLength || hilly(a, b)) continue;
      const ux = dx / length, uz = dz / length, nx = -uz * halfWidth, nz = ux * halfWidth, count = Math.floor(length / dashStep);
      for (let k = 0; k < count; k++) {
        const center = (k + 0.5) * dashStep;
        if (center + dashLength * 0.5 > length) continue;
        const t0 = (center - dashLength * 0.5) / length, t1 = (center + dashLength * 0.5) / length;
        const x0 = a[0] + dx * t0, z0 = a[1] + dz * t0, x1 = a[0] + dx * t1, z1 = a[1] + dz * t1, mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
        if (cutAt(mx, mz, cuts, insideCut) || town && mx > town[0] && mx < town[2] && mz > town[1] && mz < town[3]) continue;
        const y0 = groundAt(x0, z0) + 0.065, y1 = groundAt(x1, z1) + 0.065, first = position.length / 3;
        position.push(x0 - nx, y0, z0 - nz, x0 + nx, y0, z0 + nz, x1 + nx, y1, z1 + nz, x1 - nx, y1, z1 - nz);
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }
  const geometry = new BufferGeometry(); geometry.setAttribute("position", new Float32BufferAttribute(position, 3)); geometry.setIndex(index); geometry.computeBoundingSphere(); return geometry;
}

function addRoadGrain(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoadPosition;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoadPosition = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoadPosition;\nfloat roadHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }").replace("#include <color_fragment>", "#include <color_fragment>\nfloat roadGrain = roadHash(floor(vRoadPosition.xz * 2.5));\ndiffuseColor.rgb *= 0.955 + roadGrain * 0.075;");
  };
  material.customProgramCacheKey = () => "chiang-mai-road-grain-v1";
  return material;
}

function sampledRoadPoints(city, spacing, predicate, cuts, insideCut, groundAt, isWater) {
  const points = [];
  for (const road of city.roads) {
    if (!predicate(road)) continue;
    for (let i = 0; i < road.p.length - 1; i++) {
      const a = road.p[i], b = road.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      const count = Math.floor(length / spacing);
      for (let k = 1; k <= count; k++) {
        const t = k / (count + 1), x = a[0] + dx * t, z = a[1] + dz * t;
        if (cutAt(x, z, cuts, insideCut) || isWater?.(x, z)) continue;
        points.push([x, groundAt(x, z), z, Math.atan2(dx, dz), road]);
      }
    }
  }
  return points;
}

const treeHash = (x, z, salt = 0) => {
  let n = Math.imul((x | 0) + salt * 1013, 374761393) ^ Math.imul((z | 0) - salt * 997, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

// How green the satellite sees a spot, 0 to 1 (city/green.bin, dots of 20 m).
export const greenery = (file) => { const b = new Uint8Array(file); return (x, z) => { const i = Math.floor(x / 20) + 192, j = Math.floor(z / 20) + 192; if (i < 0 || j < 0 || i > 383 || j > 383) return 0; const v = b[j * 192 + (i >> 1)]; return (i & 1 ? v >> 4 : v & 15) / 15; }; };

function extraTreePositions(city, { buildings, cuts, insideCut, isWater, lite, onRoad, green }) {
  if (!buildings?.start || !city.box) return [];
  onRoad ??= indexStreets(city.roads).onRoad;
  const buildingCell = 36, buildingGrid = new Map(), buildingKey = (x, z) => Math.floor(x / buildingCell) * 4096 + Math.floor(z / buildingCell);
  for (let id = 0; id < buildings.n; id++) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let j = buildings.start[id]; j < buildings.start[id + 1]; j++) { const x = buildings.xz[j * 2], z = buildings.xz[j * 2 + 1]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
    minX -= 1.6; minZ -= 1.6; maxX += 1.6; maxZ += 1.6;
    const box = [minX, minZ, maxX, maxZ];
    for (let x = Math.floor(minX / buildingCell); x <= Math.floor(maxX / buildingCell); x++) for (let z = Math.floor(minZ / buildingCell); z <= Math.floor(maxZ / buildingCell); z++) { const key = x * 4096 + z; let list = buildingGrid.get(key); if (!list) buildingGrid.set(key, (list = [])); list.push(box); }
  }
  const [x0, z0, x1, z1] = city.box, radius = lite ? 2300 : 3800, step = lite ? 24 : 15, extras = [];
  const left = Math.max(x0, -radius), right = Math.min(x1, radius), top = Math.max(z0, -radius), bottom = Math.min(z1, radius);
  const plant = (x,z) => {
    if (cutAt(x,z,cuts,insideCut) || onRoad(x,z,.65) || isWater?.(x,z)) return;
    const occupied = buildingGrid.get(buildingKey(x,z))?.some(([a,b,c,d]) => x>=a && x<=c && z>=b && z<=d);
    if (!occupied) extras.push([x,z]);
  };
  // Walk both edges of the old-city moat. Keep only the dry bank, avoiding
  // bridges and intersections, and leave gaps for views along the water.
  for(const poly of city.water||[]) {
    if(poly.some(([x,z])=>Math.abs(x)>900 || Math.abs(z)>900))continue;
    for(let i=0;i<poly.length;i++){
      const [x,z]=poly[i], [u,v]=poly[(i+1)%poly.length];
      const d=Math.hypot(u-x,v-z), count=Math.floor(d/(lite?21:12));
      for(let j=0;j<count;j++){
        if(treeHash(x,z,j)<.18)continue;
        const t=(j+.3+.4*treeHash(z,x,j))/count;
        for(const side of [-1,1])plant(x+(u-x)*t+(v-z)*side*1.75/d,z+(v-z)*t-(u-x)*side*1.75/d);
      }
    }
  }
  for (let gx = Math.floor(left / step); gx <= Math.ceil(right / step); gx++) for (let gz = Math.floor(top / step); gz <= Math.ceil(bottom / step); gz++) {
    const x = gx * step + (treeHash(gx, gz, 1) - 0.5) * step * 0.62, z = gz * step + (treeHash(gx, gz, 2) - 0.5) * step * 0.62, distance = Math.hypot(x, z);
    if (x < x0 || x > x1 || z < z0 || z > z1 || distance > radius) continue;
    // As many as before, but where it is green today.
    const thick = distance < 1700 ? (lite ? 0.28 : 0.5) : distance < 2800 ? (lite ? 0.1 : 0.2) : 0.075, chance = green ? Math.min(.92, thick * 3.1 * Math.max(0, green(x, z) - .16)) : thick;
    if (treeHash(gx, gz, 3) <= chance) plant(x,z);
  }
  return extras;
}

// Reuse the kit's actual branch mesh and folded leaf cards from the first
// loaded rain tree. Keep the exported vertex colour, without baking its pose.
export function kitTree(places){
  let tree;
  for(const place of places){
    place.root?.traverse(o=>{
      if(!tree && o.isMesh && o.name==='Flora_rain_tree')tree=o.parent;
    });
    if(tree)break;
  }
  if(!tree)return null;
  const pieces=[], foliage=[], leafIndices=[], greens=[];
  for(const o of tree.children){
    if(!o.isMesh || !/^Flora_rain_tree/.test(o.name))continue;
    const src=o.geometry,part=new BufferGeometry(),c=src.attributes.color;
    part.setAttribute('position',src.attributes.position);
    part.setAttribute('normal',src.attributes.normal);
    if(src.index)part.setIndex(src.index);
    const colors=[];
    const leaves=o.material.name.startsWith('LEAF_');
    const tint=o.material.name.endsWith('_sun')?[.34,.56,.073]:[.062,.26,.037];
    for(let i=0;i<src.attributes.position.count;i++){
      if(leaves)colors.push(...tint);
      else colors.push(c.getX(i),c.getY(i),c.getZ(i));
    }
    if(leaves){
      // Each folded card lies nearly horizontal. A second fan tipped toward
      // the street keeps the tree leafy at kitten height and catches low sun.
      const p=src.attributes.position;
      for(let i=0;i<src.index.count;i+=6){
        const id=src.index.getX(i),x=p.getX(id),y=p.getY(id),z=p.getZ(id);
        const a=2.4*i,dx=Math.cos(a),dz=Math.sin(a),base=foliage.length/3;
        const dy=.39+treeHash(i,3,7)*.7;
        foliage.push(x,y-.18,z, x+dx*.49-dz*.58,y+dy*.43,z+dz*.49+dx*.58,
          x+dx*1.28,y+dy,z+dz*1.28, x+dx*.61+dz*.52,y+dy*.21,z+dz*.61-dx*.52);
        leafIndices.push(base,base+1,base+2,base,base+2,base+3);
        for(let j=0;j<4;j++)greens.push(...tint);
      }
    }
    part.setAttribute('color',new Float32BufferAttribute(colors,3));
    pieces.push(part);
  }
  if(foliage.length){
    const leaves=new BufferGeometry();
    leaves.setAttribute('position',new Float32BufferAttribute(foliage,3));
    leaves.setAttribute('color',new Float32BufferAttribute(greens,3));
    leaves.setIndex(leafIndices);
    leaves.computeVertexNormals();
    pieces.push(leaves);
  }
  return mergeGeometries(pieces).scale(.36,.36,.36);
}

function makeTrees(city,group,options) {
  const {cuts,insideCut,groundAt,lite,treeModel}=options;
  const mapped=city.trees.filter(([x,z])=>!cutAt(x,z,cuts,insideCut)&&!options.isWater?.(x,z));
  // `planted` ones come last, with a crown of their own: [x, z, its radius]. Where the ground is `bare` a tree keeps its number and is not drawn.
  const extras=extraTreePositions(city,options),trees=[...mapped,...extras,...options.planted??[]],bare=mapped.length+extras.length;
  const dummy=new Object3D();
  const pieces=[new CylinderGeometry(.18,.28,2.65,6).translate(0,1.325,0)];
  for(const [r,x,y,z] of [[1,0,2.88,0],[.78,.94,3.04,.17],[.71,-.82,3.22,-.4]]){
    pieces.push(new SphereGeometry(r,lite?4:6,lite?3:4).scale(1.5,1.22,1.49).translate(x,y,z));
  }
  for(const [i,piece] of pieces.entries()){
    const c=new Color(i?0xffffff:0x65442d),colors=[],normal=piece.attributes.normal;
    for(let v=0;v<piece.attributes.position.count;v++){
      if(!i)colors.push(c.r,c.g,c.b);
      else if((normal?.getY(v)??1)>=0)colors.push(1.14,1.08,.84);
      else colors.push(.46,.62,.43);
    }
    piece.setAttribute("color",new Float32BufferAttribute(colors,3));
  }
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.93,flatShading:true});
  material.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace("#include <color_vertex>",`#include <color_vertex>
    if(position.y<2.66 && color.g<.5)vColor.xyz=color.xyz;`);
  };
  const crown=new InstancedMesh(mergeGeometries(pieces),material,trees.length);
  const greens=[new Color(0x163f2a),new Color(0x275b35),new Color(0x47733b)],crowns=new Map();
  trees.forEach(([x,z,crownRadius],i)=>{
    const gone=i<bare&&Boolean(options.bare?.(x,z)),scale=gone?0:crownRadius?crownRadius/2.4:[1.05,1.82,2.55][i%3]*(.92+(i*37%11)/70)*(Math.hypot(x,z)>2800?.82:1);
    dummy.position.set(x,groundAt(x,z),z);
    dummy.rotation.y=i*2.17;
    dummy.scale.set(scale*(.92+treeHash(i,4,1)*.2),scale,scale*(.84+treeHash(i,4,3)*.24));
    dummy.updateMatrix();
    crown.setMatrixAt(i,dummy.matrix);
    const reach=2.2*scale,tree={x,z,reach,top:dummy.position.y+4.1*scale,bottom:dummy.position.y+2*scale};
    if(!gone)for(let u=Math.floor((x-reach)/16);u<=Math.floor((x+reach)/16);u++)for(let v=Math.floor((z-reach)/16);v<=Math.floor((z+reach)/16);v++){
      const key=u*4096+v;
      if(!crowns.has(key))crowns.set(key,[]);
      crowns.get(key).push(tree);
    }
    crown.setColorAt(i,greens[(i+Math.floor(treeHash(i,4,5)*3))%3]);
  });
  crown.name="CITY_TREE_LEAVES";
  group.add(crown);
  const near=treeModel?new InstancedMesh(treeModel,new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.96}),trees.length):null;
  const matrices=crown.instanceMatrix.array.slice(),colors=crown.instanceColor?.array.slice();
  crown.frustumCulled=false;
  const seen=sight();
  if(near){
    near.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      // A crown opens in front of the camera, so that a branch never fills the picture.
      float veil=smoothstep(.6,3.2,vViewPosition.z);
      if(veil<1.&&fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))>=veil)discard;
      if(diffuseColor.g>diffuseColor.r*1.3){
        diffuseColor.rgb*=gl_FrontFacing?vec3(1.14,1.08,.86):vec3(.46,.62,.45);
      }`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      #if NUM_DIR_LIGHTS > 0
        #ifdef DAY
        // The sun shines through a leaf from behind, warmer and greener than what it throws back.
        if(diffuseColor.g>diffuseColor.r*1.3){
          float through=max(0.,-dot(normal,directionalLights[0].direction));
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(.95,1.05,.5)*directionalLights[0].color*(.012+.075*through)*daySunAt(airRay+cameraPosition,daySun);
        }
        #else
        if(diffuseColor.g>diffuseColor.r*1.3){
          float sideLight=abs(dot(normal,directionalLights[0].direction));
          totalEmissiveRadiance+=diffuseColor.rgb*directionalLights[0].color*(.062+.12*sideLight);
        }
        #endif
      #endif`);
    };
    near.name="CITY_KIT_RAIN_TREES";
    near.count=0;
    near.frustumCulled=false;
    group.add(near);
  }
  function update(camera){
    if(!camera||!trees.length)return;
    if(!seen.moved(camera))return;
    const {x:cx,y,z:cz}=camera.position;
    // A single global instance buffer would submit the entire forest to
    // both passes at street level. Pack only the current distance bands.
    // Higher up one sees farther, but a crown 3 km away is two pixels.
    const farLimit=Math.min(lite?1600:3200,(lite?460:920)+Math.max(0,y-groundAt(cx,cz)-40)*(lite?6:14));
    crown.count=0;
    if(near)near.count=0;
    for(let i=0;i<trees.length;i++){
      const distance=seen.far(trees[i][0],trees[i][1],farLimit,6);
      if(distance<0)continue;
      const mesh=near&&distance+(y-matrices[i*16+13])**2<=150**2?near:crown;
      const j=mesh.count++;
      dummy.matrix.fromArray(matrices,i*16);
      mesh.setMatrixAt(j,dummy.matrix);
      if(mesh===crown)crown.instanceColor.setXYZ(j,colors[3*i],colors[3*i+1],colors[3*i+2]);
    }
    for(const mesh of [near,crown]){
      if(!mesh?.count)continue;
      for(const buffer of [mesh.instanceMatrix,mesh.instanceColor]){
        if(!buffer)continue;
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0,mesh.count*buffer.itemSize);
        buffer.needsUpdate=true;
      }
    }
  }
  // How high somebody at height y has to fly to pass over the tree that stands here. Under a crown there is room.
  function over(x,z,y){
    let high=-Infinity;
    for(const t of crowns.get(Math.floor(x/16)*4096+Math.floor(z/16))??[]){
      if(y>t.bottom-.3&&t.top>high&&(x-t.x)**2+(z-t.z)**2<t.reach**2)high=t.top;
    }
    return high;
  }
  // spots: where a trunk stands, for whoever drives. On bare ground there is none.
  return {crown,near,update,over,spots:trees.filter(([x,z],i)=>!(i<bare&&options.bare?.(x,z))),count:trees.length,mapped:mapped.length,extra:extras.length};
}

function makeLamps(city, group, options) {
  const { cuts, insideCut, groundAt, isWater, lite } = options;
  const places = sampledRoadPoints(city, lite ? 65 : 38, (r) => /^(trunk|primary|secondary|tertiary|residential)/.test(r.k), cuts, insideCut, groundAt, isWater);
  const dummy = new Object3D();
  const pole = new InstancedMesh(new CylinderGeometry(0.045, 0.075, 3.1, 5), new MeshStandardMaterial({ color: 0x19232a, roughness: 0.52, metalness: 0.45 }), places.length);
  const bulbMaterial = new MeshBasicMaterial({ color: 0xffd279, toneMapped: false });
  const bulb = new InstancedMesh(new SphereGeometry(0.12, 6, 4), bulbMaterial, places.length);
  // From some way off a bulb is one or two pixels: eight triangles instead of 36.
  const spark = new InstancedMesh(new OctahedronGeometry(0.14), bulbMaterial, places.length);
  const pool = new InstancedMesh(new CircleGeometry(3.35, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffb44f, transparent: true, opacity: lite ? 0.065 : 0.11, depthWrite: false, blending: AdditiveBlending }), places.length);
  const ramp = pool.geometry.attributes.position;
  const fade = [];
  for (let i=0;i<ramp.count;i++) {
    const v = Math.max(0,1-Math.hypot(ramp.getX(i),ramp.getZ(i))/3.35);
    fade.push(v,v,v);
  }
  pool.geometry.setAttribute("color",new Float32BufferAttribute(fade,3));
  pool.material.vertexColors=true;
  pool.material.opacity=0.29;
  const spots = [];
  places.forEach(([cx, , cz, yaw, road], i) => {
    const offset=(widthFor(road)/2+.6)*(i%2?-1:1);
    const x=cx+Math.cos(yaw)*offset,z=cz-Math.sin(yaw)*offset;
    const y=groundAt(x,z);
    // Through the forest runs no row of lamps.
    if(cutAt(x,z,cuts,insideCut) || isWater?.(x,z) || options.onRoad?.(x,z,.1) || x<HILLS && !/^residential/.test(road.k))return;
    spots.push(x,y,z);
  });
  const meshes=[pole,pool,bulb,spark],lift=[1.55,.055,3.08,3.08],seen=sight();
  pole.name = "CITY_LAMP_POSTS"; bulb.name = "CITY_LAMP_GLOW"; pool.name = "CITY_LAMP_POOLS"; spark.name = "CITY_LAMP_SPARKS"; group.add(pool, pole, bulb, spark);
  for(const m of meshes){m.count=0;m.frustumCulled=false;}
  // Posts, pools of light and bulbs only as far as they are more than a fraction of a pixel. From higher up one sees farther.
  function update(camera){
    if(!camera||!seen.moved(camera))return;
    // Posts and pools of light count from the ground under the eye; the lights of the town are seen from everywhere above it.
    const up=camera.position.y-groundAt(camera.position.x,camera.position.z),y=Math.max(0,up-3),high=up>120;
    const posts=high?0:260+3*y,pools=high||lite?0:360+9*y,bulbs=170,sparks=camera.position.y>120?Infinity:900+14*y;
    for(const m of meshes)m.count=0;
    const put=(k,x,h,z)=>{dummy.position.set(x,h+lift[k],z);dummy.updateMatrix();meshes[k].setMatrixAt(meshes[k].count++,dummy.matrix);};
    dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);
    for(let i=0;i<spots.length;i+=3){
      const x=spots[i],h=spots[i+1],z=spots[i+2],d=seen.far(x,z,sparks);
      if(d<0)continue;
      if(d<posts*posts)put(0,x,h,z);
      if(d<pools*pools)put(1,x,h,z);
      put(d<bulbs*bulbs?2:3,x,h,z);
    }
    for(const {instanceMatrix,count} of meshes){
      if(!count)continue;
      instanceMatrix.clearUpdateRanges();instanceMatrix.addUpdateRange(0,count*16);instanceMatrix.needsUpdate=true;
    }
  }
  return { pole, bulb, pool, spark, update, spots, count: spots.length/3 };
}

function makeFarLights(city, group, options) {
  const points = sampledRoadPoints(city, options.lite ? 120 : 75, (r) => !/^service/.test(r.k), options.cuts, options.insideCut, options.groundAt, options.isWater);
  const positions = [], colors = [];
  points.forEach(([x, y, z], i) => { positions.push(x, y + 0.5, z); const warm = (i * 17) % 100 / 100; colors.push(1, 0.42 + warm * 0.3, 0.12); });
  const geometry = new BufferGeometry(); geometry.setAttribute("position", new Float32BufferAttribute(positions, 3)); geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const lights = new Points(geometry, new PointsMaterial({ vertexColors: true, size: options.lite ? 0.7 : 1, sizeAttenuation: true, transparent: true, opacity: 0.7, depthWrite: false })); lights.name = "CITY_FAR_LIGHTS"; group.add(lights); return lights;
}

export function createCitySkin(city, scene, options = {}) {
  const resolved = { cuts: [], insideCut: null, groundAt: () => 0, isWater: () => false, lite: false, ...options };
  const group = new Group(); group.name = "CITY_SKIN"; scene.add(group);
  const ribbon = makeRibbonGeometry(city, resolved);
  const shoulders = inSquares(makeRibbonGeometry(city, { ...resolved, shoulder: true }), new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 2400, "CITY_ROAD_EDGES");
  const roads = inSquares(ribbon, addRoadGrain(new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 })), 2400, "CITY_ROADS_AND_BRIDGES");
  for (const mesh of [...shoulders.children, ...roads.children]) mesh.receiveShadow = true;
  const lanes = inSquares(makeLaneGeometry(city, resolved), new MeshBasicMaterial({ color: 0xf4e8c8, transparent: true, opacity: 0.72, depthWrite: false }), 800, "CITY_DASHED_LANE_PAINT"); group.add(shoulders, roads, lanes);
  const trees = makeTrees(city, group, resolved), lamps = makeLamps(city, group, resolved), farLights = makeFarLights(city, group, resolved);
  for (const mesh of [...shoulders.children, ...roads.children, ...lanes.children, trees.crown, lamps.pole, lamps.pool, lamps.spark, farLights]) mesh.layers.set(UNSEEN);
  let previousTime = 0;
  return {
    group, roads, lanes, trees, lamps, farLights, bridgeSegments: ribbon.userData.bridgeSegments,
    update(camera, time = 0) {
      trees.update(camera);
      lamps.update(camera);
      // Paint 17 cm wide is gone after some hundred metres.
      if (camera) for (const piece of lanes.children) {
        const { center, radius } = piece.geometry.boundingSphere, reach = radius + 700 + 6 * Math.max(0, camera.position.y);
        piece.visible = (center.x - camera.position.x) ** 2 + (center.z - camera.position.z) ** 2 < reach * reach && camera.position.y < 400;
      }
      previousTime = time || previousTime;
      const pulse = 0.88 + Math.sin(previousTime * 0.0014) * 0.12, day = scene.userData?.day?.amount > .5;
      lamps.bulb.material.color.setRGB(3.4 * pulse, 1.64 * pulse, 0.46 * pulse);
      // By day a lamp is a ball of milky glass on a post, with no light under it and none in the distance.
      if (day) lamps.bulb.material.color.setRGB(0.6, 0.6, 0.57);
      lamps.pool.visible = lamps.spark.visible = !day;
      farLights.material.opacity = 0.62 + Math.sin(previousTime * 0.00045) * 0.12;
      const high = camera?.position.y > 120;
      farLights.visible = !day && (high || Math.hypot(camera?.position.x || 0, camera?.position.z || 0) > 1400);
    },
    dispose() { group.traverse((o) => { o.geometry?.dispose(); if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose()); else o.material?.dispose(); }); group.removeFromParent(); },
  };
}

export const updateCitySkin = (skin, camera, time) => skin?.update(camera, time);
