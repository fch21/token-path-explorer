import type { PathBranch } from "../types";
import { WordRow } from "./WordRow";

interface PathViewProps {
  path: PathBranch;
  isActive: boolean;
  pathIndex: number;
  pathColor: string;
  isLoading: boolean;
  branchPoints: Set<number>;
  onBranch: (pathId: string, wordIndex: number, altWord: string) => void;
  onActivate: (pathId: string) => void;
}

const PATH_LABELS = ["Original", "Branch A", "Branch B", "Branch C", "Branch D", "Branch E"];

export function PathView({
  path,
  isActive,
  pathIndex,
  pathColor,
  isLoading,
  branchPoints,
  onBranch,
  onActivate,
}: PathViewProps) {
  return (
    <div
      className={`path-view ${isActive ? "active" : ""}`}
      style={{ borderColor: isActive ? pathColor : "#1e293b" }}
      onClick={() => onActivate(path.id)}
    >
      <div className="path-header" style={{ color: pathColor }}>
        <span className="path-label">{PATH_LABELS[pathIndex] || `Branch ${pathIndex}`}</span>
        <span className="path-full-text">{path.fullText}</span>
      </div>

      <div className="word-rows">
        {path.words.map((pos, i) => (
          <WordRow
            key={`${path.id}-${i}`}
            position={pos}
            index={i}
            pathId={path.id}
            isActive={isActive}
            isBranchPoint={branchPoints.has(i)}
            isLoading={isLoading}
            onBranch={onBranch}
          />
        ))}
      </div>
    </div>
  );
}
