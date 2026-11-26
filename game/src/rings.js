// The ring course: ten glowing gates winding up the valley, then home.
// Rings sit on the course centreline at fixed heights above the valley
// floor, so the autopilot and the player chase the same line.
import * as THREE from 'three';
import { COURSE, WORLD, PALETTE } from './config.js';

/** Where ring `i` sits in the world. */
export function ringPosition(i, heightAt) {
  const z = COURSE.firstRingZ + i * COURSE.ringSpacing;
  const x = WORLD.courseX(z);
  const y = heightAt(x, z) + COURSE.ringHeight(i);
  return new THREE.Vector3(x, y, z);
}

export function buildRings(heightAt) {
  const group = new THREE.Group();
  const geo = new THREE.TorusGeometry(COURSE.ringRadius, COURSE.ringTube, 12, 40);
  const discGeo = new THREE.CircleGeometry(COURSE.ringRadius - 1, 32);
  const meshes = [];
  for (let i = 0; i < COURSE.ringCount; i += 1) {
    const mat = new THREE.MeshLambertMaterial({
      color: i === 0 ? PALETTE.ringNext : PALETTE.ringLater,
      emissive: i === 0 ? 0x8a5f00 : 0x0a4a58,
    });
    const ring = new THREE.Mesh(geo, mat);
    const disc = new THREE.Mesh(
      discGeo,
      new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xffb400 : 0x19b8d8,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.add(disc);
    ring.position.copy(ringPosition(i, heightAt));
    // Rings face along the course (the plane flies +z through them).
    ring.rotation.y = 0;
    group.add(ring);
    meshes.push({ mesh: ring, disc, passed: false });
  }
  // A beacon column over the next ring so it can be found from far away.
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.2, 500, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffb400,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  group.add(beacon);
  return { group, meshes, beacon };
}

/** Recolour the rings after a pass: done green, next gold, the rest cyan. */
export function paintRings(rings, nextIndex) {
  for (let i = 0; i < rings.meshes.length; i += 1) {
    const entry = rings.meshes[i];
    if (i < nextIndex) {
      entry.mesh.material.color.set(PALETTE.ringDone);
      entry.mesh.material.emissive.set(0x0a4a1a);
      entry.disc.material.color.set(0x3ddc78);
      entry.disc.material.opacity = 0.05;
    } else if (i === nextIndex) {
      entry.mesh.material.color.set(PALETTE.ringNext);
      entry.mesh.material.emissive.set(0x8a5f00);
      entry.disc.material.color.set(0xffb400);
      entry.disc.material.opacity = 0.12;
    } else {
      entry.mesh.material.color.set(PALETTE.ringLater);
      entry.mesh.material.emissive.set(0x0a4a58);
      entry.disc.material.color.set(0x19b8d8);
      entry.disc.material.opacity = 0.08;
    }
  }
  if (nextIndex < rings.meshes.length) {
    rings.beacon.visible = true;
    rings.beacon.position.copy(rings.meshes[nextIndex].mesh.position);
    rings.beacon.position.y += 240;
  } else {
    rings.beacon.visible = false;
  }
}
