import type { GameResult, Place, Progress, Region, Settings } from '../types/game';

export const BOOK = '한국고전모음';
export const ORDER: Region[] = ['gangwon', 'gyeongsang', 'jeolla'];
export const NAMES: Record<Place, string> = { gangwon: '강원', jeolla: '전라', gyeongsang: '경상', 'dragon-palace': '용궁', seoul: '서울·경기', chungcheong: '충청', jeju: '제주', heaven: '천계' };
export const VALUES: Record<Region, string> = { gangwon: '희망', gyeongsang: '의지', jeolla: '사랑' };
export const PIECES: Record<Region, string> = { gangwon: '희망의 조각', gyeongsang: '의지의 조각', jeolla: '사랑의 조각' };
export const PIECE_MEANING: Record<Region, string> = {
  gangwon: '어둠과 역경 너머 다시 찾아오는 빛',
  gyeongsang: '역경 속에서도 자신의 삶을 이어가는 마음',
  jeolla: '시간과 역경을 넘어 서로를 잊지 않는 마음',
};
type Line = { speaker: string; text: string; portrait: string };
const me = (text: string): Line => ({ speaker: '나', text, portrait: 'explorer' });
/** Short monologue shown when each chapter opens, before the rules panel. */
export const ENTRY_LINE: Record<Region | 'dragon-palace', string> = {
  gangwon: '「책의 첫 번째 이야기, 관동별곡이네. 이 바닷길 끝에 첫 번째 조각이 있겠지?」',
  gyeongsang: '「이번 이야기는 상황이 꽤 어려워 보이는데… 내가 이 사람이라면 어떤 선택을 했을까?」',
  jeolla: '「춘향이와 몽룡이라면 나도 알지. 두 사람의 마음을 이어 주면 마지막 조각을 찾을 수 있을까?」',
  'dragon-palace': '「책의 마지막 이야기, 심청전. 청이가 이 물결 아래 어딘가에 있어.」',
};
/** Monologue after the piece is found, ending with the bridge to the next chapter. */
export const CLEAR_LINES: Record<Region, Line[]> = {
  gangwon: [
    me('「그렇게 거센 풍랑이 지나갔는데도, 달은 다시 떠오르는구나.」'),
    me('「청이에게도 다시 빛이 찾아올 수 있겠지.」'),
    me('「첫 번째 조각을 찾았어. 다음 이야기는… 누항사네.」'),
  ],
  gyeongsang: [
    me('「어느 쪽을 고르든, 살아가려는 마음만은 같았구나.」'),
    me('「청이에게도 자기 삶을 이어 갈 기회가 필요해.」'),
    me('「이제 하나만 더 찾으면 돼. 다음 장은 춘향전이지.」'),
  ],
  jeolla: [
    me('「아무리 멀리 떨어져 있어도, 두 사람은 서로를 잊지 않았구나.」'),
    me('「이제 청이가 아버지에게 돌아갈 차례야.」'),
  ],
};
/** Plays once all three pieces are gathered, while the pieces resonate. */
export const ALL_PIECES_LINES: Line[] = [
  me('「희망, 의지, 사랑. 드디어 세 조각을 다 모았어.」'),
  me('「잠깐, 조각들이 서로 빛나고 있어…!」'),
  me('「책의 마지막 이야기는 심청전. 이제 용궁으로 가면 되는 거야.」'),
];

export type Chapter = Region | 'dragon-palace';
export const CHAPTERS: Chapter[] = [...ORDER, 'dragon-palace'];
export const WORKS: Record<Chapter, string> = { gangwon: '관동별곡', gyeongsang: '누항사', jeolla: '춘향전', 'dragon-palace': '심청전' };
export const chapterNo = (c: Chapter) => CHAPTERS.indexOf(c) + 1;
export const chapterLabel = (c: Chapter) => `제${chapterNo(c)}장 ${WORKS[c]}`;
export const isChapter = (p: Place): p is Chapter => (CHAPTERS as Place[]).includes(p);

export const SAVE = 'dh-lotus-progress-v6', SETTINGS = 'dh-lotus-settings-v1';
export const fresh = (): Progress => ({ version: 1, started: false, records: {}, pieces: [], current: 'gangwon', elapsed: 0, finished: false });

export function load(): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(SAVE) || 'null');
    if (p?.version !== 1) return fresh();
    // Saves from the earlier 강원→전라→경상 order stay valid: keep every cleared chapter regardless of order.
    const records: Progress['records'] = {};
    for (const r of ORDER) if (p.records?.[r]) records[r] = cleanResult(p.records[r]);
    const pieces = ORDER.filter((r) => !!records[r]);
    return {
      version: 1,
      started: p.started === true,
      records,
      pieces,
      current: Object.keys(NAMES).includes(p.current) ? p.current : 'gangwon',
      elapsed: Number.isFinite(p.elapsed) ? Math.max(0, p.elapsed) : 0,
      finished: p.finished === true && pieces.length === 3,
    };
  } catch {
    return fresh();
  }
}

export function save(p: Progress) { try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch {} }

export function settings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS) || 'null');
    return { volume: typeof s?.volume === 'number' ? Math.max(0, Math.min(1, s.volume)) : 0.35, muted: s?.muted === true };
  } catch {
    return { volume: 0.35, muted: false };
  }
}

export function cleanResult(r?: GameResult): GameResult {
  const result: GameResult = {};
  if (typeof r?.score === 'number' && Number.isFinite(r.score)) result.score = r.score;
  if (r?.stars === 1 || r?.stars === 2 || r?.stars === 3) result.stars = r.stars;
  return result;
}

export function unlocked(p: Progress, r: Place) {
  if (r === 'dragon-palace') return ORDER.every((x) => p.pieces.includes(x) && !!p.records[x]);
  const i = ORDER.indexOf(r as Region);
  if (i < 0) return false;
  return i === 0 || !!p.records[r as Region] || !!p.records[ORDER[i - 1]];
}

export const nextChapter = (p: Progress): Chapter => ORDER.find((r) => !p.records[r]) || 'dragon-palace';

export function complete(p: Progress, r: Region, result?: GameResult): Progress {
  if (!unlocked(p, r)) return p;
  const a = cleanResult(result), old = p.records[r] || {}, best: GameResult = {};
  if (old.score !== undefined || a.score !== undefined) best.score = Math.max(old.score ?? -Infinity, a.score ?? -Infinity);
  if (old.stars || a.stars) best.stars = Math.max(old.stars ?? 0, a.stars ?? 0) as 1 | 2 | 3;
  return { ...p, records: { ...p.records, [r]: best }, pieces: ORDER.filter((x) => x === r || p.pieces.includes(x)), current: r };
}
