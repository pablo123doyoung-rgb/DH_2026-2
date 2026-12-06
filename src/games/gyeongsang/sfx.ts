/**
 * 경상 지역 전용 효과음/환경음 (Web Audio 로 합성 — 외부 음원 파일 없음).
 * - 공통 음량·음소거(sound.config)를 매 재생 시점과 0.4초 주기로 반영한다.
 * - 공통 BGM(sound.setScene/stop)은 건드리지 않는다.
 * - dispose() 에서 타이머·노드·AudioContext 를 모두 정리한다.
 */
import { sound } from '../../state/audio';

type Ambient = 'none' | 'forest' | 'day' | 'dusk' | 'dawn';
const LEVEL = 0.9; // 지역 효과음 상대 음량

export class GyeongsangSfx {
  private ctx?: AudioContext;
  private out?: GainNode;
  private ambGain?: GainNode;
  private ambNodes: AudioNode[] = [];
  private ambSources: AudioScheduledSourceNode[] = [];
  private timers = new Set<number>();
  private poll?: number;
  private noiseBuf?: AudioBuffer;
  private ambient: Ambient = 'none';
  private disposed = false;

  private volume() {
    const c = sound.config;
    return c.muted ? 0 : Math.max(0, Math.min(1, c.volume)) * LEVEL;
  }

  /** 사용자 입력 이후 호출. 여러 번 호출해도 안전. */
  wake() {
    if (this.disposed) return;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.out = this.ctx.createGain();
        this.out.gain.value = this.volume();
        this.out.connect(this.ctx.destination);
        this.poll = window.setInterval(() => this.sync(), 400);
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const want = this.ambient;
        this.ambient = 'none';
        this.setAmbient(want);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch { /* 오디오 미지원 환경: 무음으로 진행 */ }
  }

  private sync() {
    if (!this.ctx || !this.out) return;
    const v = this.volume();
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    if (document.hidden && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
    else if (!document.hidden && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  private later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => { this.timers.delete(id); if (!this.disposed) fn(); }, ms);
    this.timers.add(id);
  }

  private tone(freq: number, dur: number, amp: number, delay = 0, type: OscillatorType = 'sine', slideTo?: number) {
    const c = this.ctx, o = this.out;
    if (!c || !o || this.volume() === 0) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o);
    osc.start(t); osc.stop(t + dur + 0.05);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  private noise(dur: number, amp: number, freq: number, q = 1, delay = 0, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx, o = this.out;
    if (!c || !o || !this.noiseBuf || this.volume() === 0) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + Math.min(0.03, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(o);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
    src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
  }

  play(kind: 'tick' | 'choose' | 'fall' | 'paper' | 'step' | 'knock' | 'door' | 'bubble' | 'fail' | 'success' | 'letter' | 'collapse' | 'hover') {
    if (!this.ctx) return;
    switch (kind) {
      case 'tick': this.tone(880, .07, .018, 0, 'triangle'); break;
      case 'hover': this.tone(660, .06, .012, 0, 'sine'); break;
      case 'choose': this.tone(587, .35, .06, 0, 'triangle'); this.tone(880, .5, .05, .09, 'triangle'); break;
      case 'fall':
        this.noise(.5, .12, 1800, .6, 0, 'highpass');
        this.tone(140, .45, .22, .42, 'sine', 45); this.noise(.3, .2, 300, .8, .42); break;
      case 'paper': this.noise(.18, .08, 3200, .9); this.noise(.22, .07, 2400, .9, .14); break;
      case 'step': this.noise(.09, .07, 500, 1.4); break;
      case 'knock': [0, .32, .64].forEach(d => { this.tone(120, .18, .25, d, 'sine', 70); this.noise(.06, .14, 900, 2, d); }); break;
      case 'door': this.tone(220, .7, .025, 0, 'sawtooth', 150); this.noise(.5, .05, 700, 3); break;
      case 'bubble': for (let i = 0; i < 6; i++) this.tone(300 + Math.random() * 300, .12, .04, i * .13 + Math.random() * .05, 'sine', 700); break;
      case 'letter': this.noise(.3, .06, 4000, .7); this.tone(1046, .6, .03, .1, 'sine'); break;
      case 'collapse': this.tone(110, .6, .2, 0, 'sine', 50); this.noise(.4, .12, 250, 1); break;
      case 'fail': [392, 349.2, 311.1, 233.1].forEach((f, i) => this.tone(f, .9, .06, i * .22, 'triangle')); break;
      case 'success': [392, 440, 523.3, 587.3, 784].forEach((f, i) => { this.tone(f, 1.4, .06, i * .14, 'triangle'); this.tone(f * 2, .8, .015, i * .14 + .02, 'sine'); }); break;
    }
  }

  /** 장면 환경음: 바람(필터된 노이즈) + 새/풀벌레 소리. */
  setAmbient(kind: Ambient) {
    if (kind === this.ambient) return;
    this.ambient = kind;
    this.stopAmbient();
    const c = this.ctx, o = this.out;
    if (!c || !o || !this.noiseBuf || kind === 'none') return;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(1, c.currentTime, .8);
    g.connect(o);
    this.ambGain = g;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'dusk' ? 380 : 520;
    const wg = c.createGain(); wg.gain.value = .022;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = .13; lg.gain.value = .012;
    lfo.connect(lg); lg.connect(wg.gain);
    src.connect(lp); lp.connect(wg); wg.connect(g);
    src.start(); lfo.start();
    this.ambSources.push(src, lfo);
    this.ambNodes.push(lp, wg, lg);
    const myKind = kind;
    const critter = () => {
      if (this.ambient !== myKind || !this.ctx) return;
      if (myKind === 'dusk') {
        for (let i = 0; i < 5; i++) this.ambTone(4200 + Math.random() * 300, .04, .006, i * .07);
        this.later(critter, 900 + Math.random() * 1400);
      } else {
        const base = 2200 + Math.random() * 1400;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) this.ambTone(base, .09, .01, i * .13, base * 1.35);
        this.later(critter, 2400 + Math.random() * 3800);
      }
    };
    this.later(critter, 1200);
  }

  private ambTone(f: number, dur: number, amp: number, delay: number, slide?: number) {
    const c = this.ctx, g0 = this.ambGain;
    if (!c || !g0) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator(), g = c.createGain();
    osc.frequency.setValueAtTime(f, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + .01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(g0);
    osc.start(t); osc.stop(t + dur + .02);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  private stopAmbient() {
    for (const s of this.ambSources) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); }
    for (const n of this.ambNodes) n.disconnect();
    this.ambGain?.disconnect();
    this.ambSources = []; this.ambNodes = []; this.ambGain = undefined;
  }

  dispose() {
    this.disposed = true;
    this.stopAmbient();
    this.timers.forEach(id => window.clearTimeout(id));
    this.timers.clear();
    if (this.poll !== undefined) window.clearInterval(this.poll);
    this.out?.disconnect();
    if (this.ctx) void this.ctx.close().catch(() => {});
    this.ctx = undefined; this.out = undefined;
  }
}
