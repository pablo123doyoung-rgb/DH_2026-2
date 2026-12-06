import type { GameResult, Place, Progress, Region, Settings } from '../types/game';

export const BOOK = '한국고전모음';
export const ORDER: Region[] = ['gangwon', 'gyeongsang', 'jeolla'];
export const NAMES: Record<Place, string> = { gangwon: '강원', jeolla: '전라', gyeongsang: '경상', 'dragon-palace': '용궁', seoul: '서울·경기', chungcheong: '충청', jeju: '제주', heaven: '천계' };
export const PIECES: Record<Region, string> = { gangwon: '왼쪽 꽃잎', jeolla: '중앙 꽃잎', gyeongsang: '오른쪽 꽃잎' };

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
