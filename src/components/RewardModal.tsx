import React from 'react';
import { GameResult, Progress, Region } from '../types/game';
import { ALL_PIECES_LINES, CLEAR_LINES, NAMES, ORDER, PIECES, PIECE_MEANING, VALUES, chapterLabel } from '../state/progress';
import { asset } from '../assets';
import { sound } from '../state/audio';
import { Background, Button } from './Common';
import DialogueBox from './DialogueBox';
import Inventory from './Inventory';

type Phase = 'found' | 'resonate' | 'ready';

const REWARD_ART: Record<Region, string> = {
  gangwon: 'gangwon-moon',
  gyeongsang: 'gyeongsang-intro',
  jeolla: 'jeolla-intro',
};

interface Props { p: Progress; r: Region; result: GameResult; isNew: boolean; onDone: () => void }

export default function RewardModal({ p, r, result, isNew, onDone }: Props) {
  const all = p.pieces.length === 3;
  const [phase, setPhase] = React.useState<Phase>(isNew ? 'found' : 'ready');
  const next = ORDER[ORDER.indexOf(r) + 1] || 'dragon-palace';
  const afterClear = () => {
    if (all) { sound.effect('bloom'); setPhase('resonate'); } else setPhase('ready');
  };
  const resonating = phase === 'resonate' || (phase === 'ready' && all && isNew);
  const scene = resonating ? 'resonance' : REWARD_ART[r];

  return (
    <Background name={scene} className={'reward-scene ' + r + (resonating ? ' resonating' : '')}>
      <div className="reward-panel">
        <div className="kicker">{chapterLabel(r)} · {NAMES[r]}</div>
        <div className="reward-art">
          <div className="halo" />
          <img src={asset('lotus-pieces/' + r + '.png')} alt={PIECES[r]} />
        </div>
        <h2>{isNew ? PIECES[r] + ' 획득' : '이미 찾은 ' + PIECES[r]}</h2>
        <p className="reward-meaning">{PIECE_MEANING[r]}</p>
        <div className="reward-count" aria-label={`연꽃 조각 ${p.pieces.length}개 중 3개`}>
          <b>{p.pieces.length}</b> / 3
        </div>
        {(result.stars || result.score !== undefined) && (
          <p className="reward-record">
            {result.stars ? '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) : ''}
            {result.score !== undefined ? ' 점수 ' + result.score.toLocaleString() : ''}
          </p>
        )}
        <Inventory pieces={p.pieces} newPiece={isNew ? r : undefined} />
        {phase === 'ready' && (
          <>
            <p className="unlock-text">
              {!isNew ? '기록은 가장 좋은 결과로 남습니다.' : all ? '용궁으로 가는 물길이 열렸습니다' : `다음 장 · ${chapterLabel(next)} (${NAMES[next]})`}
            </p>
            <Button onClick={onDone}>{isNew ? (all ? '용궁으로 향하기' : '다음 이야기로') : '지도로 돌아가기'}</Button>
          </>
        )}
      </div>
      {resonating && (
        <div className="resonance" aria-hidden="true">
          {ORDER.map((x) => <span key={x} className={'res-word ' + x}>{VALUES[x]}</span>)}
          <div className="sea-gate" />
        </div>
      )}
      {phase === 'found' && <DialogueBox key="clear" lines={CLEAR_LINES[r]} onDone={afterClear} />}
      {phase === 'resonate' && <DialogueBox key="all" lines={ALL_PIECES_LINES} onDone={() => setPhase('ready')} />}
    </Background>
  );
}
