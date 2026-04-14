import { memo, useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { probabilityToColor } from "../utils/colors";

interface TokenNodeData {
  token: string;
  probability: number;
  pathId: string;
  tokenIndex: number;
  pathColor: string;
  alternatives: { token: string; probability: number }[];
  isOnActivePath: boolean;
  isBranchPoint: boolean;
  onBranch: (pathId: string, tokenIndex: number, altToken: string) => void;
  [key: string]: unknown;
}

function TokenNodeComponent({ data }: NodeProps) {
  const {
    token,
    probability,
    alternatives,
    isOnActivePath,
    isBranchPoint,
    pathColor,
    pathId,
    tokenIndex,
    onBranch,
  } = data as unknown as TokenNodeData;

  const [showAlts, setShowAlts] = useState(false);
  const color = probabilityToColor(probability);
  const pct = (probability * 100).toFixed(1);
  const displayToken = token.replace(/ /g, "\u00B7").replace(/\n/g, "\u21B5");
  const borderColor = isOnActivePath ? pathColor : isBranchPoint ? "#a78bfa" : "#334155";

  return (
    <div
      style={{ position: "relative" }}
      onMouseEnter={() => setShowAlts(true)}
      onMouseLeave={() => setShowAlts(false)}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />

      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: "50%",
          border: `3px solid ${borderColor}`,
          background: isOnActivePath ? "rgba(56, 189, 248, 0.1)" : "#1e293b",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          cursor: alternatives.length > 0 ? "pointer" : "default",
          boxShadow: isBranchPoint
            ? "0 0 14px rgba(167, 139, 250, 0.4)"
            : isOnActivePath
            ? `0 0 14px ${pathColor}40`
            : "0 2px 6px rgba(0,0,0,0.4)",
          transition: "all 0.2s ease",
        }}
      >
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: "#f1f5f9",
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            maxWidth: 60,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            textAlign: "center",
          }}
        >
          {displayToken}
        </div>
        <div style={{ fontSize: 9, color, fontWeight: 500, marginTop: 2 }}>
          {pct}%
        </div>
      </div>

      {showAlts && alternatives.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: -4,
            left: 80,
            background: "#0f172a",
            border: "1px solid #334155",
            borderRadius: 10,
            padding: "8px 0",
            zIndex: 1000,
            minWidth: 160,
            boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
          }}
        >
          <div
            style={{
              padding: "2px 12px 8px",
              fontSize: 10,
              color: "#64748b",
              textTransform: "uppercase",
              letterSpacing: 0.5,
              borderBottom: "1px solid #1e293b",
            }}
          >
            Click to branch
          </div>
          {alternatives.map((alt) => (
            <div
              key={alt.token}
              onClick={() => onBranch(pathId, tokenIndex, alt.token)}
              style={{
                padding: "6px 12px",
                cursor: "pointer",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
                fontSize: 13,
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#1e293b")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <span
                style={{
                  color: "#e2e8f0",
                  fontFamily: "'JetBrains Mono', monospace",
                  fontWeight: 500,
                }}
              >
                {alt.token.replace(/ /g, "\u00B7").replace(/\n/g, "\u21B5")}
              </span>
              <span
                style={{
                  color: probabilityToColor(alt.probability),
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {(alt.probability * 100).toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        style={{ opacity: 0 }}
      />
    </div>
  );
}

export const TokenNode = memo(TokenNodeComponent);
