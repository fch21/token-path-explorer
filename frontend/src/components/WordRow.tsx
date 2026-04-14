import type { WordPosition } from "../types";
import { probabilityToColor } from "../utils/colors";

interface WordRowProps {
  position: WordPosition;
  index: number;
  pathId: string;
  isActive: boolean;
  isBranchPoint: boolean;
  isLoading: boolean;
  onBranch: (pathId: string, wordIndex: number, altWord: string) => void;
}

export function WordRow({
  position,
  index,
  pathId,
  isActive,
  isBranchPoint,
  isLoading,
  onBranch,
}: WordRowProps) {
  const { chosen, alternatives } = position;
  const chosenColor = probabilityToColor(chosen.probability);

  return (
    <div className={`word-row ${isActive ? "active" : ""} ${isBranchPoint ? "branch-point" : ""}`}>
      <div className="word-index">{index + 1}</div>

      <div className="word-chosen" style={{ borderColor: chosenColor }}>
        <span className="word-text">{chosen.word}</span>
        <span className="word-prob" style={{ color: chosenColor }}>
          {(chosen.probability * 100).toFixed(1)}%
        </span>
      </div>

      <div className="word-alternatives">
        {alternatives.map((alt) => (
          <button
            key={alt.word}
            className="word-alt"
            disabled={isLoading}
            onClick={() => onBranch(pathId, index, alt.word)}
            style={{ borderColor: probabilityToColor(alt.probability) }}
          >
            <span className="word-text">{alt.word}</span>
            <span
              className="word-prob"
              style={{ color: probabilityToColor(alt.probability) }}
            >
              {(alt.probability * 100).toFixed(1)}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
