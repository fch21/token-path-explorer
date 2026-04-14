export interface WordAlternative {
  word: string;
  probability: number;
}

export interface WordPosition {
  chosen: WordAlternative;
  alternatives: WordAlternative[];
}

export interface GenerateRequest {
  prompt: string;
  prefix_words: string[];
  model: string;
  top_n: number;
}

export interface GenerateResponse {
  words: WordPosition[];
  full_text: string;
}

export interface PathBranch {
  id: string;
  words: WordPosition[];
  fullText: string;
  branchFromPathId: string | null;
  branchAtWordIndex: number;
}
