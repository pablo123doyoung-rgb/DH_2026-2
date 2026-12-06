import React, { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { icons, loadArt, vistas } from './art';
import { LocalAudio } from './audio';
import { FINALE_CARD, finishText, PHYSICS_END, RUN_END, sceneAt, scenes } from './data';
import { Run, type HitReason, type Status, type TutorialStep } from './engine';
import { paint } from './paint';
import './game.css';

export { stageInfo } from './data';

const TUTORIAL_KEY = 'dh-gw-tutorial-done';
type Actions = { begin(tutorial: boolean): void; skip(): void; retry(): void; exit(): void; jump(): void; pause(v: boolean): void; finish(): void };
interface View {
  status: Status; step: TutorialStep; t: number; clock: number; hearts: number; count: number; direct: number;
  pickup: number; pickupTime: number; hitReason: HitReason | null; lastHit: number; paused: boolean; clears: number;
  taken: boolean[];
}
const snapshot = (r: Run): View => ({
  status: r.status, step: r.step, t: r.time, clock: r.clock, hearts: r.hearts, count: r.collected.size + r.assisted.size,
  direct: r.collected.size, pickup: r.pickupIndex, pickupTime: r.lastPickup, hitReason: r.hitReason, lastHit: r.lastHit,
  paused: r.paused, clears: r.practiceClears, taken: r.lights.map(l => l.taken),
});
const signature = (v: View) => [v.status, v.step, Math.floor(v.clock * 10), v.hearts, v.count, v.paused, v.hitReason, v.lastHit, v.clears, v.pickupTime, v.taken.join()].join('|');

const hitCopy: Record<HitReason, string> = {
  'no-jump': '빛나는 도약 지점에 발이 닿으면 뛰어요.',
  late: '조금 늦었어요. 한 박자 먼저 뛰어 보세요.',
  early: '조금 일렀어요. 띠의 끝 쪽에서 뛰어도 충분해요.',
};

function Heart({ full }: { full: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={'gw-heart' + (full ? ' gw-full' : '')}><path d="M12 20.4 3.9 13C-1 8.2 3.3 2.1 8.3 4.3c1.8.6 2.9 1.9 3.7 3.2 1.1-1.7 2.3-2.8 4.1-3.3 5.3-1.6 8.5 4.5 4.2 8.8Z" /></svg>;
}

function caption(t: number): string {
  if (t < 3.2) return '해가 뜨기 전에 동해의 길을 따라가자.';
  if (t >= 9 && t < 12) return scenes[0].line;
  if (t >= 12.4 && t < 15.6) return scenes[1].line;
  if (t >= 22.8 && t < 25.6) return scenes[2].line;
  if (t >= 31.5 && t < 33.5) return '「이 물길을 한강과 남산으로 돌릴 수 있다면.」';
  if (t >= 33.8 && t < 36.4) return '성난 고래 같은 파도가 밀려온다. 높은 파도는 더 일찍!';
  if (t >= 43.4 && t < 46.4) return scenes[3].line;
  return '';
}

function TutorialPanel({ step, clears, onSkip }: { step: TutorialStep; clears: number; onSkip: () => void }) {
  const steps: { id: TutorialStep; label: string }[] = [{ id: 'jump', label: '점프' }, { id: 'rock', label: '장애물' }, { id: 'light', label: '빛 모으기' }];
  const order = ['jump', 'rock', 'light', 'done'];
  const now = order.indexOf(step);
  let title = '', body = '';
  if (step === 'jump') { title = '먼저 한 번 뛰어 볼까요?'; body = 'Space 또는 ↑ 키, 화면 클릭으로 점프합니다.'; }
  if (step === 'rock') { title = '바위를 넘어 보세요 (' + clears + '/2)'; body = '발밑의 빛나는 띠가 도약 지점입니다. 띠에 들어서면 뛰세요. 연습에서는 체력이 줄지 않아요.'; }
  if (step === 'light') { title = '공중의 빛을 모으세요'; body = '빛 아래에서 점프해 몸으로 닿으면 됩니다. 장면마다 하나씩, 모두 네 개.'; }
  if (step === 'done') { title = '좋아요. 이제 관동의 길로!'; body = '체력은 셋. 놓친 빛은 길 끝에서 되찾을 수 있습니다.'; }
  return <div className="gw-tutorial" role="status" aria-live="polite">
    <ol className="gw-steps">{steps.map((s, i) => <li key={s.id} className={i < now ? 'gw-done' : i === now ? 'gw-on' : ''}>{s.label}</li>)}</ol>
    <h2>{title}</h2>
    <p>{body}</p>
    {step !== 'done' && <button className="gw-text-btn" onClick={onSkip}>연습 건너뛰기</button>}
  </div>;
}

export default function Gangwon({ onComplete, onExit }: GameProps) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ onComplete, onExit });
  callbacks.current = { onComplete, onExit };
  const actions = useRef<Actions>();
  const [view, setView] = useState<View>(() => snapshot(new Run(() => {}, () => {})));
  const [seenTutorial] = useState(() => { try { return localStorage.getItem(TUTORIAL_KEY) === '1'; } catch { return false; } });
  const startButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = host.current!, board = canvas.current!;
    const art = loadArt();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let audio: LocalAudio | undefined, frame = 0, closed = false, signaled = false, sig = '';
    const createRun = () => new Run(event => {
      el.dispatchEvent(new CustomEvent(event.name, { detail: event.detail, bubbles: true }));
    }, cue => audio?.cue(cue));
    let run = createRun();
    const draw = () => paint(board, art, run, media.matches);
    const sync = () => { const v = snapshot(run), s = signature(v); if (s !== sig) { sig = s; setView(v); } };
    const size = () => {
      const rect = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      board.width = Math.max(1, Math.round(rect.width * dpr)); board.height = Math.max(1, Math.round(rect.height * dpr)); draw();
    };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    // 그림이 로드되는 대로 대기 화면을 다시 그린다
    [...art.vistas, ...art.paths].forEach(i => i.addEventListener('load', () => { if (!run.live) draw(); }, { once: true }));
    const stopAudio = () => { audio?.close(); audio = undefined; };
    const loop = () => {
      frame = 0;
      if (closed || !run.live) return;
      run.advance(performance.now());
      draw();
      if (run.status === 'cleared' || run.status === 'failed') {
        sync();
        if (run.status === 'cleared' && !signaled) {
          signaled = true;
          const stars = run.collected.size === 4 ? 3 : run.collected.size >= 2 ? 2 : 1;
          window.setTimeout(() => { stopAudio(); callbacks.current.onComplete({ stars, score: run.collected.size }); }, 350);
        } else stopAudio();
        return;
      }
      if (run.status === 'playing') audio?.update(run.time);
      sync();
      frame = requestAnimationFrame(loop);
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(loop); };
    const begin = (tutorial: boolean) => {
      if (closed || run.status !== 'ready') return;
      if (!audio) { audio = new LocalAudio(); audio.start(); }
      run.begin(performance.now(), tutorial); sync(); kick();
    };
    const skip = () => {
      run.skipTutorial();
      try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* 저장 불가 환경 */ }
      sync();
    };
    const retry = () => {
      if (closed || run.status !== 'failed') return;
      cancelAnimationFrame(frame); frame = 0; stopAudio();
      run = createRun(); signaled = false; sig = '';
      begin(false);
    };
    const exit = () => {
      if (closed || signaled) return;
      signaled = true; run.exit(); cancelAnimationFrame(frame); stopAudio(); callbacks.current.onExit();
    };
    const jump = () => {
      if (!run.live) return;
      if (run.paused) return;
      if (run.status === 'playing' && run.time >= FINALE_CARD) { run.finishNow(); return; }
      run.jump();
    };
    const pause = (v: boolean) => {
      if (!run.live || run.paused === v) return;
      run.setPaused(v, performance.now()); audio?.hidden(v); sync();
    };
    const finish = () => run.finishNow();
    const visibility = () => { if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', visibility);
    const blur = () => pause(true);
    window.addEventListener('blur', blur);
    const keydown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select')) return;
      if (e.key === 'Escape') {
        if (!run.live) return;
        e.preventDefault(); pause(!run.paused); return;
      }
      if (e.code !== 'Space' && e.key !== 'ArrowUp') return;
      if (target.closest('button') && (!run.live || run.paused)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (run.status === 'ready') begin(!seenTutorial);
      else jump();
    };
    window.addEventListener('keydown', keydown);
    actions.current = { begin, skip, retry, exit, jump, pause, finish };
    return () => {
      closed = true; signaled = true; run.exit(); cancelAnimationFrame(frame); stopAudio(); ro.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur);
      window.removeEventListener('keydown', keydown);
      actions.current = undefined;
    };
  }, [seenTutorial]);

  useEffect(() => {
    if (view.status === 'ready') startButton.current?.focus({ preventScroll: true });
    if (view.status === 'playing' && !seenTutorial) { try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* 무시 */ } }
  }, [view.status, seenTutorial]);

  const { status, t, clock } = view;
  const tutorial = status === 'tutorial';
  const playing = status === 'playing';
  const live = tutorial || playing;
  const index = sceneAt(t), place = scenes[index];
  const progress = Math.min(100, Math.round(t * 100 / PHYSICS_END));
  const recentHit = view.hitReason && clock - view.lastHit < 1.6 && view.lastHit > 0;
  const text = playing ? caption(t) : '';
  const finale = playing && t >= FINALE_CARD;

  return <div className="gangwon-game" ref={host} tabIndex={-1} role="region" aria-label="관동의 길" data-status={status}
    onPointerDown={e => {
      if (!live || view.paused || !e.isPrimary || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
      e.preventDefault(); actions.current?.jump();
    }}>
    <canvas ref={canvas} aria-label="동해안을 따라 달리는 탐험가와 장애물" />

    {status === 'ready' && <div className="gw-opening" style={{ backgroundImage: 'url(' + vistas[0] + ')' }}>
      <div className="gw-opening-ink" />
      <div className="gw-intro">
        <p className="gw-author"><span /> 정철 · 관동별곡</p>
        <h1>관동의 길</h1>
        <p className="gw-lede">정철이 걸었던 동해안 팔경에는 아직 그때의 빛이 남아 있다.<br />네 풍경의 빛을 모으면, 첫 번째 꽃잎이 깨어난다.</p>
        <ul className="gw-rules">
          <li><b>달리기는 자동</b><span>점프만 하면 됩니다</span></li>
          <li><b>체력 셋</b><span>바위와 파도에 세 번 부딪히면 실패</span></li>
          <li><b>빛 네 개</b><span>끝까지 달리면 클리어 · 놓친 빛은 끝에서 되찾음</span></li>
        </ul>
        <div className="gw-start-options">
          <button ref={startButton} className="gw-primary" onClick={() => actions.current?.begin(!seenTutorial)}>{seenTutorial ? '바로 출발' : '연습하고 출발'}</button>
          {seenTutorial && <button className="gw-secondary" onClick={() => actions.current?.begin(true)}>연습 다시 하기</button>}
        </div>
        <p className="gw-keys"><kbd>Space</kbd><kbd>↑</kbd><span>또는 클릭으로 점프</span><span className="gw-dot" /><kbd>Esc</kbd><span>일시정지</span></p>
      </div>
      <div className="gw-itinerary" aria-label="여정 순서">
        {scenes.map((s, i) => <div key={s.fragment}><img src={icons[i]} alt="" /><span>{s.short}</span></div>)}
      </div>
    </div>}

    {live && <div className="gw-play-shade" />}
    {tutorial && <TutorialPanel step={view.step} clears={view.clears} onSkip={() => actions.current?.skip()} />}

    {playing && !finale && <>
      <div className="gw-place" key={index}>
        <span className="gw-small">{place.theme}</span>
        <h2>{place.place}</h2>
      </div>
      <div className="gw-hud" aria-label="상태">
        <div className="gw-life" aria-label={'남은 체력 ' + view.hearts}>{[0, 1, 2].map(i => <Heart key={i} full={i < view.hearts} />)}</div>
        <div className="gw-lights" aria-label={'모은 빛 ' + view.direct + '개'}>
          {scenes.map((s, i) => <img key={s.fragment} src={icons[i]} alt="" className={view.taken[i] ? 'gw-got' : ''} />)}
        </div>
      </div>
      <div className="gw-progress" aria-label={'여정 진행률 ' + progress + '%'}>
        <div className="gw-track"><div style={{ width: progress + '%' }} />{scenes.map(s => <i key={s.fragment} className={t >= s.start ? 'gw-passed' : ''} style={{ left: (s.start / PHYSICS_END * 100) + '%' }} title={s.short} />)}</div>
      </div>
    </>}

    {live && !finale && view.pickup >= 0 && clock - view.pickupTime < 1.4 && view.pickupTime > 0 && <div className="gw-pickup" key={view.pickupTime} aria-live="polite"><img src={icons[view.pickup]} alt="" />{scenes[view.pickup].name}</div>}
    {live && recentHit && view.hitReason && <div className="gw-hit" key={view.lastHit} role="status">{hitCopy[view.hitReason]}</div>}
    {playing && !recentHit && text && <div className="gw-caption" key={text}>{text}</div>}
    {playing && t >= PHYSICS_END && t < FINALE_CARD && <div className="gw-caption">{view.count - view.direct > 0 ? '길에 남았던 빛 ' + (view.count - view.direct) + '개가 뒤따라온다.' : '관동의 네 풍경이 하나의 빛으로 이어졌다.'}</div>}

    {finale && <div className="gw-literary" role="status" onPointerDown={() => actions.current?.finish()}>
      <small>여정의 끝 · 관동별곡</small>
      <h2>달빛에 핀 백련화</h2>
      <p>{finishText}</p>
      <p className="gw-tally">직접 모은 빛 {view.direct} / 4</p>
      <span className="gw-continue">{t >= 50.4 ? '클릭하거나 Space로 계속' : ''}</span>
      <div className="gw-timer" style={{ animationDuration: (RUN_END - FINALE_CARD) + 's' }} />
    </div>}

    {view.paused && live && <div className="gw-veil"><div className="gw-outcome" role="dialog" aria-label="일시정지">
      <p className="gw-author"><span />일시정지</p>
      <h2>잠시 숨을 고르자</h2>
      <div className="gw-outcome-actions">
        <button className="gw-primary" autoFocus onClick={() => actions.current?.pause(false)}>계속하기</button>
        <button className="gw-secondary" onClick={() => actions.current?.exit()}>지도로 나가기</button>
      </div>
    </div></div>}

    {status === 'failed' && <div className="gw-veil"><div className="gw-outcome" role="alertdialog" aria-label="실패">
      <p className="gw-author"><span />{place.place}에서</p>
      <h2>발걸음이 멎었다</h2>
      <p>{view.hitReason ? hitCopy[view.hitReason] : '장애물에 세 번 부딪혔어요.'} 다시 달리면 연습 없이 바로 출발합니다.</p>
      <div className="gw-outcome-actions">
        <button className="gw-primary" autoFocus onClick={() => actions.current?.retry()}>다시 달리기</button>
        <button className="gw-secondary" onClick={() => actions.current?.exit()}>지도로</button>
      </div>
    </div></div>}
  </div>;
}

