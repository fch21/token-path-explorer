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
  fx?: number;
  fy?: number;
  branchY?: number;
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
  const loadingNodeRef = useRef<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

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
      // Low charge — fy handles branch separation, charge just spreads alternatives
      fg.d3Force("charge")?.strength((node: GraphNode) =>
        node.isChosen ? -50 : -15
      ).distanceMax(120);

      fg.d3Force("center", null);
      fg.d3Force("link")?.distance((link: GraphLink) =>
        link.isMainPath ? 100 : 35
      ).strength((link: GraphLink) => link.isMainPath ? 0.7 : 0.3);

      const { forceX: d3ForceX, forceY: d3ForceY, forceCollide: d3ForceCollide } = await import("d3-force");

      // X gravity stretches the chain to the right (word sequence)
      fg.d3Force(
        "posX",
        d3ForceX<GraphNode>()
          .x((node: GraphNode) => {
            if (node.isStart) return 0;
            return (node.wordIndex + 1) * 100;
          })
          .strength((node: GraphNode) => node.isChosen ? 0.35 : 0.03)
      );

      // Y gravity pulls each branch toward its own lane
      fg.d3Force(
        "branchY",
        d3ForceY<GraphNode>()
          .y((node: GraphNode) => node.branchY ?? 0)
          .strength((node: GraphNode) => node.isChosen ? 0.45 : 0.05)
      );

      // Collision prevents overlap without directional repulsion (no zig-zag)
      fg.d3Force(
        "collide",
        d3ForceCollide<GraphNode>()
          .radius((node: GraphNode) => node.isChosen ? 30 : 16)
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

  // Clear loading node when loading finishes
  useEffect(() => {
    if (!isLoading) loadingNodeRef.current = null;
  }, [isLoading]);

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
      loadingNodeRef.current = node.id;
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
    const SPACING = 250;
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

    // Stable alternating layout: side assigned by creation-order index (never flips).
    // Even index → primary direction, odd → opposite.
    // Within each side, newest children are closest to parent.
    const layoutRight = (id: string): string[] => {
      const kids = children.get(id) || [];
      const rightKids: string[] = [];
      const leftKids: string[] = [];
      kids.forEach((kid, i) => {
        if (i % 2 === 0) rightKids.push(kid);
        else leftKids.push(kid);
      });
      // Right: reverse so newest is first (closest to parent)
      const rightOrder = [...rightKids].reverse().flatMap((kid) => layoutRight(kid));
      // Left: creation order so newest is last (closest to parent before it)
      const leftOrder = leftKids.flatMap((kid) => layoutLeft(kid));
      return [...leftOrder, id, ...rightOrder];
    };

    const layoutLeft = (id: string): string[] => {
      const kids = children.get(id) || [];
      const leftKids: string[] = [];
      const rightKids: string[] = [];
      kids.forEach((kid, i) => {
        if (i % 2 === 0) leftKids.push(kid);
        else rightKids.push(kid);
      });
      // Left: creation order so newest is last (closest to parent at right end)
      const leftOrder = leftKids.flatMap((kid) => layoutLeft(kid));
      // Right: reverse so newest is first (closest to parent)
      const rightOrder = [...rightKids].reverse().flatMap((kid) => layoutRight(kid));
      return [...leftOrder, id, ...rightOrder];
    };

    const spatialOrder = rootId ? layoutRight(rootId) : [];

    const branchYMap = new Map<string, number>();
    spatialOrder.forEach((id, i) => branchYMap.set(id, i * SPACING));

    const rootBranchY = branchYMap.get(rootId || "") ?? 0;

    pathOrder.forEach((pathId, pathIdx) => {
      const path = paths[pathId];
      if (!path) return;

      const yOffset = branchYMap.get(pathId) ?? 0;
      const color = PATH_COLORS[pathIdx % PATH_COLORS.length];

      addNode({
        id: "START", word: "START", probability: 1,
        isChosen: true, isStart: true, isEnd: false,
        pathId, wordIndex: -1,
        fx: 0, branchY: rootBranchY,
      });

      let prevChosenId = "START";

      path.words.forEach((pos, i) => {
        const chosenId = `${pathId}:${i}:chosen`;
        const isShared = path.branchFromPathId && i < path.branchAtWordIndex;

        if (isShared) {
          let ancestorId: string | null = path.branchFromPathId;
          while (ancestorId) {
            const ancestorChosenId = `${ancestorId}:${i}:chosen`;
            if (nodeIds.has(ancestorChosenId)) {
              prevChosenId = ancestorChosenId;
              break;
            }
            ancestorId = paths[ancestorId]?.branchFromPathId || null;
          }
          return;
        }

        addNode({
          id: chosenId, word: pos.chosen.word,
          probability: pos.chosen.probability,
          isChosen: true, isStart: false, isEnd: false,
          pathId, wordIndex: i,
          branchY: yOffset,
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
            y: yOffset, branchY: yOffset,
          });
          links.push({
            source: chosenId, target: altId,
            isMainPath: false, pathColor: "#333333",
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
      const isDark = theme === "dark";

      const birth = birthTimesRef.current[node.id] || 0;
      const age = birth > 0 ? Date.now() - birth : 10000;
      const opacity = Math.min(1, age / 600);
      if (opacity < 0.02) return;

      const scale = Math.min(1, age / 400);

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
        fillColor = `${pc}55`; strokeColor = pc; textColor = "#ffffff";
      } else {
        fillColor = isDark ? "#2a2a2a66" : "#d0d0d077";
        strokeColor = isDark ? "#555555" : "#aaaaaa";
        textColor = isDark ? "#cccccc" : "#333333";
      }

      ctx.globalAlpha = opacity;

      // Fixed radius per node type
      const baseRadius = node.isStart ? 36 : node.isChosen ? 32 : 22;
      const radius = baseRadius * scale;
      const fontSize = node.isStart || node.isEnd ? 13 : node.isChosen ? 12 : 10;
      const probFontSize = node.isChosen ? 11 : 9;
      const maxTextWidth = radius * 1.6;

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = node.isChosen ? 2.5 : 1.5;
      ctx.stroke();

      // Word text — break into two lines or truncate
      const fontStr = node.isStart || node.isEnd
        ? `bold ${fontSize}px Inter, system-ui`
        : `bold ${fontSize}px 'JetBrains Mono', monospace`;
      ctx.font = fontStr;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = textColor;

      const word = node.word;
      const probText = !node.isStart && !node.isEnd ? `${(node.probability * 100).toFixed(1)}%` : "";
      const lineHeight = fontSize + 2;
      const wordY = probText ? y - (radius * 0.22) : y;

      if (ctx.measureText(word).width <= maxTextWidth) {
        ctx.fillText(word, x, wordY);
      } else {
        const mid = Math.ceil(word.length / 2);
        let splitIdx = word.lastIndexOf("-", mid + 2);
        if (splitIdx < 2) splitIdx = word.lastIndexOf(" ", mid + 2);
        if (splitIdx < 2) splitIdx = mid;
        let line1 = word.slice(0, splitIdx);
        let line2 = word.slice(splitIdx);

        const truncate = (text: string) => {
          while (text.length > 1 && ctx.measureText(text + "…").width > maxTextWidth) {
            text = text.slice(0, -1);
          }
          return ctx.measureText(text).width > maxTextWidth ? text.slice(0, -1) + "…" : text;
        };
        line1 = truncate(line1);
        line2 = truncate(line2);

        ctx.fillText(line1, x, wordY - lineHeight / 2);
        ctx.fillText(line2, x, wordY + lineHeight / 2);
      }

      // Probability text — larger, with more spacing
      if (probText) {
        ctx.font = `bold ${probFontSize}px Inter, system-ui`;
        ctx.fillStyle = probabilityToColor(node.probability);
        ctx.fillText(probText, x, y + (radius * 0.35));
      }

      // Loading spinner on clicked alternative
      if (loadingNodeRef.current === node.id) {
        const angle = (Date.now() / 300) % (2 * Math.PI);
        ctx.beginPath();
        ctx.arc(x, y, radius + 4, angle, angle + Math.PI * 1.2);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    },
    [pathOrder, theme]
  );

  return (
    <div className={`app ${theme}`}>
      <div className="sidebar" ref={sidebarRef} style={{ width: sidebarWidth, minWidth: sidebarWidth }}>
        <div className="header-row">
          <h1 className="title">Token Path Explorer</h1>
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? "\u2600" : "\u263E"}
          </button>
        </div>
        <p className="subtitle">
          See how LLMs generate text word by word. Each level shows the chosen
          word and 2 alternatives. Click an alternative to explore a different path.
        </p>
        <span className="model-badge">Powered by GPT-5.4 Nano</span>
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
              style={{ borderColor: isActive ? color : undefined }}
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
            const r = node.isChosen ? 32 : 22;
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
            link.isMainPath ? link.pathColor : (theme === "dark" ? "#333333" : "#cccccc")
          }
          linkWidth={(link: GraphLink) => (link.isMainPath ? 2 : 0.5)}
          linkDirectionalParticles={(link: GraphLink) =>
            link.isMainPath ? 2 : 0
          }
          linkDirectionalParticleWidth={2}
          linkDirectionalParticleColor={(link: GraphLink) => link.pathColor}
          backgroundColor={theme === "dark" ? "#111111" : "#f5f5f5"}
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.4}
        />
      </div>
    </div>
  );
}

export default App;
