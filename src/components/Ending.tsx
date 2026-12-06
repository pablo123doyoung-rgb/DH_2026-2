import React from 'react';
import { Background } from './Common';
import DialogueBox from './DialogueBox';
import { BOOK, CHAPTERS, WORKS } from '../state/progress';

const reunion = [
  { speaker: '심봉사', text: '청이냐… 정말 내 딸 청이냐?', portrait: 'father' },
  { speaker: '심청', text: '아버지!', portrait: 'simcheong' },
];
const thanks = [
  { speaker: '심봉사', text: '정말 고맙네…! 자네가 책장을 끝까지 넘겨 준 덕분에 다시 우리 청이를 볼 수 있게 되었네.', portrait: 'father-open' },
];
const wake = [
  { speaker: '나', text: '「헉…! 여긴 도서관…? 꿈이었나?」', portrait: 'student-portrait' },
  { speaker: '나', text: '「…뭐야. 관동별곡부터 심청전까지, 나 이 책 다 읽은 기분인데?」', portrait: 'student-portrait' },
  { speaker: '나', text: '「…그래도 과제는 과제지. 이번엔 진짜로 펼쳐 볼까.」', portrait: 'student-portrait' },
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
    const background = reality ? (phase === 'library-sleep' ? 'library-sleep' : 'library-wake') : phase === 'eyes-closed' || phase === 'eyes-open' ? phase : 'reunion';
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
        {phase === 'wake' && <DialogueBox key="reality" lines={wake} onDone={this.finish} />}
        {phase === 'last' && (
          <>
            <div className="book-close" aria-hidden="true" />
            <div className="ending-quote library-end">
              <div className="kicker">여정 완료</div>
              <h2>책을 덮다</h2>
              <p>『{BOOK}』 · {CHAPTERS.map((c) => WORKS[c]).join(' · ')}</p>
            </div>
          </>
        )}
      </Background>
    );
  }
}
