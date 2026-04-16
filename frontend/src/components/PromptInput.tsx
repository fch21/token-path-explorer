import { useTreeStore } from "../store/treeStore";

export function PromptInput() {
  const { prompt, isLoading, setPrompt, startExploration, reset } =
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
