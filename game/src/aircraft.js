// The aircraft: a low-poly bush plane built from primitives — fuselage,
// canopy, wings with dihedral, tail, a spinning propeller and lit nav
// lights — so it reads as a built machine, not a drawn silhouette.
import * as THREE from 'three';
import { PALETTE } from './config.js';

/** Build the plane. The model faces +z; its origin is the centre of lift. */
export function buildAircraft() {
  const group = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: PALETTE.planeWhite });
  const red = new THREE.MeshLambertMaterial({ color: PALETTE.planeRed });
  const dark = new THREE.MeshLambertMaterial({ color: PALETTE.planeDark });
  const glass = new THREE.MeshLambertMaterial({ color: PALETTE.canopy, emissive: 0x1a3242 });

  // Fuselage: a tapered cylinder nose-to-tail plus a rounded nose cap.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 7.2, 12), white);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), red);
  nose.scale.set(1, 1, 1.4);
  nose.position.set(0, 0, 3.6);
  group.add(nose);
  // Red cheatline along the fuselage.
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 6.4), red);
  stripe.position.set(0, -0.18, -0.2);
  group.add(stripe);

  // Canopy: a dark glass bubble over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), glass);
  canopy.scale.set(1, 0.85, 1.9);
  canopy.position.set(0, 0.62, 1.1);
  group.add(canopy);

  // Main wing: one wide box, slightly swept, with red tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.22, 2.1), white);
  wing.position.set(0, -0.05, 0.6);
  wing.rotation.z = 0.05;
  group.add(wing);
  for (const dx of [-5.55, 5.55]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 2.1), red);
    tip.position.set(dx, 0.22, 0.6);
    group.add(tip);
  }
  // Tailplane and fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 1.2), white);
  tailplane.position.set(0, 0.22, -3.3);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 1.5), red);
  fin.position.set(0, 0.85, -3.3);
  group.add(fin);

  // Propeller: hub plus two blades, spun every frame by the renderer.
  const prop = new THREE.Group();
  prop.position.set(0, 0, 4.35);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8), dark);
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);
  const bladeGeo = new THREE.BoxGeometry(0.34, 2.6, 0.1);
  const bladeMat = new THREE.MeshLambertMaterial({ color: '#1c1f24' });
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.rotation.z = angle;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), red);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.set(0, 0, 0.4);
  prop.add(spinner);
  group.add(prop);

  // Landing gear: two fixed legs with wheels.
  for (const dx of [-1.1, 1.1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), dark);
    leg.position.set(dx, -0.95, 1.4);
    leg.rotation.z = dx > 0 ? -0.25 : 0.25;
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(dx * 1.25, -1.45, 1.4);
    group.add(wheel);
  }

  // Nav lights: red on the left tip, green on the right, lit.
  const leftLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ff2e2e' }),
  );
  leftLight.position.set(-5.85, 0.05, 0.6);
  group.add(leftLight);
  const rightLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#2eff5e' }),
  );
  rightLight.position.set(5.85, 0.05, 0.6);
  group.add(rightLight);
  // A white strobe on the tail.
  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );
  strobe.position.set(0, 0.3, -3.9);
  group.add(strobe);

  group.traverse((child) => {
    if (child.isMesh) child.castShadow = false;
  });
  return { group, prop, strobe };
}
