// Smoke test: render every view with realistic data and fail on any crash.
// Run: node tests/smoke.mjs   (needs headless Chrome; set CHROME_BIN to override)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const src = readFileSync(new URL("../index.html", import.meta.url), "utf8");

// Runtime check: drive the app with data covering nextReview, docs, screenshots.
const scenario = `
<script>
window.onerror = e => { document.title = "SMOKE-FAIL:" + e; };
try {
  // URL prefill (?project=Checkout&preset=quick): name set, 4 criteria selected.
  if (document.getElementById("project-name").value !== "Checkout") throw new Error("prefill project missing");
  if (selected.length !== 4) throw new Error("prefill preset selected " + selected.length);
  evaluations = [
    { project: "Good", date: Date.now(), nextReview: "2026-12-20", notes: "see www.example.com",
      results: [{ id: "handoff", title: "Handoff is clear", cat: "Service Design", score: "fail", priority: "high", comment: "x", recommendedFix: "y" }],
      screenshots: [], proposed: [], supportingDocs: [{ name: "a.pptx" }] },
    { project: "Other", date: Date.now() - 86400000, results: [] }
  ];
  renderHome(); showView("history");
  if (!document.querySelectorAll("#history-list .card").length) throw new Error("history empty");
  setProjectFilter("Good");
  if (document.querySelectorAll("#history-list .card").length !== 1) throw new Error("filter failed");
  setProjectFilter("");
  showView("library"); showView("eval");
  // Preset tap path: clicking Quick review must select all 4, clicking again clears them.
  selected = []; renderSelected(); renderCriteriaSelector();
  const presetBtns = document.querySelectorAll("[data-preset]");
  if (presetBtns.length !== 2) throw new Error("preset buttons missing");
  presetBtns[0].click();
  const presetIds = selected.map(x => x.id).sort().join(",");
  if (presetIds !== "error,handoff,nextstep,trust") throw new Error("quick review preset selected " + presetIds);
  if (presetBtns[0].getAttribute("aria-pressed") !== "true") throw new Error("quick review preset not marked on");
  presetBtns[0].click();
  if (selected.length !== 0) throw new Error("quick review preset did not toggle off");
  // Shared criterion: both presets on, Quick review off must keep Service flow's 4.
  presetBtns[0].click(); presetBtns[1].click();
  presetBtns[0].click();
  const keptIds = selected.map(x => x.id).sort().join(",");
  if (keptIds !== "handoff,stage,status,support") throw new Error("shared preset unselect kept " + keptIds);
  showView("home");
  document.title = "SMOKE-OK";
} catch (e) { document.title = "SMOKE-FAIL:" + e.message; }
</` + `script>`;
writeFileSync("/tmp/design-eval-smoke.html", src + scenario);

const candidates = [process.env.CHROME_BIN,
  join(homedir(), ".cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"),
  "chromium", "google-chrome"].filter(Boolean);
const bin = candidates.find(c => c.includes("/") ? existsSync(c) : true);
const dom = execFileSync(bin, ["--disable-gpu", "--no-sandbox", "--virtual-time-budget=3000", "--dump-dom", "file:///tmp/design-eval-smoke.html?project=Checkout&preset=quick"], { encoding: "utf8" });
const m = dom.match(/<title>(SMOKE-[^<]*)<\/title>/);
if (!m || m[1] !== "SMOKE-OK") { console.error("FAIL", m ? m[1] : "no result"); process.exit(1); }
console.log("SMOKE-OK: all views render, filter and preset tap works");
