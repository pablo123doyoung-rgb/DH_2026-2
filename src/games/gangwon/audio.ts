import { sound } from '../../state/audio';
import type { Cue } from './engine';
import { MOON_AT, sceneAt, SURF_AT } from './data';

const urls = import.meta.glob('./assets/sounds/*.wav', { eager: true, import: 'default' }) as Record<string, string>;
const ambiance = ['wind', 'lake', 'riverbed', 'storm'];
type Clip = { node: AudioBufferSourceNode; gain: GainNode };

export class LocalAudio {
  private closed = false;
  private buffers = new Map<string, AudioBuffer>();
  private clips = new Set<Clip>();
  private current?: Clip;
  private name = '';
  private abort = new AbortController();
  private bus?: GainNode;

  start() {
    sound.start();
    const ctx = sound.ctx;
    if (!ctx || !sound.master) return;
    this.bus = ctx.createGain();
    this.bus.connect(sound.master);
    for (const [file, url] of Object.entries(urls)) {
      const name = file.split('/').pop()!.replace('.wav', '');
      fetch(url, { signal: this.abort.signal })
        .then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b))
        .then(b => { if (!this.closed) this.buffers.set(name, b); })
        .catch(() => { /* Muted/unavailable audio must never block the run. */ });
    }
  }
  private play(name: string, volume: number, loop: boolean) {
    const ctx = sound.ctx, buffer = this.buffers.get(name);
    if (this.closed || !ctx || !buffer || !this.bus) return;
    const node = ctx.createBufferSource(), gain = ctx.createGain();
    node.buffer = buffer;
    node.loop = loop;
    gain.gain.value = volume;
    node.connect(gain); gain.connect(this.bus);
    const clip = { node, gain };
    this.clips.add(clip);
    node.onended = () => { node.disconnect(); gain.disconnect(); this.clips.delete(clip); };
    node.start();
    return clip;
  }
  cue(name: Cue) {
    if (document.hidden || this.clips.size > 9) return;
    this.play(name, name === 'land' ? .21 : .64, false);
  }
  update(t: number) {
    const name = t < MOON_AT ? ambiance[sceneAt(t)] : '';
    if (this.name !== name) {
      this.current?.node.stop();
      this.current = undefined;
      this.name = name;
    }
    if (name && !this.current) this.current = this.play(name, .25, true);
    if (this.current && sound.ctx) {
      const level = t < SURF_AT ? .26 : .48 * Math.min(1, Math.max(0, (MOON_AT - t) / 2.5));
      this.current.gain.gain.setTargetAtTime(level, sound.ctx.currentTime, .08);
    }
  }
  hidden(value: boolean) { if (this.bus) this.bus.gain.value = value ? 0 : 1; }
  close() {
    this.closed = true;
    this.abort.abort();
    for (const c of this.clips) {
      c.node.onended = null;
      c.node.stop();
      c.node.disconnect();
      c.gain.disconnect();
    }
    this.clips.clear(); this.buffers.clear(); this.bus?.disconnect();
  }
}

