import React from 'react';
import { Lang, t } from '../../engine/i18n/text';
import {
  CAPSTONE_MOVE_INFO,
  CapstoneMove,
  FlowRuleNode,
  formatConditionExpr,
} from '../../game/capstone/capstoneEngine';

export interface FlowchartCanvasProps {
  nodes: FlowRuleNode[];
  defaultAction: CapstoneMove;
  lang: Lang;
  selectedNodeId?: string | null;
  activeNodeId?: string | 'default' | null;
  onSelectNode?: (id: string) => void;
  compact?: boolean;
}

function truncateDisplayLabel(text: string, maxUnits = 26): string {
  let units = 0;
  let out = '';
  for (const ch of text) {
    const w = ch.charCodeAt(0) > 0x2e80 ? 2 : 1;
    if (units + w > maxUnits) {
      return `${out}…`;
    }
    units += w;
    out += ch;
  }
  return out;
}

export const FlowchartCanvas: React.FC<FlowchartCanvasProps> = ({
  nodes,
  defaultAction,
  lang,
  selectedNodeId = null,
  activeNodeId = null,
  onSelectNode,
  compact = false,
}) => {
  const stepGap = compact ? 116 : 124;
  const startY = 34;
  const firstRuleY = 112;
  const elseY = firstRuleY + nodes.length * stepGap;
  const endY = elseY + 74;
  const svgW = 620;
  const svgH = endY + 34;

  const diaCx = 176;
  const diaHalfW = 148;
  const diaHalfH = 44;
  const actX = 374;
  const actW = 232;
  const actH = 56;

  const elseActive = activeNodeId === 'default';
  const elseMeta = CAPSTONE_MOVE_INFO[defaultAction];

  return (
    <div className={`flowchart-svg-wrap ${compact ? 'compact' : ''}`}>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="flowchart-svg"
        role="img"
        aria-label={lang === 'zh-Hant' ? '機甲戰術決策流程圖' : 'Mecha tactical decision flowchart'}
      >
        <defs>
          <marker
            id="fc-arrow-muted"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L7,4 L0,7 Z" fill="#7c9bb0" />
          </marker>
          <marker
            id="fc-arrow-cyan"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L7,4 L0,7 Z" fill="#00F0FF" />
          </marker>
          <marker
            id="fc-arrow-lime"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L7,4 L0,7 Z" fill="#B8FF3C" />
          </marker>
          <clipPath id="fc-act-clip">
            <rect x={10} y={0} width={actW - 20} height={actH} rx={8} />
          </clipPath>
        </defs>

        {/* START pill */}
        <g transform={`translate(${diaCx}, ${startY})`}>
          <rect
            x={-144}
            y={-18}
            width={288}
            height={36}
            rx={18}
            fill="rgba(0, 240, 255, 0.14)"
            stroke="#00F0FF"
            strokeWidth={1.6}
          />
          <text
            x={0}
            y={4}
            textAnchor="middle"
            className="fc-mono-text"
            fill="#cffafe"
            fontSize={10.5}
            fontWeight={700}
          >
            START · decideMove(hp, bossHp, en, turn)
          </text>
        </g>

        {/* Arrow from START to first rule (or ELSE) */}
        <line
          x1={diaCx}
          y1={startY + 18}
          x2={diaCx}
          y2={(nodes.length > 0 ? firstRuleY - diaHalfH : elseY - 22) - 4}
          stroke="#7c9bb0"
          strokeWidth={1.6}
          markerEnd="url(#fc-arrow-muted)"
        />

        {/* Decision Diamond Rows */}
        {nodes.map((node, idx) => {
          const cy = firstRuleY + idx * stepGap;
          const nextTop =
            idx + 1 < nodes.length ? firstRuleY + (idx + 1) * stepGap - diaHalfH : elseY - 24;
          const hasSecond = node.combinator !== 'none' && Boolean(node.secondary);
          const primaryText = formatConditionExpr(node.primary);
          const secondaryText =
            hasSecond && node.secondary ? formatConditionExpr(node.secondary) : '';

          const isSelected = selectedNodeId === node.id;
          const isActive = activeNodeId === node.id;
          const moveMeta = CAPSTONE_MOVE_INFO[node.action];

          const diamondStroke = isActive
            ? '#B8FF3C'
            : isSelected
              ? '#00F0FF'
              : 'rgba(124, 155, 176, 0.65)';
          const diamondFill = isActive
            ? 'rgba(184, 255, 60, 0.14)'
            : isSelected
              ? 'rgba(0, 240, 255, 0.12)'
              : '#0b1628';

          const rawNote = node.label.trim() || t(moveMeta.desc, lang);
          const displayNote = truncateDisplayLabel(rawNote, 26);

          return (
            <g key={node.id}>
              {/* Clickable Decision Diamond */}
              <g
                className={onSelectNode ? 'fc-clickable' : undefined}
                onClick={() => onSelectNode?.(node.id)}
              >
                <polygon
                  points={`${diaCx},${cy - diaHalfH} ${diaCx + diaHalfW},${cy} ${diaCx},${cy + diaHalfH} ${diaCx - diaHalfW},${cy}`}
                  fill={diamondFill}
                  stroke={diamondStroke}
                  strokeWidth={isActive || isSelected ? 2.2 : 1.5}
                />
                {hasSecond ? (
                  <>
                    <text
                      x={diaCx}
                      y={cy - 16}
                      textAnchor="middle"
                      className="fc-mono-text"
                      fill="#94b3cc"
                      fontSize={9}
                      fontWeight={700}
                    >
                      {idx === 0 ? `IF #${idx + 1}` : `ELSE IF #${idx + 1}`}
                    </text>
                    <text
                      x={diaCx}
                      y={cy + 1}
                      textAnchor="middle"
                      className="fc-mono-text"
                      fill="#f0f6ff"
                      fontSize={10.5}
                      fontWeight={700}
                    >
                      {primaryText} {node.combinator}
                    </text>
                    <text
                      x={diaCx}
                      y={cy + 16}
                      textAnchor="middle"
                      className="fc-mono-text"
                      fill="#cffafe"
                      fontSize={10.5}
                      fontWeight={700}
                    >
                      {secondaryText}
                    </text>
                  </>
                ) : (
                  <>
                    <text
                      x={diaCx}
                      y={cy - 9}
                      textAnchor="middle"
                      className="fc-mono-text"
                      fill="#94b3cc"
                      fontSize={9.5}
                      fontWeight={700}
                    >
                      {idx === 0 ? `IF #${idx + 1}` : `ELSE IF #${idx + 1}`}
                    </text>
                    <text
                      x={diaCx}
                      y={cy + 10}
                      textAnchor="middle"
                      className="fc-mono-text"
                      fill="#f0f6ff"
                      fontSize={11.5}
                      fontWeight={700}
                    >
                      {primaryText}
                    </text>
                  </>
                )}
              </g>

              {/* YES branch -> Action Block */}
              <line
                x1={diaCx + diaHalfW}
                y1={cy}
                x2={actX - 4}
                y2={cy}
                stroke={isActive ? '#B8FF3C' : moveMeta.color}
                strokeWidth={isActive ? 2.2 : 1.6}
                markerEnd={isActive ? 'url(#fc-arrow-lime)' : 'url(#fc-arrow-cyan)'}
              />
              <text
                x={(diaCx + diaHalfW + actX) / 2}
                y={cy - 7}
                textAnchor="middle"
                className="fc-mono-text"
                fill={isActive ? '#B8FF3C' : '#67e8f9'}
                fontSize={10}
                fontWeight={700}
              >
                {lang === 'zh-Hant' ? '是 YES' : 'YES'}
              </text>

              <g
                transform={`translate(${actX}, ${cy - actH / 2})`}
                className={onSelectNode ? 'fc-clickable' : undefined}
                onClick={() => onSelectNode?.(node.id)}
              >
                <rect
                  x={0}
                  y={0}
                  width={actW}
                  height={actH}
                  rx={10}
                  fill={isActive ? 'rgba(184, 255, 60, 0.16)' : '#091423'}
                  stroke={isActive ? '#B8FF3C' : moveMeta.color}
                  strokeWidth={isActive ? 2.4 : 1.4}
                />
                <g clipPath="url(#fc-act-clip)">
                  <text
                    x={12}
                    y={21}
                    className="fc-mono-text"
                    fill={moveMeta.color}
                    fontSize={12.5}
                    fontWeight={700}
                  >
                    {t(moveMeta.label, lang)}
                  </text>
                  <text x={12} y={41} fill="#cbd8ea" fontSize={11}>
                    {displayNote}
                  </text>
                </g>
              </g>

              {/* NO branch -> downward */}
              <line
                x1={diaCx}
                y1={cy + diaHalfH}
                x2={diaCx}
                y2={nextTop - 4}
                stroke="#7c9bb0"
                strokeWidth={1.6}
                markerEnd="url(#fc-arrow-muted)"
              />
              <text
                x={diaCx + 24}
                y={cy + diaHalfH + 17}
                className="fc-mono-text"
                fill="#94b3cc"
                fontSize={9.5}
                fontWeight={700}
              >
                {lang === 'zh-Hant' ? '否 NO' : 'NO'}
              </text>
            </g>
          );
        })}

        {/* ELSE Default Box */}
        <g transform={`translate(${diaCx}, ${elseY})`}>
          <rect
            x={-114}
            y={-22}
            width={228}
            height={44}
            rx={10}
            fill={elseActive ? 'rgba(184, 255, 60, 0.18)' : '#091423'}
            stroke={elseActive ? '#B8FF3C' : elseMeta.color}
            strokeWidth={elseActive ? 2.4 : 1.5}
          />
          <text
            x={0}
            y={-4}
            textAnchor="middle"
            className="fc-mono-text"
            fill="#94b3cc"
            fontSize={9.5}
            fontWeight={700}
          >
            {lang === 'zh-Hant' ? '否則（預設動作）ELSE' : 'ELSE (DEFAULT)'}
          </text>
          <text
            x={0}
            y={13}
            textAnchor="middle"
            className="fc-mono-text"
            fill={elseMeta.color}
            fontSize={12}
            fontWeight={700}
          >
            {t(elseMeta.label, lang)}
          </text>
        </g>

        <line
          x1={diaCx}
          y1={elseY + 22}
          x2={diaCx}
          y2={endY - 22}
          stroke="#7c9bb0"
          strokeWidth={1.6}
          markerEnd="url(#fc-arrow-muted)"
        />

        {/* END Pill */}
        <g transform={`translate(${diaCx}, ${endY})`}>
          <rect
            x={-78}
            y={-17}
            width={156}
            height={34}
            rx={17}
            fill="rgba(184, 255, 60, 0.12)"
            stroke="#B8FF3C"
            strokeWidth={1.5}
          />
          <text
            x={0}
            y={5}
            textAnchor="middle"
            className="fc-mono-text"
            fill="#d9f99d"
            fontSize={11.5}
            fontWeight={700}
          >
            END · return move
          </text>
        </g>
      </svg>
    </div>
  );
};
