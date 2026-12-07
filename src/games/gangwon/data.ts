export const stageInfo = {
  work: '관동별곡', title: '관동의 길',
  description: '점점 빨라지는 동해안 길을 달리며 관동의 네 풍경에 깃든 빛을 모으세요. 끝까지 달리면 연꽃 조각을 얻습니다.',
  controls: 'Space · ↑ · 클릭으로 점프(공중에서 한 번 더) / Esc 일시정지',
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
/** 시작 속도와 가속도. 길 끝에서는 시작보다 약 45% 빠르다. */
export const START_SPEED = 330;
export const ACCEL = 4.2;
export const JUMP_VELOCITY = 760;
export const AIR_JUMP_VELOCITY = 600;
export const GRAVITY = 2300;
export const PLAYER_HALF_WIDTH = 13;
export const PLAYER_HEIGHT = 78;
export const COYOTE = .09;
export const JUMP_BUFFER = .13;
export const HIT_GRACE = .9;
export const JUMP_PEAK = JUMP_VELOCITY ** 2 / (2 * GRAVITY);
export const speedAt = (t: number) => START_SPEED + ACCEL * Math.max(0, t);
export const distanceAt = (t: number) => START_SPEED * t + ACCEL * t * t / 2;
/** 장애물·빛은 시간 좌표(at)로 배치되고, 화면 위치는 누적 이동 거리 차이로 계산한다. */
export const encounterX = (at: number, clock: number) => playerX + distanceAt(at) - distanceAt(clock);

/* ---------- 장애물: 판정(w,h)은 그림(drawW,drawH)보다 작게 잡아 관대하게 ---------- */
export type HazardKind = 'ROCK' | 'WAVE_LOW' | 'WAVE_HIGH';
export const hazardShapes: Record<HazardKind, { w: number; h: number; drawW: number; drawH: number }> = {
  ROCK: { w: 36, h: 40, drawW: 62, drawH: 56 },
  WAVE_LOW: { w: 36, h: 42, drawW: 70, drawH: 60 },
  WAVE_HIGH: { w: 40, h: 58, drawW: 92, drawH: 82 },
};

/**
 * 장애물 중심이 플레이어에 도달하기 몇 초 전에 뛰어야 충돌하지 않는지 물리식으로 계산한다.
 * 반환값 [earliest, latest]: 이 구간 안에서 (한 번) 점프하면 반드시 넘는다.
 */
export function jumpWindow(kind: HazardKind, at: number): [number, number] {
  const { w, h } = hazardShapes[kind];
  const disc = JUMP_VELOCITY ** 2 - 2 * GRAVITY * h;
  const rise = (JUMP_VELOCITY - Math.sqrt(disc)) / GRAVITY;
  const fall = (JUMP_VELOCITY + Math.sqrt(disc)) / GRAVITY;
  const overlap = (PLAYER_HALF_WIDTH + w / 2) / speedAt(at);
  return [rise + overlap, fall - overlap];
}

export const scenes = [
  { start: 0, place: '의상대', short: '의상대', theme: '동해의 일출', line: '바다 끝에서 해가 오른다. 이 빛을 기억해 두자.', fragment: 'GW_SUNRISE', name: '일출의 빛', at: 8, y: 296, color: '#ffd492' },
  { start: 9, place: '경포대·경포호', short: '경포대', theme: '호수에 비친 달', line: '호수가 거울처럼 잔잔하다. 바닥까지 비칠 것 같아.', fragment: 'GW_WAVE', name: '잔물결', at: 16.6, y: 262, color: '#afeee0' },
  { start: 18, place: '죽서루·오십천', short: '죽서루', theme: '동해로 가는 물길', line: '오십천 물줄기가 풍경을 품고 바다로 흘러간다.', fragment: 'GW_WATERWAY', name: '물길', at: 25.5, y: 296, color: '#b4e1be' },
  { start: 27, place: '망양정', short: '망양정', theme: '풍랑 너머의 달', line: '풍랑이 잦아들자 바다 위로 흰 빛이 떠오른다.', fragment: 'GW_WHITE_LOTUS', name: '백련화의 빛', at: 34.3, y: 230, color: '#e6ddff' },
] as const;
export type FragmentId = typeof scenes[number]['fragment'];
export const sceneAt = (time: number) => time < scenes[1].start ? 0 : time < scenes[2].start ? 1 : time < scenes[3].start ? 2 : 3;

/**
 * 장애물 배치. 한 번 점프의 체공은 약 0.66초이고, 연속 장애물 간격은 최소 0.9초를 지킨다.
 * 장면이 진행될수록 간격이 좁아지고 높은 파도가 섞인다.
 */
export const hazards: readonly { at: number; kind: HazardKind }[] = [
  { at: 2.6, kind: 'ROCK' },
  { at: 4.2, kind: 'ROCK' },
  { at: 5.4, kind: 'WAVE_LOW' },
  { at: 6.8, kind: 'ROCK' },
  { at: 10.2, kind: 'WAVE_LOW' },
  { at: 11.3, kind: 'ROCK' },
  { at: 12.4, kind: 'WAVE_LOW' },
  { at: 13.8, kind: 'ROCK' },
  { at: 14.8, kind: 'ROCK' },
  { at: 15.8, kind: 'WAVE_LOW' },
  { at: 19.2, kind: 'ROCK' },
  { at: 20.1, kind: 'ROCK' },
  { at: 21.2, kind: 'WAVE_LOW' },
  { at: 22.4, kind: 'WAVE_HIGH' },
  { at: 23.6, kind: 'ROCK' },
  { at: 24.5, kind: 'WAVE_LOW' },
  { at: 26.4, kind: 'ROCK' },
  { at: 28.0, kind: 'WAVE_LOW' },
  { at: 29.1, kind: 'WAVE_HIGH' },
  { at: 30.2, kind: 'WAVE_LOW' },
  { at: 31.2, kind: 'ROCK' },
  { at: 32.3, kind: 'WAVE_HIGH' },
  { at: 33.4, kind: 'WAVE_LOW' },
  { at: 35.3, kind: 'WAVE_HIGH' },
];

/** 망양정의 풍랑이 시작되는 시각과 달이 떠오르는 시각(오디오·배경 연출 기준). */
export const SURF_AT = scenes[3].start;
export const MOON_AT = 33.6;
export const PHYSICS_END = 36.4;
export const FINALE_CARD = 38.4;
export const CONTINUE_AT = 39.2;
export const RUN_END = 45;
export const finishText = '정철은 관동 팔경을 유람하며 일출에서 포부를, 경포호에서 맑은 마음을, 오십천에서 임금을 향한 그리움을 노래했다. 망양정에서 거센 풍랑이 잦아든 뒤 떠오른 달을 그는 ‘백련화’라 불렀다. 그 달빛이 바위 끝에 닿은 자리에서, 희망의 조각이 피어난다.';
