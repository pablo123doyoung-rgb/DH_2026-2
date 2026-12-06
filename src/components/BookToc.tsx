import React from 'react';
import type { Progress } from '../types/game';
import { BOOK, CHAPTERS, NAMES, WORKS, chapterNo, nextChapter, type Chapter } from '../state/progress';

type Status = 'done' | 'next' | 'locked' | 'shown' | 'hidden';
const STATE_LABEL: Partial<Record<Status, string>> = { done: '완료', next: '다음', locked: '잠김' };

export default function BookToc({ p, revealed, className = '' }: { p?: Progress; revealed?: number; className?: string }) {
  const next = p ? nextChapter(p) : undefined;
  const status = (c: Chapter, i: number): Status => {
    if (!p) return revealed === undefined || i < revealed ? 'shown' : 'hidden';
    if (c === 'dragon-palace' ? p.finished : !!p.records[c]) return 'done';
    return c === next ? 'next' : 'locked';
  };
  return (
    <div className={'book-toc ' + className} aria-label={`『${BOOK}』 목차`}>
      <div className="toc-head"><span>목차</span><b>{BOOK}</b></div>
      <ol>
        {CHAPTERS.map((c, i) => {
          const s = status(c, i);
          return (
            <li key={c} className={'toc-' + s} style={{ animationDelay: i * 0.28 + 's' }}>
              <span className="toc-no">제{chapterNo(c)}장</span>
              <span className="toc-work">{WORKS[c]}</span>
              <span className="toc-leader" aria-hidden="true" />
              <span className="toc-place">{NAMES[c]}</span>
              {STATE_LABEL[s] && <span className="toc-state">{STATE_LABEL[s]}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
