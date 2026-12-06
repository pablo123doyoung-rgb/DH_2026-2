import React, { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../../types/game';
import { icons, loadArt, vistas } from './art';
import { LocalAudio } from './audio';
import { finishText, hazards, sceneAt, scenes } from './data';
import { Run, type PlaybackRate } from './engine';
import { paint } from './paint';
import './game.css';

export { stageInfo } from './data';
type Actions = { start(rate: PlaybackRate): void; reset(): void; exit(): void; jump(): void };
const empty = () => new Run(() => {}, () => {});
function display(run: Run) {
  return { rate: run.playbackRate, status: run.status, grounded: run.grounded, t: Math.floor(run.time*10)/10, hearts: run.hearts, count: run.collected.size+run.assisted.size,
    direct: [...run.collected], assisted: [...run.assisted], pickup: run.pickupIndex, pickupTime: run.lastPickup };
}

function Heart({ full }: { full: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={'gw-heart'+(full?' gw-full':'')}><path d="M12 20.4 3.9 13C-1 8.2 3.3 2.1 8.3 4.3c1.8.6 2.9 1.9 3.7 3.2 1.1-1.7 2.3-2.8 4.1-3.3 5.3-1.6 8.5 4.5 4.2 8.8Z"/></svg>;
}
function PlaceLine({ t, assisted }: { t: number; assisted: number }) {
  let text='';
  if(t<2.7) text='관동의 풍경을 따라가며, 사라진 이야기의 빛을 찾아보자.';
  else if(t>=3 && t<5.1) text='점프하여 길을 이어라.';
  else if(t>8.2 && t<11.7) text=scenes[0].line;
  else if(t>=12 && t<15.3) text=scenes[1].line;
  else if(t>=22 && t<25.4) text=scenes[2].line;
  else if(t>=30 && t<33) text='이 물길을 한강과 남산으로 돌릴 수 있다면.';
  else if(t>=33 && t<36.4) text='성난 고래 같은 파도가 다가온다.';
  else if(t>=43 && t<47) text=scenes[3].line;
  else if(t>=49 && t<51 && assisted>0) text='길에 남은 빛 '+assisted+'개가 뒤따라왔다.';
  else if(t>=49 && t<53) text='관동의 네 장면이 하나의 빛으로 이어졌다.';
  if(!text) return null;
  return <div className="gw-caption" key={text}>{text}</div>;
}

export default function Gangwon({ onComplete, onExit }: GameProps) {
  const host = useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const callbacks=useRef({onComplete,onExit});
  callbacks.current={onComplete,onExit};
  const actions=useRef<Actions>();
  const [view,setView]=useState(()=>display(empty()));
  const startButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const el=host.current!, board=canvas.current!;
    const art=loadArt();
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    let audio: LocalAudio | undefined, frame=0, closed=false, signaled=false, lastBucket=-1;
    const createRun=()=>new Run(event=>{
      el.dispatchEvent(new CustomEvent(event.name, {detail:event.detail,bubbles:true}));
    }, cue=>audio?.cue(cue));
    let run=createRun();
    const draw=()=>paint(board,art,run,media.matches);
    const size=()=>{
      const rect=el.getBoundingClientRect(), dpr=Math.min(2,window.devicePixelRatio||1);
      board.width=Math.max(1,Math.round(rect.width*dpr));board.height=Math.max(1,Math.round(rect.height*dpr));draw();
    };
    const ro=new ResizeObserver(size);ro.observe(el);size();
    const stop=()=>{cancelAnimationFrame(frame);audio?.close();audio=undefined;};
    const sync=()=>{lastBucket=Math.floor(run.time*10);setView(display(run));};
    const tick=()=>{
      if(closed || run.status!=='playing') return;
      run.advance(performance.now());
      draw();
      if(run.status!=='playing'){
        stop();sync();
        if(run.status==='cleared' && !signaled) {signaled=true;callbacks.current.onComplete();}
        return;
      }
      audio?.update(run.time);
      if(Math.floor(run.time*10)!==lastBucket) sync();
      if(!document.hidden) frame=requestAnimationFrame(tick);
    };
    const start=(rate: PlaybackRate)=>{
      if(closed || run.status!=='ready') return;
      audio=new LocalAudio();audio.start();
      run.start(performance.now(), rate);el.focus({preventScroll:true});sync();tick();
    };
    const reset=()=>{
      if(closed || (run.status!=='failed' && run.status!=='timeout')) return;
      stop();run=createRun();signaled=false;sync();draw();
    };
    const exit=()=>{
      if(closed || signaled) return;
      signaled=true;run.exit();stop();callbacks.current.onExit();
    };
    const jump=()=>{
      if(run.status!=='playing') return;
      // Let the frame loop own terminal transitions and the outward callback.
      cancelAnimationFrame(frame);tick();
      if(run.status==='playing') run.jump();
    };
    const visibility=()=>{
      cancelAnimationFrame(frame);audio?.hidden(document.hidden);
      if(!document.hidden && run.status==='playing') tick();
    };
    document.addEventListener('visibilitychange',visibility);
    actions.current={start,reset,exit,jump};
    return ()=>{closed=true;signaled=true;run.exit();stop();ro.disconnect();
      document.removeEventListener('visibilitychange',visibility);actions.current=undefined;};
  },[]);
  useEffect(()=>{
    if(view.status==='ready') startButton.current?.focus({preventScroll:true});
  },[view.status]);
  const {status,t}=view, index=sceneAt(t), place=scenes[index];
  const progress=Math.min(100,Math.floor(t*100/55));
  const live=status==='playing';
  const next=hazards.find(h=>h.at>=t);
  const lead=next?next.at-t:Infinity;
  function keydown(e:React.KeyboardEvent<HTMLDivElement>){
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();actions.current?.exit();return;}
    if(e.code!=='Space' && e.key!=='ArrowUp') return;
    if((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat) return;
    if(live) actions.current?.jump();
    else if(status==='ready') actions.current?.start(2);
  }
  return <div className="gangwon-game" ref={host} tabIndex={-1} role="region" aria-label="관동의 길" data-status={status}
    onKeyDown={keydown} onPointerDown={e=>{
      if(!live || !e.isPrimary || e.button!==0 || (e.target as HTMLElement).closest('button')) return;
      e.preventDefault();host.current?.focus({preventScroll:true});actions.current?.jump();
    }}>
    <canvas ref={canvas} aria-label="동해를 따라 자동으로 달리는 탐험가와 점프로 넘을 장애물"/>
    {status==='ready' && <div className="gw-opening" style={{backgroundImage:'url('+vistas[0]+')'}}>
      <div className="gw-opening-ink"/>
      <div className="gw-intro">
        <p className="gw-author"><span/> 정철 · 관동별곡</p>
        <h1>관동의 길</h1>
        <p className="gw-lede">「네 풍경의 빛을 모으면,<br/>심청에게 닿을 수 있을까?」</p>
        <div className="gw-start-options" role="group" aria-label="여정 속도 선택">
          <button ref={startButton} className="gw-primary" onClick={()=>actions.current?.start(2)}>2배속 시작</button>
          <button className="gw-secondary" onClick={()=>actions.current?.start(1)}>1배속 시작</button>
        </div>
        <p className="gw-keys"><kbd>Space</kbd><span>/</span><kbd>↑</kbd><span>또는 클릭·탭으로 점프</span></p>
      </div>
      <div className="gw-itinerary" aria-label="여정 순서">
        {scenes.map((s,i)=><div key={s.fragment}><img src={icons[i]} alt=""/><span>{s.short}</span></div>)}
      </div>
    </div>}
    {live && <>
      <div className="gw-play-shade"/>
      <div className="gw-place" key={index}>
        <span className="gw-small">{t<3?'동해의 새벽':(index===3?'경북 울진 · ':'')+place.theme}</span>
        <h2>{t<3?'관동으로':place.place}</h2>
      </div>
      <div className="gw-hud">
        <div className="gw-life" aria-label={'남은 하트 '+view.hearts+'개'}>{[0,1,2].map(i=><Heart key={i} full={i<view.hearts}/>)}</div>
        <div className="gw-readout"><span>단서</span><b>{view.count}<small> / 4</small></b></div>
        <div className="gw-readout"><span>남은 시간 · {view.rate}배속</span><b>{Math.max(0, Math.ceil((55-t)/view.rate))}<small> 초</small></b></div>
      </div>
      {next && view.grounded && lead>0 && lead<=1.18 && <div className={'gw-jump-hint '+(lead<=.63?'gw-now':'')}>{lead<=.63?'지금 점프':'점프 준비'}</div>}
      {view.pickup>=0 && t-view.pickupTime<1.4 && <div className="gw-pickup" key={view.pickup} aria-live="polite"><img src={icons[view.pickup]} alt=""/>{scenes[view.pickup].name} 획득</div>}
      <PlaceLine t={t} assisted={view.assisted.length}/>
      {t>=53 && <div className="gw-literary"><small>여정의 끝 · 관동별곡</small><h2>달빛에 담긴 백련화</h2><p>{finishText}</p></div>}
      <div className="gw-progress" aria-label={'여정 진행률 '+progress+'%'}>
        <div className="gw-track"><div style={{width:progress+'%'}}/>{scenes.map(s=><i key={s.fragment} className={t>=s.start?'gw-passed':''} style={{left:(s.start/55*100)+'%'}}/>)}</div><span>{progress}%</span>
      </div>
    </>}
    {(status==='failed' || status==='timeout') && <div className="gw-veil"><div className="gw-outcome" role="status">
      <p className="gw-author"><span/>{place.place} · 여정 중단</p>
      <h2>{status==='failed'?'발걸음이 멎었다':'여정의 시간이 다했다'}</h2>
      <p>{status==='failed'?'세 번 부딪혀 길을 놓쳤다. 장애물 앞에서 한 박자 먼저 뛰어 보자.':(59/view.rate)+'초가 지났다. 처음 풍경에서 다시 길을 이을 수 있다.'}</p>
      <div className="gw-outcome-actions"><button className="gw-primary" onClick={()=>actions.current?.reset()}>재도전 <span>↻</span></button>
      <button className="gw-secondary" onClick={()=>actions.current?.exit()}>나가기</button></div>
    </div></div>}
  </div>;
}

