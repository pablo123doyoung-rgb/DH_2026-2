/**
 * 경상 · 《누항사》 「생존의 선택」 — 텍스트 데이터
 *
 * provenance
 *  - original    : 원기획자(이수빈) 문서의 서술 그대로. 글자를 바꾸지 않는다.
 *  - integration : 공통 세계관 통합을 위해 상위 문서(v18/v19)에 확정된 배포용 수정 문안.
 *  - proposed    : 승인 전 제안. 기본값으로 렌더링하지 않는다(TEST_PROFILE 참고).
 *
 * 화면 표기 규칙: kind 'thought'는 「…」 로 감싸 탐험가의 독백으로, 'narration'은 서술로 표시한다.
 * 괄호는 표시 단계에서만 붙이며 원문 문자열에는 넣지 않는다.
 * 원문 한 줄에 문장이 여러 개면 원문 순서를 유지한 채 한 문장씩 나누어 표시한다(명세 Q3 "한 문장씩 읽게").
 */
import type { NodeId } from './graph';

export type LineKind = 'thought' | 'narration';
export type Provenance = 'original' | 'integration' | 'proposed';

export interface Line {
  text: string;
  kind: LineKind;
  /** 연출 큐: index.tsx 가 해석한다. */
  cue?: string;
}

export interface Choice {
  id: string;
  label: string;
}

export interface QuestionScene {
  id: NodeId;
  sceneKey: string;
  bg: string;
  lines: Line[];
  choices: [Choice, Choice];
  provenance: Provenance;
}

/** 승인 전 제안은 시험 프로필에서만 켠다. 배포 기본값은 모두 false. */
export const TEST_PROFILE = {
  /** [제안] 규칙 종이에 "뾰족한 잎 표식은 이 숲에서만 안전" 가상 단서를 넣는다. 원기획자 승인 전 false 유지. */
  q2Hint: false,
};

/* ---------------- 도입 (원본 도입 대사 · 심청 → 공통 탐험가로 통합) ---------------- */
export const INTRO: Line[] = [
  { text: '으악!', kind: 'thought', cue: 'fall' },
  { text: '여기가 어디지?', kind: 'thought', cue: 'look' },
  { text: '아무리 주변을 둘러봐도 인적 없는 숲 속이다.', kind: 'narration' },
  { text: '바닥에 종이 한 장이 떨어져 있다.', kind: 'narration', cue: 'paper' },
  { text: '이게 뭐지?', kind: 'thought', cue: 'paper' },
];

/* ---------------- 규칙 종이 ---------------- */
/** 원안 문안(보존용 · 화면에 쓰지 않음: 천계/이야기조각 표기가 공통 세계관과 다름) */
export const RULES_ORIGINAL = [
  '이곳은 <누항사>의 박인로가 생활하던 곳과 닮은 숲입니다.',
  '천계로 가는 입구를 찾기 위해서는 이 숲을 거쳐야 합니다.',
  '당신은 <누항사>의 화자와 비슷한 상황에 처하여, 매 순간 생존 여부를 가를 여러 가지 결정을 마주하게 될 것입니다.',
  '어떤 선택을 하느냐에 따라 생존에 실패할 수도, 끝까지 생존할 수도 있습니다.',
  '끝까지 생존하는 데에 성공한다면, <누항사>의 이야기조각을 획득할 수 있습니다.',
  '조각을 모두 모으면, 천계로 가는 입구가 열립니다.',
];

/** 배포용 수정 문안 [통합] — 실제 렌더링에 사용 */
export const RULES: string[] = [
  '이곳은 《누항사》의 화자가 처한 삶과 닮은 가상의 숲입니다.',
  '용궁으로 가는 단서를 얻으려면 이 숲을 거쳐야 합니다.',
  '당신은 《누항사》의 화자와 비슷한 상황에 처하여, 매 순간 생존 여부를 가를 여러 가지 결정을 마주하게 될 것입니다.',
  '어떤 선택을 하느냐에 따라 생존에 실패할 수도, 끝까지 생존할 수도 있습니다.',
  '끝까지 생존하면 《누항사》의 연꽃 조각을 얻을 수 있습니다. 세 지역의 조각을 모두 모으면 용궁으로 가는 길이 열립니다.',
];

/** [통합] 가상의 풀 안내(GS07: 생존 지식 오인 방지) */
export const RULES_NOTE = '이 숲의 길과 풀은 모두 게임 속 가상의 것입니다. 실제 야생 식물을 구별하는 방법이 아닙니다.';

/** [제안] 승인 전 — TEST_PROFILE.q2Hint 가 true 일 때만 표시 */
export const RULES_PROPOSED_HINT = '이 숲에서는 이파리 끝이 뾰족한 풀에만 먹을 수 있다는 표식이 붙어 있습니다.';

/* ---------------- 질문 1~4 (원본 서술 그대로, 문장 단위 분할) ---------------- */
export const QUESTIONS: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', QuestionScene> = {
  Q1: {
    id: 'Q1', sceneKey: 'q1_crossroads', bg: 'crossroads', provenance: 'original',
    lines: [
      { text: '가만히 앉아만 있을 수 없으니, 일어나서 어디라도 가 보자.', kind: 'thought' },
      { text: '오른쪽으로 갈까, 왼쪽으로 갈까?', kind: 'thought' },
      { text: '오른쪽에는 저 멀리 누군가 밥을 짓는 듯한 연기가 올라오고 있다.', kind: 'narration', cue: 'smoke' },
      { text: '왼쪽에는 수풀이 끝없이 펼쳐져 있다.', kind: 'narration', cue: 'thicket' },
    ],
    choices: [
      { id: 'left', label: '왼쪽' },
      { id: 'right', label: '오른쪽' },
    ],
  },
  Q2: {
    id: 'Q2', sceneKey: 'q2_porridge', bg: 'hut', provenance: 'original',
    lines: [
      { text: '사람들이 모여 사는 곳을 찾아 나 또한 거처를 마련했다.', kind: 'narration' },
      { text: '주변을 탐색하다 보니 어느덧 점심시간이다.', kind: 'narration' },
      { text: '풀로 죽을 끓여 먹으려 한다.', kind: 'narration', cue: 'pot' },
      { text: '눈앞에 두 가지의 풀이 보인다.', kind: 'narration', cue: 'plants' },
      { text: '이파리가 둥근 풀을 사용해 볼까? 이파리가 뾰족한 풀을 사용해 볼까?', kind: 'thought', cue: 'plants' },
    ],
    choices: [
      { id: 'round', label: '이파리가 둥근 풀' },
      { id: 'pointed', label: '이파리가 뾰족한 풀' },
    ],
  },
  Q3: {
    id: 'Q3', sceneKey: 'q3_ox', bg: 'neighbor', provenance: 'original',
    lines: [
      { text: '해가 지고 저녁이 되었다.', kind: 'narration' },
      { text: '앞으로 밭을 갈아야 하는데, 나는 소가 없다.', kind: 'narration', cue: 'field' },
      { text: '그런데 마침 이웃집 사람이 소를 가지고 있는 것 같다.', kind: 'narration', cue: 'ox' },
      { text: '마주치며 보았을 때는 친절한 사람 같긴 하였다.', kind: 'narration', cue: 'ox' },
      { text: '소를 빌리고자 이웃집에 찾아가 굳게 닫힌 문 앞에 서긴 했지만.. 민망함에 쉽사리 문을 두드리기가 어렵다.', kind: 'narration', cue: 'door' },
      { text: '어떻게 할까?', kind: 'thought', cue: 'door' },
    ],
    choices: [
      { id: 'borrow', label: '자존심을 굽히고 문을 두드려 소를 빌린다.' },
      { id: 'alone', label: '차마 말이 나오지 않을 것 같다. 일단 소 없이 내 힘으로 밭을 갈아본다.' },
    ],
  },
  Q4: {
    id: 'Q4', sceneKey: 'q4_letter', bg: 'hut-dawn', provenance: 'original',
    lines: [
      { text: '도시에 있는 지인으로부터 편지가 왔다.', kind: 'narration', cue: 'letter' },
      { text: '내가 숲속에 홀로 산다는 소식을 듣고는, 나를 거두어 줄 테니 도시로 돌아오라고 한다.', kind: 'narration', cue: 'letter' },
      { text: '도시에 가면 생존에 대한 걱정은 더 이상 안 해도 될 것만 같다.', kind: 'thought', cue: 'letter' },
      { text: '그렇지만 한편으로는, 물론 이곳에서 궁핍한 생활을 이어가고 있긴 하지만, 자연 속에 사는 삶에 나름 기쁨을 찾아가고 있다.', kind: 'thought', cue: 'letter' },
      { text: '어떻게 해야 할까?', kind: 'thought', cue: 'letter' },
    ],
    choices: [
      { id: 'city', label: '도시로 돌아간다.' },
      { id: 'nature', label: '이곳에 남는다.' },
    ],
  },
};

/** 장면 전환 시 잠깐 보이는 시간 표지 (연출용, 원문 아님) */
export const TIME_CARDS: Partial<Record<NodeId, string>> = {
  Q1: '숲 속',
  Q2: '한낮',
  Q3: '해 질 녘',
  Q4: '이튿날 아침',
};

/* ---------------- 종결 ---------------- */
export const FAIL_TEXT: Record<'FAIL_PATH' | 'FAIL_PLANT' | 'FAIL_FATIGUE', string> = {
  FAIL_PATH: '길을 잃었다.',
  FAIL_PLANT: '독이 있는 풀이었다.',
  FAIL_FATIGUE: '피로에 쓰러졌다.',
};

export const SUCCESS_TEXT: Record<'SUCCESS_CITY' | 'SUCCESS_NATURE', { ending: string; text: string }> = {
  SUCCESS_CITY: {
    ending: '도시로 돌아가 생존',
    text: '숲에서 버틴 날들을 품고 도시로 돌아가기로 했습니다. 떠나는 길목, 꽉 쥔 손바닥 안에서 무언가 단단한 것이 빛나기 시작합니다.',
  },
  SUCCESS_NATURE: {
    ending: '자연에 남아 생존',
    text: '가난해도 마음 편히, 자연과 더불어 살기로 했습니다. 새벽 초가의 굴뚝 연기 사이로, 무언가 단단한 것이 빛나기 시작합니다.',
  },
};

/** [통합] 두 성공 결말 뒤에 동일하게 붙는 공통 서사 연결 문구 (탐험가 독백) */
export const SUCCESS_BRIDGE = '어떤 삶을 고르든, 끝까지 살아 내겠다는 마음. 이게 의지의 조각이구나.';
