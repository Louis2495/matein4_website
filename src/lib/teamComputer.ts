export const teamComputerMinRating = 400;
export const teamComputerMaxRating = 3200;
export const teamComputerNativeMinRating = 1320;
export const teamComputerNativeMaxRating = 3190;
export const teamComputerDefaultRating = 1000;
export const teamComputerRatingStep = 1;

export function clampTeamComputerRating(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return teamComputerDefaultRating;
  const rating = Math.round(value);
  return rating >= teamComputerMaxRating
    ? teamComputerMaxRating
    : Math.max(teamComputerMinRating, Math.min(teamComputerNativeMaxRating, rating));
}

// Budget includes the engine search. Spend more of the clock on tactical choices.
export function queueBotThinkMs(position: {
  legal: number; captures: number; check: boolean; recapture: boolean; ply: number;
  remaining: number; increment: number; rating: number;
}, random = Math.random) {
  const { legal, captures, check, recapture, ply, remaining, increment, rating } = position;
  const forced = legal <= 1;
  const routine = recapture || (ply < 9 && !check && captures < 2);
  const complexity = forced ? .16 : routine ? .34 :
    .72 + Math.min(legal, 45)/90 + Math.min(captures, 5)*.12 + (check ? .35 : 0);
  const seconds = Math.min(6, remaining/55000 + increment/2000);
  const pace = 1.08 - (rating - 400)/10000;
  return Math.round(Math.min(remaining*.12, 8500,
    Math.max(350, 180 + seconds*1000*complexity*pace*(.55+random()*.8))));
}
