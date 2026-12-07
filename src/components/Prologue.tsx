import React from 'react';
import { Background, Button } from './Common';
import DialogueBox from './DialogueBox';
import BookToc from './BookToc';

const library = [
  { speaker: '나', text: '「오늘 읽을 책은 『한국고전모음』… 일단 목차부터 볼까.」', portrait: 'student-portrait' },
  { speaker: '나', text: '「관동별곡, 누항사, 춘향전, 심청전……」', portrait: 'student-portrait' },
  { speaker: '나', text: '「…잠깐. 이걸 오늘 다 읽어야 한다고?」', portrait: 'student-portrait' },
  { speaker: '나', text: '「딱 오 분만. 잠깐만 눈 좀 붙이고 읽어야겠다.」', portrait: 'student-portrait' },
];
const lines = [
  { speaker: '나', text: '「어라…? 분명 도서관에서 책을 펴 놓고 졸았는데. 여긴… 책 속인가?」', portrait: 'explorer' },
  { speaker: '심봉사', text: '나그네여… 혹시 내 말이 들리는가?', portrait: 'father' },
  { speaker: '심봉사', text: '내 딸 청이가 나를 위해 인당수에 몸을 던졌네.', portrait: 'father' },
  { speaker: '심봉사', text: '그 아이를 다시 만날 수만 있다면… 무엇이든 할 텐데.', portrait: 'father' },
  { speaker: '나', text: '「심봉사…? 그럼 여긴 책의 마지막 장, 심청전 속이잖아.」', portrait: 'explorer' },
  { speaker: '심봉사', text: '청이를 다시 지상으로 데려오려면, 세 이야기 속에 흩어진 연꽃 조각을 모아야 한다네.', portrait: 'father' },
  { speaker: '심봉사', text: '그 조각에는 희망과 의지, 그리고 사랑이 깃들어 있지. 셋이 모두 모이면 용궁으로 가는 길이 열릴 걸세.', portrait: 'father' },
  { speaker: '나', text: '「세 이야기라면… 아까 목차에서 본 관동별곡, 누항사, 춘향전?」', portrait: 'explorer' },
  { speaker: '심봉사', text: '부디… 우리 청이를 찾아 주게.', portrait: 'father' },
  { speaker: '나', text: '걱정하지 마세요. 제가 꼭 찾아올게요.', portrait: 'explorer' },
];

type Phase = 'library' | 'sleep' | 'dream';

export default class Prologue extends React.Component<{ onDone: () => void }, { phase: Phase; line: number }> {
  state: { phase: Phase; line: number } = { phase: 'library', line: 0 };
  timer?: number;
  componentWillUnmount() { window.clearTimeout(this.timer); }
  sleep = () => {
    this.setState({ phase: 'sleep' });
    this.timer = window.setTimeout(() => this.setState({ phase: 'dream', line: 0 }), 2300);
  };
  render() {
    const { phase, line } = this.state;
    const background = phase === 'dream' ? (line === 0 ? 'dream-alone' : 'dream-father') : phase === 'sleep' || line === 3 ? 'library-sleep' : 'library-awake';
    return (
      <Background name={background} className={'prologue ' + phase}>
        <div className="scene-label">{phase === 'dream' ? '서장 · 책 속의 부탁' : '서장 · 도서관'}</div>
        <div className="skip"><Button sub onClick={this.props.onDone}>건너뛰기</Button></div>
        {phase === 'library' && line < 3 && <BookToc className="prologue-toc" revealed={line === 0 ? 0 : 4} />}
        {phase === 'dream' && <DialogueBox key="dream" lines={lines} onLine={(i) => this.setState({ line: i })} onDone={this.props.onDone} />}
        {phase === 'library' && <DialogueBox key="library" lines={library} onLine={(i) => this.setState({ line: i })} onDone={this.sleep} />}
        {phase === 'sleep' && (
          <>
            <div className="page-flip" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className="eyelid top sleep-close" />
            <div className="eyelid bottom sleep-close" />
          </>
        )}
      </Background>
    );
  }
}
