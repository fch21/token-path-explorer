import { useRef, useEffect, useMemo, useState, useCallback } from "react";
import ForceGraph2D from "react-force-graph-2d";
import { PromptInput } from "./components/PromptInput";
import { useTreeStore } from "./store/treeStore";
import { probabilityToColor } from "./utils/colors";
import "./App.css";

interface GraphNode {
  id: string;
  word: string;
  probability: number;
  isChosen: boolean;
  isStart: boolean;
  isEnd: boolean;
  pathId: string;
  wordIndex: number;
  x?: number;
  y?: number;
  fx?: number | null;
  branchX?: number;
}

interface GraphLink {
  source: string;
  target: string;
  isMainPath: boolean;
  pathColor: string;
}

const PATH_COLORS = [
  "#38bdf8", "#a78bfa", "#34d399", "#fb923c", "#f472b6", "#facc15",
];

function App() {
  const {
    paths, pathOrder, activePath, isLoading, error, branchAt, setActivePath,
  } = useTreeStore();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graphRef = useRef<any>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const containerRef = useRef<HTMLDivElement>(null);
  const birthTimesRef = useRef<Record<string, number>>({});
  const forcesReady = useRef(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const [sidebarWidth, setSidebarWidth] = useState(320);
  const isDragging = useRef(false);
  const hoveredNodeRef = useRef<GraphNode | null>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const update = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Setup forces — runs on every render until successful
  useEffect(() => {
    if (!graphRef.current || forcesReady.current) return;
    const fg = graphRef.current;
    if (typeof fg.d3Force !== "function") return;

    const setup = async () => {
      // Low charge — fx handles branch separation, charge just spreads alternatives
      fg.d3Force("charge")?.strength((node: GraphNode) =>
        node.isChosen ? -50 : -15
      ).distanceMax(120);

      fg.d3Force("center", null);
      fg.d3Force("link")?.distance((link: GraphLink) =>
        link.isMainPath ? 55 : 25
      ).strength((link: GraphLink) => link.isMainPath ? 0.7 : 0.3);

      const { forceX: d3ForceX, forceY: d3ForceY, forceCollide: d3ForceCollide } = await import("d3-force");

      // X gravity pulls each branch toward its own lane (organic, not rigid)
      fg.d3Force(
        "branchX",
        d3ForceX<GraphNode>()
          .x((node: GraphNode) => node.branchX ?? 0)
          .strength((node: GraphNode) => node.isChosen ? 0.15 : 0.05)
      );

      // Y gravity stretches the chain downward
      fg.d3Force(
        "posY",
        d3ForceY<GraphNode>()
          .y((node: GraphNode) => {
            if (node.isStart) return 0;
            return (node.wordIndex + 1) * 55;
          })
          .strength((node: GraphNode) => node.isChosen ? 0.15 : 0.03)
      );

      // Collision prevents overlap without directional repulsion (no zig-zag)
      fg.d3Force(
        "collide",
        d3ForceCollide<GraphNode>()
          .radius((node: GraphNode) => node.isChosen ? 20 : 10)
          .strength(0.7)
      );

      forcesReady.current = true;
    };

    setup();
  });

  // Auto-scroll sidebar to bottom when new path arrives
  useEffect(() => {
    if (sidebarRef.current && pathOrder.length > 0) {
      setTimeout(() => {
        sidebarRef.current?.scrollTo({
          top: sidebarRef.current.scrollHeight,
          behavior: "smooth",
        });
      }, 100);
    }
  }, [pathOrder.length]);

  // Sidebar drag resize
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const newWidth = Math.max(250, Math.min(600, e.clientX));
      setSidebarWidth(newWidth);
    };
    const handleMouseUp = () => {
      isDragging.current = false;
      document.body.style.cursor = "";
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  // Reset birth times on clear
  useEffect(() => {
    if (pathOrder.length === 0) {
      birthTimesRef.current = {};
      forcesReady.current = false;
    }
  }, [pathOrder.length]);

  // Native canvas click — bypasses library's broken onNodeClick
  useEffect(() => {
    const canvas = containerRef.current?.querySelector("canvas");
    if (!canvas) return;

    const onDown = (e: PointerEvent) => {
      pointerDownPos.current = { x: e.clientX, y: e.clientY };
    };

    const onClick = (e: MouseEvent) => {
      const down = pointerDownPos.current;
      if (down) {
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        if (dx * dx + dy * dy > 25) return; // was a drag (>5px)
      }

      const node = hoveredNodeRef.current;
      if (!node || node.isChosen || node.isStart || node.isEnd) return;
      if (useTreeStore.getState().isLoading) return;
      branchAt(node.pathId, node.wordIndex, node.word);
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("click", onClick);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("click", onClick);
    };
  }, [branchAt, pathOrder.length]);

  // Build graph data via prop — library preserves x/y by matching node id
  const graphData = useMemo(() => {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const nodeIds = new Set<string>();
    const now = Date.now();
    const births = birthTimesRef.current;

    const addNode = (n: GraphNode) => {
      if (nodeIds.has(n.id)) return;
      if (!births[n.id]) births[n.id] = now;
      nodes.push(n);
      nodeIds.add(n.id);
    };

    // Build branch tree and DFS pre-order to get spatial ordering
    const SPACING = 200;
    const children = new Map<string, string[]>(); // parentId → [childIds]
    let rootId: string | null = null;

    pathOrder.forEach((pathId) => {
      const p = paths[pathId];
      if (!p) return;
      if (!p.branchFromPathId) {
        rootId = pathId;
      } else {
        const siblings = children.get(p.branchFromPathId) || [];
        siblings.push(pathId);
        children.set(p.branchFromPathId, siblings);
      }
    });

    // DFS pre-order: visit node, then each child recursively
    const dfsOrder: string[] = [];
    const dfs = (id: string) => {
      dfsOrder.push(id);
      (children.get(id) || []).forEach(dfs);
    };
    if (rootId) dfs(rootId);

    // Assign X based on position in DFS order
    const branchXMap = new Map<string, number>();
    dfsOrder.forEach((id, i) => branchXMap.set(id, i * SPACING));

    pathOrder.forEach((pathId, pathIdx) => {
      const path = paths[pathId];
      if (!path) return;

      const xOffset = branchXMap.get(pathId) ?? 0;
      const color = PATH_COLORS[pathIdx % PATH_COLORS.length];

      addNode({
        id: "START", word: "START", probability: 1,
        isChosen: true, isStart: true, isEnd: false,
        pathId, wordIndex: -1,
        fx: null, branchX: 0,
      });

      let prevChosenId = "START";

      path.words.forEach((pos, i) => {
        const chosenId = `${pathId}:${i}:chosen`;
        const isShared = path.branchFromPathId && i < path.branchAtWordIndex;

        if (isShared) {
          const parentChosenId = `${path.branchFromPathId}:${i}:chosen`;
          if (nodeIds.has(parentChosenId)) prevChosenId = parentChosenId;
          return;
        }

        addNode({
          id: chosenId, word: pos.chosen.word,
          probability: pos.chosen.probability,
          isChosen: true, isStart: false, isEnd: false,
          pathId, wordIndex: i,
          fx: null, x: xOffset, branchX: xOffset,
        });

        links.push({
          source: prevChosenId, target: chosenId,
          isMainPath: true, pathColor: color,
        });

        pos.alternatives.slice(0, 2).forEach((alt, altIdx) => {
          const altId = `${pathId}:${i}:alt${altIdx}`;
          addNode({
            id: altId, word: alt.word,
            probability: alt.probability,
            isChosen: false, isStart: false, isEnd: false,
            pathId, wordIndex: i,
            x: xOffset, branchX: xOffset,
          });
          links.push({
            source: chosenId, target: altId,
            isMainPath: false, pathColor: "#334155",
          });
        });

        prevChosenId = chosenId;
      });
    });

    return { nodes, links };
  }, [paths, pathOrder]);

  const paintNode = useCallback(
    (node: GraphNode, ctx: CanvasRenderingContext2D) => {
      const x = node.x || 0;
      const y = node.y || 0;

      const birth = birthTimesRef.current[node.id] || 0;
      const age = birth > 0 ? Date.now() - birth : 10000;
      const opacity = Math.min(1, age / 600);
      if (opacity < 0.02) return;

      const scale = Math.min(1, age / 400);
      const baseRadius = node.isStart ? 30 : node.isEnd ? 18 : node.isChosen ? 22 : 12;
      const radius = baseRadius * scale;

      let fillColor: string;
      let strokeColor: string;
      let textColor: string;

      if (node.isStart) {
        fillColor = "#166534"; strokeColor = "#22c55e"; textColor = "#ffffff";
      } else if (node.isEnd) {
        fillColor = "#991b1b"; strokeColor = "#ef4444"; textColor = "#ffffff";
      } else if (node.isChosen) {
        const pidx = pathOrder.indexOf(node.pathId);
        const pc = PATH_COLORS[pidx % PATH_COLORS.length];
        fillColor = `${pc}30`; strokeColor = pc; textColor = "#e2e8f0";
      } else {
        fillColor = "#1e293b"; strokeColor = "#475569"; textColor = "#94a3b8";
      }

      ctx.globalAlpha = opacity;

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = node.isChosen ? 2.5 : 1.5;
      ctx.stroke();

      const maxLen = node.isChosen ? 12 : 8;
      const word = node.word.length > maxLen ? node.word.slice(0, maxLen - 1) + "…" : node.word;

      ctx.font = node.isStart || node.isEnd
        ? "bold 12px Inter, system-ui"
        : node.isChosen
        ? "bold 10px 'JetBrains Mono', monospace"
        : "7px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = textColor;
      ctx.fillText(word, x, node.isStart || node.isEnd ? y : node.isChosen ? y - 4 : y - 2);

      if (!node.isStart && !node.isEnd) {
        ctx.font = node.isChosen ? "8px Inter, system-ui" : "6px Inter, system-ui";
        ctx.fillStyle = probabilityToColor(node.probability);
        ctx.fillText(`${(node.probability * 100).toFixed(1)}%`, x, node.isChosen ? y + 8 : y + 5);
      }

      ctx.globalAlpha = 1;
    },
    [pathOrder]
  );

  return (
    <div className="app">
      <div className="sidebar" ref={sidebarRef} style={{ width: sidebarWidth, minWidth: sidebarWidth }}>
        <h1 className="title">Token Path Explorer</h1>
        <p className="subtitle">
          See how LLMs generate text word by word. Each level shows the chosen
          word and 2 alternatives. Click an alternative to explore a different path.
        </p>
        <PromptInput />
        {error && <div className="error">{error}</div>}
        {isLoading && <div className="loading">Generating...</div>}

        {pathOrder.map((pid, idx) => {
          const p = paths[pid];
          if (!p) return null;
          const isActive = pid === activePath;
          const color = PATH_COLORS[idx % PATH_COLORS.length];
          return (
            <div
              key={pid}
              className={`path-box ${isActive ? "active" : ""}`}
              style={{ borderColor: isActive ? color : "#1e293b" }}
              onClick={() => setActivePath(pid)}
            >
              <div className="path-label-header" style={{ color }}>
                {idx === 0 ? "Original" : `Branch ${String.fromCharCode(64 + idx)}`}
              </div>
              <div className="path-full-text">{p.fullText}</div>
            </div>
          );
        })}
      </div>

      <div
        className="resize-handle"
        onMouseDown={() => {
          isDragging.current = true;
          document.body.style.cursor = "col-resize";
        }}
      />
      <div className="graph-container" ref={containerRef}>
        {pathOrder.length === 0 && (
          <div className="tree-empty">
            Type a prompt and click &quot;Explore&quot; to start
          </div>
        )}
        <ForceGraph2D
          ref={graphRef}
          graphData={graphData}
          width={dimensions.width}
          height={dimensions.height}
          nodeId="id"
          nodeCanvasObject={paintNode}
          nodePointerAreaPaint={(node: GraphNode, color, ctx) => {
            const r = node.isChosen ? 22 : 18;  // Bigger hit area for alternatives
            ctx.beginPath();
            ctx.arc(node.x || 0, node.y || 0, r, 0, 2 * Math.PI);
            ctx.fillStyle = color;
            ctx.fill();
          }}
          enableNodeDrag={false}
          onNodeHover={(node: GraphNode | null) => {
            hoveredNodeRef.current = node;
            const el = document.querySelector(".graph-container canvas") as HTMLCanvasElement;
            if (el) el.style.cursor = node && !node.isChosen && !node.isStart ? "pointer" : "";
          }}
          linkColor={(link: GraphLink) =>
            link.isMainPath ? link.pathColor : "#1e293b"
          }
          linkWidth={(link: GraphLink) => (link.isMainPath ? 2 : 0.5)}
          linkDirectionalParticles={(link: GraphLink) =>
            link.isMainPath ? 2 : 0
          }
          linkDirectionalParticleWidth={2}
          linkDirectionalParticleColor={(link: GraphLink) => link.pathColor}
          backgroundColor="#0f172a"
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.4}
        />
      </div>
    </div>
  );
}

export default App;
