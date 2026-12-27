import {
  Box3,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  ShaderMaterial,
  Vector2,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three";

import { atmosphere } from "./light.js";

const TREE_PATTERN = /^Bodhi(?:Sunlit)?LeafMass\d*$/;
const FALLBACK_ORIGIN = new Vector3(70, 0, 147);

function placeById(places, id) {
  const list = Array.isArray(places) ? places : Object.values(places || {});
  return list.find((place) => place?.id === id);
}

function random(seed) {
  const value = Math.sin(seed * 91.713 + 17.17) * 43758.5453123;
  return value - Math.floor(value);
}

function leafGeometry() {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([
    -0.36, 0.25, 0,
    0, -0.27, 0,
    0.36, 0.25, 0,
    0, 1, 0,
    0, 0.29, 0.045,
  ], 3));
  geometry.setAttribute("color", new Float32BufferAttribute(Array(15).fill(1), 3));
  geometry.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function leafMaterial(lamps, key) {
  const material = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    side: DoubleSide,
  });
  material.name = `PondLeafCards_${key}`;
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pondTime = time;
    shader.uniforms.pondLamp0 = { value: lamps[0] };
    shader.uniforms.pondLamp1 = { value: lamps[1] };
    shader.uniforms.pondLamp2 = { value: lamps[2] };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float pondTime;\nvarying vec3 vPondLeafWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat pondPhase=instanceMatrix[3][0]*.37+instanceMatrix[3][2]*.61;\ntransformed.x+=sin(pondTime*1.45+pondPhase)*.045*position.y;\ntransformed.z+=cos(pondTime*1.13+pondPhase)*.025*position.y;\n#endif")
      .replace("#include <project_vertex>", `#include <project_vertex>
vec4 pondWorldPosition=vec4(transformed,1.0);
#ifdef USE_BATCHING
pondWorldPosition=batchingMatrix*pondWorldPosition;
#endif
#ifdef USE_INSTANCING
pondWorldPosition=instanceMatrix*pondWorldPosition;
#endif
vPondLeafWorld=(modelMatrix*pondWorldPosition).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPondLeafWorld;\nuniform vec3 pondLamp0,pondLamp1,pondLamp2;\nfloat pondFalloff(vec3 lamp){ return 1.0-smoothstep(1.5,13.5,length(vPondLeafWorld.xz-lamp.xz)); }")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat pondLantern=max(pondFalloff(pondLamp0),max(pondFalloff(pondLamp1),pondFalloff(pondLamp2)));\nfloat pondUnder=1.0-smoothstep(3.0,12.5,vPondLeafWorld.y-(pondLamp0.y+pondLamp1.y+pondLamp2.y)/3.0);\nfloat reflected=.36+.64*abs(normal.y);\n#ifdef DAY\npondLantern*=1.0-day;\ntotalEmissiveRadiance+=day*diffuseColor.rgb*vec3(.95,1.05,.5)*directionalLights[0].color*.05*max(0.,-dot(normal,directionalLights[0].direction));\n#endif\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(3.8,1.48,.43)*pondLantern*pondUnder*reflected;");
  };
  material.customProgramCacheKey = () => `phan-tao-leaf-cards-${key}-v1`;
  material.userData.pondTime = time;
  return material;
}

function pondLamps(place) {
  const fallback = [
    new Vector3(86, 0.35, -68.5),
    new Vector3(98, 0.35, -69),
    new Vector3(92, 0.35, -76.5),
  ];
  const origin = place?.pos || FALLBACK_ORIGIN;
  return [1, 2, 3].map((number, index) => {
    const value = place?.marks?.find((entry) => entry.name === `LAMP_pond${number}`)?.pos;
    return value?.clone() || fallback[index].clone().add(origin);
  });
}

export function pondTestCamera(places) {
  const place = placeById(places, "chediluang"), origin = place?.pos || FALLBACK_ORIGIN;
  return {
    position: origin.clone().add(new Vector3(72, 4.1, -55)),
    target: origin.clone().add(new Vector3(92.3, 4.2, -73.2)),
    fov: 38,
  };
}

export function pondLeaves(scene, places, { lite = false } = {}) {
  const place = placeById(places, "chediluang"), group = new Group();
  group.name = "PhanTaoLeafCards";
  scene.add(group);
  const hidden = [], sources = [];
  if (place?.root) {
    place.root.updateWorldMatrix(true, true);
    place.root.traverse((object) => {
      if (object.isMesh && TREE_PATTERN.test(object.name)) sources.push(object);
    });
  }
  const sourceGeometries = new Set(sources.map((object) => object.geometry.uuid));

  function replaceBlobs() {
    if (!place?.group) return 0;
    place.group.traverse((object) => {
      if (!object.isMesh || !sourceGeometries.has(object.geometry?.uuid) || hidden.some((entry) => entry.object === object)) return;
      hidden.push({ object, featureSize: object.userData.featureSize });
      object.visible = false;
      // main.js only overwrites visibility for meshes carrying featureSize.
      delete object.userData.featureSize;
    });
    return hidden.length;
  }
  replaceBlobs();

  const geometry = leafGeometry(), lamps = pondLamps(place), dummy = new Object3D();
  const kinds = [
    { tip: false, material: leafMaterial(lamps, "shade"), colors: [0x173927, 0x28543a, 0x3c6139] },
    { tip: true, material: leafMaterial(lamps, "tips"), colors: [0x48672f, 0x647b35, 0x7c873b] },
  ];
  let cards = 0;
  for (const kind of kinds) {
    const matching = sources.filter((object) => /Sunlit/.test(object.name) === kind.tip);
    const perSource = lite ? 8 : 22, count = matching.length * perSource;
    if (!count) continue;
    const mesh = new InstancedMesh(geometry, kind.material, count);
    mesh.name = kind.tip ? "PondLeafTips" : "PondLeafShade";
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    let at = 0;
    for (let sourceIndex = 0; sourceIndex < matching.length; sourceIndex++) {
      const source = matching[sourceIndex], box = new Box3().setFromObject(source);
      const center = box.getCenter(new Vector3()), size = box.getSize(new Vector3());
      for (let leaf = 0; leaf < perSource; leaf++) {
        const seed = sourceIndex * 17 + leaf * 131 + (kind.tip ? 701 : 19);
        dummy.position.set(
          center.x + (random(seed) - 0.5) * size.x * 0.58,
          center.y + (random(seed + 1) - 0.5) * size.y * 0.66,
          center.z + (random(seed + 2) - 0.5) * size.z * 0.58,
        );
        dummy.rotation.set(
          (random(seed + 3) - 0.5) * 1.35,
          random(seed + 4) * Math.PI * 2,
          (random(seed + 5) - 0.5) * 2.2,
        );
        const length = (kind.tip ? 0.14 : 0.18) + random(seed + 6) * (kind.tip ? 0.21 : 0.25);
        dummy.scale.set(length * (0.78 + random(seed + 7) * 0.35), length, length);
        dummy.updateMatrix();
        mesh.setMatrixAt(at, dummy.matrix);
        mesh.setColorAt(at, new Color(kind.colors[Math.floor(random(seed + 8) * kind.colors.length)]));
        at++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    cards += count;
  }

  const cameraData = pondTestCamera(places);
  return {
    group,
    camera: cameraData,
    cards,
    get replaced() { return hidden.length; },
    refresh: replaceBlobs,
    update(camera, seconds = 0) {
      for (const kind of kinds) kind.material.userData.pondTime.value = seconds;
      group.visible = !camera || camera.position.distanceTo(cameraData.target) < 320;
    },
    dispose() {
      for (const entry of hidden) {
        entry.object.visible = true;
        if (entry.featureSize !== undefined) entry.object.userData.featureSize = entry.featureSize;
      }
      group.removeFromParent();
      geometry.dispose();
      for (const kind of kinds) kind.material.dispose();
    },
  };
}

// The original round stupa has one smooth profile. Preserve its outline,
// with rolled gold lips and a narrow recess above each ledge.
export function gildChedi(place,light){
  const source=place?.root?.getObjectByName('PhanTao_Chedi')
  if(!source)return
  const mesh=place.group.children.find(o=>o.geometry===source.geometry)
  if(!mesh)return
  const p=source.geometry.attributes.position, levels=new Map()
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    levels.set(y,Math.max(levels.get(y)||0,Math.hypot(p.getX(i),p.getZ(i))))
  }
  const rows=[...levels].sort((a,b)=>a[0]-b[0]),profile=[]
  for(const [i,[y,r]] of rows.entries()){
    const lip=Math.min(.105,r*.065)
    if(i===0||i===rows.length-1||i===8||i===9){
      profile.push(new Vector2(r,y))
      continue
    }
    for(const [dr,dy] of [[0,-1.35],[1,-.82],[1.15,-.4],[.87,0],[.03,.29],[-.17,.58],[.32,.91],[0,1.24]])
      profile.push(new Vector2(r+dr*lip,y+dy*lip))
  }
  mesh.geometry=new LatheGeometry(profile,64)
  mesh.material=new ShaderMaterial({
    uniforms:light.u,side:DoubleSide,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 wp,n;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      ${atmosphere}
      varying vec3 wp,n;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 N=normalize(n),V=normalize(cameraPosition-wp);
        vec2 radial=normalize(N.xz+vec2(.00001));
        float angle=atan(radial.x,radial.y);
        float facet=.91+.09*cos(angle*32.);
        float pool=pow(.5+.5*cos(angle*6.+.35),3.);
        float bounce=(.18+pool*1.08)*exp(-.118*wp.y);
        float relief=clamp(.92-1.06*N.y,.09,1.45);
        vec3 metal=vec3(.64,.225,.027)*facet;
        vec3 R=reflect(-V,N);
        vec3 lit=metal*(ambientSky*.43+lightColor*max(dot(N,sunDir),0.)*.72);
        lit+=metal*(.092+bounce*relief)*vec3(1.,.84,.48);
        lit+=vec3(1.,.6,.18)*pow(max(0.,dot(R,sunDir)),20.)*.48;
        lit+=vec3(.74,.42,.13)*pool*pow(max(0.,-R.y),6.);
        #ifdef DAY
          float sun=daySunAt(wp,N);
          vec3 leaf=vec3(.94,.60,.17)*facet;
          vec3 bright=leaf*(dayMirror(R)*.72+ambientSky*.16+dayLight*sun*(.30*max(dot(N,sunDir),0.)+1.5*pow(max(dot(R,sunDir),0.),12.)+4.*pow(max(dot(R,sunDir),0.),80.)));
          lit=mix(lit,bright,day);
        #endif
        gl_FragColor=vec4(haze(lit,wp),1.);
      }`
  })
  return mesh
}
