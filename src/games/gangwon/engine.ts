import {
  COYOTE, encounterX, FragmentId, GRAVITY, ground, HazardKind, hazards, hazardShapes, HIT_GRACE, JUMP_BUFFER,
  JUMP_VELOCITY, PHYSICS_END, PLAYER_HALF_WIDTH, PLAYER_HEIGHT, playerX, RUN_END, scenes, speed, stageData,
} from './data';

export type Status = 'ready' | 'tutorial' | 'playing' | 'failed' | 'cleared' | 'exited';
export type TutorialStep = 'jump' | 'rock' | 'light' | 'done';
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
const TUTORIAL_LEAD = 2.6;

/**
 * 게임 시간은 실제 경과 시간이 아니라 프레임마다 누적한 값이다.
 * 탭 전환·일시정지·프레임 끊김 중에는 시간이 흐르지 않으며, 물리는 1/120초 고정 스텝이라
 * 화면 크기나 주사율과 무관하게 같은 판정을 낸다.
 */
export class Run {
  status: Status = 'ready';
  step: TutorialStep = 'jump';
  /** 본 게임 시간(초). 튜토리얼 동안은 0. */
  time = 0;
  /** 튜토리얼 시간(초). */
  practice = 0;
  /** 화면 스크롤용 누적 이동 거리. */
  distance = 0;
  paused = false;
  foot = ground;
  velocity = 0;
  grounded = true;
  lastGrounded = 0;
  jumpUsed = false;
  queuedUntil = -1;
  hitUntil = -1;
  lastHit = -10;
  hitReason: HitReason | null = null;
  lastJump = -10;
  lastLand = -10;
  lastPickup = -10;
  pickupIndex = -1;
  hearts = 3;
  practiceClears = 0;
  practiceTries = 0;
  collected = new Set<FragmentId>();
  assisted = new Set<FragmentId>();
  recovered = false;
  obstacles: Obstacle[] = hazards.map(h => ({ at: h.at, kind: h.kind, touched: false, passed: false }));
  lights: Light[] = scenes.map((s, i) => ({ at: s.at, y: s.y, icon: i, color: s.color, taken: false }));
  drill: Obstacle[] = [];
  drillLight: Light | null = null;
  private acc = 0;
  private last = -1;
  private moonPlayed = false;
  private surfPlayed = false;

  constructor(private emit: (e: RunEvent) => void, private cue: (c: Cue) => void) {}

  /** 현재 장애물·빛이 기준으로 삼는 시계. */
  get clock() { return this.status === 'tutorial' ? this.practice : this.time; }
  get live() { return this.status === 'tutorial' || this.status === 'playing'; }
  get activeObstacles() { return this.status === 'tutorial' ? this.drill : this.obstacles; }
  get activeLights() { return this.status === 'tutorial' ? (this.drillLight ? [this.drillLight] : []) : this.lights; }

  begin(now: number, withTutorial: boolean) {
    if (this.status !== 'ready') return;
    this.last = now;
    if (withTutorial) { this.status = 'tutorial'; this.step = 'jump'; }
    else this.startRun();
  }
  skipTutorial() { if (this.status === 'tutorial') this.startRun(); }
  private startRun() {
    this.status = 'playing';
    this.time = 0;
    this.acc = 0;
    this.hitUntil = -1;
    this.hitReason = null;
    this.drill = [];
    this.drillLight = null;
    this.emit({ name: 'stage:start', detail: { stageId: stageData.stageId } });
  }
  result() {
    return {
      stageId: stageData.stageId, status: this.status, elapsedMs: Math.round(this.time * 1000),
      collected: [...this.collected], assistedCollected: [...this.assisted], heartsRemaining: this.hearts,
      ...(this.status === 'cleared' ? { rewardId: stageData.rewardId } : {}),
    };
  }
  setPaused(value: boolean, now: number) { this.paused = value; this.last = now; }
  jump() {
    if (!this.live || this.paused) return;
    if (this.status === 'playing' && this.time >= PHYSICS_END) return;
    this.queuedUntil = this.clock + JUMP_BUFFER;
  }

  advance(now: number) {
    if (!this.live) return;
    const dt = this.last < 0 ? 0 : Math.min(MAX_FRAME, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.paused) return;
    this.acc += dt;
    while (this.acc >= STEP && this.live) {
      this.acc -= STEP;
      if (this.status === 'tutorial') this.tutorialStep();
      else this.runStep();
    }
  }

  /* ---------------- 튜토리얼 ---------------- */
  private tutorialStep() {
    this.practice += STEP;
    this.distance += speed * STEP;
    const t = this.practice;
    this.physics(t);
    if (this.step === 'jump') {
      if (this.lastLand > 0 && this.lastLand > this.lastJump) this.nextDrill('rock');
      return;
    }
    if (this.step === 'rock') {
      const rock = this.drill[0];
      if (rock) {
        this.collide(this.drill, t, true);
        if (encounterX(rock.at, t) < playerX - 150) {
          if (!rock.touched) this.practiceClears++;
          if (this.practiceClears >= 2) this.nextDrill('light');
          else this.spawnRock();
        }
      }
      return;
    }
    if (this.step === 'light' && this.drillLight) {
      this.gather([this.drillLight], t, true);
      if (this.drillLight.taken && t - this.lastPickup > .9) { this.step = 'done'; this.lastPickup = t; }
      else if (!this.drillLight.taken && encounterX(this.drillLight.at, t) < playerX - 120) this.spawnLight();
      return;
    }
    if (this.step === 'done' && t - this.lastPickup > 1.3) this.startRun();
  }
  private nextDrill(step: TutorialStep) {
    this.step = step;
    if (step === 'rock') this.spawnRock();
    if (step === 'light') { this.drill = []; this.spawnLight(); }
  }
  private spawnRock() {
    this.practiceTries++;
    this.drill = [{ at: this.practice + TUTORIAL_LEAD, kind: 'ROCK', touched: false, passed: false }];
  }
  private spawnLight() {
    this.drillLight = { at: this.practice + TUTORIAL_LEAD, y: 300, icon: 0, color: scenes[0].color, taken: false };
  }

  /* ---------------- 본 게임 ---------------- */
  private runStep() {
    this.time += STEP;
    const t = this.time;
    if (t < PHYSICS_END) {
      this.distance += speed * STEP;
      this.physics(t);
      this.collide(this.obstacles, t, false);
      if (this.status !== 'playing') return;
      this.gather(this.lights, t, false);
      if (!this.surfPlayed && t >= 34) { this.surfPlayed = true; this.cue('surf'); }
      if (!this.moonPlayed && t >= 43.5) { this.moonPlayed = true; this.cue('moon'); }
      return;
    }
    this.distance += speed * STEP * Math.max(0, 1 - (t - PHYSICS_END) / 1.6);
    if (!this.grounded) this.physics(t);
    if (!this.recovered) {
      for (const s of scenes) if (!this.collected.has(s.fragment)) this.assisted.add(s.fragment);
      this.recovered = true;
      this.cue('finish');
    }
    if (t >= RUN_END) this.clear();
  }
  /** 마지막 문학 카드에서 Space·클릭으로 바로 넘길 수 있다. */
  finishNow() {
    if (this.status === 'playing' && this.recovered && this.time >= 50.4) this.clear();
  }
  private clear() {
    if (this.status !== 'playing') return;
    this.status = 'cleared';
    this.emit({ name: 'stage:cleared', detail: this.result() });
  }

  /* ---------------- 공통 물리 ---------------- */
  private physics(t: number) {
    if (this.grounded) this.lastGrounded = t;
    if (!this.jumpUsed && t - this.lastGrounded <= COYOTE && t <= this.queuedUntil) {
      this.grounded = false;
      this.jumpUsed = true;
      this.velocity = -JUMP_VELOCITY;
      this.lastJump = t;
      this.queuedUntil = -1;
      this.cue('jump');
    }
    if (!this.grounded) {
      this.foot += this.velocity * STEP + GRAVITY / 2 * STEP * STEP;
      this.velocity += GRAVITY * STEP;
      if (this.foot >= ground && this.velocity > 0) {
        this.foot = ground;
        this.velocity = 0;
        this.grounded = true;
        this.jumpUsed = false;
        this.lastLand = t;
        this.cue('land');
      }
    }
  }
  private collide(list: Obstacle[], t: number, practice: boolean) {
    for (const o of list) {
      if (o.touched || o.passed) continue;
      const shape = hazardShapes[o.kind];
      const dx = encounterX(o.at, t) - playerX;
      if (dx < -(PLAYER_HALF_WIDTH + shape.w / 2)) { o.passed = true; continue; }
      if (t < this.hitUntil) continue;
      if (Math.abs(dx) < PLAYER_HALF_WIDTH + shape.w / 2 && this.foot > ground - shape.h) {
        o.touched = true;
        this.hitReason = this.grounded && t - this.lastJump > .9 ? 'no-jump' : this.velocity < 0 ? 'late' : 'early';
        this.lastHit = t;
        this.hitUntil = t + HIT_GRACE;
        this.cue('hit');
        if (practice) continue;
        this.hearts--;
        if (this.hearts <= 0) {
          this.status = 'failed';
          this.emit({ name: 'stage:failed', detail: { ...this.result(), reason: 'hearts_depleted' } });
          return;
        }
      }
    }
  }
  private gather(list: Light[], t: number, practice: boolean) {
    for (const l of list) {
      if (l.taken) continue;
      const dx = Math.max(0, Math.abs(encounterX(l.at, t) - playerX) - PLAYER_HALF_WIDTH);
      const dy = Math.max(0, this.foot - PLAYER_HEIGHT - l.y, l.y - this.foot);
      if (dx * dx + dy * dy <= 30 * 30) {
        l.taken = true;
        this.pickupIndex = l.icon;
        this.lastPickup = t;
        this.cue('fragment');
        if (practice) continue;
        const id = scenes[l.icon].fragment;
        this.collected.add(id);
        this.emit({ name: 'fragment:collected', detail: { fragmentId: id, collectedCount: this.collected.size } });
      }
    }
  }
  exit() { if (this.status !== 'cleared') this.status = 'exited'; }
}
