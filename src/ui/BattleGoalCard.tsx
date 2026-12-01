import React, { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { sound } from '../engine/audio/synth';
import { BiText, Lang, t } from '../engine/i18n/text';

export interface BattleGoalExample {
  call: string;
  chain: BiText | string;
  answer: string;
}

export interface BattleGoalCardProps {
  lang: Lang;
  title: BiText;
  examples: BattleGoalExample[];
  hintCode: string;
}

export const BattleGoalCard: React.FC<BattleGoalCardProps> = ({
  lang,
  title,
  examples,
  hintCode,
}) => {
  const [showHint, setShowHint] = useState(false);

  return (
    <div className="ch05-example-strip battle-goal-card" aria-label="Mission goal and examples">
      <div className="ch05-example-head">
        <span className="mono ch05-example-title">{t(title, lang)}</span>
        <button
          type="button"
          className={`ch05-hint-btn ${showHint ? 'active' : ''}`}
          onClick={() => {
            sound.click();
            setShowHint((v) => !v);
          }}
          aria-expanded={showHint}
        >
          <Lightbulb size={13} />
          <span>{lang === 'zh-Hant' ? '提示' : 'Hint'}</span>
        </button>
      </div>

      <div className="ch05-example-rows mono">
        {examples.map((ex, i) => (
          <div key={`${ex.call}-${i}`} className="ch05-ex-row">
            <span className="ch05-ex-call">{ex.call}</span>
            <span className="ch05-ex-chain">
              {typeof ex.chain === 'string' ? ex.chain : t(ex.chain, lang)}
            </span>
            <span className="ch05-ex-ans">{ex.answer}</span>
          </div>
        ))}
      </div>

      {showHint && <pre className="ch05-hint-drawer mono">{hintCode}</pre>}
    </div>
  );
};
