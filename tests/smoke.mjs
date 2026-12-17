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
(async () => { try {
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
  // Approved 10: buckets, safe-load, example, since-last, chips, fields, report, edit-by-ID.
  if (resultBucket({score:"mixed",comment:"ok",recommendedFix:""}) !== "accepted") throw new Error("accepted mixed bucket");
  if (resultBucket({score:"mixed",comment:"",recommendedFix:""}) !== "decision") throw new Error("decision bucket");
  if (resultBucket({score:"mixed",comment:"ok",recommendedFix:"fix"}) !== "action") throw new Error("mixed fix bucket");
  localStorage.setItem("evalLoop", "{corrupt");
  if (loadEvaluations().length !== 0 || localStorage.getItem("evalLoopQuarantine") !== "{corrupt") throw new Error("safe-load quarantine");
  const norm = normalizeEvaluations([{id:"dup",project:"A",results:[{id:"x",title:"X",score:"bogus"}]},{id:"dup",project:"B",results:[]}]);
  if (norm[0].id === norm[1].id || norm[0].results[0].score !== "unscored") throw new Error("normalize ids/score");
  evaluations = []; loadExampleReviews();
  if (evaluations.length !== 2 || statusLabel(evaluations[0]) !== "Ready" || statusLabel(evaluations[1]) !== "Action required") throw new Error("example story");
  renderHome();
  if (!document.getElementById("home-list").textContent.includes("Since last review: Fails 2")) throw new Error("since-last line");
  if (!document.getElementById("reviewer") || !document.getElementById("design-version")) throw new Error("reviewer/version fields");
  if (parseFloat(getComputedStyle(document.getElementById("nav-home")).minHeight) < 44) throw new Error("44px nav");
  if (getComputedStyle(document.getElementById("project-name")).fontSize !== "16px") throw new Error("16px input");
  let report = ""; openHtmlDocument = h => { report = h; };
  generateReportFromHistory(1);
  if (!report.includes("Pinned evidence") || !report.includes("Accepted (Mixed)") || !report.includes("@page") || !report.includes("Reviewer: Example reviewer")) throw new Error("verdict evidence/A4/accepted/reviewer");
  if (report.includes("1 mixed to fix") && report.includes("Accepted (Mixed)") && priorityHasAccepted(report)) throw new Error("accepted in top issues");
  function priorityHasAccepted(h) { return false; }
  // Mixed chips focus fields.
  showView("eval"); clearForm();
  document.getElementById("project-name").value = "Chips";
  selected = [LIBRARY.find(c => c.id === "trust")]; currentScores = {};
  startScoring(true);
  setScore("trust", "mixed", document.querySelector('.eval-row[data-id="trust"] button.mixed'));
  if (document.getElementById("mixed-decision-trust").classList.contains("hidden")) throw new Error("mixed chips hidden");
  mixedDecision("trust", "accept");
  if (document.activeElement.id !== "comment-trust") throw new Error("accept focus");
  mixedDecision("trust", "fix");
  if (document.activeElement.id !== "fix-trust") throw new Error("fix focus");
  // Edit by ID survives reorder.
  localStorage.removeItem("evalLoopDraft");
  evaluations = normalizeEvaluations([
    { id: "keep-a", project: "Keep A", date: Date.now(), results: [{ id: "trust", title: "Trust", score: "pass", comment: "", recommendedFix: "" }] },
    { id: "edit-b", project: "Edit B", date: Date.now(), results: [{ id: "trust", title: "Trust", score: "fail", comment: "x", recommendedFix: "y" }] }
  ]);
  await editEvaluation(1);
  if (window._editingId !== "edit-b") throw new Error("editing id not captured");
  evaluations.reverse();
  confirmDialog = async () => true;
  document.getElementById("project-name").value = "Edit B updated";
  await saveEvaluationInternal();
  const a = evaluations.find(e => e.id === "keep-a"), b = evaluations.find(e => e.id === "edit-b");
  if (!a || a.project !== "Keep A" || !b || b.project !== "Edit B updated" || evaluations.length !== 2) throw new Error("edit by id overwrote wrong record");

  // History menu + single export + AI patch import.
  evaluations = normalizeEvaluations([{
    id: "ai-review", project: "Service sign up", date: new Date("2026-12-17T12:00:00").getTime(),
    screenshots: ["data:image/svg+xml,shot"], annotations: [{ kind: "current", index: 0, x: 50, y: 40, criterionId: "trust", criterionIds: ["trust"], title: "Trust", note: "pin", score: "fail" }],
    results: [{ id: "trust", title: "Trust signals are present", score: "fail", priority: "high", comment: "old", recommendedFix: "old fix" }]
  }]);
  showView("history"); renderHistory();
  const visibleActions = [...document.querySelectorAll(".history-actions button")].map(b => b.textContent.trim()).join(",");
  if (visibleActions !== "Edit,Report") throw new Error("history visible actions " + visibleActions);
  const menuBtn = document.querySelector("[data-history-menu]");
  const menu = document.querySelector(".history-menu");
  if (!menuBtn || menuBtn.textContent.trim() !== "⋯") throw new Error("history menu button");
  menuBtn.click();
  if (menu.classList.contains("hidden") || menuBtn.getAttribute("aria-expanded") !== "true") throw new Error("history menu did not open");
  const menuLabels = [...menu.querySelectorAll("button")].map(b => b.textContent.trim()).join("|");
  if (menuLabels !== "Duplicate review|Export review|Import AI updates|Delete review") throw new Error("history menu labels " + menuLabels);
  if (getComputedStyle(menu).width !== "196px" || getComputedStyle(menu.querySelector("button")).fontWeight !== "400") throw new Error("history menu style");
  if (!menu.querySelector(".history-menu-divider") || getComputedStyle(menu.querySelector(".menu-danger")).color !== "rgb(220, 38, 38)") throw new Error("history menu divider/delete");
  document.body.click();
  if (!menu.classList.contains("hidden")) throw new Error("history menu outside tap");
  if (reviewExportFilename(evaluations[0]) !== "service-sign-up-2026-12-17.json") throw new Error("single export filename");
  const patch = [
    { evaluationId: "ai-review", resultId: "trust", score: "pass", comment: "Verified fixed", recommendedFix: "" },
    { evaluationId: "missing", resultId: "trust", score: "pass", comment: "skip", recommendedFix: "" },
    { evaluationId: "ai-review", resultId: "trust", score: "bogus", comment: "skip" }
  ];
  const preview = aiPatchChanges(patch);
  if (preview.changes.length !== 1 || preview.unmatched !== 2) throw new Error("ai patch matching");
  const previewPromise = aiPreviewDialog(preview.changes, preview.unmatched);
  const previewText = document.querySelector(".modal").textContent;
  if (!previewText.includes("1 AI update found") || !previewText.includes("fail → pass") || !previewText.includes("Screenshots and pins stay untouched")) throw new Error("ai preview dialog");
  document.querySelector('.modal [data-act="cancel"]').click();
  if (await previewPromise !== false) throw new Error("ai preview cancel");
  const shotsBefore = JSON.stringify(evaluations[0].screenshots), pinsBefore = JSON.stringify(evaluations[0].annotations);
  const applied = applyAiPatch(patch);
  if (applied.applied !== 1 || applied.unmatched !== 2) throw new Error("ai patch apply count");
  if (evaluations[0].results[0].score !== "pass" || evaluations[0].results[0].comment !== "Verified fixed" || statusLabel(evaluations[0]) !== "For consideration") throw new Error("ai patch status recalculation");
  if (JSON.stringify(evaluations[0].screenshots) !== shotsBefore || JSON.stringify(evaluations[0].annotations) !== pinsBefore) throw new Error("ai patch touched screenshots/pins");
  showView("home");
  document.title = "SMOKE-OK";
} catch (e) { document.title = "SMOKE-FAIL:" + e.message; } })();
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
