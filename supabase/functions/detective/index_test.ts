import { detective } from "./handler.ts";
Deno.test("only public directory candidates and bios supply results", async () => {
  const saved = globalThis.fetch;
  const visited: string[] = [];
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      visited.push(url.pathname);
      if (url.origin !== "https://www.chess.com") throw Error("unexpected host");
      if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /member/blocked");
      const html =
        url.pathname === "/members/search"
          ? '<main><a href="/member/JAdams2001">JAdams2001</a><a href="/member/chessplayer">Chessplayer</a><a href="/member/blocked">blocked</a><a href="https://example.org/member/unrelated">External</a></main>'
          : url.pathname === "/member/chessplayer"
            ? '<div class="profile-bio">My name is <b>John Adams</b>.</div>'
            : '<div class="profile-bio">I enjoy chess.</div><div>John Adams</div>';
      return new Response(html, { headers: { "Content-Type": "text/html" } });
    };
    const request = new Request("https://test.example/detective", {
      method: "POST",
      headers: { origin: "https://matein4.com" },
      body: JSON.stringify({ name: "John Adams", handles: ["../../private", "random"] }),
    });
    const response = await detective(request);
    const body = await response.json();
    if (
      body.unavailable ||
      body.candidates.length !== 2 ||
      body.candidates[0].bioMatch ||
      !body.candidates[1].bioMatch ||
      visited.includes("/member/blocked") ||
      visited.includes("/member/random")
    )
      throw Error(JSON.stringify({ body, visited }));
  } finally {
    globalThis.fetch = saved;
  }
});
