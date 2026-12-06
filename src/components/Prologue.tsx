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
  { speaker: '나', text: '「심봉사…? 그럼 여긴 마지막 장, 심청전 속이잖아.」 어르신, 제가 청이를 꼭 찾아오겠습니다.', portrait: 'explorer' },
  { speaker: '심봉사', text: '자네가 펼친 그 책을 첫 장부터 차례로 걸어가게. 관동의 바다, 누항의 초가, 남원의 광한루를 지날 때마다 연꽃 조각이 하나씩 피어날 걸세.', portrait: 'father' },
  { speaker: '심봉사', text: '세 조각을 모두 품고 마지막 장 용궁에 이르면, 청이가 돌아올 길도 다시 열릴 걸세.', portrait: 'father' },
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
