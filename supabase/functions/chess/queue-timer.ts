// Both timers use the same locked database claim. A human match, opt-out,
// cancellation or admin disable makes the second request a no-op.
export async function runQueueTimer(
  due: number,
  claim: () => Promise<number>,
  sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)),
) {
  let delay = due - Date.now();
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(Math.max(0, Math.min(5000, delay)));
    try {
      const remaining = await claim();
      if (remaining <= 0) return;
      delay = remaining;
    } catch {
      delay = 500;
    }
  }
  console.error("Timed matchmaking could not confirm a seat.");
}
