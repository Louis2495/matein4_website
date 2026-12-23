// Base time in seconds, then increment in seconds per move.
export const timeGroups = [
  { name: "Bullet", clocks: [[30,0], [60,0], [60,1], [60,2], [120,0], [120,1]] },
  { name: "Blitz", clocks: [[180,0], [180,1], [180,2], [300,0], [300,3], [300,5]] },
  { name: "Rapid", clocks: [[600,0], [600,5], [600,10], [900,0], [900,10], [1200,0]] },
  { name: "Standard", clocks: [[1800,0], [1800,20], [2700,15], [3600,0], [3600,30], [5400,30]] },
] as const;

export const timeControls = timeGroups.flatMap(group => group.clocks.map(([seconds, increment]) => ({
  id: seconds + ":" + increment,
  group: group.name,
  label: (seconds < 60 ? seconds + "s" : String(seconds / 60)) + (increment ? "|" + increment : ""),
  seconds, increment,
})));
