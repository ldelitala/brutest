// Source-contract checks for the DR-14 S-2 Scores page (repo convention:
// static file assertions like score-moment.test.js / history-page.test.js —
// app.js is a browser module, no DOM lib in this repo).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const i18n = readFileSync(join(here, "..", "src", "i18n.js"), "utf8");
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

describe("DR-14 S-2 Scores page (source contract)", () => {
  it("registers a scores view and maps it to its page element", () => {
    assert.ok(/navViews = \[[\s\S]*\{ id: "scores", type: "scores" \}/.test(app),
      "navViews registers the scores view");
    assert.ok(/scores: scoresPageEl/.test(app), "viewEls maps scores to #scores-page");
  });

  it("registers the scores view", () => {
    assert.ok(/\{ id: "scores", type: "scores" \}/.test(app), "app navViews has scores");
  });

  it("shows a Scores action on the home page (History now lives in the dock)", () => {
    const actions = html.indexOf('class="home-actions"');
    const historyBtn = html.indexOf('id="history-btn"');
    const scoresBtn = html.indexOf('id="scores-btn"');
    assert.ok(actions !== -1 && historyBtn !== -1 && scoresBtn !== -1,
      "home-actions holds Scores and the dock holds History");
    const actionsEnd = html.indexOf("</div>", actions);
    assert.ok(scoresBtn > actions && scoresBtn < actionsEnd,
      "Scores sits in home-actions");
  });

  it("lists one table per game with a Reset button per table", () => {
    for (const game of ["ttt", "cf4", "oth"]) {
      assert.ok(html.includes(`id="scores-page"`), "scores page section exists");
      assert.ok(html.includes(`id="scores-body-${game}"`), `table body for ${game}`);
      assert.ok(html.includes(`id="scores-reset-${game}"`), `reset button for ${game}`);
    }
  });

  it("opens Scores on click and returns Home with a nav sound", () => {
    assert.ok(/scoresBtn\.addEventListener\("click"[\s\S]{0,120}show\("scores"\)/.test(app),
      "Scores button opens the page");
    assert.match(app, /scoresBackBtn\.addEventListener\("click", closeScoresPage\)/,
      "Back button wired");
    assert.match(app, /function closeScoresPage\(\) \{\s*playNav\(\);\s*show\("home"\);/, "closeScoresPage returns Home with nav sound");
    assert.match(app, /playNav\(\);\s*show\("scores"\)/, "opening uses the soft nav sound");
  });

  it("renders every table on entry, like History", () => {
    assert.ok(/isActive\(nav, "scores"\)\)?\s*renderScores\(\)/.test(app) ||
      app.includes('if (isActive(nav, "scores")) renderScores();'),
      "show() renders Scores on entry");
    assert.ok(/function renderScores\(\)/.test(app), "renderScores helper exists");
  });

  it("fills rank/initials/score cells with escaped initials", () => {
    assert.ok(app.includes("escHtml("), "escHtml used for stored initials");
    const body = app.slice(app.indexOf("function renderScores()"));
    assert.match(body.slice(0, 2000), /score/i, "renders score cells");
    assert.match(body.slice(0, 2000), /initials/i, "renders initials cells");
  });

  it("shows an empty-state row per empty board", () => {
    assert.match(app, /t\("scores\.empty"\)/, "empty-state message rendered via i18n key");
  });

  it("reset clears only that game, persists, and re-renders", () => {
    assert.ok(app.includes("resetTable"), "app.js uses resetTable from the store");
    assert.match(app, /resetTable\(highScores, game\)/, "reset targets one game's table");
    const body = app.slice(app.indexOf("resetTable(highScores"));
    assert.match(body.slice(0, 400), /writeHighScores\(highScores\)/, "reset persists");
    assert.match(body.slice(0, 400), /renderScores\(\)/, "reset re-renders");
  });

  it("needs no confirm dialog for per-game reset", () => {
    assert.ok(!/confirm\(/.test(app), "no native confirm anywhere in app.js");
  });

  it("places the scores page inside main.shell like the history page", () => {
    const shellStart = html.indexOf('<main class="shell">');
    const shellEnd = html.indexOf("</main>");
    const panel = html.indexOf('id="scores-page"');
    assert.ok(shellStart !== -1 && shellEnd !== -1, "main.shell container exists");
    assert.ok(panel > shellStart && panel < shellEnd, "scores page is inside main.shell");
  });

  it("styles the scores page off the highscore-table family", () => {
    assert.ok(css.includes(".scores-page"), ".scores-page block exists");
  });
});
describe("Zombie records (DR-16 S-2)", () => {
  it("registers the zombie game in the shared games list", () => {
    const block = app.slice(app.indexOf("const HIGHSCORE_GAMES = ["));
    assert.ok(block.slice(0, 400).includes('key: "zom"'), "HIGHSCORE_GAMES includes zom");
    assert.match(app, /\{ key: "zom" \}/, "zom entry in HIGHSCORE_GAMES");
    assert.match(i18n, /"game\.zom": "Zombie"/, "zom label resolves via game.zom");
  });

  it("shows a zombie table with its own Reset button on the Scores page", () => {
    assert.ok(html.includes('id="scores-body-zom"'), "table body for zom");
    assert.ok(html.includes('id="scores-reset-zom"'), "reset button for zom");
  });

  it("records the zombie outcome when a run ends", () => {
    assert.match(app, /recordHighScore\("zom",[\s\S]{0,80}"zom" \|\| "draw"|"zom", s\.status === "won" \? "X" : "O"/,
      "zom outcome recorded from the run status");
    assert.match(app, /maybeScoreMoment\("zom"/, "zom arms the high-score moment");
  });

  it("labels and replays zombie matches in History", () => {
    // The label chain became a table (T-114): one entry per game, svd too.
    assert.match(app, /"zombie-sweep": "game\.zom"/, "history labels zombie matches");
    assert.match(app, /svd: "game\.svd"/, "history labels svd matches");
    assert.match(app, /match\.game === "zombie-sweep"/, "replay recognises zombie matches");
    assert.match(app, /game: "zombie-sweep"/, "zombie matches are recorded in history");
  });
});
