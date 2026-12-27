import { trackPage } from "./lib/siteAnalytics";

trackPage(location.pathname.includes("/tactics/") ? "puzzles" : "openings");
const button = document.querySelector("header button");
const canonical = document.querySelector<HTMLLinkElement>(
  'link[rel="canonical"]',
);
if (button instanceof HTMLButtonElement && canonical) {
  const url = canonical.href + "?utm_source=share";
  button.hidden = false;
  button.textContent =
    typeof navigator.share === "function" ? "Share" : "Copy link";
  button.addEventListener("click", async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = "Link copied";
      setTimeout(() => {
        button.textContent = "Copy link";
      }, 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  });
}
