import { useTreeStore } from "../store/treeStore";

const MODELS = ["gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o-mini", "gpt-4o"];

export function PromptInput() {
  const { prompt, model, isLoading, setPrompt, setModel, startExploration, reset } =
    useTreeStore();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    reset();
    startExploration();
  };

  return (
    <form onSubmit={handleSubmit} className="prompt-input">
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Type your prompt here..."
        rows={3}
        disabled={isLoading}
      />
      <div className="controls-row">
        <select value={model} onChange={(e) => setModel(e.target.value)}>
          {MODELS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <div className="controls-row">
        <button type="submit" disabled={isLoading || !prompt.trim()}>
          {isLoading ? "Generating..." : "Explore"}
        </button>
        <button type="button" onClick={reset} className="secondary">
          Reset
        </button>
      </div>
    </form>
  );
}
