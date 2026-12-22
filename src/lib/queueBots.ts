// The database creates one stable rating within 19 points of each hundred.
const names = [
  "Goodknight",
  "ArmoredPawn",
  "CluelessKnight",
  "TheOneAndOnly",
  "zavi",
  "SenorSerpiente",
  "SparklePrincess",
  "kaelo",
  "DontFlagMe",
  "TheGoat",
  "NotABot",
  "StefanG",
  "AggressiveGibbon",
  "HernandezChess",
  "Vlad",
  "YourFavoritePresident",
  "FlagUL8r",
  "enxo",
];

export function queueBotName(rating?: number) {
  const name = rating === undefined ? undefined : names[Math.round(rating / 100) - 4];
  return name ? `${name} (Bot)` : "Matein4 Bot";
}
