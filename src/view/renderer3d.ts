import * as THREE from 'three';
import { PALETTE } from '../sim/config';
import type { MatchEngineState } from '../sim/engine';
import type { SkaterState, GameEvent, Vec2 } from '../sim/types';
import { drawHud } from './hud3d';

const HALF_W = 15; // arenaWidth 30 / 2
const HALF_L = 25; // arenaHeight 50 / 2
const ZONE_R = 6;

// Sim (x, y) maps to 3D (x, z); up is +y. Team 0 attacks +y => +z.
function to3d(p: Vec2, y = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x, y, p.y);
}

function makeToonGradient(): THREE.DataTexture {
  const colors = new Uint8Array([80, 80, 80, 255, 160, 160, 160, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

interface SkaterMesh {
  group: THREE.Group;
  body: THREE.MeshToonMaterial;
  helmet: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class Renderer3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hudCtx: CanvasRenderingContext2D;
  private gradient: THREE.DataTexture;

  private skaterMeshes: SkaterMesh[] = [];
  private ballMesh!: THREE.Mesh;
  private ballGlow!: THREE.Mesh;
  private particles: Particle[] = [];
  private particleGeo!: THREE.SphereGeometry;

  private camPos = new THREE.Vector3(0, 4.2, -HALF_L - 5.5);
  private camLook = new THREE.Vector3(0, 1.2, -HALF_L + 5);
  private shakeTime = 0;
  private shakeMag = 0;
  private time = 0;

  constructor(webgl: HTMLCanvasElement, hud: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas: webgl, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.sky);
    this.scene.fog = new THREE.Fog(PALETTE.sky, 60, 160);

    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 400);
    this.camera.position.copy(this.camPos);

    const ctx = hud.getContext('2d');
    if (!ctx) throw new Error('HUD canvas 2d context unavailable');
    this.hudCtx = ctx;

    this.gradient = makeToonGradient();
    this.particleGeo = new THREE.SphereGeometry(0.12, 6, 6);

    this.buildLights();
    this.buildArena();
    this.buildSkyline();
    this.buildStands();
  }

  private toon(color: string): THREE.MeshToonMaterial {
    return new THREE.MeshToonMaterial({ color, gradientMap: this.gradient });
  }

  private neon(color: string, energy = 1): THREE.MeshBasicMaterial {
    const m = new THREE.MeshBasicMaterial({ color });
    m.color.multiplyScalar(energy);
    return m;
  }

  private buildLights(): void {
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(20, 40, 10);
    this.scene.add(sun);
    const hemi = new THREE.HemisphereLight(0x9fd4ff, 0x2a2a33, 0.5);
    this.scene.add(hemi);
  }

  private buildArena(): void {
    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_W * 2, HALF_L * 2, 1, 1),
      new THREE.MeshStandardMaterial({ color: PALETTE.floor, metalness: 0.4, roughness: 0.6 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // Outer neon border
    const borderMat = this.neon(PALETTE.riotPink, 1.4);
    const mkBorder = (w: number, d: number, x: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), borderMat);
      b.position.set(x, 0.02, z);
      this.scene.add(b);
    };
    mkBorder(HALF_W * 2, 0.3, 0, HALF_L);
    mkBorder(HALF_W * 2, 0.3, 0, -HALF_L);
    mkBorder(0.3, HALF_L * 2, HALF_W, 0);
    mkBorder(0.3, HALF_L * 2, -HALF_W, 0);

    // Lane lines (lime)
    const laneMat = this.neon(PALETTE.blitzLime, 1.2);
    for (let i = -2; i <= 2; i++) {
      const lane = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.015, HALF_L * 2 - 4), laneMat);
      lane.position.set(i * 5, 0.018, 0);
      this.scene.add(lane);
    }

    // Centre line + circle (chalk)
    const chalkMat = this.neon(PALETTE.chalk, 1.1);
    const centre = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, HALF_L * 2), chalkMat);
    centre.position.set(0, 0.015, 0);
    this.scene.add(centre);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.12, 8, 40), chalkMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.015, 0);
    this.scene.add(ring);

    // Zones
    const zones: Array<[number, string]> = [
      [HALF_L - ZONE_R, PALETTE.riotPink],
      [-(HALF_L - ZONE_R), PALETTE.blitzLime],
    ];
    for (const [z, color] of zones) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(ZONE_R, ZONE_R, 0.005, 40),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 })
      );
      disc.position.set(0, 0.01, z);
      this.scene.add(disc);
      const zr = new THREE.Mesh(new THREE.TorusGeometry(ZONE_R - 0.1, 0.12, 8, 48), this.neon(color, 1.3));
      zr.rotation.x = -Math.PI / 2;
      zr.position.set(0, 0.015, z);
      this.scene.add(zr);
    }

    // Walls + neon stripe
    const wallMat = new THREE.MeshStandardMaterial({ color: '#0A0A12', metalness: 0.8, roughness: 0.3 });
    const stripeMat = this.neon(PALETTE.riotPink, 1.6);
    const wallH = 1.2;
    const t = 0.3;
    const segs: Array<[number, number, number, number, number]> = [
      [0, HALF_L + t / 2, HALF_W * 2, t, 0],
      [0, -HALF_L - t / 2, HALF_W * 2, t, 0],
      [HALF_W + t / 2, 0, t, HALF_L * 2, 0],
      [-HALF_W - t / 2, 0, t, HALF_L * 2, 0],
    ];
    for (const [x, z, w, d] of segs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
      wall.position.set(x, wallH / 2, z);
      this.scene.add(wall);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), stripeMat);
      stripe.position.set(x, wallH + 0.05, z);
      this.scene.add(stripe);
    }
  }

  private buildSkyline(): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#10141f' });
    const rng = mulberry(7);
    for (let i = 0; i < 40; i++) {
      const w = 4 + rng() * 8;
      const h = 8 + rng() * 30;
      const x = -120 + i * 6 + rng() * 3;
      const z = -HALF_L - 40 - rng() * 30;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
      b.position.set(x, h / 2, z);
      this.scene.add(b);
    }
    // side skyline
    for (let i = 0; i < 20; i++) {
      const w = 4 + rng() * 8;
      const h = 6 + rng() * 20;
      const z = -60 + i * 7;
      const x = HALF_W + 30 + rng() * 20;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
      b.position.set(x, h / 2, z);
      this.scene.add(b);
      const b2 = b.clone();
      b2.position.x = -x;
      this.scene.add(b2);
    }
  }

  private buildStands(): void {
    const mat = new THREE.MeshStandardMaterial({ color: '#14141c', roughness: 0.9 });
    const crowdMat = new THREE.MeshBasicMaterial({ color: '#1c1c26' });
    for (const side of [-1, 1]) {
      for (let row = 0; row < 4; row++) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(3, 1 + row * 0.8, HALF_L * 2), mat);
        stand.position.set(side * (HALF_W + 4 + row * 3), (1 + row * 0.8) / 2, 0);
        this.scene.add(stand);
        // crowd dots
        for (let i = 0; i < 30; i++) {
          const dot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), crowdMat);
          dot.position.set(
            side * (HALF_W + 4 + row * 3),
            1 + row * 0.8 + 0.4,
            -HALF_L + (i / 30) * HALF_L * 2
          );
          this.scene.add(dot);
        }
      }
    }
  }

  buildSkaters(count: number): void {
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const bodyMat = this.toon(PALETTE.riotPink);
      const darkMat = this.toon(PALETTE.ink);
      const skinMat = this.toon('#F4D7B0');
      const wheelMat = this.toon(PALETTE.ball);

      const pelvis = mesh(new THREE.BoxGeometry(0.5, 0.3, 0.3), bodyMat, 0, 0.9, 0);
      const torso = mesh(new THREE.BoxGeometry(0.6, 0.5, 0.35), bodyMat, 0, 1.2, 0);
      const head = mesh(new THREE.SphereGeometry(0.18, 12, 12), skinMat, 0, 1.62, 0);
      const helmet = mesh(new THREE.SphereGeometry(0.2, 12, 12), bodyMat, 0, 1.7, 0);
      group.add(pelvis, torso, head, helmet);

      const mkLeg = (sx: number) => {
        const g = new THREE.Group();
        g.position.set(sx * 0.15, 0.75, 0);
        g.add(mesh(new THREE.BoxGeometry(0.15, 0.35, 0.15), darkMat, 0, -0.17, 0));
        g.add(mesh(new THREE.BoxGeometry(0.12, 0.35, 0.12), darkMat, 0, -0.5, 0));
        const skate = mesh(new THREE.BoxGeometry(0.15, 0.08, 0.3), darkMat, 0, -0.7, 0.05);
        g.add(skate);
        for (let w = 0; w < 4; w++) {
          g.add(mesh(new THREE.SphereGeometry(0.04, 6, 6), wheelMat, 0, -0.76, -0.1 + w * 0.066));
        }
        return g;
      };
      const leftLeg = mkLeg(-1);
      const rightLeg = mkLeg(1);
      group.add(leftLeg, rightLeg);

      const mkArm = (sx: number) => {
        const g = new THREE.Group();
        g.position.set(sx * 0.38, 1.4, 0);
        g.add(mesh(new THREE.BoxGeometry(0.12, 0.4, 0.12), skinMat, 0, -0.2, 0));
        return g;
      };
      const leftArm = mkArm(-1);
      const rightArm = mkArm(1);
      group.add(leftArm, rightArm);

      this.scene.add(group);
      this.skaterMeshes.push({ group, body: bodyMat, helmet, leftLeg, rightLeg, leftArm, rightArm });
    }
  }

  buildBall(): void {
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 16), this.toon(PALETTE.ball));
    this.scene.add(this.ballMesh);
    this.ballGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 16, 16),
      new THREE.MeshBasicMaterial({ color: PALETTE.ball, transparent: true, opacity: 0.25 })
    );
    this.scene.add(this.ballGlow);
  }

  setTeamColors(skaters: SkaterState[]): void {
    skaters.forEach((s, i) => {
      const m = this.skaterMeshes[i];
      if (!m) return;
      const color = s.team === 0 ? PALETTE.riotPink : PALETTE.blitzLime;
      m.body.color.set(color);
      (m.helmet.material as THREE.MeshToonMaterial).color.set(color);
    });
  }

  spawnParticles(pos: Vec2, color: string, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat.clone());
      mesh.position.copy(to3d(pos, 1));
      const vel = new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6 + 2, (Math.random() - 0.5) * 8);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 1, maxLife: 1 });
    }
  }

  shake(mag: number, time: number): void {
    this.shakeMag = mag;
    this.shakeTime = time;
  }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(
    state: MatchEngineState,
    _events: GameEvent[],
    dt: number,
    gamePhase: 'start' | 'playing' | 'paused' | 'ended' = 'playing'
  ): void {
    this.time += dt;

    // Skaters
    state.skaters.forEach((s, i) => {
      const m = this.skaterMeshes[i];
      if (!m) return;
      m.group.position.set(s.pos.x, 0, s.pos.y);
      m.group.rotation.y = -s.heading;
      const speed = Math.hypot(s.vel.x, s.vel.y);
      const swing = Math.sin(this.time * 10) * Math.min(speed / 8, 1) * 0.5;
      m.leftLeg.rotation.x = swing;
      m.rightLeg.rotation.x = -swing;
      m.leftArm.rotation.x = -swing * 0.6;
      m.rightArm.rotation.x = swing * 0.6;
      m.group.position.y = s.stunned > 0 ? -0.3 : Math.abs(Math.sin(this.time * 10)) * 0.05 * Math.min(speed / 8, 1);
    });

    const bp = state.ball.pos;
    const by = state.ball.carrier === null ? 0.3 : 1.0;
    this.ballMesh.position.set(bp.x, by, bp.y);
    this.ballGlow.position.copy(this.ballMesh.position);
    const pulse = 1 + Math.sin(this.time * 6) * 0.15;
    this.ballGlow.scale.setScalar(pulse);

    const human = state.skaters.find(s => s.isHuman);
    if (human) {
      const wanted = new THREE.Vector3(human.pos.x, 4.2, human.pos.y - 5.5);
      this.camPos.lerp(wanted, 1 - Math.exp(-10 * dt));
      this.camLook.lerp(new THREE.Vector3(human.pos.x, 1.2, human.pos.y + 5), 1 - Math.exp(-10 * dt));
    }
    let ox = 0, oy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      ox = (Math.random() - 0.5) * this.shakeMag * 0.1;
      oy = (Math.random() - 0.5) * this.shakeMag * 0.1;
    }
    this.camera.position.set(this.camPos.x + ox, this.camPos.y + oy, this.camPos.z);
    this.camera.lookAt(this.camLook);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life -= dt;
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(p.life / p.maxLife, 0);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
    drawHud(this.hudCtx, this.hudCtx.canvas, state, this.time, gamePhase);
  }
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
