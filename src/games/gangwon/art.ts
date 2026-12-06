import { asset } from '../../assets';
import dawn from './assets/backgrounds/uisang.webp';
import lake from './assets/backgrounds/gyeongpo.webp';
import river from './assets/backgrounds/jukseoru.webp';
import sea from './assets/backgrounds/mangyang.webp';
import calm from './assets/backgrounds/moonsea.webp';
import rock from './assets/objects/rock.svg';
import wave from './assets/objects/wave.svg';
import sunrise from './assets/objects/sunrise.svg';
import ripple from './assets/objects/ripple.svg';
import waterway from './assets/objects/river.svg';
import petal from './assets/objects/moonpetal.svg';
import path1 from './assets/objects/dawn-path.webp';
import path2 from './assets/objects/lake-path.webp';
import path3 from './assets/objects/river-path.webp';
import path4 from './assets/objects/night-path.webp';

export const vistas = [dawn, lake, river, sea, calm];
export const icons = [sunrise, ripple, waterway, petal];
const load = (src: string) => {
  const image = new Image();
  image.src = src;
  return image;
};
export function loadArt() {
  return {
    vistas: vistas.map(load), icons: icons.map(load), paths: [path1, path2, path3, path4].map(load),
    rock: load(rock), wave: load(wave),
    traveler: ['explorer-idle', 'explorer-walk-a', 'explorer-walk-b'].map(n => load(asset('characters/' + n + '.svg'))),
  };
}
export type Art = ReturnType<typeof loadArt>;

