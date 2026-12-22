import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Questions are authored separately from encyclopedia entries. Explanations can
// name the answer and are shown only after the player has made a choice.
export const questions = JSON.parse(readFileSync(new URL("./fact-trivia.json", import.meta.url), "utf8"));

function normalize(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function validateTrivia(bank) {
  const ids = new Set();
  const prompts = new Set();
  for (const q of bank) {
    assert.ok(q.id && !ids.has(q.id), `Duplicate or missing id: ${q.id}`);
    ids.add(q.id);
    const prompt = normalize(q.prompt);
    assert.ok(prompt && q.prompt.endsWith("?") && !prompts.has(prompt), q.prompt);
    prompts.add(prompt);
    assert.equal(q.answers.length, 4, q.id);
    const answers = q.answers.map(normalize);
    assert.ok(answers.every(Boolean) && new Set(answers).size === 4, q.id);
    assert.ok(Number.isInteger(q.correct) && answers[q.correct], q.id);
    const answer = answers[q.correct];
    const visible = " " + normalize([q.category, q.prompt, q.clue].join(" ")) + " ";
    const giveaways = [answer];
    if (q.category === "Players" || q.category === "Famous games") {
      giveaways.push(answer.split(" ").at(-1));
    }
    for (const phrase of giveaways) {
      assert.ok(!visible.includes(" " + phrase + " "), `${q.id} reveals ${phrase}`);
    }
    assert.ok(q.explanation && normalize(q.explanation) !== answer, `Missing explanation for ${q.id}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  validateTrivia(questions);
  writeFileSync(new URL("../../public/data/trivia.json", import.meta.url), JSON.stringify(questions, null, 2) + "\n");
  console.log(questions.length, "trivia questions");
}
