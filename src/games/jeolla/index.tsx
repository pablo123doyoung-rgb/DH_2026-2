import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { sound } from '../../state/audio';
import beatmap from './beatmap.json';
import './game.css';

export const stageInfo = {
  work: '춘향전',
  title: '사랑의 박동',
  description: '광한루에 남은 약속의 빛을 따라 장단을 맞추고 두 사람의 마음을 이어 주세요.',
  controls: '빛 구슬이 고리에 닿는 순간 Space 또는 클릭.',
};

type Phase = 'intro' | 'playing' | 'paused' | 'resuming' | 'cleared' | 'success' | 'failed';
type Result = 'perfect' | 'good' | 'miss';
type Note = { id: number; time: number; phase: number; bpm: number; accent: boolean };
type Mark = { result: Result; delta: number | null };
type Load = 'loading' | 'ready' | 'error';

const AUDIO_URL = `/assets/audio/${beatmap.audioFile}`;
const NOTES = beatmap.notes as Note[];
const COUNT_IN = beatmap.countInSeconds;
const PERFECT = beatmap.suggestedScoring.perfectWindowMs / 1000;
const GOOD = beatmap.suggestedScoring.goodWindowMs / 1000;
const GOAL = beatmap.suggestedScoring.targetPoints;
const MAX_POINTS = beatmap.suggestedScoring.maxPoints;
const CATCH = .19;
const TRAVEL = 1.7;
const END = NOTES[NOTES.length - 1].time + GOOD;
const PLAY_SPAN = END - COUNT_IN;
const RESUME_LEAD = 1.2;
// Slows the whole song (and every note with it) so first-time players get a longer, gentler run.
const RATE = 0.9;
const PLAY_SECONDS = PLAY_SPAN / RATE;
const shownBpm = (bpm: number) => Math.round(bpm * RATE);

const BEATS: Array<{ time: number; bar: boolean }> = (() => {
  const out: Array<{ time: number; bar: boolean }> = [];
  beatmap.tempoMap.forEach((seg, i) => {
    const next = beatmap.tempoMap[i + 1];
    const stop = next ? next.startSeconds - 1e-4 : END + TRAVEL;
    const step = 60 / seg.bpm;
    for (let k = 0; seg.startSeconds + k * step < stop; k++) {
      out.push({ time: seg.startSeconds + k * step, bar: (seg.startBeat + k) % beatmap.beatsPerBar === 0 });
    }
  });
  return out;
})();

const beatPosition = (t: number) => {
  const map = beatmap.tempoMap;
  let seg = map[0];
  for (const s of map) if (s.startSeconds <= t) seg = s;
  return seg.startBeat + (t - seg.startSeconds) * seg.bpm / 60;
};
const phaseAt = (t: number) => beatmap.phases.find(p => t < p.endSeconds) ?? beatmap.phases[beatmap.phases.length - 1];

const fmt = (s: number) => `00:${String(Math.max(0, Math.ceil(s))).padStart(2, '0')}`;

let bufferPromise: Promise<AudioBuffer> | null = null;
const loadBuffer = () => {
  bufferPromise ??= fetch(AUDIO_URL)
    .then(r => { if (!r.ok) throw new Error(`audio ${r.status}`); return r.arrayBuffer(); })
    .then(data => new OfflineAudioContext(2, 1, 44_100).decodeAudioData(data))
    .catch(err => { bufferPromise = null; throw err; });
  return bufferPromise;
};

export default function RegionalGame({ onComplete, onExit }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [load, setLoad] = useState<Load>('loading');
  const [now, setNow] = useState(0);
  const [, force] = useState(0);
  const phaseRef = useRef<Phase>('intro');
  const buffer = useRef<AudioBuffer | null>(null);
  const silent = useRef(false);
  const track = useRef<{ src: AudioBufferSourceNode | null; gain: GainNode | null; origin: number; offset: number }>({ src: null, gain: null, origin: 0, offset: 0 });
  const resumeAt = useRef(0);
  const marks = useRef(new Map<number, Mark>());
  const scheduled = useRef(new Set<number>());
  const stats = useRef({ points: 0, combo: 0, best: 0, hits: 0, perfect: 0 });
  const feedback = useRef<{ text: string; tone: Result | 'early' | 'late' | 'idle'; at: number }>({ text: '', tone: 'idle', at: -1e9 });
  const clearedAt = useRef(0);
  const finished = useRef(false);
  const raf = useRef<number | null>(null);
  const done = useRef(onComplete);
  const leave = useRef(onExit);
  done.current = onComplete;
  leave.current = onExit;

  const go = useCallback((next: Phase) => { phaseRef.current = next; setPhase(next); }, []);

  const fetchTrack = useCallback(() => {
    setLoad('loading');
    loadBuffer().then(b => { buffer.current = b; setLoad('ready'); }).catch(() => setLoad('error'));
  }, []);
  useEffect(fetchTrack, [fetchTrack]);

  const latency = () => {
    const c = sound.ctx;
    return c ? (c.outputLatency || c.baseLatency || 0) : 0;
  };

  const songTime = useCallback(() => {
    const c = sound.ctx;
    const tr = track.current;
    if (!c || phaseRef.current === 'paused' || phaseRef.current === 'resuming' || phaseRef.current === 'intro') return tr.offset;
    return (c.currentTime - latency() - tr.origin) * RATE;
  }, []);

  const stopTrack = useCallback((fade = .06) => {
    const c = sound.ctx;
    const { src, gain } = track.current;
    track.current.src = null;
    track.current.gain = null;
    if (!c || !src || !gain) return;
    const t0 = c.currentTime;
    gain.gain.cancelScheduledValues(t0);
    gain.gain.setValueAtTime(gain.gain.value, t0);
    gain.gain.linearRampToValueAtTime(0, t0 + fade);
    try { src.stop(t0 + fade + .05); } catch { /* already stopped */ }
    src.onended = () => { src.disconnect(); gain.disconnect(); };
  }, []);

  const playFrom = useCallback((offset: number) => {
    const c = sound.ctx;
    if (!c || !sound.master) return;
    stopTrack(.03);
    const when = c.currentTime + .06;
    track.current.origin = when - offset / RATE;
    track.current.offset = offset;
    if (silent.current || !buffer.current) return;
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buffer.current;
    src.playbackRate.value = RATE;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(1, when + .03);
    src.connect(gain);
    gain.connect(sound.master);
    src.start(when, Math.max(0, offset));
    track.current.src = src;
    track.current.gain = gain;
  }, [stopTrack]);

  const begin = useCallback(async (withoutMusic = false) => {
    if (!withoutMusic && !buffer.current) return;
    silent.current = withoutMusic;
    sound.start();
    sound.stop();
    try { await sound.ctx?.resume(); } catch { /* resumed on the next gesture */ }
    marks.current.clear();
    scheduled.current.clear();
    stats.current = { points: 0, combo: 0, best: 0, hits: 0, perfect: 0 };
    feedback.current = { text: '', tone: 'idle', at: -1e9 };
    finished.current = false;
    phaseRef.current = 'playing';
    playFrom(0);
    setNow(0);
    go('playing');
  }, [go, playFrom]);

  const record = useCallback((note: Note, result: Result, delta: number | null, t: number) => {
    if (marks.current.has(note.id)) return;
    marks.current.set(note.id, { result, delta });
    const s = stats.current;
    if (result === 'miss') {
      s.combo = 0;
      feedback.current = { text: '놓쳤어요', tone: 'miss', at: t };
    } else {
      s.points += result === 'perfect' ? beatmap.suggestedScoring.perfectPoints : beatmap.suggestedScoring.goodPoints;
      s.hits++;
      if (result === 'perfect') s.perfect++;
      s.combo++;
      s.best = Math.max(s.best, s.combo);
      const lean = delta === null || result === 'perfect' ? '' : delta < 0 ? ' · 조금 빨라요' : ' · 조금 느려요';
      feedback.current = s.combo > 0 && s.combo % 10 === 0
        ? { text: `${s.combo}연속 · 마음이 가까워져요`, tone: 'perfect', at: t }
        : { text: (result === 'perfect' ? '정확해요' : '좋아요') + lean, tone: result, at: t };
    }
    if (s.points >= GOAL && phaseRef.current === 'playing') {
      clearedAt.current = performance.now();
      stopTrack(1.1);
      sound.effect('bloom');
      go('cleared');
    }
  }, [go, stopTrack]);

  const hit = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const t = songTime();
    let target: Note | undefined;
    let best = Infinity;
    for (const n of NOTES) {
      if (marks.current.has(n.id)) continue;
      const d = Math.abs(t - n.time);
      if (d < best) { best = d; target = n; }
      if (n.time > t + CATCH) break;
    }
    if (!target || best > CATCH) {
      feedback.current = { text: '빛 구슬이 고리에 닿을 때 눌러요', tone: 'idle', at: t };
      force(v => v + 1);
      return;
    }
    const delta = t - target.time;
    const d = Math.abs(delta);
    if (d <= PERFECT) record(target, 'perfect', delta, t);
    else if (d <= GOOD) record(target, 'good', delta, t);
    else {
      record(target, 'miss', delta, t);
      feedback.current = { text: delta < 0 ? '너무 빨라요' : '너무 늦었어요', tone: delta < 0 ? 'early' : 'late', at: t };
    }
    force(v => v + 1);
  }, [record, songTime]);

  const pause = useCallback(() => {
    if (phaseRef.current !== 'playing' && phaseRef.current !== 'resuming') return;
    if (phaseRef.current === 'playing') track.current.offset = Math.max(0, songTime());
    stopTrack(.08);
    go('paused');
  }, [go, songTime, stopTrack]);

  const resume = useCallback(async () => {
    if (phaseRef.current !== 'paused') return;
    try { await sound.ctx?.resume(); } catch { /* ignore */ }
    resumeAt.current = performance.now();
    go('resuming');
  }, [go]);

  useEffect(() => {
    if (phase !== 'playing' && phase !== 'cleared' && phase !== 'resuming') return;
    const frame = () => {
      const p = phaseRef.current;
      if (p !== 'playing' && p !== 'cleared' && p !== 'resuming') return;

      if (p === 'resuming') {
        if (performance.now() - resumeAt.current >= RESUME_LEAD * 1000) {
          phaseRef.current = 'playing';
          playFrom(track.current.offset);
          go('playing');
          return;
        }
        force(v => v + 1);
        raf.current = requestAnimationFrame(frame);
        return;
      }

      const t = songTime();

      if (p === 'playing') {
        if (silent.current) {
          for (const n of NOTES) {
            if (n.time - t > .12) break;
            if (!scheduled.current.has(n.id) && n.time - t > -.02) {
              scheduled.current.add(n.id);
              const delay = Math.max(0, n.time - t) / RATE;
              sound.tone(n.accent ? 523.25 : 392, .18, .06, delay, 'triangle');
              sound.tone(n.accent ? 130.81 : 98, .28, .05, delay, 'sine');
            }
          }
        }
        for (const n of NOTES) {
          if (n.time > t) break;
          if (!marks.current.has(n.id) && t > n.time + GOOD) record(n, 'miss', null, t);
        }
        if (phaseRef.current === 'playing' && t >= END) {
          stopTrack(.6);
          go('failed');
          return;
        }
      }

      if (p === 'cleared' && performance.now() - clearedAt.current > 1_800) {
        go('success');
        if (!finished.current) { finished.current = true; done.current(); }
        return;
      }

      setNow(t);
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
    return () => { if (raf.current !== null) cancelAnimationFrame(raf.current); raf.current = null; };
  }, [phase, go, record, songTime, playFrom, stopTrack]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        if (e.repeat) { if (phaseRef.current === 'playing') e.preventDefault(); return; }
        if (phaseRef.current === 'playing') { e.preventDefault(); hit(); }
        else if (phaseRef.current === 'paused' && e.code === 'Space') { e.preventDefault(); void resume(); }
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phaseRef.current === 'paused') void resume(); else pause();
      }
    };
    const onHide = () => { if (document.hidden) pause(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('blur', pause);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', pause);
    };
  }, [hit, pause, resume]);

  useEffect(() => () => { stopTrack(.05); sound.resume(); }, [stopTrack]);

  const s = stats.current;
  const resuming = phase === 'resuming';
  const t = phase === 'intro' ? 0 : resuming || phase === 'paused' ? track.current.offset : now;
  const active = phase === 'playing' || phase === 'paused' || phase === 'resuming' || phase === 'cleared';
  const gauge = Math.min(100, (s.points / GOAL) * 100);
  const remain = phase === 'intro' ? PLAY_SPAN : Math.max(0, END - Math.max(COUNT_IN, t));
  const timeShare = remain / PLAY_SPAN;
  const counting = active && t < COUNT_IN;
  const cur = phaseAt(Math.max(t, COUNT_IN));
  const left = NOTES.filter(n => !marks.current.has(n.id)).length;
  const reachable = s.points + left * beatmap.suggestedScoring.perfectPoints >= GOAL;
  const fb = feedback.current;
  const fbAlive = t - fb.at < .7 && t >= fb.at;
  const bp = beatPosition(Math.max(0, t));
  const countBeat = counting ? Math.max(1, 4 - Math.floor(bp)) : 0;
  const pulse = active && !counting ? 1 - (bp % 1) : 0;
  const resumeCount = resuming ? Math.max(1, Math.ceil(RESUME_LEAD - (performance.now() - resumeAt.current) / 1000)) : 0;
  const bond = Math.min(1, s.points / GOAL);

  return (
    <section className={`jeolla-game heat-${active ? cur.phase : 0}`} aria-label="사랑의 박동 리듬 게임" style={{ ['--bond' as string]: bond }}>
      <div className="jg-backdrop" />
      <div className="jg-warmth" />
      <div className="jg-vignette" />

      <header className="jr-top">
        <div className="jg-location"><span>남원 · 광한루</span><b>춘향전</b></div>
        <div className="jr-hud" aria-live="off">
          <div className={`jr-timer ${timeShare < .25 && phase === 'playing' ? 'is-low' : ''}`}>
            <small>{counting ? '준비' : '남은 시간'}</small>
            <strong>{fmt(remain / RATE)}</strong>
            <span className="jr-timebar"><i style={{ transform: `scaleX(${timeShare})` }} /></span>
          </div>
          <div className="jr-goal">
            <div className="jr-goal-head"><small>두 마음의 박동</small><b>{s.points}<i> / {GOAL}</i></b></div>
            <span className="jr-goalbar"><i style={{ width: `${gauge}%` }} /></span>
            <small className="jr-goal-note">{phase === 'playing' && !reachable ? '이번에는 목표에 닿기 어려워요' : '목표에 닿는 즉시 클리어'}</small>
          </div>
          <div className="jr-combo"><small>연속</small><strong>{s.combo}</strong></div>
          {active && phase !== 'cleared' && <button className="jr-pause" onClick={phase === 'paused' ? () => void resume() : pause} aria-label={phase === 'paused' ? '계속하기' : '일시정지'}>{phase === 'paused' || resuming ? '계속' : '일시정지'}</button>}
        </div>
      </header>

      <div className="jr-section" aria-live="polite">
        {active && (counting ? <span>장단을 들어 보세요</span> : <><span key={cur.phase} className="jr-section-label">{cur.label}</span><small>{shownBpm(cur.bpm)} BPM</small></>)}
      </div>

      <div className="jr-stage" onPointerDown={e => {
        if ((e.target as HTMLElement).closest('button')) return;
        if (e.button !== 0) return;
        hit();
      }}>
        <div className="jr-lane">
          <div className="jr-string" />
          {active && BEATS.map(b => {
            const x = (b.time - t) / TRAVEL;
            if (x < -.05 || x > 1) return null;
            return <span key={b.time} className={`jr-tick ${b.bar ? 'is-bar' : ''}`} style={{ left: `calc(var(--hit) + ${x} * (100% - var(--hit)))` }} />;
          })}
          {active && NOTES.map(n => {
            const x = (n.time - t) / TRAVEL;
            if (x > 1.02 || x < -.25) return null;
            const mark = marks.current.get(n.id);
            if (mark && mark.result !== 'miss') return null;
            const close = Math.abs(n.time - t) <= GOOD;
            return (
              <span key={n.id}
                className={`jr-note s${Math.min(2, Math.floor((n.phase - 1) / 2))} ${n.accent ? 'is-accent' : ''} ${mark ? 'is-miss' : ''} ${close ? 'is-close' : ''}`}
                style={{ left: `calc(var(--hit) + ${x} * (100% - var(--hit)))` }}>
                <i style={{ transform: `scale(${1 + Math.max(0, Math.min(1, x * 3)) * 1.4})`, opacity: Math.max(0, 1 - x * 2.2) }} />
              </span>
            );
          })}
          <div className={`jr-gate tone-${fbAlive ? fb.tone : 'idle'}`} style={{ ['--pulse' as string]: pulse }}>
            <span className="jr-gate-ring" />
            <span className="jr-gate-core" />
            {countBeat > 0 && phase === 'playing' && <b className="jr-count" key={countBeat}>{countBeat}</b>}
            {resumeCount > 0 && <b className="jr-count" key={`r${resumeCount}`}>{resumeCount}</b>}
          </div>
          {fbAlive && fb.text && <p className={`jr-feedback tone-${fb.tone}`} key={fb.at}>{fb.text}</p>}
        </div>
        <div className="jr-bond" aria-hidden="true">
          <span className="jr-bond-line" />
          <span className="jr-bond-glow" />
          <b className="jr-bond-dot is-left">춘향</b>
          <b className="jr-bond-dot is-right">몽룡</b>
        </div>
      </div>

      {phase === 'intro' && <div className="jg-overlay">
        <div className="jg-modal jr-modal">
          <span className="jg-overline">전라 · 춘향전</span>
          <h2>사랑의 박동</h2>
          <p>광한루 연못 위로 춘향과 몽룡의 약속이 빛 구슬이 되어 흐릅니다. 장단이 점점 빨라질수록 두 마음도 가까워져요.</p>
          <div className="jr-demo" aria-hidden="true"><span className="jr-demo-gate" /><span className="jr-demo-note" /></div>
          <ul className="jr-rules">
            <li><b>언제 누르나요?</b><span>빛 구슬이 왼쪽 고리와 겹칠 때, 음악 속 북소리에 맞춰 Space 또는 클릭.</span></li>
            <li><b>어떻게 클리어하나요?</b><span>박동 {GOAL}점을 모으는 순간 바로 클리어. 정확 2점 · 좋음 1점.</span></li>
            <li><b>시간은요?</b><span>{Math.round(PLAY_SECONDS)}초 동안 {NOTES.length}개의 비트가 옵니다. 장단은 {shownBpm(beatmap.tempoMap[0].bpm)}에서 {shownBpm(beatmap.tempoMap[beatmap.tempoMap.length - 1].bpm)} BPM까지 빨라져요.</span></li>
          </ul>
          {load === 'error'
            ? <div className="jr-load-error" role="alert">
                <p>음악을 불러오지 못했어요.</p>
                <div className="jg-result-actions">
                  <button className="jg-primary" onClick={fetchTrack} autoFocus>다시 불러오기 <span>↻</span></button>
                  <button className="jg-secondary" onClick={() => void begin(true)}>비트 소리만으로 시작</button>
                </div>
              </div>
            : <button className="jg-primary" onClick={() => void begin()} disabled={load !== 'ready'} autoFocus>
                {load === 'ready' ? <>장단 시작하기 <span>→</span></> : '음악을 준비하고 있어요'}
              </button>}
          <small className="jr-modal-foot">시작하면 준비 비트 네 번이 먼저 울립니다 · Esc 일시정지</small>
        </div>
      </div>}

      {phase === 'paused' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-overline">잠시 멈춤</span><h2>장단을 쉬고 있어요</h2>
        <p>계속하면 짧은 카운트 뒤 멈춘 자리에서 음악이 이어집니다.</p>
        <div className="jg-result-score"><b>{s.points}</b><span> / {GOAL} · 두 마음의 박동</span></div>
        <div className="jg-result-actions">
          <button className="jg-primary" onClick={() => void resume()} autoFocus>계속하기 <span>▶</span></button>
          <button className="jg-secondary" onClick={() => void begin(silent.current)}>처음부터</button>
          <button className="jg-secondary" onClick={() => leave.current()}>지도로</button>
        </div>
      </div></div>}

      {phase === 'cleared' && <div className="jr-cleared" role="status"><span>목표 달성</span><b>두 마음이 하나로 이어졌습니다</b></div>}

      {phase === 'success' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-result-seal">花</span><span className="jg-overline">약속이 이어졌습니다</span><h2>두 마음이 이어졌습니다</h2>
        <p>멀리 떨어져서도 잊지 않은 춘향과 몽룡의 약속. 두 박동이 하나로 겹친 자리에 사랑의 조각이 피어납니다.</p>
        <div className="jr-summary">
          <div><b>{s.points}</b><small>박동</small></div>
          <div><b>{s.hits}/{NOTES.length}</b><small>적중</small></div>
          <div><b>{s.best}</b><small>최대 연속</small></div>
        </div>
        <div className="jg-lotus-light" />
      </div></div>}

      {phase === 'failed' && <div className="jg-overlay"><div className="jg-modal jg-result">
        <span className="jg-overline">장단은 계속됩니다</span><h2>박동이 조금 모자랐어요</h2>
        <p>{s.points >= GOAL * .8 ? '거의 다 왔어요. ' : ''}화면보다 음악 속 북소리에 귀를 기울이면 빨라지는 장단도 따라가기 쉬워요.</p>
        <div className="jr-summary">
          <div><b>{s.points}/{GOAL}</b><small>박동</small></div>
          <div><b>{s.hits}/{NOTES.length}</b><small>적중</small></div>
          <div><b>{Math.round((s.points / MAX_POINTS) * 100)}%</b><small>정확도</small></div>
        </div>
        <div className="jg-result-actions"><button className="jg-primary" onClick={() => void begin(silent.current)} autoFocus>다시 도전하기 <span>↻</span></button><button className="jg-secondary" onClick={() => leave.current()}>지도로</button></div>
      </div></div>}
    </section>
  );
}
