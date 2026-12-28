import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { PigeonFlock } from "./pigeons.js";

const GEO = {
  sphere: new SphereGeometry(0.5, 12, 8),
  head: new SphereGeometry(0.5, 16, 10),
  capsule: new CapsuleGeometry(0.5, 1, 4, 8),
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 10),
  cone: new ConeGeometry(0.5, 1, 12),
  box: new BoxGeometry(1, 1, 1),
  ring: new TorusGeometry(0.5, 0.07, 6, 16),
};

const MAT = {
  skin: new MeshStandardMaterial({ color: 0xb97855, roughness: 0.88 }),
  warmSkin: new MeshStandardMaterial({ color: 0xca8a63, roughness: 0.88 }),
  dark: new MeshStandardMaterial({ color: 0x241d24, roughness: 0.82 }),
  hair: new MeshStandardMaterial({ color: 0x292025, roughness: 0.96 }),
  silver: new MeshStandardMaterial({ color: 0xaaa3a1, roughness: 0.92 }),
  saffron: new MeshStandardMaterial({ color: 0xd66d1f, roughness: 0.84 }),
  saffronLight: new MeshStandardMaterial({ color: 0xf39b35, roughness: 0.82 }),
  indigo: new MeshStandardMaterial({ color: 0x283e67, roughness: 0.88 }),
  teal: new MeshStandardMaterial({ color: 0x2f7774, roughness: 0.86 }),
  rose: new MeshStandardMaterial({ color: 0xa44e55, roughness: 0.88 }),
  cream: new MeshStandardMaterial({ color: 0xe7d7b8, roughness: 0.9 }),
  apron: new MeshStandardMaterial({ color: 0xd9c8a5, roughness: 0.94 }),
  wood: new MeshStandardMaterial({ color: 0x7b3f25, roughness: 0.82 }),
  brass: new MeshStandardMaterial({ color: 0xb88a42, metalness: 0.35, roughness: 0.5 }),
  glow: new MeshStandardMaterial({ color: 0xffc96c, emissive: 0xff8a35, emissiveIntensity: 1.8, roughness: 0.45 }),
  cat: new MeshStandardMaterial({ color: 0xd9c49f, roughness: 0.9 }),
  catDark: new MeshStandardMaterial({ color: 0x49302c, roughness: 0.86 }),
};

function part(parent, geometry, material, position, scale, rotation = null, name = "") {
  const value = new Mesh(geometry, material);
  value.position.set(...position);
  value.scale.set(...scale);
  if (rotation) value.rotation.set(...rotation);
  value.name = name;
  value.castShadow = true;
  value.receiveShadow = true;
  parent.add(value);
  return value;
}

function face(head, skin = MAT.skin, hair = MAT.hair) {
  part(head, GEO.head, skin, [0, 0, 0], [0.22, 0.25, 0.22], null, "face");
  part(head, GEO.sphere, hair, [0, 0.09, -0.015], [0.225, 0.16, 0.22], null, "hair");
  for (const side of [-1, 1]) part(head, GEO.sphere, MAT.dark, [side * 0.074, 0.028, 0.207], [0.018, 0.026, 0.012], null, "eye");
  part(head, GEO.sphere, skin, [0, -0.005, 0.218], [0.025, 0.03, 0.028], null, "nose");
}

function limb(parent, material, x, y, z, length = 0.42) {
  const pivot = new Group();
  pivot.position.set(x, y, z);
  parent.add(pivot);
  part(pivot, GEO.capsule, material, [0, -length * 0.48, 0], [0.065, length * 0.55, 0.065], null, "arm");
  part(pivot, GEO.sphere, MAT.skin, [0, -length, 0], [0.065, 0.07, 0.065], null, "hand");
  return pivot;
}

function basePerson({ cloth = MAT.indigo, scale = 1, seated = false, child = false } = {}) {
  const root = new Group(), body = new Group();
  root.add(body);
  const waist = seated ? 0.48 : 0.78;
  part(body, GEO.capsule, cloth, [0, waist, 0], [0.24, child ? 0.42 : 0.54, 0.2], null, "torso");
  const head = new Group();
  head.position.set(0, waist + (child ? 0.48 : 0.63), 0.015);
  face(head, child ? MAT.warmSkin : MAT.skin);
  body.add(head);
  const arms = [limb(body, cloth, -0.25, waist + 0.23, 0), limb(body, cloth, 0.25, waist + 0.23, 0)];
  if (seated) {
    for (const side of [-1, 1]) {
      const leg = part(body, GEO.capsule, cloth, [side * 0.12, 0.26, 0.11], [0.085, 0.28, 0.085], [Math.PI / 2, 0, 0], "seatedLeg");
      leg.position.z = 0.16;
    }
  } else {
    for (const side of [-1, 1]) {
      part(body, GEO.capsule, MAT.dark, [side * 0.11, 0.29, 0], [0.085, 0.34, 0.085], null, "leg");
      part(body, GEO.sphere, MAT.dark, [side * 0.11, 0.04, 0.055], [0.1, 0.065, 0.16], null, "shoe");
    }
  }
  root.scale.setScalar(scale);
  return { root, body, head, arms };
}

function cook() {
  const rig = basePerson({ cloth: MAT.rose });
  part(rig.body, GEO.box, MAT.apron, [0, 0.75, 0.195], [0.34, 0.62, 0.035], null, "apron");
  const hat = part(rig.head, GEO.cylinder, MAT.cream, [0, 0.27, 0], [0.17, 0.08, 0.17], null, "cookCap");
  part(rig.head, GEO.sphere, MAT.cream, [0, 0.33, 0], [0.19, 0.11, 0.19], null, "cookCapTop");
  hat.rotation.y = 0.2;
  const wok = new Group();
  wok.position.set(0.23, 0.66, 0.34);
  part(wok, GEO.sphere, MAT.dark, [0, 0, 0], [0.25, 0.07, 0.25], null, "wok");
  part(wok, GEO.cylinder, MAT.wood, [0.26, 0.02, 0], [0.025, 0.28, 0.025], [0, 0, Math.PI / 2], "handle");
  rig.body.add(wok);
  rig.arms[0].rotation.x = -0.9;
  rig.arms[1].rotation.x = -1.15;
  return { ...rig, prop: wok };
}

function musician() {
  const rig = basePerson({ cloth: MAT.teal, seated: true });
  const lute = new Group();
  lute.position.set(0, 0.62, 0.28);
  lute.rotation.z = -0.25;
  part(lute, GEO.sphere, MAT.wood, [0, -0.12, 0], [0.2, 0.26, 0.07], null, "luteBody");
  part(lute, GEO.box, MAT.wood, [0, 0.22, 0], [0.06, 0.5, 0.045], null, "luteNeck");
  for (const x of [-0.027, 0.027]) part(lute, GEO.cylinder, MAT.brass, [x, 0.06, 0.075], [0.006, 0.44, 0.006], null, "string");
  rig.body.add(lute);
  rig.arms[0].rotation.x = -1.25;
  rig.arms[1].rotation.x = -1.05;
  return { ...rig, prop: lute };
}

function monk() {
  const root = new Group(), body = new Group();
  root.add(body);
  part(body, GEO.cone, MAT.saffron, [0, 0.63, 0], [0.4, 1.15, 0.34], null, "robe");
  part(body, GEO.box, MAT.saffronLight, [-0.09, 0.95, 0.28], [0.25, 0.7, 0.035], [0, 0, -0.16], "sash");
  const head = new Group();
  head.position.set(0, 1.38, 0);
  part(head, GEO.head, MAT.warmSkin, [0, 0, 0], [0.21, 0.25, 0.21], null, "head");
  for (const side of [-1, 1]) part(head, GEO.sphere, MAT.dark, [side * 0.07, 0.02, 0.198], [0.015, 0.02, 0.01], null, "eye");
  body.add(head);
  const arms = [limb(body, MAT.saffron, -0.23, 1.04, 0), limb(body, MAT.saffron, 0.23, 1.04, 0)];
  arms[0].rotation.x = -0.72; arms[0].rotation.z = -0.42;
  arms[1].rotation.x = -0.72; arms[1].rotation.z = 0.42;
  return { root, body, head, arms };
}

function granny() {
  const rig = basePerson({ cloth: MAT.indigo, seated: true });
  rig.head.getObjectByName("hair").material = MAT.silver;
  part(rig.head, GEO.sphere, MAT.silver, [0, 0.19, -0.11], [0.12, 0.12, 0.12], null, "hairBun");
  part(rig.body, GEO.box, MAT.teal, [0, 0.67, 0.2], [0.38, 0.5, 0.03], null, "wovenApron");
  const basket = new Group();
  basket.position.set(0.35, 0.2, 0.16);
  part(basket, GEO.cylinder, MAT.wood, [0, 0, 0], [0.18, 0.2, 0.18], null, "basket");
  part(basket, GEO.ring, MAT.wood, [0, 0.15, 0], [0.34, 0.34, 0.34], [Math.PI / 2, 0, 0], "basketHandle");
  rig.root.add(basket);
  return { ...rig, prop: basket };
}

function child() {
  const rig = basePerson({ cloth: MAT.rose, scale: 0.78, child: true });
  const lantern = new Group();
  lantern.position.set(0.32, 0.42, 0.12);
  part(lantern, GEO.cylinder, MAT.glow, [0, 0, 0], [0.12, 0.22, 0.12], null, "lantern");
  part(lantern, GEO.ring, MAT.brass, [0, 0.18, 0], [0.2, 0.2, 0.2], [Math.PI / 2, 0, 0], "lanternRing");
  rig.root.add(lantern);
  return { ...rig, prop: lantern };
}

function cat() {
  const root = new Group();
  const body = part(root, GEO.sphere, MAT.cat, [0, 0.23, 0], [0.2, 0.18, 0.34], null, "catBody");
  const head = new Group();
  head.position.set(0, 0.37, 0.28);
  part(head, GEO.sphere, MAT.cat, [0, 0, 0], [0.18, 0.17, 0.17], null, "catHead");
  part(head, GEO.sphere, MAT.catDark, [0, -0.015, 0.15], [0.12, 0.1, 0.06], null, "catMask");
  for (const side of [-1, 1]) {
    part(head, GEO.cone, MAT.catDark, [side * 0.1, 0.16, 0], [0.08, 0.15, 0.08], [0, 0, side * -0.15], "catEar");
    part(head, GEO.sphere, MAT.glow, [side * 0.058, 0.025, 0.165], [0.018, 0.025, 0.012], null, "catEye");
  }
  root.add(head);
  const tail = new Group();
  tail.position.set(0, 0.25, -0.3);
  for (let i = 0; i < 4; i++) part(tail, GEO.capsule, MAT.catDark, [0.06 * i, 0.08 * i, -0.1 * i], [0.035, 0.12, 0.035], [0.4, 0, -0.35], "tail");
  root.add(tail);
  for (const x of [-0.13, 0.13]) part(root, GEO.capsule, MAT.catDark, [x, 0.09, 0.16], [0.04, 0.1, 0.04], null, "catPaw");
  return { root, body, head, arms: [], tail };
}

const BUILDERS = { cook, musician, monk, granny, cat, child };

function wrapAngle(value) { return Math.atan2(Math.sin(value), Math.cos(value)); }

// `floor(x,z,y)`: the ground under a height, so that the pigeons stand on it.
export function life(scene, places, floor = null) {
  const root = new Group();
  root.name = "CityLife";
  scene.add(root);
  const people = [], flocks = [];
  const list = Array.isArray(places) ? places : Object.values(places || {});
  let index = 0;
  for (const place of list) for (const mark of place?.marks || []) {
    const kind = String(mark.kind || "").toLowerCase();
    if (kind === "pigeons") {
      const { x, y, z } = mark.pos;
      // The floor that carries the feet is simpler than the paving: a mark up to three centimetres over it lies on the tiles.
      const ground = floor?.(x, z, y + 1)?.y ?? y;
      flocks.push(new PigeonFlock({ pos: new Vector3(x, y - ground > 0 && y - ground < 0.03 ? y : ground, z) }, root, index++));
      continue;
    }
    if (!String(mark.name || "").startsWith("NPC_") || !BUILDERS[kind]) continue;
    const rig = BUILDERS[kind]();
    rig.root.name = mark.name;
    rig.root.position.copy(mark.pos);
    rig.root.rotation.y = mark.yaw || 0;
    root.add(rig.root);
    people.push({ ...rig, kind, baseYaw: mark.yaw || 0, baseY: mark.pos.y, phase: index++ * 1.618 });
  }

  const kitten = new Vector3(), cameraPosition = new Vector3();
  function update(seconds, kittenPosition, camera) {
    kitten.copy(kittenPosition || kitten.set(1e6, 0, 1e6));
    if (camera?.position) cameraPosition.copy(camera.position);
    else cameraPosition.copy(kitten);
    for (const person of people) {
      const distance = person.root.position.distanceTo(cameraPosition);
      person.root.visible = distance < 85;
      if (!person.root.visible) continue;
      const dx = kitten.x - person.root.position.x, dz = kitten.z - person.root.position.z;
      const kittenDistance = Math.hypot(dx, dz);
      const attention = 1 - MathUtils.smoothstep(kittenDistance, 2.2, 7);
      const lookYaw = Math.atan2(dx, dz);
      person.root.rotation.y = person.baseYaw + wrapAngle(lookYaw - person.baseYaw) * attention * 0.7;
      person.root.position.y = person.baseY + Math.sin(seconds * 1.5 + person.phase) * (person.kind === "child" ? 0.012 : 0.005);
      person.head.rotation.y = Math.sin(seconds * 0.62 + person.phase) * 0.09 + wrapAngle(lookYaw - person.root.rotation.y) * attention * 0.18;
      person.head.rotation.z = Math.sin(seconds * 0.47 + person.phase) * 0.018;
      if (person.kind === "cook") {
        person.arms[1].rotation.z = Math.sin(seconds * 3.3 + person.phase) * 0.28;
        person.prop.rotation.y = Math.sin(seconds * 1.1) * 0.05;
      } else if (person.kind === "musician") {
        person.arms[1].rotation.z = Math.sin(seconds * 5.1 + person.phase) * 0.18;
        person.arms[0].rotation.x = -1.25 + Math.sin(seconds * 1.6) * 0.05;
      } else if (person.kind === "monk") {
        person.body.scale.y = 1 + Math.sin(seconds * 0.9 + person.phase) * 0.006;
      } else if (person.kind === "granny") {
        person.head.rotation.x = Math.sin(seconds * 0.8 + person.phase) * 0.035;
      } else if (person.kind === "child") {
        person.prop.rotation.z = Math.sin(seconds * 1.8 + person.phase) * 0.11;
      } else if (person.kind === "cat") {
        person.tail.rotation.y = Math.sin(seconds * 1.9 + person.phase) * 0.42;
        person.head.rotation.y += Math.sin(seconds * 1.1) * 0.08;
      }
    }
    // How many flocks clap up right now: that can be heard.
    update.startled = 0;
    for (const flock of flocks) if (flock.update(seconds, kitten, cameraPosition)) update.startled++;
  }
  update.group = root;
  update.counts = { npcs: people.length, flocks: flocks.length, pigeons: flocks.length * 14 };
  return update;
}
