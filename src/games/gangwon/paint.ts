import type { Art } from './art';
import { encounterX, ground, hazards, playerX, sceneAt, scenes, speed } from './data';
import type { Run } from './engine';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
const tau = Math.PI * 2;
type Brush = CanvasRenderingContext2D;
function vista(c: Brush, image: HTMLImageElement, width: number, t: number, alpha = 1) {
  if (!ready(image) || alpha <= 0) return;
  const scale = Math.max(width / image.naturalWidth, 540 / image.naturalHeight) * 1.045;
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  const x = -(w - width) * (.45 + .25 * Math.sin(t * .063));
  c.save(); c.globalAlpha = alpha;
  c.drawImage(image, x, (540 - h) * .45, w, h); c.restore();
}
// Keep the moon below the HUD and the horizon above the walking surface at both
// the host's wide aspect ratio and the standalone 16:9 ratio. The lunar disc
// keeps its original proportions; the open sky and water absorb the extra crop.
function moonlitSea(c: Brush, image: HTMLImageElement, width: number, opacity: number) {
  if (!ready(image)) return;
  const sw = image.naturalWidth, sh = image.naturalHeight;
  const dw = width * 1.025, scale = dw / sw, x = (width - dw) / 2;
  const upper = Math.round(sh * .22), sea = Math.round(sh * .535);
  const top = 152 - sh * .13 * scale;
  const middle = top + upper * scale;
  const horizon = Math.max(341, middle + 36);
  c.save(); c.globalAlpha = opacity;
  if (top > 0) {
    c.save(); c.translate(0,top); c.scale(1,-1);
    c.drawImage(image,0,0,sw,sh*.035,x,0,dw,top+1); c.restore();
  }
  c.drawImage(image,0,0,sw,upper,x,top,dw,upper*scale+.5);
  c.drawImage(image,0,upper,sw,sea-upper,x,middle,dw,horizon-middle+.5);
  c.drawImage(image,0,sea,sw,sh-sea,x,horizon,dw,Math.max(1,541-horizon));
  c.restore();
}
function circle(c: Brush, x: number, y: number, r: number, color: string) {
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
}
function drawWater(c: Brush, t: number, w: number, scene: number, calm: number) {
  c.save();
  const fast = scene === 2 ? 39 : scene === 3 ? 24 - calm * 21 : 4;
  c.lineWidth = .9;
  for (let i = 0; i < 24; i++) {
    const x = ((i * 113.17 - t * fast + w * 1000) % (w + 90)) - 45;
    const y = 315 + (i * 29.7) % 97 + 1.8 * Math.sin(t * .9 + i);
    const len = 7 + (i * 7) % 38;
    const gleam = scene === 2 && t > 30 && t < 33 ? .34 : .21;
    c.strokeStyle = 'rgba(232,247,230,' + gleam * (.6 + .4 * Math.sin(t + i)) + ')';
    c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+len/2,y-1.7,x+len,y); c.stroke();
  }
  c.restore();
}
function token(c: Brush, img: HTMLImageElement, x: number, y: number, color: string, size = 1) {
  c.save(); c.translate(x,y); c.scale(size,size);
  const halo = c.createRadialGradient(0,0,5,0,0,39);
  halo.addColorStop(0, color + '90'); halo.addColorStop(1,color+'00');
  c.fillStyle=halo; c.fillRect(-39,-39,78,78);
  circle(c,0,0,19,'#1a373ede');
  c.strokeStyle=color; c.lineWidth=1.4; c.beginPath(); c.arc(0,0,19,0,tau); c.stroke();
  if (ready(img)) c.drawImage(img,-17,-17,34,34);
  c.restore();
}
function groundLayer(c: Brush, img: HTMLImageElement, width: number, t: number) {
  if (!ready(img)) return;
  const off = (t * speed) % 960;
  for (let x = -off; x <= width; x += 960) c.drawImage(img,x,ground-13,961,125);
  // Fine wind-bent grasses travel faster than the distant painted coast.
  c.strokeStyle='#273f4988'; c.lineWidth=1.7;
  for (let i=0; i<Math.ceil(width/230)+1; i++) {
    const x=i*230-(t*300)%230;
    c.beginPath(); c.moveTo(x,521); c.quadraticCurveTo(x-8,503,x-14,501);
    c.moveTo(x,521); c.quadraticCurveTo(x+1,506,x+8,497); c.moveTo(x+1,521); c.lineTo(x+12,513); c.stroke();
  }
}
export function paint(canvas: HTMLCanvasElement, art: Art, r: Run, reduceMotion: boolean) {
  const c = canvas.getContext('2d');
  if (!c || !canvas.width || !canvas.height) return;
  const k=canvas.height/540, w=canvas.width/k, t=r.time, scene=sceneAt(t);
  const x0=w*.22, offset=x0-playerX;
  c.setTransform(k,0,0,k,0,0);
  c.fillStyle='#183344'; c.fillRect(0,0,w,540);
  const blend=clamp((t-scenes[scene].start)/.45);
  if(scene>0 && blend<1) vista(c,art.vistas[scene-1],w,t);
  vista(c,art.vistas[scene],w,reduceMotion?0:t,scene===0?1:blend);
  const calm=clamp((t-41)/3);
  if (scene===3 && calm>0) moonlitSea(c,art.vistas[4],w,calm);
  if (scene===0) {
    const sunY=288-40*clamp((t-3)/6);
    const shine=c.createRadialGradient(w*.64,sunY,2,w*.64,sunY,62);
    shine.addColorStop(0,'#ffdc9a80'); shine.addColorStop(1,'#ffe09c00'); c.fillStyle=shine; c.fillRect(w*.64-63,sunY-63,126,126);
    c.save();c.beginPath();c.rect(0,0,w,286);c.clip();circle(c,w*.64,sunY,13,'#fff0b5');c.restore();
    if(t<5){c.fillStyle='rgba(23,34,57,'+(.29*(1-clamp(t/5)))+')';c.fillRect(0,0,w,540);}
  }
  if(!reduceMotion) drawWater(c,t,w,scene,calm);
  c.save();
  if(!reduceMotion && t>38.85 && t<39.15) c.translate(0,Math.sin(t*83)*1.5);
  if(scene>0 && blend<1) groundLayer(c,art.paths[scene-1],w,t);
  c.globalAlpha=scene===0?1:blend;
  groundLayer(c,art.paths[scene],w,t); c.restore();
  if(t<49) {
    for(const [i,h] of hazards.entries()){
      const x=encounterX(h.at,t)+offset;
      if(x< -100 || x>w+100) continue;
      const rock=h.kind==='ROCK_LOW', large=h.kind==='WAVE_HIGH';
      const obj=rock?art.rock:art.wave;
      const height=large?106:rock?66:76, width=large?107:rock?64:78;
      c.save();c.globalAlpha=r.touched.has(i)?.48:1;
      if(ready(obj))c.drawImage(obj,x-width/2,ground-height+3,width,height);
      c.restore();
      // A small ivory chevron follows the obstacle; the brighter beat marks take-off.
      const lead=h.at-t;
      if(lead>.08 && lead<1.35){
        c.save();c.translate(x,ground-height-13);
        c.strokeStyle=lead<=.63?'#fff4ce':'#fff4ce9c';c.lineWidth=2;
        c.shadowColor='#18353a';c.shadowBlur=3;c.beginPath();c.moveTo(-5,2);c.lineTo(0,-3);c.lineTo(5,2);c.stroke();c.restore();
      }
    }
    scenes.forEach((s,i)=>{
      const x=encounterX(s.at,t)+offset;
      if(!r.collected.has(s.fragment)&&x> -46&&x<w+46&&t>=s.start) token(c,art.icons[i],x,s.y,s.color);
    });
  }
  const lift=clamp((ground-r.foot)/130);
  c.save();c.fillStyle='rgba(20,32,38,'+(.28-.14*lift)+')';c.beginPath();c.ellipse(x0,ground+3,23-9*lift,5-2*lift,0,0,tau);c.fill();c.restore();
  const gait=r.status==='playing' && t<49 && r.grounded ? (Math.floor(t*6.8)%2)+1 : 0;
  const frame=art.traveler[gait], bob=gait && !reduceMotion ? Math.sin(t*42)*1.5 : 0;
  if(ready(frame)){
    c.save();
    if(t<r.hitUntil)c.globalAlpha=.54+.42*Math.abs(Math.cos(t*26));
    c.drawImage(frame,x0-44,r.foot-117+bob,88,122);c.restore();
  }
  if(!reduceMotion && t<49 && r.grounded && r.status==='playing'){
    for(let i=0;i<5;i++){const phase=(t*2.1+i/5)%1;c.save();c.globalAlpha=.32*(1-phase);
      circle(c,x0-12-phase*35,ground-2-Math.sin(phase*Math.PI)*9,2.3-phase,'#c8c0a7');c.restore();}
  }
  if(t>=r.lastPickup && t-r.lastPickup<.65 && r.pickupIndex>=0){
    const a=(t-r.lastPickup)/.65;c.save();c.globalAlpha=1-a;c.strokeStyle=scenes[r.pickupIndex].color;c.lineWidth=2;
    c.beginPath();c.ellipse(x0,r.foot-36,12+39*a,12+(r.pickupIndex===1?15:39)*a,0,0,tau);c.stroke();
    if(r.pickupIndex===2 && a<.62){c.beginPath();c.moveTo(x0,ground-3);c.bezierCurveTo(x0+58,ground-20,x0+130,ground+6,x0+260*a,ground-12);c.stroke();}
    c.restore();
  }
  if(t>=47 && t<53){
    const f=clamp((t-47)/2), join=clamp((t-51)/2);
    for(const [i,s] of scenes.entries()){
      if(!r.collected.has(s.fragment)&&!r.assisted.has(s.fragment)) continue;
      const spread=(i-1.5)*54;
      const x=w*(.22+.28*f)+spread*(1-.86*join), y=338-87*f-25*join;
      token(c,art.icons[i],x,y,s.color,.7+f*.23);
    }
  }
  if(t<r.hitUntil){c.fillStyle='rgba(140,47,41,'+(.15*clamp((r.hitUntil-t)/.6))+')';c.fillRect(0,0,w,540);}
}

