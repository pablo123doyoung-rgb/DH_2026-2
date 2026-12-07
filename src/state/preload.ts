import { asset } from '../assets';
import type { Screen } from '../types/game';

const painted = (names: string[]) => names.map(n => asset(`painted/${n}.jpg`));
const pieces = ['gangwon', 'jeolla', 'gyeongsang'].flatMap(r => [
  asset(`lotus-pieces/${r}.png`),
  asset(`lotus-pieces/${r}-slot.png`),
]);

// Art needed by each screen, so the next scene can be fetched and decoded before the switch.
const SCREEN_ART: Partial<Record<Screen, string[]>> = {
  title: painted(['title']),
  prologue: painted(['library-awake', 'library-sleep', 'dream-alone', 'dream-father']),
  map: [...painted(['map']), ...pieces],
  intro: painted(['gangwon-intro', 'jeolla-intro', 'gyeongsang-intro', 'portrait-explorer']),
  reward: [...painted(['gangwon-moon', 'gyeongsang-intro', 'jeolla-intro', 'resonance']), ...pieces],
  palace: painted(['palace', 'palace-king', 'lotus-rise', 'portrait-king', 'portrait-simcheong', 'simcheong-sprite']),
  ending: painted(['reunion', 'eyes-open', 'library-sleep', 'library-wake', 'portrait-father', 'portrait-father-open']),
};

const ORDER: Screen[] = ['title', 'prologue', 'map', 'intro', 'reward', 'palace', 'ending'];

// Decoded images are kept referenced so the browser does not evict them between scenes.
const cache = new Map<string, Promise<void>>();
const keep: HTMLImageElement[] = [];

function load(url: string): Promise<void> {
  const hit = cache.get(url);
  if (hit) return hit;
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  keep.push(img);
  const done = (img.decode ? img.decode() : new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; }))
    .catch(() => undefined);
  cache.set(url, done);
  return done;
}

export function preloadScreen(screen: Screen): Promise<void> {
  return Promise.all((SCREEN_ART[screen] ?? []).map(load)).then(() => undefined);
}

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
const idle = (fn: () => void) => {
  const w = window as IdleWindow;
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1500 });
  else w.setTimeout(fn, 200);
};

// Warms every scene in story order, two at a time, without competing with the current screen.
export function preloadAll(): void {
  let i = 0;
  const next = () => {
    if (i >= ORDER.length) return;
    const batch = ORDER.slice(i, i + 2);
    i += 2;
    Promise.all(batch.map(preloadScreen)).then(() => idle(next));
  };
  idle(next);
}
