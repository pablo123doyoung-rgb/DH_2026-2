import React, { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { icons, loadArt, vistas } from './art';
import { LocalAudio } from './audio';
import { CONTINUE_AT, FINALE_CARD, finishText, PHYSICS_END, RUN_END, sceneAt, scenes, speedAt, START_SPEED, SURF_AT, MOON_AT } from './data';
import { Run, type HitReason, type Status } from './engine';
import { paint } from './paint';
import './game.css';

export { stageInfo } from './data';

type Actions = { begin(): void; retry(): void; exit(): void; jump(): void; pause(v: boolean): void; finish(): void };
interface View {
  status: Status; t: number; hearts: number; count: number; direct: number; combo: number; lastClear: number;
  pickup: number; pickupTime: number; hitReason: HitReason | null; lastHit: number; paused: boolean; taken: boolean[];
}
const snapshot = (r: Run): View => ({
  status: r.status, t: r.time, hearts: r.hearts, count: r.collected.size + r.assisted.size, direct: r.collected.size,
  combo: r.combo, lastClear: r.lastClear, pickup: r.pickupIndex, pickupTime: r.lastPickup, hitReason: r.hitReason,
  lastHit: r.lastHit, paused: r.paused, taken: r.lights.map(l => l.taken),
});
const signature = (v: View) => [v.status, Math.floor(v.t * 10), v.hearts, v.count, v.combo, v.paused, v.hitReason, v.lastHit, v.pickupTime, v.taken.join()].join('|');

const hitCopy: Record<HitReason, string> = {
  'no-jump': '빛나는 도약 지점에 발이 닿으면 뛰어요.',
  late: '조금 늦었어요. 공중에서 한 번 더 뛰면 만회할 수 있어요.',
  early: '조금 일렀어요. 띠의 끝 쪽에서 뛰어도 충분해요.',
};

function Heart({ full }: { full: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={'gw-heart' + (full ? ' gw-full' : '')}><path d="M12 20.4 3.9 13C-1 8.2 3.3 2.1 8.3 4.3c1.8.6 2.9 1.9 3.7 3.2 1.1-1.7 2.3-2.8 4.1-3.3 5.3-1.6 8.5 4.5 4.2 8.8Z" /></svg>;
}

function caption(t: number): string {
  if (t < 2.2) return '해가 뜨기 전에 동해의 길을 따라 달리자!';
  if (t >= 7.2 && t < 9) return scenes[0].line;
  if (t >= 9.2 && t < 10) return scenes[1].line;
  if (t >= 18.2 && t < 19) return scenes[2].line;
  if (t >= 25.8 && t < SURF_AT) return '「이 물길을 한강과 남산으로 돌릴 수 있다면.」';
  if (t >= SURF_AT && t < 27.9) return '성난 고래 같은 파도! 높은 파도는 공중에서 한 번 더!';
  if (t >= MOON_AT && t < PHYSICS_END) return scenes[3].line;
  return '';
}

export default function Gangwon({ onComplete, onExit }: GameProps) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ onComplete, onExit });
  callbacks.current = { onComplete, onExit };
  const actions = useRef<Actions>();
  const [view, setView] = useState<View>(() => snapshot(new Run(() => {}, () => {})));
  const startButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = host.current!, board = canvas.current!;
    const art = loadArt();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let audio: LocalAudio | undefined, frame = 0, closed = false, signaled = false, sig = '';
    const stopAudio = () => { audio?.close(); audio = undefined; };
    // 클리어는 자동 종료든 Space·클릭이든 반드시 이 한 곳을 거쳐 보상 화면으로 넘어간다
    const complete = (current: Run) => {
      if (signaled || closed) return;
      signaled = true;
      const stars = current.collected.size === 4 ? 3 : current.collected.size >= 2 ? 2 : 1;
      window.setTimeout(() => {
        stopAudio();
        if (!closed) callbacks.current.onComplete({ stars, score: current.collected.size });
      }, 350);
    };
    const createRun = (): Run => {
      const next: Run = new Run(event => {
        el.dispatchEvent(new CustomEvent(event.name, { detail: event.detail, bubbles: true }));
        if (event.name === 'stage:cleared') complete(next);
        if (event.name === 'stage:failed') stopAudio();
      }, cue => audio?.cue(cue));
      return next;
    };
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
    const loop = () => {
      frame = 0;
      if (closed) return;
      run.advance(performance.now());
      draw();
      sync();
      if (!run.live) return;
      audio?.update(run.time);
      frame = requestAnimationFrame(loop);
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(loop); };
    const begin = () => {
      if (closed || run.status !== 'ready') return;
      if (!audio) { audio = new LocalAudio(); audio.start(); }
      run.begin(performance.now()); sync(); kick();
    };
    const retry = () => {
      if (closed || run.status !== 'failed') return;
      cancelAnimationFrame(frame); frame = 0; stopAudio();
      run = createRun(); signaled = false; sig = '';
      begin();
    };
    const exit = () => {
      if (closed || signaled) return;
      signaled = true; run.exit(); cancelAnimationFrame(frame); stopAudio(); callbacks.current.onExit();
    };
    const finish = () => { run.finishNow(); draw(); sync(); };
    const jump = () => {
      if (!run.live || run.paused) return;
      if (run.time >= FINALE_CARD) { finish(); return; }
      run.jump();
    };
    const pause = (v: boolean) => {
      if (!run.live || run.paused === v) return;
      run.setPaused(v, performance.now()); audio?.hidden(v); sync();
    };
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
      if (e.code !== 'Space' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      if (target.closest('button') && (!run.live || run.paused)) return;
      if (e.key === 'Enter' && !run.canContinue) return;
      e.preventDefault();
      if (e.repeat) return;
      if (run.status === 'ready') begin();
      else jump();
    };
    window.addEventListener('keydown', keydown);
    actions.current = { begin, retry, exit, jump, pause, finish };
    return () => {
      closed = true; signaled = true; run.exit(); cancelAnimationFrame(frame); stopAudio(); ro.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur);
      window.removeEventListener('keydown', keydown);
      actions.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (view.status === 'ready') startButton.current?.focus({ preventScroll: true });
  }, [view.status]);

  const { status, t } = view;
  const playing = status === 'playing';
  const index = sceneAt(t), place = scenes[index];
  const progress = Math.min(100, Math.round(t * 100 / PHYSICS_END));
  const recentHit = view.hitReason && t - view.lastHit < 1.4 && view.lastHit > 0;
  const text = playing ? caption(t) : '';
  const finale = playing && t >= FINALE_CARD;
  const pace = Math.round(speedAt(Math.min(t, PHYSICS_END)) * 100 / START_SPEED);
  const showCombo = playing && !finale && view.combo >= 3 && t - view.lastClear < 1.6;

  return <div className="gangwon-game" ref={host} tabIndex={-1} role="region" aria-label="관동의 길" data-status={status}
    onPointerDown={e => {
      if (!playing || view.paused || !e.isPrimary || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
      e.preventDefault(); actions.current?.jump();
    }}>
    <canvas ref={canvas} aria-label="동해안을 따라 달리는 탐험가와 장애물" />

    {status === 'ready' && <div className="gw-opening" style={{ backgroundImage: 'url(' + vistas[0] + ')' }}>
      <div className="gw-opening-ink" />
      <div className="gw-intro">
        <p className="gw-author"><span /> 정철 · 관동별곡</p>
        <h1>관동의 길</h1>
        <p className="gw-lede">정철이 걸었던 동해안 팔경에는 아직 그때의 빛이 남아 있다.<br />풍랑을 넘어 마지막 풍경에 닿으면, 희망의 조각이 깨어난다.</p>
        <ul className="gw-rules">
          <li><b>점점 빨라지는 길</b><span>달리기는 자동, 점프만 하면 됩니다</span></li>
          <li><b>2단 점프</b><span>공중에서 한 번 더 눌러 높은 파도를 넘으세요</span></li>
          <li><b>체력 셋 · 빛 네 개</b><span>끝까지 달리면 클리어 · 놓친 빛은 끝에서 되찾음</span></li>
        </ul>
        <div className="gw-start-options">
          <button ref={startButton} className="gw-primary" onClick={() => actions.current?.begin()}>출발하기</button>
        </div>
        <p className="gw-keys"><kbd>Space</kbd><kbd>↑</kbd><span>또는 클릭으로 점프</span><span className="gw-dot" /><kbd>Esc</kbd><span>일시정지</span></p>
      </div>
      <div className="gw-itinerary" aria-label="여정 순서">
        {scenes.map((s, i) => <div key={s.fragment}><img src={icons[i]} alt="" /><span>{s.short}</span></div>)}
      </div>
    </div>}

    {playing && <div className="gw-play-shade" />}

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
        <div className="gw-pace" aria-label={'속도 ' + pace + '%'}>속도 <b>{pace}%</b></div>
      </div>
      <div className="gw-progress" aria-label={'여정 진행률 ' + progress + '%'}>
        <div className="gw-track"><div style={{ width: progress + '%' }} />{scenes.map(s => <i key={s.fragment} className={t >= s.start ? 'gw-passed' : ''} style={{ left: (s.start / PHYSICS_END * 100) + '%' }} title={s.short} />)}</div>
      </div>
    </>}

    {showCombo && <div className="gw-combo" key={view.combo} aria-live="polite"><b>{view.combo}</b> 연속 돌파</div>}
    {playing && !finale && view.pickup >= 0 && t - view.pickupTime < 1.2 && view.pickupTime > 0 && <div className="gw-pickup" key={view.pickupTime} aria-live="polite"><img src={icons[view.pickup]} alt="" />{scenes[view.pickup].name}</div>}
    {playing && recentHit && view.hitReason && <div className="gw-hit" key={view.lastHit} role="status">{hitCopy[view.hitReason]}</div>}
    {playing && !recentHit && text && <div className="gw-caption" key={text}>{text}</div>}
    {playing && t >= PHYSICS_END && t < FINALE_CARD && <div className="gw-caption">{view.count - view.direct > 0 ? '길에 남았던 빛 ' + (view.count - view.direct) + '개가 뒤따라온다.' : '관동의 네 풍경이 하나의 빛으로 이어졌다.'}</div>}

    {finale && <div className="gw-literary" role="status">
      <small>여정의 끝 · 관동별곡</small>
      <h2>달빛에 핀 백련화</h2>
      <p>{finishText}</p>
      <p className="gw-tally">직접 모은 빛 {view.direct} / 4</p>
      {t >= CONTINUE_AT
        ? <button className="gw-primary gw-continue-btn" autoFocus onClick={() => actions.current?.finish()}>연꽃 조각 받기</button>
        : <span className="gw-continue" />}
      <div className="gw-timer" style={{ animationDuration: (RUN_END - FINALE_CARD) + 's' }} />
    </div>}

    {view.paused && playing && <div className="gw-veil"><div className="gw-outcome" role="dialog" aria-label="일시정지">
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
      <p>{view.hitReason ? hitCopy[view.hitReason] : '장애물에 세 번 부딪혔어요.'}</p>
      <div className="gw-outcome-actions">
        <button className="gw-primary" autoFocus onClick={() => actions.current?.retry()}>다시 달리기</button>
        <button className="gw-secondary" onClick={() => actions.current?.exit()}>지도로</button>
      </div>
    </div></div>}
  </div>;
}
