import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { asset } from '../../assets';
import './game.css';

export const stageInfo = {
  work: '춘향전',
  title: '사랑의 박동',
  description: '광한루에 남은 약속의 빛을 따라 리듬을 완성하고 생명의 맥박을 모으세요.',
  controls: '빛의 파동이 중앙 목표 링에 닿는 순간 클릭하거나 Space 키를 누르세요.',
};

type Phase = 'intro' | 'playing' | 'success' | 'failed' | 'interrupted';
type Note = { id: number; hitAt: number; travel: number; phase: 'steady' | 'build' };
type Result = 'perfect' | 'good' | 'miss';
type Judged = { id: number; result: Result; delta: number | null; points: number };

// v18.0의 승인 전 시험 프로필을 그대로 분리해 사용한다.
const PROFILE = {
  duration: 40_000, activeFrom: 10_000, activeUntil: 35_000,
  perfect: 110, good: 220, travel: 1_200, threshold: 45,
};
const NOTES: Note[] = [
  ...Array.from({ length: 13 }, (_, i) => ({
    id: i, hitAt: 10_750 + i * 750, travel: PROFILE.travel, phase: 'steady' as const,
  })),
  ...Array.from({ length: 24 }, (_, i) => ({
    id: i + 13, hitAt: 20_600 + i * 600, travel: PROFILE.travel, phase: 'build' as const,
  })),
];

function judge(delta: number): { result: Result; points: number } {
  const distance = Math.abs(delta);
  if (distance <= PROFILE.perfect) return { result: 'perfect', points: 2 };
  if (distance <= PROFILE.good) return { result: 'good', points: 1 };
  return { result: 'miss', points: 0 };
}

export default function RegionalGame({ onComplete, onExit }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [elapsed, setElapsed] = useState(0);
  const [points, setPoints] = useState(0);
  const [judged, setJudged] = useState<Judged[]>([]);
  const [feedback, setFeedback] = useState('준비가 되면 시작하세요');
  const [lastResult, setLastResult] = useState<Result | null>(null);
  const startAt = useRef(0);
  const raf = useRef<number | null>(null);
  const phaseRef = useRef<Phase>('intro');
  const judgedRef = useRef<Map<number, Judged>>(new Map());
  const pointsRef = useRef(0);
  const completeRef = useRef(false);
  const lastFrame = useRef(0);
  const onCompleteRef = useRef(onComplete);
  const onExitRef = useRef(onExit);
  onCompleteRef.current = onComplete;
  onExitRef.current = onExit;

  const judgedIds = useMemo(() => new Set(judged.map(item => item.id)), [judged]);
  const updatePhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const addJudgment = useCallback((note: Note, result: Result, delta: number | null) => {
    if (judgedRef.current.has(note.id)) return;
    const earned = result === 'perfect' ? 2 : result === 'good' ? 1 : 0;
    const item: Judged = { id: note.id, result, delta, points: earned };
    judgedRef.current.set(note.id, item);
    pointsRef.current += earned;
    setPoints(pointsRef.current);
    setJudged(Array.from(judgedRef.current.values()));
    setLastResult(result);
    setFeedback(result === 'perfect' ? '정확해요 · PERFECT' : result === 'good' ? '좋아요 · GOOD' : '박동을 놓쳤어요');
  }, []);

  const begin = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    judgedRef.current.clear();
    pointsRef.current = 0;
    completeRef.current = false;
    setJudged([]); setPoints(0); setElapsed(0); setLastResult(null);
    setFeedback('빛이 링에 닿는 순간을 맞춰 보세요');
    startAt.current = performance.now();
    lastFrame.current = startAt.current;
    updatePhase('playing');
  }, [updatePhase]);

  const retry = useCallback(() => {
    begin();
  }, [begin]);

  const exit = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    updatePhase('interrupted');
    onExitRef.current();
  }, [updatePhase]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const frame = (now: number) => {
      if (phaseRef.current !== 'playing') return;
      // 탭 전환/장시간 프레임 정지에서 자동 진행 또는 숨은 성공을 허용하지 않는다.
      if (now - lastFrame.current > 1_500) {
        updatePhase('interrupted');
        setFeedback('화면이 잠시 중단되어 리듬이 어긋났습니다. 다시 도전해 주세요.');
        return;
      }
      lastFrame.current = now;
      const t = now - startAt.current;
      setElapsed(Math.min(t, PROFILE.duration));
      NOTES.forEach(note => {
        if (!judgedRef.current.has(note.id) && t > note.hitAt + PROFILE.good) {
          addJudgment(note, 'miss', null);
        }
      });
      if (t >= PROFILE.activeUntil) {
        // 35초에 결과를 고정하고 이후 입력은 받지 않는다.
        NOTES.forEach(note => {
          if (!judgedRef.current.has(note.id)) addJudgment(note, 'miss', null);
        });
        updatePhase('playing'); // phase remains active during 35~40s resolve window
      }
      if (t >= PROFILE.duration && !completeRef.current) {
        completeRef.current = true;
        if (pointsRef.current >= PROFILE.threshold) {
          updatePhase('success');
          setFeedback('약속의 빛이 모였습니다. 두 번째 힘을 얻을 준비가 되었어요.');
          onCompleteRef.current();
        } else {
          updatePhase('failed');
          setFeedback('박동이 아직 충분히 모이지 않았습니다. 다시 리듬에 맞춰 보세요.');
        }
        return;
      }
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
    return () => { if (raf.current !== null) cancelAnimationFrame(raf.current); raf.current = null; };
  }, [phase, addJudgment, updatePhase]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && phaseRef.current === 'playing') {
        updatePhase('interrupted');
        setFeedback('화면을 벗어나 리듬이 중단되었습니다. 다시 도전해 주세요.');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [updatePhase]);

  const hit = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const t = performance.now() - startAt.current;
    if (t < PROFILE.activeFrom || t >= PROFILE.activeUntil) return;
    // 입력 1회는 판정창 안의 미소비 노트 하나만 소비한다. 겹치면 최근접, 동률이면 먼저 오는 노트.
    const candidates = NOTES
      .filter(note => !judgedRef.current.has(note.id) && Math.abs(t - note.hitAt) <= PROFILE.good)
      .sort((a, b) => Math.abs(t - a.hitAt) - Math.abs(t - b.hitAt) || a.hitAt - b.hitAt);
    const target = candidates[0];
    if (!target) {
      setFeedback('아직 목표 링에 닿지 않았어요');
      setLastResult(null);
      return;
    }
    const outcome = judge(t - target.hitAt);
    addJudgment(target, outcome.result, t - target.hitAt);
  }, [addJudgment]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat && phaseRef.current === 'playing') {
        event.preventDefault();
        hit();
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [hit]);

  const activeNote = NOTES.find(note => !judgedIds.has(note.id) && elapsed <= note.hitAt + PROFILE.good);
  const noteProgress = activeNote
    ? Math.max(0, Math.min(1, 1 - (activeNote.hitAt - elapsed) / activeNote.travel))
    : 0;
  const progress = Math.min(100, Math.round(points / PROFILE.threshold * 100));
  const remaining = Math.max(0, Math.ceil((PROFILE.duration - elapsed) / 1000));
  const phaseLabel = elapsed < 10_000 ? '기억의 정원' : elapsed < 20_000 ? '약속의 선율' : elapsed < 35_000 ? '고조되는 박동' : '빛의 여운';

  return (
    <section className="jeolla-game" aria-label="사랑의 박동 리듬 게임">
      <div className="jg-backdrop" />
      <div className="jg-vignette" />
      <div className="jg-topline">
        <div className="jg-location"><span>남원 · 광한루</span><b>춘향전</b></div>
        <div className="jg-stage-mark">THE PULSE OF PROMISE <i>전라의 기억</i></div>
      </div>

      <img className="jg-explorer" src={asset('characters/explorer-idle.svg')} alt="광한루를 찾은 탐험가" />
      <div className="jg-scene-figures" aria-hidden="true">
        <div className="jg-memory jg-memory-left"><span className="jg-memory-hanbok">몽룡</span><small>기억 속의 약속</small></div>
        <div className="jg-memory jg-memory-right"><span className="jg-memory-hanbok">춘향</span><small>연못에 남은 마음</small></div>
      </div>

      <div className="jg-narrative">
        <span className="jg-overline">A PROMISE REMAINS</span>
        <p>{phase === 'intro'
          ? '광한루에 아직 두 사람의 약속이 남아 있는 듯하다.'
          : phase === 'success'
          ? '약속의 빛이 모였다. 심청에게 닿을 두 번째 힘을 얻을 수 있겠어.'
          : phase === 'failed'
          ? '박동이 아직 충분히 모이지 않았습니다.'
          : '빛이 목표에 닿는 순간, 그 박동을 붙잡으세요.'}</p>
      </div>

      <div className="jg-hud">
        <div className="jg-time"><small>남은 시간</small><strong>{phase === 'intro' ? '00:40' : `00:${String(remaining).padStart(2, '0')}`}</strong></div>
        <div className="jg-meter"><div className="jg-meter-head"><span>생명의 맥박</span><b>{points}<i> / 45</i></b></div><div className="jg-meter-track"><div className="jg-meter-fill" style={{ width: `${progress}%` }} /><span className="jg-meter-glint" /></div></div>
        <div className="jg-accuracy"><small>판정</small><strong>{judged.filter(x => x.result !== 'miss').length}<i> 적중</i></strong></div>
      </div>

      <div className={`jg-playfield ${elapsed >= 20_000 ? 'is-build' : ''}`} onPointerDown={event => {
        if ((event.target as HTMLElement).closest('button')) return;
        hit();
      }}>
        <div className="jg-orbit orbit-a" /><div className="jg-orbit orbit-b" />
        <div className="jg-target"><span /><i /><b>맞추기</b></div>
        {phase === 'playing' && activeNote && elapsed >= PROFILE.activeFrom && elapsed < PROFILE.activeUntil && (
          <div className="jg-wave" style={{ transform: `translate(-50%, -50%) scale(${Math.max(.18, 1.25 - noteProgress * (1.25 - 32 / 66) - Math.max(0, elapsed - activeNote.hitAt) / 900)})`, opacity: .28 + noteProgress * .72 }}>
            <span /><i />
          </div>
        )}
        <div className="jg-hit-feedback" key={`${lastResult}-${judged.length}`}>{lastResult && <b className={lastResult}>{lastResult === 'perfect' ? 'PERFECT' : lastResult === 'good' ? 'GOOD' : 'MISS'}</b>}</div>
        {phase === 'playing' && <button className="jg-hit-button" onPointerDown={e => { e.stopPropagation(); hit(); }} aria-label="리듬에 맞춰 클릭">박동 맞추기</button>}
      </div>

      <div className="jg-footer">
        <div className="jg-instruction">{phase === 'playing' ? <><span className="jg-live-dot" />{phaseLabel} · {feedback}</> : feedback}</div>
        <div className="jg-footer-right"><span>SPACE / CLICK</span><span>{judged.length} / 37</span></div>
      </div>

      {phase === 'intro' && <div className="jg-overlay">
        <div className="jg-modal">
          <span className="jg-overline">JEOLLA · CHUNHYANGJEON</span>
          <h2>사랑의 박동</h2>
          <p>광한루에 남은 춘향과 몽룡의 약속.<br/>빛의 파동에 맞춰 생명의 맥박을 모아 주세요.</p>
          <div className="jg-howto"><span>01</span><div><b>목표 링을 바라보세요</b><small>바깥의 빛이 중앙 링으로 다가옵니다.</small></div></div>
          <div className="jg-howto"><span>02</span><div><b>도착 순간 클릭 / SPACE</b><small>정확할수록 더 많은 맥박이 쌓입니다.</small></div></div>
          <div className="jg-modal-note">40초 · 37개 리듬 · 누적 게이지 차감 없음</div>
          <button className="jg-primary" onClick={begin}>리듬 시작하기 <span>→</span></button>
        </div>
      </div>}

      {phase === 'success' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-result-seal">花</span><span className="jg-overline">PROMISE GATHERED</span><h2>빛이 모였습니다</h2>
        <p>춘향과 몽룡의 약속이 생명의 박동으로 이어졌습니다.<br/>두 번째 힘을 얻을 준비가 되었어요.</p>
        <div className="jg-result-score"><b>{points}</b><span> / 45 · 생명의 맥박</span></div>
        <div className="jg-lotus-light" />
        <small>중앙 연꽃 조각은 전체 여정의 보상 화면에서 지급됩니다.</small>
      </div></div>}

      {phase === 'failed' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-overline">THE RHYTHM CONTINUES</span><h2>아직 박동이 모자랍니다</h2>
        <p>사랑의 실패나 마음의 부족을 뜻하는 것은 아닙니다.<br/>다시 리듬에 맞춰 빛을 붙잡아 보세요.</p>
        <div className="jg-result-score"><b>{points}</b><span> / 45 · 생명의 맥박</span></div>
        <div className="jg-result-actions"><button className="jg-primary" onClick={retry}>다시 도전하기 <span>↻</span></button><button className="jg-secondary" onClick={exit}>지도 돌아가기</button></div>
      </div></div>}

      {phase === 'interrupted' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-overline">RHYTHM INTERRUPTED</span><h2>리듬이 잠시 끊겼습니다</h2>
        <p>화면 전환으로 박자와 입력이 어긋났습니다.<br/>처음부터 다시 도전해 주세요.</p>
        <div className="jg-result-actions"><button className="jg-primary" onClick={retry}>다시 시작하기 <span>↻</span></button><button className="jg-secondary" onClick={exit}>지도 돌아가기</button></div>
      </div></div>}
    </section>
  );
}
