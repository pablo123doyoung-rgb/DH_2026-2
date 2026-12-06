export const stageInfo = {
  work: '관동별곡', title: '관동의 길',
  description: '동해안을 따라 달리며 관동의 네 풍경에 깃든 빛을 모으세요. 끝까지 달리면 연꽃 조각을 얻습니다.',
  controls: 'Space · ↑ · 클릭으로 점프 / Esc 일시정지',
};

export const stageData = {
  stageId: 'GW-01', title: stageInfo.title,
  work: { title: '관동별곡', author: '정철', year: 1580, genre: '기행가사', sourceUci: 'G001+KR08-4850000090803.D0.V00000297' },
  integrationRegion: 'gangwon',
  rewardId: 'GW_LOTUS_FRAGMENT',
  clearCondition: { reachFinish: true, heartsAboveZero: true, missedLightsRecoveredAtFinish: true },
} as const;

/* ---------- 물리 (게임 시간 1초 기준, 화면 좌표 540px 높이) ---------- */
export const ground = 430;
export const playerX = 211;
export const speed = 250;
export const JUMP_VELOCITY = 640;
export const GRAVITY = 1500;
export const PLAYER_HALF_WIDTH = 13;
export const PLAYER_HEIGHT = 78;
export const COYOTE = .1;
export const JUMP_BUFFER = .15;
export const HIT_GRACE = 1;
export const airTime = 2 * JUMP_VELOCITY / GRAVITY;
export const jumpHeight = (tau: number) => JUMP_VELOCITY * tau - GRAVITY / 2 * tau * tau;
export const encounterX = (at: number, clock: number) => playerX + (at - clock) * speed;

/* ---------- 장애물: 판정(w,h)은 그림(drawW,drawH)보다 작게 잡아 초보자에게 관대하게 ---------- */
export type HazardKind = 'ROCK' | 'WAVE_LOW' | 'WAVE_HIGH';
export const hazardShapes: Record<HazardKind, { w: number; h: number; drawW: number; drawH: number }> = {
  ROCK: { w: 36, h: 40, drawW: 62, drawH: 56 },
  WAVE_LOW: { w: 36, h: 42, drawW: 70, drawH: 60 },
  WAVE_HIGH: { w: 40, h: 58, drawW: 92, drawH: 82 },
};

/**
 * 장애물 중심이 플레이어에 도달하기 몇 초 전에 뛰어야 충돌하지 않는지 물리식으로 계산한다.
 * 반환값 [earliest, latest]: 이 구간 안에서 점프가 시작되면 반드시 넘는다.
 */
export function jumpWindow(kind: HazardKind): [number, number] {
  const { w, h } = hazardShapes[kind];
  const disc = JUMP_VELOCITY ** 2 - 2 * GRAVITY * h;
  const rise = (JUMP_VELOCITY - Math.sqrt(disc)) / GRAVITY;
  const fall = (JUMP_VELOCITY + Math.sqrt(disc)) / GRAVITY;
  const overlap = (PLAYER_HALF_WIDTH + w / 2) / speed;
  return [rise + overlap, fall - overlap];
}

export const scenes = [
  { start: 0, place: '의상대', short: '의상대', theme: '동해의 일출', line: '바다 끝에서 해가 오른다. 이 빛을 기억해 두자.', fragment: 'GW_SUNRISE', name: '일출의 빛', at: 10.6, y: 300, color: '#ffd492' },
  { start: 12, place: '경포대·경포호', short: '경포대', theme: '호수에 비친 달', line: '호수가 거울처럼 잔잔하다. 바닥까지 비칠 것 같아.', fragment: 'GW_WAVE', name: '잔물결', at: 21, y: 296, color: '#afeee0' },
  { start: 22.5, place: '죽서루·오십천', short: '죽서루', theme: '동해로 가는 물길', line: '오십천 물줄기가 풍경을 품고 바다로 흘러간다.', fragment: 'GW_WATERWAY', name: '물길', at: 32, y: 300, color: '#b4e1be' },
  { start: 33.5, place: '망양정', short: '망양정', theme: '풍랑 너머의 달', line: '풍랑이 잦아들자 바다 위로 흰 빛이 떠오른다.', fragment: 'GW_WHITE_LOTUS', name: '백련화의 빛', at: 45.6, y: 294, color: '#e6ddff' },
] as const;
export type FragmentId = typeof scenes[number]['fragment'];
export const sceneAt = (time: number) => time < scenes[1].start ? 0 : time < scenes[2].start ? 1 : time < scenes[3].start ? 2 : 3;

/** 장애물 배치: 장면이 진행될수록 간격이 좁아지고 높은 파도가 섞인다. 최소 간격 1.6초(체공 0.85초). */
export const hazards: readonly { at: number; kind: HazardKind }[] = [
  { at: 5.2, kind: 'ROCK' },
  { at: 8.4, kind: 'ROCK' },
  { at: 14.2, kind: 'WAVE_LOW' },
  { at: 16.8, kind: 'ROCK' },
  { at: 18.8, kind: 'WAVE_LOW' },
  { at: 24.6, kind: 'ROCK' },
  { at: 26.4, kind: 'ROCK' },
  { at: 28.2, kind: 'ROCK' },
  { at: 30.2, kind: 'WAVE_LOW' },
  { at: 35.4, kind: 'WAVE_LOW' },
  { at: 37.4, kind: 'WAVE_HIGH' },
  { at: 39.6, kind: 'WAVE_LOW' },
  { at: 41.6, kind: 'WAVE_HIGH' },
];

export const PHYSICS_END = 47.4;
export const FINALE_CARD = 49.6;
export const RUN_END = 56;
export const finishText = '정철은 관동 팔경을 유람하며 일출에서 포부를, 경포호에서 맑은 마음을, 오십천에서 임금을 향한 그리움을 노래했다. 망양정에서 바라본 달을 그는 ‘백련화’라 불렀다. 그 흰 꽃의 빛이 첫 번째 꽃잎이 된다.';
