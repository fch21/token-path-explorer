export function probabilityToColor(probability: number): string {
  if (probability >= 0.8) return "#22c55e";
  if (probability >= 0.5) return "#eab308";
  if (probability >= 0.2) return "#f97316";
  return "#ef4444";
}

export function probabilityToBackground(probability: number): string {
  if (probability >= 0.8) return "rgba(34, 197, 94, 0.15)";
  if (probability >= 0.5) return "rgba(234, 179, 8, 0.15)";
  if (probability >= 0.2) return "rgba(249, 115, 22, 0.15)";
  return "rgba(239, 68, 68, 0.15)";
}
