# Token Path Explorer

An interactive visualization of how Large Language Models choose words. Type a prompt, watch the model generate a complete response, then click on any alternative word to branch off and explore what would have happened if the model had chosen differently.

Every word in the response shows its probability and the top alternatives the model considered. Click an alternative to generate an entirely new response from that point — building a branching tree that reveals the many paths hidden behind every sentence an LLM produces.

## Why This Exists

When an LLM writes "The sky is **blue**", it also considered "clear" (18%), "dark" (7%), "vast" (3%)... What would the rest of the sentence look like if it had picked "dark" instead? Token Path Explorer lets you find out, turning a single prompt into a tree of parallel responses you can explore interactively.

This makes visible something fundamental about language models: every generated text is just one path through a vast space of possibilities, shaped by probabilities at each step.

## Features

- **Force-directed graph** — Words are rendered as interactive nodes in a physics-based layout that organizes itself naturally
- **Branching exploration** — Click any alternative word to generate a complete new response from that divergence point
- **Probability coloring** — Each word shows its probability, color-coded from green (high) to red (low)
- **Multiple branches** — Create as many branches as you want; each gets its own color and visual lane
- **Resizable sidebar** — Shows the full text of each branch for easy reading
- **Smooth animations** — New branches fade in and the layout adjusts organically via d3-force physics
- **Model selection** — Switch between GPT-4.1-mini, GPT-4.1-nano, GPT-4o-mini, and GPT-4o

## How It Works

1. You type a prompt (e.g., "Why is the sky blue?")
2. The backend sends it to the OpenAI API with `logprobs=True` and `top_logprobs=4`
3. The API returns the complete response plus the top alternative tokens at each position
4. Tokens are grouped into words, each with its probability and alternatives
5. The frontend renders a force-directed graph: chosen words as large colored circles, alternatives as small gray satellites
6. When you click an alternative, the backend generates a new complete response using the words up to that point as a prefix
7. The new branch appears in the graph, spreading out from the divergence point

## Quick Start

### Requirements

- Python 3.11+
- Node.js 18+
- [uv](https://docs.astral.sh/uv/) (Python package manager)
- [pnpm](https://pnpm.io/) (Node package manager)
- An OpenAI API key

### Setup

```bash
git clone https://github.com/fch21/token-path-explorer.git
cd token-path-explorer

# Configure your API key
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY
```

### Run

```bash
# Terminal 1: Backend
cd backend
uv sync
uv run uvicorn backend.main:app --reload --port 8000

# Terminal 2: Frontend
cd frontend
pnpm install
pnpm dev
```

Open **http://localhost:5173** in your browser.

## Usage

1. Type a prompt in the sidebar and click **Explore**
2. The model generates a complete response, displayed as a vertical chain of word nodes
3. Small gray nodes around each word show the alternatives the model considered
4. Click any gray alternative node to branch off — a new complete response is generated from that point
5. Each branch gets its own color; the sidebar shows the full text of every branch
6. Scroll to zoom, drag to pan the graph
7. Drag the sidebar edge to resize it

## Architecture

```
frontend/ (React + TypeScript + Vite)
  react-force-graph-2d ── Force-directed graph visualization (canvas)
  d3-force ─────────────── Physics simulation (charge, collision, positioning)
  Zustand ──────────────── Tree state management

backend/ (Python + FastAPI)
  POST /api/generate ──── Single endpoint, stateless
  OpenAI API ──────────── logprobs + top_logprobs for alternatives
```

The backend is fully stateless: every request carries the complete context (prompt + prefix words). The frontend owns all tree state and branch history.

## Tech Stack

- **Backend:** Python, FastAPI, OpenAI API, Pydantic
- **Frontend:** React 19, TypeScript, react-force-graph-2d, d3-force, Zustand
- **Build:** Vite, uv, pnpm
