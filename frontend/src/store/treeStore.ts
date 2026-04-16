import { create } from "zustand";
import type { PathBranch, WordPosition } from "../types";
import { generateResponse } from "../api/client";

interface TreeState {
  prompt: string;
  model: string;
  paths: Record<string, PathBranch>;
  pathOrder: string[];
  activePath: string | null;
  isLoading: boolean;
  error: string | null;

  setPrompt: (prompt: string) => void;
  setModel: (model: string) => void;
  startExploration: () => Promise<void>;
  branchAt: (pathId: string, wordIndex: number, altWord: string) => Promise<void>;
  setActivePath: (pathId: string) => void;
  reset: () => void;
}

let counter = 0;

export const useTreeStore = create<TreeState>((set, get) => ({
  prompt: "",
  model: "gpt-5.4-nano",
  paths: {},
  pathOrder: [],
  activePath: null,
  isLoading: false,
  error: null,

  setPrompt: (prompt) => set({ prompt }),
  setModel: (model) => set({ model }),
  setActivePath: (pathId) => set({ activePath: pathId }),

  startExploration: async () => {
    const { prompt, model } = get();
    if (!prompt.trim()) return;

    counter = 0;
    set({ isLoading: true, error: null, paths: {}, pathOrder: [], activePath: null });

    try {
      const response = await generateResponse({
        prompt,
        prefix_words: [],
        model,
        top_n: 4,
      });

      const id = `path-${counter++}`;
      const path: PathBranch = {
        id,
        words: response.words,
        fullText: response.full_text,
        branchFromPathId: null,
        branchAtWordIndex: 0,
      };

      set({
        paths: { [id]: path },
        pathOrder: [id],
        activePath: id,
        isLoading: false,
      });
    } catch (e) {
      set({ isLoading: false, error: (e as Error).message });
    }
  },

  branchAt: async (pathId, wordIndex, altWord) => {
    const { prompt, model, paths, pathOrder } = get();
    const source = paths[pathId];
    if (!source) return;

    set({ isLoading: true, error: null });

    const prefixWords: string[] = [];
    for (let i = 0; i < wordIndex; i++) {
      prefixWords.push(source.words[i].chosen.word);
    }
    prefixWords.push(altWord);

    try {
      const response = await generateResponse({
        prompt,
        prefix_words: prefixWords,
        model,
        top_n: 4,
      });

      const id = `path-${counter++}`;

      const sharedWords: WordPosition[] = source.words.slice(0, wordIndex);
      const branchWord: WordPosition = {
        chosen: {
          word: altWord,
          probability:
            source.words[wordIndex]?.alternatives.find((a) => a.word === altWord)
              ?.probability || 0,
        },
        alternatives: [
          source.words[wordIndex]?.chosen,
          ...source.words[wordIndex]?.alternatives.filter(
            (a) => a.word !== altWord
          ),
        ]
          .filter(Boolean)
          .slice(0, 3),
      };

      const newPath: PathBranch = {
        id,
        words: [...sharedWords, branchWord, ...response.words],
        fullText: response.full_text,
        branchFromPathId: pathId,
        branchAtWordIndex: wordIndex,
      };

      set({
        paths: { ...paths, [id]: newPath },
        pathOrder: [...pathOrder, id],
        activePath: id,
        isLoading: false,
      });
    } catch (e) {
      set({ isLoading: false, error: (e as Error).message });
    }
  },

  reset: () => {
    counter = 0;
    set({ paths: {}, pathOrder: [], activePath: null, error: null });
  },
}));
