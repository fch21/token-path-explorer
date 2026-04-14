import type { Node, Edge } from "@xyflow/react";

const NODE_SPACING_X = 100;
const PATH_SPACING_Y = 120;

/**
 * Lay out paths as horizontal rows:
 * - First path at y=0, tokens left to right
 * - Each branch starts a new row below, offset to align with the branch point
 */
export function getHorizontalLayout(
  nodes: Node[],
  edges: Edge[],
  pathOrder: string[],
  _pathBranchInfo: Map<string, { parentPathId: string | null; branchTokenIndex: number }>
): { nodes: Node[]; edges: Edge[] } {
  if (nodes.length === 0) return { nodes, edges };

  const posMap = new Map<string, { x: number; y: number }>();
  const pathRow = new Map<string, number>();

  pathOrder.forEach((pathId, rowIdx) => {
    pathRow.set(pathId, rowIdx);

    nodes.forEach((node) => {
      const nodePathId = node.data.pathId as string;
      const tokenIndex = node.data.tokenIndex as number;
      if (nodePathId !== pathId) return;

      posMap.set(node.id, {
        x: tokenIndex * NODE_SPACING_X,
        y: rowIdx * PATH_SPACING_Y,
      });
    });
  });

  const layoutedNodes = nodes.map((node) => {
    const pos = posMap.get(node.id) || { x: 0, y: 0 };
    return { ...node, position: pos };
  });

  return { nodes: layoutedNodes, edges };
}
