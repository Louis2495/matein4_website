export type Tab =
  | "home"
  | "analysis"
  | "play"
  | "puzzles"
  | "learn"
  | "workshop"
  | "library"
  | "stats"
  | "variants"
  | "community"
  | "research"
  | "detective"
  | "signin"
  | "profile"
  | "controls"
  | "rankings"
  | "players";
export type Opening = {
  id: string;
  eco: string;
  name: string;
  moves: string[];
  key?: string;
  continuation?: { summary: string; notes: { ply: number; san: string; text: string }[] };
};
export type PuzzleData = {
  id: string;
  fen: string;
  moves: string[];
  sourceRating: number;
  themes: string[];
  gameURL: string;
};
export type Endgame = {
  id: string;
  title: string;
  category: string;
  fen: string;
  side: "w" | "b";
  goal: "mate" | "promote" | "draw";
  tip: string;
  demo?: string[];
  useDemoFirstReply?: boolean;
  checkpoints?: Record<number, string>;
};
export type Appearance = {
  hideAnalysisInsights?: boolean;
  controls?: Record<string, string>;
  markColors?: { green: string; blue: string; red: string; gold: string };
  flag?: string;
  theme: string;
  background: string;
  backgroundColor: string;
  solidColor?: string;
  sidebarColor?: string;
  sidebarText?: string;
  accent: string;
  buttonColor: string;
  textColor: string;
  mutedColor: string;
  panelColor: string;
  board: string;
  light: string;
  dark: string;
  pieceStyle: string;
  customBackground: string;
  backgroundBlur: number;
  backgroundDim: number;
  panelOpacity: number;
  radius: number;
  font: string;
  fontCustomized?: boolean;
  fontSize: number;
  density: string;
  coordinates: boolean;
  legalMoves: boolean;
  showMemes: boolean;
  lastMove: boolean;
  animation: boolean;
  sound: boolean;
  customMoveSound?: string;
  music: boolean;
  pianoTrack: string;
  volume: number;
  autoQueen: boolean;
  confirmResign: boolean;
  premoves: boolean;
  multiPV: number;
  searchTime: number;
  boardSize: number;
  boardSizes?: Record<string, number>;
  globalBoardSize?: number;
};
export type SavedGame = {
  customSetup?: boolean;
  kind?: "study" | "game";
  origin?: "novachess" | "archive";
  special?: import("./specialRules").SpecialState;
  id: string;
  title: string;
  created: number;
  initial: string;
  variant: string;
  moves: string[];
  notation: string[];
  positions: string[];
  result: string;
  human: "w" | "b";
  folder: string;
  partner?: {
    initial: string;
    positions: string[];
    moves: string[];
    notation: string[];
    result: string;
  };
  speedrun?: { elapsedMs: number; turnStartedAt: number | null; invalid?: boolean };
  timeControl?: string;
  rated?: boolean;
  opponentChoice?: string;
  requestedOpening?: string;
  botRating?: number;
  humanRating?: number;
  whiteName?:string;
  blackName?:string;
  opponentRating?: number;
  opponent?: string;
  country?: string;
  branches?: {
    name: string;
    initial: string;
    moves: string[];
    notation: string[];
    positions: string[];
  }[];
  review?: ReviewRow[];
};
export type ReviewRow = {
  afterScore?: number;
  depth?: number;
  ply: number;
  move: string;
  best: string;
  score: number;
  loss: number;
  label: string;
  concept: string;
  expected?: string;
};
export type Repertoire = {
  branches?: string[][];
  category?: string;
  suggestionId?: string;
  id: string;
  name: string;
  side: "w" | "b";
  initial: string;
  moves: string[];
};
export type Profile = {
  federations?: Partial<
    Record<
      import("./federations").Federation,
      import("./federations").FederationProfile
    >
  >;
  bio?: string;
  name: string;
  country: string;
  avatar: string;
  friends: { id: string; name: string; country: string; notes: string }[];
};
export type Progress = {
  rating: number;
  attempts: number;
  solved: number;
  streak: number;
  completed: string[];
  daily: Record<string, { id: string; correct: boolean; completed: boolean }>;
  learned: string[];
  endgames: string[];
  triviaCorrect?: number;
  triviaBest?: number;
  evalPerfect?: number;
  evalBest?: number;
  mastered?: string[];
  famous?: string[];
};
export type WorkshopAccounts = { chesscom?: string; lichess?: string };
export type Library = {
  // Kept in the owner-only progress backup, never the public profile.
  workshopAccounts?: WorkshopAccounts;
  games: SavedGame[];
  folders: string[];
  repertoire: Repertoire[];
  repertoireCategories?: {
    order?: string[]; names?: Record<string, string>; added?: string[];
    folders?: { id: string; name: string }[];
    locations?: Record<string, string>;
    lineOrder?: Record<string, string[]>;
  };
  progress: Progress;
  profile: Profile;
  activeGame: SavedGame | null;
  lastPlayedVariant?: { id: string; online: boolean };
  localRating: number;
  localRatedGames?: number;
  analysis: (SavedGame & { atStart?: boolean }) | null;
};
export type Navigate = (tab: Tab, detail?: string) => void;
