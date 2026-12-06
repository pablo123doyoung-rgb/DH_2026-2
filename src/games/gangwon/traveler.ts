/**
 * 꿈속 주인공(남색 조끼·연베이지 도포·회보라 머리띠·등 봇짐)을 관절 단위로 그린다.
 * 프롤로그 원화와 같은 의상 규칙을 따르며, 모든 포즈가 한 골격을 공유해 프레임 간 외형이 바뀌지 않는다.
 */
export type Pose = 'idle' | 'run' | 'rise' | 'fall' | 'land' | 'hit' | 'cheer';
export interface TravelerState { pose: Pose; phase: number; t: number; squash: number; light: string }

const C = {
  robe: '#e6dcc6', robeShade: '#b9ab92', vest: '#34405e', vestShade: '#232c45', pants: '#d8ccb3', pantsShade: '#a99a80',
  skin: '#e7bb98', skinShade: '#c0896c', hair: '#1d1c25', band: '#8f8296', bandDark: '#6b5f73', strap: '#7a5a3c',
  bundle: '#a18467', bundleShade: '#7c624a', shoe: '#2a2a31', line: 'rgba(24,26,38,.72)',
};

type V = [number, number];
const polar = (o: V, len: number, ang: number): V => [o[0] + Math.sin(ang) * len, o[1] + Math.cos(ang) * len];

function limb(c: CanvasRenderingContext2D, a: V, b: V, d: V, w1: number, w2: number, fill: string, shade: string) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = C.line; c.lineWidth = w1 + 2.2;
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.stroke();
  c.strokeStyle = fill; c.lineWidth = w1;
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  c.lineWidth = w2; c.beginPath(); c.moveTo(...b); c.lineTo(...d); c.stroke();
  c.strokeStyle = shade; c.lineWidth = Math.max(1.5, w2 * .32);
  c.beginPath(); c.moveTo(b[0] - 1, b[1] + 1); c.lineTo(d[0] - 1, d[1]); c.stroke();
}

function legAngles(pose: Pose, p: number, back: boolean): [number, number] {
  const s = back ? Math.PI : 0;
  switch (pose) {
    case 'run': {
      const a = Math.sin(p + s);
      const thigh = a * .95;
      const knee = .18 + Math.max(0, Math.cos(p + s)) * 1.45;
      return [thigh, thigh - knee];
    }
    case 'rise': return back ? [-.45, -1.65] : [.95, -.55];
    case 'fall': return back ? [-.2, -.75] : [.55, .05];
    case 'land': return back ? [-.35, -1.1] : [.6, -.6];
    case 'hit': return back ? [-.25, -.6] : [.15, -.25];
    case 'cheer': return back ? [-.12, -.2] : [.12, .02];
    default: return back ? [-.08, -.12] : [.08, 0];
  }
}
function armAngles(pose: Pose, p: number, back: boolean): [number, number] {
  const s = back ? Math.PI : 0;
  switch (pose) {
    case 'run': { const a = -Math.sin(p + s) * 1.05; return [a, a + 1.25]; }
    case 'rise': return back ? [-1.9, -1.2] : [2.3, 2.9];
    case 'fall': return back ? [-1.4, -.6] : [1.8, 2.2];
    case 'land': return back ? [-.7, .1] : [.9, 1.9];
    case 'hit': return back ? [-2.2, -1.6] : [-1.9, -1.1];
    case 'cheer': return back ? [2.7, 2.9] : [2.9, 3.1];
    default: return back ? [-.12, .2] : [.15, .5];
  }
}

export function drawTraveler(c: CanvasRenderingContext2D, x: number, foot: number, s: TravelerState) {
  const { pose, phase: p, t } = s;
  const running = pose === 'run';
  const bob = running ? -Math.abs(Math.sin(p)) * 3.2 : pose === 'idle' ? Math.sin(t * 2) * .8 : 0;
  const lean = running ? .2 : pose === 'rise' ? .12 : pose === 'fall' ? .05 : pose === 'hit' ? -.28 : pose === 'land' ? .3 : 0;
  c.save();
  c.translate(x, foot);
  c.scale(1 + s.squash * .5, 1 - s.squash);
  c.translate(-x, -foot);
  const hip: V = [x, foot - 44 + bob - (pose === 'land' ? 4 : 0)];
  const shoulder: V = [hip[0] + Math.sin(lean) * 31, hip[1] - Math.cos(lean) * 31];
  const neck: V = [shoulder[0] + Math.sin(lean) * 4, shoulder[1] - 4];
  const head: V = [neck[0] + Math.sin(lean) * 9 + 1, neck[1] - 10];

  const leg = (back: boolean) => {
    const [ta, ka] = legAngles(pose, p, back);
    const knee = polar(hip, 23, ta), ankle = polar(knee, 22, ka);
    c.save(); if (back) c.globalAlpha *= .86;
    limb(c, hip, knee, ankle, 11, 8.5, back ? C.pantsShade : C.pants, back ? '#8b7d66' : C.pantsShade);
    c.fillStyle = C.shoe; c.strokeStyle = C.line; c.lineWidth = 1;
    c.beginPath(); c.ellipse(ankle[0] + 4, ankle[1] + 1, 7, 3.4, Math.min(.5, Math.max(-.5, ka * .3)), 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();
  };
  const arm = (back: boolean) => {
    const [ua, fa] = armAngles(pose, p, back);
    const sh: V = [shoulder[0] + (back ? -2 : 2), shoulder[1] + 3];
    const elbow = polar(sh, 16, ua), hand = polar(elbow, 15, fa);
    c.save(); if (back) c.globalAlpha *= .86;
    limb(c, sh, elbow, hand, 10, 9, back ? C.robeShade : C.robe, back ? '#9d8f78' : C.robeShade);
    c.fillStyle = C.skin; c.strokeStyle = C.line; c.lineWidth = 1;
    c.beginPath(); c.arc(...polar(hand, 2.5, fa), 3.6, 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();
  };

  // 바람에 날리는 머리띠 끈 (맨 뒤)
  const wind = running || pose === 'rise' || pose === 'fall' ? 1 : .35;
  const knot: V = [head[0] - 9, head[1] - 3];
  for (let k = 0; k < 2; k++) {
    c.strokeStyle = k ? C.bandDark : C.band; c.lineWidth = 3.4 - k; c.lineCap = 'round';
    c.beginPath(); c.moveTo(...knot);
    const len = 22 + k * 5;
    for (let i = 1; i <= 6; i++) {
      const f = i / 6;
      const wave = Math.sin(t * 11 + f * 5 + k * 1.7) * 4 * f * wind;
      c.lineTo(knot[0] - len * f * (.55 + .45 * wind), knot[1] + f * (9 - 6 * wind) + wave + k * 3);
    }
    c.stroke();
  }

  leg(true);
  arm(true);

  // 봇짐: 등 뒤에서 몸과 함께 흔들린다
  c.save();
  const bag: V = [shoulder[0] - 13 + Math.sin(lean) * -2, shoulder[1] + 12 + (running ? Math.sin(p * 2) * 1.2 : 0)];
  c.fillStyle = C.bundle; c.strokeStyle = C.line; c.lineWidth = 1.2;
  c.beginPath(); c.ellipse(bag[0], bag[1], 10.5, 12.5, lean - .2, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = C.bundleShade;
  c.beginPath(); c.ellipse(bag[0] - 3, bag[1] + 4, 6, 6.5, lean, 0, Math.PI * 2); c.fill();
  c.fillStyle = C.bundle; c.beginPath(); c.ellipse(bag[0] + 2, bag[1] - 12, 4.6, 3.2, .4, 0, Math.PI * 2); c.fill(); c.stroke();
  c.restore();

  // 도포 자락: 엉덩이 아래로 펄럭인다
  const flap = running ? Math.sin(p * 2) * 3 : pose === 'fall' ? -5 : pose === 'rise' ? 4 : 0;
  c.fillStyle = C.robe; c.strokeStyle = C.line; c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(shoulder[0] - 9, shoulder[1] + 6);
  c.lineTo(hip[0] - 12, hip[1] - 2);
  c.quadraticCurveTo(hip[0] - 20 - wind * 6, hip[1] + 14 + flap, hip[0] - 15 - wind * 10, hip[1] + 22 + flap);
  c.lineTo(hip[0] + 5, hip[1] + 17);
  c.quadraticCurveTo(hip[0] + 13, hip[1] + 6, hip[0] + 10, hip[1] - 4);
  c.lineTo(shoulder[0] + 9, shoulder[1] + 5);
  c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = C.robeShade; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(hip[0] - 6, hip[1] + 2); c.quadraticCurveTo(hip[0] - 11, hip[1] + 12, hip[0] - 9 - wind * 6, hip[1] + 19 + flap); c.stroke();

  // 남색 조끼(배자)
  c.fillStyle = C.vest; c.strokeStyle = C.line; c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(shoulder[0] - 9, shoulder[1] + 2);
  c.quadraticCurveTo(shoulder[0] - 12, (shoulder[1] + hip[1]) / 2, hip[0] - 11, hip[1] + 3);
  c.lineTo(hip[0] + 9, hip[1] + 2);
  c.quadraticCurveTo(shoulder[0] + 12, (shoulder[1] + hip[1]) / 2, shoulder[0] + 8, shoulder[1] + 1);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = C.vestShade;
  c.beginPath(); c.moveTo(shoulder[0] - 9, shoulder[1] + 4); c.quadraticCurveTo(shoulder[0] - 11, hip[1] - 10, hip[0] - 10, hip[1] + 2); c.lineTo(hip[0] - 4, hip[1] + 2); c.quadraticCurveTo(shoulder[0] - 5, hip[1] - 12, shoulder[0] - 3, shoulder[1] + 4); c.fill();
  // 깃과 허리끈
  c.strokeStyle = C.robe; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(shoulder[0] - 2, shoulder[1] + 1); c.lineTo(shoulder[0] + 5, shoulder[1] + 11); c.stroke();
  c.strokeStyle = C.strap; c.lineWidth = 3;
  c.beginPath(); c.moveTo(shoulder[0] + 7, shoulder[1] + 2); c.lineTo(hip[0] - 9, hip[1] - 4); c.stroke();

  leg(false);

  // 머리
  c.fillStyle = C.skin; c.strokeStyle = C.line; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(neck[0] - 3, neck[1] + 4); c.lineTo(neck[0] - 2, neck[1] - 4); c.lineTo(neck[0] + 4, neck[1] - 4); c.lineTo(neck[0] + 4, neck[1] + 4); c.fill();
  c.beginPath(); c.ellipse(head[0], head[1], 9.8, 11, lean * .5, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = C.skinShade; c.beginPath(); c.ellipse(head[0] - 2.5, head[1] + 2, 2.2, 3, 0, 0, Math.PI * 2); c.fill();
  // 머리카락과 상투
  c.fillStyle = C.hair;
  c.beginPath();
  c.moveTo(head[0] + 8.5, head[1] - 4);
  c.quadraticCurveTo(head[0] + 6, head[1] - 13, head[0] - 3, head[1] - 12);
  c.quadraticCurveTo(head[0] - 12, head[1] - 10, head[0] - 10.5, head[1] + 4);
  c.lineTo(head[0] - 7, head[1] + 7);
  c.quadraticCurveTo(head[0] - 5, head[1] - 2, head[0] + 1, head[1] - 4);
  c.closePath(); c.fill();
  c.beginPath(); c.ellipse(head[0] - 4, head[1] - 14, 5.3, 4.6, -.3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1;
  c.beginPath(); c.arc(head[0] - 4, head[1] - 15, 3, Math.PI * 1.1, Math.PI * 1.7); c.stroke();
  // 머리띠
  c.strokeStyle = C.band; c.lineWidth = 3.2; c.lineCap = 'butt';
  c.beginPath(); c.ellipse(head[0], head[1] - 2, 10.2, 3.2, lean * .5 - .08, Math.PI * .9, Math.PI * 2.08); c.stroke();
  // 얼굴: 눈과 입은 포즈에 따라 바뀐다
  c.fillStyle = C.hair;
  if (pose === 'hit') {
    c.strokeStyle = C.hair; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(head[0] + 3.5, head[1] - 1); c.lineTo(head[0] + 7, head[1] + 1); c.stroke();
  } else {
    c.beginPath(); c.ellipse(head[0] + 5, head[1] + .2, 1.2, pose === 'cheer' ? .7 : 1.6, 0, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = 'rgba(70,40,34,.7)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(head[0] + 4.5, head[1] + 6); c.quadraticCurveTo(head[0] + 6.5, head[1] + (pose === 'cheer' ? 8 : 6.6), head[0] + 8, head[1] + 5.5); c.stroke();

  arm(false);

  // 역광: 장면의 주광 색으로 등·머리 윤곽만 얇게 밝혀 배경 조명과 맞춘다
  c.globalAlpha *= .55;
  c.strokeStyle = s.light; c.lineWidth = 1.6; c.lineCap = 'round';
  c.beginPath(); c.arc(head[0], head[1], 11.2, -Math.PI * .95, -Math.PI * .45); c.stroke();
  c.beginPath(); c.moveTo(shoulder[0] - 10, shoulder[1] + 4); c.quadraticCurveTo(shoulder[0] - 13, (shoulder[1] + hip[1]) / 2, hip[0] - 12, hip[1]); c.stroke();
  c.restore();
}
