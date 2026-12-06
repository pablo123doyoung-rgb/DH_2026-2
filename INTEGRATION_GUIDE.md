# 팀원별 미니게임 통합 가이드

## 핵심 원칙

마스터 프로젝트는 시작, 지도, 저장, 해금, 보상, 용궁, 엔딩을 담당합니다. 각 팀원은 자기 지역 폴더 안에서만 게임을 제작하고 성공·종료 신호만 전달하면 됩니다. 플레이어는 동일한 탐험가입니다. 작품 등장인물과 동일시하지 않습니다.

| 팀원 지역 | 작업 폴더 | 자동 지급 보상 |
|---|---|---|
| 강원 | `src/games/gangwon/` | 왼쪽 꽃잎 |
| 전라 | `src/games/jeolla/` | 중앙 꽃잎 |
| 경상 | `src/games/gyeongsang/` | 오른쪽 꽃잎 |

## 1. 공통 계약

`src/types/game.ts`에 정의되어 있습니다. 아래 타입과 이름을 변경하지 마세요.

```tsx
export interface GameResult {
  score?: number;
  stars?: 1 | 2 | 3;
}
export interface GameProps {
  onComplete: (result?: GameResult) => void;
  onExit: () => void;
}
```

자신의 폴더 `index.tsx`에서 이 타입을 사용하는 React 컴포넌트를 `default export` 합니다. 선택적으로 `stageInfo`를 내보내면 마스터 지도와 게임 소개 화면에 반영됩니다. 생략해도 기본 안내가 표시됩니다.

```tsx
import React, { useState } from 'react';
import type { GameProps } from '../../types/game';
import { asset } from '../../assets';
import './my-game.css';

export const stageInfo = {
  work: '작품명',
  title: '미니게임 제목',
  description: '게임 목표를 한두 문장으로 설명',
  controls: '방향키 이동, Space 점프',
};

export default function RegionalGame({onComplete, onExit}: GameProps) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="my-region-game">
      <img src={asset('characters/explorer-idle.svg')} alt="탐험가" />
      {failed ? <button onClick={() => setFailed(false)}>재도전</button> : <>
        {/* 이 위치에 실제 게임을 구현하세요. */}
        <button onClick={() => onComplete({score: 100, stars: 3})}>예시 성공</button>
        <button onClick={() => setFailed(true)}>예시 실패</button>
      </>}
      <button onClick={onExit}>지도로 돌아가기</button>
    </div>
  );
}
```

위 코드는 **인터페이스 설명용**입니다. 최종 게임에는 예시 성공/실패 버튼을 넣지 말고 실제 클리어 조건, 실패 조건에 연결하세요. 성공에 점수가 없다면 `onComplete()`만 호출합니다. 실패는 절대 `onComplete`를 호출하지 않습니다. 중도 종료는 `onExit()`를 호출합니다. 마스터가 보상 지급을 한 번만 처리하지만, 개별 게임에서도 성공 콜백을 한 번만 호출하도록 작성하세요.

## 2. 화면과 에셋

- 전체 화면은 16:9이며 상단 공통 헤더와 하단 인벤토리 사이의 `.stage-play`가 할당된 플레이 영역입니다. 실제 게임은 그 영역을 100% 채우도록 제작하세요. 전역 body, html, #root의 스타일을 수정하지 마세요.
- CSS는 `.gangwon-game`, `.jeolla-game`, `.gyeongsang-game` 등 지역 고유 클래스 아래로 범위를 제한합니다. CSS 파일과 개별 게임 에셋은 지역 폴더 안에 포함합니다.
- 게임 내부 캔버스는 부모 크기에 맞추고, 좌표 계산은 `getBoundingClientRect()` 기준으로 화면 크기가 바뀌어도 작동하도록 하세요. Canvas의 내부 해상도와 CSS 표시 크기가 다른 경우 좌표 변환을 적용합니다.
- 공통 캐릭터는 `public/assets/characters/`에 있습니다. `asset('characters/explorer.svg')`, `explorer-idle.svg`, `explorer-walk-a.svg`, `explorer-walk-b.svg`, `explorer-portrait.svg`를 사용합니다. 이동 프레임은 A/B를 교대로 표시합니다. 미니게임에서 같은 모자, 청록빛 의상, 갈색 가방 등의 탐험가 디자인을 유지하세요.
- 각 지역 전용 이미지/음원은 `src/games/지역/assets/`에 두고 Vite import를 사용합니다. 예: `import scene from './assets/scene.svg'; <img src={scene} />`. 외부 링크, 절대 경로, 유료 API는 사용하지 않습니다. 필요한 경우 `vite/client` 타입 참조가 이미 프로젝트에 포함됩니다.
- 효과음은 사용자 조작 이후 시작하도록 합니다. 공통 음량 설정은 `src/state/audio.ts`의 `sound.config`를 참고할 수 있습니다. 개별 오디오를 만들 경우 음소거·음량을 반영하고 종료 시 재생을 중단하세요.
- 모든 `setInterval`, `setTimeout`, `requestAnimationFrame`, `addEventListener`, 오디오 노드 등은 컴포넌트 unmount 시 정리합니다. `useEffect` cleanup을 권장합니다.

## 3. 개인 개발·테스트 순서

1. 마스터 ZIP을 각자 압축 해제하고 Node.js 설치 후 `npm install`, `npm run dev`를 실행합니다.
2. 자기 폴더의 `index.tsx`와 필요한 추가 파일만 수정합니다. 강원 외에는 임시 게임을 순서대로 테스트 클리어해 자기 지역으로 입장합니다.
3. 성공 → 보상 화면 → 지도 복귀, 실패 → 재도전, 종료 → 보상 없이 지도 복귀를 각각 확인합니다.
4. 동일 지역 재플레이 시 조각 중복 지급이 없는지 확인합니다. 키보드 조작, 작은 창 크기, 음소거, 탭 복귀 등을 테스트합니다.
5. `npm run build`로 타입 및 빌드를 확인합니다. 성공하면 자기 지역 폴더만 ZIP으로 팀장에게 전달합니다. 추가 설치 패키지가 있다면 정확한 패키지명·버전도 전달합니다.

## 4. 팀장 통합 절차

1. 원본 마스터 프로젝트를 백업합니다.
2. 전달받은 지역 폴더 전체를 해당 위치에 교체합니다. 예: `src/games/gangwon/` 폴더 삭제 후 팀원 강원 폴더를 동일 경로에 복사합니다. `index.tsx` 위치를 확인하세요. `gangwon/gangwon/index.tsx`처럼 중첩되지 않도록 합니다.
3. 전라·경상도 같은 방식으로 교체합니다. `src/App.tsx`의 지역 import는 변경할 필요가 없습니다.
4. 필요 패키지 설치 후 `npm run dev`로 전체 여정을 검증합니다. 임시 테스트 성공 버튼이 각 실제 게임에서 사라졌는지 확인합니다.
5. `npm run build` → `npm run preview`로 최종 배포를 점검합니다. `dist/`를 배포합니다. 기존 `PLAY.html`은 마스터 버전 스냅샷이므로 팀원 폴더를 교체해도 자동 갱신되지 않습니다.

## 5. 팀원이 수정하면 안 되는 파일

`src/App.tsx`, `src/state/`, `src/types/game.ts`, `src/components/`, `src/styles/game.css`, `src/games/dragon-palace/`, 다른 팀원의 지역 폴더, `public/assets/`의 공통 에셋. 전체 진행 기록을 직접 변경하거나 강제로 다음 지역을 해금하지 않습니다. 전체 스토리나 보상 방식은 팀장과 협의합니다.

패키지 추가, 공통 UI 수정이 필요하면 팀장에게 먼저 알려 주세요. 개별 게임의 권장 플레이 시간은 약 2분 안팎이며, 실제 통합 뒤 전체 10분 내외로 조정합니다.
