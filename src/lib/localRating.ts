import type { Library, SavedGame } from "./types";

export function ratedGameCount(library: Library) {
  return library.localRatedGames ?? library.games.filter(game =>
    game.rated && game.variant === "chess" && game.result !== "*" &&
    (game.origin === "novachess" || !game.origin) && !game.speedrun
  ).length;
}

export function localRatingUpdate(library: Library, game: SavedGame) {
  if (!game.rated || game.variant !== "chess" || game.speedrun ||
      !["1-0", "0-1", "1/2-1/2"].includes(game.result)) return {};
  const games = ratedGameCount(library);
  const rating = library.localRating;
  const opponent = game.botRating ?? rating;
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  const score = game.result === "1/2-1/2" ? 0.5 :
    game.result === (game.human === "w" ? "1-0" : "0-1") ? 1 : 0;
  const k = games < 5 ? 200 : games < 10 ? 100 : games < 20 ? 60 : 32;
  const delta = Math.round(k * (score - expected));
  return {
    localRating: Math.max(100, rating + delta),
    localRatedGames: games + 1,
  };
}
