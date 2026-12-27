import { describe, expect, test } from "bun:test";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import { pondLeaves, pondTestCamera } from "./pond.js";

function fixture() {
  const root = new Group();
  root.position.set(70, 0, 147);
  const blobGeometry = new BoxGeometry(5, 3, 4), tipGeometry = new BoxGeometry(2, 1.5, 2);
  const blob = new Mesh(blobGeometry, new MeshBasicMaterial());
  blob.name = "BodhiLeafMass001";
  blob.position.set(92, 8, -72.8);
  const tip = new Mesh(tipGeometry, new MeshBasicMaterial());
  tip.name = "BodhiSunlitLeafMass001";
  tip.position.set(94, 10, -71);
  root.add(blob, tip);
  root.updateWorldMatrix(true, true);
  const group = new Group();
  const blobBatch = new Mesh(blobGeometry, new MeshBasicMaterial());
  const tipBatch = new Mesh(tipGeometry, new MeshBasicMaterial());
  blobBatch.userData.featureSize = 5;
  tipBatch.userData.featureSize = 2;
  const other = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  group.add(blobBatch, tipBatch, other);
  const origin = new Vector3(70, 0, 147);
  const marks = [
    { name: "LAMP_pond1", pos: origin.clone().add(new Vector3(86, 0.35, -68.5)) },
    { name: "LAMP_pond2", pos: origin.clone().add(new Vector3(98, 0.35, -69)) },
    { name: "LAMP_pond3", pos: origin.clone().add(new Vector3(92, 0.35, -76.5)) },
  ];
  return { place: { id: "chediluang", pos: origin, root, group, marks }, blobBatch, tipBatch, other };
}

describe("Wat Phan Tao pond leaves", () => {
  test("replaces only the two blob batches with two instanced pointed-leaf draws", () => {
    const { place, blobBatch, tipBatch, other } = fixture(), scene = new Scene();
    const pond = pondLeaves(scene, [place]);
    expect(pond.replaced).toBe(2);
    expect(blobBatch.visible).toBe(false);
    expect(tipBatch.visible).toBe(false);
    expect(blobBatch.userData.featureSize).toBeUndefined();
    expect(tipBatch.userData.featureSize).toBeUndefined();
    expect(other.visible).toBe(true);
    expect(pond.group.children).toHaveLength(2);
    expect(pond.group.children.every((object) => object.isInstancedMesh)).toBe(true);
    expect(pond.cards).toBe(44);
    const triangles = pond.group.children.reduce((sum, object) => sum + object.count * object.geometry.index.count / 3, 0);
    expect(triangles).toBe(176);
  });

  test("cards follow transformed source silhouettes and use lantern-underlight shader", () => {
    const { place } = fixture(), pond = pondLeaves(new Scene(), [place]);
    const shade = pond.group.getObjectByName("PondLeafShade"), matrix = new Matrix4(), position = new Vector3();
    shade.getMatrixAt(0, matrix);
    position.setFromMatrixPosition(matrix);
    expect(position.x).toBeGreaterThan(158);
    expect(position.x).toBeLessThan(166);
    expect(position.y).toBeGreaterThan(6);
    expect(position.z).toBeGreaterThan(71);
    expect(position.z).toBeLessThan(80);
    const shader = {
      uniforms: {},
      vertexShader: "#include <common>\n#include <begin_vertex>\n#include <project_vertex>",
      fragmentShader: "#include <common>\n#include <emissivemap_fragment>",
    };
    shade.material.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain("pondTime");
    expect(shader.vertexShader).toContain("pondWorldPosition");
    expect(shader.fragmentShader).toContain("pondLamp0");
    expect(shader.fragmentShader).toContain("pondUnder");
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance");
    expect(shade.geometry.hasAttribute("color")).toBe(true);
  });

  test("test camera reproduces the authored pond postcard coordinates", () => {
    const { place } = fixture(), shot = pondTestCamera([place]);
    expect(shot.position.toArray()).toEqual([142, 4.1, 92]);
    expect(shot.target.toArray()).toEqual([162.3, 4.2, 73.8]);
    expect(shot.fov).toBe(38);
    const pond = pondLeaves(new Scene(), [place]), camera = new PerspectiveCamera();
    camera.position.copy(shot.position);
    pond.update(camera, 3.5);
    expect(pond.group.visible).toBe(true);
    expect(pond.group.children[0].material.userData.pondTime.value).toBe(3.5);
    camera.position.set(1000, 0, 1000);
    pond.update(camera, 4);
    expect(pond.group.visible).toBe(false);
  });
});

test("the Phan Tao stupa keeps the measured height and adds projecting mouldings only to its own batch", async()=>{
  const {gildChedi}=await import('./pond.js')
  const {LatheGeometry,Vector2}=await import('three')
  const geometry=new LatheGeometry([new Vector2(7.1,-.025),new Vector2(7.1,1.3),new Vector2(0,14.2)],32)
  const root=new Group(),group=new Group(),source=new Mesh(geometry)
  source.name='PhanTao_Chedi'
  root.add(source)
  const batch=new Mesh(geometry),other=new Mesh(new BoxGeometry())
  group.add(other,batch)
  const previous=other.material
  const result=gildChedi({root,group},{u:{}})
  expect(result).toBe(batch)
  result.geometry.computeBoundingBox()
  expect(result.geometry.boundingBox.max.y).toBeCloseTo(14.2)
  expect(result.geometry.boundingBox.max.x).toBeGreaterThan(7.1)
  expect(result.geometry).not.toBe(source.geometry)
  expect(other.material).toBe(previous)
})
