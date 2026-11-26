// The valley: height field, terrain mesh, river, runway, trees and sky.
// terrainHeight(x, z) is the single source of truth — the mesh, the flight
// model and the ring placement all read it, so the ground you see is the
// ground you can hit.
import * as THREE from 'three';
import { WORLD, PALETTE, RUNWAY } from './config.js';
import { createNoise } from './random.js';

const SEGMENTS = 128;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Height of the ground at world (x, z), in metres. */
export function makeHeightField(random) {
  const fbm = createNoise(random);
  return function terrainHeight(x, z) {
    // Rolling hills grow with distance from the course centreline; the valley
    // floor stays flat and low so the runway and the rings sit in open air.
    const dx = Math.abs(x - WORLD.courseX(z));
    const valley = smoothstep(WORLD.valleyHalfWidth, WORLD.valleyHalfWidth + 700, dx);
    const hills = (fbm(x * 0.0011 + 31.7, z * 0.0011 + 11.3) - 0.42) * 260;
    const peaks = Math.max(0, fbm(x * 0.00045 + 5.2, z * 0.00045 + 8.9) - 0.55) * 420;
    const floor = WORLD.valleyFloor + (fbm(x * 0.004 + 2.2, z * 0.004 + 6.6) - 0.5) * 7;
    return floor + valley * (hills + peaks);
  };
}

function colorFor(height, slope, out) {
  // Grass low, dry grass on the shoulders, rock on steep ground, snow high.
  if (height > 150) return out.set(PALETTE.snow);
  if (slope > 0.55 || height > 105) return out.set(PALETTE.rock);
  if (height > 55) return out.set(PALETTE.grassDry);
  return out.set(PALETTE.grass);
}

function buildTerrainMesh(heightAt) {
  const size = WORLD.size;
  const geo = new THREE.PlaneGeometry(size, size, SEGMENTS, SEGMENTS);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const slope = Math.abs(heightAt(x + 12, z) - h) / 12 + Math.abs(heightAt(x, z + 12) - h) / 12;
    colorFor(h, slope, c);
    // A whisper of variation so the ground is not one flat tint.
    const jitter = 0.94 + 0.12 * ((i * 2654435761) % 100) / 100;
    colors[i * 3] = c.r * jitter;
    colors[i * 3 + 1] = c.g * jitter;
    colors[i * 3 + 2] = c.b * jitter;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, WORLD.half);
  return mesh;
}

function buildRiver(heightAt) {
  // A ribbon of water down the valley floor, following the course centreline.
  const points = [];
  for (let z = -WORLD.half; z <= WORLD.size; z += 40) {
    const x = WORLD.courseX(z) + 220;
    points.push(new THREE.Vector3(x, 0, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 120, 9, 6, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ground = heightAt(x, z);
    // Flatten the tube's top to a water surface just above the valley floor.
    if (pos.getY(i) > ground + 1.5) pos.setY(i, ground + 1.5);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: PALETTE.river, transparent: true, opacity: 0.92 });
  return new THREE.Mesh(geo, mat);
}

function buildRunway(heightAt) {
  const group = new THREE.Group();
  const ground = heightAt(0, RUNWAY.z);
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshLambertMaterial({ color: PALETTE.runway }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, ground + 0.6, RUNWAY.z);
  group.add(strip);
  // Centreline dashes and threshold bars, painted as thin white boxes.
  const markMat = new THREE.MeshLambertMaterial({ color: PALETTE.runwayMark });
  for (let z = RUNWAY.z - RUNWAY.length / 2 + 30; z < RUNWAY.z + RUNWAY.length / 2 - 20; z += 40) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 18), markMat);
    dash.position.set(0, ground + 0.9, z);
    group.add(dash);
  }
  for (const dz of [-RUNWAY.length / 2 + 12, RUNWAY.length / 2 - 12]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(RUNWAY.width - 6, 0.3, 4), markMat);
    bar.position.set(0, ground + 0.9, RUNWAY.z + dz);
    group.add(bar);
  }
  // Two approach-light poles at the far threshold.
  const poleMat = new THREE.MeshLambertMaterial({ color: '#e8e8e8' });
  const lampMat = new THREE.MeshBasicMaterial({ color: PALETTE.ringNext });
  for (const dx of [-RUNWAY.width / 2 - 6, RUNWAY.width / 2 + 6]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 9, 6), poleMat);
    pole.position.set(dx, ground + 4.5, RUNWAY.z + RUNWAY.length / 2 + 8);
    group.add(pole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), lampMat);
    lamp.position.set(dx, ground + 9.4, RUNWAY.z + RUNWAY.length / 2 + 8);
    group.add(lamp);
  }
  return group;
}

function buildTrees(heightAt, random) {
  const count = 520;
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 5, 5);
  const topGeo = new THREE.ConeGeometry(3.4, 11, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#5a4028' });
  const topMat = new THREE.MeshLambertMaterial({ color: '#2f5d2a' });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tops = new THREE.InstancedMesh(topGeo, topMat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 30) {
    guard += 1;
    const x = (random() - 0.5) * WORLD.size;
    const z = (random() - 0.5) * WORLD.size + WORLD.half;
    const h = heightAt(x, z);
    const dx = Math.abs(x - WORLD.courseX(z));
    if (h < 14 || h > 95 || dx < WORLD.valleyHalfWidth + 40) continue;
    const scale = 0.8 + random() * 0.9;
    p.set(x, h + 2.5 * scale, z);
    s.set(scale, scale, scale);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2);
    m.compose(p, q, s);
    trunks.setMatrixAt(placed, m);
    p.set(x, h + (5 + 5.5) * scale, z);
    m.compose(p, q, s);
    tops.setMatrixAt(placed, m);
    placed += 1;
  }
  trunks.count = placed;
  tops.count = placed;
  const group = new THREE.Group();
  group.add(trunks);
  group.add(tops);
  return group;
}

function buildClouds(random) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.88 });
  for (let i = 0; i < 22; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(random() * 3);
    for (let j = 0; j < puffs; j += 1) {
      const r = 14 + random() * 22;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      puff.scale.y = 0.42;
      puff.position.set((random() - 0.5) * 70, (random() - 0.5) * 6, (random() - 0.5) * 30);
      cloud.add(puff);
    }
    cloud.position.set((random() - 0.5) * WORLD.size, 260 + random() * 160, (random() - 0.5) * WORLD.size + WORLD.half);
    cloud.userData.drift = 1.5 + random() * 2.5;
    group.add(cloud);
  }
  return group;
}

function buildSky() {
  const geo = new THREE.SphereGeometry(5200, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(PALETTE.skyTop) },
      horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'varying vec3 vP; uniform vec3 top; uniform vec3 horizon;' +
      'void main(){ float t = clamp(vP.y / 2600.0, 0.0, 1.0); gl_FragColor = vec4(mix(horizon, top, pow(t, 0.65)), 1.0); }',
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.position.set(0, 0, WORLD.half);
  // The sun: a bright disc pinned to the sky.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(150, 24),
    new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false }),
  );
  sun.position.set(-1400, 1500, -2600);
  sun.lookAt(0, 0, WORLD.half);
  const group = new THREE.Group();
  group.add(dome);
  group.add(sun);
  return group;
}

/** Build the whole static world and return its parts. */
export function buildWorld(random) {
  const heightAt = makeHeightField(random);
  const group = new THREE.Group();
  group.add(buildSky());
  group.add(buildTerrainMesh(heightAt));
  group.add(buildRiver(heightAt));
  group.add(buildRunway(heightAt));
  group.add(buildTrees(heightAt, random));
  const clouds = buildClouds(random);
  group.add(clouds);
  return { group, heightAt, clouds };
}
