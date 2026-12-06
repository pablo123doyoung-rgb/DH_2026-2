import React from 'react';
import {asset} from '../assets';
import {sound} from '../state/audio';
import {Settings} from '../types/game';
export function Button({children,onClick,sub=false,disabled=false}: {children:React.ReactNode;onClick:()=>void;sub?:boolean;disabled?:boolean}){return <button className={sub?'btn secondary':'btn'} disabled={disabled} onClick={()=>{sound.effect();onClick();}}>{children}</button>}
export function Background({name,children,className=''}:{name:string;children:React.ReactNode;className?:string}){return <section className={'scene '+className} style={{backgroundImage:`url("${asset('painted/'+name+'.jpg')}")`}}>{children}</section>}
export function Character({name,className='',label}:{name:string;className?:string;label?:string}){return <img draggable={false} className={'character '+className} src={asset('characters/'+name+'.svg')} alt={label||''}/>}
export function Controls({settings,onSettings}:{settings:Settings;onSettings:(s:Settings)=>void}){return <div className="controls"><button title="음소거 전환" aria-label="음소거 전환" onClick={()=>onSettings({...settings,muted:!settings.muted})}>{settings.muted?'음소거':'소리 켜짐'}</button><input aria-label="음량" type="range" min="0" max="1" step=".05" value={settings.volume} onChange={e=>onSettings({...settings,volume:Number(e.target.value)})}/><button aria-label="전체 화면" title="전체 화면" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});else void document.documentElement.requestFullscreen?.().catch(()=>{});}}>전체 화면</button></div>}
