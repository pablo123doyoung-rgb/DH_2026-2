export const stageInfo = {
  work: '관동별곡', title: '관동의 길',
  description: '관동의 네 풍경을 지나 심청에게 이어질 이야기의 빛을 모으세요.',
  controls: 'Space / ↑ 또는 화면 클릭·탭으로 점프',
};

export const stageData = {
  stageId: 'GW-01', title: stageInfo.title,
  work: { title: '관동별곡', author: '정철', year: 1580, genre: '기행가사', sourceUci: 'G001+KR08-4850000090803.D0.V00000297' },
  orderFlexible: true, orderFlexible_note: '지역 모듈은 독립 실행 가능. 마스터 진행 순서는 강원→전라→경상→용궁.',
  targetDurationSec: 55, hardLimitSec: 59, integrationRegion: 'gangwon',
  player: { id: 'traveler', autoRun: true, jumpInput: ['Space', 'ArrowUp', 'Pointer'], maxJumps: 1 },
  rewardId: 'GW_LOTUS_FRAGMENT', clearCondition: { reachFinish: true, requireAllFragments: true, allowAssistRecovery: true },
} as const;

export const scenes = [
  { start: 3, place: '의상대', short: '의상대', theme: '동해의 일출', line: '해가 떠오른다. 첫 번째 풍경을 기억하자.', fragment: 'GW_SUNRISE', name: '일출', type: 'landscape', at: 10.5, y: 376, color: '#ffd492' },
  { start: 12, place: '경포대·경포호', short: '경포대', theme: '호수에 비친 빛', line: '물결이 잔잔해, 호수의 바닥까지 비칠 듯하다.', fragment: 'GW_WAVE', name: '잔물결', type: 'landscape', at: 20.5, y: 352, color: '#afeee0' },
  { start: 22, place: '죽서루·오십천', short: '죽서루', theme: '동해로 가는 물길', line: '오십천의 물길이 풍경을 품고 동해로 흐른다.', fragment: 'GW_WATERWAY', name: '물길', type: 'landscape', at: 31.5, y: 346, color: '#b4e1be' },
  { start: 33, place: '망양정', short: '망양정', theme: '풍랑 너머의 달', line: '풍랑이 잦아들자, 바다 위에 흰 빛이 떠오른다.', fragment: 'GW_WHITE_LOTUS', name: '백련화의 빛', type: 'poetic_image', at: 45.5, y: 342, color: '#e6ddff' },
] as const;
export type FragmentId = typeof scenes[number]['fragment'];
export const interpretation = '백련화는 달의 다른 이름이라는 원전 주석을 시각화한 표현';
export const stageModel = { ...stageData, fragments: scenes.map(s => ({
  id: s.fragment, place: s.place, type: s.type, ...(s.type === 'poetic_image' ? { interpretation } : {}),
})) };
export const sceneAt = (time: number) => time < 12 ? 0 : time < 22 ? 1 : time < 33 ? 2 : 3;
export const ground = 430;
export const playerX = 211;
export const speed = 250;
export const encounterX = (at: number, time: number) => playerX + (at - time) * speed;
export const hazards = [
  { at: 7, kind: 'ROCK_LOW', width: 36, height: 49 },
  { at: 17, kind: 'WAVE_LOW', width: 39, height: 51 },
  { at: 26.5, kind: 'ROCK_LOW', width: 38, height: 49 },
  { at: 28.6, kind: 'ROCK_LOW', width: 42, height: 54 },
  { at: 39, kind: 'WAVE_HIGH', width: 47, height: 80 },
] as const;
export const finishText = '기행가사 《관동별곡》의 일출에는 화자의 포부를 겹쳐 읽을 수 있다. 죽서루에서는 오십천을 한강과 남산으로 돌리고 싶어 한다. 망양정의 ‘백련화’는 달의 다른 이름이다. 네 풍경을 잇는 점프와 달빛의 흰 꽃잎은 게임의 각색이다.';

