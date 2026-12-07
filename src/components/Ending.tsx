import React from 'react';
import { Background } from './Common';
import DialogueBox from './DialogueBox';
import { BOOK, CHAPTERS, WORKS } from '../state/progress';

const reunion = [
  { speaker: '심봉사', text: '청아… 정말 우리 청이냐?', portrait: 'father' },
  { speaker: '심청', text: '아버지!', portrait: 'simcheong' },
];
const thanks = [
  { speaker: '심봉사', text: '청아… 이제 네 얼굴이 보이는구나!', portrait: 'father-open' },
  { speaker: '심봉사', text: '고맙네, 젊은이. 정말… 정말 고마워.', portrait: 'father-open' },
];
const wake = [
  { speaker: '나', text: '「어라… 도서관이잖아. 꿈이었나?」', portrait: 'student-portrait' },
  { speaker: '나', text: '「분명 읽다 말았는데… 왠지 끝까지 다 읽은 기분이야.」', portrait: 'student-portrait' },
  { speaker: '나', text: '「오래전에 쓰인 이야기들인데, 이상하게 낯설지가 않네.」', portrait: 'student-portrait' },
];

type Phase = 'reunion' | 'eyes-closed' | 'eyes-open' | 'thanks' | 'library-sleep' | 'wake' | 'last';

export default class Ending extends React.Component<{ onDone: () => void }, { phase: Phase }> {
  state: { phase: Phase } = { phase: 'reunion' };
  timer?: number;
  componentWillUnmount() { window.clearTimeout(this.timer); }
  later = (phase: Phase, ms: number, after?: () => void) => {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.setState({ phase }, after), ms);
  };
  eyes = () => { this.setState({ phase: 'eyes-closed' }, () => this.later('eyes-open', 1100, () => this.later('thanks', 1300))); };
  returnReality = () => { this.setState({ phase: 'library-sleep' }, () => this.later('wake', 1600)); };
  finish = () => {
    this.setState({ phase: 'last' });
    this.timer = window.setTimeout(this.props.onDone, 4200);
  };
  render() {
    const { phase } = this.state;
    const reality = phase === 'library-sleep' || phase === 'wake' || phase === 'last';
    const background = reality ? (phase === 'library-sleep' ? 'library-sleep' : 'library-wake') : phase === 'eyes-open' || phase === 'thanks' ? 'eyes-open' : 'reunion';
    return (
      <Background name={background} className={'ending-scene ' + phase}>
        {(phase === 'reunion' || phase === 'thanks') && (
          <>
            <div className="scene-label">종장 · 다시 만나다</div>
            <DialogueBox key={phase} lines={phase === 'thanks' ? thanks : reunion} onDone={phase === 'thanks' ? this.returnReality : this.eyes} />
          </>
        )}
        {phase === 'eyes-open' && <div className="eye-flash" />}
        {phase === 'library-sleep' && <><div className="eyelid top opening" /><div className="eyelid bottom opening" /></>}
        {(phase === 'wake' || phase === 'last') && <div className="book-title" aria-hidden="true">{BOOK}</div>}
        {phase === 'wake' && <DialogueBox key="reality" lines={wake} onDone={this.finish} />}
        {phase === 'last' && (
          <>
            <div className="book-close" aria-hidden="true" />
            <div className="ending-quote library-end">
              <div className="kicker">『{BOOK}』 · {CHAPTERS.map((c) => WORKS[c]).join(' · ')}</div>
              <h2>심청 업고 튀어</h2>
              <p>26-2 디인고 5조</p>
            </div>
          </>
        )}
      </Background>
    );
  }
}
