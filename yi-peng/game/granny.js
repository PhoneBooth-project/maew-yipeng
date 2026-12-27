import { MathUtils, Vector3 } from "three";
import { person } from "./person.js";
import saiGait from "../people/yaisai/gait.json";
import sriGait from "../people/yaisri/gait.json";

const DOI_COURT_ANGLE = Math.atan2(6.83, 11.36);
// Exact second bench placement relative to the exported FX_finale mark.
const FINALE_TO_BENCH = new Vector3(-13.9541509515, -1.5, -10.5945540836);
const SEAT = .42;

// The kit's seat faces local +Z. Point the filming bench over the valley
// before the scene's linked copies are batched. Leave other furniture alone.
export function faceValley(places) {
  const doi = placeById(places, "doisuthep");
  if (!doi?.root) return;
  const { bench, yaw } = grannyPlacements(places).finale;
  const facing = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  doi.root.traverse(o => {
    if (!/^bench\d*$/.test(o.name) || o.getWorldPosition(new Vector3()).distanceTo(bench) > 0.2) return;
    if (o.getWorldDirection(new Vector3()).dot(facing) < 0) o.rotateY(Math.PI);
  });
  doi.root.updateMatrixWorld(true);
}

function placeById(places, id) {
  const list = Array.isArray(places) ? places : Object.values(places || {});
  return list.find((place) => place?.id === id);
}

function mark(place, name) {
  return place?.marks?.find((candidate) => candidate.name === name);
}

function yawTo(from, to) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

export function grannyPlacements(places, aspect = 1.6) {
  const thaphae = placeById(places, "thaphae"), doi = placeById(places, "doisuthep");
  const spawnMark = mark(thaphae, "SPAWN");
  const spawn = spawnMark?.pos?.clone() || thaphae?.spawn?.clone() || new Vector3(800.8, 0.025, 61.15);
  const spawnYaw = spawnMark?.yaw ?? -1.64;
  const forward = new Vector3(Math.sin(spawnYaw), 0, Math.cos(spawnYaw));
  const right = new Vector3(-forward.z, 0, forward.x);
  // She is 2.39 m away, ahead and to the kitten's screen-right, leaving the gate axis clear.
  const offset = MathUtils.clamp(1.68 * aspect, .58, 1.9);
  const ahead = Math.sqrt(1.45 ** 2 + 1.9 ** 2 - offset ** 2);
  const openingGranny = spawn.clone().addScaledVector(forward, ahead).addScaledVector(right, offset);
  const openingYaw = yawTo(openingGranny, spawn);
  // Yai Sri waits on the other side, so that the gate stands between the two.
  const openingFriend = spawn.clone().addScaledVector(forward, ahead + .1).addScaledVector(right, -offset);
  const gate = thaphae?.pos?.clone() || spawn.clone().addScaledVector(forward, 10.86);
  const openingCamera = spawn.clone().addScaledVector(forward, -3.35).addScaledVector(right, -0.22).add(new Vector3(0, 1.48, 0));
  const openingTarget = spawn.clone().addScaledVector(forward, 1.35).add(new Vector3(0, 0.68, 0));

  const finaleMark = mark(doi, "FX_finale");
  const launch = finaleMark?.pos?.clone() || new Vector3(-6731.98445892334, 754.3, -1821.818515777588);
  const bench = launch.clone().add(FINALE_TO_BENCH);
  const facing = new Vector3(Math.sin(DOI_COURT_ANGLE), 0, Math.cos(DOI_COURT_ANGLE));
  const benchAxis = new Vector3(Math.cos(DOI_COURT_ANGLE), 0, -Math.sin(DOI_COURT_ANGLE));
  const finaleYaw = Math.atan2(facing.x, facing.z);
  const kitten = bench.clone().addScaledVector(benchAxis, 1.62).addScaledVector(facing, 0.10);
  // Two on one bench of 1.9 m, Yai Sai at the end where the first close-up is.
  const filming = bench.clone().addScaledVector(benchAxis, -SEAT), friend = bench.clone().addScaledVector(benchAxis, SEAT);
  const pairCenter = bench.clone().add(kitten).multiplyScalar(0.5);
  const firstPosition = pairCenter.clone().addScaledVector(facing, -3.85).add(new Vector3(0, 1.73, 0));
  const firstTarget = pairCenter.clone().addScaledVector(facing, 7.5).add(new Vector3(0, 1.05, 0));
  const lastPosition = pairCenter.clone().addScaledVector(facing, -5.8).addScaledVector(benchAxis, -0.25).add(new Vector3(0, 3.1, 0));
  const lastTarget = pairCenter.clone().addScaledVector(facing, 11).add(new Vector3(0, 2.15, 0));

  return {
    opening: {
      spawn,
      gate,
      granny: openingGranny,
      yaw: openingYaw,
      friend: openingFriend,
      friendYaw: yawTo(openingFriend, spawn),
      camera: { position: openingCamera, target: openingTarget },
    },
    finale: {
      bench,
      granny: filming,
      friend,
      kitten,
      yaw: finaleYaw,
      launch,
      // Her right shoulder reveals the phone, looking back across the bench.
      quarter: {
        position: filming.clone().addScaledVector(benchAxis,-1.58).addScaledVector(facing,-.41).add(new Vector3(0,1.66,0)),
        target: filming.clone().addScaledVector(benchAxis,.1).addScaledVector(facing,.26).add(new Vector3(0,1.08,0)),
      },
      first: { position: firstPosition, target: firstTarget },
      last: { position: lastPosition, target: lastTarget },
    },
  };
}

// Yai Sai with her phone, and Yai Sri, who corrects her.
export function grannies(scene, places, shadow = null) {
  let placements = grannyPlacements(places);
  const sai = person(scene, "yaisai", { shadow: shadow?.clone(), phone: true, gaze: .8 });
  const sri = person(scene, "yaisri", { shadow: shadow?.clone() });
  return {
    pair: [sai, sri],
    gaits: [saiGait, sriGait],
    get placements() { return placements; },
    opening(i) { const o = placements.opening; return i ? { position: o.friend, yaw: o.friendYaw } : { position: o.granny, yaw: o.yaw }; },
    finale(i) { const f = placements.finale; return { position: i ? f.friend : f.granny, yaw: f.yaw }; },
    fit(aspect) { placements = { ...placements, opening: grannyPlacements(places, aspect).opening }; },
  };
}
