/** 경상 분기 그래프 — 명세 제Ⅱ부 "결정 표가 정본". 순수 함수만 둔다. */

export type NodeId =
  | 'INTRO' | 'RULES' | 'Q1' | 'Q2' | 'Q3' | 'Q4'
  | 'FAIL_PATH' | 'FAIL_PLANT' | 'FAIL_FATIGUE'
  | 'SUCCESS_CITY' | 'SUCCESS_NATURE';

export type QuestionId = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type FailId = 'FAIL_PATH' | 'FAIL_PLANT' | 'FAIL_FATIGUE';
export type SuccessId = 'SUCCESS_CITY' | 'SUCCESS_NATURE';

export const transitions = {
  Q1: { right: 'Q2', left: 'FAIL_PATH' },
  Q2: { round: 'FAIL_PLANT', pointed: 'Q3' },
  Q3: { borrow: 'Q4', alone: 'FAIL_FATIGUE' },
  Q4: { city: 'SUCCESS_CITY', nature: 'SUCCESS_NATURE' },
} as const;

export const QUESTION_ORDER: QuestionId[] = ['Q1', 'Q2', 'Q3', 'Q4'];
const NODES: NodeId[] = ['INTRO', 'RULES', 'Q1', 'Q2', 'Q3', 'Q4', 'FAIL_PATH', 'FAIL_PLANT', 'FAIL_FATIGUE', 'SUCCESS_CITY', 'SUCCESS_NATURE'];

export const isQuestion = (n: NodeId): n is QuestionId => n === 'Q1' || n === 'Q2' || n === 'Q3' || n === 'Q4';
export const isFail = (n: NodeId): n is FailId => n === 'FAIL_PATH' || n === 'FAIL_PLANT' || n === 'FAIL_FATIGUE';
export const isSuccess = (n: NodeId): n is SuccessId => n === 'SUCCESS_CITY' || n === 'SUCCESS_NATURE';

/** 현재 질문에서 허용된 선택이면 다음 노드, 아니면 null(무시). */
export function next(node: NodeId, choice: string): NodeId | null {
  if (!isQuestion(node)) return null;
  const row = transitions[node] as Record<string, NodeId>;
  return Object.prototype.hasOwnProperty.call(row, choice) ? row[choice] : null;
}

/** 로딩 시 무결성 확인: 모든 next 가 실제 NodeId, 질문마다 정확히 2개의 선택, 종결 5개. */
export function validateGraph(): string[] {
  const errors: string[] = [];
  const terminals = new Set<NodeId>();
  for (const q of QUESTION_ORDER) {
    const row = transitions[q] as Record<string, NodeId>;
    const keys = Object.keys(row);
    if (keys.length !== 2) errors.push(`${q}: 선택지 수 ${keys.length}`);
    for (const k of keys) {
      if (!NODES.includes(row[k])) errors.push(`${q}.${k} → 알 수 없는 노드 ${row[k]}`);
      if (isFail(row[k]) || isSuccess(row[k])) terminals.add(row[k]);
    }
  }
  if (terminals.size !== 5) errors.push(`종결 경로 수 ${terminals.size} (기대 5)`);
  // Q4 의 두 선택은 모두 성공이어야 한다(원안: 두 성공 동등).
  if (!Object.values(transitions.Q4).every(n => isSuccess(n as NodeId))) errors.push('Q4 에 실패 가지가 있음');
  return errors;
}

// ----- 지역 내부 기록용(마스터의 GameResult 와 별개. onComplete 에 넣지 않는다) -----
export type ChoiceLog = { node: NodeId; choice: string; elapsedMs: number; next: NodeId };
export type LocalResult = { terminal: NodeId; choices: ChoiceLog[]; elapsedMs: number; runId: string };
