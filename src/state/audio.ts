import type {Settings} from '../types/game';
class Sound {ctx?:AudioContext; master?:GainNode; timer?:number; enabled=false; scene=''; config:Settings={volume:.35,muted:false}; beat=0;
 start(){try{if(!this.ctx){this.ctx=new AudioContext();this.master=this.ctx.createGain();this.master.connect(this.ctx.destination);}void this.ctx.resume().catch(()=>{});this.enabled=true;this.apply(this.config);}catch{}}
 apply(s:Settings){this.config=s;if(this.master)this.master.gain.value=s.muted?0:s.volume;}
 tone(f:number,d=.4,amp=.06,delay=0,type:OscillatorType='sine'){if(!this.ctx||!this.master||!this.enabled)return;const c=this.ctx,o=c.createOscillator(),g=c.createGain(),t=c.currentTime+delay;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+d+.02);o.onended=()=>{o.disconnect();g.disconnect();};}
 effect(kind='click'){const notes:Record<string,number[]>={click:[523],piece:[523,659,784,1047],unlock:[392,523,659,784],place:[659,880],bloom:[262,392,523,659,784,1047]};(notes[kind]||notes.click).forEach((n,i)=>this.tone(n,kind==='bloom'?1.7:.42,.12,i*.12,'sine'));}
 setScene(s:string){if(s===this.scene)return;this.scene=s;this.play();}
 resume(){if(this.timer===undefined)this.play();}
 play(){const s=this.scene;this.stop();if(!s||s==='title')return;this.beat=0;const tunes:Record<string,number[]>={prologue:[196,293.66,329.63,261.63],map:[261.63,293.66,392,440,392,329.63,293.66,261.63],palace:[146.83,220,293.66,349.23,440,349.23],ending:[261.63,329.63,392,523.25,440,392,329.63],result:[261.63,392,440,523.25]};const a=tunes[s]||tunes.map;const tick=()=>{const f=a[this.beat++%a.length];this.tone(f,2.4,.05);this.tone(f/2,3,.025,.08);};tick();this.timer=window.setInterval(tick,2500);}
 stop(){if(this.timer!==undefined)window.clearInterval(this.timer);this.timer=undefined;}
}
export const sound=new Sound();
