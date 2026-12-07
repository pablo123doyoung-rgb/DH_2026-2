import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { sound } from '../../state/audio';
import './game.css';

export const stageInfo = {
  work: '춘향전',
  title: '사랑의 박동',
  description: '광한루에 남은 약속의 빛을 따라 장단을 맞추고 생명의 맥박을 모으세요.',
  controls: '빛 구슬이 왼쪽 판정 고리와 겹치는 순간 Space 키를 누르거나 클릭하세요. Esc는 일시정지입니다.',
};

type Phase = 'intro' | 'countin' | 'playing' | 'paused' | 'cleared' | 'success' | 'failed';
type Result = 'perfect' | 'good' | 'miss';
type Note = { id: number; at: number; section: 0 | 1 | 2 };
type Mark = { result: Result; delta: number | null };

const BEAT = 600;
const COUNT_IN = BEAT * 4;
const TRAVEL = 1_800;
const PERFECT = 80;
const GOOD = 160;
const CATCH = 260;
const GOAL = 45;
const SECTIONS = ['약속의 선율', '깊어지는 마음', '고조되는 박동'] as const;

const NOTES: Note[] = (() => {
  const beats: Array<[number, 0 | 1 | 2]> = [];
  for (let b = 0; b < 16; b += 2) beats.push([b, 0]);
  for (let b = 16; b < 32; b++) beats.push([b, 1]);
  for (let b = 32; b < 48; b++) { beats.push([b, 2]); if (b % 4 === 1) beats.push([b + .5, 2]); }
  return beats.map(([b, section], id) => ({ id, at: COUNT_IN + b * BEAT, section }));
})();
const LIMIT = NOTES[NOTES.length - 1].at + 1_500;
const MAX_POINTS = NOTES.length * 2;

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `00:${String(s).padStart(2, '0')}`;
};

export default function RegionalGame({ onComplete, onExit }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [now, setNow] = useState(0);
  const [, force] = useState(0);
  const phaseRef = useRef<Phase>('intro');
  const clock = useRef({ origin: 0, pausedAt: 0 });
  const marks = useRef(new Map<number, Mark>());
  const scheduled = useRef(new Set<number>());
  const stats = useRef({ points: 0, combo: 0, best: 0, hits: 0 });
  const feedback = useRef<{ text: string; tone: Result | 'early' | 'late' | 'idle'; at: number }>({ text: '', tone: 'idle', at: -1e9 });
  const clearedAt = useRef(0);
  const raf = useRef<number | null>(null);
  const done = useRef(onComplete);
  const leave = useRef(onExit);
  done.current = onComplete;
  leave.current = onExit;

  const go = useCallback((next: Phase) => { phaseRef.current = next; setPhase(next); }, []);
  const elapsed = () => performance.now() - clock.current.origin;

  const begin = useCallback(() => {
    sound.start();
    marks.current.clear();
    scheduled.current.clear();
    stats.current = { points: 0, combo: 0, best: 0, hits: 0 };
    feedback.current = { text: '', tone: 'idle', at: -1e9 };
    clock.current.origin = performance.now();
    setNow(0);
    go('countin');
  }, [go]);

  const record = useCallback((note: Note, result: Result, delta: number | null, t: number) => {
    if (marks.current.has(note.id)) return;
    marks.current.set(note.id, { result, delta });
    const s = stats.current;
    if (result === 'miss') {
      s.combo = 0;
      feedback.current = { text: '놓쳤어요', tone: 'miss', at: t };
    } else {
      s.points += result === 'perfect' ? 2 : 1;
      s.hits++;
      s.combo++;
      s.best = Math.max(s.best, s.combo);
      const lean = delta === null || result === 'perfect' ? '' : delta < 0 ? ' · 조금 빨라요' : ' · 조금 느려요';
      feedback.current = s.combo > 0 && s.combo % 8 === 0
        ? { text: `${s.combo}연속 · 마음이 이어져요`, tone: 'perfect', at: t }
        : { text: (result === 'perfect' ? '정확해요' : '좋아요') + lean, tone: result, at: t };
      sound.tone(result === 'perfect' ? 1046.5 : 784, .22, .09, 0, 'triangle');
    }
    if (s.points >= GOAL && phaseRef.current === 'playing') {
      clearedAt.current = t;
      sound.effect('bloom');
      go('cleared');
    }
  }, [go]);

  const hit = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const t = elapsed();
    let target: Note | undefined;
    let best = Infinity;
    for (const n of NOTES) {
      if (marks.current.has(n.id)) continue;
      const d = Math.abs(t - n.at);
      if (d < best) { best = d; target = n; }
      if (n.at > t + CATCH) break;
    }
    if (!target || best > CATCH) {
      feedback.current = { text: '빛 구슬이 고리에 닿을 때 눌러요', tone: 'idle', at: t };
      force(v => v + 1);
      return;
    }
    const delta = t - target.at;
    const d = Math.abs(delta);
    if (d <= PERFECT) record(target, 'perfect', delta, t);
    else if (d <= GOOD) record(target, 'good', delta, t);
    else {
      record(target, 'miss', delta, t);
      feedback.current = { text: delta < 0 ? '너무 빨라요' : '너무 늦었어요', tone: delta < 0 ? 'early' : 'late', at: t };
    }
  }, [record]);

  const pause = useCallback(() => {
    if (phaseRef.current !== 'playing' && phaseRef.current !== 'countin') return;
    clock.current.pausedAt = performance.now();
    go('paused');
  }, [go]);

  const resume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    // 멈춘 시간만큼 기준점을 밀어 입력 판정이 어긋나지 않게 한다. 직전 박자는 다시 듣도록 1박 되감는다.
    clock.current.origin += performance.now() - clock.current.pausedAt + BEAT;
    scheduled.current.clear();
    for (const id of marks.current.keys()) scheduled.current.add(id);
    go(elapsed() < COUNT_IN ? 'countin' : 'playing');
  }, [go]);

  useEffect(() => {
    if (phase !== 'countin' && phase !== 'playing' && phase !== 'cleared') return;
    const frame = () => {
      const p = phaseRef.current;
      if (p !== 'countin' && p !== 'playing' && p !== 'cleared') return;
      const t = elapsed();

      if (p === 'countin') {
        const beat = Math.floor(t / BEAT);
        if (beat >= 0 && beat < 4 && !scheduled.current.has(-1 - beat)) {
          scheduled.current.add(-1 - beat);
          sound.tone(beat === 3 ? 880 : 660, .12, .07, 0, 'square');
        }
        if (t >= COUNT_IN - 1) go('playing');
      }

      if (p === 'playing') {
        // 박자음은 판정 시각보다 살짝 앞서 예약해 소리와 판정이 같은 순간에 맞도록 한다.
        for (const n of NOTES) {
          if (n.at - t > 120) break;
          if (!scheduled.current.has(n.id) && n.at - t > -20) {
            scheduled.current.add(n.id);
            const delay = Math.max(0, (n.at - t) / 1000);
            sound.tone(n.section === 2 ? 392 : 329.63, .18, .05, delay, 'sine');
            sound.tone(n.section === 2 ? 196 : 164.81, .3, .04, delay, 'triangle');
          }
        }
        for (const n of NOTES) {
          if (n.at > t) break;
          if (!marks.current.has(n.id) && t > n.at + GOOD) record(n, 'miss', null, t);
        }
        if (phaseRef.current === 'playing' && t >= LIMIT) {
          go(stats.current.points >= GOAL ? 'success' : 'failed');
          return;
        }
      }

      if (p === 'cleared' && t - clearedAt.current > 1_800) {
        go('success');
        done.current();
        return;
      }

      setNow(t);
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
    return () => { if (raf.current !== null) cancelAnimationFrame(raf.current); raf.current = null; };
  }, [phase, go, record]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        if (e.repeat) return;
        if (phaseRef.current === 'playing') { e.preventDefault(); hit(); }
        else if (phaseRef.current === 'paused' && e.code === 'Space') { e.preventDefault(); resume(); }
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phaseRef.current === 'paused') resume(); else pause();
      }
    };
    const onHide = () => { if (document.hidden) pause(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onHide); };
  }, [hit, pause, resume]);

  const s = stats.current;
  const t = now;
  const active = phase === 'countin' || phase === 'playing' || phase === 'paused' || phase === 'cleared';
  const gauge = Math.min(100, (s.points / GOAL) * 100);
  const remain = phase === 'intro' ? LIMIT - COUNT_IN : Math.max(0, LIMIT - Math.max(COUNT_IN, t));
  const timeShare = remain / (LIMIT - COUNT_IN);
  const section: number = t < COUNT_IN ? -1 : NOTES.find(n => n.at >= t - GOOD)?.section ?? 2;
  const left = NOTES.filter(n => !marks.current.has(n.id)).length;
  const reachable = s.points + left * 2 >= GOAL;
  const fb = feedback.current;
  const fbAlive = t - fb.at < 700;
  const countBeat = t < COUNT_IN ? 4 - Math.floor(t / BEAT) : 0;
  const pulse = t >= COUNT_IN ? 1 - ((t - COUNT_IN) % BEAT) / BEAT : 0;

  return (
    <section className="jeolla-game" aria-label="사랑의 박동 리듬 게임">
      <div className="jg-backdrop" />
      <div className="jg-vignette" />

      <header className="jr-top">
        <div className="jg-location"><span>남원 · 광한루</span><b>춘향전</b></div>
        <div className="jr-hud" aria-live="off">
          <div className={`jr-timer ${timeShare < .25 && phase === 'playing' ? 'is-low' : ''}`}>
            <small>남은 시간</small>
            <strong>{fmt(remain)}</strong>
            <span className="jr-timebar"><i style={{ transform: `scaleX(${timeShare})` }} /></span>
          </div>
          <div className="jr-goal">
            <div className="jr-goal-head"><small>생명의 맥박</small><b>{s.points}<i> / {GOAL}</i></b></div>
            <span className="jr-goalbar"><i style={{ width: `${gauge}%` }} /><em style={{ left: `${(GOAL / GOAL) * 100}%` }} /></span>
            <small className="jr-goal-note">{phase === 'playing' && !reachable ? '이번에는 목표에 닿기 어려워요' : '목표에 닿는 즉시 클리어'}</small>
          </div>
          <div className="jr-combo"><small>연속</small><strong>{s.combo}</strong></div>
          {active && phase !== 'cleared' && <button className="jr-pause" onClick={phase === 'paused' ? resume : pause} aria-label={phase === 'paused' ? '계속하기' : '일시정지'}>{phase === 'paused' ? '계속' : '일시정지'}</button>}
        </div>
      </header>

      <div className="jr-section" aria-live="polite">
        {phase === 'countin' ? '장단을 들어 보세요' : section >= 0 && active ? SECTIONS[section] : ''}
      </div>

      <div className="jr-stage" onPointerDown={e => {
        if ((e.target as HTMLElement).closest('button')) return;
        hit();
      }}>
        <div className="jr-lane">
          <div className="jr-string" />
          {active && Array.from({ length: 12 }, (_, i) => {
            const beatAt = COUNT_IN + (Math.floor((t - COUNT_IN) / BEAT) + i) * BEAT;
            const x = (beatAt - t) / TRAVEL;
            if (x < -.05 || x > 1) return null;
            return <span key={beatAt} className="jr-tick" style={{ left: `calc(var(--hit) + ${x} * (100% - var(--hit)))` }} />;
          })}
          {active && NOTES.map(n => {
            const x = (n.at - t) / TRAVEL;
            const mark = marks.current.get(n.id);
            if (x > 1.02 || x < -.25) return null;
            if (mark && mark.result !== 'miss') return null;
            const close = Math.abs(n.at - t) <= GOOD;
            return (
              <span key={n.id}
                className={`jr-note s${n.section} ${mark ? 'is-miss' : ''} ${close ? 'is-close' : ''}`}
                style={{ left: `calc(var(--hit) + ${x} * (100% - var(--hit)))` }}>
                <i style={{ transform: `scale(${1 + Math.max(0, Math.min(1, x * 3)) * 1.4})`, opacity: Math.max(0, 1 - x * 2.2) }} />
              </span>
            );
          })}
          <div className={`jr-gate tone-${fbAlive ? fb.tone : 'idle'}`} style={{ ['--pulse' as string]: pulse }}>
            <span className="jr-gate-ring" />
            <span className="jr-gate-core" />
            {countBeat > 0 && phase === 'countin' && <b className="jr-count" key={countBeat}>{countBeat}</b>}
          </div>
          {fbAlive && fb.text && <p className={`jr-feedback tone-${fb.tone}`} key={fb.at}>{fb.text}</p>}
        </div>
        <p className="jr-hint">{phase === 'playing' ? '빛 구슬이 고리에 겹칠 때 Space · 클릭' : phase === 'countin' ? '네 번째 박 다음부터 구슬이 고리에 닿아요' : ''}</p>
      </div>

      {phase === 'intro' && <div className="jg-overlay">
        <div className="jg-modal jr-modal">
          <span className="jg-overline">전라 · 춘향전</span>
          <h2>사랑의 박동</h2>
          <p>광한루 연못 위로 춘향과 몽룡의 약속이 빛 구슬이 되어 흐릅니다. 장단에 맞춰 그 빛을 붙잡아 생명의 맥박을 모아 주세요.</p>
          <div className="jr-demo" aria-hidden="true"><span className="jr-demo-gate" /><span className="jr-demo-note" /></div>
          <ul className="jr-rules">
            <li><b>언제 누르나요?</b><span>오른쪽에서 오는 빛 구슬이 왼쪽 고리와 겹칠 때 Space 또는 클릭.</span></li>
            <li><b>어떻게 클리어하나요?</b><span>맥박 {GOAL}점을 모으는 순간 바로 클리어. 정확 2점 · 좋음 1점.</span></li>
            <li><b>시간은요?</b><span>{Math.round((LIMIT - COUNT_IN) / 1000)}초 동안 {NOTES.length}개의 박이 옵니다. 놓쳐도 점수는 깎이지 않아요.</span></li>
          </ul>
          <button className="jg-primary" onClick={begin} autoFocus>장단 시작하기 <span>→</span></button>
          <small className="jr-modal-foot">시작하면 네 박의 준비 장단이 먼저 울립니다 · Esc 일시정지</small>
        </div>
      </div>}

      {phase === 'paused' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-overline">잠시 멈춤</span><h2>장단을 쉬고 있어요</h2>
        <p>계속하면 한 박 앞에서 다시 이어집니다. 지금까지 모은 맥박은 그대로예요.</p>
        <div className="jg-result-score"><b>{s.points}</b><span> / {GOAL} · 생명의 맥박</span></div>
        <div className="jg-result-actions">
          <button className="jg-primary" onClick={resume} autoFocus>계속하기 <span>▶</span></button>
          <button className="jg-secondary" onClick={begin}>처음부터</button>
          <button className="jg-secondary" onClick={() => leave.current()}>지도로</button>
        </div>
      </div></div>}

      {phase === 'cleared' && <div className="jr-cleared" role="status"><span>목표 달성</span><b>약속의 빛이 모였습니다</b></div>}

      {phase === 'success' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-result-seal">花</span><span className="jg-overline">약속이 이어졌습니다</span><h2>두 마음이 이어졌습니다</h2>
        <p>멀리 떨어져서도 잊지 않은 춘향과 몽룡의 약속. 두 박동이 하나로 겹친 자리에 사랑의 조각이 피어납니다.</p>
        <div className="jr-summary">
          <div><b>{s.points}</b><small>맥박</small></div>
          <div><b>{s.hits}/{NOTES.length}</b><small>적중</small></div>
          <div><b>{s.best}</b><small>최대 연속</small></div>
        </div>
        <div className="jg-lotus-light" />
      </div></div>}

      {phase === 'failed' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-overline">장단은 계속됩니다</span><h2>맥박이 조금 모자랐어요</h2>
        <p>{s.points >= GOAL * .7 ? '거의 다 왔어요. ' : ''}구슬이 고리의 한가운데에 겹칠 때 누르면 정확 판정(2점)을 받기 쉬워요.</p>
        <div className="jr-summary">
          <div><b>{s.points}/{GOAL}</b><small>맥박</small></div>
          <div><b>{s.hits}/{NOTES.length}</b><small>적중</small></div>
          <div><b>{Math.round((s.points / MAX_POINTS) * 100)}%</b><small>정확도</small></div>
        </div>
        <div className="jg-result-actions"><button className="jg-primary" onClick={begin} autoFocus>다시 도전하기 <span>↻</span></button><button className="jg-secondary" onClick={() => leave.current()}>지도로</button></div>
      </div></div>}
    </section>
  );
}
