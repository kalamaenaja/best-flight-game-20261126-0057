// Drawing only: the Three.js scene, the chase camera and the per-frame
// motion. The flight model owns the numbers; this file only shows them.
import * as THREE from 'three';
import { FIELD, PALETTE } from './config.js';
import { buildWorld } from './terrain.js';
import { buildAircraft } from './aircraft.js';
import { buildRings, paintRings } from './rings.js';

const DEG = Math.PI / 180;

export function createRenderer(canvas, random) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(PALETTE.fog).getHex(), 320, 2600);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 8000);

  const sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
  sun.position.set(-900, 1400, -1200);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd9ee, 0x4a5a3a, 0.9));

  const world = buildWorld(random);
  scene.add(world.group);
  const rings = buildRings(world.heightAt);
  scene.add(rings.group);
  const aircraft = buildAircraft();
  scene.add(aircraft.group);

  const camPos = new THREE.Vector3(0, 40, -30);
  const camLook = new THREE.Vector3(0, 20, 100);
  const planePos = new THREE.Vector3();
  const planeQuat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  let strobeTimer = 0;
  let lastDraw = -1;

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  /** Put the chase camera exactly where it belongs for the flight state —
   * screenshots paint only twice, so the camera must not have to catch up. */
  function snapCamera(f) {
    const p = f.plane;
    const hRad = p.heading * DEG;
    const back = 26 + p.speed * 0.08;
    camPos.set(
      p.x - Math.sin(hRad) * back,
      p.y + 6.5 + p.speed * 0.02,
      p.z - Math.cos(hRad) * back,
    );
  }

  /** Paint one frame from the flight state. `time` is seconds of wall clock. */
  function draw(f, time) {
    // Every motion here is scaled by real elapsed time, so a slow display
    // still chases the plane instead of falling behind it.
    const dt = lastDraw < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, time - lastDraw));
    lastDraw = time;
    const p = f.plane;
    planePos.set(p.x, p.y, p.z);
    euler.set(-p.pitch * DEG, -p.heading * DEG, -p.roll * DEG);
    planeQuat.setFromEuler(euler);
    aircraft.group.position.copy(planePos);
    aircraft.group.quaternion.copy(planeQuat);

    // The propeller spins with the throttle; the strobe blinks once a second.
    aircraft.prop.rotation.z += (2 + p.throttle * 38) * dt;
    strobeTimer += dt;
    aircraft.strobe.visible = strobeTimer % 1 < 0.08;

    // Chase camera: behind and above the plane, eased toward its spot, looking ahead.
    const chase = 1 - Math.exp(-7 * dt);
    const back = 26 + p.speed * 0.08;
    const hRad = p.heading * DEG;
    const wantX = p.x - Math.sin(hRad) * back;
    const wantZ = p.z - Math.cos(hRad) * back;
    const wantY = p.y + 6.5 + p.speed * 0.02;
    camPos.x += (wantX - camPos.x) * chase;
    camPos.y += (wantY - camPos.y) * chase;
    camPos.z += (wantZ - camPos.z) * chase;
    camera.position.copy(camPos);
    camLook.set(
      p.x + Math.sin(hRad) * 60,
      p.y + p.pitch * 0.35,
      p.z + Math.cos(hRad) * 60,
    );
    camera.lookAt(camLook);
    camera.rotation.z += -p.roll * DEG * 0.35;

    // The next ring pulses; clouds drift with the wind.
    const next = rings.meshes[f.ringIndex];
    if (next) {
      const pulse = 1 + 0.06 * Math.sin(time * 4);
      next.mesh.scale.set(pulse, pulse, 1);
    }
    for (const cloud of world.clouds.children) {
      cloud.position.x += cloud.userData.drift * dt;
      if (cloud.position.x > 2200) cloud.position.x = -2200;
    }

    renderer.render(scene, camera);
  }

  function paintNextRing(index) {
    paintRings(rings, index);
  }

  function setRingPassed(index) {
    if (rings.meshes[index]) rings.meshes[index].passed = true;
  }

  return { draw, snapCamera, paintNextRing, setRingPassed, heightAt: world.heightAt };
}
