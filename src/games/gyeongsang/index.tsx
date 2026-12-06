import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { asset } from '../../assets';
import './game.css';
import {
  INTRO, QUESTIONS, RULES, RULES_NOTE, RULES_PROPOSED_HINT, TEST_PROFILE, TIME_CARDS,
  FAIL_TEXT, SUCCESS_TEXT, SUCCESS_BRIDGE, type Line,
} from './story';
import {
  next, isQuestion, isFail, isSuccess, validateGraph, QUESTION_ORDER,
  type NodeId, type QuestionId, type FailId, type SuccessId, type ChoiceLog, type LocalResult,
} from './graph';
import { GyeongsangSfx } from './sfx';

import bgForest from './assets/backgrounds/forest.jpg';
import bgCrossroads from './assets/backgrounds/crossroads.jpg';
import bgHut from './assets/backgrounds/hut.jpg';
import bgHutDawn from './assets/backgrounds/hut-dawn.jpg';
import bgNeighbor from './assets/backgrounds/neighbor.jpg';
import bgCity from './assets/backgrounds/city.jpg';
import bgNature from './assets/backgrounds/nature.jpg';
import imgPaper from './assets/objects/paper.svg';
import imgRound from './assets/objects/plant-round.svg';
import imgPointed from './assets/objects/plant-pointed.svg';
import imgPot from './assets/objects/pot.svg';
import imgOx from './assets/objects/ox.svg';
import imgDoor from './assets/objects/door.svg';
import imgLetter from './assets/objects/letter.svg';
import imgSmoke from './assets/objects/smoke.svg';

export const stageInfo = {
  work: '누항사',
  title: '생존의 선택',
  description: '《누항사》의 화자처럼 궁핍한 숲 속 삶에 놓인 탐험가가 되어, 네 번의 선택을 거쳐 끝까지 살아남으세요.',
  controls: '클릭·Space로 대사 넘기기, 선택지·장면 클릭 또는 ←/→ + Enter(1/2)로 선택',
};

/* ------------------------------------------------------------------ */
/* 장면 · 연출 데이터                                                    */
/* ------------------------------------------------------------------ */

type BgKey = 'forest' | 'crossroads' | 'hut' | 'hut-dawn' | 'neighbor' | 'city' | 'nature';
const BGS: Record<BgKey, string> = {
  forest: bgForest, crossroads: bgCrossroads, hut: bgHut, 'hut-dawn': bgHutDawn,
  neighbor: bgNeighbor, city: bgCity, nature: bgNature,
};
const AMBIENT: Record<BgKey, 'forest' | 'day' | 'dusk' | 'dawn'> = {
  forest: 'forest', crossroads: 'day', hut: 'day', 'hut-dawn': 'dawn', neighbor: 'dusk', city: 'day', nature: 'day',
};

type Pose = 'idle' | 'walk' | 'fall' | 'look' | 'lost' | 'sick' | 'plow' | 'collapse' | 'knock' | 'hop';
/** 탐험가 위치: 배경(world) 기준 %. x=중심, b=발 위치(아래에서), h=키 */
interface Ex { x: number; b: number; h: number; pose: Pose; dur?: number }

function stageFor(node: NodeId, line: number): Ex {
  switch (node) {
    case 'INTRO': case 'RULES':
      return { x: 50, b: 22, h: 34, pose: node === 'INTRO' && line === 0 ? 'fall' : node === 'INTRO' && line === 1 ? 'look' : 'idle' };
    case 'Q1': return { x: 57, b: 18, h: 34, pose: 'idle' };
    case 'Q2': return { x: 47, b: 22, h: 34, pose: 'idle' };
    case 'Q3': return line >= 4 ? { x: 59, b: 21, h: 30, pose: 'walk', dur: 1300 } : { x: 23, b: 22, h: 34, pose: 'idle' };
    case 'Q4': return { x: 40, b: 22, h: 34, pose: 'idle' };
    default: return { x: 50, b: 22, h: 34, pose: 'idle' };
  }
}

type Phase = 'fade' | 'dialogue' | 'action' | 'rules' | 'choice' | 'acting' | 'fail' | 'success' | 'done';

interface S {
  run: number;
  node: NodeId;
  bg: BgKey;
  line: number;
  chars: number;
  phase: Phase;
  sel: -1 | 0 | 1;
  ex: Ex | null;          // 선택 이후 연출 중 탐험가 오버라이드
  fx: string[];           // 장면 효과 클래스 (fog, night, door-open, …)
  card: string | null;    // 시간 표지
  successStep: 0 | 1 | 2;
  failShown: boolean;
}

const fresh = (run: number): S => ({
  run, node: 'INTRO', bg: 'forest', line: 0, chars: 0, phase: 'dialogue', sel: -1, ex: null, fx: [], card: null,
  successStep: 0, failShown: false,
});

const linesOf = (node: NodeId): Line[] => node === 'INTRO' ? INTRO : isQuestion(node) ? QUESTIONS[node].lines : [];
const BG_OF: Partial<Record<NodeId, BgKey>> = { INTRO: 'forest', RULES: 'forest', Q1: 'crossroads', Q2: 'hut', Q3: 'neighbor', Q4: 'hut-dawn', SUCCESS_CITY: 'city', SUCCESS_NATURE: 'nature' };

const TYPE_MS = 26;
const FADE_MS = 420;

const GRAPH_ERRORS = validateGraph();

/* ------------------------------------------------------------------ */

export default function RegionalGame({ onComplete, onExit }: GameProps) {
  const [s, setS] = useState<S>(() => fresh(1));
  const sRef = useRef(s);
  sRef.current = s;
  const rootRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  const completed = useRef(false);
  const exited = useRef(false);
  const lock = useRef(false);
  const sfx = useRef<GyeongsangSfx | null>(null);
  const log = useRef<{ start: number; choices: ChoiceLog[] }>({ start: performance.now(), choices: [] });
  const [frame, setFrame] = useState(0);

  if (!sfx.current) sfx.current = new GyeongsangSfx();

  const patch = useCallback((p: Partial<S> | ((s: S) => Partial<S>)) => {
    setS(prev => ({ ...prev, ...(typeof p === 'function' ? p(prev) : p) }));
  }, []);

  /** 회차(run) 토큰이 같을 때만 실행되는 타이머 */
  const later = useCallback((fn: () => void, ms: number) => {
    const run = sRef.current.run;
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      if (sRef.current.run === run && !exited.current) fn();
    }, ms);
    timers.current.add(id);
  }, []);

  const clearTimers = () => { timers.current.forEach(id => window.clearTimeout(id)); timers.current.clear(); };

  /* ---------- mount / unmount ---------- */
  useEffect(() => {
    if (GRAPH_ERRORS.length) console.error('[gyeongsang] graph errors', GRAPH_ERRORS);
    rootRef.current?.focus({ preventScroll: true });
    const fx = sfx.current!;
    // 마스터의 '입장하기' 클릭 등으로 이미 사용자 활성화가 있으면 바로 오디오를 깨운다(없으면 첫 입력 때).
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua?.hasBeenActive) fx.wake();
    fx.setAmbient('forest');
    later(() => fx.play('fall'), 120);
    return () => {
      clearTimers();
      fx.dispose();
      sfx.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- typewriter ---------- */
  const curText = (st: S): string => {
    if (st.phase === 'success' && isSuccess(st.node)) return SUCCESS_TEXT[st.node].text;
    const ls = linesOf(st.node);
    return ls[st.line]?.text ?? '';
  };

  useEffect(() => {
    const typing = s.phase === 'dialogue' || (s.phase === 'success' && s.successStep === 0);
    if (!typing) return;
    const full = curText(s).length;
    if (s.chars >= full) return;
    const id = window.setInterval(() => {
      setS(p => (p.run === s.run && p.node === s.node && p.line === s.line ? { ...p, chars: Math.min(full, p.chars + 1) } : p));
    }, TYPE_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.run, s.node, s.line, s.phase, s.successStep, s.chars >= curText(s).length]);

  /* 성공 문구가 다 표시되면 연결 문구 → 버튼 */
  useEffect(() => {
    if (s.phase !== 'success' || s.successStep !== 0) return;
    if (s.chars < curText(s).length) return;
    later(() => patch(p => (p.successStep === 0 ? { successStep: 1 } : {})), 650);
    later(() => patch({ successStep: 2 }), 1400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase, s.successStep, s.chars]);

  /* ---------- 걷기 프레임 ---------- */
  const pose = (s.ex ?? stageFor(s.node, s.line)).pose;
  useEffect(() => {
    if (pose !== 'walk' && pose !== 'plow') return;
    const id = window.setInterval(() => {
      setFrame(f => f ^ 1);
      if (pose === 'walk') sfx.current?.play('step');
    }, 230);
    return () => window.clearInterval(id);
  }, [pose]);

  /* ---------- 환경음 ---------- */
  useEffect(() => { sfx.current?.setAmbient(AMBIENT[s.bg]); }, [s.bg]);

  /* ------------------------------------------------------------------ */
  /* 진행                                                                */
  /* ------------------------------------------------------------------ */

  const goNode = useCallback((n: NodeId) => {
    lock.current = true;
    patch({ phase: 'fade' });
    later(() => {
      const bg = BG_OF[n] ?? sRef.current.bg;
      patch({ node: n, bg, line: 0, chars: 0, phase: 'dialogue', sel: -1, ex: null, fx: [], card: TIME_CARDS[n] ?? null });
      later(() => { lock.current = false; }, 260);
      later(() => patch({ card: null }), 1900);
    }, FADE_MS);
  }, [later, patch]);

  const startRun = useCallback(() => {
    clearTimers();
    lock.current = false;
    log.current = { start: performance.now(), choices: [] };
    const run = sRef.current.run + 1;
    setS({ ...fresh(run), phase: 'fade' });
    // fade-in 뒤에 첫 대사
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      setS(p => (p.run === run ? { ...p, phase: 'dialogue' } : p));
      sfx.current?.play('fall');
    }, FADE_MS);
    timers.current.add(id);
  }, []);

  const toFail = useCallback((n: FailId) => {
    patch(p => ({ node: n, phase: 'fail', sel: -1, fx: [...p.fx, 'failing'], failShown: false }));
    sfx.current?.play('fail');
    later(() => { patch({ failShown: true }); lock.current = false; }, 700);
  }, [later, patch]);

  const toSuccess = useCallback((n: SuccessId) => {
    lock.current = true;
    patch({ phase: 'fade' });
    later(() => {
      const city = n === 'SUCCESS_CITY';
      const start: Ex = city ? { x: 50, b: 14, h: 36, pose: 'idle' } : { x: 64, b: 14, h: 36, pose: 'idle' };
      patch({ node: n, bg: BG_OF[n]!, ex: start, fx: [], phase: 'acting', line: 0, chars: 0, successStep: 0 });
      later(() => patch({ ex: city ? { x: 50, b: 33, h: 11, pose: 'walk', dur: 3200 } : { x: 27, b: 33, h: 11, pose: 'walk', dur: 3200 } }), 150);
      later(() => { patch({ phase: 'success' }); sfx.current?.play('success'); lock.current = false; }, 900);
      later(() => patch(p => ({ ex: p.ex ? { ...p.ex, pose: 'idle' } : null })), 3400);
    }, FADE_MS);
  }, [later, patch]);

  const exitGame = useCallback(() => {
    if (exited.current) return;
    exited.current = true;
    clearTimers();
    onExit();
  }, [onExit]);

  const complete = useCallback(() => {
    const st = sRef.current;
    if (completed.current || exited.current || st.phase !== 'success' || st.successStep < 2 || !isSuccess(st.node)) return;
    completed.current = true;
    const result: LocalResult = {
      terminal: st.node, choices: log.current.choices,
      elapsedMs: Math.round(performance.now() - log.current.start), runId: `gs-${st.run}`,
    };
    (window as unknown as { __GYEONGSANG_LAST__?: LocalResult }).__GYEONGSANG_LAST__ = result; // QA 확인용(지역 내부)
    patch({ phase: 'done' });
    onComplete(); // 원안: 두 성공 동등 · 점수/별점 없음
  }, [onComplete, patch]);

  /** 대사 넘기기 */
  const advance = useCallback(() => {
    const st = sRef.current;
    sfx.current?.wake();
    if (lock.current) return;
    if (st.phase === 'success') {
      if (st.chars < curText(st).length) patch({ chars: curText(st).length });
      else if (st.successStep < 2) patch({ successStep: 2 });
      return;
    }
    if (st.phase !== 'dialogue') return;
    const ls = linesOf(st.node);
    const full = ls[st.line]?.text.length ?? 0;
    if (st.chars < full) { patch({ chars: full }); return; }
    if (st.line < ls.length - 1) {
      sfx.current?.play('tick');
      const nl = st.line + 1;
      const cue = ls[nl].cue;
      if (st.node === 'Q3' && nl === 4) later(() => patch(p => (p.node === 'Q3' && !p.ex ? { ex: { x: 59, b: 21, h: 30, pose: 'idle' } } : {})), 1350);
      if (cue === 'letter' && nl === 0) sfx.current?.play('letter');
      patch({ line: nl, chars: 0 });
      return;
    }
    // 마지막 줄 이후
    if (st.node === 'INTRO') { patch({ phase: 'action' }); return; }
    if (isQuestion(st.node)) {
      lock.current = true;
      patch({ phase: 'choice', sel: -1 });
      later(() => { lock.current = false; }, 280); // 더블클릭으로 선택까지 넘어가지 않도록
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [later, patch]);

  const openRules = useCallback(() => {
    const st = sRef.current;
    if (lock.current || st.phase !== 'action') return;
    sfx.current?.play('paper');
    patch({ phase: 'rules', node: 'RULES' });
    lock.current = true;
    later(() => { lock.current = false; }, 500);
  }, [later, patch]);

  const startForest = useCallback(() => {
    if (lock.current || sRef.current.phase !== 'rules') return;
    sfx.current?.play('choose');
    goNode('Q1');
  }, [goNode]);

  /* ---------- 선택과 결과 연출 ---------- */
  const choose = useCallback((idx: 0 | 1) => {
    const st = sRef.current;
    if (lock.current || st.phase !== 'choice' || !isQuestion(st.node)) return;
    const q = st.node as QuestionId;
    const choice = QUESTIONS[q].choices[idx];
    const to = next(q, choice.id);
    if (!to) return; // 허용되지 않은 선택은 무시
    lock.current = true;
    log.current.choices.push({ node: q, choice: choice.id, elapsedMs: Math.round(performance.now() - log.current.start), next: to });
    sfx.current?.play('choose');
    const base = stageFor(q, 99);
    patch({ phase: 'acting', sel: idx });
    const ex = (e: Partial<Ex>) => patch(p => ({ ex: { ...(p.ex ?? base), ...e } }));
    const fx = (f: string) => patch(p => ({ fx: p.fx.includes(f) ? p.fx : [...p.fx, f] }));
    const fin = () => { if (isFail(to)) toFail(to); else if (isSuccess(to)) toSuccess(to); else goNode(to); };

    switch (`${q}.${choice.id}`) {
      case 'Q1.left':
        ex({ x: 33, b: 33, h: 15, pose: 'walk', dur: 1700 });
        later(() => fx('fog'), 700);
        later(() => ex({ pose: 'lost' }), 1750);
        later(fin, 2300);
        break;
      case 'Q1.right':
        ex({ x: 71, b: 36, h: 14, pose: 'walk', dur: 1700 });
        later(fin, 1800);
        break;
      case 'Q2.round':
      case 'Q2.pointed': {
        const bad = choice.id === 'round';
        ex({ x: bad ? 22 : 77, b: 22, h: 34, pose: 'walk', dur: 800 });
        later(() => { ex({ pose: 'idle' }); fx(bad ? 'pick-round' : 'pick-pointed'); sfx.current?.play('paper'); }, 850);
        later(() => ex({ x: 58, b: 22, h: 34, pose: 'walk', dur: 700 }), 1250);
        later(() => { ex({ pose: 'idle' }); fx(bad ? 'pot-bad' : 'pot-good'); sfx.current?.play('bubble'); }, 2000);
        if (bad) { later(() => ex({ pose: 'sick' }), 3000); later(fin, 3700); }
        else { later(() => ex({ pose: 'hop' }), 3000); later(fin, 3600); }
        break;
      }
      case 'Q3.borrow':
        ex({ pose: 'knock' });
        later(() => { fx('knock'); sfx.current?.play('knock'); }, 200);
        later(() => { fx('door-open'); sfx.current?.play('door'); }, 1400);
        later(() => ex({ x: 66, b: 22, h: 28, pose: 'walk', dur: 900 }), 2100);
        later(fin, 2900);
        break;
      case 'Q3.alone':
        ex({ x: 21, b: 22, h: 34, pose: 'walk', dur: 1300 });
        later(() => { ex({ pose: 'plow' }); fx('night'); }, 1350);
        later(() => { ex({ pose: 'collapse' }); sfx.current?.play('collapse'); }, 3600);
        later(fin, 4300);
        break;
      case 'Q4.city':
      case 'Q4.nature':
        // 두 성공은 같은 길이·같은 연출 강도
        fx(choice.id === 'city' ? 'letter-keep' : 'letter-fold');
        sfx.current?.play('letter');
        later(fin, 700);
        break;
    }
  }, [goNode, later, patch, toFail, toSuccess]);

  const retry = useCallback(() => {
    if (sRef.current.phase !== 'fail' || !sRef.current.failShown) return;
    sfx.current?.play('choose');
    startRun();
  }, [startRun]);

  /* ---------- 키보드 (전역 리스너지만 범위를 엄격히 제한) ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      const root = rootRef.current;
      if (!root || !t) return;
      if (t.closest?.('input,textarea,select,[contenteditable="true"]')) return;
      const inRoot = root.contains(t);
      const onControl = !!t.closest?.('button,a,[role="button"]');
      if (onControl && !inRoot) return;                 // 마스터 UI 의 버튼에 포커스가 있을 때는 관여하지 않음
      if (onControl && inRoot && (e.key === 'Enter' || e.key === ' ')) return; // 내 버튼은 기본 클릭으로 처리(중복 방지)
      const st = sRef.current;
      const k = e.key;
      let handled = false;
      if (e.repeat) { if (k === ' ' || k === 'Enter' || k.startsWith('Arrow')) e.preventDefault(); return; }
      sfx.current?.wake();
      switch (st.phase) {
        case 'dialogue':
        case 'success':
          if (k === ' ' || k === 'Enter') {
            if (st.phase === 'success' && st.successStep === 2 && k === 'Enter') complete(); else advance();
            handled = true;
          }
          break;
        case 'action':
          if (k === 'Enter' || k === ' ') { openRules(); handled = true; }
          break;
        case 'rules':
          if (k === 'Enter') { startForest(); handled = true; }
          if (k === ' ') handled = true;
          break;
        case 'choice':
          if (k === 'ArrowLeft' || k === 'a' || k === 'A') { patch({ sel: 0 }); sfx.current?.play('hover'); handled = true; }
          else if (k === 'ArrowRight' || k === 'd' || k === 'D') { patch({ sel: 1 }); sfx.current?.play('hover'); handled = true; }
          else if (k === '1') { choose(0); handled = true; }
          else if (k === '2') { choose(1); handled = true; }
          else if (k === 'Enter') { if (st.sel >= 0) choose(st.sel as 0 | 1); else patch({ sel: 0 }); handled = true; }
          else if (k === ' ') handled = true; // Space 는 대사 넘김 전용 — 선택에 쓰지 않음
          break;
        case 'fail':
          if (k === 'Enter' || k === 'r' || k === 'R') { retry(); handled = true; }
          if (k === ' ') handled = true;
          break;
        default:
          if (k === ' ' || k.startsWith('Arrow')) handled = inRoot || t === document.body;
      }
      if (handled) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, choose, complete, openRules, patch, retry, startForest]);

  /* ------------------------------------------------------------------ */
  /* 렌더                                                                */
  /* ------------------------------------------------------------------ */

  const ex = s.ex ?? stageFor(s.node, s.line);
  const lines = linesOf(s.node);
  const line = lines[s.line];
  const cue = line?.cue;
  const qNode: QuestionId | null = isQuestion(s.node) ? s.node : null;
  const choices = qNode ? QUESTIONS[qNode].choices : null;
  const has = (f: string) => s.fx.includes(f);
  const choosing = s.phase === 'choice';
  const bgNow = s.bg;

  // 진행 표시: 질문 4개
  const failedAt = isFail(s.node) ? ({ FAIL_PATH: 0, FAIL_PLANT: 1, FAIL_FATIGUE: 2 } as const)[s.node] : -1;
  const qIndex = qNode ? QUESTION_ORDER.indexOf(qNode) : isSuccess(s.node) ? 4 : failedAt >= 0 ? failedAt : -1;
  const showProgress = s.node !== 'INTRO' && s.node !== 'RULES';

  const explorerSrc = asset(pose === 'walk' || pose === 'plow' ? (frame ? 'characters/explorer-walk-b.svg' : 'characters/explorer-walk-a.svg') : 'characters/explorer-idle.svg');

  const onStageClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    rootRef.current?.focus({ preventScroll: true });
    if (s.phase === 'dialogue' || s.phase === 'success') advance();
  };

  const hot = (idx: 0 | 1) => ({
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); if (sRef.current.phase === 'choice') choose(idx); else advance(); },
    onMouseEnter: () => { if (sRef.current.phase === 'choice') { patch({ sel: idx }); sfx.current?.play('hover'); } },
  });

  const worldCls = ['gs-world', ...s.fx.map(f => 'fx-' + f)].join(' ');

  return (
    <div
      ref={rootRef}
      className={`gyeongsang-game phase-${s.phase}`}
      tabIndex={-1}
      onClick={onStageClick}
      onPointerDown={() => sfx.current?.wake()}
      aria-label="경상 · 누항사 · 생존의 선택"
    >
      <div className={worldCls}>
        {(Object.keys(BGS) as BgKey[]).map(k => (
          <img key={k} className={'gs-bg' + (k === bgNow ? ' on' : '')} src={BGS[k]} alt="" draggable={false} />
        ))}

        {/* ---------- 장면별 오브젝트 ---------- */}
        {bgNow === 'forest' && (
          <button
            type="button"
            className={'gs-obj gs-paper' + (cue === 'paper' || s.phase === 'action' ? ' glow' : '') + (s.phase === 'rules' ? ' taken' : '')}
            style={{ left: '63%', bottom: '21%', width: '8.5%' }}
            onClick={e => { e.stopPropagation(); if (s.phase === 'action') openRules(); else advance(); }}
            tabIndex={s.phase === 'action' ? 0 : -1}
            aria-label="떨어진 종이"
          ><img src={imgPaper} alt="" draggable={false} /></button>
        )}

        {bgNow === 'crossroads' && <>
          <img className="gs-smoke" src={imgSmoke} alt="" style={{ left: '78.6%', bottom: '52%', width: '6%' }} />
          <img className="gs-smoke s2" src={imgSmoke} alt="" style={{ left: '87.2%', bottom: '50%', width: '4.4%' }} />
          <div className={'gs-cue-ring' + (cue === 'smoke' && s.phase === 'dialogue' ? ' on' : '')} style={{ left: '76%', bottom: '44%', width: '17%', height: '24%' }} />
          <div className={'gs-cue-ring' + (cue === 'thicket' && s.phase === 'dialogue' ? ' on' : '')} style={{ left: '1%', bottom: '24%', width: '38%', height: '36%' }} />
          {choosing && <>
            <div className={'gs-hot' + (s.sel === 0 ? ' sel' : '')} style={{ left: '0%', bottom: '22%', width: '40%', height: '40%' }} {...hot(0)} aria-hidden />
            <div className={'gs-hot' + (s.sel === 1 ? ' sel' : '')} style={{ left: '57%', bottom: '28%', width: '38%', height: '30%' }} {...hot(1)} aria-hidden />
          </>}
        </>}

        {(bgNow === 'hut') && <>
          <div className={'gs-pot' + (has('pot-bad') ? ' bad' : '') + (has('pot-good') ? ' good' : '') + (cue === 'pot' ? ' cue' : '')} style={{ left: '62%', bottom: '19%', width: '11%' }}>
            <img className="gs-steam" src={imgSmoke} alt="" />
            <img src={imgPot} alt="" draggable={false} />
          </div>
          <div className="gs-virtual-tag" style={{ left: '1%', bottom: '38%', width: '16%' }}>게임 속 가상의 풀</div>
          <div className="gs-virtual-tag" style={{ left: '83%', bottom: '38%', width: '16%' }}>게임 속 가상의 풀</div>
          <button type="button" tabIndex={-1} aria-label="이파리가 둥근 풀"
            className={'gs-obj gs-plant' + (cue === 'plants' ? ' cue' : '') + (choosing && s.sel === 0 ? ' sel' : '') + (has('pick-round') ? ' picked' : '')}
            style={{ left: '1.5%', bottom: '10%', width: '15%' }}
            {...hot(0)}
          ><img src={imgRound} alt="" draggable={false} /></button>
          <button type="button" tabIndex={-1} aria-label="이파리가 뾰족한 풀"
            className={'gs-obj gs-plant' + (cue === 'plants' ? ' cue' : '') + (choosing && s.sel === 1 ? ' sel' : '') + (has('pick-pointed') ? ' picked' : '')}
            style={{ left: '83.5%', bottom: '10%', width: '15%' }}
            {...hot(1)}
          ><img src={imgPointed} alt="" draggable={false} /></button>
        </>}

        {bgNow === 'neighbor' && <>
          <div className={'gs-doorway' + (has('door-open') ? ' open' : '')} style={{ left: '64.36%', top: '57.9%', width: '7.03%', height: '22.3%' }}>
            <div className="glow" />
            <button type="button" tabIndex={-1} aria-label="이웃집 문"
              className={'gs-door' + (has('knock') ? ' knock' : '') + (cue === 'door' ? ' cue' : '') + (choosing && s.sel === 0 ? ' sel' : '')}
              {...hot(0)}
            >
              <span className="leaf l" style={{ backgroundImage: `url("${imgDoor}")` }} />
              <span className="leaf r" style={{ backgroundImage: `url("${imgDoor}")` }} />
            </button>
          </div>
          <img className={'gs-ox' + (cue === 'ox' ? ' cue' : '')} src={imgOx} alt="" draggable={false} style={{ left: '79%', bottom: '11%', width: '17%' }} />
          <svg className="gs-fence" viewBox="0 0 500 100" preserveAspectRatio="none" style={{ left: '75%', bottom: '12%', width: '25%', height: '9%' }}>
            <defs><linearGradient id="gsRail" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#7a5a40" /><stop offset="1" stopColor="#3d2b1f" /></linearGradient></defs>
            <path d="M0 18 Q250 8 500 16 L500 34 Q250 26 0 36Z M0 62 Q250 54 500 60 L500 78 Q250 72 0 80Z" fill="url(#gsRail)" stroke="#2a1d14" strokeWidth="2" />
            <path d="M40 0 L44 100 M180 0 L183 100 M330 0 L333 100 M470 0 L474 100" stroke="#3f2d20" strokeWidth="14" />
          </svg>
          {choosing && <div className={'gs-hot' + (s.sel === 1 ? ' sel' : '')} style={{ left: '0%', bottom: '18%', width: '44%', height: '22%' }} {...hot(1)} aria-hidden />}
          <div className="gs-dust" style={{ left: '14%', bottom: '20%', width: '16%' }} />
        </>}

        {bgNow === 'hut-dawn' && s.node === 'Q4' && (
          <img className={'gs-letter' + (cue === 'letter' ? ' in' : '') + (has('letter-keep') ? ' keep' : '') + (has('letter-fold') ? ' fold' : '')}
            src={imgLetter} alt="" draggable={false} style={{ left: '55%', bottom: '24%', width: '10%' }} />
        )}

        {bgNow === 'forest' && s.phase === 'action' && (
          <button type="button" className="gs-float-action" style={{ left: '67.25%', bottom: '33%' }}
            onClick={e => { e.stopPropagation(); openRules(); }}>
            종이를 펼쳐 본다 <kbd>Enter</kbd>
          </button>
        )}

        {/* ---------- 탐험가 ---------- */}
        <div
          className={`gs-explorer pose-${ex.pose}`}
          style={{ left: `${ex.x}%`, bottom: `${ex.b}%`, height: `${ex.h}%`, transitionDuration: `${ex.dur ?? 0}ms` }}
        >
          <img src={explorerSrc} alt="탐험가" draggable={false} />
        </div>

        <div className="gs-fog" />
        <div className="gs-night" />
      </div>

      {/* ---------- HUD ---------- */}
      {showProgress && (
        <ol className="gs-progress" aria-label="진행 상황">
          {['갈림길', '풀죽', '소', '편지'].map((label, i) => (
            <li key={label} className={(i < qIndex ? 'done' : i === qIndex && failedAt < 0 && qIndex < 4 ? 'now' : '') + (i === failedAt ? ' failed' : '')}>
              <i />{label}
            </li>
          ))}
        </ol>
      )}
      {s.card && <div className="gs-card" key={s.node + s.run}>{s.card}</div>}

      {/* ---------- 대화창 ---------- */}
      {line && (s.phase === 'dialogue' || s.phase === 'choice' || s.phase === 'action' || (s.phase === 'acting' && isQuestion(s.node))) && (
        <div className={'gs-dialogue' + (choosing ? ' choosing' : '') + (s.phase === 'acting' ? ' dim' : '')}>
          {line.kind === 'thought' && <div className="gs-speaker">탐험가</div>}
          <p className={'gs-line ' + line.kind}>
            {line.kind === 'thought' ? '「' : ''}{line.text.slice(0, s.phase === 'dialogue' ? s.chars : line.text.length)}{line.kind === 'thought' && (s.phase !== 'dialogue' || s.chars >= line.text.length) ? '」' : ''}
          </p>
          {s.phase === 'dialogue' && s.chars >= line.text.length && <span className="gs-next" aria-hidden>▼</span>}
          {s.phase === 'dialogue' && s.run === 1 && s.node === 'INTRO' && s.line < 2 && <span className="gs-hint">클릭 또는 Space로 넘기기</span>}

          {choosing && choices && (
            <div className="gs-choices" role="group" aria-label="선택지">
              {choices.map((c, i) => (
                <button key={c.id} type="button"
                  className={'gs-choice' + (s.sel === i ? ' sel' : '')}
                  onClick={e => { e.stopPropagation(); choose(i as 0 | 1); }}
                  onMouseEnter={() => patch({ sel: i as 0 | 1 })}
                  onFocus={() => patch({ sel: i as 0 | 1 })}
                >
                  <kbd>{i + 1}</kbd><span>{c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------- 규칙 종이 ---------- */}
      {s.phase === 'rules' && (
        <div className="gs-modal-wrap" onClick={e => e.stopPropagation()}>
          <article className="gs-rules" role="dialog" aria-label="숲의 규칙">
            <h2>숲의 규칙</h2>
            {RULES.map(t => <p key={t}>{t}</p>)}
            {TEST_PROFILE.q2Hint && <p className="proposed">{RULES_PROPOSED_HINT}</p>}
            <p className="note">※ {RULES_NOTE}</p>
            <div className="gs-rules-foot">
              <span className="gs-keyhint">Enter</span>
              <button type="button" className="gs-btn primary" onClick={startForest} autoFocus>숲으로 들어간다</button>
            </div>
          </article>
        </div>
      )}

      {/* ---------- 실패 ---------- */}
      {s.phase === 'fail' && isFail(s.node) && (
        <div className={'gs-modal-wrap fail' + (s.failShown ? ' show' : '')} onClick={e => e.stopPropagation()}>
          <section className="gs-result fail" role="alertdialog" aria-label="생존 실패">
            <div className="gs-kicker">생존 실패</div>
            <h2>{FAIL_TEXT[s.node]}</h2>
            <p className="sub">생존 실패</p>
            <div className="gs-actions">
              <button type="button" className="gs-btn secondary" onClick={exitGame} disabled={!s.failShown}>지도로 돌아가기</button>
              <button type="button" className="gs-btn primary" onClick={retry} disabled={!s.failShown} autoFocus>처음부터 다시</button>
            </div>
            <div className="gs-keyhint-row">Enter · 처음부터 다시</div>
          </section>
        </div>
      )}

      {/* ---------- 성공 ---------- */}
      {(s.phase === 'success' || s.phase === 'done') && isSuccess(s.node) && (
        <section className="gs-result success" role="dialog" aria-label="생존">
          <div className="gs-kicker">생존 · {SUCCESS_TEXT[s.node].ending}</div>
          <p className="gs-success-text">{SUCCESS_TEXT[s.node].text.slice(0, s.phase === 'done' ? undefined : s.chars)}</p>
          <p className={'gs-bridge' + (s.successStep >= 1 ? ' on' : '')}>「{SUCCESS_BRIDGE}」</p>
          <div className="gs-actions">
            <button type="button" className="gs-btn primary" disabled={s.successStep < 2 || s.phase === 'done'}
              onClick={e => { e.stopPropagation(); complete(); }}>
              {s.phase === 'done' ? '연꽃 조각을 찾았다' : '숲을 떠난다'}
            </button>
          </div>
        </section>
      )}

      <div className={'gs-fade' + (s.phase === 'fade' ? ' on' : '')} />
    </div>
  );
}
