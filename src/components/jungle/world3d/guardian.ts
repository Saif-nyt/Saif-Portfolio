import * as THREE from "three";
import { loadTexture } from "./assets";
import { GUARDIAN, groundH } from "./config";
import { makeShadowBlobTexture } from "./environment";
import { createContactShadowMaterial, createGuardianMaterial } from "./shaders";

export interface GuardianHandles {
  group: THREE.Group;
  mesh: THREE.Mesh;
  contact: THREE.Mesh;
  loaded: Promise<boolean>;
  update: (
    t: number,
    dt: number,
    camera: THREE.Camera,
    pointer: { nx: number; ny: number; active: boolean },
  ) => void;
  acknowledge: (strength?: number) => void;
  hitTest: (raycaster: THREE.Raycaster) => boolean;
  setAtmosphere: (fog: THREE.Color, density: number, sun: number) => void;
  dispose: () => void;
}

export function buildGuardian(scene: THREE.Scene): GuardianHandles {
  const group = new THREE.Group();
  group.name = "guardian";
  scene.add(group);

  const baseY = groundH(GUARDIAN.x, GUARDIAN.z);
  const geo = new THREE.PlaneGeometry(GUARDIAN.w, GUARDIAN.h, 1, 1);
  // placeholder material until the texture decodes; mesh stays invisible.
  const placeholder = new THREE.ShaderMaterial({ visible: false });
  const mesh = new THREE.Mesh(geo, placeholder);
  mesh.position.set(GUARDIAN.x, baseY + GUARDIAN.h / 2 - 0.04, GUARDIAN.z);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.name = "guardian-billboard";
  group.add(mesh);

  const shadowTex = makeShadowBlobTexture();
  const contactMat = createContactShadowMaterial(shadowTex);
  contactMat.opacity = 0.42;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(GUARDIAN.w * 1.3, 1.55), contactMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(GUARDIAN.x, baseY + 0.035, GUARDIAN.z + 0.32);
  contact.renderOrder = 1;
  group.add(contact);

  const lookCurrent = new THREE.Vector2();
  const lookTarget = new THREE.Vector2();
  let yaw = -0.32;
  let bowActive = false;
  let bowT = 0;
  let ack = 0;
  let lastT = 0;

  const loaded = loadTexture("/environment/living-forest/creatures/guardian.webp", true, 8)
    .then((tex) => {
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      const mat = createGuardianMaterial(tex);
      mesh.material = mat;
      placeholder.dispose();
      mesh.visible = true;
      return true;
    })
    .catch(() => false);

  const update = (
    t: number,
    dt: number,
    camera: THREE.Camera,
    pointer: { nx: number; ny: number; active: boolean },
  ) => {
    lastT = t;
    const mat = mesh.material as THREE.ShaderMaterial;
    const ready = Boolean(mat.uniforms?.uTime);
    if (ready) mat.uniforms.uTime.value = t;

    // Turn slowly to keep facing the visitor as the camera passes.
    const dx = camera.position.x - GUARDIAN.x;
    const dz = camera.position.z - GUARDIAN.z;
    if (dz > 1.2) {
      const targetYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.05, 1.05);
      yaw += (targetYaw - yaw) * Math.min(1, dt * 2.2);
      mesh.rotation.y = yaw;
    }

    // Head tracking toward the pointer, idle drift otherwise.
    if (pointer.active) {
      lookTarget.set(
        THREE.MathUtils.clamp(pointer.nx * 0.9, -1, 1),
        THREE.MathUtils.clamp(-pointer.ny * 0.55, -0.8, 0.8),
      );
    } else {
      lookTarget.set(Math.sin(t * 0.21) * 0.22, Math.sin(t * 0.13 + 1.1) * 0.1);
    }
    const ease = Math.min(1, dt * 3.2);
    lookCurrent.x += (lookTarget.x - lookCurrent.x) * ease;
    lookCurrent.y += (lookTarget.y - lookCurrent.y) * ease;

    // Bow curve + rim acknowledgement pulse.
    if (bowActive) {
      bowT += dt / 2.35;
      if (bowT >= 1) {
        bowT = 0;
        bowActive = false;
      }
    }
    const bow = bowActive ? Math.sin(Math.min(1, bowT) * Math.PI) : 0;
    ack *= Math.exp(-dt * 2.1);

    if (ready) {
      mat.uniforms.uLook.value.copy(lookCurrent);
      mat.uniforms.uBow.value = bow * bow * (3 - 2 * bow);
      mat.uniforms.uAck.value = Math.min(1, ack);
    }
    contactMat.opacity = 0.4 + 0.04 * Math.sin(t * 0.9);
  };

  const setAtmosphere = (fog: THREE.Color, density: number, sun: number) => {
    const mat = mesh.material as THREE.ShaderMaterial;
    if (!mat.uniforms?.uFogColor) return;
    mat.uniforms.uFogColor.value.copy(fog);
    mat.uniforms.uFogDensity.value = density;
    // Guardian warms slightly with the sun; never glows on its own.
    mat.uniforms.uRim.value.setRGB(1.0, 0.84, 0.62);
    const tint = 0.56 + Math.min(1.1, sun) * 0.1;
    mat.uniforms.uTint.value.setRGB(tint * 0.9, tint * 0.95, tint * 0.86);
  };

  const acknowledge = (strength = 0.85) => {
    if (!mesh.visible) return;
    bowT = 0;
    bowActive = true;
    ack = Math.max(ack, THREE.MathUtils.clamp(strength, 0.35, 1));
  };

  const hitTest = (raycaster: THREE.Raycaster): boolean => {
    if (!mesh.visible) return false;
    const hits = raycaster.intersectObject(mesh, false);
    return hits.length > 0 && hits[0].distance < 26;
  };

  const dispose = () => {
    geo.dispose();
    if (mesh.material !== placeholder) (mesh.material as THREE.Material).dispose();
    placeholder.dispose();
    contact.geometry.dispose();
    contactMat.dispose();
    shadowTex.dispose();
  };

  void lastT;
  return {
    group,
    mesh,
    contact,
    loaded,
    update,
    acknowledge,
    hitTest,
    setAtmosphere,
    dispose,
  };
}
