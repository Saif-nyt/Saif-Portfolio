"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GalaxySky } from "@/components/world/GalaxySky";
import { hash01 } from "@/lib/world/anim";
import { backdropPalette } from "./palette";
import {
  fernGeometry,
  frondClusterGeometry,
  ridgeGeometry,
  rockGeometry,
  terrainGeometry,
  terrainHeight,
  trunkGeometry,
  vineGeometry,
} from "./geometry";
import { getBarkTexture, getLeafTexture, getMistTexture, getRockTexture, getShaftTexture, getGlowTexture } from "./textures";

export interface AlienDriver {
  scroll: number;
  px: number;
  py: number;
}

const TERRAIN_SEED = 9.13;
const TERRAIN_SIZE = 520;

/* ------------------------------------------------------------------ */
/* Sky                                                                 */
/* ------------------------------------------------------------------ */

function DawnSky({ top, bottom, glow }: { top: string; bottom: string; glow: string }) {
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(top) },
      uBottom: { value: new THREE.Color(bottom) },
      uGlow: { value: new THREE.Color(glow) },
    }),
    [top, bottom, glow],
  );

  return (
    <mesh renderOrder={-1000} frustumCulled={false}>
      <sphereGeometry args={[460, 28, 18]} />
      <shaderMaterial
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        fog={false}
        toneMapped={false}
        vertexShader={`
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec3 vDir;
          uniform vec3 uTop;
          uniform vec3 uBottom;
          uniform vec3 uGlow;
          void main() {
            vec3 dir = normalize(vDir);
            float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 col = mix(uBottom, uTop, smoothstep(0.42, 0.9, h));
            // Low dawn sun just off the right shoulder of the frame.
            vec3 sunDir = normalize(vec3(0.58, 0.17, -0.79));
            float sun = max(dot(dir, sunDir), 0.0);
            col += uGlow * pow(sun, 220.0) * 0.9;
            col += uGlow * pow(sun, 9.0) * 0.18;
            // Warm haze pooling along the horizon.
            float band = exp(-pow((dir.y - 0.05) * 7.0, 2.0));
            col += uGlow * band * 0.07;
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Ridges                                                              */
/* ------------------------------------------------------------------ */

function Ridges({ isLight, quality }: { isLight: boolean; quality: "high" | "low" }) {
  const palette = backdropPalette(isLight);
  const layers = useMemo(
    () => [
      { z: -168, width: 560, height: 66, seed: 3.1, y: -10, color: palette.ridgeFar },
      { z: -118, width: 460, height: 52, seed: 7.7, y: -11, color: palette.ridgeMid },
      { z: -72, width: 360, height: 38, seed: 11.3, y: -12, color: palette.ridgeNear },
    ],
    [palette],
  );
  const geometries = useMemo(
    () => layers.map((layer) => ridgeGeometry(layer.width, layer.height, layer.seed, quality === "high" ? 110 : 54)),
    [layers, quality],
  );

  return (
    <group>
      {layers.map((layer, i) => (
        <mesh key={i} geometry={geometries[i]} position={[0, layer.y, layer.z]}>
          <meshBasicMaterial color={layer.color} vertexColors toneMapped={false} fog />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Ground                                                              */
/* ------------------------------------------------------------------ */

function Ground({ isLight, quality }: { isLight: boolean; quality: "high" | "low" }) {
  const palette = backdropPalette(isLight);
  const rockTex = useMemo(() => getRockTexture(), []);
  const geometry = useMemo(
    () => terrainGeometry(TERRAIN_SIZE, quality === "high" ? 150 : 80, TERRAIN_SEED),
    [quality],
  );

  return (
    <mesh geometry={geometry} receiveShadow={false}>
      <meshStandardMaterial
        color={palette.rock}
        vertexColors
        bumpMap={rockTex}
        bumpScale={0.55}
        roughness={0.97}
        metalness={0}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Atmosphere                                                          */
/* ------------------------------------------------------------------ */

/**
 * Soft haze bands stacked through the basin. They do two jobs: separate the
 * ridge silhouettes from the vegetation, and give the ground a drifting mist so
 * the low half of the frame never reads as a flat black mass.
 */
function HorizonMist({ isLight, quality }: { isLight: boolean; quality: "high" | "low" }) {
  const palette = backdropPalette(isLight);
  const texture = useMemo(() => getMistTexture(), []);
  const bands = useMemo(
    () => [
      { y: -2.4, z: -20, w: 300, h: 22, opacity: isLight ? 0.3 : 0.08 },
      { y: 0.4, z: -54, w: 520, h: 46, opacity: isLight ? 0.46 : 0.11 },
      { y: 2.6, z: -104, w: 680, h: 62, opacity: isLight ? 0.5 : 0.14 },
    ],
    [isLight],
  );

  return (
    <group>
      {bands.map((band, i) => (
        <mesh key={i} position={[0, band.y, band.z]} renderOrder={2}>
          <planeGeometry args={[band.w, band.h]} />
          <meshBasicMaterial
            map={texture}
            color={isLight ? palette.fog : palette.glow}
            transparent
            opacity={band.opacity * (quality === "low" ? 1.15 : 1)}
            depthWrite={false}
            blending={isLight ? THREE.NormalBlending : THREE.AdditiveBlending}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Trees + understory                                                  */
/* ------------------------------------------------------------------ */

interface Tree {
  x: number;
  z: number;
  base: number;
  height: number;
  thick: number;
  rot: number;
  crown: number;
}

function makeTrees(count: number): Tree[] {
  const trees: Tree[] = [];
  for (let i = 0; i < count; i += 1) {
    const s = 5.1 + i * 7.3;
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (6.5 + hash01(s) * 31);
    const z = -8 - hash01(s + 1.7) * 52;
    trees.push({
      x,
      z,
      base: terrainHeight(x, z, TERRAIN_SEED),
      height: 0.72 + hash01(s + 2.3) * 1.45,
      thick: 0.62 + hash01(s + 3.9) * 0.9,
      rot: hash01(s + 4.1) * Math.PI * 2,
      crown: 1.05 + hash01(s + 5.3) * 1.15,
    });
  }
  return trees;
}

function Trees({ isLight, quality }: { isLight: boolean; quality: "high" | "low" }) {
  const palette = backdropPalette(isLight);
  const barkTex = useMemo(() => getBarkTexture(), []);
  const leafTex = useMemo(() => getLeafTexture(), []);
  const trunkGeo = useMemo(() => trunkGeometry(2.7), []);
  const crownGeo = useMemo(() => frondClusterGeometry(4.4), []);
  const trees = useMemo(() => makeTrees(quality === "high" ? 13 : 8), [quality]);

  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    trees.forEach((tree, i) => {
      dummy.position.set(tree.x, tree.base, tree.z);
      dummy.rotation.set(0, tree.rot, 0);
      dummy.scale.set(tree.thick, tree.height, tree.thick);
      dummy.updateMatrix();
      trunks.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tree.x, tree.base + 10 * tree.height - 0.4, tree.z);
      dummy.rotation.set(0, tree.rot * 1.6, 0);
      dummy.scale.setScalar(tree.crown);
      dummy.updateMatrix();
      crowns.current?.setMatrixAt(i, dummy.matrix);
    });
    if (trunks.current) {
      trunks.current.count = trees.length;
      trunks.current.instanceMatrix.needsUpdate = true;
    }
    if (crowns.current) {
      crowns.current.count = trees.length;
      crowns.current.instanceMatrix.needsUpdate = true;
    }
  }, [trees]);

  return (
    <group>
      <instancedMesh ref={trunks} args={[trunkGeo, undefined, trees.length]} frustumCulled={false}>
        <meshStandardMaterial
          color={palette.bark}
          map={barkTex}
          vertexColors
          roughness={0.94}
          metalness={0}
        />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[crownGeo, undefined, trees.length]} frustumCulled={false}>
        <meshStandardMaterial
          color={palette.leaf}
          map={leafTex}
          alphaTest={0.42}
          side={THREE.DoubleSide}
          emissive={palette.glow}
          emissiveIntensity={isLight ? 0.02 : 0.09}
          roughness={0.82}
          metalness={0}
        />
      </instancedMesh>
    </group>
  );
}

function Understory({ isLight, quality }: { isLight: boolean; quality: "high" | "low" }) {
  const palette = backdropPalette(isLight);
  const leafTex = useMemo(() => getLeafTexture(), []);
  const geometry = useMemo(() => fernGeometry(8.1), []);
  const items = useMemo(() => {
    const count = quality === "high" ? 46 : 22;
    const list: { x: number; z: number; y: number; s: number; rot: number }[] = [];
    for (let i = 0; i < count; i += 1) {
      const s = 31.7 + i * 5.9;
      const side = i % 2 === 0 ? 1 : -1;
      const x = side * (2.5 + hash01(s) * 36);
      const z = -3 - hash01(s + 1.3) * 52;
      list.push({
        x,
        z,
        y: terrainHeight(x, z, TERRAIN_SEED),
        s: 0.55 + hash01(s + 2.7) * 0.95,
        rot: hash01(s + 3.1) * Math.PI * 2,
      });
    }
    return list;
  }, [quality]);

  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    items.forEach((item, i) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(0, item.rot, 0);
      dummy.scale.setScalar(item.s);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(i, dummy.matrix);
    });
    if (mesh.current) {
      mesh.current.count = items.length;
      mesh.current.instanceMatrix.needsUpdate = true;
    }
  }, [items]);

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, items.length]} frustumCulled={false}>
      <meshStandardMaterial
        color={palette.leafDeep}
        map={leafTex}
        alphaTest={0.4}
        side={THREE.DoubleSide}
        emissive={palette.glow}
        emissiveIntensity={isLight ? 0.02 : 0.06}
        roughness={0.88}
      />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* Floating geology                                                    */
/* ------------------------------------------------------------------ */

function FloatingRocks({ isLight, quality }: { isLight: boolean; quality: "high" | "low" }) {
  const palette = backdropPalette(isLight);
  const rockTex = useMemo(() => getRockTexture(), []);
  const geometry = useMemo(() => rockGeometry(6.3, 1), []);
  const items = useMemo(() => {
    const count = quality === "high" ? 10 : 6;
    return Array.from({ length: count }, (_, i) => {
      const s = 51.3 + i * 8.7;
      return {
        x: (hash01(s) - 0.5) * 84,
        y: 9 + hash01(s + 1.9) * 25,
        z: -22 - hash01(s + 3.7) * 96,
        scale: 1.6 + hash01(s + 4.3) * 4.6,
        phase: hash01(s + 5.9) * Math.PI * 2,
        spin: (hash01(s + 6.1) - 0.5) * 0.08,
        tilt: hash01(s + 7.3) * Math.PI,
      };
    });
  }, [quality]);

  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      dummy.position.set(item.x, item.y + Math.sin(t * 0.14 + item.phase) * 1.3, item.z);
      dummy.rotation.set(item.tilt + Math.sin(t * 0.1 + item.phase) * 0.05, item.phase + t * item.spin, 0);
      dummy.scale.setScalar(item.scale);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(i, dummy.matrix);
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, items.length]} frustumCulled={false}>
      <meshStandardMaterial
        color={isLight ? palette.rock : palette.rockDark}
        map={rockTex}
        vertexColors
        emissive={palette.glow}
        emissiveIntensity={isLight ? 0.01 : 0.035}
        roughness={0.96}
        metalness={0.02}
      />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* Bioluminescence + spores                                            */
/* ------------------------------------------------------------------ */

interface ParticleSpec {
  count: number;
  colorA: string;
  colorB: string;
  size: number;
  opacity: number;
  spreadX: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
  drift: number;
  seed: number;
}

function particleGeometry(spec: ParticleSpec): { geometry: THREE.BufferGeometry; uniforms: Record<string, THREE.IUniform> } {
  const positions = new Float32Array(spec.count * 3);
  const phase = new Float32Array(spec.count);
  const mix = new Float32Array(spec.count);
  const scale = new Float32Array(spec.count);

  for (let i = 0; i < spec.count; i += 1) {
    const s = spec.seed + i * 3.77;
    positions[i * 3] = (hash01(s) - 0.5) * spec.spreadX;
    positions[i * 3 + 1] = spec.yMin + hash01(s + 1.3) * (spec.yMax - spec.yMin);
    positions[i * 3 + 2] = spec.zMin + hash01(s + 2.9) * (spec.zMax - spec.zMin);
    phase[i] = hash01(s + 4.1);
    mix[i] = hash01(s + 5.3);
    scale[i] = 0.6 + hash01(s + 6.7) * 1.1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute("aMix", new THREE.BufferAttribute(mix, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(scale, 1));

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uSize: { value: spec.size },
    uOpacity: { value: spec.opacity },
    uDrift: { value: spec.drift },
    uCool: { value: new THREE.Color(spec.colorA) },
    uWarm: { value: new THREE.Color(spec.colorB) },
  };

  return { geometry, uniforms };
}

const PARTICLE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uSize;
uniform float uDrift;
attribute float aPhase;
attribute float aMix;
attribute float aSize;
varying float vAlpha;
varying vec3 vColor;
uniform vec3 uCool;
uniform vec3 uWarm;
void main() {
  vec3 p = position;
  p.y += sin(uTime * 0.3 + aPhase * 6.2831) * 0.5 + mod(uTime * uDrift + aPhase * 6.0, 4.0) * step(0.001, uDrift);
  p.x += sin(uTime * 0.19 + aPhase * 4.0) * 0.5;
  p.z += cos(uTime * 0.17 + aPhase * 5.0) * 0.4;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(aSize * uSize * (250.0 / max(-mv.z, 0.1)), 1.0, 70.0);
  gl_Position = projectionMatrix * mv;
  float pulse = 0.5 + 0.5 * sin(uTime * 1.05 + aPhase * 6.2831);
  vAlpha = (0.35 + 0.65 * pulse);
  vColor = mix(uCool, uWarm, aMix);
}
`;

const PARTICLE_FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.0, r);
  a *= a;
  gl_FragColor = vec4(vColor, 1.0) * a * vAlpha * uOpacity;
}
`;

function ParticleField({ spec }: { spec: ParticleSpec }) {
  const { geometry, uniforms } = useMemo(() => particleGeometry(spec), [spec]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: PARTICLE_VERTEX,
        fragmentShader: PARTICLE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [uniforms],
  );
  // `uniforms` is a hook value; mutate it through a ref so the compiler can see
  // the write is intentional and scoped to the render loop.
  const timeUniform = useRef(uniforms.uTime);

  useFrame(({ clock }) => {
    timeUniform.current.value = clock.elapsedTime;
  });

  return <points geometry={geometry} material={mat} frustumCulled={false} />;
}

/* ------------------------------------------------------------------ */
/* Light shafts                                                        */
/* ------------------------------------------------------------------ */

function LightShafts({ isLight }: { isLight: boolean }) {
  const palette = backdropPalette(isLight);
  const texture = useMemo(() => getShaftTexture(), []);
  const group = useRef<THREE.Group>(null);
  const shafts = useMemo(
    () => [
      { x: -22, z: -88, w: 16, h: 78, rot: -0.24, op: 0.12 },
      { x: 6, z: -104, w: 22, h: 92, rot: 0.08, op: 0.1 },
      { x: 30, z: -76, w: 14, h: 70, rot: 0.28, op: 0.11 },
      { x: -44, z: -60, w: 12, h: 60, rot: -0.36, op: 0.08 },
    ],
    [],
  );

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    g.children.forEach((child, i) => {
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = shafts[i].op * palette.glowIntensity * (0.7 + 0.3 * Math.sin(t * 0.18 + i * 1.7));
    });
  });

  return (
    <group ref={group}>
      {shafts.map((shaft, i) => (
        <mesh key={i} position={[shaft.x, shaft.h * 0.5 - 10, shaft.z]} rotation={[0, 0, shaft.rot]}>
          <planeGeometry args={[shaft.w, shaft.h]} />
          <meshBasicMaterial
            map={texture}
            color={palette.glow}
            transparent
            opacity={shaft.op * palette.glowIntensity}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Foreground framing                                                  */
/* ------------------------------------------------------------------ */

function Foreground({ isLight }: { isLight: boolean }) {
  const palette = backdropPalette(isLight);
  const leafTex = useMemo(() => getLeafTexture(), []);
  const crown = useMemo(() => frondClusterGeometry(12.7), []);
  const vine = useMemo(() => vineGeometry(3.9), []);

  return (
    <group>
      {/* Framing fans sit low in the corners: they add depth at the edges of
          the viewport without ever crossing the headline or the navigation. */}
      <mesh geometry={crown} position={[-17.5, -12.5, 7]} rotation={[0, 0.55, 0.16]} scale={2.75}>
        <meshStandardMaterial
          color={palette.leafDeep}
          map={leafTex}
          alphaTest={0.42}
          side={THREE.DoubleSide}
          emissive={palette.glow}
          emissiveIntensity={isLight ? 0.01 : 0.04}
          roughness={0.9}
        />
      </mesh>
      <mesh geometry={crown} position={[18, -13.4, 6.5]} rotation={[0, -0.6, -0.18]} scale={2.55}>
        <meshStandardMaterial
          color={palette.leafDeep}
          map={leafTex}
          alphaTest={0.42}
          side={THREE.DoubleSide}
          emissive={palette.glow}
          emissiveIntensity={isLight ? 0.01 : 0.04}
          roughness={0.9}
        />
      </mesh>
      <mesh geometry={vine} position={[-12.5, 17.5, 5]} scale={1.7}>
        <meshStandardMaterial color={palette.bark} roughness={0.95} />
      </mesh>
      <mesh geometry={vine} position={[13.5, 19, 4.5]} scale={1.4}>
        <meshStandardMaterial color={palette.bark} roughness={0.95} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Local lights                                                        */
/* ------------------------------------------------------------------ */

/**
 * The two bioluminescent sources plus their halo sprites. They drift with
 * scroll and pulse gently, so the light falling on the vegetation changes as
 * the visitor moves down the page instead of the scene sitting static.
 */
function GlowLights({
  isLight,
  driver,
  reduced,
}: {
  isLight: boolean;
  driver: RefObject<AlienDriver>;
  reduced: boolean;
}) {
  const palette = backdropPalette(isLight);
  const glowTex = useMemo(() => getGlowTexture(), []);
  const group = useRef<THREE.Group>(null);
  const cool = useRef<THREE.PointLight>(null);
  const warm = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const scroll = driver.current?.scroll ?? 0;
    if (group.current) {
      group.current.position.x = reduced ? 0 : Math.sin(scroll * Math.PI) * 4.5;
      group.current.position.z = reduced ? 0 : Math.cos(scroll * Math.PI) * 7;
    }
    if (cool.current) {
      cool.current.intensity = (isLight ? 4 : 22) * (0.88 + 0.12 * Math.sin(t * 0.55));
    }
    if (warm.current) {
      warm.current.intensity = (isLight ? 2 : 10) * (0.86 + 0.14 * Math.sin(t * 0.37 + 2));
    }
  });

  return (
    <group ref={group}>
      <pointLight
        ref={cool}
        position={[-15, 6, -16]}
        color={palette.glow}
        intensity={isLight ? 4 : 22}
        distance={46}
        decay={2}
      />
      <pointLight
        ref={warm}
        position={[16, 9, -30]}
        color={palette.glowWarm}
        intensity={isLight ? 2 : 10}
        distance={40}
        decay={2}
      />
      <sprite position={[-15, 5.4, -16]} scale={[9, 9, 1]}>
        <spriteMaterial
          map={glowTex}
          color={palette.glow}
          transparent
          opacity={isLight ? 0.12 : 0.36}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </sprite>
      <sprite position={[16, 8, -30]} scale={[7, 7, 1]}>
        <spriteMaterial
          map={glowTex}
          color={palette.glowWarm}
          transparent
          opacity={isLight ? 0.08 : 0.2}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </sprite>
    </group>
  );
}

/**
 * Gentle atmospheric drift tied to scroll. The haze thickens and warms as the
 * visitor descends, so later sections read as a different part of the same
 * valley rather than a repeated backdrop.
 */
function AtmosphereDrift({
  driver,
  isLight,
  reduced,
}: {
  driver: RefObject<AlienDriver>;
  isLight: boolean;
  reduced: boolean;
}) {
  const palette = backdropPalette(isLight);
  const scratch = useRef(new THREE.Color());
  const targets = useMemo(
    () => ({
      base: palette.fogDensity,
      range: palette.fogDensity * 0.34,
      near: new THREE.Color(palette.fog),
      far: new THREE.Color(isLight ? "#f3eddc" : "#0d221e"),
    }),
    [palette, isLight],
  );

  useFrame((state) => {
    const fog = state.scene.fog;
    if (!(fog instanceof THREE.FogExp2)) return;
    const scroll = driver.current?.scroll ?? 0;
    const density = targets.base + targets.range * scroll;
    fog.density += (density - fog.density) * (reduced ? 1 : 0.06);
    scratch.current.copy(targets.near).lerp(targets.far, scroll * 0.75);
    fog.color.lerp(scratch.current, reduced ? 1 : 0.06);
  });

  return null;
}

/**
 * Scene lights plus the per-section colour grade. As the visitor moves from the
 * hero to the footer the key light shifts from cool canopy light to warm
 * late-afternoon and the fill drops. The change is slow and continuous, so each
 * section reads as its own place in the same valley without a hard switch.
 */
function GradedLights({
  driver,
  isLight,
  reduced,
}: {
  driver: RefObject<AlienDriver>;
  isLight: boolean;
  reduced: boolean;
}) {
  const palette = backdropPalette(isLight);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const scratch = useRef(new THREE.Color());
  const stops = useMemo(
    () => ({
      top: new THREE.Color(isLight ? "#fff2d6" : "#d3efe8"),
      mid: new THREE.Color(isLight ? "#ffd9a8" : "#9ff0e4"),
      low: new THREE.Color(isLight ? "#efb385" : "#8fe6d2"),
      fill: new THREE.Color(isLight ? "#fff6e6" : "#a9e0da"),
      ambientBase: isLight ? 0.55 : 0.42,
    }),
    [isLight],
  );

  useFrame(() => {
    const d = driver.current;
    if (!d) return;
    const k = reduced ? 1 : 0.05;
    const s = d.scroll;
    // Ease across three zones so the grade never jumps mid-page.
    if (s < 0.5) scratch.current.copy(stops.top).lerp(stops.mid, s / 0.5);
    else scratch.current.copy(stops.mid).lerp(stops.low, (s - 0.5) / 0.5);

    const key = keyRef.current;
    if (key) {
      key.color.lerp(scratch.current, k);
      const target = palette.keyIntensity * (1.05 - s * 0.35);
      key.intensity += (target - key.intensity) * k;
    }
    const ambient = ambientRef.current;
    if (ambient) {
      ambient.color.lerp(stops.fill, k * 0.6);
      const target = stops.ambientBase * (1 - s * 0.18);
      ambient.intensity += (target - ambient.intensity) * k;
    }
    const hemi = hemiRef.current;
    if (hemi) {
      const target = palette.hemiIntensity * (1 - s * 0.24);
      hemi.intensity += (target - hemi.intensity) * k;
    }
  });

  return (
    <>
      <ambientLight
        ref={ambientRef}
        color={palette.ambient}
        intensity={isLight ? 0.55 : 0.42}
      />
      <hemisphereLight
        ref={hemiRef}
        color={palette.hemiSky}
        groundColor={palette.hemiGround}
        intensity={palette.hemiIntensity}
      />
      <directionalLight
        ref={keyRef}
        color={palette.key}
        intensity={palette.keyIntensity}
        position={isLight ? [34, 30, 10] : [-26, 40, 20]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Camera                                                              */
/* ------------------------------------------------------------------ */

function CameraRig({ driver, reduced }: { driver: RefObject<AlienDriver>; reduced: boolean }) {
  const look = useMemo(() => new THREE.Vector3(0, 6.5, -36), []);

  useFrame((state, delta) => {
    const d = driver.current;
    if (!d) return;
    const camera = state.camera;
    const k = reduced ? 1 : 1 - Math.pow(0.0002, Math.min(delta, 0.05));
    const tx = Math.sin(d.scroll * Math.PI * 0.85) * 2.4 + d.px * 1.3;
    const ty = 7.4 - d.scroll * 2.1 - d.py * 0.7;
    const tz = 24 + Math.sin(d.scroll * Math.PI) * 1.1;
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    camera.lookAt(look);
  });

  return null;
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export function AlienWorld({
  isLight,
  quality,
  reduced,
}: {
  isLight: boolean;
  quality: "high" | "low";
  reduced: boolean;
}) {
  const palette = backdropPalette(isLight);
  const driver = useRef<AlienDriver>({ scroll: 0, px: 0, py: 0 });

  // The driver lives in DOM events; attaching here keeps the canvas host lean.
  useEffect(() => {
    const current = driver.current;
    if (!current) return;
    const sync = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      current.scroll = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    };
    const onPointer = (event: PointerEvent) => {
      current.px = (event.clientX / window.innerWidth) * 2 - 1;
      current.py = (event.clientY / window.innerHeight) * 2 - 1;
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync, { passive: true });
    if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [reduced]);

  return (
    <>
      {isLight ? (
        <DawnSky top="#c3d5c6" bottom="#f2f0dd" glow={palette.glowWarm} />
      ) : (
        <GalaxySky quality={quality} reduced={reduced} />
      )}

      {/* Scene lights, graded by scroll so later sections warm up. */}
      <GradedLights driver={driver} isLight={isLight} reduced={reduced} />

      {/* Local bioluminescent light spill, drifting with scroll. */}
      <GlowLights isLight={isLight} driver={driver} reduced={reduced} />

      <Ridges isLight={isLight} quality={quality} />
      <Ground isLight={isLight} quality={quality} />
      <HorizonMist isLight={isLight} quality={quality} />
      <Trees isLight={isLight} quality={quality} />
      <Understory isLight={isLight} quality={quality} />
      <FloatingRocks isLight={isLight} quality={quality} />
      <LightShafts isLight={isLight} />
      <Foreground isLight={isLight} />

      <ParticleField
        spec={{
          count: quality === "high" ? 150 : 70,
          colorA: palette.glow,
          colorB: palette.glowWarm,
          size: 1.7,
          opacity: 0.55 * palette.glowIntensity,
          spreadX: 76,
          yMin: 0.5,
          yMax: 15,
          zMin: -58,
          zMax: -2,
          drift: 0.18,
          seed: 2.3,
        }}
      />
      <ParticleField
        spec={{
          count: quality === "high" ? 240 : 110,
          colorA: isLight ? "#f7fff4" : "#bfeee4",
          colorB: isLight ? "#e8f5dc" : "#8fd8c8",
          size: 1.15,
          opacity: 0.5 * (isLight ? 1 : palette.glowIntensity),
          spreadX: 70,
          yMin: 2,
          yMax: 30,
          zMin: -110,
          zMax: 12,
          drift: 0.06,
          seed: 61.7,
        }}
      />

      {/* Canopy glow pods: larger, softer halos that read as bioluminescent
          clusters among the fronds rather than as airborne dust. */}
      <ParticleField
        spec={{
          count: quality === "high" ? 34 : 16,
          colorA: palette.glow,
          colorB: palette.glowWarm,
          size: 5.6,
          opacity: (isLight ? 0.12 : 0.3) * palette.glowIntensity,
          spreadX: 74,
          yMin: 2.5,
          yMax: 13,
          zMin: -66,
          zMax: -8,
          drift: 0,
          seed: 88.1,
        }}
      />

      <CameraRig driver={driver} reduced={reduced} />
      <AtmosphereDrift driver={driver} isLight={isLight} reduced={reduced} />
    </>
  );
}