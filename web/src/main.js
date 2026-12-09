// 러스트 브레인 교실 3D — 바퀴 로봇 · 관절 · 서로 연동하는 행동
// 무엇을 느끼고 어떻게 행동할지는 모두 러스트 뇌(window.Brain)가 정하고, 이 파일은 그리기만 한다.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const STYLE_COLORS = ["#E2577F", "#F0A92A", "#3C8FDB", "#8C6BC8", "#4FAE87", "#5A6577"];
const BODY_COLORS = ["#F2A6B9", "#FFC861", "#8EC3F0", "#B9A3E6", "#9ED8B9", "#A9B4C6"];

// ------------------------------------------------------------------ 렌더러·장면
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
camera.position.set(0, 7.2, 10.8);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.6, 0.4);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 2.2;
controls.maxDistance = 26;

const hemi = new THREE.HemisphereLight(0xfff4e2, 0x9c8a74, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
sun.position.set(6, 12, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 4;
scene.add(sun);

// ------------------------------------------------------------------ 재료·도우미
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });
const mat = {
  metal: M("#C9CFD8", { metalness: 0.75, roughness: 0.28 }),
  dark: M("#2A303C", { roughness: 0.6 }),
  tire: M("#22262E", { roughness: 0.9 }),
  joint: M("#8F99A8", { metalness: 0.8, roughness: 0.25 }),
  headShell: M("#EEF1F5", { roughness: 0.35, metalness: 0.1 }),
  glass: M("#0E1522", { roughness: 0.12, metalness: 0.3 }),
  gold: M("#E0A526", { metalness: 0.85, roughness: 0.25 }),
  navy: M("#1F2A44", { roughness: 0.5 }),
  white: M("#FFFFFF", { roughness: 0.6 }),
};
function shadowed(o) { o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }
function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; }
function canvasTex(w, h, draw) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function angleDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

// ------------------------------------------------------------------ 얼굴(LED 화면)
function faceType(e) {
  if ([0, 4, 5, 6, 7, 20, 1].includes(e)) return "happy";
  if ([2, 3].includes(e)) return "love";
  if (e === 8) return "wink";
  if ([9, 19].includes(e)) return "curious";
  if (e === 10) return "focus";
  if (e === 11) return "calm";
  if ([12, 13].includes(e)) return "sleepy";
  if (e === 14) return "blank";
  if (e === 15) return "hungry";
  if (e === 16) return "shy";
  if ([17, 18].includes(e)) return "surprise";
  if (e === 21) return "comfort";
  if ([22, 23].includes(e)) return "sad";
  if (e === 27) return "wary";
  if (e === 29) return "tired";
  return "cross";
}
function glowColor(hex) {
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * 1.1 + 0.15), 0.66); return "#" + c.getHexString();
}
function drawFace(g, W, H, type, color, blink) {
  g.clearRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#162033"); bg.addColorStop(1, "#0B111C");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 화면 줄무늬
  g.fillStyle = "rgba(255,255,255,0.025)"; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
  const s = W / 128, cx = W / 2, cy = H / 2 - 4 * s, ex = 26 * s, ey = cy - 4 * s, er = 9 * s;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 6 * s; g.lineCap = "round"; g.lineJoin = "round";
  g.shadowColor = color; g.shadowBlur = 14 * s;
  const eye = (dx, k) => {
    const x = cx + dx; g.beginPath();
    if (blink && !["sleepy", "tired", "calm", "focus"].includes(type) && k !== "heart") { g.moveTo(x - er, ey); g.lineTo(x + er, ey); g.stroke(); return; }
    if (k === "dot") { g.ellipse(x, ey, er * 0.85, er * 1.1, 0, 0, 7); g.fill(); }
    else if (k === "arc") { g.arc(x, ey + 5 * s, er * 1.15, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    else if (k === "line") { g.moveTo(x - er, ey); g.lineTo(x + er, ey); g.stroke(); }
    else if (k === "big") { g.arc(x, ey, er * 1.35, 0, 7); g.stroke(); g.beginPath(); g.arc(x, ey, er * 0.5, 0, 7); g.fill(); }
    else if (k === "down") { g.arc(x, ey - 3 * s, er * 1.1, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
    else if (k === "x") { g.moveTo(x - er, ey - er); g.lineTo(x + er, ey + er); g.moveTo(x + er, ey - er); g.lineTo(x - er, ey + er); g.stroke(); }
    else if (k === "heart") { const r = er * 1.2; g.moveTo(x, ey + r * 0.9); g.bezierCurveTo(x - r * 1.8, ey - r * 0.3, x - r * 0.6, ey - r * 1.5, x, ey - r * 0.4); g.bezierCurveTo(x + r * 0.6, ey - r * 1.5, x + r * 1.8, ey - r * 0.3, x, ey + r * 0.9); g.fill(); }
  };
  const mouth = (k) => {
    const my = cy + 22 * s; g.beginPath();
    if (k === "smile") { g.arc(cx, my - 12 * s, 16 * s, Math.PI * 0.18, Math.PI * 0.82); g.stroke(); }
    else if (k === "small") { g.arc(cx, my - 7 * s, 9 * s, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); }
    else if (k === "flat") { g.moveTo(cx - 12 * s, my); g.lineTo(cx + 12 * s, my); g.stroke(); }
    else if (k === "frown") { g.arc(cx, my + 12 * s, 13 * s, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
    else if (k === "o") { g.ellipse(cx, my, 7 * s, 8 * s, 0, 0, 7); g.stroke(); }
    else if (k === "open") { g.arc(cx, my - 3 * s, 12 * s, 0, Math.PI); g.closePath(); g.fill(); }
    else if (k === "wavy") { g.moveTo(cx - 14 * s, my); for (let i = 0; i <= 4; i++) g.lineTo(cx - 14 * s + i * 7 * s, my + (i % 2 ? -4 : 4) * s); g.stroke(); }
  };
  const brows = (tilt) => { g.beginPath();
    g.moveTo(cx - ex - 11 * s, ey - 17 * s + tilt * s); g.lineTo(cx - ex + 11 * s, ey - 17 * s - tilt * s);
    g.moveTo(cx + ex + 11 * s, ey - 17 * s + tilt * s); g.lineTo(cx + ex - 11 * s, ey - 17 * s - tilt * s); g.stroke(); };
  const blush = () => { g.shadowBlur = 0; g.fillStyle = "rgba(255,110,150,.55)";
    g.beginPath(); g.ellipse(cx - 40 * s, cy + 10 * s, 9 * s, 5 * s, 0, 0, 7); g.ellipse(cx + 40 * s, cy + 10 * s, 9 * s, 5 * s, 0, 0, 7); g.fill(); g.fillStyle = color; g.shadowBlur = 14 * s; };
  switch (type) {
    case "happy": eye(-ex, "arc"); eye(ex, "arc"); mouth("smile"); break;
    case "love": eye(-ex, "heart"); eye(ex, "heart"); mouth("smile"); blush(); break;
    case "wink": eye(-ex, "dot"); eye(ex, "arc"); mouth("smile"); break;
    case "curious": eye(-ex, "dot"); eye(ex, "big"); mouth("small"); brows(-2); break;
    case "focus": eye(-ex, "line"); eye(ex, "line"); brows(-3); mouth("flat"); break;
    case "calm": eye(-ex, "down"); eye(ex, "down"); mouth("small"); break;
    case "sleepy": eye(-ex, "line"); eye(ex, "line"); mouth("o"); break;
    case "blank": eye(-ex, "dot"); eye(ex, "dot"); mouth("flat"); break;
    case "hungry": eye(-ex, "arc"); eye(ex, "arc"); mouth("open"); break;
    case "shy": eye(-ex, "down"); eye(ex, "down"); mouth("small"); blush(); break;
    case "surprise": eye(-ex, "big"); eye(ex, "big"); mouth("o"); break;
    case "comfort": eye(-ex, "down"); eye(ex, "down"); mouth("smile"); blush(); break;
    case "sad": eye(-ex, "dot"); eye(ex, "dot"); brows(5); mouth("frown"); break;
    case "wary": eye(-ex, "line"); eye(ex, "dot"); brows(-5); mouth("wavy"); break;
    case "tired": eye(-ex, "x"); eye(ex, "x"); mouth("wavy"); break;
    default: eye(-ex, "dot"); eye(ex, "dot"); brows(-6); mouth("frown");
  }
}

// ------------------------------------------------------------------ 공유 모양
const G = {
  chassis: new RoundedBoxGeometry(0.5, 0.2, 0.56, 4, 0.06),
  fender: new RoundedBoxGeometry(0.06, 0.08, 0.42, 2, 0.02),
  body: new RoundedBoxGeometry(0.56, 0.52, 0.42, 5, 0.1),
  head: new RoundedBoxGeometry(0.74, 0.58, 0.56, 6, 0.14),
  screen: new RoundedBoxGeometry(0.6, 0.44, 0.04, 4, 0.06),
  face: new THREE.PlaneGeometry(0.56, 0.4),
  tire: new THREE.TorusGeometry(0.13, 0.05, 14, 32),
  rim: new THREE.CylinderGeometry(0.11, 0.11, 0.06, 24),
  spoke: new THREE.BoxGeometry(0.03, 0.2, 0.035),
  hub: new THREE.CylinderGeometry(0.035, 0.035, 0.09, 12),
  caster: new THREE.SphereGeometry(0.055, 16, 12),
  joint: new THREE.SphereGeometry(0.075, 18, 14),
  jointS: new THREE.SphereGeometry(0.058, 16, 12),
  upper: new THREE.CylinderGeometry(0.055, 0.05, 0.24, 14),
  fore: new THREE.CylinderGeometry(0.05, 0.045, 0.22, 14),
  palm: new RoundedBoxGeometry(0.11, 0.06, 0.09, 3, 0.02),
  finger: new RoundedBoxGeometry(0.025, 0.09, 0.05, 2, 0.01),
  neck: new THREE.CylinderGeometry(0.06, 0.08, 0.1, 14),
  antenna: new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8),
  tip: new THREE.SphereGeometry(0.045, 16, 12),
  ear: new THREE.CylinderGeometry(0.08, 0.08, 0.05, 20),
  led: new RoundedBoxGeometry(0.2, 0.12, 0.02, 3, 0.02),
};

// ------------------------------------------------------------------ 바퀴 로봇
class Robot {
  constructor({ name, style, president = false }) {
    this.name = name; this.style = style; this.president = president;
    const root = new THREE.Group(); this.root = root;
    const scale = president ? 1.38 : 1; root.scale.setScalar(scale);
    const bodyMat = president ? mat.navy : M(BODY_COLORS[style], { roughness: 0.42 });
    const accent = new THREE.MeshStandardMaterial({ color: STYLE_COLORS[style], emissive: STYLE_COLORS[style], emissiveIntensity: 0.9 });
    this.accentMat = accent;
    // 바퀴 받침
    const base = new THREE.Group(); root.add(base); this.base = base;
    base.add(mesh(G.chassis, mat.dark, 0, 0.2, 0));
    this.wheels = [];
    for (const side of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(side * 0.34, 0.18, 0.02); base.add(w);
      base.add(mesh(G.fender, mat.metal, side * 0.27, 0.26, 0.02));
      const spin = new THREE.Group(); w.add(spin);
      const tire = mesh(G.tire, mat.tire); tire.rotation.y = Math.PI / 2; spin.add(tire);
      const rim = mesh(G.rim, president ? mat.gold : M(STYLE_COLORS[style], { metalness: 0.4, roughness: 0.35 })); rim.rotation.z = Math.PI / 2; spin.add(rim);
      for (let k = 0; k < 3; k++) { const sp = mesh(G.spoke, mat.metal); sp.position.x = side * 0.035; sp.rotation.x = (k * Math.PI) / 3; spin.add(sp); }
      const hub = mesh(G.hub, mat.metal); hub.rotation.z = Math.PI / 2; spin.add(hub);
      this.wheels.push({ spin, side });
    }
    base.add(mesh(G.caster, mat.metal, 0, 0.055, 0.2)); base.add(mesh(G.caster, mat.metal, 0, 0.055, -0.2));
    // 몸통(살짝 기울고 튀어 오른다)
    const torso = new THREE.Group(); torso.position.y = 0.3; base.add(torso); this.torso = torso;
    torso.add(mesh(G.body, bodyMat, 0, 0.27, 0));
    const led = new THREE.MeshStandardMaterial({ color: "#222", emissive: "#55FFAA", emissiveIntensity: 1.2, roughness: 0.3 });
    this.ledMat = led;
    torso.add(mesh(G.led, led, 0, 0.3, 0.215));
    if (president) {
      const sash = mesh(new THREE.BoxGeometry(0.1, 0.66, 0.44), mat.gold, 0, 0.27, 0); sash.rotation.z = 0.7; sash.scale.set(1, 1, 1.02); torso.add(sash);
      const star = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 5), mat.gold, -0.15, 0.4, 0.225); star.rotation.x = Math.PI / 2; torso.add(star);
      const tie = mesh(new THREE.ConeGeometry(0.05, 0.12, 4), M("#C0392B"), 0, 0.47, 0.215); tie.rotation.x = Math.PI; torso.add(tie);
    }
    // 목·머리
    const neck = new THREE.Group(); neck.position.y = 0.55; torso.add(neck); this.neck = neck;
    neck.add(mesh(G.neck, mat.joint, 0, 0.04, 0));
    const head = new THREE.Group(); head.position.y = 0.36; neck.add(head); this.head = head;
    head.add(mesh(G.head, mat.headShell));
    head.add(mesh(G.screen, mat.glass, 0, -0.01, 0.272));
    const fcv = document.createElement("canvas"); fcv.width = 256; fcv.height = 184;
    this.faceCanvas = fcv; this.faceTex = new THREE.CanvasTexture(fcv); this.faceTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshBasicMaterial({ map: this.faceTex, toneMapped: false });
    this.faceMesh = mesh(G.face, faceMat, 0, -0.01, 0.295); head.add(this.faceMesh);
    for (const side of [-1, 1]) { const ear = mesh(G.ear, accent, side * 0.39, 0.02, 0); ear.rotation.z = Math.PI / 2; head.add(ear); }
    const ant = new THREE.Group(); ant.position.set(0, 0.29, 0); head.add(ant); this.antenna = ant;
    ant.add(mesh(G.antenna, mat.metal, 0, 0.11, 0)); this.tip = mesh(G.tip, accent, 0, 0.24, 0); ant.add(this.tip);
    // 팔: 어깨 → 위팔 → 팔꿈치 → 아래팔 → 손목 → 집게
    this.arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(side * 0.33, 0.44, 0); torso.add(sh);
      sh.add(mesh(G.joint, mat.joint));
      const up = mesh(G.upper, bodyMat, 0, -0.14, 0); sh.add(up);
      const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
      el.add(mesh(G.jointS, mat.joint));
      el.add(mesh(G.fore, mat.metal, 0, -0.12, 0));
      const wr = new THREE.Group(); wr.position.y = -0.25; el.add(wr);
      wr.add(mesh(G.palm, mat.dark, 0, -0.02, 0));
      const f1 = mesh(G.finger, accent, -0.035, -0.08, 0), f2 = mesh(G.finger, accent, 0.035, -0.08, 0);
      wr.add(f1); wr.add(f2);
      this.arms.push({ side, sh, el, wr, f1, f2 });
    }
    shadowed(root);
    this.faceMesh.castShadow = false;
    // 이름표
    this.label = makeLabel(name, president ? "대통령" : "");
    this.label.position.y = president ? 1.92 : 1.86; root.add(this.label);
    // 상태
    this.pos = new THREE.Vector2(0, 0); this.heading = 0; this.target = null; this.speed = 1.2;
    this.action = "idle"; this.actionT = 0; this.partner = null; this.lookAt = null;
    this.emotion = 11; this.stateName = ""; this.color = "#7FE3B5"; this.blinkT = Math.random() * 4;
    this.pose = poseZero(); this.wheelAngle = [0, 0]; this.hop = 0; this.lastFace = "";
    this.setEmotion(11, "평온", "#7FE3B5");
  }
  setEmotion(e, name, color) {
    this.emotion = e; this.stateName = name; this.color = glowColor(color);
    this.ledMat.emissive.set(this.color); this.redrawFace(false, true);
    updateLabel(this.label, this.name, name);
  }
  redrawFace(blink, force) {
    const key = this.emotion + "|" + blink + "|" + this.color;
    if (!force && key === this.lastFace) return; this.lastFace = key;
    drawFace(this.faceCanvas.getContext("2d"), 256, 184, faceType(this.emotion), this.color, blink);
    this.faceTex.needsUpdate = true;
  }
  place(x, z, h) { this.pos.set(x, z); this.heading = h || 0; this.sync(); }
  goTo(x, z, then) { this.target = new THREE.Vector2(x, z); this.onArrive = then || null; }
  sync() {
    const u = stages[stageKey].userData; const onStage = this.pos.distanceTo(u.center) < 1.0;
    this.y = lerp(this.y || 0, onStage ? u.presidentY : 0, 0.25);
    this.root.position.set(this.pos.x, this.y, this.pos.y); this.root.rotation.y = this.heading;
  }
  update(dt, t) {
    // ---- 바퀴 주행(차동 구동: 도는 동안 양쪽 바퀴가 반대로 돈다) ----
    let fwd = 0, turn = 0;
    if (this.target) {
      const d = new THREE.Vector2().subVectors(this.target, this.pos);
      const dist = d.length();
      if (dist < 0.06) { this.target = null; const f = this.onArrive; this.onArrive = null; if (f) f(this); }
      else {
        const want = Math.atan2(d.x, d.y);
        const diff = angleDiff(this.heading, want);
        turn = clamp(diff, -3.2 * dt, 3.2 * dt);
        this.heading += turn;
        const go = Math.abs(diff) < 0.6 ? Math.min(dist, this.speed * dt * (1 - Math.abs(diff) / 0.9)) : 0;
        fwd = go;
        this.pos.x += Math.sin(this.heading) * go; this.pos.y += Math.cos(this.heading) * go;
      }
    } else if (this.face != null) {
      const diff = angleDiff(this.heading, this.face);
      turn = clamp(diff, -2.4 * dt, 2.4 * dt); this.heading += turn;
    }
    const R = 0.17, track = 0.33;
    this.wheels.forEach((w, i) => {
      const s = (fwd + w.side * -turn * track) / R;
      this.wheelAngle[i] += s; w.spin.rotation.x = this.wheelAngle[i];
    });
    this.moving = fwd > 0.0005 || Math.abs(turn) > 0.002;
    this.sync();
    // ---- 관절 자세 ----
    this.actionT += dt;
    const target = ACTIONS[this.action] ? ACTIONS[this.action](this, this.actionT, t) : ACTIONS.idle(this, this.actionT, t);
    if (this.moving && !["dance", "cheer"].includes(this.action)) { target.lean = 0.12; target.armSwing = 1; }
    const k = 1 - Math.exp(-dt * 10);
    for (const key in target) this.pose[key] = lerp(this.pose[key] ?? 0, target[key], key === "hop" ? 1 : k);
    applyPose(this, this.pose, t);
    // 눈 깜빡임
    this.blinkT -= dt;
    const blink = this.blinkT < 0.12 && this.blinkT > 0;
    if (this.blinkT < 0) this.blinkT = 2.5 + Math.random() * 3;
    this.redrawFace(blink);
    this.tip.material.emissiveIntensity = 0.7 + 0.5 * Math.sin(t * 4 + this.pos.x);
  }
  // 이 로봇의 오른손 끝 세계 좌표
  handWorld(side = 1) { const a = this.arms[side > 0 ? 1 : 0]; const v = new THREE.Vector3(0, -0.1, 0); a.wr.localToWorld(v); return v; }
}

function poseZero() {
  return { lean: 0, roll: 0, hop: 0, neckYaw: 0, neckPitch: 0, neckRoll: 0,
    lSx: 0, lSz: 0.12, lE: -0.35, lW: 0, lG: 0.3, rSx: 0, rSz: -0.12, rE: -0.35, rW: 0, rG: 0.3, armSwing: 0, antenna: 0 };
}
function applyPose(r, p, t) {
  r.torso.rotation.x = p.lean; r.torso.rotation.z = p.roll;
  r.base.position.y = p.hop;
  r.neck.rotation.y = p.neckYaw; r.head.rotation.x = p.neckPitch; r.head.rotation.z = p.neckRoll;
  const swing = p.armSwing * Math.sin(t * 9) * 0.35;
  const [L, Rr] = r.arms;
  L.sh.rotation.x = p.lSx + swing; L.sh.rotation.z = -p.lSz; L.el.rotation.x = p.lE; L.wr.rotation.y = p.lW;
  Rr.sh.rotation.x = p.rSx - swing; Rr.sh.rotation.z = -p.rSz; Rr.el.rotation.x = p.rE; Rr.wr.rotation.y = p.rW;
  for (const [a, g] of [[L, p.lG], [Rr, p.rG]]) { a.f1.position.x = -0.02 - g * 0.04; a.f2.position.x = 0.02 + g * 0.04; }
  r.antenna.rotation.z = p.antenna;
}
// 고개를 대상 쪽으로(몸은 그대로, 목만)
function lookYaw(r) {
  if (!r.lookAt) return 0;
  const want = Math.atan2(r.lookAt.x - r.pos.x, r.lookAt.y - r.pos.y);
  return clamp(angleDiff(r.heading, want), -1.1, 1.1);
}

// ------------------------------------------------------------------ 행동(관절 목표값)
const ACTIONS = {
  idle: (r, a, t) => ({ ...poseZero(), neckYaw: lookYaw(r) + Math.sin(t * 0.7 + r.pos.x) * 0.15, neckPitch: Math.sin(t * 0.9 + r.pos.y) * 0.05,
    lean: Math.sin(t * 1.3 + r.pos.x) * 0.03, antenna: Math.sin(t * 2 + r.pos.y) * 0.08 }),
  listen: (r, a, t) => ({ ...poseZero(), neckYaw: lookYaw(r), neckPitch: -0.08, lE: -0.9, rE: -0.9, lSx: -0.3, rSx: -0.3, lSz: 0.35, rSz: 0.35, antenna: Math.sin(t * 3) * 0.05 }),
  // 신남: 바퀴째 통통 튀고 두 팔 번쩍
  cheer: (r, a, t) => ({ ...poseZero(), hop: Math.abs(Math.sin(a * 7)) * 0.16, lSx: -2.7, rSx: -2.7, lSz: 0.35 + Math.sin(a * 14) * 0.2, rSz: 0.35 - Math.sin(a * 14) * 0.2, lE: -0.3, rE: -0.3, lG: 0.9, rG: 0.9, neckPitch: -0.15, antenna: Math.sin(a * 16) * 0.4 }),
  // 기쁨: 한 손 흔들기
  wave: (r, a, t) => ({ ...poseZero(), rSx: -2.5, rSz: 0.4, rE: -0.4 + Math.sin(a * 8) * 0.35, rW: Math.sin(a * 8) * 0.4, rG: 0.8, neckRoll: Math.sin(a * 4) * 0.1, neckYaw: lookYaw(r) }),
  // 부끄러움: 두 손으로 얼굴 가리기
  shy: (r, a, t) => ({ ...poseZero(), lSx: -1.45, rSx: -1.45, lSz: -0.32, rSz: -0.32, lE: -1.75, rE: -1.75, lG: 1, rG: 1, neckPitch: 0.28, roll: Math.sin(a * 2.4) * 0.1 }),
  // 투덜·삐짐: 팔짱 끼고 고개 돌리기
  crossed: (r, a, t) => ({ ...poseZero(), lSx: -0.9, rSx: -0.9, lSz: -0.55, rSz: -0.55, lE: -1.55, rE: -1.55, lG: 0, rG: 0, neckYaw: lookYaw(r) + 0.6, neckPitch: -0.12, antenna: -0.25 }),
  // 호기심: 고개 갸우뚱 + 턱 괴기
  curious: (r, a, t) => ({ ...poseZero(), neckRoll: 0.32 + Math.sin(a * 2) * 0.05, neckYaw: lookYaw(r), rSx: -1.2, rSz: -0.15, rE: -1.9, rG: 0.1, antenna: 0.35 + Math.sin(a * 6) * 0.1 }),
  // 배고픔: 배 문지르기
  hungry: (r, a, t) => ({ ...poseZero(), rSx: -0.75 + Math.sin(a * 5) * 0.12, rSz: -0.45, rE: -1.5 + Math.cos(a * 5) * 0.15, lSx: -0.3, lE: -0.6, neckPitch: 0.12, neckRoll: Math.sin(a * 2.5) * 0.12 }),
  // 졸림: 꾸벅꾸벅
  doze: (r, a, t) => { const n = (Math.sin(a * 1.6) + 1) / 2; return { ...poseZero(), neckPitch: 0.15 + n * 0.45, lean: 0.08 + n * 0.06, lSz: 0.05, rSz: 0.05, lE: -0.1, rE: -0.1, lG: 0, rG: 0, antenna: 0.5 * n }; },
  // 지침: 쿠션에 기대어 축 늘어지기
  slumpRest: (r, a, t) => ({ ...poseZero(), lean: -0.35, neckPitch: -0.25, lSz: 0.75, rSz: 0.75, lE: -0.1, rE: -0.1, lG: 0, rG: 0, antenna: 0.9 }),
  // 시무룩: 어깨 축, 고개 푹
  sad: (r, a, t) => ({ ...poseZero(), lean: 0.22, neckPitch: 0.5, lSz: 0.02, rSz: 0.02, lE: -0.1, rE: -0.1, lG: 0, rG: 0, antenna: 0.7 }),
  // 놀람: 몸 뒤로 휙, 두 팔 벌리기
  surprise: (r, a, t) => { const j = Math.max(0, 1 - a * 2.5); return { ...poseZero(), hop: j * 0.12, lean: -0.25, neckPitch: -0.25, lSx: -1.2, rSx: -1.2, lSz: 1.0, rSz: 1.0, lE: -0.2, rE: -0.2, lG: 1, rG: 1, antenna: Math.sin(a * 30) * 0.3 * j }; },
  // 집중: 앞으로 몸 숙이고 손가락 가볍게
  focus: (r, a, t) => ({ ...poseZero(), lean: 0.15, neckPitch: 0.12, neckYaw: lookYaw(r), lSx: -0.9, rSx: -0.9, lE: -1.2, rE: -1.2, lG: 0.1 + Math.abs(Math.sin(a * 6)) * 0.3, rG: 0.1 + Math.abs(Math.cos(a * 6)) * 0.3 }),
  // 미안함: 고개 숙여 인사
  bow: (r, a, t) => { const b = Math.min(1, a * 1.5) * (0.6 + 0.4 * Math.sin(a * 1.5)); return { ...poseZero(), lean: 0.45 * b, neckPitch: 0.35 * b, lSx: 0.1, rSx: 0.1, lSz: 0.05, rSz: 0.05, lE: -0.1, rE: -0.1 }; },
  // 장난: 춤추며 몸 흔들기
  dance: (r, a, t) => ({ ...poseZero(), hop: Math.abs(Math.sin(a * 6)) * 0.07, roll: Math.sin(a * 6) * 0.2, lSx: -1.6 + Math.sin(a * 6) * 0.9, rSx: -1.6 - Math.sin(a * 6) * 0.9, lSz: 0.5, rSz: 0.5, lE: -0.8, rE: -0.8, neckRoll: Math.sin(a * 6) * 0.2, lG: 0.8, rG: 0.8, antenna: Math.sin(a * 12) * 0.3 }),
  // 경계: 뒤로 살짝 물러서며 손 앞으로
  wary: (r, a, t) => ({ ...poseZero(), lean: -0.15, neckYaw: lookYaw(r) + Math.sin(a * 3) * 0.25, lSx: -1.2, rSx: -1.2, lE: -0.5, rE: -0.5, lSz: 0.2, rSz: 0.2, lG: 1, rG: 1 }),
  // 평온: 느긋하게 두 손 모으기
  calm: (r, a, t) => ({ ...poseZero(), neckYaw: lookYaw(r), lSx: -0.6, rSx: -0.6, lSz: -0.25, rSz: -0.25, lE: -1.0, rE: -1.0, lean: Math.sin(t * 1.1) * 0.04, neckRoll: Math.sin(t * 0.8) * 0.06 }),
  // 대통령: 말하며 손짓
  talk: (r, a, t) => ({ ...poseZero(), neckYaw: Math.sin(a * 0.9) * 0.45, neckPitch: -0.05, rSx: -1.3 + Math.sin(a * 3.2) * 0.35, rSz: 0.55 + Math.sin(a * 2.1) * 0.2, rE: -0.7 + Math.sin(a * 4) * 0.25, rG: 0.9,
    lSx: -0.9 + Math.cos(a * 2.6) * 0.3, lSz: 0.4, lE: -0.9, lG: 0.6, lean: Math.sin(a * 1.6) * 0.05, antenna: Math.sin(a * 5) * 0.1 }),
  // 가르치기: 한 손으로 가리키며 설명
  explain: (r, a, t) => ({ ...poseZero(), neckYaw: lookYaw(r), neckPitch: 0.1, rSx: -1.5, rSz: 0.1, rE: -0.15 + Math.sin(a * 5) * 0.12, rG: 0.05, lSx: -0.5, lSz: 0.2, lE: -1.2, lean: 0.08 }),
  // ---- 둘이 함께 하는 행동 ----
  highfive: (r, a, t) => { const k = clamp(a / 0.9, 0, 1), hit = a > 0.9 && a < 1.25; return { ...poseZero(), neckYaw: lookYaw(r), rSx: -2.35 * k, rSz: 0.15, rE: -0.15, rW: 0, rG: 1, lean: hit ? -0.08 : 0.05 * k, hop: hit ? 0.06 : 0, antenna: hit ? 0.4 : 0 }; },
  pat: (r, a, t) => ({ ...poseZero(), neckYaw: lookYaw(r), neckPitch: 0.18, rSx: -1.95, rSz: 0.05, rE: -0.75 - Math.max(0, Math.sin(a * 5)) * 0.35, rG: 0.2, lSx: -0.4, lE: -0.8, lean: 0.12 }),
  comforted: (r, a, t) => ({ ...poseZero(), lean: 0.14, neckPitch: 0.2 - Math.min(0.3, a * 0.08), neckYaw: lookYaw(r) * 0.5, lSz: 0.05, rSz: 0.05, lE: -0.4, rE: -0.4, antenna: 0.4 - Math.min(0.4, a * 0.1) }),
};

// 러스트가 행동을 주지 않았을 때만 쓰는 예비 표(평소에는 seat.act 를 쓴다)
function actionFor(e) {
  return ({ 0: "wave", 1: "cheer", 2: "shy", 3: "calm", 4: "cheer", 5: "bow", 6: "cheer", 7: "cheer", 8: "dance", 9: "curious", 10: "focus", 11: "calm",
    12: "slumpRest", 13: "doze", 14: "curious", 15: "hungry", 16: "shy", 17: "surprise", 18: "surprise", 19: "curious", 20: "calm",
    21: "calm", 22: "bow", 23: "sad", 24: "crossed", 25: "crossed", 26: "crossed", 27: "wary", 28: "crossed", 29: "slumpRest" })[e] || "idle";
}

// ------------------------------------------------------------------ 이름표
function makeLabel(name, sub) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 96;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set(0.62, 0.235, 1); sp.userData = { cv, tex, sub }; sp.renderOrder = 10;
  updateLabel(sp, name, sub); return sp;
}
function updateLabel(sp, name, sub) {
  const { cv, tex } = sp.userData; const g = cv.getContext("2d");
  g.clearRect(0, 0, 256, 96);
  g.fillStyle = "rgba(255,253,248,.93)"; g.strokeStyle = "rgba(31,42,68,.15)"; g.lineWidth = 2;
  const w = 220, x = 18; g.beginPath(); g.roundRect(x, 6, w, sub ? 82 : 50, 22); g.fill(); g.stroke();
  g.fillStyle = "#1F2A44"; g.font = "700 34px -apple-system, 'Noto Sans KR', sans-serif"; g.textAlign = "center"; g.fillText(name, 128, 42);
  if (sub) { g.fillStyle = "#5B6070"; g.font = "500 26px -apple-system, 'Noto Sans KR', sans-serif"; g.fillText(sub, 128, 76); }
  tex.needsUpdate = true;
}

// 가운데 둥근 단 — 대통령이 서고 학생들이 둘러선다
function centerStage(color) {
  const g = new THREE.Group(); g.position.set(0, 0, 0.6);
  g.add(mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.14, 48), M(color, { roughness: 0.55 }), 0, 0.07, 0));
  const ring = mesh(new THREE.TorusGeometry(1.06, 0.025, 8, 64), mat.gold, 0, 0.14, 0); ring.rotation.x = Math.PI / 2; g.add(ring);
  return shadowed(g);
}
// ------------------------------------------------------------------ 무대: 라운지 교실
function woodTex() {
  return canvasTex(1024, 1024, (g, W, H) => {
    g.fillStyle = "#C99B6D"; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 64) for (let x = (y / 64) % 2 ? -128 : 0; x < W; x += 256) {
      const l = 52 + Math.random() * 12; g.fillStyle = `hsl(28, 42%, ${l}%)`; g.fillRect(x + 2, y + 2, 252, 60);
      g.strokeStyle = "rgba(90,55,25,.12)"; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(x + 10, y + 12 + k * 10); g.bezierCurveTo(x + 80, y + 6 + k * 11, x + 160, y + 18 + k * 9, x + 250, y + 10 + k * 10); g.stroke(); }
    }
  });
}
function buildLounge() {
  const L = new THREE.Group();
  const ft = woodTex(); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(3, 2.4);
  const floor = mesh(new THREE.PlaneGeometry(18, 14), M("#ffffff", { map: ft, roughness: 0.7 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; L.add(floor);
  const wallM = M("#F3E7D3", { roughness: 0.9 });
  const back = mesh(new THREE.BoxGeometry(18, 5, 0.2), wallM, 0, 2.5, -7); back.receiveShadow = true; L.add(back);
  const left = mesh(new THREE.BoxGeometry(0.2, 5, 14), wallM, -9, 2.5, 0); left.receiveShadow = true; L.add(left);
  // 창문(왼쪽 벽, 빛이 들어오는 느낌)
  for (const z of [-3.6, 0, 3.6]) {
    const fr = mesh(new THREE.BoxGeometry(0.12, 2.2, 2.4), M("#FFFFFF"), -8.88, 2.6, z); L.add(fr);
    const gl = mesh(new THREE.PlaneGeometry(2.2, 2.0), new THREE.MeshBasicMaterial({ color: "#CFE8FF", toneMapped: false }), -8.8, 2.6, z); gl.rotation.y = Math.PI / 2; L.add(gl);
    const bar = mesh(new THREE.BoxGeometry(0.14, 2.0, 0.06), M("#FFFFFF"), -8.8, 2.6, z); L.add(bar);
  }
  // 칠판
  const bt = canvasTex(1024, 384, (g, W, H) => {
    g.fillStyle = "#2F6B4F"; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(255,255,255,.05)"; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * W, Math.random() * H, 30, 1);
    g.fillStyle = "#F2F0E6"; g.font = "700 64px -apple-system, 'Noto Sans KR', sans-serif"; g.textAlign = "center"; g.fillText("러스트 브레인 교실", W / 2, 120);
    g.font = "500 40px -apple-system, 'Noto Sans KR', sans-serif"; g.fillStyle = "#CFE3D6"; g.fillText("오늘도 서로의 마음을 배워요 ♡", W / 2, 200);
    g.strokeStyle = "#F2F0E6"; g.lineWidth = 4; g.beginPath(); g.arc(860, 300, 40, 0, 7); g.stroke(); g.beginPath(); g.moveTo(80, 300); g.lineTo(300, 300); g.stroke();
  });
  L.add(mesh(new THREE.BoxGeometry(6.4, 2.3, 0.1), M("#6B4A2F"), 0, 2.85, -6.86));
  L.add(mesh(new THREE.PlaneGeometry(6.1, 2.05), M("#ffffff", { map: bt, roughness: 0.95 }), 0, 2.85, -6.8));
  // 대통령 단(낮은 무대) + 연단
  const stage = mesh(new RoundedBoxGeometry(5, 0.22, 2.2, 4, 0.06), M("#A9744A", { roughness: 0.6 }), 0, 0.11, -5.4); stage.receiveShadow = true; stage.castShadow = true; L.add(stage);
  const pod = new THREE.Group(); pod.position.set(1.7, 0.22, -5.2);
  pod.add(mesh(new RoundedBoxGeometry(0.9, 1.0, 0.6, 4, 0.05), M("#7A4E2D"), 0, 0.5, 0));
  pod.add(mesh(new RoundedBoxGeometry(1.05, 0.08, 0.7, 3, 0.03), M("#8F5D37"), 0, 1.02, -0.02));
  const emb = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 32), mat.gold, 0, 0.6, 0.31); emb.rotation.x = Math.PI / 2; pod.add(emb);
  shadowed(pod); L.add(pod);
  // 동그란 러그
  const rug = mesh(new THREE.CircleGeometry(4.2, 64), M("#E8C9A0", { roughness: 1 }), 0, 0.012, 0.6); rug.rotation.x = -Math.PI / 2; rug.receiveShadow = true; L.add(rug);
  const rug2 = mesh(new THREE.RingGeometry(3.6, 3.85, 64), M("#D9577E", { roughness: 1 }), 0, 0.015, 0.6); rug2.rotation.x = -Math.PI / 2; L.add(rug2);
  // 소파 2개
  const sofa = (x, z, ry, color) => {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry;
    const m = M(color, { roughness: 0.85 });
    s.add(mesh(new RoundedBoxGeometry(2.6, 0.45, 1.0, 5, 0.15), m, 0, 0.35, 0));
    s.add(mesh(new RoundedBoxGeometry(2.6, 0.75, 0.3, 5, 0.13), m, 0, 0.75, -0.38));
    for (const sx of [-1.25, 1.25]) s.add(mesh(new RoundedBoxGeometry(0.28, 0.6, 1.0, 5, 0.12), m, sx, 0.55, 0));
    for (const sx of [-0.62, 0.62]) s.add(mesh(new RoundedBoxGeometry(1.1, 0.16, 0.78, 4, 0.07), m, sx, 0.62, 0.06));
    L.add(shadowed(s));
  };
  sofa(-6.6, 4.6, Math.PI * 0.72, "#7A9E9F");
  sofa(6.6, 4.6, -Math.PI * 0.72, "#D98E6B");
  // 빈백 쿠션
  for (const [x, z, c] of [[-6.8, -1.2, "#F2C14E"], [-6.3, 0.9, "#9BC1E8"], [6.9, -0.6, "#E58FA8"], [6.4, 1.5, "#A7D49B"]]) {
    const b = mesh(new THREE.SphereGeometry(0.62, 28, 20), M(c, { roughness: 0.95 }), x, 0.38, z); b.scale.set(1, 0.62, 1); L.add(shadowed(b));
  }
  // 둥근 탁자 + 책
  const table = (x, z) => {
    const t = new THREE.Group(); t.position.set(x, 0, z);
    t.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 40), M("#F4E4C9", { roughness: 0.5 }), 0, 0.62, 0));
    t.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.6, 16), mat.metal, 0, 0.31, 0));
    t.add(mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 24), mat.metal, 0, 0.02, 0));
    t.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.22), M("#3C8FDB"), 0.15, 0.68, 0.1)); t.add(mesh(new THREE.BoxGeometry(0.28, 0.05, 0.2), M("#E2577F"), 0.12, 0.73, 0.08));
    L.add(shadowed(t));
  };
  table(-4.4, -3.4); table(4.6, -3.2);
  // 책장 + 화분
  const shelf = new THREE.Group(); shelf.position.set(-7.2, 0, -6.4);
  shelf.add(mesh(new THREE.BoxGeometry(2.4, 2.2, 0.5), M("#B98A5E"), 0, 1.1, 0));
  const bookColors = ["#E2577F", "#3C8FDB", "#F0A92A", "#4FAE87", "#8C6BC8", "#5A6577"];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) shelf.add(mesh(new THREE.BoxGeometry(0.18, 0.46 - (i % 3) * 0.05, 0.3), M(bookColors[(i + row) % 6]), -0.95 + i * 0.235, 0.36 + row * 0.68, 0.12));
  L.add(shadowed(shelf));
  const plant = (x, z, s = 1) => {
    const p = new THREE.Group(); p.position.set(x, 0, z); p.scale.setScalar(s);
    p.add(mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.55, 24), M("#E9E3D8"), 0, 0.28, 0));
    for (let i = 0; i < 6; i++) { const l = mesh(new THREE.SphereGeometry(0.32, 16, 12), M(i % 2 ? "#4C8C5A" : "#5FA36B", { roughness: 0.8 }), Math.cos(i) * 0.22, 0.85 + (i % 3) * 0.22, Math.sin(i * 1.7) * 0.22); l.scale.set(1, 1.3, 1); p.add(l); }
    L.add(shadowed(p));
  };
  plant(7.8, -6.2, 1.2); plant(-8.2, 6.2); plant(8.2, 6.2, 0.9); plant(-3.2, -6.3, 0.8);
  // 놀이 코너 블록
  const blockC = ["#E2577F", "#F0A92A", "#3C8FDB", "#4FAE87"];
  for (let i = 0; i < 10; i++) { const b = mesh(new RoundedBoxGeometry(0.32, 0.32, 0.32, 3, 0.05), M(blockC[i % 4]), 5.6 + (i % 4) * 0.4, 0.16 + Math.floor(i / 4) * 0.32, -5.6 + (i % 3) * 0.05); b.rotation.y = i * 0.3; L.add(shadowed(b)); }
  // 매달린 조명
  for (const x of [-5.2, 5.2]) {
    L.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.4, 6), mat.dark, x, 4.3, 1));
    const shade = mesh(new THREE.ConeGeometry(0.45, 0.4, 32, 1, true), M("#F0A92A", { side: THREE.DoubleSide, metalness: 0.3 }), x, 3.5, 1); L.add(shade);
    L.add(mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: "#FFF3C8" }), x, 3.35, 1));
  }
  L.add(centerStage("#B07A4C"));
  L.userData = { center: new THREE.Vector2(0, 0.6), roamR: 4.3, president: new THREE.Vector2(0, 0.6), presidentY: 0.14, bg: "#F3E7D3",
    rests: [[-6.8, -1.2], [-6.3, 0.9], [6.9, -0.6], [6.4, 1.5]],
    pois: [[-6.9, -5.4], [7.2, -5.2], [6.0, -4.6], [-7.9, 0.0], [-4.4, -2.5], [4.6, -2.3], [-7.4, 5.4], [0.0, -5.8]] };
  return L;
}

// ------------------------------------------------------------------ 무대: 잔디 운동장
function buildYard() {
  const Y = new THREE.Group();
  const gt = canvasTex(1024, 1024, (g, W, H) => {
    g.fillStyle = "#86B860"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26000; i++) { g.fillStyle = `hsl(${88 + Math.random() * 20}, ${35 + Math.random() * 20}%, ${38 + Math.random() * 18}%)`; g.fillRect(Math.random() * W, Math.random() * H, 2, 6); }
    for (let x = 0; x < W; x += 128) { g.fillStyle = "rgba(255,255,255,.04)"; g.fillRect(x, 0, 64, H); }
  });
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(4, 4);
  const ground = mesh(new THREE.CircleGeometry(26, 64), M("#ffffff", { map: gt, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; Y.add(ground);
  // 트랙 선
  const track = mesh(new THREE.RingGeometry(8.6, 9.6, 96), M("#D2754F", { roughness: 1 }), 0, 0.01, 0.5); track.rotation.x = -Math.PI / 2; track.receiveShadow = true; Y.add(track);
  for (const r of [8.93, 9.27]) { const l = mesh(new THREE.RingGeometry(r - 0.02, r + 0.02, 96), new THREE.MeshBasicMaterial({ color: "#FFFFFF" }), 0, 0.012, 0.5); l.rotation.x = -Math.PI / 2; Y.add(l); }
  // 나무
  const tree = (x, z, s) => {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s);
    t.add(mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 12), M("#7A5235"), 0, 0.8, 0));
    for (let i = 0; i < 5; i++) t.add(mesh(new THREE.IcosahedronGeometry(0.85 - i * 0.06, 1), M(i % 2 ? "#4C8C5A" : "#63A36A", { roughness: 0.9, flatShading: true }), Math.cos(i * 1.3) * 0.45, 1.9 + (i % 3) * 0.35, Math.sin(i * 1.9) * 0.45));
    Y.add(shadowed(t));
  };
  [[-10, -6, 1.3], [-12, 2, 1.1], [11, -5, 1.4], [12, 3, 1.0], [-6, -9, 1.2], [7, -9.5, 1.1], [-12.5, 8, 1.2], [12, 9, 1.3]].forEach((a) => tree(...a));
  // 나무 무대 + 연단
  const stg = mesh(new RoundedBoxGeometry(5.4, 0.3, 2.4, 4, 0.06), M("#B98A5E", { roughness: 0.6 }), 0, 0.15, -5.4); Y.add(shadowed(stg));
  for (const x of [-2.6, 2.6]) { Y.add(shadowed(mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.3, 12), M("#FFFFFF"), x, 1.8, -6.4))); }
  const banner = mesh(new THREE.PlaneGeometry(5.0, 0.7), M("#ffffff", { map: canvasTex(1024, 144, (g, W, H) => { g.fillStyle = "#1F2A44"; g.fillRect(0, 0, W, H); g.fillStyle = "#E0A526"; g.font = "700 72px -apple-system, 'Noto Sans KR', sans-serif"; g.textAlign = "center"; g.fillText("러스트 브레인 야외 수업", W / 2, 98); }), side: THREE.DoubleSide }), 0, 2.6, -6.4);
  Y.add(banner);
  const pod = new THREE.Group(); pod.position.set(1.7, 0.3, -5.2);
  pod.add(mesh(new RoundedBoxGeometry(0.9, 1.0, 0.6, 4, 0.05), M("#7A4E2D"), 0, 0.5, 0)); pod.add(mesh(new RoundedBoxGeometry(1.05, 0.08, 0.7, 3, 0.03), M("#8F5D37"), 0, 1.02, -0.02));
  Y.add(shadowed(pod));
  // 피크닉 매트 + 벤치 + 깃발 줄
  const mat2 = mesh(new THREE.PlaneGeometry(3.4, 2.4), M("#ffffff", { map: canvasTex(256, 256, (g, W, H) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? "#E2577F" : "#FFF4E8"; g.fillRect(x * 32, y * 32, 32, 32); } }), roughness: 1 }), -5.2, 0.015, 3.6);
  mat2.rotation.x = -Math.PI / 2; mat2.rotation.z = 0.2; mat2.receiveShadow = true; Y.add(mat2);
  const bench = (x, z, ry) => { const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry;
    b.add(mesh(new THREE.BoxGeometry(2.2, 0.08, 0.5), M("#B98A5E"), 0, 0.5, 0)); b.add(mesh(new THREE.BoxGeometry(2.2, 0.4, 0.06), M("#B98A5E"), 0, 0.8, -0.24));
    for (const sx of [-0.9, 0.9]) b.add(mesh(new THREE.BoxGeometry(0.08, 0.5, 0.45), mat.dark, sx, 0.25, 0)); Y.add(shadowed(b)); };
  bench(6.2, 3.8, -0.5); bench(-6.8, -1.5, 0.6);
  const flagC = ["#E2577F", "#F0A92A", "#3C8FDB", "#4FAE87", "#8C6BC8"];
  for (let i = 0; i < 14; i++) { const f = mesh(new THREE.ConeGeometry(0.16, 0.34, 3), M(flagC[i % 5], { side: THREE.DoubleSide }), -2.6 + i * 0.4, 3.35 - Math.sin((i / 13) * Math.PI) * 0.3, -6.42); f.rotation.x = Math.PI; f.rotation.y = Math.PI / 6; Y.add(f); }
  // 공·콘
  Y.add(shadowed(mesh(new THREE.SphereGeometry(0.25, 24, 16), M("#F0A92A"), 4.2, 0.25, 1.6)));
  for (const [x, z] of [[3, 5.5], [4.5, 5.2], [6, 5.6]]) Y.add(shadowed(mesh(new THREE.ConeGeometry(0.2, 0.5, 16), M("#E8743B"), x, 0.25, z)));
  Y.add(centerStage("#C9965F"));
  Y.userData = { center: new THREE.Vector2(0, 0.6), roamR: 6.0, president: new THREE.Vector2(0, 0.6), presidentY: 0.14, bg: "#BFE3F7",
    rests: [[-5.6, 3.2], [-4.6, 4.1], [6.2, 3.1], [-6.6, -1.1]],
    pois: [[4.2, 2.4], [4.5, 4.6], [-9.0, -5.2], [10.0, -4.3], [-10.8, 2.0], [0.0, -4.0], [6.8, -8.2], [-5.4, -8.0]] };
  return Y;
}

// ------------------------------------------------------------------ 러스트 뇌와 연결
const J = (s) => { const o = JSON.parse(s); if (o && o.error) throw new Error(o.error); return o; };
const brain = (() => {
  if (window.Brain && window.Brain.step) {
    return { roster: () => J(window.Brain.roster()), step: () => J(window.Brain.step()), say: (t) => J(window.Brain.say(t)),
      free: () => (window.Brain.freeTime ? J(window.Brain.freeTime()) : null), live: true };
  }
  const D = window.DEMO; let i = 0, f = 0;
  return { roster: () => D.roster, step: () => D.events[(i++) % D.events.length], say: () => D.events[(i++) % D.events.length],
    free: () => (D.free ? D.free[(f++) % D.free.length] : null), live: false };
})();

// ------------------------------------------------------------------ 로봇들 만들기
const roster = brain.roster();
const stages = { lounge: buildLounge(), yard: buildYard() };
scene.add(stages.lounge); scene.add(stages.yard);
let stageKey = "lounge";
try { stageKey = localStorage.getItem("rb-stage") === "yard" ? "yard" : "lounge"; } catch (e) {}
function setStage(k) {
  stageKey = k; stages.lounge.visible = k === "lounge"; stages.yard.visible = k === "yard";
  scene.background = new THREE.Color(stages[k].userData.bg);
  scene.fog = k === "yard" ? new THREE.Fog("#BFE3F7", 22, 48) : null;
  hemi.color.set(k === "yard" ? "#DFF1FF" : "#FFF4E2"); hemi.groundColor.set(k === "yard" ? "#6E8F4E" : "#9C8A74");
  sun.intensity = k === "yard" ? 2.8 : 2.2;
  document.querySelectorAll("[data-stage]").forEach((b) => b.classList.toggle("on", b.dataset.stage === k));
  try { localStorage.setItem("rb-stage", k); } catch (e) {}
}
const robots = roster.students.map((s) => new Robot({ name: s.name, style: s.main }));
const pres = new Robot({ name: "대통령", style: 5, president: true });
robots.forEach((r) => scene.add(r.root)); scene.add(pres.root);
updateLabel(pres.label, "대통령", "");
robots.forEach((r, i) => { r.speed = roster.students[i].speed || 1; });

function randomSpot() {
  const u = stages[stageKey].userData;
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * Math.PI * 2, rr = 1.6 + Math.random() * (u.roamR - 1.6);
    const x = u.center.x + Math.sin(a) * rr, z = u.center.y + Math.cos(a) * rr;
    if (robots.every((o) => !o.target || o.target.distanceTo(new THREE.Vector2(x, z)) > 1.1)) return [x, z];
  }
  return [2, 2];
}
function circleSpot(i, n) {
  const u = stages[stageKey].userData;
  const a = (i / n) * Math.PI * 2 + 0.2;
  return [u.center.x + Math.sin(a) * 3.3, u.center.y + Math.cos(a) * 3.3];
}
function resetPositions() {
  robots.forEach((r) => { const [x, z] = randomSpot(); r.place(x, z, Math.random() * 6.28); r.target = null; r.action = "idle"; r.partner = null; });
  const p = stages[stageKey].userData.president; pres.place(p.x, p.y, Math.PI); pres.target = null;
  timers.length = 0;
}

// ------------------------------------------------------------------ 장면 시계(멈춤·빨리감기와 함께 움직이는 타이머)
let simT = 0;
const timers = [];
function later(sec, fn) { timers.push({ at: simT + sec, fn }); }
function runTimers() { for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= simT) { const t = timers.splice(i, 1)[0]; t.fn(); } }

// ------------------------------------------------------------------ 반짝이(하이파이브·토닥)
const sparks = [];
const sparkTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,220,120,.9)"); gr.addColorStop(1, "rgba(255,200,80,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
const heartTex = canvasTex(64, 64, (g) => { g.fillStyle = "#FF7FA6"; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(-8, 28, 14, 2, 32, 20); g.bezierCurveTo(50, 2, 72, 28, 32, 54); g.fill(); });
const zTex = canvasTex(64, 64, (g) => { g.fillStyle = "#3C8FDB"; g.font = "700 48px sans-serif"; g.textAlign = "center"; g.fillText("z", 32, 46); });
const noteTex = canvasTex(64, 64, (g) => { g.fillStyle = "#8C6BC8"; g.font = "700 46px sans-serif"; g.textAlign = "center"; g.fillText("♪", 32, 48); });
function burst(p, color = "#FFD86B", n = 18, tex = sparkTex, slow = false) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: tex === sparkTex ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.copy(p); s.scale.setScalar(tex === sparkTex ? 0.16 : 0.24);
    s.userData = slow ? { v: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.45, (Math.random() - 0.5) * 0.3), life: 1, slow: true }
      : { v: new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.6 + 0.4, (Math.random() - 0.5) * 1.6), life: 1 };
    scene.add(s); sparks.push(s);
  }
}
function updateSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; const u = s.userData; u.life -= dt * (u.slow ? 0.45 : 1.1);
    s.position.addScaledVector(u.v, dt); if (!u.slow) u.v.y -= dt * 2.2;
    s.material.opacity = Math.max(0, u.life);
    if (u.life <= 0) { scene.remove(s); s.material.dispose(); sparks.splice(i, 1); }
  }
}
const headTop = (r, up = 0.45) => r.head.localToWorld(new THREE.Vector3(0.1, up, 0));

// ------------------------------------------------------------------ 수업 흐름
const $ = (id) => document.getElementById(id);
const ui = { line: $("line"), why: $("why"), events: $("events"), phase: $("phase") };
let phase = "roam", phaseT = 0, ev = null, playing = true, pendingSay = null, freePlan = null;
const PHASE_NAMES = { roam: "자유 시간", gather: "모이는 중", speak: "대통령이 말하는 중", react: "반응·행동" };
let gen = 0; // 단계가 바뀔 때마다 올라간다 — 늦게 도착한 이동·타이머가 새 행동을 덮어쓰지 않게
function setPhase(p) { phase = p; phaseT = 0; gen++; ui.phase.textContent = PHASE_NAMES[p]; }
// 지금 단계에서만 유효한 콜백
function now(fn) { const g = gen; return (...a) => { if (g === gen) fn(...a); }; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function showErr(m) { ui.events.innerHTML = `<div style="color:#9b2c2c">${esc(m)}</div>`; }
const FREE_NAMES = { wander: "돌아다니기", rest: "쉬기", visit: "친구 찾아가기", explore: "구경하기", play: "친구와 놀기" };

// ---- 자유 시간: 러스트가 정한 계획대로 ----
function startRoam() {
  setPhase("roam"); pres.action = "idle"; pres.lookAt = null;
  try { freePlan = brain.free(); } catch (e) { freePlan = null; showErr(e.message); }
  const plans = freePlan ? freePlan.plans : robots.map((_, i) => ({ id: i, do: "wander" }));
  const counts = {}; plans.forEach((p) => (counts[p.do] = (counts[p.do] || 0) + 1));
  ui.line.innerHTML = "🕊 자유 시간 — 각자 성격대로 움직여요."; ui.events.innerHTML = "";
  ui.why.textContent = Object.entries(counts).map(([k, v]) => `${FREE_NAMES[k] || k} ${v}`).join(" · ");
  const usedRest = new Set(), usedPoi = new Set();
  robots.forEach((r, i) => {
    r.partner = null; r.lookAt = null; r.face = null; r.danceCenter = null;
    const p = plans[i] || { do: "wander" };
    r.freeDo = p.do; r.freeWith = p.with;
    doFree(r, p, usedRest, usedPoi);
  });
}
function pickFree(list, used) {
  let best = 0, bd = -1;
  list.forEach((pt, k) => { if (!used.has(k)) { const d = Math.random(); if (d > bd) { bd = d; best = k; } } });
  used.add(best); return list[best];
}
function doFree(r, p, usedRest, usedPoi) {
  if (phase !== "roam") return;
  const u = stages[stageKey].userData;
  r.action = "idle";
  if (p.do === "rest") {
    const [x, z] = pickFree(u.rests, usedRest || new Set());
    r.goTo(x + 0.75, z + 0.15, now((rr) => { rr.face = Math.atan2(u.center.x - rr.pos.x, u.center.y - rr.pos.y); rr.action = Math.random() < 0.5 ? "slumpRest" : "doze"; rr.actionT = 0; }));
  } else if (p.do === "explore") {
    const go = () => { if (phase !== "roam") return; const [x, z] = pickFree(u.pois, usedPoi || new Set());
      r.goTo(x * 0.86, z * 0.86, now((rr) => { rr.face = Math.atan2(x - rr.pos.x, z - rr.pos.y); rr.lookAt = new THREE.Vector2(x, z); rr.action = "curious"; rr.actionT = 0; later(2.6, now(() => { rr.lookAt = null; rr.action = "idle"; go(); })); })); };
    go();
  } else if ((p.do === "visit" || p.do === "play") && robots[p.with]) {
    const f = robots[p.with];
    const toFriend = () => { if (phase !== "roam") return;
      const d = new THREE.Vector2().subVectors(r.pos, f.pos); if (d.lengthSq() < 1e-4) d.set(1, 0); d.setLength(0.95);
      r.goTo(f.pos.x + d.x, f.pos.y + d.y, now((rr) => {
        rr.face = Math.atan2(f.pos.x - rr.pos.x, f.pos.y - rr.pos.y); rr.lookAt = f.pos; rr.actionT = 0;
        if (p.do === "play") { rr.action = "dance"; burst(headTop(rr), "#FFFFFF", 2, noteTex, true); if (!f.target && ["idle", "curious", "calm"].includes(f.action)) { f.action = "dance"; f.lookAt = rr.pos; f.face = Math.atan2(rr.pos.x - f.pos.x, rr.pos.y - f.pos.y); } }
        else { rr.action = "wave"; later(1.6, now(() => { rr.action = "calm"; })); }
        later(3.2, now(() => { if (f.pos.distanceTo(rr.pos) > 1.4) toFriend(); }));
      })); };
    toFriend();
  } else {
    const hop = () => { if (phase !== "roam") return; const [x, z] = randomSpot();
      r.goTo(x, z, now((rr) => { rr.action = Math.random() < 0.3 ? "wave" : "idle"; rr.actionT = 0; later(0.8 + Math.random() * 1.6, now(hop)); })); };
    hop();
  }
}

// ---- 모이기 → 말하기 → 반응 ----
function startGather(text) {
  setPhase("gather");
  ui.line.innerHTML = "🎩 대통령: “여러분, 모여 볼까요?”"; ui.why.textContent = ""; ui.events.innerHTML = "";
  pres.action = "wave"; pres.actionT = 0; pres.speakDir = Math.PI;
  const p = stages[stageKey].userData.president;
  if (pres.pos.distanceTo(p) > 0.2) pres.goTo(p.x, p.y);
  robots.forEach((r, i) => {
    r.action = "idle"; r.partner = null; r.danceCenter = null; r.lookAt = null;
    const [x, z] = circleSpot(i, robots.length);
    const g0 = gen;
    r.goTo(x, z, (rr) => { rr.face = Math.atan2(pres.pos.x - rr.pos.x, pres.pos.y - rr.pos.y); rr.lookAt = pres.pos; if (gen <= g0 + 1) rr.action = "listen"; });
  });
}
function startSpeak() {
  try { ev = pendingSay || brain.step(); } catch (e) { showErr("러스트 뇌 응답 오류: " + e.message); setPhase("roam"); return; }
  pendingSay = null;
  setPhase("speak");
  pres.action = "talk"; pres.actionT = 0;
  robots.forEach((r) => { r.lookAt = pres.pos; r.action = "listen"; r.face = Math.atan2(pres.pos.x - r.pos.x, pres.pos.y - r.pos.y); });
  const read = ev.focus.some((f) => f.read);
  const who = ev.byUser ? "🎤 나" : "🎩";
  ui.line.innerHTML = who + " " + (ev.focus.length ? ev.focus.map((f) => f.read ? `<b style="background:rgba(224,165,38,${(0.2 + 0.7 * f.a).toFixed(2)})">${esc(f.w)}</b>` : `<span style="opacity:${read ? 0.55 : 1}">${esc(f.w)}</span>`).join(" ") : esc(ev.text));
  ui.why.textContent = ev.reason + (ev.focus.length > ev.focus.filter((f) => f.read).length ? ` · 긴 말이라 ${ev.focus.filter((f) => f.read).length}어절만 골라 읽었어요` : "");
  $("ticker").textContent = `${ev.tick}번째 말 · 한 명 판단 ${ev.inferUs.toFixed(0)}µs`;
}
function startReact() {
  setPhase("react");
  pres.action = "idle";
  const msgs = [];
  const inTogether = new Set();
  (ev.together || []).forEach((t) => (t.members || [t.a, t.b]).forEach((m) => inTogether.add(m)));
  ev.seats.forEach((s, i) => {
    const r = robots[i]; r.setEmotion(s.state.e, s.state.name, s.state.color);
    r.actName = s.actName; r.seat = s;
    if (!inTogether.has(i) && !(ev.teach && ev.teach.student === i)) { r.action = s.act || actionFor(s.state.e); r.actionT = Math.random() * 0.4; }
  });
  for (const t of ev.together || []) {
    if (t.kind === "highfive") { meetUp(robots[t.a], robots[t.b], "highfive"); msgs.push(`🙌 ${robots[t.a].name} ↔ ${robots[t.b].name} 하이파이브`); }
    else if (t.kind === "pat") { meetUp(robots[t.a], robots[t.b], "pat"); msgs.push(`🫶 ${robots[t.a].name} 가 ${robots[t.b].name} 를 토닥토닥`); }
    else if (t.kind === "dance") {
      const party = t.members.map((m) => robots[m]);
      const cx = party.reduce((a, r) => a + r.pos.x, 0) / party.length, cz = party.reduce((a, r) => a + r.pos.y, 0) / party.length;
      party.forEach((r, k) => { r.danceCenter = new THREE.Vector2(cx, cz); r.danceA = (k / party.length) * Math.PI * 2; r.action = "dance"; r.partner = "party"; });
      msgs.push(`💃 ${party.map((r) => r.name).join("·")} 둘러서서 춤`);
    }
  }
  if (ev.teach) {
    const s = robots[ev.teach.student];
    msgs.push(`✏️ 대통령 → ${s.name}: “이 말엔 ${ev.teach.target.name}” (${ev.teach.before.name} → ${ev.teach.after.name})`);
    const away = new THREE.Vector2().subVectors(s.pos, pres.pos).normalize();
    const side = s.pos.clone().addScaledVector(away, -1.05);
    s.setEmotion(ev.teach.before.e, ev.teach.before.name, ev.teach.before.color); s.action = "listen";
    pres.lookAt = s.pos; pres.goTo(side.x, side.y, now((p) => { p.face = Math.atan2(s.pos.x - p.pos.x, s.pos.y - p.pos.y); p.action = "explain"; p.actionT = 0;
      s.lookAt = p.pos; s.face = Math.atan2(p.pos.x - s.pos.x, p.pos.y - s.pos.y);
      later(1.8, now(() => { const tSeat = ev.seats[ev.teach.student]; s.setEmotion(ev.teach.after.e, ev.teach.after.name, ev.teach.after.color); s.action = (tSeat && tSeat.act) || actionFor(ev.teach.after.e); s.actionT = 0; burst(headTop(s, 0.6), "#FFE08A", 14); })); }));
  }
  if (ev.bond) msgs.push(`🤝 ${robots[ev.bond.a].name} · ${robots[ev.bond.b].name} 서로 조금 닮아 갔어요`);
  const counts = {}; ev.seats.forEach((s) => (counts[s.state.emotion] = (counts[s.state.emotion] || 0) + 1));
  const kinds = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  ui.events.innerHTML = `<div>새 뇌: <b>${kinds.length}가지 감정</b> (${kinds.slice(0, 3).map(([k, v]) => `${esc(k)} ${v}`).join(" · ")}) · 옛 뇌라면 15명 모두 <b>${esc(ev.old.name)}</b></div>` + msgs.map((m) => `<div>${esc(m)}</div>`).join("");
  if (follow) showCard(follow);
}
const YAW_RIGHT_IN = 0.32;
function meetUp(a, b, kind) {
  a.partner = b; b.partner = a;
  const mid = new THREE.Vector2().addVectors(a.pos, b.pos).multiplyScalar(0.5);
  const dir = new THREE.Vector2().subVectors(b.pos, a.pos).normalize();
  const gap = kind === "pat" ? 0.42 : 0.47;
  const pa = mid.clone().addScaledVector(dir, -gap), pb = mid.clone().addScaledVector(dir, gap);
  let arrived = 0;
  const go = (r, p, other) => { r.action = "idle"; r.goTo(p.x, p.y, now((rr) => {
    const off = (kind === "highfive" || r === a) ? YAW_RIGHT_IN : 0; // 오른손이 가운데로 오게 몸을 살짝 비튼다
    rr.face = Math.atan2(other.pos.x - rr.pos.x, other.pos.y - rr.pos.y) + off; rr.lookAt = other.pos; arrived++;
    if (arrived === 2) {
      a.action = kind === "pat" ? "pat" : "highfive"; b.action = kind === "pat" ? "comforted" : "highfive"; a.actionT = 0; b.actionT = 0;
      if (kind === "highfive") later(0.95, () => burst(a.handWorld(1).lerp(b.handWorld(1), 0.5), "#FFD86B", 22));
      else for (let n = 0; n < 6; n++) later(0.4 + n * 0.42, () => burst(headTop(b), "#FF9FBF", 2, heartTex));
    } })); };
  go(a, pa, b); go(b, pb, a);
}
function separate() {
  const all = [...robots, pres];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    const min = (a.president || b.president) ? 1.0 : (a.partner === b ? 0.7 : 0.82);
    const d = new THREE.Vector2().subVectors(b.pos, a.pos); const L = d.length();
    if (L > 1e-4 && L < min) { d.multiplyScalar((min - L) / L / 2); if (!a.president) a.pos.sub(d); if (!b.president) b.pos.add(d); a.sync(); b.sync(); }
  }
}
function stepPhase(dt) {
  phaseT += dt;
  if (phase === "roam" && (phaseT > 10 || (pendingSay && phaseT > 0.3))) startGather();
  else if (phase === "gather" && phaseT > 1 && (robots.every((r) => !r.target) || phaseT > 7)) startSpeak();
  else if (phase === "speak" && phaseT > 3.4) startReact();
  else if (phase === "react" && phaseT > 10.5) startRoam();
  if ((phase === "speak" || phase === "gather") && !pres.target) { pres.speakDir = (pres.speakDir || 0) + dt * 0.55; pres.face = pres.speakDir; }
  robots.forEach((r) => { if (r.partner === "party" && phase === "react") { r.danceA += dt * 0.8; r.goTo(r.danceCenter.x + Math.sin(r.danceA) * 1.2, r.danceCenter.y + Math.cos(r.danceA) * 1.2); r.action = "dance"; } });
  if (phase === "roam" && !pres.target && pres.pos.distanceTo(stages[stageKey].userData.president) > 0.1) {
    const p = stages[stageKey].userData.president; pres.goTo(p.x, p.y, (pp) => { pp.face = Math.PI; });
  }
  if (Math.random() < dt * 3) robots.forEach((r) => { if ((r.action === "doze" || r.action === "slumpRest") && Math.random() < 0.3) burst(headTop(r, 0.4), "#FFFFFF", 1, zTex, true); });
  if (Math.random() < dt * 2) robots.forEach((r) => { if (r.action === "dance" && Math.random() < 0.25) burst(headTop(r, 0.5), "#FFFFFF", 1, noteTex, true); });
}

// ------------------------------------------------------------------ 탭: 로봇 따라가기 + 뇌 들여다보기
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let follow = null, downAt = null, userDragging = false, camTween = null, followSnap = 0;
controls.addEventListener("start", () => { userDragging = true; });
controls.addEventListener("end", () => { setTimeout(() => (userDragging = false), 1500); });
canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const all = [...robots, pres];
  const hits = ray.intersectObjects(all.map((x) => x.root), true);
  if (hits.length) { const o = hits[0].object; follow = all.find((x) => { let p = o; while (p) { if (p === x.root) return true; p = p.parent; } return false; }); followSnap = 30; showCard(follow); }
});
const card = $("card");
const STYLE_NAMES = roster.styles;
function showCard(r) {
  if (!r) { card.classList.remove("open"); return; }
  const i = robots.indexOf(r);
  if (r.president) {
    card.innerHTML = `<div class="ch"><b>대통령</b> <span class="sub">교실을 이끄는 로봇 · 반 분위기를 읽고 말을 골라요</span><button id="unfollow">✕</button></div>
      <div class="row">지금: ${esc(ACTION_NAMES[r.action] || r.action)}</div>`;
  } else {
    const st = roster.students[i];
    const seat = ev && ev.seats ? ev.seats[i] : null;
    const bias = (seat && seat.bias && seat.bias.length) ? seat.bias : st.bias;
    const bars = STYLE_NAMES.map((nm, k) => `<div class="bar"><span>${esc(nm)}</span><i><b style="width:${(Math.max(0, Math.min(1, (bias[k] + 3) / 6)) * 100).toFixed(0)}%;background:${STYLE_COLORS[k]}"></b></i></div>`).join("");
    const ex = seat ? seat.experts.map((x) => `<span class="chip"><i style="background:${STYLE_COLORS[x.s]}"></i>${esc(STYLE_NAMES[x.s])} ${(x.g * 100).toFixed(0)}%</span>`).join("") : "";
    const doing = phase === "roam" ? (FREE_NAMES[r.freeDo] || "돌아다니기") + (r.freeWith != null && robots[r.freeWith] ? ` (${esc(robots[r.freeWith].name)})` : "") : (ACTION_NAMES[r.action] || r.action);
    card.innerHTML = `<div class="ch"><b>${esc(r.name)}</b> <span class="sub">${esc(st.trait)}</span><button id="unfollow">✕</button></div>
      <div class="row">지금 <b>${esc(r.stateName || "평온")}</b> · ${esc(doing)}${seat && seat.remembered ? " · 📌 배운 말" : ""}</div>
      ${seat ? `<div class="row sub">답한 전문가(6명 중 2명): ${ex} · 옛 뇌라면 <b>${esc(ev.old.name)}</b></div>` : ""}
      <div class="bars">${bars}</div>`;
  }
  card.classList.add("open");
  $("unfollow").onclick = () => { follow = null; card.classList.remove("open"); };
}
const ACTION_NAMES = { idle: "두리번", listen: "귀 기울이기", cheer: "통통 뛰며 만세", wave: "손 흔들기", shy: "얼굴 가리기", crossed: "팔짱", curious: "갸우뚱", hungry: "배 문지르기",
  doze: "꾸벅꾸벅", slumpRest: "쿠션에 기대기", sad: "어깨 축", surprise: "깜짝 뒤로", focus: "몰두", bow: "고개 숙여 사과", dance: "춤", wary: "경계", calm: "두 손 모으기",
  talk: "손짓하며 말하기", explain: "가리키며 가르치기", highfive: "하이파이브", pat: "토닥토닥", comforted: "위로받기" };

// ------------------------------------------------------------------ 버튼
document.querySelectorAll("[data-stage]").forEach((b) => b.addEventListener("click", () => { setStage(b.dataset.stage); resetPositions(); startRoam(); }));
$("play").onclick = (e) => { playing = !playing; e.currentTarget.textContent = playing ? "⏸" : "▶"; };
$("cam").onclick = () => { follow = null; card.classList.remove("open"); camTween = { pos: new THREE.Vector3(0, 7.2, 10.8), tgt: new THREE.Vector3(0, 0.6, 0.4) }; };
$("mic").onclick = () => { const o = !$("sayRow").classList.contains("open"); openSay(o); if (o) focusSay(); };
// ---- 🎤 바로 음성 입력 → 입력칸에만 넣는다. 맞으면 "말하기", 틀리면 입력칸을 눌러 키보드로 고친다 ----
function openSay(o) { $("sayRow").classList.toggle("open", o); $("mic").classList.toggle("on", o); }
function focusSay() { const t = $("sayText"); t.focus(); const n = t.value.length; try { t.setSelectionRange(n, n); } catch (e) {} if (window.Brain && window.Brain.showKeyboard) setTimeout(() => window.Brain.showKeyboard(), 120); }
window.onVoice = (text) => {
  $("voice").classList.remove("on");
  if (!text) return; // 취소
  openSay(true); $("sayText").value = text; $("sayText").blur(); // 키보드는 띄우지 않는다 — 고칠 때 입력칸을 누르면 뜬다
};
window.onVoiceError = (msg) => { $("voice").classList.remove("on"); openSay(true); focusSay(); showErr(msg); };
$("voice").onclick = () => {
  if (window.Brain && window.Brain.voice) { $("voice").classList.add("on"); window.Brain.voice(); return; }
  // PC 미리보기: 브라우저 음성 인식이 있으면 쓰고, 없으면 입력칸만 연다
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { openSay(true); focusSay(); return; }
  const r = new SR(); r.lang = "ko-KR"; r.onresult = (e) => window.onVoice(e.results[0][0].transcript); r.onerror = () => window.onVoice(null);
  $("voice").classList.add("on"); r.start();
};

function sayNow() {
  const t = $("sayText").value.trim(); if (!t) return;
  try { pendingSay = brain.say(t); } catch (e) { showErr(e.message); return; }
  $("sayText").value = ""; $("sayText").blur(); openSay(false);
  if (!playing) { playing = true; $("play").textContent = "⏸"; } // 음성 입력하느라 멈췄으면 다시 이어서
  if (phase === "roam") startGather();
  else if (phase === "react") startGather();
  ui.line.innerHTML = "🗣 내가 대통령 대신 말할게요…";
}
$("sayBtn").onclick = sayNow;
$("sayText").addEventListener("keydown", (e) => { if (e.key === "Enter") sayNow(); });
// 카메라 구멍 비키기: 앱이 알려 준 여백만큼 글자·버튼을 안쪽으로(그림은 그대로 끝까지)
window.applyCut = () => {
  let v = [0, 0, 0, 0];
  try { if (window.Brain && window.Brain.cutout) v = String(window.Brain.cutout()).split(",").map((x) => parseInt(x, 10) || 0); } catch (e) {}
  const st = document.documentElement.style;
  ["l", "t", "r", "b"].forEach((k, i) => st.setProperty("--cut-" + k, v[i] + "px"));
};
window.applyCut();
// ---- 전체 화면(앱: 시스템 줄까지 숨김 / 미리보기: 브라우저 전체 화면). 고른 상태를 기억한다 ----
function fullOn() { try { return window.Brain && window.Brain.isFullscreen ? window.Brain.isFullscreen() : !!document.fullscreenElement; } catch (e) { return false; } }
function setFull(on) {
  if (window.Brain && window.Brain.setFullscreen) { window.Brain.setFullscreen(on); setTimeout(window.applyCut, 400); }
  else if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  try { localStorage.setItem("rb-full", on ? "1" : "0"); } catch (e) {}
  $("full").classList.toggle("on", on);
}
$("full").onclick = () => setFull(!fullOn());
try { if (localStorage.getItem("rb-full") === "1" && window.Brain && window.Brain.setFullscreen) setFull(true); } catch (e) {}
window.onBack = () => { if (card.classList.contains("open")) { follow = null; card.classList.remove("open"); return true; } if ($("sayRow").classList.contains("open")) { $("mic").click(); return true; } return false; };
window.pauseClass = () => { playing = false; $("play").textContent = "▶"; };

// ------------------------------------------------------------------ 루프
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? 55 : 42; camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
setStage(stageKey); resetPositions(); resize(); startRoam();
$("ticker").textContent = `학생 ${roster.students.length}명 · 뇌 파라미터 ${roster.params.toLocaleString()}개${brain.live ? "" : " · 미리보기"}`;
const clock = new THREE.Clock();
function tick(dt) {
  simT += dt; runTimers(); stepPhase(dt);
  robots.forEach((r) => r.update(dt, simT)); pres.update(dt, simT);
  separate(); updateSparks(dt);
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (playing) tick(dt);
  if (follow) followCam();
  if (camTween) { camera.position.lerp(camTween.pos, 0.07); controls.target.lerp(camTween.tgt, 0.07); if (camera.position.distanceTo(camTween.pos) < 0.05) camTween = null; }
  controls.update();
  // 카메라 바로 앞 로봇의 이름표는 숨긴다(화면을 가리지 않게)
  for (const r of robots) r.label.visible = camera.position.distanceTo(r.root.position) > 3.2;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function followCam(snap) {
  {
    const p = follow.root.position, sc = follow.president ? 1.38 : 1;
    const head = new THREE.Vector3(p.x, p.y + 1.15 * sc, p.z);
    const front = new THREE.Vector3(Math.sin(follow.heading), 0, Math.cos(follow.heading));
    // 둘러선 친구들 머리 위로, 얼굴을 살짝 내려다보는 자리(짝과 마주 보면 옆으로 더 비켜 선다)
    const paired = follow.partner && follow.partner !== "party";
    let camWant;
    if (paired) {
      // 짝과 마주 보는 중: 둘을 옆에서 비스듬히 — 두 얼굴이 다 보이게, 둘 사이를 바라본다
      const q = follow.partner.root.position;
      head.set((p.x + q.x) / 2, p.y + 1.1, (p.z + q.z) / 2);
      const right = new THREE.Vector3(front.z, 0, -front.x);
      camWant = head.clone().addScaledVector(right, 2.1).addScaledVector(front, 0.2).add(new THREE.Vector3(0, 2.5, 0));
    } else {
      camWant = head.clone().addScaledVector(front, 2.9 * sc).add(new THREE.Vector3(front.z * 0.5, 1.75 * sc, -front.x * 0.5));
    }
    if (snap) { camera.position.copy(camWant); controls.target.copy(head); return; }
    if (!userDragging) camera.position.lerp(camWant, followSnap > 0 ? 0.25 : 0.08);
    followSnap = Math.max(0, followSnap - 1);
    controls.target.lerp(head, 0.1);
    if (Math.random() < 0.04) showCard(follow);
  }
}
requestAnimationFrame(frame);

// 화면 확인용(헤드리스 브라우저): 시간을 빨리 감고 카메라를 옮긴다
window.__ff = (sec) => { for (let i = 0; i < sec * 30; i++) tick(1 / 30); };
window.__cam = (px, py, pz, tx, ty, tz) => { camTween = null; follow = null; camera.position.set(px, py, pz); controls.target.set(tx, ty, tz); controls.update(); };
window.__follow = (name, snap) => { follow = [...robots, pres].find((r) => r.name === name) || null; followSnap = 30; if (follow) { showCard(follow); if (snap) { camTween = null; followCam(true); controls.update(); } } };
window.__state = () => ({ phase, tick: ev ? ev.tick : 0, acts: robots.map((r) => r.action), free: robots.map((r) => r.freeDo) });
window.__setStage = (k) => { setStage(k); resetPositions(); startRoam(); };
