// Mobile browser bars animate the viewport height while the page scrolls.
// Compare with the last accepted size, not the preceding animation frame.
export function boardViewportHeight() {
  const touch = window.matchMedia("(pointer: coarse)");
  let width = window.innerWidth;
  let height = window.innerHeight;
  return () => {
    const next = window.innerHeight;
    if (!touch.matches || width !== window.innerWidth || Math.abs(next - height) > 140) {
      width = window.innerWidth;
      height = next;
    }
    return height;
  };
}
