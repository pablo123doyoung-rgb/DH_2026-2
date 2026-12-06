import type { Art } from './art';
import {
  encounterX, FINALE_CARD, ground, hazardShapes, HazardKind, jumpWindow, PHYSICS_END, playerX, sceneAt, scenes, speed,
} from './data';
import type { Obstacle, Run } from './engine';
import { drawTraveler, type Pose } from './traveler';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
const tau = Math.PI * 2;
type Brush = CanvasRenderingContext2D;

/** 장면별 주광·그림자 색. 캐릭터·장애물·안개가 같은 조명을 공유한다. */
const light = [
  { key: '#ffc98a', shade: '#2a2d44', mist: '#f3c9b0', rockTop: '#a69a8c', rockBase: '#3a3946', wave: ['#d9ecea', '#7fb6c2', '#355d78'] },
  { key: '#cfe9e2', shade: '#24394a', mist: '#c9e1df', rockTop: '#93a49c', rockBase: '#2e4248', wave: ['#e1f2ee', '#8cc7c5', '#3b6f84'] },
  { key: '#dcefcf', shade: '#22383b', mist: '#d2e4cf', rockTop: '#909d86', rockBase: '#2b3e3a', wave: ['#e3f0e4', '#8ebfb4', '#35686d'] },
  { key: '#d8d2ff', shade: '#1a2238', mist: '#b9b9de', rockTop: '#7d8098', rockBase: '#1f2438', wave: ['#e8ecff', '#7f95c4', '#2a3b66'] },
];

function vista(c: Brush, image: HTMLImageElement, width: number, t: number, alpha = 1) {
  if (!ready(image) || alpha <= 0) return;
  const scale = Math.max(width / image.naturalWidth, 540 / image.naturalHeight) * 1.06;
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  const x = -(w - width) * (.2 + .6 * ((t * .011) % 1 < .5 ? (t * .011) % 1 * 2 : 2 - (t * .011) % 1 * 2));
  c.save(); c.globalAlpha = alpha;
  c.drawImage(image, x, (540 - h) * .45, w, h); c.restore();
}
function moonlitSea(c: Brush, image: HTMLImageElement, width: number, opacity: number) {
  if (!ready(image)) return;
  const sw = image.naturalWidth, sh = image.naturalHeight;
  const dw = width * 1.025, scale = dw / sw, x = (width - dw) / 2;
  const upper = Math.round(sh * .22), sea = Math.round(sh * .535);
  const top = 152 - sh * .13 * scale;
  const middle = top + upper * scale;
  const horizon = Math.max(341, middle + 36);
  c.save(); c.globalAlpha = opacity;
  if (top > 0) { c.save(); c.translate(0, top); c.scale(1, -1); c.drawImage(image, 0, 0, sw, sh * .035, x, 0, dw, top + 1); c.restore(); }
  c.drawImage(image, 0, 0, sw, upper, x, top, dw, upper * scale + .5);
  c.drawImage(image, 0, upper, sw, sea - upper, x, middle, dw, horizon - middle + .5);
  c.drawImage(image, 0, sea, sw, sh - sea, x, horizon, dw, Math.max(1, 541 - horizon));
  c.restore();
}
function circle(c: Brush, x: number, y: number, r: number, color: string) {
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
}
/** 중경: 천천히 흐르는 해무 띠. 원경(그림)과 근경(길) 사이에 깊이를 만든다. */
function mist(c: Brush, w: number, d: number, color: string, alpha: number) {
  c.save();
  for (let layer = 0; layer < 2; layer++) {
    const off = (d * (.18 + layer * .14)) % 640;
    c.globalAlpha = alpha * (layer ? .55 : .35);
    c.fillStyle = color;
    for (let x = -off - 320; x < w + 320; x += 640) {
      const y = 366 + layer * 22;
      c.beginPath();
      c.ellipse(x + 160, y, 260, 15 + layer * 5, 0, 0, tau);
      c.ellipse(x + 470, y + 8, 200, 11 + layer * 4, 0, 0, tau);
      c.fill();
    }
  }
  c.restore();
}
function drawWater(c: Brush, t: number, w: number, scene: number, calm: number) {
  c.save();
  const fast = scene === 2 ? 39 : scene === 3 ? 24 - calm * 21 : 6;
  c.lineWidth = .9;
  for (let i = 0; i < 24; i++) {
    const x = ((i * 113.17 - t * fast + w * 1000) % (w + 90)) - 45;
    const y = 315 + (i * 29.7) % 90 + 1.8 * Math.sin(t * .9 + i);
    const len = 7 + (i * 7) % 38;
    c.strokeStyle = 'rgba(232,247,230,' + .2 * (.6 + .4 * Math.sin(t + i)) + ')';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y - 1.7, x + len, y); c.stroke();
  }
  c.restore();
}
function groundLayer(c: Brush, img: HTMLImageElement, width: number, d: number) {
  if (!ready(img)) return;
  const off = d % 960;
  for (let x = -off; x <= width; x += 960) c.drawImage(img, x, ground - 13, 961, 125);
}
/** 근경: 길보다 빠르게 지나가는 풀과 갈대. */
function foreground(c: Brush, width: number, d: number, shade: string) {
  c.save();
  c.strokeStyle = shade; c.globalAlpha = .72; c.lineCap = 'round';
  const gap = 170;
  const off = (d * 1.35) % gap;
  for (let i = -1; i < Math.ceil(width / gap) + 1; i++) {
    const x = i * gap - off, seed = (i + Math.floor(d * 1.35 / gap)) * 7.31;
    const tall = 14 + (Math.abs(Math.sin(seed)) * 16);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, 541); c.quadraticCurveTo(x - 6, 541 - tall * .6, x - 12, 541 - tall);
    c.moveTo(x + 3, 541); c.quadraticCurveTo(x + 4, 541 - tall * .7, x + 11, 541 - tall * 1.15);
    c.moveTo(x + 6, 541); c.quadraticCurveTo(x + 12, 541 - tall * .4, x + 20, 541 - tall * .55);
    c.stroke();
  }
  c.restore();
}

/* ---------------- 장애물 ---------------- */
function seeded(n: number) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
function rock(c: Brush, x: number, scene: number, seed: number, faded: boolean) {
  const L = light[scene], { drawW: w, drawH: h } = hazardShapes.ROCK;
  c.save(); c.globalAlpha = faded ? .45 : 1;
  c.fillStyle = 'rgba(10,16,24,.32)';
  c.beginPath(); c.ellipse(x, ground + 3, w * .58, 6, 0, 0, tau); c.fill();
  const pts: [number, number][] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    const r = .82 + seeded(seed + i) * .2;
    const px = x + Math.cos(a) * w / 2 * r;
    const py = ground + 2 + Math.sin(a) * h * r * (i === 0 || i === n ? 0 : 1);
    pts.push([px, Math.min(ground + 3, py)]);
  }
  const g = c.createLinearGradient(x - w / 3, ground - h, x + w / 3, ground);
  g.addColorStop(0, L.rockTop); g.addColorStop(.55, L.rockBase); g.addColorStop(1, '#141a24');
  c.fillStyle = g; c.strokeStyle = 'rgba(14,18,28,.85)'; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.closePath(); c.fill(); c.stroke();
  // 면 분할과 역광 하이라이트
  c.strokeStyle = 'rgba(16,20,30,.45)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(pts[3][0], pts[3][1]); c.lineTo(x + 2, ground - 8); c.moveTo(pts[6][0], pts[6][1]); c.lineTo(x + 10, ground - 14); c.stroke();
  c.strokeStyle = L.key; c.globalAlpha *= .7; c.lineWidth = 2;
  c.beginPath(); c.moveTo(...pts[4]); c.lineTo(...pts[5]); c.lineTo(...pts[6]); c.lineTo(...pts[7]); c.stroke();
  // 이끼
  c.globalAlpha = faded ? .3 : .75; c.fillStyle = '#5d6c4c';
  c.beginPath(); c.ellipse(pts[4][0] - 2, pts[4][1] + 3, 8, 3, -.3, 0, tau); c.fill();
  c.restore();
}
function wave(c: Brush, x: number, kind: HazardKind, scene: number, t: number, faded: boolean) {
  const L = light[scene], { drawW: w, drawH: h } = hazardShapes[kind];
  const sway = Math.sin(t * 6 + x * .02) * 2;
  c.save(); c.globalAlpha = faded ? .45 : 1;
  const g = c.createLinearGradient(0, ground - h, 0, ground);
  g.addColorStop(0, L.wave[0]); g.addColorStop(.35, L.wave[1]); g.addColorStop(1, L.wave[2]);
  c.fillStyle = g; c.strokeStyle = 'rgba(20,40,64,.75)'; c.lineWidth = 1.4;
  // 왼쪽(플레이어 방향)으로 말려드는 물마루
  c.beginPath();
  c.moveTo(x + w / 2, ground + 3);
  c.quadraticCurveTo(x + w * .42, ground - h * .55, x + w * .1 + sway, ground - h);
  c.quadraticCurveTo(x - w * .28 + sway, ground - h * 1.04, x - w * .4 + sway, ground - h * .72);
  c.quadraticCurveTo(x - w * .3, ground - h * .78, x - w * .18 + sway, ground - h * .62);
  c.quadraticCurveTo(x - w * .32, ground - h * .3, x - w / 2, ground + 3);
  c.closePath(); c.fill(); c.stroke();
  // 물마루 거품
  c.fillStyle = L.wave[0];
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    circle(c, x - w * .38 + f * w * .5 + sway, ground - h * (.74 + Math.sin(f * Math.PI) * .26) + 2, 3.6 - f * 1.2 + Math.sin(t * 9 + i) * .6, L.wave[0]);
  }
  // 물보라
  c.globalAlpha *= .7;
  for (let i = 0; i < 5; i++) {
    const ph = (t * 1.6 + i * .2) % 1;
    circle(c, x - w * .4 - ph * 16 + sway, ground - h * .8 - Math.sin(ph * Math.PI) * 12, 1.8 * (1 - ph), L.wave[0]);
  }
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(x + w * .3, ground - 4); c.quadraticCurveTo(x + w * .15, ground - h * .5, x - w * .05 + sway, ground - h * .86); c.stroke();
  c.restore();
}
/**
 * 도약 지점: 실제 충돌 판정에서 계산한 '이 구간에서 뛰면 반드시 넘는' 거리를 지면에 표시한다.
 * 플레이어 발이 빛나는 띠 안에 들어왔을 때 뛰면 된다.
 */
function takeoff(c: Brush, x: number, o: Obstacle, strong: boolean, playerScreenX: number) {
  const [early, late] = jumpWindow(o.kind);
  const near = x - late * speed, far = x - early * speed;
  if (far < playerScreenX - 40 || o.touched) return;
  const inside = playerScreenX >= near && playerScreenX <= far;
  c.save();
  const g = c.createLinearGradient(near, 0, far, 0);
  const a = strong ? (inside ? .95 : .6) : (inside ? .55 : .26);
  g.addColorStop(0, 'rgba(255,236,190,0)');
  g.addColorStop(.18, 'rgba(255,236,190,' + a + ')');
  g.addColorStop(.82, 'rgba(255,236,190,' + a + ')');
  g.addColorStop(1, 'rgba(255,236,190,0)');
  // 밝은 지면에서도 보이도록 어두운 바탕 위에 금빛 띠를 겹친다
  c.fillStyle = 'rgba(20,24,34,' + (strong ? .45 : .25) + ')';
  c.beginPath(); c.ellipse((near + far) / 2, ground + 3, (far - near) / 2 + 3, 7, 0, 0, tau); c.fill();
  c.fillStyle = g;
  c.beginPath(); c.ellipse((near + far) / 2, ground + 3, (far - near) / 2, 4.5, 0, 0, tau); c.fill();
  if (strong) {
    c.fillStyle = 'rgba(255,240,205,' + (inside ? 1 : .7) + ')';
    for (let i = 0; i < 3; i++) {
      const cx = near + (far - near) * (.3 + i * .2);
      c.beginPath(); c.moveTo(cx - 4, ground - 9); c.lineTo(cx + 3, ground - 5); c.lineTo(cx - 4, ground - 1); c.closePath(); c.fill();
    }
  }
  if (strong) {
    c.strokeStyle = 'rgba(255,240,205,' + (inside ? .95 : .55) + ')'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(near, ground + 4); c.quadraticCurveTo((near + x) / 2, ground - 120, x, ground - hazardShapes[o.kind].drawH - 14); c.setLineDash([4, 6]); c.stroke();
  }
  c.restore();
}
function token(c: Brush, img: HTMLImageElement, x: number, y: number, color: string, t: number, size = 1) {
  const bobY = y + Math.sin(t * 3 + x * .01) * 4;
  c.save(); c.translate(x, bobY); c.scale(size, size);
  const halo = c.createRadialGradient(0, 0, 4, 0, 0, 44);
  halo.addColorStop(0, color + 'b0'); halo.addColorStop(1, color + '00');
  c.fillStyle = halo; c.fillRect(-44, -44, 88, 88);
  c.rotate(Math.sin(t * 1.4) * .12);
  circle(c, 0, 0, 18, 'rgba(24,40,52,.82)');
  c.strokeStyle = color; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, 18, 0, tau); c.stroke();
  if (ready(img)) c.drawImage(img, -15, -15, 30, 30);
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * tau / 3;
    circle(c, Math.cos(a) * 25, Math.sin(a) * 25, 1.6, color);
  }
  c.restore();
}

export function paint(canvas: HTMLCanvasElement, art: Art, r: Run, reduceMotion: boolean) {
  const c = canvas.getContext('2d');
  if (!c || !canvas.width || !canvas.height) return;
  const k = canvas.height / 540, w = canvas.width / k;
  const tutorial = r.status === 'tutorial' || r.status === 'ready';
  const t = tutorial ? 6 : r.time;
  const clock = r.clock, d = r.distance, scene = sceneAt(t);
  const anim = reduceMotion ? 0 : (tutorial ? r.practice : r.time);
  const x0 = w * .22, offset = x0 - playerX;
  const L = light[scene];
  c.setTransform(k, 0, 0, k, 0, 0);
  c.fillStyle = '#183344'; c.fillRect(0, 0, w, 540);
  const blend = tutorial ? 1 : clamp((t - scenes[scene].start) / .8);
  if (scene > 0 && blend < 1) vista(c, art.vistas[scene - 1], w, anim);
  vista(c, art.vistas[scene], w, anim, scene === 0 ? 1 : blend);
  const calm = clamp((t - 42.5) / 3);
  if (scene === 3 && calm > 0) moonlitSea(c, art.vistas[4], w, calm);
  if (scene === 0) {
    const sunY = 288 - 40 * clamp((t - 2) / 8);
    const shine = c.createRadialGradient(w * .64, sunY, 2, w * .64, sunY, 70);
    shine.addColorStop(0, '#ffdc9a80'); shine.addColorStop(1, '#ffe09c00'); c.fillStyle = shine; c.fillRect(w * .64 - 71, sunY - 71, 142, 142);
    c.save(); c.beginPath(); c.rect(0, 0, w, 286); c.clip(); circle(c, w * .64, sunY, 13, '#fff0b5'); c.restore();
  }
  if (!reduceMotion) drawWater(c, anim, w, scene, calm);
  mist(c, w, d, L.mist, scene === 3 ? .5 - calm * .3 : .45);

  c.save();
  if (!reduceMotion && t < r.hitUntil && r.status === 'playing') c.translate(Math.sin(anim * 90) * 2.4 * clamp((r.hitUntil - t) / .4), 0);
  if (!tutorial && scene > 0 && blend < 1) groundLayer(c, art.paths[scene - 1], w, d);
  c.save(); c.globalAlpha = tutorial || scene === 0 ? 1 : blend; groundLayer(c, art.paths[scene], w, d); c.restore();

  const showPhysics = tutorial || t < PHYSICS_END;
  if (showPhysics) {
    const list = r.activeObstacles;
    list.forEach((o, i) => {
      const x = encounterX(o.at, clock) + offset;
      if (x < -120 || x > w + 120) return;
      // 튜토리얼과 초반 3개는 비행 궤적까지 강하게, 이후에는 지면 띠만 은은하게 안내
      const strong = tutorial || i < 3;
      takeoff(c, x, o, strong, x0);
      if (o.kind === 'ROCK') rock(c, x, scene, Math.round(o.at * 10), o.touched);
      else wave(c, x, o.kind, scene, anim, o.touched);
    });
    for (const l of r.activeLights) {
      const x = encounterX(l.at, clock) + offset;
      if (!l.taken && x > -50 && x < w + 50) token(c, art.icons[l.icon], x, l.y, l.color, anim);
    }
  }

  // 캐릭터
  const lift = clamp((ground - r.foot) / 136);
  c.fillStyle = 'rgba(14,20,28,' + (.34 - .18 * lift) + ')';
  c.beginPath(); c.ellipse(x0, ground + 3, 22 - 9 * lift, 5 - 2 * lift, 0, 0, tau); c.fill();
  const sinceLand = clock - r.lastLand, sinceHit = clock - r.lastHit;
  let pose: Pose = 'run';
  if (r.status === 'ready') pose = 'idle';
  else if (r.status === 'cleared' || (!tutorial && t >= PHYSICS_END + 1.2 && r.grounded)) pose = 'cheer';
  else if (r.status === 'failed' || sinceHit < .35) pose = 'hit';
  else if (!r.grounded) pose = r.velocity < 0 ? 'rise' : 'fall';
  else if (sinceLand < .09) pose = 'land';
  const squash = pose === 'land' ? .1 * (1 - sinceLand / .09) : pose === 'rise' && clock - r.lastJump < .08 ? -.06 : 0;
  const stride = (d / 46) % tau;
  c.save();
  if (t < r.hitUntil && !tutorial) c.globalAlpha = .55 + .45 * Math.abs(Math.cos(anim * 22));
  if (tutorial && r.lastHit > 0 && clock < r.hitUntil) c.globalAlpha = .55 + .45 * Math.abs(Math.cos(anim * 22));
  drawTraveler(c, x0, r.foot, { pose, phase: stride, t: anim, squash, light: L.key });
  c.restore();
  // 착지 먼지
  if (!reduceMotion && sinceLand >= 0 && sinceLand < .35) {
    for (let i = 0; i < 6; i++) {
      const a = sinceLand / .35, dir = i % 2 ? 1 : -1;
      c.save(); c.globalAlpha = .4 * (1 - a);
      circle(c, x0 + dir * (8 + a * 22 + i * 2), ground - 2 - Math.sin(a * Math.PI) * 6, 2.6 - a * 1.6, '#d8cdb4');
      c.restore();
    }
  }
  c.restore();

  // 획득 링
  if (clock >= r.lastPickup && clock - r.lastPickup < .7 && r.pickupIndex >= 0) {
    const a = (clock - r.lastPickup) / .7;
    c.save(); c.globalAlpha = 1 - a; c.strokeStyle = scenes[r.pickupIndex].color; c.lineWidth = 2.4;
    c.beginPath(); c.arc(x0, r.foot - 46, 14 + 46 * a, 0, tau); c.stroke(); c.restore();
  }
  // 근경
  foreground(c, w, d, L.shade);
  // 결말: 네 빛이 모여 하나의 꽃잎으로
  if (!tutorial && t >= PHYSICS_END && t < FINALE_CARD + 1) {
    const f = clamp((t - PHYSICS_END) / 1.6), join = clamp((t - PHYSICS_END - 1.4) / 1.2);
    scenes.forEach((s, i) => {
      if (!r.collected.has(s.fragment) && !r.assisted.has(s.fragment)) return;
      const spread = (i - 1.5) * 60;
      const x = w * (.3 + .2 * f) + spread * (1 - join), y = 300 - 70 * f;
      token(c, art.icons[i], x, y, s.color, anim, (.75 + f * .2) * (1 - join * .6));
    });
    if (join > 0) {
      const g = c.createRadialGradient(w * .5, 230, 2, w * .5, 230, 120 * join);
      g.addColorStop(0, 'rgba(240,232,255,' + .8 * join + ')'); g.addColorStop(1, 'rgba(240,232,255,0)');
      c.fillStyle = g; c.fillRect(w * .5 - 130, 100, 260, 260);
    }
  }
  if (!tutorial && t < r.hitUntil) { c.fillStyle = 'rgba(140,47,41,' + (.16 * clamp((r.hitUntil - t) / .6)) + ')'; c.fillRect(0, 0, w, 540); }
}
