import { useTreeStore } from "../store/treeStore";

export function PathDisplay() {
  const { paths, activePath } = useTreeStore();

  if (!activePath) return null;
  const path = paths[activePath];
  if (!path) return null;

  return (
    <div className="path-display">
      <span className="path-label">Active path</span>
      <div className="path-text">{path.fullText}</div>
    </div>
  );
}
