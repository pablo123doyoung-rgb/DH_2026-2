import {
  AIR_JUMP_VELOCITY, CONTINUE_AT, COYOTE, distanceAt, encounterX, FragmentId, GRAVITY, ground, HazardKind, hazards,
  hazardShapes, HIT_GRACE, JUMP_BUFFER, JUMP_VELOCITY, MOON_AT, PHYSICS_END, PLAYER_HALF_WIDTH, PLAYER_HEIGHT, playerX,
  RUN_END, scenes, speedAt, stageData, SURF_AT,
} from './data';

export type Status = 'ready' | 'playing' | 'failed' | 'cleared' | 'exited';
export type Cue = 'jump' | 'land' | 'hit' | 'fragment' | 'moon' | 'finish' | 'surf';
export type HitReason = 'no-jump' | 'late' | 'early';
export interface RunEvent {
  name: 'stage:start' | 'stage:failed' | 'stage:cleared' | 'fragment:collected';
  detail: Record<string, unknown>;
}
export interface Obstacle { at: number; kind: HazardKind; touched: boolean; passed: boolean }
export interface Light { at: number; y: number; icon: number; color: string; taken: boolean }

const STEP = 1 / 120;
const MAX_FRAME = .05;

/**
 * 게임 시간은 실제 경과 시간이 아니라 프레임마다 누적한 값이다.
 * 탭 전환·일시정지·프레임 끊김 중에는 시간이 흐르지 않으며, 물리는 1/120초 고정 스텝이라
 * 화면 크기나 주사율과 무관하게 같은 판정을 낸다.
 */
export class Run {
  status: Status = 'ready';
  time = 0;
  /** 화면 스크롤용 누적 이동 거리. 속도가 점점 올라가므로 시간에 대한 2차식이다. */
  distance = 0;
  paused = false;
  foot = ground;
  velocity = 0;
  grounded = true;
  lastGrounded = 0;
  jumpUsed = false;
  airJumpUsed = false;
  queuedUntil = -1;
  hitUntil = -1;
  lastHit = -10;
  hitReason: HitReason | null = null;
  lastJump = -10;
  lastAirJump = -10;
  lastLand = -10;
  lastPickup = -10;
  pickupIndex = -1;
  hearts = 3;
  /** 연속으로 맞지 않고 넘은 장애물 수. */
  combo = 0;
  bestCombo = 0;
  lastClear = -10;
  collected = new Set<FragmentId>();
  assisted = new Set<FragmentId>();
  recovered = false;
  obstacles: Obstacle[] = hazards.map(h => ({ at: h.at, kind: h.kind, touched: false, passed: false }));
  lights: Light[] = scenes.map((s, i) => ({ at: s.at, y: s.y, icon: i, color: s.color, taken: false }));
  private acc = 0;
  private last = -1;
  private moonPlayed = false;
  private surfPlayed = false;

  constructor(private emit: (e: RunEvent) => void, private cue: (c: Cue) => void) {}

  get live() { return this.status === 'playing'; }
  get speed() { return speedAt(Math.min(this.time, PHYSICS_END)); }
  /** 마지막 문학 카드를 넘길 수 있는 시점인가. */
  get canContinue() { return this.status === 'playing' && this.recovered && this.time >= CONTINUE_AT; }

  begin(now: number) {
    if (this.status !== 'ready') return;
    this.last = now;
    this.status = 'playing';
    this.emit({ name: 'stage:start', detail: { stageId: stageData.stageId } });
  }
  result() {
    return {
      stageId: stageData.stageId, status: this.status, elapsedMs: Math.round(this.time * 1000),
      collected: [...this.collected], assistedCollected: [...this.assisted], heartsRemaining: this.hearts,
      bestCombo: this.bestCombo,
      ...(this.status === 'cleared' ? { rewardId: stageData.rewardId } : {}),
    };
  }
  setPaused(value: boolean, now: number) { this.paused = value; this.last = now; }
  jump() {
    if (!this.live || this.paused || this.time >= PHYSICS_END) return;
    this.queuedUntil = this.time + JUMP_BUFFER;
  }

  advance(now: number) {
    if (!this.live) return;
    const dt = this.last < 0 ? 0 : Math.min(MAX_FRAME, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.paused) return;
    this.acc += dt;
    while (this.acc >= STEP && this.live) {
      this.acc -= STEP;
      this.runStep();
    }
  }

  private runStep() {
    this.time += STEP;
    const t = this.time;
    if (t < PHYSICS_END) {
      this.distance = distanceAt(t);
      this.physics(t);
      this.collide(t);
      if (this.status !== 'playing') return;
      this.gather(t);
      if (!this.surfPlayed && t >= SURF_AT) { this.surfPlayed = true; this.cue('surf'); }
      if (!this.moonPlayed && t >= MOON_AT) { this.moonPlayed = true; this.cue('moon'); }
      return;
    }
    // 길 끝: 서서히 멈추며 놓친 빛을 되찾는다
    const brake = Math.min(t - PHYSICS_END, 1.6);
    this.distance = distanceAt(PHYSICS_END) + speedAt(PHYSICS_END) * (brake - brake * brake / 3.2);
    if (!this.grounded) this.physics(t);
    if (!this.recovered) {
      for (const s of scenes) if (!this.collected.has(s.fragment)) this.assisted.add(s.fragment);
      this.recovered = true;
      this.cue('finish');
    }
    if (t >= RUN_END) this.clear();
  }
  /** 마지막 문학 카드에서 Space·클릭으로 바로 넘길 수 있다. */
  finishNow() { if (this.canContinue) this.clear(); }
  private clear() {
    if (this.status !== 'playing') return;
    this.status = 'cleared';
    this.emit({ name: 'stage:cleared', detail: this.result() });
  }

  private physics(t: number) {
    if (this.grounded) this.lastGrounded = t;
    if (t <= this.queuedUntil) {
      if (!this.jumpUsed && t - this.lastGrounded <= COYOTE) {
        this.grounded = false;
        this.jumpUsed = true;
        this.airJumpUsed = false;
        this.velocity = -JUMP_VELOCITY;
        this.lastJump = t;
        this.queuedUntil = -1;
        this.cue('jump');
      } else if (!this.grounded && !this.airJumpUsed && t - this.lastJump > .12) {
        // 공중에서 한 번 더: 높은 파도나 늦은 입력을 만회하는 2단 점프
        this.airJumpUsed = true;
        this.velocity = -AIR_JUMP_VELOCITY;
        this.lastAirJump = t;
        this.queuedUntil = -1;
        this.cue('jump');
      }
    }
    if (!this.grounded) {
      this.foot += this.velocity * STEP + GRAVITY / 2 * STEP * STEP;
      this.velocity += GRAVITY * STEP;
      if (this.foot >= ground && this.velocity > 0) {
        this.foot = ground;
        this.velocity = 0;
        this.grounded = true;
        this.jumpUsed = false;
        this.airJumpUsed = false;
        this.lastLand = t;
        this.cue('land');
      }
    }
  }
  private collide(t: number) {
    for (const o of this.obstacles) {
      if (o.touched || o.passed) continue;
      const shape = hazardShapes[o.kind];
      const dx = encounterX(o.at, t) - playerX;
      if (dx < -(PLAYER_HALF_WIDTH + shape.w / 2)) {
        o.passed = true;
        this.combo++;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        this.lastClear = t;
        continue;
      }
      if (t < this.hitUntil) continue;
      if (Math.abs(dx) < PLAYER_HALF_WIDTH + shape.w / 2 && this.foot > ground - shape.h) {
        o.touched = true;
        this.combo = 0;
        this.hitReason = this.grounded && t - this.lastJump > .7 ? 'no-jump' : this.velocity < 0 ? 'late' : 'early';
        this.lastHit = t;
        this.hitUntil = t + HIT_GRACE;
        this.cue('hit');
        this.hearts--;
        if (this.hearts <= 0) {
          this.status = 'failed';
          this.emit({ name: 'stage:failed', detail: { ...this.result(), reason: 'hearts_depleted' } });
          return;
        }
      }
    }
  }
  private gather(t: number) {
    for (const l of this.lights) {
      if (l.taken) continue;
      const dx = Math.max(0, Math.abs(encounterX(l.at, t) - playerX) - PLAYER_HALF_WIDTH);
      const dy = Math.max(0, this.foot - PLAYER_HEIGHT - l.y, l.y - this.foot);
      if (dx * dx + dy * dy <= 32 * 32) {
        l.taken = true;
        this.pickupIndex = l.icon;
        this.lastPickup = t;
        this.cue('fragment');
        const id = scenes[l.icon].fragment;
        this.collected.add(id);
        this.emit({ name: 'fragment:collected', detail: { fragmentId: id, collectedCount: this.collected.size } });
      }
    }
  }
  exit() { if (this.status !== 'cleared') this.status = 'exited'; }
}
