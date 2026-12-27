import {
  AnimationMixer,
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  MathUtils,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { catGait } from "./gait.js";

const CREAM = new MeshStandardMaterial({ color: 0xe8d5b1, roughness: 0.82 });
const BROWN = new MeshStandardMaterial({ color: 0x422c29, roughness: 0.76 });
const PINK = new MeshStandardMaterial({ color: 0xd9918b, roughness: 0.72 });
const EYE = new MeshStandardMaterial({ color: 0x67cddd, roughness: 0.18, metalness: 0.05 });

function mesh(geometry, material, name) {
  const value = new Mesh(geometry, material);
  value.name = name;
  value.castShadow = true;
  value.receiveShadow = true;
  return value;
}

function ellipsoid(radius, scale, material, name) {
  const value = mesh(new SphereGeometry(radius, 18, 12), material, name);
  value.scale.copy(scale);
  return value;
}

export function createProceduralKitten() {
  const root = new Group();
  root.name = "SiameseKitten";

  const body = ellipsoid(0.26, new Vector3(0.91, 1, 1.39), CREAM, "body");
  body.position.set(0, 0.45, 0);
  root.add(body);

  const chest = ellipsoid(0.2, new Vector3(0.9, 1.2, 0.9), CREAM, "chest");
  chest.position.set(0, 0.49, 0.23);
  root.add(chest);

  const headPivot = new Group();
  headPivot.name = "headPivot";
  headPivot.position.set(0, 0.68, 0.25);
  const head = ellipsoid(0.21, new Vector3(1, 0.93, 0.93), CREAM, "head");
  headPivot.add(head);
  const mask = ellipsoid(0.155, new Vector3(0.9, 0.82, 0.54), BROWN, "mask");
  mask.position.set(0, -0.015, 0.135);
  headPivot.add(mask);

  for (const side of [-1, 1]) {
    const ear = mesh(new CylinderGeometry(0, 0.095, 0.22, 3), BROWN, "ear");
    ear.position.set(side * 0.125, 0.185, -0.012);
    ear.rotation.z = side * -0.17;
    headPivot.add(ear);
    const eye = ellipsoid(0.035, new Vector3(1.12, 0.72, 0.48), EYE, "eye");
    eye.position.set(side * 0.075, 0.035, 0.19);
    headPivot.add(eye);
    const pupil = ellipsoid(0.012, new Vector3(0.65, 1.05, 0.5), BROWN, "pupil");
    pupil.position.set(side * 0.075, 0.035, 0.211);
    headPivot.add(pupil);
    for (const y of [-0.025, 0.015]) {
      const whisker = mesh(new CylinderGeometry(0.002, 0.002, 0.22, 5), CREAM, "whisker");
      whisker.position.set(side * 0.15, y - 0.055, 0.19);
      whisker.rotation.z = Math.PI / 2 + side * y;
      headPivot.add(whisker);
    }
  }
  const muzzle = ellipsoid(0.08, new Vector3(1.16, 0.7, 0.62), CREAM, "muzzle");
  muzzle.position.set(0, -0.065, 0.2);
  headPivot.add(muzzle);
  const nose = ellipsoid(0.025, new Vector3(1.18, 0.7, 0.62), PINK, "nose");
  nose.position.set(0, -0.055, 0.251);
  headPivot.add(nose);
  root.add(headPivot);

  const legs = [];
  for (const [x, z, phase] of [[-0.14, 0.17, 0], [0.14, 0.17, Math.PI], [-0.14, -0.18, Math.PI], [0.14, -0.18, 0]]) {
    const pivot = new Group();
    pivot.position.set(x, 0.4, z);
    const leg = mesh(new CapsuleGeometry(0.055, 0.25, 4, 8), z > 0 ? BROWN : CREAM, "leg");
    leg.position.y = -0.18;
    pivot.add(leg);
    const paw = ellipsoid(0.06, new Vector3(0.92, 0.55, 1.25), BROWN, "paw");
    paw.position.set(0, -0.335, 0.025);
    pivot.add(paw);
    pivot.userData.phase = phase;
    root.add(pivot);
    legs.push(pivot);
  }

  const tailPivot = new Group();
  tailPivot.name = "tailPivot";
  tailPivot.position.set(0, 0.49, -0.31);
  const tailCurve = new CatmullRomCurve3([
    new Vector3(0, 0, 0), new Vector3(0.14, 0.04, -0.16),
    new Vector3(0.28, 0.18, -0.30), new Vector3(0.39, 0.345, -0.34), new Vector3(0.38, 0.44, -0.34),
  ]);
  const tail = mesh(new TubeGeometry(tailCurve, 16, 0.042, 7, false), BROWN, "tail");
  const tip = ellipsoid(0.042, new Vector3(1, 1, 1), BROWN, "tip");
  tip.position.copy(tailCurve.getPoint(1));
  tailPivot.add(tail, tip);
  root.add(tailPivot);

  root.scale.setScalar(0.87);
  root.userData.rig = { body, chest, headPivot, legs, tailPivot };
  return root;
}

export function thirdPersonPose(position, yaw, distance = 3, height = 1.25) {
  const target = position.clone().add(new Vector3(0, 0.52, 0));
  const direction = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const desired = target.clone().addScaledVector(direction, -distance).add(new Vector3(0, height, 0));
  return { target, desired };
}

// The exported 32-frame stride advances the paws 26 cm.
export const walkRate = speed => Math.min(speed / .193, 3.6);

// Blender starts on frame 1. Interpolate from frame 12 (or 32) across
// the loop seam instead of holding the first pose for a whole frame.
export function loopStride(clip) {
  if (!/^(run|walk)$/i.test(clip.name)) return clip;
  for (const track of clip.tracks) {
    if (track.times[0] <= 0) continue;
    const last = track.values.slice(-track.getValueSize());
    track.times = new Float32Array([0, ...track.times]);
    track.values = new Float32Array([...last, ...track.values]);
  }
  return clip;
}

export function clipFade(from, to) {
  if (to === "sit" || (from === "sit" && to === "idle")) return .5;
  if (to === "run") return .25;
  if (to === "walk") return .17;
  if (to === "jump" || from === "jump") return .08;
  return .18;
}

// Overlay a seated pose on the breathing idle clip. Work in the model's lateral
// axis as left and right limb bones have different local coordinate systems.
function seatedPose(model) {
  const pelvis = model.getObjectByName("pelvis");
  if (!pelvis) return null;
  const bends = {pelvis:-.48, neck01:.48, tail01:.48};
  for (const side of ["L","R"]) {
    bends["scapula"+side] = .48;
    bends["thigh"+side] = -.52;
    bends["shin"+side] = 1.7;
    bends["foot"+side] = -1.15;
    bends["toes_h"+side] = .45;
  }
  const joints = [];
  model.updateWorldMatrix(true,true);
  for (const [name,angle] of Object.entries(bends)) {
    const bone = model.getObjectByName(name);
    if (!bone) continue;
    const axis = new Vector3(1,0,0).transformDirection(model.matrixWorld)
      .transformDirection(bone.parent.matrixWorld.clone().invert());
    joints.push({bone, change: new Quaternion().setFromAxisAngle(axis,angle), saved: new Quaternion()});
  }
  const drop = new Vector3(0,-.17,0).applyMatrix4(model.matrixWorld)
    .applyMatrix4(pelvis.parent.matrixWorld.clone().invert())
    .sub(new Vector3().applyMatrix4(model.matrixWorld).applyMatrix4(pelvis.parent.matrixWorld.clone().invert()));
  let applied = false;
  return {
    restore() {
      if (!applied) return;
      pelvis.position.sub(drop);
      for (const {bone,saved} of joints) bone.quaternion.copy(saved);
      applied = false;
    },
    apply() {
      pelvis.position.add(drop);
      for (const {bone,saved,change} of joints) {
        saved.copy(bone.quaternion);
        bone.quaternion.premultiply(change);
      }
      applied = true;
    }
  };
}

// How big the one who is steered is, how high it jumps, and what a dash does: a third of a second, then three seconds to rest.
export const BODIES = {
  cat: { radius: 0.22, height: 0.85, step: 0.35, leap: 1.1 },
  granny: { radius: 0.27, height: 0.9, step: 0.5, leap: 0.42 },
};
// Down a stair or a kerb the body stays on the ground. It used to drop from step to step, and every drop was played as a jump.
const DOWN = .3;
export const DASH = { speed: 11, seconds: 0.34, rest: 3 };

// Steers whoever is played. As long as that is the kitten, its model goes with the body; otherwise `away` is set and the
// kitten walks along by itself (friends.js).
export class KittenController {
  constructor({ modelUrl = "../kitten/kitten.glb", position = new Vector3(), yaw = 0 } = {}) {
    this.group = createProceduralKitten();
    this.position = position.clone();
    this.yaw = yaw;
    this.away = false;
    this.body = BODIES.cat;
    this.burst = 0;
    this.tired = 0;
    this.dashLatch = false;
    this.dash = new Vector3();
    this.carry();
    this.velocity = new Vector3();
    this.grounded = false;
    this.waterBump = false;
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this.clock = 0;
    this.idleTime = 0;
    this.jumpLatch = false;
    this.sitting = false;
    // Its own steps (gait.js), the floor under a paw, and how long nothing has been under it.
    this.steps = null;
    this.floor = null;
    this.air = 0;
    this.up = 0;
    this.loaded = modelUrl ? this.loadModel(modelUrl).catch(error => {
      console.warn("Using the procedural kitten", error);
      return null;
    }) : Promise.resolve(null);
  }

  // The model stands where the body is.
  carry() {
    if (this.away) return;
    this.group.position.copy(this.position);
    this.group.rotation.set(0, this.yaw, 0);
  }

  async loadModel(url) {
    return this.wear(await new GLTFLoader().loadAsync(url));
  }

  wear(gltf) {
    this.group.clear();
    // The GLB is already in metres. Only the procedural model needs scaling.
    this.group.scale.setScalar(1);
    const model = gltf.scene;
    model.name = "KittenModel";
    model.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    this.group.add(model);
    this.ridePose = seatedPose(model);
    this.steps = catGait(model, this.group);
    this.group.userData.rig = null;
    if (gltf.animations.length) {
      this.mixer = new AnimationMixer(model);
      for (const clip of gltf.animations) this.actions[clip.name.toLowerCase()] = this.mixer.clipAction(loopStride(clip));
      if (this.actions.jump) {
        this.actions.jump.setLoop(LoopOnce, 1);
        this.actions.jump.clampWhenFinished = true;
      }
      this._playAction("idle");
    }
    return model;
  }

  _playAction(name) {
    const next = this.actions[name];
    if (!next || next === this.currentAction) return;
    const fade = clipFade(this.currentAction?.getClip().name.toLowerCase(), name);
    next.reset().fadeIn(fade).play();
    this.currentAction?.fadeOut(fade);
    this.currentAction = next;
  }

  setPosition(x, y, z, yaw = this.yaw) {
    this.idleTime = 0;
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.burst = 0;
    this.yaw = yaw;
    this.carry();
  }

  setRidePose(position, yaw = this.yaw, roofHeight = 0) {
    this.sitting = true;
    this.position.copy(position);
    this.position.y += roofHeight;
    this.velocity.set(0, 0, 0);
    this.burst = 0;
    this.yaw = yaw;
    this.carry();
    this.animate(0, 0, true);
    return this;
  }

  leaveRide() {
    this.sitting = false;
    const rig = this.group.userData.rig;
    if (rig) {
      rig.body.rotation.x = 0;
      rig.body.position.set(0, 0.45, 0);
      rig.chest.position.set(0, 0.49, 0.23);
      for (const leg of rig.legs) { leg.rotation.x = 0; leg.position.y = 0.4; }
    }
    return this;
  }

  update(dt, input, world, camera = null) {
    dt = Math.min(dt, 1 / 20);
    this.waterBump = false;
    const x = MathUtils.clamp(input?.x || 0, -1, 1), z = MathUtils.clamp(input?.z || 0, -1, 1);
    const moving = Math.hypot(x, z) > 0.08;
    const cameraYaw = Number.isFinite(input?.cameraYaw) ? input.cameraYaw : camera?.rotation?.y || 0;
    const forward = new Vector3(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
    const right = new Vector3(-forward.z, 0, forward.x);
    const desiredDirection = forward.multiplyScalar(z).addScaledVector(right, x);
    if (desiredDirection.lengthSq() > 1) desiredDirection.normalize();
    const speed = this.grounded ? (input?.run ? 5 : 1.6) : 2.32;
    const desiredVelocity = desiredDirection.multiplyScalar(speed);
    this.tired = Math.max(0, this.tired - dt);
    const dashed = Boolean(input?.dash && !this.dashLatch && !this.tired);
    let low = this.grounded ? DOWN : .08;
    if (dashed) {
      // The way the stick points, or straight ahead.
      if (moving) this.dash.copy(desiredVelocity).normalize();
      else this.dash.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.burst = DASH.seconds;
      this.tired = DASH.rest;
    }
    this.dashLatch = Boolean(input?.dash);
    if (this.burst > 0) {
      this.burst -= dt;
      this.velocity.x = this.dash.x * DASH.speed;
      this.velocity.z = this.dash.z * DASH.speed;
      if (this.burst <= 0) { this.velocity.x *= 0.45; this.velocity.z *= 0.45; }
    } else {
      const response = 1 - Math.exp(-dt * (this.grounded ? 12 : 3));
      this.velocity.x = MathUtils.lerp(this.velocity.x, desiredVelocity.x, response);
      this.velocity.z = MathUtils.lerp(this.velocity.z, desiredVelocity.z, response);
    }

    if (moving || this.burst > 0) {
      const nextYaw = Math.atan2(this.velocity.x, this.velocity.z);
      // Right about takes a third of a second, not one picture.
      const turn = Math.atan2(Math.sin(nextYaw - this.yaw), Math.cos(nextYaw - this.yaw)) * Math.min(1, dt * 12);
      this.yaw += MathUtils.clamp(turn, -11 * dt, 11 * dt);
    }

    if (input?.jump && !this.jumpLatch && this.grounded) {
      this.velocity.y = Math.sqrt(2 * 9.81 * this.body.leap);
      // With a 1.1 m apex the flight lasts about 0.95 s; 2.32 m/s gives the
      // requested 2.2 m running jump without making the walk speed feel floaty.
      if (desiredDirection.lengthSq() > 0.01 && this.burst <= 0) {
        desiredDirection.normalize().multiplyScalar(2.32);
        this.velocity.x = desiredDirection.x;
        this.velocity.z = desiredDirection.z;
      }
      this.grounded = false;
      low = .08;
    }
    this.jumpLatch = Boolean(input?.jump);
    this.velocity.y -= 9.81 * dt;

    const delta = this.velocity.clone().multiplyScalar(dt);
    const resolved = world.resolve(this.position, delta, this.body.radius, this.body.height, this.body.step);
    this.position.copy(resolved.position);
    if (resolved.water) {
      this.burst = 0;
      this.velocity.x *= -0.15;
      this.velocity.z *= -0.15;
      this.waterBump = true;
    }
    const floor = world.floorHeight(this.position.x, this.position.z, this.position.y + 1.5);
    if (floor && this.position.y <= floor.y + low && this.velocity.y <= 0) {
      this.position.y = floor.y;
      this.velocity.y = 0;
      this.grounded = true;
    } else this.grounded = false;

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.carry();
    this.floor = (px, pz, y) => world.floorHeight(px, pz, y)?.y ?? null;
    if (!this.away) this.animate(dt, horizontalSpeed, this.grounded);
    if (camera) this.placeCamera(camera, world, input?.cameraDistance || 3.1, input?.cameraHeight || 1.15, dt);
    return { moving, speed: horizontalSpeed, water: this.waterBump, grounded: this.grounded, stepped: resolved.stepped, dashed };
  }

  animate(dt, speed = 0, grounded = true, rest = true) {
    this.clock += dt;
    this.idleTime = rest && grounded && !this.sitting && speed <= .08 ? this.idleTime + dt : 0;
    if (this.mixer) {
      this.steps?.restore();
      this.ridePose?.restore();
      // A moment without ground is no jump yet.
      this.air = grounded ? 0 : this.air + dt;
      const jumps = !grounded && (this.velocity.y > 1 || this.air > .12 || this.currentAction === this.actions.jump);
      let clip = speed > .08 && !this.steps ? "walk" : "idle";
      if (this.sitting) clip = this.actions.sit ? "sit" : "idle";
      else if (jumps && this.actions.jump) clip = "jump";
      else if (speed >= .8 && grounded && !this.steps && this.actions.run) clip = "run";
      else if (this.idleTime >= 6 && this.actions.sit) clip = "sit";
      this._playAction(clip);
      if (this.currentAction) {
        let rate = 1;
        if (clip === "walk") rate = walkRate(speed);
        if (clip === "run") rate = Math.min(speed / 1.99, 3.6);
        if (clip === "jump") rate = this.currentAction.getClip().duration / (2 * Math.sqrt(2 * 1.1 / 9.81));
        this.currentAction.timeScale = rate;
      }
      this.mixer.update(dt);
      if (this.sitting && !this.actions.sit) this.ridePose?.apply();
      // It gets up from sitting slower than it starts to walk.
      if (clip === "sit") this.up = .3;
      else this.up = Math.max(0, this.up - dt);
      this.steps?.step(dt, { grounded: !jumps && !this.sitting, floor: this.away ? null : this.floor, rise: this.up > 0 ? .2 : .06 });
      this.steps?.apply();
      return this;
    }
    const rig = this.group.userData.rig;
    if (!rig) return this;
    if (this.sitting) {
      rig.body.rotation.x = -0.3;
      rig.body.position.set(0, 0.255, -0.035);
      rig.chest.position.set(0, 0.44, 0.18);
      for (const leg of rig.legs) {
        leg.rotation.x = leg.position.z > 0 ? -0.15 : -1.23;
        leg.position.y = leg.position.z > 0 ? 0.37 : 0.133;
      }
      rig.headPivot.rotation.x = Math.sin(this.clock * 1.2) * 0.025;
      rig.headPivot.rotation.z = Math.sin(this.clock * 0.65) * 0.035;
      rig.tailPivot.rotation.y = Math.sin(this.clock * 1.7) * 0.48;
      return this;
    }
    rig.body.rotation.x = 0;
    const gait = this.clock * (4.6 + speed * 2.4), amount = grounded ? Math.min(0.75, speed * 0.26) : 0.28;
    for (const leg of rig.legs) leg.rotation.x = Math.sin(gait + leg.userData.phase) * amount;
    rig.body.position.y = 0.45 + (grounded ? Math.abs(Math.sin(gait * 2)) * Math.min(0.018, speed * 0.008) : 0);
    rig.headPivot.rotation.x = Math.sin(this.clock * 1.7) * 0.018;
    rig.headPivot.rotation.z = Math.sin(this.clock * 0.73) * 0.025;
    rig.tailPivot.rotation.y = Math.sin(this.clock * 2.2) * 0.24;
    rig.tailPivot.rotation.z = Math.sin(this.clock * 1.1) * 0.08;
    return this;
  }

  getCameraPose(distance = 3.1, height = 1.15) {
    return thirdPersonPose(this.position, this.yaw, distance, height);
  }

  placeCamera(camera, world, distance = 3.1, height = 1.15, dt = 1 / 60, immediate = false) {
    const { target, desired } = this.getCameraPose(distance, height);
    const safe = world?.clipCamera ? world.clipCamera(target, desired, 0.18) : desired;
    if (immediate) camera.position.copy(safe);
    else camera.position.lerp(safe, 1 - Math.exp(-dt * 8));
    camera.lookAt(target);
    return { target, position: safe };
  }
}

export function createKitten(options) { return new KittenController(options); }
