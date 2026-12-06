import { encounterX, FragmentId, ground, hazards, playerX, scenes, stageData } from './data';

export type PlaybackRate = 1 | 2;
export type Status = 'ready' | 'playing' | 'failed' | 'timeout' | 'cleared' | 'exited';
export type Cue = 'jump' | 'land' | 'hit' | 'fragment' | 'moon' | 'finish' | 'surf';
export interface RunEvent {
  name: 'stage:start' | 'stage:failed' | 'stage:cleared' | 'stage:timeout' | 'fragment:collected';
  detail: Record<string, unknown>;
}
const STEP = 1 / 120;
const COYOTE = .1;
const BUFFER = .12;

export class Run {
  status: Status = 'ready';
  startedAt = 0;
  playbackRate: PlaybackRate = 1;
  time = 0;
  simulated = 0;
  foot = ground;
  velocity = 0;
  grounded = true;
  lastGrounded = 0;
  jumpUsed = false;
  queuedUntil = -1;
  hitUntil = -1;
  lastJump = -1;
  lastLand = -1;
  lastPickup = -10;
  pickupIndex = -1;
  hearts = 3;
  touched = new Set<number>();
  collected = new Set<FragmentId>();
  assisted = new Set<FragmentId>();
  recovered = false;
  private moonPlayed = false;
  private surfPlayed = false;

  constructor(private emit: (e: RunEvent) => void, private cue: (c: Cue) => void) {}
  start(now: number, playbackRate: PlaybackRate = 1) {
    if (this.status !== 'ready') return;
    this.startedAt = now;
    this.playbackRate = playbackRate;
    this.status = 'playing';
    this.event('stage:start', { startedAt: now });
  }
  private event(name: RunEvent['name'], other: Record<string, unknown>) {
    this.emit({ name, detail: { stageId: stageData.stageId, playbackRate: this.playbackRate, ...other } });
  }
  result() {
    return { stageId: stageData.stageId, status: this.status, elapsedMs: Math.round(this.time * 1000),
      collected: [...this.collected], assistedCollected: [...this.assisted], heartsRemaining: this.hearts,
      ...(this.status === 'cleared' ? { rewardId: stageData.rewardId } : {}) };
  }
  jump() {
    if (this.status === 'playing' && this.time < 49) this.queuedUntil = this.time + BUFFER;
  }
  advance(now: number) {
    if (this.status !== 'playing') return;
    const elapsed = Math.max(this.time, (now - this.startedAt) * this.playbackRate / 1000);
    if (elapsed >= stageData.hardLimitSec) {
      this.time = elapsed;
      this.status = 'timeout';
      this.event('stage:timeout', this.result());
      return;
    }
    // Only the first 49 seconds have physics (at most 5,880 steps per run).
    // A stalled/hidden frame replays all intervening contacts before any finish.
    const target = Math.min(elapsed, 49);
    while (this.simulated + STEP <= target + 1e-8 && this.status === 'playing') {
      this.simulated += STEP;
      this.step(this.simulated);
    }
    if (this.status !== 'playing') return;
    this.time = elapsed;
    if (elapsed >= 49 && !this.recovered) {
      for (const s of scenes) if (!this.collected.has(s.fragment)) this.assisted.add(s.fragment);
      this.recovered = true;
      this.cue('finish');
    }
    if (elapsed >= stageData.targetDurationSec && this.recovered && this.hearts > 0 &&
        this.collected.size + this.assisted.size === scenes.length) {
      this.status = 'cleared';
      this.event('stage:cleared', this.result());
    }
  }
  private step(t: number) {
    if (this.grounded) this.lastGrounded = t;
    if (!this.jumpUsed && t - this.lastGrounded <= COYOTE && t <= this.queuedUntil) {
      this.grounded = false;
      this.jumpUsed = true;
      this.velocity = -610;
      this.lastJump = t;
      this.queuedUntil = -1;
      this.cue('jump');
    }
    if (!this.grounded) {
      this.foot += this.velocity * STEP + 725 * STEP * STEP;
      this.velocity += 1450 * STEP;
      if (this.foot >= ground && this.velocity > 0) {
        this.foot = ground;
        this.velocity = 0;
        this.grounded = true;
        this.jumpUsed = false;
        this.lastLand = t;
        this.cue('land');
      }
    }
    // A step travels 2.09px horizontally, well below the smallest overlap width.
    for (const [i, h] of hazards.entries()) {
      if (this.touched.has(i) || t < this.hitUntil) continue;
      if (Math.abs(encounterX(h.at, t) - playerX) < 17 + h.width / 2 && this.foot > ground - h.height) {
        this.touched.add(i);
        this.hearts--;
        this.hitUntil = t + .6;
        this.cue('hit');
        if (!this.hearts) {
          this.time = t;
          this.status = 'failed';
          this.event('stage:failed', { ...this.result(), reason: 'hearts_depleted' });
          return;
        }
      }
    }
    for (const [i, s] of scenes.entries()) {
      if (this.collected.has(s.fragment)) continue;
      const dx = Math.max(0, Math.abs(encounterX(s.at, t) - playerX) - 17);
      const dy = Math.max(0, this.foot - 52 - s.y, s.y - this.foot);
      if (dx * dx + dy * dy <= 28 * 28) {
        this.collected.add(s.fragment);
        this.pickupIndex = i;
        this.lastPickup = t;
        this.event('fragment:collected', { fragmentId: s.fragment, elapsedMs: Math.round(t * 1000), collectedCount: this.collected.size });
        this.cue('fragment');
      }
    }
    if (!this.surfPlayed && t >= 38.5) { this.surfPlayed = true; this.cue('surf'); }
    if (!this.moonPlayed && t >= 44) { this.moonPlayed = true; this.cue('moon'); }
  }
  exit() { if (this.status !== 'cleared') this.status = 'exited'; }
}

