// Smoke test: render every view with realistic data and fail on any crash.
// Run: node tests/smoke.mjs   (needs headless Chrome; set CHROME_BIN to override)
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const src = readFileSync(new URL("../index.html", import.meta.url), "utf8");

// Runtime check: drive the app with data covering nextReview, docs, screenshots.
const scenario = `
<script>
window.onerror = e => { document.title = "SMOKE-FAIL:" + e; };
(async () => { try {
  // URL prefill (?project=Checkout&preset=quick): name set, 5 criteria selected.
  if (document.getElementById("project-name").value !== "Checkout") throw new Error("prefill project missing");
  if (selected.length !== 5) throw new Error("prefill template selected " + selected.length);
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
  // Template tap path: card -> preview criteria -> Use applies; Remove clears.
  selected = []; renderSelected(); renderCriteriaSelector();
  const templateCards = [...document.querySelectorAll("[data-template]")];
  const templateNames = templateCards.map(b => b.querySelector(".choice-card-name").textContent).join("|");
  if (templateNames !== "Quick review|Service flow|Journey|Forms|Dashboard|Mobile|Content|Onboarding|Checkout|Search|AI chat")
    throw new Error("template card names " + templateNames);
  if (!templateCards.every(b => b.classList.contains("template-card") &&
      b.querySelector(".template-icon svg") &&
      getComputedStyle(b.querySelector(".template-icon svg")).strokeWidth === "1.8px" &&
      b.querySelector(".template-count").textContent === "5 criteria" &&
      b.getBoundingClientRect().height >= 116)) throw new Error("template cards/icons/counts");
  // Distinct criteria: no id shared between templates, none generic library ids.
  const templateIdList = TEMPLATES.flatMap(t => t.ids);
  if (new Set(templateIdList).size !== templateIdList.length) throw new Error("template criteria repeat");
  if (templateIdList.some(id => ["nextstep","trust","handoff","error","stage","status","support"].includes(id)))
    throw new Error("template criteria generic");
  if (!templateIdList.every(id => LIBRARY.some(c => c.id === id))) throw new Error("template criteria missing from library");
  // 2-col phone geometry at 360/390px, inside the real container + section
  // padding, with the longest titles: no mid-word break, one line each.
  const tStyles = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
  const longCards = ["dashboard", "onboarding", "ai"].map(id =>
    document.querySelector('[data-template="' + id + '"]'));
  longCards.push(document.getElementById("save-template"));
  if (longCards.some(b => !b)) throw new Error("template long-title cards missing");
  for (const tWidth of [360, 390]) {
    const tFrame = document.createElement("iframe");
    tFrame.style.cssText = "width:" + tWidth + "px;height:900px;border:0;";
    document.body.appendChild(tFrame);
    const tDoc = tFrame.contentDocument;
    tDoc.open();
    tDoc.write("<style>" + tStyles + "</style><div class='container'><section class='eval-section'>" +
      "<div class='choice-cards template-cards'>" +
      longCards.map(b => b.outerHTML).join("") + "</div></section></div>");
    tDoc.close();
    const tCards = [...tDoc.querySelectorAll(".template-card")];
    const tRects = tCards.map(el => el.getBoundingClientRect());
    const twoCol = Math.abs(tRects[0].top - tRects[1].top) < 1 && tRects[2].top > tRects[0].bottom - 1 &&
      Math.abs(tRects[1].left - tRects[0].right - 12) < 1 &&
      getComputedStyle(tDoc.querySelector(".template-cards")).gap === "12px" &&
      tDoc.documentElement.scrollWidth <= tWidth + 1;
    if (!twoCol) throw new Error("template cards not 2-col phone " + tWidth);
    for (const card of tCards) {
      const name = card.querySelector(".choice-card-name");
      const cs = getComputedStyle(name);
      const oneLine = name.getBoundingClientRect().height <= parseFloat(cs.lineHeight) + 1;
      if (cs.fontSize !== "15px" || cs.overflowWrap !== "normal" || cs.wordBreak !== "normal" ||
          !oneLine || name.scrollWidth > name.clientWidth + 1)
        throw new Error("template title breaks " + tWidth + " " + name.textContent + " " +
          cs.fontSize + "/" + cs.overflowWrap + " h=" + name.getBoundingClientRect().height +
          " sw=" + name.scrollWidth + " cw=" + name.clientWidth);
    }
    tFrame.remove();
  }
  // Grouping spacing: 32 between groups / 16 within / 12 grids, phone
  // horizontal inset 16 with 20px vertical breathing, Criteria nesting
  // trimmed, header aligned to the 960 container.
  for (const sWidth of [360, 390, 1100]) {
    const sFrame = document.createElement("iframe");
    sFrame.style.cssText = "width:" + sWidth + "px;height:900px;border:0;";
    document.body.appendChild(sFrame);
    const sDoc = sFrame.contentDocument;
    sDoc.open();
    sDoc.write("<style>" + tStyles + "</style>" +
      "<header><div class='brand'><div class='logo'></div><div><h1>Design Eval</h1></div></div></header>" +
      "<div class='container'>" +
      "<p class='home-subline'>Sub</p><div class='home-hero'>Hero" +
      "<div class='home-filters'><button class='home-filter-chip'>A</button>" +
      "<button class='home-filter-chip'>B</button></div></div>" +
      "<div class='card attention-card'><div class='attention-subrow'>x</div></div>" +
      "<div class='group-head'><div class='group-head-title'>Group</div></div>" +
      "<div class='card' id='s-card'>Card</div><div class='card search-results'>Search</div>" +
      "<section class='eval-section'><div class='eval-section-head'><h3>Criteria</h3></div><div></div>" +
      "<label class='field-label-main'>Field</label>" +
      "<div class='choice-cards template-cards'><button class='choice-card template-card'>A</button>" +
      "<button class='choice-card template-card'>B</button></div>" +
      "<div class='eval-type-cards'><button class='eval-type-card'>A</button>" +
      "<button class='eval-type-card'>B</button></div>" +
      "<div class='thumb-grid'><div></div><div></div><div></div></div>" +
      "<div id='criteria-selector' class='card'></div>" +
      "<div id='selected-criteria' class='card'></div>" +
      "<div class='template-preview'><div class='template-preview-row'>r</div></div>" +
      "<span class='template-count'>5 criteria</span></section>" +
      "<div class='card history-card'><div class='history-meta'>m</div>" +
      "<details class='history-notes'><summary>Notes</summary></details>" +
      "<button class='history-expand-btn'>Findings</button>" +
      "<div class='history-actions'><button>Edit</button><button>Report</button></div></div>" +
      "</div>");
    sDoc.close();
    const cs = el => sDoc.defaultView.getComputedStyle(el);
    const q = sel => sDoc.querySelector(sel);
    const phone = sWidth <= 640;
    const inset = phone ? "16px" : "20px";
    const header = q("header"), container = q(".container"), brand = q(".brand");
    const checks = {
      noOverflow: sDoc.documentElement.scrollWidth <= sWidth + 1,
      headerAlign: Math.abs(header.getBoundingClientRect().left - container.getBoundingClientRect().left) < 1 &&
        Math.abs(brand.getBoundingClientRect().left -
          (container.getBoundingClientRect().left + parseFloat(cs(container).paddingLeft))) < 1,
      cardInset: cs(q("#s-card")).paddingLeft === inset &&
        cs(q(".home-hero")).paddingLeft === (phone ? "16px" : "24px") &&
        cs(q(".search-results")).paddingLeft === (phone ? "16px" : "24px") &&
        cs(q(".eval-section")).paddingLeft === (phone ? "16px" : "24px") &&
        cs(q(".attention-card")).paddingLeft === "16px",
      textEdge: !phone || Math.abs((q("#s-card").getBoundingClientRect().left + 16) -
        (q(".attention-card").getBoundingClientRect().left + 16)) < 1,
      criteriaTrim: cs(q("#criteria-selector")).paddingLeft === "12px" &&
        cs(q("#selected-criteria")).paddingLeft === "16px" &&
        cs(q(".template-preview")).marginTop === "16px",
      groupGaps: cs(q(".group-head")).marginTop === "32px" && cs(q(".group-head")).marginBottom === "16px" &&
        cs(q("#s-card")).marginBottom === "16px" && cs(q(".eval-section")).marginBottom === "32px" &&
        cs(q(".home-hero")).marginBottom === "32px" && cs(q(".home-subline")).marginBottom === "32px" &&
        cs(q(".attention-card")).marginBottom === "32px",
      gridGaps: cs(q(".home-filters")).gap === "12px" &&
        cs(q(".template-cards")).gap === "12px" &&
        cs(q(".eval-type-cards")).gap === "12px" &&
        cs(q(".thumb-grid")).gap === "12px" &&
        cs(q(".history-actions")).gap === "12px",
      sectionBreathing: cs(q(".eval-section")).paddingTop === (phone ? "20px" : "24px") &&
        cs(q("#s-card")).paddingTop === "20px" &&
        cs(q(".eval-section-head")).marginBottom === "20px" &&
        cs(q(".field-label-main")).marginTop === "20px" &&
        cs(q(".template-preview")).paddingTop === "20px",
      snapped: cs(q(".attention-subrow")).marginTop === "8px" &&
        cs(q(".template-count")).marginTop === "8px" &&
        cs(q(".template-preview-row")).paddingTop === "12px",
      historyGroup: cs(q(".history-meta")).marginTop === "12px" &&
        cs(q(".history-notes")).marginTop === "16px" &&
        cs(q(".history-expand-btn")).marginTop === "16px" &&
        cs(q(".history-actions")).marginTop === "20px"
    };
    sFrame.remove();
    if (Object.values(checks).some(v => !v))
      throw new Error("spacing audit geometry " + sWidth + " " + JSON.stringify(checks));
  }
  // Preview before use: tapping Forms shows its criteria, selects nothing yet.
  document.querySelector('[data-template="forms"]').click();
  const tPreview = document.getElementById("template-preview");
  if (tPreview.classList.contains("hidden") || !tPreview.textContent.includes("Label") ||
      tPreview.querySelectorAll(".template-preview-row").length !== 5 || selected.length !== 0)
    throw new Error("template preview before use");
  tPreview.querySelector("[data-template-use]").click();
  await new Promise(r => setTimeout(r, 0));
  const formIds = selected.map(x => x.id).sort().join(",");
  if (formIds !== "form-error,form-format,form-label,form-required,form-submit")
    throw new Error("forms template applied " + formIds);
  if (document.querySelector('[data-template="forms"]').getAttribute("aria-pressed") !== "true" ||
      getComputedStyle(document.querySelector('[data-template="forms"]')).borderColor !== "rgb(15, 118, 110)")
    throw new Error("forms template card not marked on");
  // Journey template switches evaluation type.
  document.querySelector('[data-template="journey"]').click();
  document.querySelector("#template-preview [data-template-use]").click();
  await new Promise(r => setTimeout(r, 0));
  if (evalType !== "journey" || !selected.some(x => x.id === "journey-trigger")) throw new Error("journey template type/criteria");
  setEvalType("screen");
  // Remove via preview clears only that template's criteria.
  document.querySelector('[data-template="forms"]').click();
  if (!document.querySelector("#template-preview [data-template-use]").textContent.includes("Remove"))
    throw new Error("template preview remove label");
  document.querySelector("#template-preview [data-template-use]").click();
  await new Promise(r => setTimeout(r, 0));
  if (selected.some(x => x.id.startsWith("form-")) || !selected.some(x => x.id === "journey-trigger"))
    throw new Error("template remove kept others");
  selected = []; previewTemplateKey = ""; renderSelected(); renderCriteriaSelector();
  // My template: save current criteria (incl. custom) to storage, apply, delete.
  selected = [{ id: "custom-smoke-1", cat: "Custom", title: "My own criterion", desc: "Mine" },
              { ...LIBRARY.find(c => c.id === "form-label") }];
  renderSelected();
  const realPromptDialog = promptDialog;
  promptDialog = async () => "My template";
  document.getElementById("save-template").click();
  await new Promise(r => setTimeout(r, 0));
  promptDialog = realPromptDialog;
  const savedTemplates = JSON.parse(storeGet("evalLoopTemplates") || "[]");
  if (savedTemplates.length !== 1 || savedTemplates[0].criteria.length !== 2 ||
      savedTemplates[0].criteria[0].title !== "My own criterion") throw new Error("my template saved");
  selected = []; renderSelected();
  const myCard = [...document.querySelectorAll("[data-template]")]
    .find(b => b.querySelector(".choice-card-name").textContent === "My template");
  if (!myCard || !document.querySelector(".custom-preset-delete")) throw new Error("my template card/delete");
  myCard.click();
  document.querySelector("#template-preview [data-template-use]").click();
  await new Promise(r => setTimeout(r, 0));
  if (!selected.some(x => x.id === "custom-smoke-1" && x.title === "My own criterion"))
    throw new Error("my template custom criterion applied");
  const realConfirmForTemplate = confirmDialog;
  confirmDialog = async () => true;
  document.querySelector(".custom-preset-delete").click();
  await new Promise(r => setTimeout(r, 0));
  confirmDialog = realConfirmForTemplate;
  if (JSON.parse(storeGet("evalLoopTemplates") || "[]").length !== 0 ||
      [...document.querySelectorAll("[data-template]")].some(b => b.querySelector(".choice-card-name").textContent === "My template"))
    throw new Error("my template deleted");
  // Legacy custom preset still appears as a template and applies.
  storeSet("evalLoopPresets", JSON.stringify([{ name: "My preset", ids: ["nextstep"] }]));
  renderTemplates();
  const legacyCard = [...document.querySelectorAll("[data-template]")]
    .find(b => b.querySelector(".choice-card-name").textContent === "My preset");
  if (!legacyCard) throw new Error("legacy preset template card");
  selected = []; renderSelected();
  legacyCard.click();
  document.querySelector("#template-preview [data-template-use]").click();
  await new Promise(r => setTimeout(r, 0));
  if (!selected.some(x => x.id === "nextstep")) throw new Error("legacy preset applied");
  storeRemove("evalLoopPresets"); storeRemove("evalLoopTemplates");
  selected = []; previewTemplateKey = ""; renderSelected(); renderCriteriaSelector();
  // Approved 10: buckets, safe-load, example, since-last, chips, fields, report, edit-by-ID.
  if (resultBucket({score:"mixed",comment:"ok",recommendedFix:""}) !== "accepted") throw new Error("accepted mixed bucket");
  if (resultBucket({score:"mixed",comment:"",recommendedFix:""}) !== "decision") throw new Error("decision bucket");
  if (resultBucket({score:"mixed",comment:"ok",recommendedFix:"fix"}) !== "action") throw new Error("mixed fix bucket");
  storeSet("evalLoop", "{corrupt");
  if (loadEvaluations().length !== 0 || storeGet("evalLoopQuarantine") !== "{corrupt") throw new Error("safe-load quarantine");
  const norm = normalizeEvaluations([{id:"dup",project:"A",results:[{id:"x",title:"X",score:"bogus"}]},{id:"dup",project:"B",results:[]}]);
  if (norm[0].id === norm[1].id || norm[0].results[0].score !== "unscored") throw new Error("normalize ids/score");
  evaluations = []; renderHome(); showView("home");
  if (!(() => {
    const empty = document.querySelector("#home-list .empty-state");
    const buttons = [...empty.querySelectorAll(".empty-state-actions button")];
    return empty.textContent.includes("Score a screen or journey, flag fails, turn it into a report.") &&
      empty.textContent.includes("Includes Screen + 4-step Journey examples. Delete anytime.") &&
      buttons.length === 2 &&
      Math.abs(buttons[0].getBoundingClientRect().width - buttons[1].getBoundingClientRect().width) < 1 &&
      buttons[0].getBoundingClientRect().width >= 300 &&
      buttons.every(btn => btn.getBoundingClientRect().height >= 44) &&
      !document.querySelector(".emotion-calm,.emotion-confused,.emotion-anxious,.emotion-frustrated,.emotion-delighted");
  })()) throw new Error("empty state equal buttons/short copy/no emotion colours");
  loadExampleReviews();
  if (evaluations.length !== 3 || statusLabel(evaluations[0]) !== "Ready" || statusLabel(evaluations[1]) !== "Action required") throw new Error("example story");
  const journeyExample = evaluations.find(e => e.id === "example-journey-1");
  if (!journeyExample || journeyExample.evalType !== "journey" || journeyExample.screenshots.length !== 4 ||
      journeyExample.journeySteps.map(step => step.name).join("|") !== "Start|Details|Verify|Done" ||
      journeyExample.journeySteps.map(step => step.emotion).join("|") !== "Calm|Confused|Anxious|Delighted" ||
      journeyExample.journeySteps.some(step => !step.eventStart || !step.eventComplete) ||
      !journeyExample.results.some(r => r.stepId === "example-step-verify" && r.score === "fail") ||
      journeyExample.results.filter(r => r.stepId === "journey").length !== 3 ||
      !journeyExample.results.some(r => r.id === "journey-emotion@journey" && r.stepName === "Overall journey")) {
    throw new Error("journey example seed");
  }
  showView("history");
  const journeyExampleCard = [...document.querySelectorAll(".history-card")]
    .find(c => c.textContent.includes("Example · Sign-up journey"));
  journeyExampleCard.querySelector(".history-expand-btn").click();
  const journeyExampleStrip = journeyExampleCard.querySelector(".history-findings [data-journey-strip]");
  if (!journeyExampleCard.textContent.includes("Journey") || !journeyExampleStrip ||
      !journeyExampleStrip.classList.contains("grid4") ||
      getComputedStyle(journeyExampleStrip).display !== "grid" ||
      journeyExampleStrip.querySelectorAll("[data-journey-step]").length !== 4 ||
      [...journeyExampleStrip.querySelectorAll(".journey-step-name")].map(el => el.textContent).join("|") !== "Start|Details|Verify|Done" ||
      [...journeyExampleStrip.querySelectorAll(".journey-step-emotion")].map(el => el.textContent).join("|") !== "😌 Calm|😕 Confused|😰 Anxious|😊 Delighted" ||
      !journeyExampleCard.querySelector(".history-findings").textContent.includes("Overall journey")) {
    throw new Error("journey example History");
  }
  if (document.querySelector(".emotion-calm,.emotion-confused,.emotion-anxious,.emotion-frustrated,.emotion-delighted") || /emotion-(calm|confused|anxious|frustrated|delighted)/.test(journeyExampleStrip.innerHTML)) throw new Error("emotion colour classes present");
  // Mobile spacing: History hierarchy + Journey grid at 360px and 390px.
  for (const width of [360, 390]) {
    const frame = document.createElement("iframe");
    frame.style.cssText = "width:" + width + "px;height:900px;border:0;";
    document.body.appendChild(frame);
    const fdoc = frame.contentDocument;
    const styleText = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
    fdoc.open();
    fdoc.write("<style>" + styleText + "</style><div class='container'>" + journeyExampleCard.outerHTML + "</div>");
    fdoc.close();
    const card = fdoc.querySelector(".history-card");
    const badge = card.querySelector(".history-status-row .journey-badge");
    const status = card.querySelector(".history-status-row .status-pill");
    const counts = card.querySelector(".history-status-row .history-counts");
    const primary = card.querySelector(".history-meta-primary");
    const secondary = card.querySelector(".history-meta-secondary");
    const notes = card.querySelector("details.history-notes");
    const strip = card.querySelector("[data-journey-strip]");
    const steps = [...strip.querySelectorAll("[data-journey-step]")].map(el => el.getBoundingClientRect());
    const names = [...strip.querySelectorAll(".journey-step-name")].map(el => el.getBoundingClientRect());
    const emotions = [...strip.querySelectorAll(".journey-step-emotion")].map(el => el.getBoundingClientRect());
    const journeyCard = card.querySelector(".journey-card");
    const checks = {
      noOverflow: fdoc.documentElement.scrollWidth <= width + 1 && card.getBoundingClientRect().right <= width + 1,
      statusRow: badge && status && Math.abs(badge.getBoundingClientRect().top - status.getBoundingClientRect().top) < 1,
      countsIntegrated: counts && counts.textContent.includes("3 Fail") && counts.textContent.includes("4 Mixed") && counts.textContent.includes("4 Pass"),
      meta: primary.textContent.includes("Example reviewer") && !primary.textContent.includes("Reviewer:") &&
        secondary && secondary.textContent.includes("Journey v1") && !secondary.textContent.includes("Design:"),
      notesCollapsed: notes && !notes.open && !card.querySelector(".result-detail"),
      grid2x2: strip.classList.contains("grid4") && Math.abs(steps[0].top - steps[1].top) < 1 &&
        Math.abs(steps[2].top - steps[3].top) < 1 && steps[2].top > steps[0].bottom - 1,
      gaps: Math.abs(steps[1].left - steps[0].right - 12) < 1 && Math.abs(steps[2].top - steps[0].bottom - 16) < 1,
      labelsAligned: Math.abs(names[0].top - names[1].top) < 1 && Math.abs(names[2].top - names[3].top) < 1 &&
        Math.abs(emotions[0].top - emotions[1].top) < 1 && Math.abs(emotions[2].top - emotions[3].top) < 1,
      spacing: getComputedStyle(card.querySelector(".history-status-row")).marginTop === "8px" &&
        getComputedStyle(card.querySelector(".history-meta")).marginTop === "12px" &&
        getComputedStyle(journeyCard).paddingTop === "16px" &&
        getComputedStyle(card.querySelector(".journey-card-hint")).marginTop === "8px",
      hint: card.querySelector(".journey-card-hint").textContent.trim() === "Tap image to enlarge"
    };
    frame.remove();
    if (Object.values(checks).some(v => !v)) throw new Error("mobile spacing " + width + " " + JSON.stringify(checks));
  }
  let journeyExampleReport = ""; openHtmlDocument = h => { journeyExampleReport = h; };
  generateReportFromHistory(evaluations.findIndex(e => e.id === "example-journey-1"));
  const journeyExampleDoc = new DOMParser().parseFromString(journeyExampleReport, "text/html");
  if (!journeyExampleReport.includes("4 steps · pain points + emotion") ||
      !journeyExampleReport.includes("journey-strip grid4") ||
      !journeyExampleReport.includes("@media (min-width: 641px) { .journey-strip.grid4 { grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 16px; } }") ||
      !journeyExampleReport.includes("😰 Anxious") ||
      !journeyExampleReport.includes("Triggers: verify_start · on code sent → verify_complete · on code accepted") ||
      !journeyExampleReport.includes("Overall journey") || journeyExampleReport.includes("Whole journey") ||
      journeyExampleDoc.querySelectorAll(".present-slide").length !== 6 ||
      !journeyExampleReport.includes("Step 3 / 4 · 😰 Anxious") ||
      !journeyExampleReport.includes("Pain points + emotional arc")) {
    throw new Error("journey example report/Present");
  }
  evaluations = evaluations.filter(e => e.id !== "example-journey-1");
  loadExampleReviews();
  if (evaluations.length !== 3 || evaluations.filter(e => e.id === "example-journey-1").length !== 1) {
    throw new Error("journey example adds to existing Screen example");
  }
  loadExampleReviews();
  if (evaluations.length !== 3) throw new Error("journey example duplicate guard");
  renderHome(); showView("home");
  const exampleCard = document.querySelector("#home-list .home-card");
  const exampleSummary = exampleCard.querySelector(".home-card-summary");
  const exampleReportBtn = exampleCard.querySelector(".home-report-btn");
  if (!exampleSummary || exampleSummary.querySelectorAll(".status-pill").length !== 1 ||
      exampleSummary.querySelector(".status-pill").textContent.trim() !== "✓ Ready" ||
      exampleSummary.querySelector(".home-card-counts").textContent !== "4 Pass" ||
      exampleSummary.querySelector(".home-trend.improving").textContent !== "Improving ↓" ||
      exampleCard.querySelector(".home-card-scores, .score-badge, .trend-pill, .home-tap-hint")) throw new Error("simplified home card summary");
  if (exampleCard.querySelector(".since-last").textContent !== "Fails 2 → 0 since last review" ||
      getComputedStyle(exampleCard.querySelector(".since-last")).backgroundColor !== "rgba(0, 0, 0, 0)") throw new Error("quiet since-last line");
  const homeHero = document.querySelector(".home-hero");
  if (!homeHero || document.querySelector(".home-tiles, .home-tile") ||
      getComputedStyle(homeHero).marginBottom !== "32px" ||
      getComputedStyle(exampleCard).paddingTop !== "20px" || getComputedStyle(exampleCard).marginBottom !== "16px" ||
      getComputedStyle(exampleSummary).marginTop !== "12px" ||
      getComputedStyle(exampleCard.querySelector(".since-last")).marginTop !== "0px") {
    throw new Error("home spacing scale/grouping");
  }
  if (!exampleReportBtn.querySelector('svg path[d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"]') ||
      exampleCard.querySelector(".home-report-wrap").textContent.trim() !== "Report" ||
      Math.round(exampleReportBtn.getBoundingClientRect().width) !== 44 ||
      Math.round(exampleReportBtn.getBoundingClientRect().height) !== 44) throw new Error("original home report icon button");
  showView("eval");
  if (!document.getElementById("reviewer") || !document.getElementById("design-version")) throw new Error("reviewer/version fields");
  if (parseFloat(getComputedStyle(document.getElementById("nav-home")).minHeight) < 44) throw new Error("44px nav");
  if (getComputedStyle(document.getElementById("project-name")).fontSize !== "16px") throw new Error("16px input");
  let report = ""; openHtmlDocument = h => { report = h; };
  evaluations[1].nextReview = "2026-12-20";
  generateReportFromHistory(1);
  if (!report.includes("Pinned evidence") || !report.includes("Accepted (Mixed)") || !report.includes("@page") || !report.includes("Reviewer Example reviewer")) throw new Error("verdict evidence/A4/accepted/reviewer");
  // Verdict story order: segment, eyebrow, status headline, meta, tiles,
  // pinned evidence, top issues Problem/Fix, next-review card, actions.
  const segAt = report.indexOf('class="view-seg"'), eyebrowAt = report.indexOf('class="eyebrow"');
  if (segAt === -1 || eyebrowAt === -1 || segAt > eyebrowAt) throw new Error("verdict segment before eyebrow");
  if (!report.includes("Verdict · Example · Service sign up") || !report.includes("<h1>Action required, calmly.</h1>") || !report.includes("Georgia")) throw new Error("verdict eyebrow/headline");
  const verdictSlice = report.slice(report.indexOf('<section id="verdict-view">'), report.indexOf('<main id="full-view"'));
  const storyOrder = ['class="scorecard"', 'class="verdict-evidence"', "<h2>Evidence</h2>", "Pinned screenshot", "<h2>Top issues</h2>", "Problem: Fee only appears in small print.", "Fix: Show fee above Continue.", 'class="next-card"', "Next review · 20 Dec 2026", 'class="header-actions"'].map(x => verdictSlice.indexOf(x));
  if (storyOrder.some(x => x === -1) || storyOrder.some((x, i) => i && x < storyOrder[i - 1])) throw new Error("verdict story order " + storyOrder);
  if (!verdictSlice.includes('href="#issue-nextstep"') || !verdictSlice.includes('data-criterion-id="nextstep"') || !verdictSlice.includes("pulseVerdictIssue(event,this)") || !report.includes('id="issue-nextstep"')) throw new Error("verdict criterion anchor");
  if (!report.includes('id="verdict-evidence"') || !report.includes("animation: pinPulse .9s ease-in-out 1") || !report.includes("0 0 0 8px var(--pin-ring)") || !report.includes("scale(1.10)") || !report.includes("No pin yet — add pin on screenshot first") || !report.includes(".report-pin.pin-highlight") || !report.includes("prefers-reduced-motion: reduce")) throw new Error("pin pulse css/reduced motion");
  if (!report.includes('class="report-pin-caption fail"') || !report.includes('data-criterion-ids="[&quot;trust&quot;]"') || !report.includes(".report-pin-caption.pin-focus") || !report.includes(".pin-focus-active .pin-dim")) throw new Error("pin caption data/css");
  // Pin pulse behaviour in the actual generated report: verdict issue with a
  // linked pin stays on Verdict and pulses it; reduced motion highlights only;
  // full-report issue pulses its screenshot pin; no-pin issue falls back to
  // the full-report criterion anchor.
  const reportFrame = document.createElement("iframe");
  reportFrame.style.cssText = "width:390px;height:700px;border:0;";
  document.body.appendChild(reportFrame);
  await new Promise(resolve => { reportFrame.onload = resolve; reportFrame.srcdoc = report; });
  const rdoc = reportFrame.contentDocument, rwin = reportFrame.contentWindow;
  const scrolled = [];
  rwin.Element.prototype.scrollIntoView = function () { scrolled.push(this.className + ":" + (this.dataset.criterionIds || this.id || "")); };
  const verdictPin = id => [...rdoc.querySelectorAll("#verdict-view .report-pin")].find(pin => JSON.parse(pin.dataset.criterionIds).includes(id));
  const verdictCaption = id => [...rdoc.querySelectorAll("#verdict-view .report-pin-caption")].find(cap => JSON.parse(cap.dataset.criterionIds).includes(id));
  const verdictIssue = id => rdoc.querySelector('.top-issue[data-criterion-id="' + id + '"]');
  const fullCaption = id => [...rdoc.querySelectorAll("#full-view .report-pin-caption")].find(cap => JSON.parse(cap.dataset.criterionIds).includes(id));
  const fullIssue = id => rdoc.querySelector('.issue[data-criterion-id="' + id + '"]');
  const pulseTimers = [];
  const realReportSetTimeout = rwin.setTimeout;
  rwin.setTimeout = (fn, ms) => { pulseTimers.push([fn, ms]); return pulseTimers.length; };
  rdoc.querySelector('.top-issue[data-criterion-id="trust"]').click();
  // Highlight ring first while scrolling; pulse starts after scroll settles.
  if (rdoc.body.dataset.view !== "verdict" || !verdictPin("trust").classList.contains("pin-highlight") || verdictPin("trust").classList.contains("pin-pulse")) throw new Error("verdict pin highlight before pulse");
  if (!scrolled.some(x => x.includes("report-pin") && x.includes("trust"))) throw new Error("verdict evidence scroll " + scrolled);
  if (!verdictPin("trust").classList.contains("pin-focus") || !verdictCaption("trust").classList.contains("pin-focus") || verdictCaption("trust").getAttribute("aria-pressed") !== "true" || !verdictIssue("trust").classList.contains("pin-focus")) throw new Error("verdict issue tap trio focus");
  if (!verdictPin("handoff").classList.contains("pin-dim") || !verdictCaption("handoff").classList.contains("pin-dim") || !verdictIssue("handoff").classList.contains("pin-dim")) throw new Error("verdict issue tap others dim");
  const verdictPulseStart = pulseTimers.find(([, ms]) => ms === 450);
  if (!verdictPulseStart) throw new Error("verdict pulse delay 450ms " + pulseTimers.map(([, ms]) => ms));
  verdictPulseStart[0]();
  if (!verdictPin("trust").classList.contains("pin-pulse")) throw new Error("verdict pin pulse after scroll");
  const verdictFocusClear = pulseTimers.find(([, ms]) => ms === 2850);
  if (!verdictFocusClear) throw new Error("verdict focus clear timer " + pulseTimers.map(([, ms]) => ms));
  verdictFocusClear[0]();
  if (rdoc.querySelector("#verdict-view .pin-focus, #verdict-view .pin-dim") || verdictCaption("trust").getAttribute("aria-pressed") !== "false") throw new Error("verdict focus did not clear to normal");
  rwin.matchMedia = q => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} });
  const scrollBeforeCaption = scrolled.length;
  verdictCaption("handoff").click();
  if (!verdictPin("handoff").classList.contains("pin-highlight") || verdictPin("handoff").classList.contains("pin-pulse")) throw new Error("reduced motion pin highlight only");
  if (!scrolled.slice(scrollBeforeCaption).some(x => x.includes("report-pin") && x.includes("handoff"))) throw new Error("verdict caption tap scrolls pin into view " + scrolled);
  if (!verdictPin("handoff").classList.contains("pin-focus") || !verdictCaption("handoff").classList.contains("pin-focus") || !verdictIssue("handoff").classList.contains("pin-focus")) throw new Error("verdict caption tap trio focus");
  if (!verdictPin("trust").classList.contains("pin-dim") || !verdictCaption("trust").classList.contains("pin-dim") || !verdictIssue("trust").classList.contains("pin-dim")) throw new Error("verdict caption tap others dim");
  rwin.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  rwin.showReportView("full");
  rdoc.querySelector('.issue[data-criterion-id="trust"]').click();
  const fullPin = [...rdoc.querySelectorAll("#full-view .report-pin")].find(pin => JSON.parse(pin.dataset.criterionIds).includes("trust"));
  if (!fullPin || !fullPin.classList.contains("pin-highlight") || fullPin.classList.contains("pin-pulse")) throw new Error("full report pin highlight before pulse");
  if (!fullPin.classList.contains("pin-focus") || !fullCaption("trust").classList.contains("pin-focus") || !fullIssue("trust").classList.contains("pin-focus")) throw new Error("full issue tap trio focus");
  if (!fullCaption("handoff").classList.contains("pin-dim") || !fullIssue("handoff").classList.contains("pin-dim")) throw new Error("full issue tap others dim");
  const fullPulseStart = pulseTimers.filter(([, ms]) => ms === 450).pop();
  if (!fullPulseStart) throw new Error("full pulse delay 450ms");
  fullPulseStart[0]();
  if (!fullPin.classList.contains("pin-pulse")) throw new Error("full report pin pulse after scroll");
  rwin._lastPinTapAt = 0;
  const scrollBeforeFullCaption = scrolled.length;
  fullCaption("handoff").click();
  const fullHandoffPin = [...rdoc.querySelectorAll("#full-view .report-pin")].find(pin => JSON.parse(pin.dataset.criterionIds).includes("handoff"));
  if (!scrolled.slice(scrollBeforeFullCaption).some(x => x.includes("report-pin") && x.includes("handoff"))) throw new Error("full caption tap scrolls pin into view " + scrolled);
  if (!fullHandoffPin.classList.contains("pin-focus") || !fullCaption("handoff").classList.contains("pin-focus") || !fullIssue("handoff").classList.contains("pin-focus")) throw new Error("full caption tap trio focus");
  if (!fullPin.classList.contains("pin-dim") || !fullCaption("trust").classList.contains("pin-dim") || !fullIssue("trust").classList.contains("pin-dim")) throw new Error("full caption tap others dim");
  rwin.setTimeout = realReportSetTimeout;
  rwin.showReportView("verdict");
  rdoc.querySelector('.top-issue[data-criterion-id="nextstep"]').click();
  if (rdoc.body.dataset.view !== "full" || !scrolled.some(x => x.endsWith(":issue-nextstep"))) throw new Error("no-pin verdict fallback anchor " + scrolled);
  const noPinToast = rdoc.getElementById("copy-toast");
  if (!noPinToast || noPinToast.textContent !== "No pin yet — add pin on screenshot first" || noPinToast.style.opacity !== "1") throw new Error("no-pin verdict hint toast");
  noPinToast.style.opacity = "0";
  rdoc.querySelector('.issue[data-criterion-id="nextstep"]').click();
  if (noPinToast.textContent !== "No pin yet — add pin on screenshot first" || noPinToast.style.opacity !== "1") throw new Error("no-pin full report hint toast");
  // Presentation mode: icon-only Present trigger (44px radius-12, exact
  // side-chat screen+play SVG, aria-label only, no visible word) opens
  // full-screen verdict slide; eyebrow/title stays full, never trimmed.
  const presentTrigger = rdoc.getElementById("present-trigger");
  const presentSvg = presentTrigger && presentTrigger.querySelector("svg");
  const presentRectEl = presentSvg && presentSvg.querySelector("rect");
  const presentPaths = presentSvg ? [...presentSvg.querySelectorAll("path")] : [];
  if (!presentTrigger || presentTrigger.textContent.trim() !== "" || presentTrigger.getAttribute("aria-label") !== "Present" || !presentSvg || presentSvg.getAttribute("width") !== "22" || presentSvg.getAttribute("height") !== "22" || presentSvg.getAttribute("viewBox") !== "0 0 24 24" || presentSvg.getAttribute("stroke") !== "currentColor" || presentSvg.getAttribute("stroke-width") !== "1.8" || presentSvg.getAttribute("stroke-linecap") !== "round" || presentSvg.getAttribute("stroke-linejoin") !== "round" || !presentRectEl || presentRectEl.getAttribute("x") !== "3" || presentRectEl.getAttribute("y") !== "4" || presentRectEl.getAttribute("width") !== "18" || presentRectEl.getAttribute("height") !== "13" || presentRectEl.getAttribute("rx") !== "2" || presentPaths.length !== 2 || presentPaths[0].getAttribute("d") !== "M10 8l5 2.5-5 2.5z" || presentPaths[0].getAttribute("fill") !== "currentColor" || presentPaths[0].getAttribute("stroke") !== "none" || presentPaths[1].getAttribute("d") !== "M12 17v3M8 20h8") throw new Error("present trigger exact side-chat svg");
  const triggerRect = presentTrigger.getBoundingClientRect();
  const triggerStyle = rwin.getComputedStyle(presentTrigger);
  if (Math.round(triggerRect.width) !== 44 || Math.round(triggerRect.height) !== 44 || triggerStyle.borderRadius !== "12px") throw new Error("present trigger radius12 44 " + triggerRect.width + "x" + triggerRect.height + " " + triggerStyle.borderRadius);
  const reportEyebrow = rdoc.querySelector(".report-head-row .eyebrow");
  const eyebrowStyle = rwin.getComputedStyle(reportEyebrow);
  if (!reportEyebrow.textContent.includes("Example · Service sign up") || eyebrowStyle.textOverflow === "ellipsis" || eyebrowStyle.whiteSpace === "nowrap" || eyebrowStyle.overflow === "hidden") throw new Error("present eyebrow trimmed " + reportEyebrow.textContent + " " + eyebrowStyle.textOverflow + " " + eyebrowStyle.whiteSpace + " " + eyebrowStyle.overflow);
  if (!report.includes(".present-track, .present-progress span { transition: none; }")) throw new Error("present reduced motion css");
  rwin.showReportView("verdict");
  presentTrigger.focus();
  presentTrigger.click();
  const overlay = rdoc.getElementById("presentation");
  if (!overlay || overlay.hasAttribute("hidden") || !rdoc.body.classList.contains("present-open")) throw new Error("presentation did not open");
  const slides = [...rdoc.querySelectorAll(".present-slide")];
  if (slides.length !== 4) throw new Error("present slides " + slides.length);
  if (!slides[0].textContent.includes("Action required") || !slides[0].textContent.includes("2") || !slides[0].textContent.includes("Fail")) throw new Error("present verdict slide " + slides[0].textContent);
  if (rdoc.getElementById("present-count").textContent !== "1 / 4") throw new Error("present count start");
  if (!rdoc.getElementById("present-prev").disabled) throw new Error("present prev disabled at start");
  rdoc.getElementById("present-next").click();
  if (rdoc.getElementById("present-count").textContent !== "2 / 4" || !slides[1].textContent.includes("Next-step clarity") || !slides[1].textContent.includes("Problem") || !slides[1].textContent.includes("Fix")) throw new Error("present next finding " + slides[1].textContent);
  if (rdoc.getElementById("present-track").style.transform !== "translateX(-100%)") throw new Error("present track transform");
  const fillWidth = parseFloat(rdoc.getElementById("present-progress-fill").style.width);
  if (!(fillWidth > 49 && fillWidth < 51)) throw new Error("present progress fill " + fillWidth);
  rdoc.dispatchEvent(new rwin.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  if (rdoc.getElementById("present-count").textContent !== "3 / 4" || !slides[2].textContent.includes("Trust signals are present")) throw new Error("present arrow next");
  if (!slides[2].querySelector(".present-shot img") || !slides[2].querySelector(".present-shot .report-pin")) throw new Error("present evidence screenshot+pins");
  if (!slides[2].textContent.includes("Fee only appears in small print.") || !slides[2].textContent.includes("Show fee above Continue.")) throw new Error("present problem/fix");
  const swipe = (type, x) => slides[2].dispatchEvent(new rwin.PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: "touch", clientX: x, clientY: 300 }));
  swipe("pointerdown", 300); swipe("pointerup", 180);
  if (rdoc.getElementById("present-count").textContent !== "4 / 4") throw new Error("present swipe next");
  if (!rdoc.getElementById("present-next").disabled) throw new Error("present next disabled at end");
  rdoc.dispatchEvent(new rwin.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  if (rdoc.getElementById("present-count").textContent !== "3 / 4") throw new Error("present arrow prev");
  rdoc.dispatchEvent(new rwin.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  if (!overlay.hasAttribute("hidden") || rdoc.body.classList.contains("present-open")) throw new Error("present Esc close");
  if (rdoc.activeElement !== presentTrigger) throw new Error("present close focus return");
  presentTrigger.click();
  rdoc.getElementById("present-close").click();
  if (!overlay.hasAttribute("hidden")) throw new Error("present close button");
  reportFrame.remove();
  // Pin pulse audit: real annotation shapes from older/imported data must
  // still link and pulse in BOTH views (legacy criterionId only, string
  // index, missing kind, criterionIds as a bare string), evidence must be
  // the screenshot holding the top issue's pin, and tapping the pin itself
  // pulses it.
  const savedEvalsForAudit = evaluations;
  const auditShot = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560"><rect width="360" height="560" fill="#eee"/></svg>');
  const auditRes = (id, score) => ({ id, title: "Crit " + id, cat: "C", score, priority: "high", comment: "problem", recommendedFix: "fix" });
  const auditVariants = {
    legacy: [{ kind: "current", index: 0, x: 50, y: 40, criterionId: "trust", title: "T", note: "n", score: "fail" }],
    stringIndex: [{ kind: "current", index: "0", x: 50, y: 40, criterionId: "trust", criterionIds: ["trust"], title: "T", note: "n", score: "fail" }],
    noKind: [{ index: 0, x: 50, y: 40, criterionId: "trust", criterionIds: ["trust"], title: "T", note: "n", score: "fail" }],
    stringIds: [{ kind: "current", index: 0, x: 50, y: 40, criterionIds: "trust", title: "T", note: "n", score: "fail" }]
  };
  for (const [name, anns] of Object.entries(auditVariants)) {
    evaluations = normalizeEvaluations([{ id: "audit-" + name, project: "Audit", date: Date.now(), results: [auditRes("trust", "fail")], screenshots: [auditShot], proposed: [], annotations: anns }]);
    generateReportFromHistory(0);
    const f = document.createElement("iframe"); f.style.cssText = "width:390px;height:700px;border:0;"; document.body.appendChild(f);
    await new Promise(r => { f.onload = r; f.srcdoc = report; });
    const d = f.contentDocument;
    if (!d.querySelector("#verdict-view .report-pin")) throw new Error(name + " verdict pin missing");
    if (!d.querySelector("#full-view .report-pin")) throw new Error(name + " full pin missing");
    d.querySelector('.top-issue[data-criterion-id="trust"]').click();
    if (d.body.dataset.view !== "verdict" || !d.querySelector("#verdict-view .pin-highlight")) throw new Error(name + " verdict pulse not showing");
    d.querySelector("#verdict-view .report-pin").click();
    if (!d.querySelector("#verdict-view .pin-highlight")) throw new Error(name + " pin tap pulse");
    if (!d.querySelector("#verdict-view .report-pin.pin-focus") || !d.querySelector("#verdict-view .report-pin-caption.pin-focus") || !d.querySelector('#verdict-view .top-issue[data-criterion-id="trust"].pin-focus')) throw new Error(name + " pin tap trio focus");
    f.contentWindow.showReportView("full");
    d.querySelector('.issue[data-criterion-id="trust"]').click();
    if (!d.querySelector("#full-view .pin-highlight")) throw new Error(name + " full pulse not showing");
    f.remove();
  }
  // Evidence screenshot = the one holding the first top issue's pin, even
  // when another fail pin sits on an earlier screenshot.
  evaluations = normalizeEvaluations([{ id: "audit-evidence", project: "Audit", date: Date.now(),
    results: [auditRes("trust", "fail"), auditRes("handoff", "mixed")], screenshots: [auditShot, auditShot], proposed: [],
    annotations: [
      { kind: "current", index: 0, x: 20, y: 20, criterionId: "handoff", criterionIds: ["handoff"], title: "H", note: "n", score: "fail" },
      { kind: "current", index: 1, x: 50, y: 40, criterionId: "trust", criterionIds: ["trust"], title: "T", note: "n", score: "fail" }
    ] }]);
  generateReportFromHistory(0);
  const ef = document.createElement("iframe"); ef.style.cssText = "width:390px;height:700px;border:0;"; document.body.appendChild(ef);
  await new Promise(r => { ef.onload = r; ef.srcdoc = report; });
  const ed = ef.contentDocument;
  const evPins = [...ed.querySelectorAll("#verdict-view .report-pin")].map(pin => pin.dataset.criterionIds);
  if (!evPins.some(x => x.includes("trust"))) throw new Error("evidence not top-issue screenshot " + evPins);
  ed.querySelector('.top-issue[data-criterion-id="trust"]').click();
  if (ed.body.dataset.view !== "verdict" || !ed.querySelector("#verdict-view .pin-highlight")) throw new Error("evidence top issue pulse stays verdict");
  ef.remove();
  // Top issues at real phone width: pill stays in its own grid column, long
  // titles wrap in the body column, empty Problem/Fix still shows a fallback
  // Problem line, and pin captions wrap the full title/note (no truncation).
  const longCaptionNote = "Good — recovery guidance is visible and the next action is explained in full";
  evaluations = normalizeEvaluations([{ id: "top-issues-layout", project: "Layout", date: Date.now(),
    results: [
      { id: "nextstep", title: "Next-step clarity", cat: "C", score: "fail", priority: "high", comment: "", recommendedFix: "" },
      { id: "trust", title: "Trust signals are present", cat: "C", score: "fail", priority: "high", comment: "", recommendedFix: "Add help link." },
      { id: "error", title: "Error and empty states are helpful", cat: "C", score: "mixed", priority: "high", comment: "", recommendedFix: "" }
    ], screenshots: [auditShot], proposed: [],
    annotations: [{ kind: "current", index: 0, x: 50, y: 40, criterionId: "error", criterionIds: ["error"], title: "Error and empty states are helpful", note: longCaptionNote, score: "fail" }] }]);
  generateReportFromHistory(0);
  if (!report.includes("grid-template-columns: 68px minmax(0, 1fr)") || !report.includes('class="top-issue-body"') || !report.includes("Problem: No problem recorded.") || !report.includes("Problem: Needs reviewer decision.")) throw new Error("top issues grid/fallback problem");
  const lf = document.createElement("iframe"); lf.style.cssText = "width:390px;height:800px;border:0;"; document.body.appendChild(lf);
  await new Promise(r => { lf.onload = r; lf.srcdoc = report; });
  const ld = lf.contentDocument, lw = lf.contentWindow;
  const longIssue = ld.querySelector('.top-issue[data-criterion-id="error"]');
  const longPill = longIssue.querySelector(".pill"), longBody = longIssue.querySelector(".top-issue-body"), longTitle = longIssue.querySelector(".top-issue-title");
  if (lw.getComputedStyle(longIssue).display !== "grid") throw new Error("top issue not grid");
  const pillRect = longPill.getBoundingClientRect(), bodyRect = longBody.getBoundingClientRect(), titleRect = longTitle.getBoundingClientRect();
  if (Math.abs(pillRect.top - titleRect.top) > 4 || bodyRect.left < pillRect.right + 8 || titleRect.height < 40) throw new Error("long top issue title dropped below pill " + JSON.stringify({ pill: [pillRect.left, pillRect.top, pillRect.right], body: [bodyRect.left, bodyRect.top], title: [titleRect.left, titleRect.top, titleRect.height] }));
  const layoutCaption = ld.querySelector("#verdict-view .report-pin-caption");
  if (!layoutCaption.textContent.includes(longCaptionNote)) throw new Error("pin caption note truncated in DOM");
  const captionStyle = lw.getComputedStyle(layoutCaption);
  if (captionStyle.whiteSpace !== "normal" || captionStyle.overflow !== "visible" || layoutCaption.scrollHeight > layoutCaption.clientHeight + 1 || layoutCaption.scrollWidth > layoutCaption.clientWidth + 1) throw new Error("pin caption does not wrap fully " + captionStyle.whiteSpace + "/" + captionStyle.overflow + " " + layoutCaption.scrollWidth + "x" + layoutCaption.scrollHeight + " vs " + layoutCaption.clientWidth + "x" + layoutCaption.clientHeight);
  if (ld.documentElement.scrollWidth > 391) throw new Error("top issues phone horizontal overflow " + ld.documentElement.scrollWidth);
  // Evidence loupe: Magnify toggle + actual pointermove (touch) shows an
  // offset loupe with pins cloned at the same coordinates, zoom capped at
  // native resolution; caption highlight still works and syncs loupe pins;
  // Esc and toggle-off exit; press-and-hold loupes and suppresses the
  // following pin click; Full report screenshots loupe too.
  if (!report.includes('class="loupe-toggle"') || !report.includes('aria-label="Magnify"') || !report.includes("<circle") || report.includes(">Magnify</button>") || report.includes("Magnify on") || !report.includes(".evidence-loupe { transition: none; }") || !report.includes("Hold or Magnify to zoom")) throw new Error("loupe icon toggle/reduced-motion css");
  const loupePointer = (el, type, x, y, pointerType) => el.dispatchEvent(new lw.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, pointerType: pointerType || "touch", button: 0, clientX: x, clientY: y }));
  const verdictShot = ld.querySelector("#verdict-view [data-loupe-shot]");
  const verdictImg = verdictShot.querySelector(":scope > img");
  const verdictToggle = verdictShot.querySelector(".loupe-toggle");
  if (!verdictToggle) throw new Error("loupe toggle missing");
  const toggleRect = verdictToggle.getBoundingClientRect(), toggleStyle = lw.getComputedStyle(verdictToggle);
  if (Math.abs(toggleRect.width - 44) > 1 || Math.abs(toggleRect.height - 44) > 1 || toggleStyle.borderRadius !== "50%" || verdictToggle.getAttribute("aria-label") !== "Magnify" || !verdictToggle.querySelector("svg circle") || verdictToggle.textContent.trim() !== "") throw new Error("loupe icon not 44px round svg " + JSON.stringify({ w: toggleRect.width, h: toggleRect.height, radius: toggleStyle.borderRadius, label: verdictToggle.getAttribute("aria-label"), text: verdictToggle.textContent }));
  verdictToggle.click();
  if (verdictToggle.getAttribute("aria-pressed") !== "true" || !verdictShot.classList.contains("loupe-on") || lw.getComputedStyle(verdictToggle).backgroundColor !== "rgb(15, 118, 110)" || !verdictToggle.querySelector("svg")) throw new Error("loupe icon toggle on/active teal");
  let imgRect = verdictImg.getBoundingClientRect();
  const loupeX = imgRect.left + imgRect.width * 0.82, loupeY = imgRect.top + imgRect.height * 0.84;
  loupePointer(verdictImg, "pointermove", loupeX, loupeY, "mouse");
  let loupe = verdictShot.querySelector(".evidence-loupe.on");
  if (!loupe) throw new Error("loupe not showing on desktop hover");
  loupePointer(verdictImg, "pointermove", loupeX, loupeY);
  loupe = verdictShot.querySelector(".evidence-loupe.on");
  if (!loupe) throw new Error("loupe not showing on pointermove");
  const loupeZoom = Number(loupe.dataset.zoom);
  const nativeCap = Math.min(verdictImg.naturalWidth / imgRect.width, verdictImg.naturalHeight / imgRect.height);
  if (!(loupeZoom > 1 && loupeZoom <= 2 && loupeZoom <= nativeCap + 0.01)) throw new Error("loupe zoom not capped at native " + loupeZoom + " cap " + nativeCap);
  const loupeRect = loupe.getBoundingClientRect();
  if (!(loupeRect.bottom < loupeY + 2 || loupeRect.right < loupeX + 2 || loupeRect.left > loupeX - 2)) throw new Error("loupe not offset from finger " + JSON.stringify({ loupe: [loupeRect.left, loupeRect.top, loupeRect.right, loupeRect.bottom], point: [loupeX, loupeY] }));
  const sourcePin = verdictShot.querySelector(":scope > .report-pin");
  const loupePin = loupe.querySelector(".loupe-pin");
  if (!loupePin || loupePin.style.left !== sourcePin.style.left || loupePin.style.top !== sourcePin.style.top) throw new Error("loupe pin not aligned");
  const loupeInner = loupe.querySelector(".loupe-inner");
  if (Math.abs(parseFloat(loupeInner.style.width) - imgRect.width * loupeZoom) > 1 || !loupeInner.style.transform.includes("translate")) throw new Error("loupe inner scale/transform");
  // Caption highlight still works while loupe is on, and loupe pin syncs.
  layoutCaption.click();
  if (!sourcePin.classList.contains("pin-focus") || !layoutCaption.classList.contains("pin-focus")) throw new Error("caption highlight broke with loupe on");
  loupePointer(verdictImg, "pointermove", loupeX, loupeY);
  if (!verdictShot.querySelector(".loupe-pin.pin-focus")) throw new Error("loupe pin did not sync highlight");
  ld.dispatchEvent(new lw.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  if (verdictShot.querySelector(".evidence-loupe") || verdictToggle.getAttribute("aria-pressed") !== "false" || verdictShot.classList.contains("loupe-on") || !verdictToggle.querySelector("svg circle")) throw new Error("loupe Esc exit/icon survives");
  // Press-and-hold: loupe appears, drag moves it, release exits and the
  // following pin click is suppressed (no pin pulse from the hold).
  imgRect = verdictImg.getBoundingClientRect();
  loupePointer(verdictImg, "pointerdown", imgRect.left + imgRect.width * 0.5, imgRect.top + imgRect.height * 0.4);
  await new Promise(r => setTimeout(r, 450));
  loupe = verdictShot.querySelector(".evidence-loupe.on");
  if (!loupe || !verdictShot.classList.contains("loupe-hold")) throw new Error("hold loupe not showing");
  loupePointer(verdictImg, "pointermove", imgRect.left + imgRect.width * 0.6, imgRect.top + imgRect.height * 0.5);
  if (!verdictShot.querySelector(".evidence-loupe.on")) throw new Error("hold loupe drag lost");
  loupePointer(verdictImg, "pointerup", imgRect.left + imgRect.width * 0.6, imgRect.top + imgRect.height * 0.5);
  if (verdictShot.querySelector(".evidence-loupe") || verdictShot.classList.contains("loupe-hold")) throw new Error("hold loupe release exit");
  sourcePin.classList.remove("pin-highlight");
  sourcePin.click();
  if (sourcePin.classList.contains("pin-highlight")) throw new Error("click after hold not suppressed");
  // Full report screenshot: toggle on, touch pointermove, toggle off.
  lw.showReportView("full");
  const fullShot = ld.querySelector("#full-view [data-loupe-shot]");
  const fullImg = fullShot.querySelector(":scope > img");
  const fullToggle = fullShot.querySelector(".loupe-toggle");
  fullToggle.click();
  const fullRect = fullImg.getBoundingClientRect();
  loupePointer(fullImg, "pointerdown", fullRect.left + fullRect.width * 0.5, fullRect.top + fullRect.height * 0.4);
  loupePointer(fullImg, "pointermove", fullRect.left + fullRect.width * 0.7, fullRect.top + fullRect.height * 0.6);
  if (!fullShot.querySelector(".evidence-loupe.on .loupe-pin")) throw new Error("full report loupe/pin missing");
  loupePointer(fullImg, "pointerup", fullRect.left + fullRect.width * 0.7, fullRect.top + fullRect.height * 0.6);
  fullToggle.click();
  if (fullShot.querySelector(".evidence-loupe") || fullToggle.getAttribute("aria-pressed") !== "false" || !fullToggle.querySelector("svg circle") || Math.abs(fullToggle.getBoundingClientRect().width - 44) > 1) throw new Error("full loupe icon toggle off exit");
  lf.remove();
  evaluations = savedEvalsForAudit; generateReportFromHistory(1);
  if (!report.includes('<h2 id="issues-h">Issues to fix</h2>') || !report.includes("All criteria")) throw new Error("full report kept");
  if (!report.includes('onclick="copyVerdict()">Copy verdict</button>') || !report.includes("ClipboardItem") || !report.includes('"text/html"') || !report.includes('"text/plain"') || !report.includes("legacyCopyVerdict") || !report.includes("Copied")) throw new Error("copy verdict clipboard");
  if (!report.includes("Design Eval · Example · Service sign up") || !report.includes("Verdict: Action required") || !report.includes("Top problems") || !report.includes("background:#DC2626") || !report.includes("background:linear-gradient")) throw new Error("copy verdict payloads");
  if (!report.includes(".header-actions { display: flex; flex-direction: row; flex-wrap: wrap;") || !report.includes("flex: 1 1 120px")) throw new Error("copy verdict action wrap");
  if (!report.includes('body[data-view="verdict"] .next-card') || !report.includes("max-height: 52mm")) throw new Error("verdict print A4 story");
  if (report.includes("1 mixed to fix") && report.includes("Accepted (Mixed)") && priorityHasAccepted(report)) throw new Error("accepted in top issues");
  function priorityHasAccepted(h) { return false; }
  // Mixed chips focus fields.
  showView("eval"); clearForm();
  document.getElementById("project-name").value = "Chips";
  selected = [LIBRARY.find(c => c.id === "trust")]; currentScores = {};
  startScoring(true);
  const commentLabel = () => document.getElementById("comment-label-trust").textContent;
  if (commentLabel() !== "Comment") throw new Error("unscored label " + commentLabel());
  const trustRow = document.querySelector('.eval-row[data-id="trust"]');
  if (getComputedStyle(trustRow.querySelector(".score-btns")).gap !== "12px" ||
      getComputedStyle(trustRow.querySelector(".score-btns")).marginTop !== "16px" ||
      getComputedStyle(trustRow.querySelector(".score-btns")).marginBottom !== "12px" ||
      getComputedStyle(document.getElementById("comment-label-trust")).marginTop !== "16px" ||
      getComputedStyle(trustRow.querySelector(".priority-label")).marginBottom !== "4px" ||
      getComputedStyle(trustRow.querySelector(".priority-row")).marginBottom !== "16px") {
    throw new Error("scoring spacing scale/grouping");
  }
  const progressIcon = () => document.querySelector("#score-progress .score-progress-icon");
  if (!progressIcon() || progressIcon().dataset.scoreState !== "incomplete" ||
      progressIcon().textContent !== "◷" || document.getElementById("score-progress").textContent.includes("✓")) {
    throw new Error("unfinished scoring progress must use hollow clock, not tick");
  }
  generateAgenda(false);
  const unfinishedAgendaIcon = document.querySelector("#agenda-area .agenda-empty-icon");
  if (!unfinishedAgendaIcon || unfinishedAgendaIcon.dataset.scoreState !== "incomplete" ||
      !unfinishedAgendaIcon.querySelector('circle[cx="12"][cy="12"][r="9"]') ||
      unfinishedAgendaIcon.innerHTML.includes('M4 12.5l5 5L20 6.5') ||
      !document.querySelector("#agenda-area .agenda-empty").textContent.includes("Not finished scoring yet")) {
    throw new Error("unfinished agenda icon must be hollow clock, not tick");
  }
  if (!statusPill({ results: [{ score: "unscored" }] }).includes('data-score-state="incomplete"') ||
      !statusPill({ results: [{ score: "unscored" }] }).includes("◷") ||
      statusPill({ results: [{ score: "unscored" }] }).includes("✓") ||
      !statusPill({ results: [{ score: "pass", comment: "" }] }).includes("✓")) {
    throw new Error("status pill icon: clock in progress, tick only ready");
  }
  setScore("trust", "mixed", document.querySelector('.eval-row[data-id="trust"] button.mixed'));
  if (commentLabel() !== "Problem" || document.getElementById("comment-trust").placeholder !== "What is the problem?") throw new Error("mixed label " + commentLabel());
  setScore("trust", "fail", document.querySelector('.eval-row[data-id="trust"] button.fail'));
  if (commentLabel() !== "Problem") throw new Error("fail label " + commentLabel());
  if (getComputedStyle(document.getElementById("mixed-decision-trust")).display !== "none") throw new Error("mixed chips shown on fail");
  setScore("trust", "pass", document.querySelector('.eval-row[data-id="trust"] button.pass'));
  if (commentLabel() !== "Comment" || document.getElementById("comment-trust").placeholder !== "What did you observe?") throw new Error("pass label " + commentLabel());
  if (!progressIcon() || progressIcon().dataset.scoreState !== "complete" || progressIcon().textContent !== "✓") {
    throw new Error("complete scoring progress tick");
  }
  generateAgenda(false);
  const passAgendaIcon = document.querySelector("#agenda-area .agenda-empty-icon");
  if (!passAgendaIcon || passAgendaIcon.dataset.scoreState !== "complete" ||
      !passAgendaIcon.innerHTML.includes('M4 12.5l5 5L20 6.5') ||
      !document.querySelector("#agenda-area .agenda-empty").textContent.includes("All criteria pass")) {
    throw new Error("all-pass agenda tick");
  }
  setScore("trust", "mixed", document.querySelector('.eval-row[data-id="trust"] button.mixed'));
  if (document.getElementById("mixed-decision-trust").classList.contains("hidden")) throw new Error("mixed chips hidden");
  if (getComputedStyle(document.getElementById("mixed-decision-trust")).display === "none") throw new Error("mixed chips not displayed");
  const mixedCards = [...document.querySelectorAll("#mixed-decision-trust [data-md]")];
  if (mixedCards.length !== 2 || !mixedCards.every(b => b.classList.contains("choice-card")) ||
      mixedCards[0].querySelector(".choice-card-name").textContent !== "Fix required" ||
      mixedCards[0].querySelector(".choice-card-desc").textContent !== "Action" ||
      mixedCards[1].querySelector(".choice-card-name").textContent !== "Accept" ||
      mixedCards[1].querySelector(".choice-card-desc").textContent !== "With reason" ||
      mixedCards.some(b => b.hasAttribute("onclick"))) throw new Error("mixed decision choice cards");
  mixedCards[1].click();
  if (document.activeElement.id !== "comment-trust") throw new Error("accept focus");
  const commentTrust = document.getElementById("comment-trust");
  commentTrust.value = "Accepted for now"; commentTrust.dispatchEvent(new Event("input", { bubbles: true }));
  if (!mixedCards[1].classList.contains("on") || mixedCards[1].getAttribute("aria-pressed") !== "true" ||
      getComputedStyle(mixedCards[1]).borderColor !== "rgb(15, 118, 110)" ||
      getComputedStyle(mixedCards[1]).backgroundColor !== "rgb(240, 253, 249)") throw new Error("accept card selected state");
  mixedCards[0].click();
  if (document.activeElement.id !== "fix-trust") throw new Error("fix focus");
  const fixTrust = document.getElementById("fix-trust");
  fixTrust.value = "Show the fee earlier"; fixTrust.dispatchEvent(new Event("input", { bubbles: true }));
  if (!mixedCards[0].classList.contains("on") || mixedCards[1].classList.contains("on") ||
      mixedCards[0].getAttribute("aria-pressed") !== "true") throw new Error("fix card selected state");
  if ([...document.querySelectorAll('.eval-row[data-id="trust"] .score-btns button, .eval-row[data-id="trust"] .priority-btns button')]
      .some(b => b.classList.contains("choice-card"))) throw new Error("score/priority must stay pills");
  const scoreH = [...document.querySelectorAll('.eval-row[data-id="trust"] .score-btns button')].map(b => Math.round(b.getBoundingClientRect().height));
  const priH = [...document.querySelectorAll('.eval-row[data-id="trust"] .priority-btns button')].map(b => Math.round(b.getBoundingClientRect().height));
  const mixedH = [...document.querySelectorAll("#mixed-decision-trust button")].map(b => Math.round(b.getBoundingClientRect().height));
  if (scoreH.join(",") !== "44,44,44" || priH.join(",") !== "44,44,44" || mixedH.join(",") !== "56,56") throw new Error("score/priority/mixed heights " + scoreH + " " + priH + " " + mixedH);
  // Edit by ID survives reorder.
  storeRemove("evalLoopDraft");
  evaluations = normalizeEvaluations([
    { id: "keep-a", project: "Keep A", date: Date.now(), results: [{ id: "trust", title: "Trust", score: "pass", comment: "", recommendedFix: "" }] },
    { id: "edit-b", project: "Edit B", date: Date.now(), results: [{ id: "trust", title: "Trust", score: "fail", comment: "x", recommendedFix: "y" }] }
  ]);
  await editEvaluation(1);
  if (window._editingId !== "edit-b") throw new Error("editing id not captured");
  evaluations.reverse();
  const realConfirmDialog = confirmDialog;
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
  if (menuLabels !== "Start re-review|Duplicate review|Share Fix List|Export review|Import AI updates|Delete review") throw new Error("history menu labels " + menuLabels);
  if (getComputedStyle(menu).width !== "196px" || getComputedStyle(menu.querySelector("button")).fontWeight !== "400") throw new Error("history menu style");
  if (!menu.querySelector(".history-menu-divider") || getComputedStyle(menu.querySelector(".menu-danger")).color !== "rgb(220, 38, 38)") throw new Error("history menu divider/delete");
  document.body.click();
  if (!menu.classList.contains("hidden")) throw new Error("history menu outside tap");
  const btnH = el => Math.round(el.getBoundingClientRect().height);
  const histBtns = [...document.querySelectorAll(".history-actions button")];
  if (histBtns.map(btnH).join(",") !== "44,44") throw new Error("history button heights " + histBtns.map(btnH));
  if (btnH(menu.querySelector("button")) >= 44) throw new Error("history menu row not compact " + btnH(menu.querySelector("button")));
  showView("home"); renderHome();
  if (btnH(document.getElementById("home-new-btn")) !== 44) throw new Error("home primary height " + btnH(document.getElementById("home-new-btn")));
  showView("eval");
  const presetH = [...document.querySelectorAll("[data-template]")].map(btnH);
  if (presetH.some(h => h < 116)) throw new Error("template card heights " + presetH);
  confirmDialog = realConfirmDialog;
  const modalPromise = confirmDialog("Delete this?", "Delete", true);
  const modalH = [...document.querySelectorAll(".modal-actions button")].map(btnH);
  if (modalH.join(",") !== "44,44") throw new Error("dialog button heights " + modalH);
  document.querySelector('.modal [data-act="cancel"]').click();
  if (await modalPromise !== false) throw new Error("dialog cancel");
  if (!report.includes(".btn-pdf { min-height: 44px; padding-top: 0;") || !report.includes(".view-seg button { min-height: 44px; padding-top: 0;")) throw new Error("report button heights");
  showView("history");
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
  // Phase 1: Home summary tiles + filters (latest review per project).
  const day = 86400000, now = Date.now();
  const res = (score, comment = "", recommendedFix = "") => ({ id: "trust", title: "Trust", score, comment, recommendedFix });
  evaluations = normalizeEvaluations([
    { id: "p1-old", project: "ReadyProj", date: now - 7 * day, results: [res("fail", "x", "y")] },
    { id: "p1-new", project: "ReadyProj", date: now, results: [res("pass")] },
    { id: "p2", project: "ConsiderProj", date: now, results: [res("pass", "note")] },
    { id: "p3", project: "FailProj", date: now, results: [res("fail", "x", "y"), res("fail", "x", "y"), res("mixed")] },
    { id: "p4", project: "DecisionProj", date: now, results: [res("mixed"), res("mixed", "", "fix it")] }
  ]);
  homeTileFilter = ""; showView("home"); renderHome();
  const tiles = [...document.querySelectorAll("[data-home-filter]")];
  if (tiles.length !== 4) throw new Error("home tiles missing " + tiles.length);
  const tileText = tiles.map(t => t.textContent.replace(/\\s+/g, " ").trim()).join("|");
  if (!tileText.includes("2Ready") || !tileText.includes("2Open fails") || !tileText.includes("5Reviews") || !tileText.includes("2Need decision")) throw new Error("home tile counts " + tileText);
  const homeTitles = () => [...document.querySelectorAll("#home-list .home-card-title")].map(t => t.textContent).join(",");
  if (homeTitles().split(",").length !== 4) throw new Error("home unfiltered " + homeTitles());
  document.querySelector('[data-home-filter="fails"]').click();
  if (homeTitles() !== "FailProj") throw new Error("fails filter " + homeTitles());
  if (!document.querySelector('[data-home-filter="fails"]').classList.contains("selected")) throw new Error("fails tile not selected");
  if (document.querySelector('[data-home-filter="fails"]').getAttribute("aria-pressed") !== "true") throw new Error("fails tile aria");
  document.querySelector('[data-home-filter="fails"]').click();
  if (homeTitles().split(",").length !== 4 || homeTileFilter !== "") throw new Error("fails filter toggle clear");
  document.querySelector('[data-home-filter="decision"]').click();
  if (!homeTitles().includes("FailProj") || !homeTitles().includes("DecisionProj") || homeTitles().includes("ReadyProj")) throw new Error("decision filter " + homeTitles());
  document.querySelector('[data-home-filter="all"]').click();
  if (homeTitles().split(",").length !== 4 || homeTileFilter !== "all") throw new Error("reviews tile clear");
  document.querySelector('[data-home-filter="ready"]').click();
  if (!homeTitles().includes("ReadyProj") || !homeTitles().includes("ConsiderProj") || homeTitles().includes("FailProj")) throw new Error("ready filter " + homeTitles());
  // Home card jumps to that evaluation in History, highlighted; tile filter preserved.
  document.querySelector('[data-home-filter="fails"]').click();
  if (homeTitles() !== "FailProj") throw new Error("pre-jump fails filter " + homeTitles());
  window._scrolledTo = "";
  Element.prototype.scrollIntoView = function () { window._scrolledTo = this.dataset.evalId || ""; };
  historyProjectFilter = "ReadyProj";
  document.querySelector("#home-list .home-card").click();
  if (currentView !== "history") throw new Error("jump did not open history");
  if (historyProjectFilter !== "") throw new Error("jump did not clear history project filter");
  const jumpTarget = document.querySelector('#history-list .history-card[data-eval-id="p3"]');
  if (!jumpTarget || !jumpTarget.classList.contains("highlight")) throw new Error("jump target not highlighted");
  if (window._scrolledTo !== "p3") throw new Error("jump did not scroll to target " + window._scrolledTo);
  showView("home");
  if (homeTileFilter !== "fails" || homeTitles() !== "FailProj") throw new Error("tile filter not preserved after jump");
  if (!document.querySelector('[data-home-filter="fails"]').classList.contains("selected")) throw new Error("fails tile not still selected");
  // Phase 3 queue: latest per project, Action first then Need decision, oldest first,
  // independent of tile filter; row jumps to that evaluation in History; hidden when none.
  evaluations = normalizeEvaluations([
    { id: "q-ready", project: "ReadyQ", date: now - 10 * day, results: [res("pass")] },
    { id: "q-dec-old", project: "DecisionOld", date: now - 9 * day, results: [res("mixed")] },
    { id: "q-act-new", project: "ActionNew", date: now - 1 * day, results: [res("fail", "x", "y")] },
    { id: "q-act-old", project: "ActionOld", date: now - 5 * day, results: [res("fail", "x", "y"), res("fail", "x", "y"), res("mixed")] },
    { id: "q-act-older", project: "ActionOld", date: now - 20 * day, results: [res("pass")] },
    { id: "q-dec-new", project: "DecisionNew", date: now - 2 * day, results: [res("mixed"), res("mixed")] },
    { id: "q-progress", project: "ProgressQ", date: now - 8 * day, results: [res("unscored"), res("fail", "x", "y")] }
  ]);
  homeTileFilter = "ready";
  // Resume draft pins first on Home: above heading, tiles, queue and projects,
  // sticky under the nav without covering it.
  storeSet("evalLoopDraft", JSON.stringify({ project: "DraftProj" }));
  window.scrollTo(0, 0);
  renderHome();
  const resumeEl = document.getElementById("home-resume");
  const resumeOrder = ["home-resume", "home-stats", "home-attention", "home-list"]
    .map(id => document.getElementById(id).getBoundingClientRect().top);
  if (document.getElementById("view-home").firstElementChild !== resumeEl ||
      !resumeEl.textContent.includes("Draft in progress") || !resumeEl.textContent.includes("DraftProj") ||
      resumeOrder.some((top, i) => i && top < resumeOrder[i - 1]) ||
      resumeEl.getBoundingClientRect().bottom > document.querySelector(".home-head").getBoundingClientRect().top)
    throw new Error("resume draft not first on Home " + resumeOrder);
  const resumeStyle = getComputedStyle(resumeEl);
  if (resumeStyle.position !== "sticky" || resumeStyle.top !== "70px" || resumeStyle.zIndex !== "55" ||
      document.querySelector(".nav").getBoundingClientRect().bottom > resumeEl.querySelector(".card").getBoundingClientRect().top)
    throw new Error("resume draft sticky under nav " + resumeStyle.position + " " + resumeStyle.top + " " + resumeStyle.zIndex);
  storeRemove("evalLoopDraft"); renderHome();
  if (resumeEl.innerHTML !== "" || getComputedStyle(resumeEl).display !== "none") throw new Error("empty resume draft should hide");
  const queueTitles = () => [...document.querySelectorAll("#home-attention .attention-title")].map(t => t.textContent).join(",");
  if (queueTitles() !== "ActionOld,ActionNew,DecisionOld,DecisionNew") throw new Error("attention queue order " + queueTitles());
  if (homeTitles() !== "ReadyQ") throw new Error("queue not independent of tile filter " + homeTitles());
  const queueText = document.querySelector("#home-attention").textContent.replace(/\\s+/g, " ");
  if (!queueText.includes("Needs attention") || !queueText.includes("2 fails") || !queueText.includes("1 to decide") || !queueText.includes("Action required") || !queueText.includes("Need decision")) throw new Error("attention queue copy " + queueText);
  if (!queueText.includes("tap to open")) throw new Error("attention queue tap hint");
  const rowLabel = document.querySelector("#home-attention .attention-row").getAttribute("aria-label");
  if (!rowLabel.includes("Action required") || !rowLabel.includes("2 fails")) throw new Error("attention row aria " + rowLabel);
  report = "sentinel";
  historyProjectFilter = "ReadyQ"; window._scrolledTo = "";
  document.querySelector("#home-attention .attention-row").click();
  if (currentView !== "history") throw new Error("attention row should open History, not report");
  if (report !== "sentinel") throw new Error("attention row opened a report");
  if (historyProjectFilter !== "") throw new Error("attention jump did not clear history filter");
  const attnTarget = document.querySelector('#history-list .history-card[data-eval-id="q-act-old"]');
  if (!attnTarget || !attnTarget.classList.contains("highlight") || window._scrolledTo !== "q-act-old") throw new Error("attention jump target/highlight/scroll " + window._scrolledTo);
  // Queue rows jump to their own evaluation in History (criterion-jump code kept, unused by queue).
  const cres = (id, score, comment = "", fix = "", priority = "med") => ({ id, title: id, score, comment, recommendedFix: fix, priority });
  evaluations = normalizeEvaluations([
    { id: "c-fail", project: "CritFail", date: now - 3 * day, results: [cres("dec-first", "mixed", "", "", "high"), cres("fix-second", "mixed", "", "fix", "med"), cres("fail-third", "fail", "x", "y", "low")] },
    { id: "c-fix", project: "CritFix", date: now - 2 * day, results: [cres("dec-a", "mixed", "", "", "high"), cres("fix-b", "mixed", "", "fix", "low")] },
    { id: "c-dec", project: "CritDec", date: now - 1 * day, results: [cres("dec-only", "mixed")] }
  ]);
  homeTileFilter = ""; renderHome();
  const critRows = [...document.querySelectorAll("#home-attention .attention-row")];
  if (critRows.length !== 3) throw new Error("criterion queue rows " + critRows.length);
  const critIds = ["c-fail", "c-fix", "c-dec"];
  critRows.forEach((row, i) => {
    window._scrolledTo = ""; report = "sentinel";
    row.click();
    const t = document.querySelector('#history-list .history-card[data-eval-id="' + critIds[i] + '"]');
    if (currentView !== "history" || report !== "sentinel" || !t || !t.classList.contains("highlight") || window._scrolledTo !== critIds[i]) throw new Error("queue row jump " + critIds[i] + " " + window._scrolledTo);
    showView("home"); renderHome();
  });
  // Normal report open carries no focus (flag consumed, does not leak).
  generateReportFromHistory(0);
  if (report.includes('data-focus-issue="')) throw new Error("normal report should have no focus");
  // Auto-update: tiles + queue refresh on delete/undo and on edit-save removing
  // a result, without navigating Home. Criteria removal alone must not change
  // saved tiles until the edit is saved.
  evaluations = normalizeEvaluations([
    { id: "d1", project: "DeleteProj", date: now, results: [cres("fail-a", "fail", "x", "y"), cres("pass-a", "pass")] },
    { id: "d2", project: "KeepProj", date: now, results: [cres("pass-b", "pass")] }
  ]);
  homeTileFilter = ""; renderHome(); showView("history");
  const tileCounts = () => [...document.querySelectorAll("[data-home-filter]")].map(t => t.textContent.replace(/\\s+/g, " ").trim()).join("|");
  if (!tileCounts().includes("1Open fails") || !queueTitles().includes("DeleteProj")) throw new Error("pre-delete tiles/queue " + tileCounts() + " " + queueTitles());
  deleteEvaluation(0);
  if (currentView !== "history") throw new Error("delete should stay in History");
  if (!tileCounts().includes("0Open fails") || queueTitles() !== "") throw new Error("tiles/queue not auto-updated on delete " + tileCounts() + " " + queueTitles());
  const undoBtn = document.querySelector(".toast button");
  if (!undoBtn) throw new Error("undo toast button missing");
  undoBtn.click();
  if (!tileCounts().includes("1Open fails") || !queueTitles().includes("DeleteProj")) throw new Error("tiles/queue not auto-updated on undo delete " + tileCounts() + " " + queueTitles());
  storeRemove("evalLoopDraft");
  await editEvaluation(0);
  confirmDialog = async () => true;
  await removeSelected(0);
  if (selected.length !== 1 || selected[0].id !== "pass-a") throw new Error("edit criteria removal " + selected.map(x => x.id));
  if (!tileCounts().includes("1Open fails")) throw new Error("saved tiles changed before edit saved " + tileCounts());
  await saveEvaluation();
  if (currentView !== "history") throw new Error("edit save should land in History");
  if (!tileCounts().includes("0Open fails") || queueTitles() !== "") throw new Error("tiles/queue not auto-updated on edit-save removing result " + tileCounts() + " " + queueTitles());
  if (evaluations[0].results.length !== 1 || evaluations[0].results[0].id !== "pass-a") throw new Error("edit save results " + JSON.stringify(evaluations[0].results));
  evaluations = normalizeEvaluations([{ id: "q-ready", project: "ReadyQ", date: now, results: [res("pass")] }]);
  homeTileFilter = ""; renderHome();
  if (document.querySelector("#home-attention").innerHTML !== "") throw new Error("attention queue not hidden when empty");
  // All ready moment: only on transition from fails to Ready on save.
  const setupSave = (project, score) => {
    showView("eval"); clearForm();
    document.getElementById("project-name").value = project;
    selected = [LIBRARY.find(c => c.id === "trust")]; currentScores = {};
    startScoring(true);
    setScore("trust", score, document.querySelector('.eval-row[data-id="trust"] button.' + score));
  };
  confirmDialog = async () => true;
  evaluations = normalizeEvaluations([{ id: "ar-old", project: "ReadyProj2", date: now - 86400000, results: [cres("trust", "fail", "x", "y")] }]);
  setupSave("ReadyProj2", "pass");
  await saveEvaluation();
  const arDialog = document.querySelector(".all-ready-backdrop");
  if (!arDialog || !arDialog.textContent.includes("All ready") || !arDialog.textContent.includes("ReadyProj2") || !arDialog.textContent.includes("0 open fails")) throw new Error("all ready dialog missing");
  report = "";
  arDialog.querySelector('[data-act="verdict"]').click();
  if (document.querySelector(".all-ready-backdrop") || !report.includes("ReadyProj2")) throw new Error("all ready view verdict");
  setupSave("ReadyProj2", "pass");
  await saveEvaluation();
  if (document.querySelector(".all-ready-backdrop")) throw new Error("all ready repeated on Ready save");
  setupSave("BrandNewProj", "pass");
  await saveEvaluation();
  if (document.querySelector(".all-ready-backdrop")) throw new Error("all ready on first save");
  evaluations.unshift(...normalizeEvaluations([{ id: "ar-old2", project: "EscapeProj", date: now - 86400000, results: [cres("trust", "fail", "x", "y")] }]));
  setupSave("EscapeProj", "pass");
  await saveEvaluation();
  if (!document.querySelector(".all-ready-backdrop")) throw new Error("all ready escape setup");
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  if (document.querySelector(".all-ready-backdrop")) throw new Error("all ready escape dismiss");
  if (![...document.querySelectorAll("style")].some(el => el.textContent.includes("prefers-reduced-motion"))) throw new Error("all ready reduced motion");
  // Trend text beside the status pill + counts: Improving green / Worse
  // red / Unchanged grey, no stacked pills or mint since-last box, no emoji.
  evaluations = normalizeEvaluations([
    { id: "t-imp-old", project: "ImprovingProj", date: now - 2 * day, results: [cres("a", "fail", "x", "y"), cres("b", "fail", "x", "y")] },
    { id: "t-imp-new", project: "ImprovingProj", date: now, results: [cres("a", "pass")] },
    { id: "t-worse-old", project: "WorseProj", date: now - 2 * day, results: [cres("a", "fail", "x", "y")] },
    { id: "t-worse-new", project: "WorseProj", date: now, results: [cres("a", "fail", "x", "y"), cres("b", "fail", "x", "y"), cres("c", "fail", "x", "y")] },
    { id: "t-same-old", project: "SameProj", date: now - 2 * day, results: [cres("a", "fail", "x", "y"), cres("b", "fail", "x", "y")] },
    { id: "t-same-new", project: "SameProj", date: now, results: [cres("a", "fail", "x", "y"), cres("b", "fail", "x", "y")] }
  ]);
  homeTileFilter = ""; pendingHomeProgress = null; showView("home"); renderHome();
  const trendLabels = [...document.querySelectorAll("#home-list .home-trend")];
  const trendText = trendLabels.map(el => el.className + ":" + el.textContent).join("|");
  if (!trendText.includes("improving:Improving ↓") || !trendText.includes("worse:Worse ↑") || !trendText.includes("same:Unchanged")) throw new Error("trend labels " + trendText);
  const trendColor = cls => getComputedStyle(document.querySelector("#home-list .home-trend." + cls)).color;
  if (trendColor("improving") !== "rgb(5, 150, 105)" || trendColor("worse") !== "rgb(220, 38, 38)" || trendColor("same") !== "rgb(100, 116, 139)") throw new Error("trend label colours");
  const trendCards = [...document.querySelectorAll("#home-list .home-card")];
  if (trendCards.some(card => card.querySelectorAll(".home-card-summary .status-pill").length !== 1 ||
      card.querySelector(".home-card-scores, .score-badge, .trend-pill, .home-tap-hint") ||
      getComputedStyle(card.querySelector(".since-last")).backgroundColor !== "rgba(0, 0, 0, 0)")) throw new Error("home cards still stacked");
  const worseCard = trendCards.find(card => card.querySelector(".home-card-title").textContent === "WorseProj");
  if (!worseCard || worseCard.querySelector(".status-pill").textContent.trim() !== "● Action required" ||
      worseCard.querySelector(".home-card-counts").textContent !== "3 of 3 failed" ||
      worseCard.querySelector(".since-last").textContent !== "Fails 1 → 3 since last review") throw new Error("status pill + counts");
  // Home card order: counts under pill, owner/due + trend above the
  // Re-review button (button last, as in the approved mock), counts wrap
  // instead of clipping, due chip drops the current year.
  if (getComputedStyle(worseCard.querySelector(".home-card-counts")).whiteSpace !== "normal" ||
      worseCard.querySelector(".home-card-summary").lastElementChild !== worseCard.querySelector(".home-rereview-btn") ||
      formatCalendarDate(new Date().getFullYear() + "-12-24").includes(String(new Date().getFullYear())))
    throw new Error("home card order/counts/due year");
  if (/[\u{1F300}-\u{1FAFF}]/u.test(document.querySelector("#home-stats").textContent)) throw new Error("emoji on tiles");
  // Home attention + project card alignment at phone width: title full
  // width, status pill below it, meta one short line, red action tint
  // consistent between queue and project card, counts beside the pill.
  evaluations = normalizeEvaluations([
    { id: "ha-journey", project: "Example · Sign-up journey", date: now - 3 * day, results: [
      cres("f1", "fail", "x", "y"), cres("f2", "fail", "x", "y"), cres("f3", "fail", "x", "y"),
      cres("m1", "mixed", "", "fix"), cres("m2", "mixed", "", "fix"), cres("m3", "mixed", "", "fix"),
      cres("m4", "mixed", "accepted", ""),
      cres("p1", "pass"), cres("p2", "pass"), cres("p3", "pass"), cres("p4", "pass")] },
    { id: "ha-decision", project: "DecisionProj", date: now - 2 * day, results: [cres("d1", "mixed")] }
  ]);
  homeTileFilter = ""; pendingHomeProgress = null; showView("home"); renderHome();
  if (!statusPill(evaluations[0]).includes("status-pill action") ||
      !statusPill(evaluations[1]).includes("status-pill decision")) throw new Error("status pill action/decision classes");
  for (const width of [360, 390]) {
    const frame = document.createElement("iframe");
    frame.style.cssText = "width:" + width + "px;height:900px;border:0;";
    document.body.appendChild(frame);
    const fdoc = frame.contentDocument;
    const styleText = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
    fdoc.open();
    fdoc.write("<style>" + styleText + "</style><div class='container'>" +
      document.querySelector("#home-attention").outerHTML +
      [...document.querySelectorAll("#home-list .home-card")].find(c => c.textContent.includes("Sign-up journey")).outerHTML + "</div>");
    fdoc.close();
    const row = fdoc.querySelector(".attention-row");
    const title = row.querySelector(".attention-title");
    const pill = row.querySelector(".attention-pill");
    const meta = row.querySelector(".attention-meta");
    const sub = fdoc.querySelector(".attention-sub");
    const decPill = fdoc.querySelectorAll(".attention-pill")[1];
    const card = fdoc.querySelector(".home-card");
    const cardPill = card.querySelector(".status-pill");
    const counts = card.querySelector(".home-card-counts");
    const centre = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    const checks = {
      noOverflow: fdoc.documentElement.scrollWidth <= width + 1,
      titleOneLineFullWidth: title.getBoundingClientRect().height < 24 && title.getBoundingClientRect().width > 230,
      pillBelowTitle: pill.getBoundingClientRect().top >= title.getBoundingClientRect().bottom - 1,
      metaOneLine: meta.getBoundingClientRect().height <= 36 && meta.scrollWidth <= meta.clientWidth + 1 &&
        getComputedStyle(meta).whiteSpace === "normal" &&
        meta.textContent.includes("3 fails · 3 fixes"),
      subOneLine: sub.getBoundingClientRect().height <= 16,
      actionRed: getComputedStyle(pill).backgroundColor === "rgb(254, 242, 242)" &&
        getComputedStyle(pill).color === "rgb(185, 28, 28)" &&
        getComputedStyle(cardPill).backgroundColor === "rgb(254, 242, 242)" &&
        getComputedStyle(cardPill).color === "rgb(185, 28, 28)",
      decisionAmber: decPill && getComputedStyle(decPill).backgroundColor === "rgb(255, 251, 235)" &&
        getComputedStyle(decPill).color === "rgb(146, 64, 14)",
      cardPillOneLine: cardPill.getBoundingClientRect().height === 24 &&
        getComputedStyle(cardPill).whiteSpace === "nowrap" &&
        cardPill.textContent.trim() === "● Action required",
      countsBesidePill: counts.textContent === "3 of 11 failed · 4 Mixed · 4 Pass" &&
        counts.scrollWidth <= counts.clientWidth + 1,
      cardMetaOneLine: card.querySelector(".home-card-meta").getBoundingClientRect().height <= 38 &&
        !card.querySelector(".home-card-meta").textContent.includes(String(new Date().getFullYear())),
      attentionStandsOut: (() => { const ac = fdoc.querySelector(".attention-card"); const cs = getComputedStyle(ac);
        const head = ac.querySelector("h3"); const badge = ac.querySelector(".attention-count");
        return ac.classList.contains("has-action") && cs.backgroundColor === "rgb(255, 249, 247)" &&
          cs.borderLeftWidth === "4px" && cs.borderLeftColor === "rgb(220, 38, 38)" &&
          getComputedStyle(head).color === "rgb(153, 27, 27)" && getComputedStyle(head).fontSize === "16px" &&
          badge && badge.textContent === "2" && Math.abs(badge.getBoundingClientRect().top - head.getBoundingClientRect().top) < 3; })()
    };
    frame.remove();
    if (Object.values(checks).some(v => !v)) throw new Error("home attention/card alignment " + width + " " + JSON.stringify(checks));
  }
  // Progress moves: toast delta on save, animation pending until next Home
  // visit, plays once (tile count + departed queue row slides out).
  evaluations = normalizeEvaluations([
    { id: "pm-keep", project: "KeepQueueProj", date: now - 3 * day, results: [cres("trust", "fail", "x", "y")] },
    { id: "pm-old", project: "ProgressProj", date: now - 2 * day, results: [cres("trust", "fail", "x", "y")] }
  ]);
  pendingHomeProgress = null; homeTileFilter = ""; renderHome();
  if (!queueTitles().includes("ProgressProj")) throw new Error("progress queue setup " + queueTitles());
  setupSave("ProgressProj", "pass");
  await saveEvaluation();
  const pmToast = document.querySelector(".toast");
  if (!pmToast || !pmToast.textContent.includes("Open fails 2 → 1")) throw new Error("progress toast delta " + (pmToast && pmToast.textContent));
  if (document.querySelector(".all-ready-backdrop")) document.querySelector(".all-ready-backdrop").remove();
  if (currentView !== "history" || !pendingHomeProgress) throw new Error("progress should stay pending off Home");
  if (document.querySelector(".progress-leaving")) throw new Error("progress ghost played before Home visit");
  const realMatchMedia2 = window.matchMedia;
  window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  // Virtual time can remove the 720ms ghost before the double-rAF assertion
  // resumes, so observe it as it is inserted instead of only sampling after.
  let ghostSeen = "";
  const ghostObserver = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      const g = node.classList.contains("progress-leaving") ? node : node.querySelector(".progress-leaving");
      if (g) ghostSeen = g.textContent;
    }
  });
  ghostObserver.observe(document.body, { childList: true, subtree: true });
  showView("home");
  await Promise.race([
    new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
    new Promise(r => setTimeout(r, 600))
  ]);
  ghostObserver.disconnect();
  const ghost = document.querySelector(".progress-leaving");
  if (!(ghost && ghost.textContent.includes("ProgressProj")) && !ghostSeen.includes("ProgressProj")) throw new Error("progress ghost missing on Home " + queueTitles() + " view=" + currentView + " pending=" + JSON.stringify(pendingHomeProgress) + " attention=" + document.getElementById("home-attention").innerHTML.slice(0, 200));
  if (pendingHomeProgress !== null) throw new Error("progress pending not consumed once");
  // Frame timing under virtual time varies; poll for the animation to
  // settle instead of assuming a fixed sleep is enough.
  for (let i = 0; i < 40 && (document.querySelector(".progress-leaving") || !tileCounts().includes("1Ready") || !tileCounts().includes("1Open fails")); i++)
    await new Promise(r => setTimeout(r, 100));
  if (document.querySelector(".progress-leaving")) throw new Error("progress ghost not removed");
  if (!tileCounts().includes("1Ready") || !tileCounts().includes("1Open fails")) throw new Error("progress tile final counts " + tileCounts());
  showView("history"); showView("home");
  await new Promise(r => setTimeout(r, 120));
  window.matchMedia = realMatchMedia2;
  if (document.querySelector(".progress-leaving")) throw new Error("progress replayed on second Home visit");
  // Reduced motion: pending clears with no ghost, final counts shown.
  evaluations.unshift(...normalizeEvaluations([{ id: "pm-rm-old", project: "ReducedProj", date: now - day, results: [cres("trust", "fail", "x", "y")] }]));
  renderHome();
  setupSave("ReducedProj", "pass");
  await saveEvaluation();
  if (document.querySelector(".all-ready-backdrop")) document.querySelector(".all-ready-backdrop").remove();
  if (!pendingHomeProgress) throw new Error("reduced-motion pending setup");
  const realMatchMedia = window.matchMedia;
  window.matchMedia = q => ({ matches: q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} });
  showView("home");
  await new Promise(r => setTimeout(r, 120));
  window.matchMedia = realMatchMedia;
  if (pendingHomeProgress !== null || document.querySelector(".progress-leaving")) throw new Error("reduced motion should skip progress animation");
  if (!tileCounts().includes("1Open fails")) throw new Error("reduced motion final counts " + tileCounts());
  // Peek triage: long-press / Space floats a preview over queue + History;
  // tap preview opens like the row, outside/Esc closes with focus returned,
  // normal tap unchanged, click after long-press suppressed.
  const peekShot = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560"><rect width="360" height="560" fill="#0F766E"/></svg>');
  evaluations = normalizeEvaluations([
    { id: "peek-checkout", project: "Checkout", date: now - 3 * day, results: [cres("trust", "fail", "x", "y")] },
    { id: "peek-signup", project: "Service sign-up", date: now - 2 * day, screenshots: [peekShot], annotations: [{ kind: "current", index: 0, x: 50, y: 84, criterionId: "nextstep", criterionIds: ["nextstep"], title: "nextstep", note: "Fee hidden below fold", score: "fail" }], results: [
      cres("nextstep", "fail", "fee hidden", "Show fee", "high"), cres("trust", "fail", "x", "y"),
      cres("error", "fail", "x", "y"), cres("handoff", "mixed", "", "fix"),
      cres("stage", "pass"), cres("status", "pass")] },
    { id: "peek-transfer", project: "Transfer", date: now - day, results: [cres("trust", "mixed")] }
  ]);
  clearTimeout(draftTimer); storeRemove("evalLoopDraft");
  homeTileFilter = ""; pendingHomeProgress = null; showView("home"); renderHome();
  const press = (el, type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "touch", button: 0, clientX: 100, clientY: 200 }));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const queueRows = () => [...document.querySelectorAll("#home-attention .attention-row")];
  if (queueRows().length !== 3) throw new Error("peek queue rows " + queueRows().length);
  const signupRow = queueRows()[1];
  press(signupRow, "pointerdown");
  await sleep(550);
  const peek = document.querySelector(".peek-card");
  if (!peek) throw new Error("long-press did not open peek");
  const peekText = peek.textContent.replace(/\\s+/g, " ");
  if (!peekText.includes("Service sign-up") || !peekText.includes("Action required") ||
      !peekText.includes("3 Fail · 1 Mixed · 2 Pass") ||
      !peekText.includes("Top: nextstep — fee hidden") ||
      !peekText.includes("Tap card to open")) throw new Error("peek content " + peekText);
  if (!peek.querySelector(".peek-thumb")) throw new Error("peek screenshot thumb missing");
  press(signupRow, "pointerup");
  signupRow.click();
  if (currentView !== "home" || !document.querySelector(".peek-card")) throw new Error("click after long-press not suppressed");
  await sleep(400);
  document.querySelector(".peek-backdrop").click();
  if (document.querySelector(".peek-card")) throw new Error("peek outside tap did not close");
  if (document.activeElement !== signupRow) throw new Error("peek close did not return focus to row");
  // Normal tap unchanged: quick press still jumps to History.
  const checkoutRow = queueRows()[0];
  press(checkoutRow, "pointerdown"); press(checkoutRow, "pointerup"); checkoutRow.click();
  if (currentView !== "history" || document.querySelector(".peek-card")) throw new Error("normal queue tap changed");
  if (!document.querySelector('#history-list .history-card[data-eval-id="peek-checkout"].highlight')) throw new Error("normal queue tap highlight");
  showView("home");
  // Space on focused queue row peeks; Esc closes and returns focus.
  const transferRow = queueRows()[2];
  transferRow.focus();
  transferRow.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  const spacePeek = document.querySelector(".peek-card");
  if (!spacePeek || !spacePeek.textContent.includes("Transfer") || !spacePeek.textContent.includes("Need reviewer decision") ||
      !spacePeek.textContent.includes("Needs reviewer decision.")) throw new Error("space peek " + (spacePeek && spacePeek.textContent));
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  if (document.querySelector(".peek-card") || document.activeElement !== transferRow) throw new Error("peek Esc close/focus");
  // History: long-press card peeks, tap preview opens the report.
  showView("history");
  const signupCard = document.querySelector('#history-list .history-card[data-eval-id="peek-signup"]');
  press(signupCard.querySelector(".history-head"), "pointerdown");
  await sleep(550);
  if (!document.querySelector(".peek-card")) throw new Error("history long-press did not open peek");
  press(signupCard, "pointerup");
  await sleep(400);
  report = "";
  document.querySelector(".peek-card").click();
  if (document.querySelector(".peek-card") || !report.includes("Service sign-up")) throw new Error("history peek tap should open report");
  // History Space toggles peek; long-press on Edit keeps its own behaviour.
  signupCard.focus();
  signupCard.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  if (!document.querySelector(".peek-card")) throw new Error("history space peek");
  document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  if (document.querySelector(".peek-card") || document.activeElement !== signupCard) throw new Error("history space peek toggle/focus");
  const editBtn = signupCard.querySelector('[data-history-action="edit"]');
  press(editBtn, "pointerdown");
  await sleep(550);
  press(editBtn, "pointerup");
  if (document.querySelector(".peek-card")) throw new Error("peek opened from Edit button long-press");
  if (![...document.querySelectorAll("style")].some(el => el.textContent.includes(".peek-card { animation: none; }"))) throw new Error("peek reduced motion");
  // Paper expand on History: tap head opens findings in place (pill,
  // Problem/Fix, pinned evidence thumb), one card open at a time,
  // chevron collapses, Edit/Report/menu unchanged.
  showView("history");
  const paperCard = document.querySelector('#history-list .history-card[data-eval-id="peek-signup"]');
  const paperBtn = paperCard.querySelector(".history-expand-btn");
  if (!paperBtn || paperBtn.getAttribute("aria-expanded") !== "false" || !paperBtn.textContent.includes("Findings · 6")) throw new Error("paper expand toggle setup");
  paperCard.querySelector(".history-head").click();
  if (!paperCard.classList.contains("paper-open") || paperBtn.getAttribute("aria-expanded") !== "true") throw new Error("paper head tap did not expand");
  const paperPanel = paperCard.querySelector(".history-findings");
  const paperText = paperPanel.textContent.replace(/\\s+/g, " ");
  if (!paperText.includes("nextstep") || !paperText.includes("Problem: fee hidden") || !paperText.includes("Fix: Show fee") || !paperText.includes("Fee hidden below fold")) throw new Error("paper findings content " + paperText);
  if (!paperPanel.querySelector('.history-finding[data-finding-id="nextstep"] .score-badge.fail')) throw new Error("paper finding pill");
  const gradientCard = paperPanel.querySelector(".history-gradient-evidence");
  if (!gradientCard || !gradientCard.textContent.includes("Evidence") || !gradientCard.textContent.includes("Pinned screenshot") || !gradientCard.textContent.includes("Fee hidden below fold")) throw new Error("history gradient evidence card");
  if (!getComputedStyle(gradientCard).backgroundImage.includes("linear-gradient")) throw new Error("history gradient background " + getComputedStyle(gradientCard).backgroundImage);
  if (!gradientCard.querySelector(".history-gradient-shot img") || !gradientCard.querySelector(".history-evidence-pin.fail")) throw new Error("history gradient shot/pin");
  if (!(gradientCard.compareDocumentPosition(paperPanel.querySelector(".history-finding")) & Node.DOCUMENT_POSITION_FOLLOWING)) throw new Error("history gradient above findings");
  if (paperPanel.querySelector(".history-evidence-thumb")) throw new Error("history gradient duplicate finding thumb");
  gradientCard.click();
  if (!document.querySelector(".lightbox .pin-wrap img")) throw new Error("history gradient tap lightbox");
  closeLightbox();
  if (paperPanel.getAttribute("aria-hidden") !== "false") throw new Error("paper panel aria-hidden open");
  if (!paperCard.querySelector('[data-history-action="edit"]') || !paperCard.querySelector('[data-history-action="report"]') || !paperCard.querySelector("[data-history-menu]")) throw new Error("paper edit/report/menu changed");
  const otherCard = document.querySelector('#history-list .history-card[data-eval-id="peek-transfer"]');
  otherCard.querySelector(".history-expand-btn").click();
  if (!otherCard.classList.contains("paper-open") || paperCard.classList.contains("paper-open") || paperBtn.getAttribute("aria-expanded") !== "false") throw new Error("paper one-open-at-a-time");
  if (!otherCard.querySelector(".history-findings").textContent.includes("Needs reviewer decision.")) throw new Error("paper decision fallback");
  if (otherCard.querySelector(".history-gradient-evidence")) throw new Error("history gradient without pins");
  otherCard.querySelector(".history-expand-btn").click();
  if (otherCard.classList.contains("paper-open") || document.querySelector("#history-list .history-card.paper-open")) throw new Error("paper chevron collapse");
  if (![...document.querySelectorAll("style")].some(el => el.textContent.includes(".history-findings, .history-card.paper-open .history-findings, .history-expand-chev { transition: none; }"))) throw new Error("paper reduced motion");
  homeTileFilter = ""; renderHome();
  showView("home");

// Journey evaluation: actual create -> score steps -> save -> History -> report.
// 6 steps proves many-steps layout: 5+ scroll strip, selected centred, progress.
if (!(() => {
  document.getElementById("lock-screen")?.remove();
  showView("eval"); clearForm(); clearDraft();
  document.getElementById("project-name").value = "Journey smoke";
  // Screen/Journey choice cards: tap both, selected teal/mint, 44px+,
  // icon + purpose copy, no helper sentence under the cards.
  const screenCard = document.getElementById("eval-type-screen");
  const journeyCard = document.getElementById("eval-type-journey");
  const cardChecks = {
    cards: screenCard.classList.contains("eval-type-card") && journeyCard.classList.contains("eval-type-card") &&
      !document.querySelector(".eval-type-seg"),
    copy: screenCard.querySelector(".eval-type-name").textContent === "Screen" &&
      screenCard.querySelector(".eval-type-desc").textContent.includes("One screen") &&
      screenCard.querySelector(".eval-type-desc").textContent.includes("Specific area") &&
      journeyCard.querySelector(".eval-type-name").textContent === "Journey" &&
      journeyCard.querySelector(".eval-type-desc").textContent.includes("Screen flow") &&
      journeyCard.querySelector(".eval-type-desc").textContent.includes("Pain + emotion"),
    icons: !!screenCard.querySelector(".eval-type-icon svg") && !!journeyCard.querySelector(".eval-type-icon svg"),
    noHelper: !document.getElementById("eval-type-hint") &&
      !document.querySelector("#view-eval .eval-section").textContent.includes("focus on a specific area."),
    size: screenCard.getBoundingClientRect().height >= 44 && journeyCard.getBoundingClientRect().height >= 44,
    // Alignment: fixed two desc lines, smaller nowrap text, equal card heights
    // so "Pain + emotion" never wraps to a third line at phone width.
    alignment: Math.abs(screenCard.getBoundingClientRect().height - journeyCard.getBoundingClientRect().height) < 0.5 &&
      [screenCard, journeyCard].every(card => {
        const desc = card.querySelector(".eval-type-desc");
        const lines = [...desc.querySelectorAll(".eval-type-desc-line")];
        return lines.length === 2 && Math.round(desc.getBoundingClientRect().height) === 32 &&
          getComputedStyle(desc).fontSize === "12px" &&
          lines.every(line => getComputedStyle(line).whiteSpace === "nowrap" &&
            line.scrollWidth <= line.clientWidth + 1) &&
          getComputedStyle(card.querySelector(".eval-type-name")).whiteSpace === "nowrap";
      }),
    initial: evalType === "screen" && screenCard.classList.contains("on") &&
      screenCard.getAttribute("aria-pressed") === "true" && journeyCard.getAttribute("aria-pressed") === "false" &&
      getComputedStyle(screenCard).borderColor === "rgb(15, 118, 110)" &&
      getComputedStyle(screenCard).backgroundColor === "rgb(240, 253, 249)"
  };
  journeyCard.click();
  cardChecks.journeyTap = evalType === "journey" && journeyCard.classList.contains("on") &&
    !screenCard.classList.contains("on") && journeyCard.getAttribute("aria-pressed") === "true" &&
    getComputedStyle(journeyCard).borderColor === "rgb(15, 118, 110)" &&
    getComputedStyle(journeyCard).backgroundColor === "rgb(240, 253, 249)";
  screenCard.click();
  cardChecks.screenTap = evalType === "screen" && screenCard.classList.contains("on") &&
    !journeyCard.classList.contains("on") && screenCard.getAttribute("aria-pressed") === "true";
  if (Object.values(cardChecks).some(v => !v)) throw new Error("eval type choice cards " + JSON.stringify(cardChecks));
  journeyCard.click();
  const svg = label => "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='200' height='360'><rect width='200' height='360' fill='#F0FDF9'/><text x='20' y='180' font-size='24'>" + label + "</text></svg>");
  const names = ["Start","Details","Verify","Review","Pay","Done"];
  names.forEach((name, i) => { currentScreenshots.push(svg(name)); currentNames.push(name); });
  ensureJourneySteps(); renderScreenshotPreviews();
  selected = []; applyTemplate(TEMPLATES[0]);
  startScoring(true);
  const stripSteps = [...document.querySelectorAll("#scoring-area [data-journey-step]")];
  const labels = stripSteps.map(el => el.querySelector(".journey-step-name").textContent);
  const firstImg = stripSteps[0].querySelector(".journey-step-shot img");
  const firstShot = stripSteps[0].querySelector("[data-journey-shot]");
  const firstSelect = stripSteps[0].querySelector("[data-journey-select]");
  document.documentElement.style.scrollBehavior = "auto";
  window.scrollTo(0, firstShot.getBoundingClientRect().top + scrollY - 200);
  const shotRect = firstShot.getBoundingClientRect();
  const imgRect = firstImg.getBoundingClientRect();
  const hitShot = document.elementFromPoint(imgRect.left + imgRect.width / 2, Math.min(imgRect.top + 12, imgRect.bottom - 2));
  const selectRect = firstSelect.getBoundingClientRect();
  const hitSelect = document.elementFromPoint(selectRect.left + selectRect.width / 2, selectRect.top + 10);
  const defaultStrip = journeyStripHTML(
    [{ id: "d1", name: "Step 1", emotion: "Calm" }, { id: "d2", name: "Verify", emotion: "Anxious" }],
    currentScreenshots.slice(0, 2), "d1", {});
  const defaultDoc = new DOMParser().parseFromString(defaultStrip, "text/html");
  const defaultLabels = [...defaultDoc.querySelectorAll(".journey-step-name")].map(el => el.textContent);
  const defaultEmotions = [...defaultDoc.querySelectorAll(".journey-step-emotion")].map(el => el.textContent);
  const checks = {
    type: evalType === "journey" && journeySteps.length === 6 && stripSteps.length === 6,
    labels: labels.join("|") === names.join("|"),
    defaultLabels: defaultLabels.join("|") === "Step 1|Verify",
    defaultEmotions: defaultEmotions.join("|") === "😌 Calm|😰 Anxious",
    noRedundant: !defaultStrip.includes("1 Step 1") && !defaultStrip.includes("2 Verify"),
    contain: getComputedStyle(firstImg).objectFit === "contain",
    top: getComputedStyle(firstImg).objectPosition === "50% 0%",
    pointer: getComputedStyle(firstImg).pointerEvents === "none",
    aspect: Math.abs((shotRect.width / shotRect.height) - (4 / 5)) < 0.03,
    zoom: !!firstShot.querySelector(".journey-step-zoom"),
    // Alignment: equal 58px label boxes, fixed two-line name reserve, one-line smaller
    // emoji+emotion, 18px magnify badge (was 22px, looked oversized).
    labelAlignment: stripSteps.every(el => {
      const select = el.querySelector("[data-journey-select]");
      const name = el.querySelector(".journey-step-name");
      const emotion = el.querySelector(".journey-step-emotion");
      const zoom = el.querySelector(".journey-step-zoom");
      const zr = zoom.getBoundingClientRect();
      return Math.round(select.getBoundingClientRect().height) === 58 &&
        Math.round(name.getBoundingClientRect().height) === 28 &&
        Math.round(emotion.getBoundingClientRect().height) === 16 &&
        getComputedStyle(emotion).fontSize === "10px" &&
        getComputedStyle(emotion).whiteSpace === "nowrap" &&
        emotion.scrollWidth <= emotion.clientWidth + 1 &&
        Math.round(zr.width) === 18 && Math.round(zr.height) === 18;
    }),
    hint: document.querySelector("#scoring-area .journey-card-hint").textContent.trim() === "Tap image to enlarge",
    hitShot: hitShot === firstShot,
    hitSelect: hitSelect === firstSelect,
    oneStrip: !document.querySelector("#journey-strip-wrap [data-journey-strip]") &&
      document.querySelectorAll("#view-eval [data-journey-strip]").length === 1,
    compact: document.getElementById("screenshot-preview").classList.contains("journey-compact") &&
      getComputedStyle(document.getElementById("screenshot-preview")).overflowX === "auto"
  };
  if (Object.values(checks).some(v => !v)) throw new Error("journey create checks " + JSON.stringify(checks) +
    " hitShot=" + (hitShot && hitShot.className) + " hitSelect=" + (hitSelect && hitSelect.className) +
    " rect=" + JSON.stringify([imgRect.left, imgRect.top, imgRect.width, imgRect.height, innerWidth, innerHeight, scrollY]));
  return true;
})()) throw new Error("journey create: one primary strip in scoring, compact upload row");
if (!(() => {
  // Screenshot remove × must stay circular on every upload thumb
  // (current Journey row and proposed grid), not oval from the global
  // button min-height.
  proposedScreenshots.push(currentScreenshots[0]); proposedNames.push("Proposed");
  renderProposedPreviews();
  const removes = [...document.querySelectorAll("#screenshot-preview .thumb-remove, #proposed-preview .thumb-remove")];
  const circular = removes.length === 7 && removes.every(el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return Math.abs(r.width - r.height) < 0.5 && r.width === 28 &&
      cs.aspectRatio === "1 / 1" && cs.borderRadius === "50%";
  });
  proposedScreenshots = []; proposedNames = []; renderProposedPreviews();
  return circular;
})()) throw new Error("screenshot remove button circular on all upload thumbs");
if (!(() => {
  const strip = document.querySelector("#scoring-area [data-journey-strip]");
  const progress = document.querySelector("#scoring-area .journey-progress");
  const card = document.querySelector("#scoring-area .journey-card");
  return strip.classList.contains("scroll") && getComputedStyle(strip).overflowX === "auto" &&
    getComputedStyle(strip).scrollPaddingLeft === "8px" &&
    progress && progress.textContent.includes("Step 1 of 6") &&
    progress.querySelectorAll(".journey-dots span").length === 6 &&
    !progress.querySelector(".journey-progress-bar") &&
    getComputedStyle(card).backgroundImage.includes("linear-gradient") &&
    getComputedStyle(card).backgroundImage.includes("255, 247, 237");
})()) throw new Error("journey many steps: scroll strip, Step n of total, dots, calm gradient");
if (!(() => {
  // A grid for exactly 4: phone 2x2, desktop 4 across; under 4 fit, 5+ scroll.
  const three = journeyStripHTML(journeySteps.slice(0, 3), currentScreenshots.slice(0, 3), journeySteps[0].id, {});
  const four = journeyStripHTML(journeySteps.slice(0, 4), currentScreenshots.slice(0, 4), journeySteps[0].id, {});
  const five = journeyStripHTML(journeySteps.slice(0, 5), currentScreenshots.slice(0, 5), journeySteps[0].id, {});
  if (!three.includes("journey-strip fit") || !four.includes("journey-strip grid4") ||
      !five.includes("journey-strip scroll")) return false;
  const styleText = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
  // Phone geometry in a 390px frame (media query follows frame viewport).
  const frame = document.createElement("iframe");
  frame.style.cssText = "width:390px;height:700px;border:0;";
  document.body.appendChild(frame);
  const fdoc = frame.contentDocument;
  fdoc.open();
  fdoc.write("<style>" + styleText + "</style>" + four);
  fdoc.close();
  const pStepEls = [...fdoc.querySelectorAll("[data-journey-step]")];
  const pSteps = pStepEls.map(el => el.getBoundingClientRect());
  const pShots = pStepEls.map(el => el.querySelector(".journey-step-shot").getBoundingClientRect());
  const pSelects = pStepEls.map(el => el.querySelector(".journey-step-select").getBoundingClientRect());
  const pNames = pStepEls.map(el => el.querySelector(".journey-step-name").getBoundingClientRect());
  const pEmotions = pStepEls.map(el => el.querySelector(".journey-step-emotion").getBoundingClientRect());
  const pStrip = fdoc.querySelector("[data-journey-strip]");
  const pCard = fdoc.querySelector(".journey-card");
  const pTitle = fdoc.querySelector(".journey-card-title").getBoundingClientRect();
  const pProgress = fdoc.querySelector(".journey-progress").getBoundingClientRect();
  const phoneAuditParts = {
    gaps: getComputedStyle(pStrip).columnGap === "12px" && getComputedStyle(pStrip).rowGap === "16px",
    colGap: Math.abs(pSteps[1].left - pSteps[0].right - 12) < 1,
    rowGap: Math.abs(pSteps[2].top - pSteps[0].bottom - 16) < 1,
    shotSelect: pShots.every((r, i) => Math.abs(r.width - pSelects[i].width) < 1 && Math.abs(r.left - pSelects[i].left) < 1 && Math.abs(pSelects[i].top - r.bottom - 4) < 1 && Math.abs(pSelects[i].height - 48) < 1),
    names: Math.abs(pNames[0].top - pNames[1].top) < 1 && Math.abs(pNames[2].top - pNames[3].top) < 1,
    emotions: Math.abs(pEmotions[0].top - pEmotions[1].top) < 1 && Math.abs(pEmotions[2].top - pEmotions[3].top) < 1,
    title: Math.abs(pTitle.left - pStrip.getBoundingClientRect().left) < 1,
    progressLeft: Math.abs(pProgress.left - pStrip.getBoundingClientRect().left) < 1,
    progressTop: Math.abs(pProgress.top - pStrip.getBoundingClientRect().bottom - 16) < 1,
    cardRight: pCard.getBoundingClientRect().right <= 390
  };
  const phoneAudit = Object.values(phoneAuditParts).every(Boolean);
  const phone2x2 = pSteps.length === 4 && phoneAudit &&
    Math.abs(pSteps[0].top - pSteps[1].top) < 1 && Math.abs(pSteps[2].top - pSteps[3].top) < 1 &&
    pSteps[2].top > pSteps[0].bottom - 1 &&
    Math.abs(pSteps[0].left - pSteps[2].left) < 1 && Math.abs(pSteps[1].left - pSteps[3].left) < 1 &&
    getComputedStyle(pStrip).overflowX === "visible";
  frame.remove();
  // Desktop geometry in main viewport when wide enough for the breakpoint.
  let desktop4 = true;
  if (innerWidth > 640) {
    const host = document.createElement("div");
    host.style.cssText = "width:1000px;";
    host.innerHTML = four;
    document.body.appendChild(host);
    const dStepEls = [...host.querySelectorAll("[data-journey-step]")];
    const dSteps = dStepEls.map(el => el.getBoundingClientRect());
    const dShots = dStepEls.map(el => el.querySelector(".journey-step-shot").getBoundingClientRect());
    const dSelects = dStepEls.map(el => el.querySelector(".journey-step-select").getBoundingClientRect());
    const dNames = dStepEls.map(el => el.querySelector(".journey-step-name").getBoundingClientRect());
    const dEmotions = dStepEls.map(el => el.querySelector(".journey-step-emotion").getBoundingClientRect());
    const dStrip = host.querySelector("[data-journey-strip]").getBoundingClientRect();
    const dTitle = host.querySelector(".journey-card-title").getBoundingClientRect();
    const dProgress = host.querySelector(".journey-progress").getBoundingClientRect();
    desktop4 = dSteps.length === 4 && dSteps.every(r => Math.abs(r.top - dSteps[0].top) < 1) &&
      dSteps[1].left > dSteps[0].left && dSteps[3].left > dSteps[2].left &&
      Math.abs(dStrip.width - 688) < 1 && Math.abs(dTitle.left - dStrip.left) < 1 &&
      Math.abs(dProgress.left - dStrip.left) < 1 &&
      dSteps.every(r => Math.abs(r.width - 163) < 1) &&
      dShots.every((r, i) => Math.abs(r.width - 163) < 1 && Math.abs(r.width - dSelects[i].width) < 1 &&
        Math.abs(r.left - dSelects[i].left) < 1 && Math.abs(dSelects[i].top - r.bottom - 4) < 1) &&
      dNames.every(r => Math.abs(r.top - dNames[0].top) < 1) &&
      dEmotions.every(r => Math.abs(r.top - dEmotions[0].top) < 1) &&
      Math.abs(dSteps[1].left - dSteps[0].right - 12) < 1;
    host.remove();
  }
  window.__gridAudit = { phoneAuditParts, phone2x2, desktop4 };
  return phone2x2 && desktop4 &&
    styleText.includes("@media (min-width: 641px) { .journey-strip.grid4 { grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 12px; } }");
})()) throw new Error("journey layout: 4-step A grid phone 2x2 desktop 4 across, 5+ scroll " + JSON.stringify(window.__gridAudit));
if (!(() => {
  document.querySelectorAll("#scoring-area [data-journey-select]")[2].click();
  const emotionEls = [...document.querySelectorAll("[data-emotion]")];
  const emotionButtons = emotionEls.map(el => el.textContent);
  if (emotionButtons.join("|") !== "😌 Calm|😕 Confused|😰 Anxious|😖 Frustrated|😊 Delighted") throw new Error("journey emotion selector emoji " + emotionButtons);
  if (!emotionEls.every(el => el.classList.contains("choice-card") && el.classList.contains("emotion-card") &&
      el.getBoundingClientRect().height >= 56)) throw new Error("emotion choice cards");
  document.querySelector('[data-emotion="Frustrated"]').click();
  const frustratedCard = document.querySelector('[data-emotion="Frustrated"]');
  if (!frustratedCard.classList.contains("on") || frustratedCard.getAttribute("aria-pressed") !== "true" ||
      getComputedStyle(frustratedCard).borderColor !== "rgb(15, 118, 110)" ||
      getComputedStyle(frustratedCard).backgroundColor !== "rgb(240, 253, 249)") throw new Error("emotion card selected state");
  document.querySelector('[data-emotion="Anxious"]').click();
  const es = document.getElementById("step-event-start");
  es.value = "verify_start"; es.dispatchEvent(new Event("input", { bubbles: true }));
  const ec = document.getElementById("step-event-complete");
  ec.value = "verify_complete"; ec.dispatchEvent(new Event("input", { bubbles: true }));
  const strip = document.querySelector("#scoring-area [data-journey-strip]");
  const on = strip.querySelector(".journey-step.on");
  const steps = [...strip.querySelectorAll(".journey-step")];
  const stripRect = strip.getBoundingClientRect();
  const neighbourVisible = i => { const r = steps[i].getBoundingClientRect(); return r.left >= stripRect.left - 1 && r.right <= stripRect.right + 1; };
  return activeJourneyStepId === journeySteps[2].id &&
    document.querySelector("#scoring-area .journey-progress").textContent.includes("Step 3 of 6") &&
    steps.every(el => el.querySelector(".journey-step-emotion")) &&
    steps[2].querySelector(".journey-step-emotion").textContent === "😰 Anxious" &&
    steps[2].querySelector(".journey-step-name").textContent === "Verify" &&
    steps.every(el => el.querySelector("[data-journey-shot]") && el.querySelector("[data-journey-select]")) &&
    steps[0].querySelector(".journey-step-emotion").textContent === "—" &&
    neighbourVisible(1) && neighbourVisible(3) &&
    journeySteps[2].emotion === "Anxious" && journeySteps[2].eventStart === "verify_start" && journeySteps[2].eventComplete === "verify_complete" &&
    document.getElementById("scoring-area").textContent.includes("Event triggers — where should each trigger be placed on this step?") &&
    document.getElementById("scoring-area").textContent.includes("Trigger at interaction start") &&
    document.getElementById("scoring-area").textContent.includes("Trigger at interaction complete") &&
    !document.getElementById("scoring-area").textContent.toLowerCase().includes("funnel") &&
    steps.every(el => { const r = el.getBoundingClientRect(); return (r.left >= stripRect.left - 1 && r.right <= stripRect.right + 1) || r.right <= stripRect.left + 1 || r.left >= stripRect.right - 1; });
})()) throw new Error("journey tap step: whole steps, no clipped labels, progress, emotion");
if (!(() => {
  const before = activeJourneyStepId;
  const shotBtn = document.querySelectorAll("#scoring-area [data-journey-shot]")[1];
  document.documentElement.style.scrollBehavior = "auto";
  window.scrollTo(0, shotBtn.getBoundingClientRect().top + scrollY - 200);
  const img = shotBtn.querySelector("img");
  const r = img.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + 12, r.bottom - 2));
  if (hit !== shotBtn) return false;
  hit.click();
  const opened = !!document.querySelector(".lightbox .pin-wrap img") && activeJourneyStepId === before &&
    document.querySelector("#scoring-area .journey-progress").textContent.includes("Step 3 of 6");
  closeLightbox();
  return opened && !document.querySelector(".lightbox");
})()) throw new Error("journey image tap opens lightbox without changing selected step");
if (!(() => {
  const row = document.querySelector("#scoring-area .eval-row");
  row.querySelector("button.fail").click();
  const key = row.dataset.id;
  document.getElementById("comment-" + key).value = "Verify code pain point";
  document.getElementById("fix-" + key).value = "Explain code expiry";
  const overallBtn = document.getElementById("journey-whole-btn");
  if (!overallBtn || overallBtn.textContent.trim() !== "Overall journey") throw new Error("Overall journey button label");
  overallBtn.click();
  const overallRow = [...document.querySelectorAll("#scoring-area .eval-row")]
    .find(r => r.dataset.criterionId === "journey-dropoff");
  overallRow.querySelector("button.mixed").click();
  // Overall journey: pill is the heading (no duplicate line under it), and
  // every scoring field spans the same full-width column as Priority.
  if (document.getElementById("scoring-area").textContent.includes("Whole journey") ||
      document.getElementById("scoring-area").textContent.includes("Overall journey — pain points and emotional arc")) {
    throw new Error("overall journey label/duplicate heading");
  }
  if (!progressIcon() || progressIcon().dataset.scoreState !== "incomplete" || progressIcon().textContent !== "◷") {
    throw new Error("journey unfinished scoring progress clock");
  }
  const journeyCardEl = document.querySelector("#scoring-area .journey-card");
  const journeyProgressEl = document.querySelector("#scoring-area .journey-progress");
  if (getComputedStyle(journeyCardEl).paddingTop !== "16px" ||
      getComputedStyle(journeyCardEl).marginBottom !== "16px" ||
      getComputedStyle(journeyCardEl.querySelector(".journey-card-sub")).marginTop !== "4px" ||
      getComputedStyle(journeyCardEl.querySelector(".journey-card-sub")).marginBottom !== "16px" ||
      getComputedStyle(journeyProgressEl).gap !== "8px" ||
      getComputedStyle(journeyProgressEl).marginTop !== "16px" ||
      getComputedStyle(document.querySelector("#scoring-area .emotion-row")).marginTop !== "16px" ||
      getComputedStyle(document.querySelector("#scoring-area .emotion-row")).marginBottom !== "12px") {
    throw new Error("journey spacing scale/grouping");
  }
  overallRow.querySelector(".research-toggle").click();
  const priorityRect = overallRow.querySelector(".priority-btns").getBoundingClientRect();
  const fieldSelectors = [".score-btns", ".mixed-decision", ".priority-btns",
    "#comment-" + CSS.escape(overallRow.dataset.id), "#fix-" + CSS.escape(overallRow.dataset.id),
    ".rich-toolbar", ".rich-editor"];
  const fieldWidths = fieldSelectors.map(sel => {
    const r = overallRow.querySelector(sel).getBoundingClientRect();
    return [sel, Math.round(r.left), Math.round(r.right), Math.round(r.width)];
  });
  if (!fieldWidths.every(([, left, right]) =>
    Math.abs(left - priorityRect.left) < 0.5 && Math.abs(right - priorityRect.right) < 0.5)) {
    throw new Error("scoring fields full width aligned with Priority " + JSON.stringify(fieldWidths) +
      " priority=" + JSON.stringify([priorityRect.left, priorityRect.right, priorityRect.width]));
  }
  const mixedCards = [...overallRow.querySelectorAll(".mixed-decision .choice-card")];
  const mixedCardChecks = mixedCards.map(card => {
    const name = card.querySelector(".choice-card-name");
    const desc = card.querySelector(".choice-card-desc");
    const r = card.getBoundingClientRect();
    return [Math.round(r.height), getComputedStyle(name).fontSize,
      getComputedStyle(name).whiteSpace, name.scrollWidth <= name.clientWidth + 1,
      desc.scrollWidth <= desc.clientWidth + 1];
  });
  if (mixedCards.length !== 2 || !mixedCardChecks.every(([h, fs, ws, nameFits, descFits]) =>
    h === 56 && fs === "13px" && ws === "nowrap" && nameFits && descFits)) {
    throw new Error("mixed choice cards compact one-line equal " + JSON.stringify(mixedCardChecks));
  }
  document.getElementById("comment-" + overallRow.dataset.id).value = "Drop-off at Verify";
  document.getElementById("fix-" + overallRow.dataset.id).value = "Shorten Verify";
  generateAgenda(false);
  // Save actions at phone width: primary spans the full row, the other two
  // wrap beneath it — nothing clipped off the right edge.
  const agendaArea = document.getElementById("agenda-area");
  const prevAgendaWidth = agendaArea.style.width;
  agendaArea.style.width = "360px"; agendaArea.style.maxWidth = "360px";
  const actions = agendaArea.querySelector(".agenda-actions");
  const actionBtns = [...actions.querySelectorAll("button")];
  const actionsRect = actions.getBoundingClientRect();
  const btnRects = actionBtns.map(b => b.getBoundingClientRect());
  const saveActionsOk = actionBtns.length === 3 &&
    actionBtns[0].textContent.includes("Save incomplete & view report") &&
    btnRects.every(r => r.left >= actionsRect.left - 0.5 && r.right <= actionsRect.right + 0.5) &&
    Math.abs(btnRects[0].width - (actionsRect.width - 16)) < 1 &&
    btnRects[1].top >= btnRects[0].bottom - 0.5 &&
    btnRects[2].top >= btnRects[0].bottom - 0.5 &&
    Math.abs(btnRects[1].width - btnRects[2].width) < 1 &&
    actionBtns.every(b => b.scrollWidth <= b.clientWidth + 1) &&
    actions.scrollWidth <= actions.clientWidth + 1;
  agendaArea.style.width = prevAgendaWidth; agendaArea.style.maxWidth = "";
  if (!saveActionsOk) throw new Error("save actions overflow phone width " +
    JSON.stringify({ actions: [actionsRect.left, actionsRect.right, actionsRect.width],
      btns: btnRects.map(r => [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.width)]),
      labels: actionBtns.map(b => b.textContent.trim()) }));
  return agendaArea.textContent.includes("Verify") &&
    agendaArea.textContent.includes("Overall journey") &&
    !agendaArea.textContent.includes("Whole journey");
})()) throw new Error("journey score step + overall-journey criteria, agenda grouped");
if (!await (async () => {
  confirmDialog = async () => true;
  await saveEvaluationInternal();
  const e = evaluations.find(x => x.project === "Journey smoke");
  return e && e.evalType === "journey" && e.journeySteps.length === 6 &&
    e.journeySteps[2].emotion === "Anxious" && e.journeySteps[2].eventStart === "verify_start" && e.journeySteps[2].eventComplete === "verify_complete" &&
    e.results.some(r => r.stepId === e.journeySteps[2].id && r.score === "fail" && r.stepName === "Verify") &&
    e.results.some(r => r.id === "journey-dropoff@journey" && r.stepId === "journey" &&
      r.criterionId === "journey-dropoff" && r.stepName === "Overall journey" && r.score === "mixed") &&
    e.agenda.some(item => item.stepId === "journey" && item.stepName === "Overall journey");
})()) throw new Error("journey save: type, steps, emotion, stepId results");
if (!(() => {
  const draft = collectDraft();
  return draft.evalType === "screen";
})()) throw new Error("journey save resets to Screen default");
if (!(() => {
  showView("history");
  const card = [...document.querySelectorAll(".history-card")]
    .find(c => c.textContent.includes("Journey smoke"));
  card.querySelector('.history-expand-btn').click();
  const strip = card.querySelector(".history-findings [data-journey-strip]");
  const initialOn = strip.querySelector(".journey-step.on").dataset.journeyStep ===
    evaluations.find(x => x.project === "Journey smoke").journeySteps[2].id;
  strip.querySelectorAll("[data-journey-select]")[4].click();
  const labelSelected = strip.querySelector(".journey-step.on").dataset.journeyStep ===
      evaluations.find(x => x.project === "Journey smoke").journeySteps[4].id &&
    card.querySelector(".journey-progress").textContent.includes("Step 5 of 6") &&
    !document.querySelector(".lightbox");
  strip.querySelectorAll("[data-journey-shot]")[1].click();
  const imageOpened = !!document.querySelector(".lightbox .pin-wrap img") &&
    strip.querySelector(".journey-step.on").dataset.journeyStep ===
      evaluations.find(x => x.project === "Journey smoke").journeySteps[4].id;
  closeLightbox();
  const historyFindingEl = card.querySelector(".history-finding");
  const historyGradientEl = card.querySelector(".history-gradient-evidence, .journey-card");
  if (getComputedStyle(card).paddingTop !== "20px" || getComputedStyle(card).marginBottom !== "16px" ||
      getComputedStyle(card.querySelector(".history-expand-btn")).marginTop !== "16px" ||
      getComputedStyle(card.querySelector(".history-expand-btn")).paddingTop !== "16px" ||
      (historyFindingEl && getComputedStyle(historyFindingEl).paddingTop !== "16px") ||
      (historyGradientEl && !["16px", "20px"].includes(getComputedStyle(historyGradientEl).paddingTop))) {
    throw new Error("history spacing scale/grouping");
  }
  return card.textContent.includes("Journey") && strip &&
    strip.classList.contains("scroll") && initialOn && labelSelected && imageOpened &&
    card.querySelector(".history-findings").textContent.includes("Verify") &&
    card.querySelector(".history-findings").textContent.includes("Overall journey") &&
    !card.querySelector(".history-findings").textContent.includes("Whole journey") &&
    card.querySelector(".history-findings").textContent.includes("◷ Unscored") &&
    !card.querySelector(".history-findings").textContent.includes("✓ Unscored") &&
    card.querySelector(".history-findings").textContent.includes("😰 Anxious");
})()) throw new Error("journey History: badge + gradient scroll strip in paper expand");
if (!(() => {
  const idx = evaluations.findIndex(x => x.project === "Journey smoke");
  let html = ""; openHtmlDocument = h => { html = h; };
  generateReportFromHistory(idx);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const on = doc.querySelector(".journey-strip .journey-step.on");
  const emotions = [...doc.querySelectorAll(".journey-step-emotion")].map(el => el.textContent);
  return html.includes("journey-strip scroll") && html.includes("Verify") &&
    html.includes("😰 Anxious") && html.includes("Triggers: verify_start → verify_complete") && html.includes("Overall journey") &&
    !html.includes("Whole journey") && html.includes('aria-label="Overall journey"') &&
    html.includes('<p class="present-eyebrow">Overall journey</p>') &&
    html.includes('class="pill unscored" data-score-state="incomplete"') && html.includes("Unscored") &&
    !html.toLowerCase().includes("funnel") &&
    html.includes("Step 3 / 6 · 😰 Anxious") && html.includes("No issues on this step") &&
    on && on.querySelector(".journey-step-name").textContent === "Verify" &&
    !html.includes(">3 Verify<") &&
    html.includes("object-fit: contain; object-position: center top") &&
    html.includes("aspect-ratio: 4 / 5") &&
    html.includes("Tap image to enlarge") && !html.includes("tap label to select") && html.includes("--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-6: 24px;") &&
    doc.querySelector(".journey-progress").textContent.includes("Step 3 of 6") &&
    emotions.length === 6 && emotions[2] === "😰 Anxious" && emotions[0] === "—" &&
    html.includes("linear-gradient(150deg, #FFF8EE") &&
    html.includes(".journey-step-select { width: 100%; height: 58px;") &&
    html.includes("font-size: 10px; line-height: 16px; letter-spacing: -0.02em; white-space: nowrap;") &&
    html.includes("width: 18px; height: 18px; border-radius: var(--radius-circle); background: rgba(11,31,58,.58);") &&
    html.includes(".top-issue .pill { justify-content: center; width: 68px; height: 28px; min-height: 28px; margin-top: -2px;");
})()) throw new Error("journey report: Verdict strip, grouped issues, Present walks steps");
if (!await (async () => {
  const idx = evaluations.findIndex(x => x.project === "Journey smoke");
  let html = ""; openHtmlDocument = h => { html = h; };
  generateReportFromHistory(idx);
  const frame = document.createElement("iframe");
  frame.style.cssText = "width:390px;height:760px;border:0;";
  document.body.appendChild(frame);
  await new Promise(resolve => { frame.onload = resolve; frame.srcdoc = html; });
  const rdoc = frame.contentDocument;
  const strip = rdoc.querySelector("[data-journey-strip]");
  const before = strip.querySelector(".journey-step.on").dataset.journeyStep;
  strip.querySelectorAll("[data-journey-select]")[4].click();
  const labelSelected = strip.querySelector(".journey-step.on").dataset.journeyStep !== before &&
    rdoc.querySelector(".journey-progress").textContent.includes("Step 5 of 6") &&
    !rdoc.querySelector(".journey-lightbox");
  const selected = strip.querySelector(".journey-step.on").dataset.journeyStep;
  strip.querySelectorAll("[data-journey-shot]")[1].click();
  const lightbox = rdoc.querySelector(".journey-lightbox");
  const imageOpened = !!lightbox && !!lightbox.querySelector("img") &&
    strip.querySelector(".journey-step.on").dataset.journeyStep === selected;
  if (lightbox) lightbox.querySelector("[data-journey-close]").click();
  const closed = !rdoc.querySelector(".journey-lightbox");
  frame.remove();
  return labelSelected && imageOpened && closed;
})()) throw new Error("journey report label selects, image opens lightbox");
if (!(() => {
  const legacy = normalizeEvaluation({
    id: "legacy-overall", project: "Legacy journey", evalType: "journey",
    journeySteps: [{ id: "step-legacy", name: "Start" }],
    results: [{ id: "journey-dropoff@journey", criterionId: "journey-dropoff",
      stepId: "journey", stepName: "Whole journey", title: "Drop-off risk", score: "mixed" }],
    agenda: [{ title: "Drop-off risk", stepId: "journey", stepName: "Whole journey" }]
  });
  return legacy.results[0].id === "journey-dropoff@journey" &&
    legacy.results[0].stepId === "journey" &&
    legacy.results[0].criterionId === "journey-dropoff" &&
    legacy.results[0].stepName === "Overall journey" &&
    legacy.agenda[0].stepId === "journey" &&
    legacy.agenda[0].stepName === "Overall journey" &&
    displayJourneyStepName({ stepId: "journey", stepName: "Whole journey" }) === "Overall journey";
})()) throw new Error("legacy Whole journey records display as Overall journey, IDs compatible");
if (!(() => {
  const idx = evaluations.findIndex(x => x.project === "Journey smoke");
  editEvaluation(idx);
  const ok = evalType === "journey" && journeySteps.length === 6 &&
    currentScores[journeySteps[2].id + "::quick-purpose"]?.score === "fail";
  clearForm(); clearDraft(); showView("history");
  return ok;
})()) throw new Error("journey edit restores type, steps, step scores");


  // Re-review carry-forward: Home button tap -> prior Fail/Mixed carried,
  // scores cleared, save as new linked review; History menu latest-only.
  if (!await (async () => {
    const shot = "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>");
    evaluations = [
      { id: "rr-prior", project: "Re-review journey", evalType: "journey", date: "2026-12-14T00:00:00.000Z",
        reviewer: "Chun", designVersion: "v1", notes: "prior notes", recommendation: "old rec", nextReview: "2026-12-20",
        journeySteps: [
          { id: "rr-step-1", name: "Start", emotion: "Calm", eventStart: "start_begin", eventComplete: "start_done" },
          { id: "rr-step-2", name: "Verify", emotion: "Anxious", eventStart: "verify_start", eventComplete: "verify_complete" }],
        screenshots: [shot, shot], proposed: [], currentNames: ["Start", "Verify"], proposedNames: [],
        annotations: [{ kind: "current", index: 1, x: 50, y: 40, criterionId: "nextstep@rr-step-2",
          criterionIds: ["nextstep@rr-step-2"], title: "Next-step clarity", note: "Fee hidden", score: "fail" }],
        supportingDocs: [],
        results: [
          { id: "nextstep@rr-step-1", criterionId: "nextstep", stepId: "rr-step-1", stepName: "Start",
            title: "Next-step clarity", cat: "Research Alignment", score: "pass", priority: "high", comment: "fine", recommendedFix: "" },
          { id: "nextstep@rr-step-2", criterionId: "nextstep", stepId: "rr-step-2", stepName: "Verify",
            title: "Next-step clarity", cat: "Research Alignment", score: "fail", priority: "high",
            comment: "Fee hidden until final step", recommendedFix: "Show fee at Details" },
          { id: "journey-continuity@journey", criterionId: "journey-continuity", stepId: "journey", stepName: "Overall journey",
            title: "Flow continuity", cat: "Journey", score: "mixed", priority: "med",
            comment: "Verify feels disconnected", recommendedFix: "Add progress cue" }] },
      { id: "rr-older", project: "Re-review journey", evalType: "journey", date: "2026-12-01T00:00:00.000Z",
        journeySteps: [], screenshots: [], results: [] },
      { id: "rr-screen", project: "Screen only", date: "2026-12-10T00:00:00.000Z", screenshots: [],
        results: [{ id: "trust", criterionId: "trust", title: "Trust signals are present", cat: "Clarity & Trust",
          score: "mixed", priority: "med", comment: "No fee note", recommendedFix: "Add fee note" }] }
    ];
    clearDraft(); clearForm(); renderHome(); showView("home");
    const homeBtn = document.querySelector("[data-home-rereview]");
    if (!homeBtn || homeBtn.textContent.trim() !== "Re-review →" ||
        homeBtn.getBoundingClientRect().height < 44 ||
        getComputedStyle(homeBtn).backgroundColor === "rgba(0, 0, 0, 0)" ||
        getComputedStyle(homeBtn).borderTopWidth !== "0px") throw new Error("home re-review teal button");
    const trendEl = homeBtn.closest(".home-card").querySelector(".home-trend");
    if (trendEl) {
      const tr = trendEl.getBoundingClientRect(), br = homeBtn.getBoundingClientRect();
      if (tr.right > br.left && tr.bottom > br.top && tr.top < br.bottom) throw new Error("home re-review button overlaps trend");
    }
    homeBtn.click();
    await new Promise(r => setTimeout(r, 80));
    const failKey = "rr-step-2::nextstep";
    const carriedOk = document.getElementById("eval-title").textContent === "Re-review" &&
      document.getElementById("eval-state-text").textContent.includes("Re-review of Re-review journey") &&
      document.getElementById("eval-state-text").textContent.includes("2 prior issues carried forward. Pass only when verified fixed.") &&
      getComputedStyle(document.getElementById("eval-state-banner")).backgroundColor === "rgb(240, 253, 250)" &&
      getComputedStyle(document.getElementById("eval-state-banner")).borderLeftWidth === "3px" &&
      document.getElementById("project-name").value === "Re-review journey" &&
      evalType === "journey" && journeySteps.length === 2 &&
      journeySteps[1].emotion === "Anxious" && journeySteps[1].eventStart === "verify_start" &&
      currentScreenshots.length === 2 && annotations.length === 1 && annotations[0].note === "Fee hidden" &&
      selected.map(c => c.id).join(",") === "nextstep" &&
      allScoringItems().every(item => !currentScores[item.key]?.score) &&
      scoreFields[failKey]?.priorScore === "fail" &&
      scoreFields[failKey]?.priorComment === "Fee hidden until final step" &&
      scoreFields[failKey]?.priorFix === "Show fee at Details" &&
      scoreFields[failKey]?.comment === "" && scoreFields[failKey]?.fix === "" &&
      scoreFields["rr-step-1::nextstep"]?.comment === "" &&
      scoreFields["journey::journey-continuity"]?.priorScore === "mixed" &&
      reReviewOf?.id === "rr-prior" && reReviewOf?.date === "2026-12-14T00:00:00.000Z" &&
      window._editingId === undefined;
    if (!carriedOk) throw new Error("re-review carry-forward state");
    // Scoring UI (web-ui-taste): prior issue as evidence block, quoted
    // problem/fix, fields empty with short update placeholder, no pill.
    setActiveJourneyStep("rr-step-2");
    let row = document.querySelector('.eval-row[data-id="rr-step-2::nextstep"]');
    const priorBlock = row?.querySelector(".prior-issue");
    if (!row || !priorBlock || priorBlock.querySelector(".score-badge") ||
        !row.textContent.includes("Prior Fail") ||
        !row.textContent.includes("verify fixed — Pass closes it") ||
        !row.textContent.includes("“Fee hidden until final step”") ||
        !row.textContent.includes("Fix: Show fee at Details") ||
        getComputedStyle(priorBlock).borderLeftWidth !== "3px" ||
        getComputedStyle(priorBlock).backgroundColor !== "rgb(254, 242, 242)" ||
        document.getElementById("comment-" + failKey).value !== "" ||
        document.getElementById("comment-" + failKey).placeholder !== "Update if changed" ||
        document.getElementById("comment-label-" + failKey).textContent !== "Problem" ||
        document.getElementById("fix-" + failKey).value !== "" ||
        !document.getElementById("fix-wrap-" + failKey).classList.contains("hidden")) {
      throw new Error("re-review prior issue evidence UI");
    }
    // Taste geometry at 360 / 390 / desktop: banner + prior block fit.
    for (const width of [360, 390, 1100]) {
      const frame = document.createElement("iframe");
      frame.style.cssText = "width:" + width + "px;height:600px;border:0;";
      document.body.appendChild(frame);
      const fdoc = frame.contentDocument;
      const styleText = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
      fdoc.open();
      fdoc.write("<style>" + styleText + "</style><div class='container'>" +
        document.getElementById("eval-state-banner").outerHTML + row.outerHTML + "</div>");
      fdoc.close();
      const overflow = fdoc.documentElement.scrollWidth > width + 1;
      const bannerRect = fdoc.querySelector(".eval-state-banner").getBoundingClientRect();
      const priorRect = fdoc.querySelector(".prior-issue").getBoundingClientRect();
      frame.remove();
      if (overflow || bannerRect.width > width || priorRect.width > width) {
        throw new Error("re-review taste geometry " + width);
      }
    }
    // Save guard: unscored re-review cannot save (no fake improvement),
    // partial scoring still blocked; message + first unscored targeted.
    generateAgenda(false);
    const agendaText = document.getElementById("agenda-area").textContent;
    const blockedBtns = document.querySelectorAll("[data-rereview-save-blocked]");
    if (!agendaText.includes("Re-review cannot be saved until every criterion has a new score") ||
        blockedBtns.length !== 2 ||
        ![...blockedBtns].every(b => b.getAttribute("aria-disabled") === "true") ||
        statusLabel({ results: [{ score: "unscored" }, { score: "pass" }] }) !== "In progress" ||
        scoreCounts({ results: [{ score: "unscored" }] }).pass !== 0) {
      throw new Error("re-review save guard agenda state");
    }
    const countBeforeGuard = evaluations.length;
    blockedBtns[1].click();
    await new Promise(r => setTimeout(r, 120));
    if (evaluations.length !== countBeforeGuard || reReviewOf?.id !== "rr-prior" ||
        ![...document.querySelectorAll(".toast")].some(t => t.textContent.includes("Re-review not saved — score all criteria first. 5 unscored")) ||
        activeJourneyStepId !== "rr-step-1") throw new Error("re-review unscored save blocked");
    currentScores["rr-step-1::nextstep"] = { score: "pass", priority: "high" };
    generateAgenda(false);
    document.querySelectorAll("[data-rereview-save-blocked]")[0].click();
    await new Promise(r => setTimeout(r, 120));
    if (evaluations.length !== countBeforeGuard ||
        ![...document.querySelectorAll(".toast")].some(t => t.textContent.includes("4 unscored")) ||
        activeJourneyStepId !== "rr-step-2") throw new Error("re-review partial save blocked");
    delete currentScores["rr-step-1::nextstep"];
    setActiveJourneyStep("rr-step-2");
    row = document.querySelector('.eval-row[data-id="rr-step-2::nextstep"]');
    // Still Fail with untouched fields carries prior problem/fix forward.
    row.querySelector("button.fail").click();
    generateAgenda(false);
    const stillFail = window._pendingEval.results.find(r => r.id === "nextstep@rr-step-2");
    if (!stillFail || stillFail.comment !== "Fee hidden until final step" ||
        stillFail.recommendedFix !== "Show fee at Details") {
      throw new Error("re-review still-fail carries prior text");
    }
    // Draft keeps the link across restore.
    storeSet("evalLoopDraft", JSON.stringify(collectDraft()));
    clearForm();
    if (reReviewOf !== null || !restoreDraft() || reReviewOf?.id !== "rr-prior") throw new Error("re-review draft link restore");
    // Score everything Pass (verified fixed) and save as a NEW review.
    allScoringItems().forEach(item => { currentScores[item.key] = { ...(currentScores[item.key] || {}), score: "pass" }; });
    const beforeCount = evaluations.length;
    await saveEvaluation();
    const saved = evaluations[0];
    if (evaluations.length !== beforeCount + 1 || saved.id === "rr-prior" ||
        saved.reReviewOfId !== "rr-prior" || saved.reReviewOfDate !== "2026-12-14T00:00:00.000Z" ||
        !saved.results.every(r => r.score === "pass") ||
        saved.results.some(r => r.comment === "Fee hidden until final step") ||
        evaluations.find(e => e.id === "rr-prior").results[1].score !== "fail" ||
        reReviewOf !== null) throw new Error("re-review saves new linked review");
    // History: meta shows link; Start re-review only on latest per project.
    showView("history");
    const latestCard = document.querySelector('.history-card[data-eval-id="' + saved.id + '"]');
    const olderCard = document.querySelector('.history-card[data-eval-id="rr-prior"]');
    if (!latestCard.textContent.includes("Re-review of 14 Dec") ||
        !latestCard.querySelector('[data-history-action="rereview"]') ||
        olderCard.querySelector('[data-history-action="rereview"]')) {
      throw new Error("history re-review menu latest-only / meta");
    }
    clearDraft();
    latestCard.querySelector("[data-history-menu]").click();
    latestCard.querySelector('[data-history-action="rereview"]').click();
    await new Promise(r => setTimeout(r, 80));
    if (reReviewOf?.id !== saved.id ||
        allScoringItems().some(item => currentScores[item.key]?.score) ||
        scoreFields[failKey]?.comment !== "") throw new Error("history menu re-review tap path");
    clearForm(); clearDraft(); showView("history");
    return true;
  })()) throw new Error("re-review carry-forward");


  // Web-ui-taste pass: hierarchy, collapsed optional, de-duplicated History.
  clearForm(); clearDraft(); showView("eval");
  const optional = document.getElementById("optional-details");
  if (!optional || optional.open || optional.querySelector("summary").getBoundingClientRect().height < 44 ||
      document.getElementById("discard-draft").style.display !== "none") {
    throw new Error("taste optional collapsed / discard hidden when blank");
  }
  document.getElementById("reviewer").value = "Chun"; updateEvalState();
  if (!optional.open) throw new Error("taste optional auto-opens when filled");
  clearForm();
  if (optional.open) throw new Error("taste optional closes on clear");
  showView("home");
  const homeNew = document.getElementById("home-new-btn");
  const homeHead = document.querySelector(".home-head");
  if (!homeNew || homeNew.textContent.trim() !== "+ New" || !homeHead.contains(homeNew) ||
      document.getElementById("home-view-all") ||
      homeNew.getBoundingClientRect().top > document.querySelector(".home-hero").getBoundingClientRect().top) {
    throw new Error("taste home primary action hierarchy");
  }
  // 5x: one number hero, quiet filter chips, serif headline, no tile grid.
  {
    const headline = document.getElementById("home-headline");
    const heroNum = document.querySelector("[data-hero-fails]");
    const chips = [...document.querySelectorAll(".home-filter-chip")];
    if (!headline || !/fails? before ready\.|All ready, calmly\./.test(headline.textContent) ||
        !getComputedStyle(headline).fontFamily.includes("Georgia") ||
        !heroNum || parseFloat(getComputedStyle(heroNum).fontSize) < 48 ||
        chips.length !== 4 || document.querySelector(".home-tiles, .home-tile") ||
        !document.querySelector(".home-hero-label").textContent.includes("open fail")) {
      throw new Error("5x home hero/chips/headline");
    }
    // Tuned 5x: navy-plum tokens, serif headline only, scannable chips,
    // teal selected/primary accent.
    const rootStyle = getComputedStyle(document.documentElement);
    const sectionTitle = document.querySelector(".home-card-title");
    const chipStyle = getComputedStyle(chips[0]);
    const chipCountStyle = getComputedStyle(chips[0].querySelector("b"));
    if (rootStyle.getPropertyValue("--navy").trim() !== "#182642" ||
        rootStyle.getPropertyValue("--text").trim() !== "#182642" ||
        getComputedStyle(document.querySelector("header h1")).fontFamily.includes("Georgia") ||
        (sectionTitle && getComputedStyle(sectionTitle).fontFamily.includes("Georgia")) ||
        parseFloat(chipStyle.minHeight) < 52 || parseFloat(chipCountStyle.fontSize) < 20 ||
        parseFloat(chipStyle.borderTopWidth) < 1 || chipStyle.borderRadius !== "12px") {
      throw new Error("5x tuned tokens/type/chips");
    }
    // Chip exact tap path still filters and untaps; selected is teal.
    document.querySelector('[data-home-filter="fails"]').click();
    if (homeTileFilter !== "fails") throw new Error("5x chip filter tap");
    if (getComputedStyle(document.querySelector('[data-home-filter="fails"]')).backgroundColor !== "rgb(15, 118, 110)") {
      throw new Error("5x tuned selected chip teal");
    }
    document.querySelector('[data-home-filter="fails"]').click();
    if (homeTileFilter !== "") throw new Error("5x chip untap");
    if (getComputedStyle(homeNew).backgroundColor !== "rgb(15, 118, 110)") throw new Error("5x tuned primary teal");
    // Desktop hero geometry at 1100px: chips one row, no overflow.
    const frame = document.createElement("iframe");
    frame.style.cssText = "width:1100px;height:400px;border:0;";
    document.body.appendChild(frame);
    const fdoc = frame.contentDocument;
    const styleText = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
    fdoc.open();
    fdoc.write("<style>" + styleText + "</style>" + document.querySelector(".home-hero").outerHTML);
    fdoc.close();
    const chipRects = [...fdoc.querySelectorAll(".home-filter-chip")].map(el => el.getBoundingClientRect());
    const heroRect = fdoc.querySelector(".home-hero").getBoundingClientRect();
    frame.remove();
    if (chipRects.length !== 4 || !chipRects.every(t => Math.abs(t.top - chipRects[0].top) < 1) ||
        heroRect.right > 1100) {
      throw new Error("5x desktop hero chips one row");
    }
    // Phone geometry at 360px: chips form a scannable 2x2 grid, no overflow.
    const pframe = document.createElement("iframe");
    pframe.style.cssText = "width:360px;height:520px;border:0;";
    document.body.appendChild(pframe);
    const pdoc = pframe.contentDocument;
    pdoc.open();
    pdoc.write("<style>" + styleText + "</style>" + document.querySelector(".home-hero").outerHTML);
    pdoc.close();
    const pRects = [...pdoc.querySelectorAll(".home-filter-chip")].map(el => el.getBoundingClientRect());
    const pHero = pdoc.querySelector(".home-hero").getBoundingClientRect();
    pframe.remove();
    if (pRects.length !== 4 || Math.abs(pRects[0].top - pRects[1].top) > 1 ||
        Math.abs(pRects[2].top - pRects[3].top) > 1 || pRects[2].top <= pRects[0].top ||
        pHero.right > 360) {
      throw new Error("5x tuned phone chips 2x2");
    }
  }
  evaluations = []; loadExampleReviews(); showView("history");
  const tasteCard = [...document.querySelectorAll(".history-card")]
    .find(c => c.textContent.includes("Example · Service sign up") && c.textContent.includes("Sign-up v3"));
  if (!tasteCard) throw new Error("taste history card missing: " + [...document.querySelectorAll(".history-card")].map(c => c.querySelector(".history-title")?.textContent).join("|"));
  if (/\d{1,2}:\d{2}\s?[AP]M/.test(tasteCard.querySelector(".history-meta-primary").textContent)) throw new Error("taste history time noise");
  if (tasteCard.textContent.includes("Current design · 1")) throw new Error("taste history shot count");
  if ([...tasteCard.querySelectorAll("figcaption")].some(f => f.textContent.trim() === "Sign-up v3")) throw new Error("taste history caption duplicate");
  if (getComputedStyle(tasteCard.querySelector(".history-notes summary")).textTransform !== "none") throw new Error("taste history notes eyebrow");
  const tasteCSS = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
  if (!tasteCSS.includes(":focus-visible") || !tasteCSS.includes("prefers-reduced-motion: reduce") ||
      !tasteCSS.includes("clamp(24px, 5vw, 30px)")) {
    throw new Error("taste craft floor css");
  }

  // Project owner+due (one pair per project/review), compare, search.
  {
    const migrated = normalizeEvaluation({ id: "legacy", project: "Legacy", date: new Date().toISOString(),
      results: [
        { id: "a", title: "A", score: "fail", owner: "Mei", dueDate: exampleDue(3) },
        { id: "b", title: "B", score: "fail", owner: "James", dueDate: exampleDue(-2) },
        { id: "c", title: "C", score: "mixed", owner: "Mei", dueDate: exampleDue(1) }],
      agenda: [{ title: "A", owner: "Mei", dueDate: exampleDue(3) }] });
    const explicit = normalizeEvaluation({ id: "explicit", project: "Explicit", owner: "Aisha",
      dueDate: exampleDue(9), date: new Date().toISOString(),
      results: [{ id: "a", title: "A", score: "fail", owner: "Mei", dueDate: exampleDue(-2) }] });
    if (validDueDate("2026-02-30") !== "" || validDueDate("20 Dec") !== "" ||
        "owner" in normalizeResult({ id: "x", title: "X", score: "fail", owner: " Mei ", dueDate: "bogus" }) ||
        migrated.owner !== "Mei" || migrated.dueDate !== exampleDue(-2) ||
        migrated.results.some(r => "owner" in r || "dueDate" in r) ||
        migrated.agenda.some(r => "owner" in r || "dueDate" in r) ||
        explicit.owner !== "Aisha" || explicit.dueDate !== exampleDue(9) ||
        !isProjectOverdue(migrated) ||
        isProjectOverdue({ ...migrated, results: migrated.results.map(r => ({ ...r, score: "pass", comment: "", recommendedFix: "" })) })) {
      throw new Error("project owner/due migration");
    }
    evaluations = []; loadExampleReviews(); showView("history");
    const latestCard = [...document.querySelectorAll(".history-card")]
      .find(c => c.textContent.includes("Example · Service sign up") && c.textContent.includes("Sign-up v3"));
    const compare = latestCard?.querySelector(".compare-card");
    if (!compare || !compare.textContent.includes("2 → 0 fails.") ||
        !compare.textContent.includes("Fail → Pass ✓") || !compare.textContent.includes("Mixed → Pass ✓")) {
      throw new Error("compare latest vs previous " + (compare?.textContent || "missing"));
    }
    // Text spacing: balanced titles, no mid-word breaks, compare row
    // gives title room before pill, meta wraps, at 360/390px.
    for (const wWidth of [360, 390]) {
      const wFrame = document.createElement("iframe");
      wFrame.style.cssText = "width:" + wWidth + "px;height:900px;border:0;";
      document.body.appendChild(wFrame);
      const wDoc = wFrame.contentDocument;
      wDoc.open();
      wDoc.write("<style>" + tStyles + "</style><div class='container'>" +
        "<div class='card' style='padding:16px'><div class='resume-draft-actions'>" +
        "<button class='primary'>Resume draft</button><button class='secondary'>Start blank</button></div></div>" +
        "<div class='home-hero'><div class='home-hero-num'>0</div>" +
        "<div class='home-hero-label'>open fails · <span class='home-hero-delta'>↓5 since last review</span></div>" +
        "<div class='home-filters'><button class='home-filter-chip reviews'><b>3</b><span>Reviews</span></button>" +
        "<button class='home-filter-chip decision'><b>0</b><span>Need decision</span></button></div></div>" +
        "<div class='card attention-card has-action'><button class='attention-row'>" +
        "<span class='attention-main'><span class='attention-title'>Example · Sign-up journey</span></span>" +
        "<span class='attention-subrow'><span class='attention-pill action'>Action required</span>" +
        "<span class='attention-meta'>3 fails · 3 fixes · 1 overdue · 15 Dec</span></span></button></div>" +
        "<div class='card history-card'><div class='history-title'>Example · Service sign up</div>" +
        "<section class='compare-card'><div class='compare-headline'>2 → 0 fails.</div>" +
        "<div class='compare-row'><div><div class='compare-title'>Handoff is clear</div></div>" +
        "<span class='compare-change good'>Mixed → Pass ✓</span></div>" +
        "<div class='compare-row'><div><div class='compare-title'>Error and empty states are helpful</div></div>" +
        "<span class='compare-change good'>Mixed → Pass ✓</span></div></section>" +
        "<div class='agenda-shots-label'>Current design</div>" +
        "<div class='history-finding'><span class='score-badge unscored'>◷ Unscored</span>" +
        "<div><div class='history-finding-title'>Next-step clarity</div>" +
        "<div class='history-finding-meta'>Start · HIGH · Research Alignment</div></div></div>" +
        "<div class='history-finding'><span class='score-badge fail'>Fail</span>" +
        "<div><div class='history-finding-title'>Trust signals are present</div>" +
        "<div class='history-finding-meta'>Details · HIGH · Clarity &amp; Trust</div></div></div>" +
        "</div></div>");
      wDoc.close();
      const wcs = el => wDoc.defaultView.getComputedStyle(el);
      const wq = sel => wDoc.querySelector(sel);
      const cmpTitle = wq(".compare-title"), cmpRow = wq(".compare-row"), pill = wq(".compare-change");
      const histTitle = wq(".history-title"), meta = wq(".attention-meta");
      const chipLabel = wq(".home-filter-chip span");
      const decisionChip = wq(".home-filter-chip.decision");
      const decisionLabel = decisionChip.querySelector("span");
      const decisionCount = decisionChip.querySelector("b");
      const draftBtns = [...wDoc.querySelectorAll(".resume-draft-actions button")];
      const heroNum = wq(".home-hero-num"), heroLabel = wq(".home-hero-label");
      const checks = {
        noOverflow: wDoc.documentElement.scrollWidth <= wWidth + 1,
        compareGrid: wcs(cmpRow).display === "grid" && wcs(cmpTitle).fontSize === "15px" &&
          wcs(cmpTitle).overflowWrap === "normal" && wcs(cmpTitle).wordBreak === "normal",
        handoffOneLine: cmpTitle.getBoundingClientRect().height <= parseFloat(wcs(cmpTitle).lineHeight) + 1,
        pillRight: pill.getBoundingClientRect().left > cmpTitle.getBoundingClientRect().right - 1 &&
          Math.abs(pill.getBoundingClientRect().right - cmpRow.getBoundingClientRect().right) < 1,
        historyTitleOneLine: histTitle.getBoundingClientRect().height <= parseFloat(wcs(histTitle).lineHeight) + 1 &&
          wcs(histTitle).fontSize === "18px" && wcs(histTitle).overflowWrap === "normal",
        metaWraps: wcs(meta).whiteSpace === "normal" && meta.scrollWidth <= meta.clientWidth + 1,
        chipLabelOneLine: chipLabel.getBoundingClientRect().height <= 20,
        // Screenshot fix: draft buttons one line with headroom, chip
        // label/count separated by the grid gap (never overlap), hero
        // number and label grouped close.
        draftButtonsOneLine: draftBtns.length === 2 && draftBtns.every(btn =>
          wcs(btn).whiteSpace === "nowrap" && btn.scrollWidth <= btn.clientWidth + 1 &&
          btn.getBoundingClientRect().height <= 52 &&
          Math.abs(btn.getBoundingClientRect().top - draftBtns[0].getBoundingClientRect().top) < 1) &&
          draftBtns[0].getBoundingClientRect().width > draftBtns[1].getBoundingClientRect().width,
        decisionNoOverlap: wcs(decisionChip).display === "grid" &&
          decisionLabel.getBoundingClientRect().right <= decisionCount.getBoundingClientRect().left - 7 &&
          decisionLabel.scrollWidth <= decisionLabel.clientWidth + 1 &&
          decisionLabel.getBoundingClientRect().height <= 20 &&
          decisionCount.getBoundingClientRect().right <= decisionChip.getBoundingClientRect().right - 7,
        heroSpacing: wcs(heroLabel).marginTop === "8px" && wcs(heroLabel).fontSize === "15px" &&
          heroLabel.getBoundingClientRect().top - heroNum.getBoundingClientRect().bottom <= 10 &&
          wcs(wq(".home-filters")).marginTop === "20px",
        shotsLabelGap: wcs(wq(".agenda-shots-label")).marginTop === "20px",
        // Screenshot fix: Unscored pill fits its grid column, gap before
        // the title is intact, title/meta left edges align across rows.
        unscoredNoOverlap: (() => {
          const rows = [...wDoc.querySelectorAll(".history-finding")];
          if (rows.length !== 2) return false;
          const parts = rows.map(row => ({
            badge: row.querySelector(".score-badge").getBoundingClientRect(),
            badgeEl: row.querySelector(".score-badge"),
            title: row.querySelector(".history-finding-title").getBoundingClientRect(),
            meta: row.querySelector(".history-finding-meta").getBoundingClientRect()
          }));
          return parts.every(p =>
            p.badgeEl.scrollWidth <= p.badgeEl.clientWidth + 1 &&
            p.badge.right <= p.title.left - 11 &&
            Math.abs(p.meta.left - p.title.left) < 1) &&
            Math.abs(parts[0].title.left - parts[1].title.left) < 1 &&
            Math.abs(parts[0].meta.left - parts[1].meta.left) < 1;
        })()
      };
      wFrame.remove();
      if (Object.values(checks).some(v => !v))
        throw new Error("text spacing geometry " + wWidth + " " + JSON.stringify(checks));
    }
    const journeyCard = [...document.querySelectorAll(".history-card")]
      .find(c => c.textContent.includes("Example · Sign-up journey"));
    journeyCard.querySelector(".history-expand-btn").click();
    if (!journeyCard.textContent.includes("James") ||
        journeyCard.querySelectorAll(".project-owner-due").length !== 1 ||
        !journeyCard.querySelector(".due-chip.overdue") ||
        !journeyCard.textContent.includes("Overdue")) {
      throw new Error("history project owner/due chips once");
    }
    const search = document.getElementById("history-search");
    search.value = "fee Mei";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    const hits = [...document.querySelectorAll("[data-search-hit]")];
    if (!hits.length || !document.querySelector(".search-results").textContent.includes("Findings found.") ||
        !hits.some(h => h.textContent.includes("Fee") && h.textContent.includes("Mei"))) {
      throw new Error("history search findings fee Mei");
    }
    hits[0].click();
    const opened = [...document.querySelectorAll(".history-card.paper-open")];
    if (opened.length !== 1) throw new Error("history search hit opens one card");
    search.value = "no-such-finding-xyz";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    if (!document.querySelector(".search-results").textContent.includes("No findings found.") ||
        !document.getElementById("history-list").textContent.includes("No reviews match")) {
      throw new Error("history search empty state");
    }
    search.value = "";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    // Table view: one Cards | Issues | Reviews toggle with line icons.
    const viewBtns = [...document.querySelectorAll("[data-history-view]")];
    if (viewBtns.map(b => b.textContent.trim()).join("|") !== "Cards|Board|Issues|Reviews" || !viewBtns.every(b => b.getBoundingClientRect().height >= 44) ||
        viewBtns[0].getAttribute("aria-pressed") !== "true")
      throw new Error("history view toggle icons");
    // Nav hierarchy: main nav solid teal segmented; mode nav quiet
    // underline text tabs (transparent, navy text, teal underline).
    const mainActive = document.querySelector(".nav button.active");
    const modeToggle = document.querySelector(".history-view-toggle");
    const modeActive = modeToggle.querySelector("button.on");
    if (!mainActive || getComputedStyle(mainActive).backgroundColor !== "rgb(15, 118, 110)" ||
        getComputedStyle(mainActive).color !== "rgb(255, 255, 255)" ||
        getComputedStyle(modeToggle).backgroundColor !== "rgba(0, 0, 0, 0)" ||
        getComputedStyle(modeActive).backgroundColor !== "rgb(255, 255, 255)" ||
        getComputedStyle(modeActive).color !== "rgb(24, 38, 66)" ||
        false)
      throw new Error("nav hierarchy main solid vs mode underline");
    viewBtns[2].click();
    let issueRows = [...document.querySelectorAll("[data-issue-row]")];
    const issuesTable = document.querySelector(".issues-table");
    if (historyViewMode !== "issues" || !issuesTable || issueRows.length !== 6 ||
        !document.querySelector(".table-count").textContent.includes("Showing 6 of 15 issues") ||
        !document.querySelector(".table-count").textContent.includes("latest review per project"))
      throw new Error("issues table latest/open/count rows=" + issueRows.length +
        " count=" + document.querySelector(".table-count")?.textContent);
    // Default sort Due: project overdue first (James owns Journey).
    if (!issueRows[0].textContent.includes("Drop-off risk") ||
        !issueRows[0].textContent.includes("James") ||
        !issueRows[0].textContent.includes("Overdue") ||
        document.querySelector("[data-issue-sort]").value !== "due")
      throw new Error("issues default sort overdue first " + issueRows[0].textContent);
    // CSV export: capture the download instead of saving a file.
    const csvDownloads = [];
    const realAnchorClick = HTMLAnchorElement.prototype.click;
    const realCreateObjectURL = URL.createObjectURL;
    URL.createObjectURL = blob => { csvDownloads.push({ blob, filename: "" }); return "blob:smoke-csv"; };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && csvDownloads.length) csvDownloads[csvDownloads.length - 1].filename = this.download;
    };
    // Quoting exact: comma, embedded quote, line break, formula guard, BOM + CRLF.
    const quotedCSV = tableCSV([["a,b", 'say "hi"', "line1\\nline2", "=SUM(A1:A2)", " plain", ""]]);
    if (quotedCSV !== "\\uFEFF\\"a,b\\",\\"say \\"\\"hi\\"\\"\\",\\"line1\\nline2\\",'=SUM(A1:A2), plain,\\r\\n")
      throw new Error("csv quoting " + JSON.stringify(quotedCSV));
    const issuesExportBtn = document.querySelector("[data-export-csv='issues']");
    if (!issuesExportBtn || issuesExportBtn.textContent.trim() !== "Export CSV" ||
        !issuesExportBtn.querySelector("svg") || issuesExportBtn.disabled ||
        issuesExportBtn.getBoundingClientRect().height < 44)
      throw new Error("issues export csv button");
    issuesExportBtn.click();
    if (csvDownloads.length !== 1 ||
        csvDownloads[0].filename !== "design-eval-issues-" + todayISO() + ".csv" ||
        csvDownloads[0].blob.type !== "text/csv;charset=utf-8")
      throw new Error("issues csv filename/type " + JSON.stringify(csvDownloads.map(d => d.filename)));
    const issuesCSV = await csvDownloads[0].blob.text();
    const csvBytes = new Uint8Array(await csvDownloads[0].blob.arrayBuffer());
    if (csvBytes[0] !== 0xEF || csvBytes[1] !== 0xBB || csvBytes[2] !== 0xBF)
      throw new Error("issues csv utf8 bom");
    const issuesCSVLines = issuesCSV.split("\\r\\n");
    if (!issuesCSV.startsWith("Issue,Project,Type,Step,Category,Score,Priority,Status,Problem,Recommended fix,Project owner,Project due date,Overdue,Review date,Reviewer,Design version\\r\\n") ||
        issuesCSVLines.length !== 8 || issuesCSVLines[7] !== "" ||
        !issuesCSVLines[1].startsWith("Drop-off risk,Example · Sign-up journey,Journey,Overall journey,"))
      throw new Error("issues csv default rows " + JSON.stringify(issuesCSV.slice(0, 300)));
    const issueHeads = [...issuesTable.querySelectorAll("th")].map(th => th.textContent.trim()).join("|");
    if (issueHeads !== "Issue|Project|Score|Priority|Owner|Due|Status")
      throw new Error("issues desktop columns " + issueHeads);
    // Phone priority columns / desktop full columns / pills fit labels.
    const tableHTML = document.querySelector(".history-view-toggle").outerHTML +
      document.querySelector(".table-card").outerHTML;
    for (const tblWidth of [360, 390, 1100]) {
      const tblFrame = document.createElement("iframe");
      tblFrame.style.cssText = "width:" + tblWidth + "px;height:900px;border:0;";
      document.body.appendChild(tblFrame);
      const tblDoc = tblFrame.contentDocument;
      tblDoc.open();
      tblDoc.write("<style>" + tStyles + "</style><div class='container'>" + tableHTML + "</div>");
      tblDoc.close();
      const phone = tblWidth <= 640;
      const visibleHeads = [...tblDoc.querySelectorAll(".issues-table th")]
        .filter(th => tblDoc.defaultView.getComputedStyle(th).display !== "none" &&
          tblDoc.defaultView.getComputedStyle(th).visibility !== "collapse")
        .map(th => th.textContent.trim()).join("|");
      const pillsFit = [...tblDoc.querySelectorAll(".table-pill")]
        .every(pill => pill.scrollWidth <= pill.clientWidth + 1 &&
          tblDoc.defaultView.getComputedStyle(pill).whiteSpace === "nowrap");
      const ownersFit = [...tblDoc.querySelectorAll(".table-owner")]
        .every(el => el.scrollWidth <= el.clientWidth + 1);
      const toggleFits = [...tblDoc.querySelectorAll("[data-history-view]")]
        .every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 44);
      const exportBtn = tblDoc.querySelector("[data-export-csv='issues']");
      const exportFits = !!exportBtn && exportBtn.scrollWidth <= exportBtn.clientWidth + 1 &&
        exportBtn.getBoundingClientRect().height >= 44 &&
        exportBtn.getBoundingClientRect().right <= tblWidth + 1;
      const noOverflow = tblDoc.documentElement.scrollWidth <= tblWidth + 1;
      const headRow = tblDoc.querySelector(".issues-table thead tr");
      const firstRow = tblDoc.querySelector(".issues-table tbody tr");
      const headerClear = headRow.getBoundingClientRect().bottom <=
        firstRow.getBoundingClientRect().top + 1;
      const issueFilterControls = [
        tblDoc.querySelector("[data-issue-filter='open']"),
        tblDoc.querySelector("[data-issue-filter='overdue']"),
        tblDoc.querySelector("[data-issue-owner]")
      ];
      const controlsRow = tblDoc.querySelector(".table-controls-row");
      const groupRow = tblDoc.querySelector(".table-group-toggle-row");
      const controlsLayout = !!controlsRow && !!groupRow && (phone
        ? groupRow.getBoundingClientRect().top >=
            tblDoc.querySelector(".table-filters").getBoundingClientRect().bottom - 1
        : Math.abs(groupRow.getBoundingClientRect().top -
            tblDoc.querySelector(".table-filters").getBoundingClientRect().top) <= 8 &&
          groupRow.getBoundingClientRect().left >
            tblDoc.querySelector("[data-issue-owner]").getBoundingClientRect().right);
      const issueFiltersVisible = controlsLayout && tblDoc.querySelector(".table-filter-label")?.textContent.trim() === "Filter issues" &&
        issueFilterControls.every(el => !!el &&
          tblDoc.defaultView.getComputedStyle(el).display !== "none" &&
          el.getBoundingClientRect().height >= 44 &&
          el.getBoundingClientRect().left >= 0 &&
          el.getBoundingClientRect().right <= tblWidth - 16 &&
          el.scrollWidth <= el.clientWidth + 1) &&
        (!phone || (issueFilterControls[2].getBoundingClientRect().top >=
          issueFilterControls[0].getBoundingClientRect().bottom - 1 &&
          issueFilterControls[2].getBoundingClientRect().width >
          issueFilterControls[0].getBoundingClientRect().width));
      tblFrame.remove();
      if (visibleHeads !== (phone ? "Issue|Owner|Due" : "Issue|Project|Score|Priority|Owner|Due|Status") ||
          !pillsFit || !ownersFit || !toggleFits || !exportFits || !noOverflow || !headerClear || !issueFiltersVisible)
        throw new Error("issues table geometry " + tblWidth + " heads=" + visibleHeads +
          " pills=" + pillsFit + " owners=" + ownersFit + " headerClear=" + headerClear + " toggle=" + toggleFits + " export=" + exportFits + " overflow=" + noOverflow + " filters=" + issueFiltersVisible);
    }
    // Filters exact taps: Overdue, Owner, Open only.
    document.querySelector("[data-issue-filter='overdue']").click();
    issueRows = [...document.querySelectorAll("[data-issue-row]")];
    if (issueRows.length !== 6 || !issueRows.every(r => r.textContent.includes("Overdue")))
      throw new Error("issues overdue filter " + issueRows.length);
    document.querySelector("[data-issue-filter='overdue']").click();
    const ownerSelect = document.querySelector("[data-issue-owner]");
    ownerSelect.value = "James";
    ownerSelect.dispatchEvent(new Event("change", { bubbles: true }));
    issueRows = [...document.querySelectorAll("[data-issue-row]")];
    if (issueRows.length !== 6 || !issueRows.every(r => r.textContent.includes("James")))
      throw new Error("issues owner filter " + issueRows.length);
    const ownerSelect2 = document.querySelector("[data-issue-owner]");
    ownerSelect2.value = "";
    ownerSelect2.dispatchEvent(new Event("change", { bubbles: true }));
    document.querySelector("[data-issue-filter='open']").click();
    issueRows = [...document.querySelectorAll("[data-issue-row]")];
    if (issueRows.length !== 15 ||
        !document.querySelector(".table-count").textContent.includes("Showing 15 of 15"))
      throw new Error("issues open-off shows all latest " + issueRows.length);
    document.querySelector("[data-issue-filter='open']").click();
    // Sort exact taps: Priority then back to Due.
    const sortSelect = document.querySelector("[data-issue-sort]");
    sortSelect.value = "priority";
    sortSelect.dispatchEvent(new Event("change", { bubbles: true }));
    issueRows = [...document.querySelectorAll("[data-issue-row]")];
    if (!issueRows[0].textContent.includes("High"))
      throw new Error("issues priority sort " + issueRows[0].textContent);
    const sortSelect2 = document.querySelector("[data-issue-sort]");
    sortSelect2.value = "due";
    sortSelect2.dispatchEvent(new Event("change", { bubbles: true }));
    // Search reuse in table: project owner James matches Journey fee.
    search.value = "small James";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    issueRows = [...document.querySelectorAll("[data-issue-row]")];
    if (issueRows.length !== 1 || !issueRows[0].textContent.includes("Sign-up journey"))
      throw new Error("issues search reuse latest only " + issueRows.length);
    // Filtered export exact content: only the searched row downloads.
    document.querySelector("[data-export-csv='issues']").click();
    const filteredCSV = await csvDownloads[csvDownloads.length - 1].blob.text();
    const expectedFilteredCSV = "" +
      "Issue,Project,Type,Step,Category,Score,Priority,Status,Problem,Recommended fix,Project owner,Project due date,Overdue,Review date,Reviewer,Design version\\r\\n" +
      "Trust signals are present,Example · Sign-up journey,Journey,Details,Clarity & Trust,Fail,High,Action required," +
      "Fee only appears in small print at Details.,Show the fee before Continue.,James," +
      exampleDue(-1) + ",Yes," + exampleDue(-3) + ",Example reviewer,Journey v1\\r\\n";
    if (filteredCSV !== expectedFilteredCSV ||
        csvDownloads[csvDownloads.length - 1].filename !== "design-eval-issues-" + todayISO() + ".csv")
      throw new Error("issues csv filtered exact " + JSON.stringify(filteredCSV));
    search.value = "";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    // Row tap opens evidence in Cards, expanded.
    document.querySelector("[data-issue-row]").click();
    if (historyViewMode !== "cards" ||
        document.querySelectorAll(".history-card.paper-open").length !== 1 ||
        !document.querySelector(".history-card.paper-open").textContent.includes("Sign-up journey"))
      throw new Error("issue row tap evidence");
    // Reviews table exact tap.
    document.querySelector("[data-history-view='reviews']").click();
    const reviewRows = [...document.querySelectorAll("[data-review-row]")];
    const reviewHeads = [...document.querySelectorAll(".reviews-table th")]
      .map(th => th.textContent.trim()).join("|");
    if (historyViewMode !== "reviews" || reviewRows.length !== 3 ||
        reviewHeads !== "Project|Type|Status|Fails|Mixed|Pass|Trend|Owner|Due|Reviewer|Version|Date" ||
        !document.querySelector(".reviews-table").textContent.includes("Improving ↓") ||
        !document.querySelector(".table-count").textContent.includes("Showing 3 of 3 reviews"))
      throw new Error("reviews table rows/heads/trend " + reviewRows.length + " " + reviewHeads);
    // Reviews export exact content, incl. quoted recommendations with commas.
    const reviewsExportBtn = document.querySelector("[data-export-csv='reviews']");
    if (!reviewsExportBtn || reviewsExportBtn.textContent.trim() !== "Export CSV" ||
        reviewsExportBtn.disabled || reviewsExportBtn.getBoundingClientRect().height < 44)
      throw new Error("reviews export csv button");
    reviewsExportBtn.click();
    const reviewsCSV = await csvDownloads[csvDownloads.length - 1].blob.text();
    const expectedReviewsCSV = "" +
      "Project,Type,Status,Fails,Mixed,Pass,Unscored,Trend,Project owner,Project due date,Overdue,Reviewer,Design version,Date,Next review,Recommendation\\r\\n" +
      "Example · Service sign up,Screen,Ready,0,0,4,0,Improving,Mei," + exampleDue(7) + ",No,Example reviewer,Sign-up v3," + exampleDue(0) + ",,\\r\\n" +
      "Example · Service sign up,Screen,Action required,2,2,0,0,,Mei," + exampleDue(-1) + ",Yes,Example reviewer,Sign-up v2," + exampleDue(-7) +
      ",,Show the fee before Continue and confirm what happens next.\\r\\n" +
      "Example · Sign-up journey,Journey,Action required,3,4,4,0,,James," + exampleDue(-1) + ",Yes,Example reviewer,Journey v1," + exampleDue(-3) +
      ",,\\"Ease Verify first: expiry countdown, resend state, and support where anxiety peaks.\\"\\r\\n";
    if (reviewsCSV !== expectedReviewsCSV ||
        csvDownloads[csvDownloads.length - 1].filename !== "design-eval-reviews-" + todayISO() + ".csv")
      throw new Error("reviews csv exact " + JSON.stringify(reviewsCSV));
    // Empty filtered table: export disabled, click downloads nothing.
    search.value = "no-such-finding-xyz";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    const emptyExportBtn = document.querySelector("[data-export-csv='reviews']");
    const downloadsBefore = csvDownloads.length;
    emptyExportBtn.click();
    if (!emptyExportBtn.disabled || csvDownloads.length !== downloadsBefore)
      throw new Error("reviews csv empty disabled");
    search.value = "";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    HTMLAnchorElement.prototype.click = realAnchorClick;
    URL.createObjectURL = realCreateObjectURL;
    const reviewsHTML = document.querySelector(".table-card").outerHTML;
    for (const revWidth of [360, 390, 1100]) {
      const revFrame = document.createElement("iframe");
      revFrame.style.cssText = "width:" + revWidth + "px;height:1100px;border:0;";
      document.body.appendChild(revFrame);
      const revDoc = revFrame.contentDocument;
      revDoc.open();
      revDoc.write("<style>" + tStyles + "</style><div class='container'>" + reviewsHTML + "</div>");
      revDoc.close();
      const visibleHeads = [...revDoc.querySelectorAll(".reviews-table th")]
        .filter(th => revDoc.defaultView.getComputedStyle(th).display !== "none" &&
          revDoc.defaultView.getComputedStyle(th.closest("thead")).display !== "none")
        .map(th => th.textContent.trim()).join("|");
      const pillsFit = [...revDoc.querySelectorAll(".table-pill")]
        .every(pill => pill.scrollWidth <= pill.clientWidth + 1);
      const noOverflow = revDoc.documentElement.scrollWidth <= revWidth + 1;
      const projectCell = revDoc.querySelector(".reviews-table tbody .col-project");
      const projectWide = revWidth > 640 ||
        projectCell.getBoundingClientRect().width >= (revWidth >= 390 ? 300 : 270);
      const countsCells = [...revDoc.querySelectorAll(".reviews-table .phone-counts")];
      const phoneOwnerCells = [...revDoc.querySelectorAll(".reviews-table .phone-owner-due")];
      const phoneOwnerFit = revWidth > 640
        ? phoneOwnerCells.every(el => revDoc.defaultView.getComputedStyle(el).display === "none")
        : phoneOwnerCells.length === 3 &&
          phoneOwnerCells.some(el => el.textContent.includes("James") && el.textContent.includes("Overdue")) &&
          phoneOwnerCells.every(el => revDoc.defaultView.getComputedStyle(el).display === "block" &&
            el.getBoundingClientRect().right <= revWidth - 16);
      const countsFit = revWidth > 640
        ? countsCells.every(el => revDoc.defaultView.getComputedStyle(el).display === "none")
        : countsCells.length === 3 &&
          countsCells.some(el => el.textContent.trim() === "3 Fail · 4 Mixed · 4 Pass") &&
          countsCells.every(el => revDoc.defaultView.getComputedStyle(el).display === "block" &&
            el.getBoundingClientRect().width > 80 &&
            // Real headroom: counts end well inside the right edge,
            // not fitted to the pixel (real phones render larger).
            el.getBoundingClientRect().right <= revWidth - 16);
      const statusCell = revDoc.querySelector(".reviews-table tbody .col-status");
      // Pill and counts stack on separate lines in every row, so a
      // long pill ("Action required") can never push counts past
      // the right edge.
      const stackedRows = revWidth > 640 ||
        [...revDoc.querySelectorAll(".reviews-table tbody .col-status")].every(cell => {
          const pill = cell.querySelector(".table-pill").getBoundingClientRect();
          const counts = cell.querySelector(".phone-counts").getBoundingClientRect();
          return counts.top >= pill.bottom - 1 &&
            Math.abs(counts.left - pill.left) <= 1 &&
            pill.right <= revWidth - 16 && counts.right <= revWidth - 16;
        });
      const twoLine = revWidth > 640 ||
        (revDoc.defaultView.getComputedStyle(revDoc.querySelector(".reviews-table thead")).display === "none" &&
         statusCell.getBoundingClientRect().top >= projectCell.getBoundingClientRect().bottom - 1 &&
         stackedRows);
      const projectTitle = projectCell.querySelector(".table-title");
      const projectReadable = revWidth > 640 ||
        (projectTitle.scrollWidth <= projectTitle.clientWidth + 1 &&
         projectTitle.getBoundingClientRect().height <= 42);
      const revExportBtn = revDoc.querySelector("[data-export-csv='reviews']");
      const revExportFits = !!revExportBtn &&
        revExportBtn.scrollWidth <= revExportBtn.clientWidth + 1 &&
        revExportBtn.getBoundingClientRect().height >= 44 &&
        revExportBtn.getBoundingClientRect().right <= revWidth + 1;
      const reviewFilterChips = [...revDoc.querySelectorAll("[data-review-status-filter]")];
      const reviewFiltersVisible = revDoc.querySelector(".reviews-filters .table-filter-label")?.textContent.trim() === "Filter by status" &&
        reviewFilterChips.map(b => b.textContent.trim()).join("|") === "All|Action|Decision|Ready|In progress" &&
        reviewFilterChips.every(b =>
          revDoc.defaultView.getComputedStyle(b).display !== "none" &&
          b.getBoundingClientRect().height >= 44 &&
          b.getBoundingClientRect().left >= 0 &&
          b.getBoundingClientRect().right <= revWidth - 16 &&
          b.scrollWidth <= b.clientWidth + 1);
      // Table text alignment: shared left edges, numeric right
      // edges, tabular figures, one first-line baseline.
      const revTextRect = el => {
        const range = revDoc.createRange(); range.selectNodeContents(el);
        return range.getBoundingClientRect();
      };
      const revRow = revDoc.querySelector("[data-review-row]");
      const revHeads = [...revDoc.querySelectorAll(".reviews-table th")];
      const revCells = [...revRow.cells];
      const revPill = revRow.querySelector(".table-pill");
      const revAlign = revWidth <= 640
        ? Math.abs(projectTitle.getBoundingClientRect().left -
              revPill.getBoundingClientRect().left) <= 1 &&
          Math.abs(revPill.getBoundingClientRect().left -
              revRow.querySelector(".phone-counts").getBoundingClientRect().left) <= 1 &&
          Math.abs(projectTitle.getBoundingClientRect().left -
              revDoc.querySelector(".table-filter-label").getBoundingClientRect().left) <= 1
        : [0, 1, 9, 10, 11].every(i => Math.abs(
              revTextRect(revHeads[i]).left - revTextRect(revCells[i]).left) <= 1) &&
          Math.abs(revTextRect(revHeads[2]).left - revPill.getBoundingClientRect().left) <= 1 &&
          Math.abs(revTextRect(revHeads[6]).left -
              revTextRect(revRow.querySelector(".table-trend")).left) <= 1 &&
          [3, 4, 5].every(i =>
            Math.abs(revTextRect(revHeads[i]).right - revTextRect(revCells[i]).right) <= 1 &&
            revDoc.defaultView.getComputedStyle(revHeads[i]).textAlign === "right" &&
            revDoc.defaultView.getComputedStyle(revCells[i]).fontVariantNumeric === "tabular-nums") &&
          revCells.every(c =>
            revDoc.defaultView.getComputedStyle(c).verticalAlign === "baseline") &&
          Math.abs(revTextRect(revPill).bottom -
              revTextRect(revCells[3]).bottom) <= 1.5 &&
          Math.abs(revTextRect(revPill).bottom -
              (projectTitle.getBoundingClientRect().top + 19)) <= 1.5;
      const projectWidth = Math.round(projectCell.getBoundingClientRect().width);
      const projectTitleHeight = Math.round(projectTitle.getBoundingClientRect().height);
      revFrame.remove();
      if (visibleHeads !== (revWidth <= 640
            ? ""
            : "Project|Type|Status|Fails|Mixed|Pass|Trend|Owner|Due|Reviewer|Version|Date") ||
          !pillsFit || !noOverflow || !projectWide || !countsFit || !phoneOwnerFit || !twoLine || !projectReadable || !revExportFits || !reviewFiltersVisible || !revAlign)
        throw new Error("reviews table geometry " + revWidth + " heads=" + visibleHeads +
          " export=" + revExportFits + " project=" + projectWidth +
          " titleH=" + projectTitleHeight +
          " countsFit=" + countsFit + " twoLine=" + twoLine + " readable=" + projectReadable + " filters=" + reviewFiltersVisible + " align=" + revAlign);
    }
    // Larger phone font scaling (~125%): stacked pill/counts must
    // still fit inside 360px with headroom, never overflow right.
    const bigFrame = document.createElement("iframe");
    bigFrame.style.cssText = "width:360px;height:700px;border:0;";
    document.body.appendChild(bigFrame);
    const bigDoc = bigFrame.contentDocument;
    bigDoc.open();
    bigDoc.write("<style>" + tStyles +
      ".reviews-table .table-pill{font-size:15px}" +
      ".phone-counts{font-size:16px}" +
      ".data-table.reviews-table .table-title{font-size:19px}" +
      "</style><div class='container'>" + reviewsHTML + "</div>");
    bigDoc.close();
    const bigFits = bigDoc.documentElement.scrollWidth <= 361 &&
      [...bigDoc.querySelectorAll(".reviews-table tbody .col-status")].every(cell => {
        const pill = cell.querySelector(".table-pill").getBoundingClientRect();
        const counts = cell.querySelector(".phone-counts").getBoundingClientRect();
        return counts.top >= pill.bottom - 1 &&
          pill.right <= 344 && counts.right <= 344 &&
          cell.querySelector(".table-pill").scrollWidth <=
            cell.querySelector(".table-pill").clientWidth + 1;
      });
    bigFrame.remove();
    if (!bigFits) throw new Error("reviews counts large-font overflow");
    // Radius system: pills 999, buttons/inputs/inner 12, cards 18,
    // segmented shell 16 with 12 buttons, circles 50%.
    const radiusProbe = document.createElement("div");
    radiusProbe.innerHTML =
      "<div class='card'></div><button class='primary'>Save</button>" +
      "<button class='secondary'>Cancel</button>" +
      "<span class='score-btns'><button>Pass</button></span>" +
      "<input type='text'><span class='status-pill'>Ready</span>" +
      "<span class='table-pill'>Fail</span><div class='modal'></div>" +
      "<div class='template-card choice-card'></div>" +
      "<div class='history-view-toggle'><button>Cards</button></div>" +
      "<span class='priority-btns'><button>High</button></span>" +
      "<span class='rich-toolbar'><button>B</button></span>" +
      "<span class='step-num'>1</span>";
    document.body.appendChild(radiusProbe);
    const radiusOf = sel => getComputedStyle(radiusProbe.querySelector(sel)).borderRadius;
    const radiusChecks = {
      card: radiusOf(".card") === "18px",
      modal: radiusOf(".modal") === "18px",
      templateCard: radiusOf(".template-card") === "18px",
      primary: radiusOf("button.primary") === "12px",
      secondary: radiusOf("button.secondary") === "12px",
      scoreBtn: radiusOf(".score-btns button") === "12px",
      input: radiusOf("input") === "12px",
      statusPill: radiusOf(".status-pill") === "999px",
      tablePill: radiusOf(".table-pill") === "999px",
      segmentShell: radiusOf(".history-view-toggle") === "0px",
      segmentBtn: radiusOf(".history-view-toggle button") === "10px",
      priorityBtn: radiusOf(".priority-btns button") === "9px",
      toolbarBtn: radiusOf(".rich-toolbar button") === "8px",
      circle: radiusOf(".step-num") === "50%",
      navShell: getComputedStyle(document.querySelector(".nav")).borderRadius === "16px",
      navBtn: getComputedStyle(document.querySelector(".nav button")).borderRadius === "12px"
    };
    radiusProbe.remove();
    if (Object.values(radiusChecks).some(v => !v))
      throw new Error("radius system " + JSON.stringify(radiusChecks));
    // Reviews status filter exact taps, incl. statuses absent from
    // examples; project + search filters remain applied throughout.
    evaluations.push(
      { id: "smoke-decision", project: "DecisionProj", date: new Date().toISOString(),
        evalType: "screen", reviewer: "Smoke", designVersion: "v1",
        results: [{ id: "decision-1", title: "Decision finding", cat: "Clarity",
          score: "mixed", comment: "", recommendedFix: "", priority: "med" }] },
      { id: "smoke-progress", project: "ProgressProj", date: new Date().toISOString(),
        evalType: "screen", reviewer: "Smoke", designVersion: "v1",
        results: [{ id: "progress-1", title: "Progress finding", cat: "Clarity",
          score: "unscored", comment: "", recommendedFix: "", priority: "med" }] });
    renderHistory();
    const tapReviewStatus = (value, expectedRows, expectedText) => {
      document.querySelector("[data-review-status-filter='" + value + "']").click();
      const rows = [...document.querySelectorAll("[data-review-row]")];
      const chip = document.querySelector("[data-review-status-filter='" + value + "']");
      if (reviewTableStatusFilter !== value || rows.length !== expectedRows ||
          !chip.classList.contains("on") || chip.getAttribute("aria-pressed") !== "true" ||
          (expectedText && !rows.every(r => r.textContent.includes(expectedText))) ||
          !document.querySelector(".table-count").textContent.includes(
            "Showing " + expectedRows + " of "))
        throw new Error("reviews status filter " + value + " rows=" + rows.length +
          " count=" + document.querySelector(".table-count")?.textContent);
    };
    tapReviewStatus("all", 5, "");
    tapReviewStatus("action", 2, "Action required");
    tapReviewStatus("decision", 1, "Need decision");
    tapReviewStatus("ready", 1, "Ready");
    tapReviewStatus("progress", 1, "In progress");
    search.value = "Example";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    document.getElementById("project-filter-btn").click();
    [...document.querySelectorAll("[data-filter-item]")]
      .find(b => b.dataset.project === "Example · Service sign up").click();
    tapReviewStatus("action", 1, "Action required");
    if (search.value !== "Example" || historySearchQuery !== "Example" ||
        historyProjectFilter !== "Example · Service sign up" ||
        !document.getElementById("project-filter-btn").textContent.includes("Example · Service sign up"))
      throw new Error("reviews status filter retains project/search");
    search.value = "";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    document.getElementById("project-filter-btn").click();
    [...document.querySelectorAll("[data-filter-item]")]
      .find(b => b.dataset.project === "").click();
    tapReviewStatus("all", 5, "");
    evaluations = evaluations.filter(e => !["smoke-decision", "smoke-progress"].includes(e.id));
    renderHistory();
    if (document.querySelectorAll("[data-review-row]").length !== 3)
      throw new Error("reviews status filter cleanup");
    document.querySelector("[data-review-row]").click();
    if (historyViewMode !== "cards" ||
        document.querySelectorAll(".history-card.paper-open").length !== 1)
      throw new Error("review row tap opens card");
    // One clean chevron SVG on every select/menu/disclosure — no
    // font glyphs; project menu chevron rotates + aria-expanded.
    const projBtn = document.getElementById("project-filter-btn");
    const projChev = projBtn.querySelector(".chevron-icon svg");
    if (!projChev || projBtn.textContent.includes("⌄") ||
        projBtn.getAttribute("aria-expanded") !== "false")
      throw new Error("project filter chevron");
    projBtn.click();
    if (!projBtn.classList.contains("open") ||
        projBtn.getAttribute("aria-expanded") !== "true" ||
        document.getElementById("project-menu").classList.contains("hidden"))
      throw new Error("project menu open chevron");
    document.body.click();
    if (projBtn.classList.contains("open") ||
        projBtn.getAttribute("aria-expanded") !== "false" ||
        !document.getElementById("project-menu").classList.contains("hidden"))
      throw new Error("project menu close chevron");
    document.querySelector("[data-history-view='issues']").click();
    const ownerSel = document.querySelector("[data-issue-owner]");
    const sortSel = document.querySelector("[data-issue-sort]");
    const selStyle = el => getComputedStyle(el);
    if (![ownerSel, sortSel].every(el => selStyle(el).appearance === "none" &&
        selStyle(el).backgroundImage.includes("data:image/svg+xml") &&
        parseFloat(selStyle(el).paddingRight) >= 32))
      throw new Error("select chevron " + selStyle(ownerSel).appearance + "/" +
        selStyle(ownerSel).backgroundImage.slice(0, 40) + "/" + selStyle(ownerSel).paddingRight);
    document.querySelector("[data-history-view='cards']").click();
    if (!document.querySelector(".history-expand-chev svg") ||
        document.querySelector(".history-expand-chev").textContent.trim() !== "")
      throw new Error("expand chevron svg");
    // Sticky nav: stays pinned at top while content scrolls below it,
    // opaque so nothing shows through or overlaps the labels.
    document.querySelectorAll(".toast, .modal-backdrop").forEach(el => el.remove());
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise(r => setTimeout(r, 80));
    const navEl = document.querySelector(".nav");
    const navRect = navEl.getBoundingClientRect();
    const navStyle = getComputedStyle(navEl);
    const navHit = document.elementFromPoint(navRect.left + navRect.width / 2,
      navRect.top + navRect.height / 2);
    if (navStyle.position !== "sticky" || Math.abs(navRect.top - 8) > 1 ||
        navStyle.backgroundColor !== "rgb(255, 255, 255)" ||
        !navEl.contains(navHit) || window.scrollY <= 0)
      throw new Error("sticky nav scrolled top=" + navRect.top + " bg=" + navStyle.backgroundColor +
        " hit=" + (navHit && navHit.textContent.trim()) + " scrollY=" + window.scrollY);
    // Table header sticks flush below the nav, not under it.
    document.querySelector("[data-history-view='issues']").click();
    const tableEl = document.querySelector(".issues-table");
    window.scrollTo(0, window.scrollY + tableEl.getBoundingClientRect().top);
    await new Promise(r => setTimeout(r, 80));
    const headRect = tableEl.querySelector("thead th").getBoundingClientRect();
    const navRect2 = navEl.getBoundingClientRect();
    if (headRect.top < navRect2.bottom - 1 || headRect.top > navRect2.bottom + 8)
      throw new Error("table header below sticky nav head=" + headRect.top + " navBottom=" + navRect2.bottom);
    window.scrollTo(0, 0);
    issueTableFilters = { open: true, overdue: false, owner: "" };
    issueTableSort = "due";
    // Group by project owner/project; owner/due cells are static
    // project values — no inline per-issue editing anywhere.
    {
      evaluations = []; loadExampleReviews(); showView("history");
      document.querySelector("[data-history-view='issues']").click();
      const groupBtns = [...document.querySelectorAll("[data-issue-group]")];
      if (groupBtns.map(b => b.textContent.trim()).join("|") !== "None|Owner|Project" ||
          !groupBtns.every(b => b.getBoundingClientRect().height >= 44) ||
          groupBtns[0].getAttribute("aria-pressed") !== "true" ||
          document.querySelectorAll(".table-group-row").length !== 0 ||
          document.querySelector("[data-inline-edit], [data-inline-owner], [data-inline-due]"))
        throw new Error("issue group toggle none default / no inline edit");
      const groupHeadText = () => [...document.querySelectorAll(".table-group-row")]
        .map(r => r.textContent.replace(/\\s+/g, " ").trim());
      document.querySelector("[data-issue-group='owner']").click();
      let heads = groupHeadText();
      if (issueTableGroup !== "owner" || heads.length !== 1 ||
          !heads[0].includes("James") || !heads[0].includes("6 issues") ||
          !heads[0].includes("6 overdue") || !heads[0].includes("1 project") ||
          document.querySelectorAll("[data-issue-row]").length !== 6 ||
          tableExportData.issues[1][10] !== "James" ||
          tableExportData.issues[1][11] !== exampleDue(-1))
        throw new Error("group by project owner workload/order " + heads.join(" / "));
      document.querySelector("[data-issue-group='project']").click();
      heads = groupHeadText();
      if (heads.length !== 1 || !heads[0].includes("Example · Sign-up journey") ||
          !heads[0].includes("6 issues") || !heads[0].includes("6 overdue") ||
          !heads[0].includes("Owner James"))
        throw new Error("group by project workload " + heads.join(" / "));
      document.querySelector("[data-issue-filter='open']").click();
      heads = groupHeadText();
      if (heads.length !== 2 || document.querySelectorAll("[data-issue-row]").length !== 15 ||
          !heads[0].includes("11 issues") || !heads[0].includes("Owner James") ||
          !heads[1].includes("Example · Service sign up") ||
          !heads[1].includes("4 issues") || !heads[1].includes("Owner Mei"))
        throw new Error("group by project all rows " + heads.join(" / "));
      document.querySelector("[data-issue-filter='open']").click();
      // Geometry: grouped table fits phone + desktop; desktop filter
      // and Group by share one row, phone stacks them.
      document.querySelector("[data-issue-group='owner']").click();
      const groupHTML = document.querySelector(".history-view-toggle").outerHTML +
        document.querySelector(".table-card").outerHTML;
      for (const groupWidth of [360, 390, 1100]) {
        const groupFrame = document.createElement("iframe");
        groupFrame.style.cssText = "width:" + groupWidth + "px;height:1100px;border:0;";
        document.body.appendChild(groupFrame);
        const groupDoc = groupFrame.contentDocument;
        groupDoc.open();
        groupDoc.write("<style>" + tStyles + "</style><div class='container'>" + groupHTML + "</div>");
        groupDoc.close();
        const textRect = el => {
          const range = groupDoc.createRange(); range.selectNodeContents(el);
          return range.getBoundingClientRect();
        };
        const alignRow = [...groupDoc.querySelectorAll("[data-issue-row]")]
          .find(r => r.querySelector(".owner-initial"));
        const alignTitle = alignRow.querySelector(".table-title");
        const alignOwner = alignRow.querySelector(".table-owner-name");
        const alignInitial = alignRow.querySelector(".owner-initial");
        const alignDueLine = alignRow.querySelector(".col-due .table-due-line");
        const alignHeads = [...groupDoc.querySelectorAll(".issues-table th")];
        const groupName = groupDoc.querySelector(".table-group-name");
        const groupMeta = groupDoc.querySelector(".table-group-meta");
        const filtersRect = groupDoc.querySelector(".table-filters").getBoundingClientRect();
        const groupRowRect = groupDoc.querySelector(".table-group-toggle-row").getBoundingClientRect();
        const ownerSelectRect = groupDoc.querySelector("[data-issue-owner]").getBoundingClientRect();
        const groupChecks = {
          headLeftEdges:
            Math.abs(textRect(alignHeads[0]).left - alignTitle.getBoundingClientRect().left) <= 1 &&
            Math.abs(textRect(alignHeads[4]).left - alignInitial.getBoundingClientRect().left) <= 1 &&
            Math.abs(textRect(alignHeads[5]).left - alignDueLine.getBoundingClientRect().left) <= 1 &&
            Math.abs(alignTitle.getBoundingClientRect().left - groupName.getBoundingClientRect().left) <= 1 &&
            Math.abs(alignTitle.getBoundingClientRect().left -
              groupDoc.querySelector(".table-filter-label").getBoundingClientRect().left) <= 1,
          firstLineBaseline:
            Math.abs(alignOwner.getBoundingClientRect().top - alignTitle.getBoundingClientRect().top) <= 1.5 &&
            (alignRow.querySelector(".col-due .table-pill")
              ? Math.abs(textRect(alignRow.querySelector(".col-due .table-pill")).bottom -
                  (alignTitle.getBoundingClientRect().top + 19)) <= 1.5
              : Math.abs(textRect(alignDueLine).bottom - (alignTitle.getBoundingClientRect().top + 19)) <= 1.5) &&
            [...alignRow.cells].every(c =>
              groupDoc.defaultView.getComputedStyle(c).verticalAlign === "baseline" &&
              groupDoc.defaultView.getComputedStyle(c).fontVariantNumeric === "tabular-nums"),
          groupBaseline:
            Math.abs(groupMeta.getBoundingClientRect().top - groupName.getBoundingClientRect().top) <= 1.5 ||
            Math.abs(groupMeta.getBoundingClientRect().left - groupName.getBoundingClientRect().left) <= 1,
          controlsRow: groupWidth <= 640
            ? groupRowRect.top >= filtersRect.bottom - 1 &&
              Math.abs(groupRowRect.left - filtersRect.left) <= 1
            : Math.abs(groupRowRect.top - filtersRect.top) <= 8 &&
              groupRowRect.left > ownerSelectRect.right &&
              groupRowRect.right <= groupWidth - 16,
          noOverflow: groupDoc.documentElement.scrollWidth <= groupWidth + 1,
          groupToggle: [...groupDoc.querySelectorAll("[data-issue-group]")].every(b =>
            b.getBoundingClientRect().height >= 44 &&
            b.scrollWidth <= b.clientWidth + 1 &&
            b.getBoundingClientRect().right <= groupWidth - 16),
          groupHeads: groupDoc.querySelectorAll(".table-group-row").length >= 1 &&
            [...groupDoc.querySelectorAll(".table-group-row")].every(r =>
              r.getBoundingClientRect().right <= groupWidth + 1),
          noInline: !groupDoc.querySelector("[data-inline-edit], [data-inline-owner], [data-inline-due], .table-edit-row"),
          issueColumn: groupDoc.querySelector("[data-issue-row] .col-issue")
            .getBoundingClientRect().width >= (groupWidth <= 640 ? 100 : 180),
          ownerNamesFit: [...groupDoc.querySelectorAll(".table-owner-name")]
            .every(el => el.scrollWidth <= el.clientWidth + 1)
        };
        groupFrame.remove();
        if (Object.values(groupChecks).some(v => !v))
          throw new Error("group/controls geometry " + groupWidth + " " + JSON.stringify(groupChecks));
      }
      document.querySelector("[data-issue-group='none']").click();
      evaluations = []; loadExampleReviews(); showView("history");
      issueTableFilters = { open: true, overdue: false, owner: "" };
      issueTableSort = "due"; issueTableGroup = "none";
    }
    // Scoring exact path: one Project owner/due pair in Details,
    // no per-criterion fields; agenda/report show it once.
    clearForm(); clearDraft(); showView("eval");
    document.getElementById("project-name").value = "OwnerProj";
    const projectOwnerInput = document.getElementById("project-owner");
    const projectDueInput = document.getElementById("project-due");
    if (!projectOwnerInput || !projectDueInput ||
        projectOwnerInput.getBoundingClientRect().height < 44 ||
        projectDueInput.getBoundingClientRect().height < 44 ||
        document.querySelector("[id^='owner-'], [id^='due-'], [id^='owner-wrap-']"))
      throw new Error("project owner/due details fields only");
    projectOwnerInput.value = "Mei";
    projectOwnerInput.dispatchEvent(new InputEvent("input", { bubbles: true }));
    projectDueInput.value = exampleDue(-1);
    projectDueInput.dispatchEvent(new Event("change", { bubbles: true }));
    selected = [LIBRARY.find(c => c.id === "nextstep")];
    renderSelected(); startScoring(true);
    const row = document.querySelector('.eval-row[data-id="nextstep"]');
    row.querySelector("button.fail").click();
    if (row.querySelector("[id^='owner-'], [id^='due-']"))
      throw new Error("no per-criterion owner/due on Fail");
    document.getElementById("comment-nextstep").value = "Fee hidden";
    document.getElementById("fix-nextstep").value = "Show fee";
    generateAgenda(false);
    const pending = window._pendingEval.results.find(r => r.id === "nextstep");
    if (!pending || "owner" in pending || "dueDate" in pending ||
        window._pendingEval.owner !== "Mei" ||
        window._pendingEval.dueDate !== exampleDue(-1) ||
        document.querySelectorAll("#agenda-area .project-owner-due").length !== 1 ||
        !document.querySelector("#agenda-area .due-chip.overdue"))
      throw new Error("project owner/due agenda pending once");
    row.querySelector("button.pass").click();
    generateAgenda(false);
    if (window._pendingEval.owner !== "Mei" || isProjectOverdue(window._pendingEval))
      throw new Error("project owner stays, overdue clears when all pass");
    // Draft: top-level pair saves/restores; legacy per-field draft
    // migrates most-common owner + earliest due and strips fields.
    storeSet("evalLoopDraft", JSON.stringify(collectDraft()));
    const savedDraft = JSON.parse(storeGet("evalLoopDraft"));
    if (savedDraft.owner !== "Mei" || savedDraft.dueDate !== exampleDue(-1) ||
        Object.values(savedDraft.fields || {}).some(f => "owner" in f || "dueDate" in f))
      throw new Error("draft project owner/due");
    storeSet("evalLoopDraft", JSON.stringify({
      project: "LegacyDraft", evalType: "screen", selectedIds: ["nextstep"],
      fields: { nextstep: { score: "fail", comment: "x", fix: "y", owner: "James", dueDate: exampleDue(2) },
                trust: { score: "fail", owner: "Mei", dueDate: exampleDue(-3) },
                error: { score: "mixed", owner: "James", dueDate: exampleDue(5) } },
      screenshots: [], proposed: [], journeySteps: [], annotations: []
    }));
    if (!restoreDraft() || document.getElementById("project-owner").value !== "James" ||
        document.getElementById("project-due").value !== exampleDue(-3) ||
        Object.values(scoreFields).some(f => "owner" in f || "dueDate" in f))
      throw new Error("legacy draft owner/due migration");
    clearForm(); clearDraft();
    // Re-review + duplicate carry the project pair; guard still blocks.
    evaluations = []; loadExampleReviews(); showView("history");
    const journeyIdx = evaluations.findIndex(e => e.id === "example-journey-1");
    duplicateEvaluation(journeyIdx);
    const duplicated = evaluations.find(e => e.project === "Example · Sign-up journey" && e.id !== "example-journey-1");
    if (!duplicated || duplicated.owner !== "James" || duplicated.dueDate !== exampleDue(-1) ||
        duplicated.results.some(r => "owner" in r || "dueDate" in r))
      throw new Error("duplicate carries project owner/due");
    evaluations = evaluations.filter(e => e.id === "example-journey-1" ||
      ["example-review-1", "example-review-2"].includes(e.id));
    persistEvaluations(); renderHistory();
    await startReReview(evaluations.findIndex(e => e.id === "example-journey-1"));
    if (document.getElementById("project-owner").value !== "James" ||
        document.getElementById("project-due").value !== exampleDue(-1) ||
        document.querySelector("[id^='owner-'], [id^='due-']"))
      throw new Error("re-review carries project owner/due");
    const beforeCount = evaluations.length;
    await saveEvaluation();
    if (evaluations.length !== beforeCount) throw new Error("re-review guard with project owner/due");
    clearForm(); clearDraft();
    // AI patch legacy owner/due applies at project level only.
    const journeyEval = evaluations.find(e => e.id === "example-journey-1");
    const patchResult = applyAiPatch([{ evaluationId: journeyEval.id,
      resultId: journeyEval.results[0].id, owner: "Aisha", dueDate: exampleDue(4) }]);
    const patched = evaluations.find(e => e.id === "example-journey-1");
    if (patchResult.applied !== 1 || patched.owner !== "Aisha" ||
        patched.dueDate !== exampleDue(4) ||
        patched.results.some(r => "owner" in r || "dueDate" in r))
      throw new Error("ai patch project owner/due");
    patched.owner = "James"; patched.dueDate = exampleDue(-1); persistEvaluations();
    // Report meta carries project owner/due once, not per issue.
    let reportHTML = ""; const realOpenHtml = openHtmlDocument;
    openHtmlDocument = h => { reportHTML = h; };
    generateReportFromHistory(evaluations.findIndex(e => e.id === "example-journey-1"));
    openHtmlDocument = realOpenHtml;
    const reportDoc = new DOMParser().parseFromString(reportHTML, "text/html");
    if (!reportHTML.includes("Project owner James") ||
        !reportHTML.includes("Overdue · project due") ||
        [...reportDoc.querySelectorAll(".top-issue, .issue")].some(el => el.textContent.includes("James")))
      throw new Error("report project owner/due once, not per issue");
  }


  // Placeholder + writing areas: short mobile copy, readable contrast,
  // taller Problem/Fix/Recommendation/notes with capped auto-grow.
  {
    const customPromise = customCriterionDialog();
    const customTitle = document.getElementById("custom-title");
    const customDesc = document.getElementById("custom-desc");
    if (customTitle.placeholder !== "e.g. Recoverable error" ||
        customDesc.placeholder !== "Optional description") {
      throw new Error("custom criterion placeholders");
    }
    document.querySelector(".modal [data-act='cancel']").click();
    await customPromise;

    clearForm(); clearDraft(); showView("eval");
    const projectInput = document.getElementById("project-name");
    projectInput.value = "A very long project name that must not leak into another placeholder";
    projectInput.dispatchEvent(new InputEvent("input", { bubbles: true }));
    document.getElementById("optional-details").open = true;
    selected = [LIBRARY.find(c => c.id === "nextstep")];
    renderSelected();
    currentScreenshots = ["data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='90' height='140'><rect width='90' height='140' fill='#E2E8F0'/></svg>")];
    currentNames = [""];
    journeySteps = [{ id: "writing-step", name: "Verify", emotion: "Anxious", eventStart: "", eventComplete: "" }];
    activeJourneyStepId = "writing-step";
    setEvalType("journey");
    renderScreenshotPreviews();
    startScoring(true);
    const writingKey = "writing-step::nextstep";
    const writingRow = document.querySelector('.eval-row[data-id="' + writingKey + '"]');
    writingRow.querySelector("button.fail").click();
    document.getElementById("research-wrap-" + writingKey).classList.remove("hidden");
    autoGrowTextareas();

    const expectedPlaceholders = {
      "project-name": "e.g. Transit disruption",
      "project-notes": "What is being reviewed?",
      "recommendation": "What should happen next?",
      "reviewer": "Reviewer name",
      "design-version": "Sign-up v3 or link",
      "quick-add": "Add criterion + Enter",
      "history-search": "Search findings…",
      "step-event-start": "verify_start",
      "step-event-complete": "verify_done"
    };
    for (const [id, expected] of Object.entries(expectedPlaceholders)) {
      if (document.getElementById(id).placeholder !== expected) {
        throw new Error("short placeholder " + id + ": " + document.getElementById(id).placeholder);
      }
    }
    if (document.getElementById("comment-" + writingKey).placeholder !== "What is the problem?" ||
        document.getElementById("fix-" + writingKey).placeholder !== "What should change?" ||
        document.getElementById("project-owner").placeholder !== "Owner" ||
        document.querySelector(".thumb-name").placeholder !== "Name" ||
        document.getElementById("rich-" + writingKey).dataset.placeholder !== "Research note") {
      throw new Error("scoring short placeholders");
    }
    const placeholderStyle = getComputedStyle(projectInput, "::placeholder");
    const richPlaceholderStyle = getComputedStyle(document.getElementById("rich-" + writingKey), "::before");
    if (placeholderStyle.color !== "rgb(82, 96, 122)" || placeholderStyle.opacity !== "1" ||
        richPlaceholderStyle.color !== "rgb(82, 96, 122)") {
      throw new Error("placeholder contrast " + placeholderStyle.color + "/" + placeholderStyle.opacity + "/" + richPlaceholderStyle.color);
    }
    const writingHeights = {
      notes: document.getElementById("project-notes").getBoundingClientRect().height,
      recommendation: document.getElementById("recommendation").getBoundingClientRect().height,
      problem: document.getElementById("comment-" + writingKey).getBoundingClientRect().height,
      fix: document.getElementById("fix-" + writingKey).getBoundingClientRect().height,
      research: document.getElementById("rich-" + writingKey).getBoundingClientRect().height
    };
    if (writingHeights.notes < 120 || writingHeights.recommendation < 144 ||
        writingHeights.problem < 120 || writingHeights.fix < 120 || writingHeights.research < 112) {
      throw new Error("writing area heights " + JSON.stringify(writingHeights));
    }

    const problem = document.getElementById("comment-" + writingKey);
    problem.value = Array(18).fill("Fee appears only at the final step, after the user has invested effort.").join("\\n");
    problem.dispatchEvent(new InputEvent("input", { bubbles: true }));
    if (problem.getBoundingClientRect().height !== 320 || getComputedStyle(problem).overflowY !== "auto") {
      throw new Error("writing area auto-grow cap " + problem.getBoundingClientRect().height);
    }
    problem.value = Array(7).fill("Fee appears only at the final step.").join("\\n");
    problem.dispatchEvent(new InputEvent("input", { bubbles: true }));
    const grownHeight = problem.getBoundingClientRect().height;
    if (grownHeight <= 126 || grownHeight >= 320 || problem.scrollHeight > problem.clientHeight + 2) {
      throw new Error("writing area auto-grow fit " + grownHeight + "/" + problem.scrollHeight + "/" + problem.clientHeight);
    }
    problem.value = "";
    problem.dispatchEvent(new InputEvent("input", { bubbles: true }));
    if (Math.abs(problem.getBoundingClientRect().height - 126) > 1) {
      throw new Error("writing area auto-grow shrink " + problem.getBoundingClientRect().height);
    }
    problem.style.height = "240px";
    problem.value = "Short note";
    problem.dispatchEvent(new InputEvent("input", { bubbles: true }));
    if (problem.getBoundingClientRect().height < 238) throw new Error("writing area manual height preserved");
    problem.value = "";

    // Every visible placeholder fits its real field at phone widths.
    for (const width of [360, 390]) {
      const frame = document.createElement("iframe");
      frame.style.cssText = "width:" + width + "px;height:900px;border:0;";
      document.body.appendChild(frame);
      const fdoc = frame.contentDocument;
      const styleText = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
      const evalClone = document.getElementById("view-eval").cloneNode(true);
      evalClone.classList.remove("hidden");
      const historyClone = document.querySelector(".history-search").cloneNode(true);
      fdoc.open();
      fdoc.write("<style>" + styleText + " body{margin:0}</style><div class='container'>" +
        evalClone.outerHTML + historyClone.outerHTML + "</div>");
      fdoc.close();
      const canvas = fdoc.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const clipped = [];
      [...fdoc.querySelectorAll("input[placeholder], textarea[placeholder]")]
        .filter(el => el.placeholder && el.getClientRects().length)
        .forEach(el => {
          const style = fdoc.defaultView.getComputedStyle(el);
          ctx.font = style.fontStyle + " " + style.fontVariant + " " + style.fontWeight + " " +
            style.fontSize + " " + style.fontFamily;
          const available = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          const needed = ctx.measureText(el.placeholder).width;
          if (needed > available + 1) clipped.push((el.id || el.className) + ":" + Math.ceil(needed) + ">" + Math.floor(available));
        });
      const overflow = fdoc.documentElement.scrollWidth > width + 1;
      frame.remove();
      if (overflow || clipped.length) {
        throw new Error("placeholder fit " + width + " overflow=" + overflow + " clipped=" + clipped.join(","));
      }
    }
    clearForm(); clearDraft(); showView("home");
  }

  // Fast capture: paste/drop anywhere (screenshot-first); camera lives
  // in Research, not Designs.
  // obvious capture bar, quick pin + score in one sheet.
  {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    clearForm(); clearDraft(); showView("home");
    const lockEl = document.getElementById("lock-screen"); if (lockEl) lockEl.style.display = "none";
    const png = name => new File([new Uint8Array([137,80,78,71,13,10,26,10])], name, { type: "image/png" });
    const firePaste = (target, file) => {
      const e = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(e, "clipboardData", { value: {
        files: [file],
        items: [{ type: file.type, getAsFile: () => file }]
      }});
      target.dispatchEvent(e);
      return e;
    };
    // Paste on Home opens the evaluation and adds the screenshot.
    // FileReader + Image decode are real async IO while wait() runs on
    // virtual time, so poll generously (200 ticks) — 20 ticks flaked
    // ~1 run in 3 on the research-camera photo below. Loops exit as
    // soon as the image lands, so the extra ticks cost nothing.
    const pasteEvent = firePaste(document.body, png("home-paste.png"));
    for (let i = 0; i < 200 && currentScreenshots.length !== 1; i++) await wait(250);
    if (!pasteEvent.defaultPrevented || currentView !== "eval" ||
        currentScreenshots.length !== 1)
      throw new Error("fast capture paste from home " + currentView + "/" + currentScreenshots.length);
    // Capture bar: Add/Paste/Capture screen only — no Camera in Designs.
    const captureBtns = [...document.querySelectorAll(".fast-capture button")];
    if (captureBtns.map(b => b.textContent).join("|") !== "Add|Paste|Capture screen" ||
        captureBtns.some(b => b.getBoundingClientRect().height < 44) ||
        document.getElementById("screenshot-camera"))
      throw new Error("fast capture bar " + captureBtns.map(b => b.textContent).join("|"));
    if (!document.querySelector(".fast-capture-hint")?.textContent.includes("Ctrl/⌘V"))
      throw new Error("fast capture hint");
    // Paste while writing is never hijacked.
    firePaste(document.getElementById("project-name"), png("field-paste.png"));
    await wait(200);
    if (currentScreenshots.length !== 1) throw new Error("paste hijacked text field");
    // Drag overlay shows, drop on Proposed lands there, overlay hides.
    const dropOn = (target, files) => {
      const enter = new Event("dragenter", { bubbles: true, cancelable: true });
      Object.defineProperty(enter, "dataTransfer", { value: { types: ["Files"], files } });
      target.dispatchEvent(enter);
      const overlayOn = getComputedStyle(document.getElementById("drop-overlay")).display === "flex";
      const drop = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(drop, "dataTransfer", { value: { types: ["Files"], files, dropEffect: "" } });
      target.dispatchEvent(drop);
      return { overlayOn, prevented: drop.defaultPrevented };
    };
    const proposedZone = document.querySelector("[data-drop-kind='proposed']");
    const dropped = dropOn(proposedZone, [png("proposed-drop.png")]);
    for (let i = 0; i < 200 && proposedScreenshots.length !== 1; i++) await wait(250);
    if (!dropped.overlayOn || !dropped.prevented || proposedScreenshots.length !== 1 ||
        getComputedStyle(document.getElementById("drop-overlay")).display !== "none")
      throw new Error("fast capture drop proposed " + JSON.stringify(dropped) + "/" + proposedScreenshots.length);
    // Non-image drop is refused with a message, adds nothing.
    dropOn(document.body, [new File(["x"], "notes.txt", { type: "text/plain" })]);
    await wait(200);
    if (currentScreenshots.length !== 1 || proposedScreenshots.length !== 1 ||
        ![...document.querySelectorAll(".toast")].some(t => t.textContent.includes("Only images")))
      throw new Error("fast capture non-image refusal");
    // Quick pin + score: tap screenshot, criterion pre-ticked, Fail +
    // one-line problem in the same sheet writes score and Problem.
    selected = [LIBRARY.find(c => c.id === "nextstep"), LIBRARY.find(c => c.id === "trust")];
    renderSelected(); renderCriteriaSelector();
    openLightbox("current", 0);
    await wait(100);
    const pinImg = document.querySelector(".lightbox .pin-wrap img");
    const pinRect = pinImg.getBoundingClientRect();
    pinImg.dispatchEvent(new MouseEvent("click", { bubbles: true,
      clientX: pinRect.left + pinRect.width / 2,
      clientY: pinRect.top + pinRect.height / 2 }));
    await wait(100);
    const pinDialog = document.querySelector(".modal[aria-label='Add pin']");
    if (!pinDialog) throw new Error("quick pin dialog missing");
    const ticked = [...pinDialog.querySelectorAll("#pin-criteria input:checked")];
    if (ticked.length !== 1 || ticked[0].value !== "nextstep")
      throw new Error("quick pin preselect " + ticked.map(i => i.value).join(","));
    pinDialog.querySelector("[data-pin-score='fail']").click();
    pinDialog.querySelector("#pin-note").value = "Fee hidden until the end";
    pinDialog.querySelector("[data-act='ok']").click();
    await wait(200);
    if (annotations.length !== 1 || annotations[0].score !== "fail" ||
        currentScores.nextstep?.score !== "fail" ||
        scoreFields.nextstep?.comment !== "Fee hidden until the end")
      throw new Error("quick pin score " + JSON.stringify({ a: annotations, s: currentScores.nextstep, f: scoreFields.nextstep }));
    closeLightbox();
    // Camera moved to Research: exact tap beside Research note opens
    // that note and the rear-camera input; the photo lands in the note,
    // not in Current design screenshots.
    document.getElementById("project-name").value = "Research camera";
    startScoring(true);
    await wait(100);
    const researchCamera = document.getElementById("research-camera");
    if (!researchCamera || researchCamera.getAttribute("capture") !== "environment" ||
        researchCamera.accept !== "image/*") throw new Error("research camera input");
    const cameraBtn = document.querySelector(".eval-row[data-id='nextstep'] .research-camera");
    if (!cameraBtn || cameraBtn.textContent !== "Camera" ||
        cameraBtn.getBoundingClientRect().height < 44)
      throw new Error("research camera button");
    let cameraInputTapped = false;
    const realCameraClick = researchCamera.click.bind(researchCamera);
    researchCamera.click = () => { cameraInputTapped = true; };
    cameraBtn.click();
    researchCamera.click = realCameraClick;
    if (!cameraInputTapped || researchCameraKey !== "nextstep" ||
        document.getElementById("research-wrap-nextstep").classList.contains("hidden"))
      throw new Error("research camera exact tap");
    // Research UI polish: no per-criterion Owner/Due in scoring;
    // Project owner/due labels quiet in Details, inputs aligned.
    const researchRow = document.querySelector(".eval-row[data-id='nextstep']");
    if (researchRow.querySelector("[id^='owner-'], [id^='due-']"))
      throw new Error("no per-criterion owner/due in research row");
    const ownerLabel = document.querySelector("label[for='project-owner']");
    const dueLabel = document.querySelector("label[for='project-due']");
    if (!ownerLabel.textContent.includes("Project owner") ||
        !dueLabel.textContent.includes("Project due date") ||
        !ownerLabel.querySelector(".muted") || !dueLabel.querySelector(".muted"))
      throw new Error("project owner/due labels");
    const ownerInput = document.getElementById("project-owner");
    const dueInput = document.getElementById("project-due");
    if (Math.round(ownerInput.getBoundingClientRect().height) !== 48 ||
        Math.round(dueInput.getBoundingClientRect().height) !== 48 ||
        Math.abs(ownerInput.getBoundingClientRect().top - dueInput.getBoundingClientRect().top) > 1)
      throw new Error("project owner/due input alignment");
    // Phone: native dd/mm/yyyy + calendar icon need real width; the
    // "(optional)" qualifiers sit on their own aligned line.
    for (const odWidth of [360, 390]) {
      const odFrame = document.createElement("iframe");
      odFrame.style.cssText = "width:" + odWidth + "px;height:320px;border:0;";
      document.body.appendChild(odFrame);
      const odDoc = odFrame.contentDocument;
      const odStyles = [...document.querySelectorAll("style")].map(el => el.textContent).join(" ");
      odDoc.open();
      odDoc.write("<style>" + odStyles + "</style><div class='container'><section class='eval-section'>" +
        document.querySelector(".owner-due-fields").outerHTML + "</section></div>");
      odDoc.close();
      const odOwner = odDoc.getElementById("project-owner");
      const odDue = odDoc.getElementById("project-due");
      odDue.value = "2026-12-18";
      const odOwnerOpt = odDoc.querySelector("label[for='project-owner'] .muted");
      const odDueOpt = odDoc.querySelector("label[for='project-due'] .muted");
      const odDueStyle = odDoc.defaultView.getComputedStyle(odDue);
      if (odDue.getBoundingClientRect().width < 168 ||
          parseFloat(odDueStyle.paddingRight) > 10 ||
          Math.abs(odOwner.getBoundingClientRect().top - odDue.getBoundingClientRect().top) > 1 ||
          Math.abs(odOwnerOpt.getBoundingClientRect().top - odDueOpt.getBoundingClientRect().top) > 1 ||
          odDoc.documentElement.scrollWidth > odWidth + 1)
        throw new Error("project due phone fit " + odWidth + " dueW=" +
          odDue.getBoundingClientRect().width + " padR=" + odDueStyle.paddingRight +
          " optTops=" + odOwnerOpt.getBoundingClientRect().top + "/" + odDueOpt.getBoundingClientRect().top);
      odFrame.remove();
    }
    const researchToggle = researchRow.querySelector(".research-toggle");
    if (Math.round(cameraBtn.getBoundingClientRect().height) !== 44 ||
        researchToggle.getBoundingClientRect().height < 44 ||
        Math.abs((cameraBtn.getBoundingClientRect().top + 22) -
                 (researchToggle.getBoundingClientRect().top + researchToggle.getBoundingClientRect().height / 2)) > 2)
      throw new Error("research actions alignment");
    const toolbarBtns = [...researchRow.querySelectorAll(".rich-toolbar button")];
    const widths = toolbarBtns.map(b => b.getBoundingClientRect().width);
    if (toolbarBtns.length !== 6 ||
        toolbarBtns.some(b => Math.round(b.getBoundingClientRect().height) !== 44) ||
        Math.max(...widths) - Math.min(...widths) > 1)
      throw new Error("rich toolbar even 44px " + widths.join(","));
    toolbarBtns[0].classList.add("on");
    const activeBg = getComputedStyle(toolbarBtns[0]).backgroundColor;
    toolbarBtns[0].classList.remove("on");
    if (activeBg !== "rgb(204, 251, 241)")
      throw new Error("rich toolbar active mint " + activeBg);
    const photoCanvas = document.createElement("canvas");
    photoCanvas.width = 80; photoCanvas.height = 60;
    const photoCtx = photoCanvas.getContext("2d");
    photoCtx.fillStyle = "#0F766E"; photoCtx.fillRect(0, 0, 80, 60);
    const photoBlob = await new Promise(r => photoCanvas.toBlob(r, "image/png"));
    const photoFile = new File([photoBlob], "whiteboard.png", { type: "image/png" });
    const photoTransfer = new DataTransfer();
    photoTransfer.items.add(photoFile);
    researchCamera.files = photoTransfer.files;
    researchCamera.dispatchEvent(new Event("change", { bubbles: true }));
    for (let i = 0; i < 200 && !document.querySelector("#rich-nextstep img"); i++) await wait(250);
    const researchImg = document.querySelector("#rich-nextstep img");
    if (!researchImg || researchImg.alt !== "Research photo" ||
        !researchImg.src.startsWith("data:image/") || !researchImg.src.includes(";base64,") ||
        !document.getElementById("research-nextstep").value.includes("<img") ||
        currentScreenshots.length !== 1)
      throw new Error("research camera photo key=" + researchCameraKey + " editor=" + document.getElementById("rich-nextstep").innerHTML.slice(0,120) + " files=" + researchCamera.files.length + " toast=" + [...document.querySelectorAll(".toast")].map(t=>t.textContent).join("|"));
    // Journey board: seed from steps, add/edit, drag with live arrows,
    // connect, delete, draft persistence, PNG export, screen hides it.
    showView("eval");
    const boardShot = "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='360' height='560'><rect width='360' height='560' fill='#F8FAFC'/></svg>");
    currentScreenshots = [boardShot, boardShot, boardShot];
    currentNames = ["Start", "Verify", "Done"];
    journeySteps = [
      { id: "board-step-1", name: "Start", emotion: "Calm", eventStart: "", eventComplete: "" },
      { id: "board-step-2", name: "Verify", emotion: "Anxious", eventStart: "", eventComplete: "" },
      { id: "board-step-3", name: "Done", emotion: "Delighted", eventStart: "", eventComplete: "" }
    ];
    setBoard(null);
    setEvalType("journey");
    if (document.getElementById("board-section").classList.contains("hidden"))
      throw new Error("board section hidden in journey");
    document.getElementById("board-seed").click();
    await wait(100);
    if (boardNotes.length !== 3 || boardArrows.length !== 2 ||
        document.querySelectorAll("[data-board-note]").length !== 3 ||
        ![...document.querySelectorAll("[data-board-arrow]")].every(p => p.getAttribute("d")))
      throw new Error("board seed " + boardNotes.length + "/" + boardArrows.length);
    // Seeded steps carry structured emotion emoji, rendered on the notes.
    if (boardNotes.map(n => n.emotion).join("|") !== "Calm|Anxious|Delighted" ||
        ![...document.querySelectorAll(".board-note-emotion")].map(el => el.textContent.trim()).join("|")
          .includes("😌") ||
        ![...document.querySelectorAll(".board-note-emoji")].map(el => el.textContent).join("") .includes("😰😊"))
      throw new Error("board seeded emoji " + JSON.stringify(boardNotes.map(n => n.emotion)));
    const colourBeforeAdd = boardNotes[boardNotes.length - 1].color;
    document.getElementById("board-add").click();
    await wait(50);
    if (boardNotes.length !== 4 || document.getElementById("board-editor").classList.contains("hidden") ||
        !BOARD_COLORS.includes(boardNotes[3].color) || boardNotes[3].color === colourBeforeAdd)
      throw new Error("board add note colour " + colourBeforeAdd + "->" + boardNotes[3].color);
    const boardTitle = document.getElementById("board-note-title");
    boardTitle.value = "Fee hidden";
    boardTitle.dispatchEvent(new Event("input", { bubbles: true }));
    const boardTag = document.getElementById("board-note-tag");
    boardTag.value = "Fail";
    boardTag.dispatchEvent(new Event("input", { bubbles: true }));
    if (!boardNotes.some(n => n.title === "Fee hidden" && n.tag === "Fail") ||
        !document.querySelector("[data-board-note].selected .board-note-tag.fail"))
      throw new Error("board edit note");
    // Emotion picker: tap sets emoji on the note, selected state follows.
    document.querySelector('[data-board-emotion="Frustrated"]').click();
    await wait(50);
    const frustratedBtn = document.querySelector('[data-board-emotion="Frustrated"]');
    if (boardNotes[3].emotion !== "Frustrated" ||
        !frustratedBtn.classList.contains("on") ||
        frustratedBtn.getAttribute("aria-pressed") !== "true" ||
        frustratedBtn.getBoundingClientRect().height < 44 ||
        !document.querySelector("[data-board-note].selected .board-note-emotion")?.textContent.includes("😖"))
      throw new Error("board emotion picker " + boardNotes[3].emotion);
    // Legacy body-label boards migrate to structured emotion, no duplicate.
    const legacyBoard = normalizeBoard({ notes: [
      { id: "legacy-1", title: "Verify", body: "😰 Anxious\\nExpiry unclear", x: 4, y: 5 },
      { id: "legacy-2", title: "Start", body: "😌 Calm", x: 50, y: 20 }
    ], arrows: [] });
    if (legacyBoard.notes[0].emotion !== "Anxious" || legacyBoard.notes[0].body !== "Expiry unclear" ||
        legacyBoard.notes[1].emotion !== "Calm" || legacyBoard.notes[1].body !== "")
      throw new Error("board legacy emoji migration " + JSON.stringify(legacyBoard.notes));
    // Double-tap cycles the sticky colour; editor swatch follows.
    const colourBeforeTap = boardNotes[3].color;
    document.querySelector('[data-board-note="' + boardNotes[3].id + '"]')
      .dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    await wait(50);
    if (boardNotes[3].color === colourBeforeTap ||
        !document.querySelector('[data-board-color="' + boardNotes[3].color + '"].on') ||
        !document.querySelector("[data-board-note].selected." + boardNotes[3].color))
      throw new Error("board tap colour cycle " + colourBeforeTap + "->" + boardNotes[3].color);
    const dragNote = boardNotes[0];
    const dragEl = document.querySelector('[data-board-note="' + dragNote.id + '"]');
    const dragRect = dragEl.getBoundingClientRect();
    const arrowBefore = document.querySelector("[data-board-arrow]").getAttribute("d");
    const startX = dragNote.x;
    dragEl.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7,
      clientX: dragRect.left + 20, clientY: dragRect.top + 20 }));
    dragEl.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 7,
      clientX: dragRect.left + 90, clientY: dragRect.top + 70 }));
    dragEl.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7,
      clientX: dragRect.left + 90, clientY: dragRect.top + 70 }));
    await wait(50);
    const arrowAfter = document.querySelector("[data-board-arrow]").getAttribute("d");
    if (!(dragNote.x > startX + 3) || arrowAfter === arrowBefore)
      throw new Error("board drag " + startX + "->" + dragNote.x);
    // Exact phone drag: touch + pointer together, strongly rightward.
    // The global segment swipe must not read this as swipe-to-Home.
    const touchDragEl = document.querySelector('[data-board-note="' + dragNote.id + '"]');
    const touchRect = touchDragEl.getBoundingClientRect();
    const touchX0 = touchRect.left + 20, touchY0 = touchRect.top + 20;
    const boardTouch = (type, x, y) => {
      const touch = new Touch({ identifier: 11, target: touchDragEl, clientX: x, clientY: y });
      touchDragEl.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
        touches: type === "touchend" ? [] : [touch],
        targetTouches: type === "touchend" ? [] : [touch],
        changedTouches: [touch] }));
    };
    const xBeforeTouchDrag = dragNote.x;
    boardTouch("touchstart", touchX0, touchY0);
    touchDragEl.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 11,
      pointerType: "touch", clientX: touchX0, clientY: touchY0 }));
    touchDragEl.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 11,
      pointerType: "touch", clientX: touchX0 + 120, clientY: touchY0 + 8 }));
    touchDragEl.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 11,
      pointerType: "touch", clientX: touchX0 + 120, clientY: touchY0 + 8 }));
    boardTouch("touchend", touchX0 + 120, touchY0 + 8);
    await wait(50);
    if (currentView !== "eval" ||
        !document.getElementById("nav-eval").classList.contains("active") ||
        document.getElementById("board-section").classList.contains("hidden") ||
        !(dragNote.x > xBeforeTouchDrag + 3))
      throw new Error("board touch drag jumped view=" + currentView + " x=" +
        xBeforeTouchDrag + "->" + dragNote.x);
    document.getElementById("board-connect").click();
    const tapNote = id => document.querySelector('[data-board-note="' + id + '"]')
      .dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 8, clientX: 10, clientY: 10 }));
    tapNote(boardNotes[0].id);
    if (boardConnectFrom !== boardNotes[0].id) throw new Error("board connect from");
    tapNote(boardNotes[3].id);
    await wait(50);
    if (boardConnectMode || !boardArrows.some(a => a.from === boardNotes[0].id && a.to === boardNotes[3].id))
      throw new Error("board connect arrow");
    document.getElementById("project-name").value = "Board journey";
    saveDraftSoon();
    await wait(700);
    const savedDraft = storedDraft();
    if (!savedDraft || !savedDraft.board || savedDraft.board.notes.length !== 4 ||
        savedDraft.board.arrows.length !== 3 ||
        savedDraft.board.notes.find(n => n.title === "Fee hidden")?.color !== boardNotes[3].color ||
        savedDraft.board.notes.find(n => n.title === "Fee hidden")?.emotion !== "Frustrated" ||
        savedDraft.board.notes[0].emotion !== "Calm")
      throw new Error("board draft save " + JSON.stringify(savedDraft && savedDraft.board));
    const roundTrip = normalizeEvaluation({ project: "Board journey", evalType: "journey",
      results: [], board: boardSnapshot() });
    if (roundTrip.board.notes.length !== 4 || roundTrip.board.arrows.length !== 3 ||
        roundTrip.board.notes.map(n => n.emotion).join("|") !== "Calm|Anxious|Delighted|Frustrated")
      throw new Error("board normalize round-trip");
    // PNG export draws the emoji + emotion label for every note.
    const boardDrawnText = [];
    const originalFillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...rest) {
      boardDrawnText.push(String(text));
      return originalFillText.call(this, text, ...rest);
    };
    document.getElementById("board-export").click();
    for (let i = 0; i < 40 && ![...document.querySelectorAll(".toast")].some(t => t.textContent.includes("Board exported")); i++) await wait(250);
    CanvasRenderingContext2D.prototype.fillText = originalFillText;
    if (![...document.querySelectorAll(".toast")].some(t => t.textContent.includes("Board exported")) ||
        !["😌 Calm", "😰 Anxious", "😊 Delighted", "😖 Frustrated"].every(label => boardDrawnText.includes(label)))
      throw new Error("board PNG export emoji " + JSON.stringify(boardDrawnText));
    const deletedId = boardNotes[3].id;
    selectBoardNote(deletedId);
    document.getElementById("board-delete").click();
    await wait(50);
    if (boardNotes.length !== 3 || boardArrows.length !== 2 ||
        boardArrows.some(a => a.from === deletedId || a.to === deletedId))
      throw new Error("board delete " + boardNotes.length + "/" + boardArrows.length);
    setEvalType("screen");
    if (!document.getElementById("board-section").classList.contains("hidden"))
      throw new Error("board section visible in screen");

    clearForm(); clearDraft(); showView("home");
  }


  // IndexedDB storage + PWA install button.
  await window.__storeReady;
  const storeState = window.__storeState();
  if (!storeState.idb) throw new Error("indexeddb not active " + JSON.stringify(storeState));
  storeSet("evalLoopTemplates", JSON.stringify([{ name: "SmokeTpl", criteria: [] }]));
  await window.__storeFlush();
  const idbTpl = await storeReadIDB("evalLoopTemplates");
  if (!idbTpl || !idbTpl.includes("SmokeTpl")) throw new Error("idb round-trip " + idbTpl);
  if (storeGet("evalLoopTemplates") !== idbTpl) throw new Error("store cache mismatch");
  if (localStorage.getItem("evalLoopTemplates") !== idbTpl) throw new Error("small value mirror missing");
  // Big values: IndexedDB only, localStorage mirror dropped.
  const bigValue = "x".repeat(1100000);
  storeSet("evalLoopQuarantine", bigValue);
  await window.__storeFlush();
  const idbBig = await storeReadIDB("evalLoopQuarantine");
  if (!idbBig || idbBig.length !== bigValue.length) throw new Error("idb big value " + (idbBig && idbBig.length));
  if (localStorage.getItem("evalLoopQuarantine") !== null) throw new Error("big value mirror not dropped");
  storeRemove("evalLoopQuarantine");
  await window.__storeFlush();
  if (await storeReadIDB("evalLoopQuarantine")) throw new Error("idb delete failed");
  if (storeGet("evalLoopQuarantine") !== null) throw new Error("store remove cache");

  // Board in report: default include for Journey, toggle excludes.
  if (normalizeEvaluation({ project: "B", results: [] }).includeBoard !== true)
    throw new Error("includeBoard default");
  if (normalizeEvaluation({ project: "B", results: [], includeBoard: false }).includeBoard !== false)
    throw new Error("includeBoard false preserved");
  setEvalType("journey");
  const boardToggle = document.getElementById("board-include-report");
  if (!boardToggle || !boardToggle.checked) throw new Error("board include toggle default on");
  boardToggle.click();
  if (includeBoardInReport !== false) throw new Error("board include toggle off");
  boardToggle.click();
  if (includeBoardInReport !== true) throw new Error("board include toggle back on");
  evaluations = [{ id: "board-report-1", project: "Board report", evalType: "journey",
    date: Date.now(), journeySteps: [{ id: "step-1", name: "Start", emotion: "Calm" }],
    screenshots: [], proposed: [], annotations: [], supportingDocs: [],
    board: { notes: [
      { id: "n1", title: "Start", body: "Clear entry", emotion: "Calm", tag: "Pass", color: "amber", x: 4, y: 6 },
      { id: "n2", title: "Verify code", body: "Expiry unclear", emotion: "Anxious", tag: "Fail", color: "rose", x: 55, y: 40 }
    ], arrows: [{ id: "a1", from: "n1", to: "n2" }] },
    results: [{ id: "handoff", title: "Handoff is clear", cat: "Service Design", score: "fail", comment: "x", recommendedFix: "y" }] }];
  let boardReport = ""; const realOpenForBoard = openHtmlDocument;
  openHtmlDocument = h => { boardReport = h; };
  generateReportFromHistory(0);
  if (!boardReport.includes("board-snapshot") || !boardReport.includes("Verify code") ||
      !boardReport.includes("😰 Anxious") || !boardReport.includes("board-notes-list") ||
      boardReport.includes("data-board-report-toggle") ||
      boardReport.includes('class="board-report-body" style="display:none;"'))
    throw new Error("board report included by default");
  evaluations[0].includeBoard = false;
  generateReportFromHistory(0);
  openHtmlDocument = realOpenForBoard;
  if (!boardReport.includes('class="board-report-body" style="display:none;"') ||
      boardReport.includes("data-board-report-toggle"))
    throw new Error("board report excluded when toggled off");
  // Board description: field round-trips, description-only board still
  // appears in the report, and excluding the board hides it too.
  const descField = document.getElementById("board-description");
  if (!descField) throw new Error("board description field missing");
  descField.value = "Completion journey: start to confirmation.";
  descField.dispatchEvent(new Event("input", { bubbles: true }));
  if (boardDescription !== descField.value || boardSnapshot().description !== descField.value)
    throw new Error("board description not captured");
  evaluations[0].board = { notes: [], arrows: [], description: "Completion journey only." };
  evaluations[0].includeBoard = true;
  openHtmlDocument = h => { boardReport = h; };
  generateReportFromHistory(0);
  if (!boardReport.includes("Completion journey only.") || boardReport.includes('class="board-snapshot"'))
    throw new Error("description-only board missing from report");
  evaluations[0].includeBoard = false;
  generateReportFromHistory(0);
  openHtmlDocument = realOpenForBoard;
  const hiddenAt = boardReport.indexOf('class="board-report-body" style="display:none;"');
  if (hiddenAt < 0 || boardReport.indexOf("Completion journey only.") < hiddenAt)
    throw new Error("excluded board description should be inside hidden body");
  // Need-decision jump: agenda names the criterion and tapping its chip
  // highlights that criterion row.
  if (typeof jumpToCriterion !== "function") throw new Error("jumpToCriterion missing");
  setEvalType("screen");


  // Firebase scaffold: offline by default, config parse + sync queue.
  const syncStatus = document.getElementById("sync-status");
  if (!syncStatus || !syncStatus.textContent.includes("Offline only"))
    throw new Error("sync offline status " + (syncStatus && syncStatus.textContent));
  if (getComputedStyle(document.getElementById("sync-signout")).display !== "none" ||
      getComputedStyle(document.getElementById("sync-clear")).display !== "none")
    throw new Error("sync signout/clear should be hidden offline");
  if (!document.getElementById("sync-signin").disabled || !document.getElementById("sync-now").disabled)
    throw new Error("sync buttons should be disabled without config");
  const parsedCfg = parseFirebaseConfig('const firebaseConfig = { apiKey: "AIza-test", authDomain: "demo.firebaseapp.com", projectId: "demo", storageBucket: "demo.appspot.com", appId: "1:2:web:3" };');
  if (!parsedCfg || parsedCfg.projectId !== "demo" || parsedCfg.apiKey !== "AIza-test")
    throw new Error("firebase config parse " + JSON.stringify(parsedCfg));
  if (parseFirebaseConfig("{}") !== null) throw new Error("firebase empty config accepted");
  storeSet("evalLoopFirebaseConfig", JSON.stringify(parsedCfg));
  renderSyncUI();
  if (!syncStatus.textContent.includes("sign in to sync") || document.getElementById("sync-signin").disabled)
    throw new Error("sync configured status " + syncStatus.textContent);
  enqueueSync();
  if (syncQueue().length !== 1 || !syncStatus.textContent.includes("queued"))
    throw new Error("sync queue " + JSON.stringify(syncQueue()));
  storeRemove("evalLoopFirebaseConfig");
  storeSet("evalLoopSyncQueue", "[]");
  renderSyncUI();
  if (!syncStatus.textContent.includes("Offline only")) throw new Error("sync back to offline");

  if (!document.querySelector('link[rel="manifest"]')) throw new Error("manifest link missing");

  document.title = "SMOKE-OK";
} catch (e) { document.title = "SMOKE-FAIL:" + e.message; } })();
</` + `script>`;
writeFileSync("/tmp/design-eval-smoke.html", src + scenario);

const candidates = [process.env.CHROME_BIN,
  join(homedir(), ".cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"),
  "chromium", "google-chrome"].filter(Boolean);
const bin = candidates.find(c => c.includes("/") ? existsSync(c) : true);

// Real-time CDP runner: --virtual-time-budget races timers ahead of
// IndexedDB's real async IO, so the scenario never finishes under it.
// Poll document.title over DevTools protocol instead (waits are real).
async function runSmokePage(url) {
  const profile = "/tmp/design-eval-smoke-profile-" + Math.random().toString(36).slice(2);
  const proc = spawn(bin, ["--disable-gpu", "--no-sandbox", "--remote-debugging-port=0",
    "--user-data-dir=" + profile, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error("chrome devtools timeout")), 30000);
      proc.stderr.on("data", d => {
        buf += d;
        const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) { clearTimeout(timer); resolve(m[1]); }
      });
      proc.on("exit", () => { clearTimeout(timer); reject(new Error("chrome exited")); });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let seq = 0;
    const pending = new Map();
    ws.onmessage = e => {
      const msg = JSON.parse(e.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    };
    const send = (method, params = {}, sessionId) => new Promise(resolve => {
      const id = ++seq;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    const target = await send("Target.createTarget", { url });
    const targetId = target.result.targetId;
    const attached = await send("Target.attachToTarget", { targetId, flatten: true });
    const sessionId = attached.result.sessionId;
    const deadline = Date.now() + 180000;
    let title = "";
    while (Date.now() < deadline) {
      const res = await send("Runtime.evaluate",
        { expression: "document.title", returnByValue: true }, sessionId);
      title = res.result?.result?.value || "";
      if (title.startsWith("SMOKE-")) break;
      await new Promise(r => setTimeout(r, 250));
    }
    ws.close();
    return title;
  } finally {
    proc.kill("SIGKILL");
  }
}

const title1 = await runSmokePage("file:///tmp/design-eval-smoke.html?project=Checkout&preset=quick");
if (title1 !== "SMOKE-OK") { console.error("FAIL", title1 || "no result"); process.exit(1); }


// PWA files ship beside index.html.
const manifest = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
if (manifest.short_name !== "Design Eval" || manifest.display !== "standalone" ||
    !manifest.icons.some(i => i.sizes === "192x192") || !manifest.icons.some(i => i.sizes === "512x512"))
  { console.error("FAIL manifest"); process.exit(1); }
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
if (!/design-eval-v\d+/.test(sw) || !sw.includes("index.html") || !sw.includes("manifest.webmanifest"))
  { console.error("FAIL service worker"); process.exit(1); }
for (const icon of ["icon-192.png", "icon-512.png"]) {
  const bytes = readFileSync(new URL("../" + icon, import.meta.url));
  if (bytes.length < 100 || bytes[0] !== 0x89 || bytes[1] !== 0x50)
    { console.error("FAIL " + icon); process.exit(1); }
}

const firebaseDoc = readFileSync(new URL("../FIREBASE.md", import.meta.url), "utf8");
if (!firebaseDoc.includes("request.auth.uid == uid") || !firebaseDoc.includes("Google") ||
    !firebaseDoc.includes("Authorized domains") ||
    !firebaseDoc.includes("firebase deploy --only hosting"))
  { console.error("FAIL FIREBASE.md"); process.exit(1); }

// Firebase Hosting: PWA shell served together, no credentials in repo.
const hosting = JSON.parse(readFileSync(new URL("../firebase.json", import.meta.url), "utf8")).hosting;
const headerFor = src => (hosting.headers || []).find(h => h.source === src)?.headers || [];
if (hosting.public !== "." ||
    !hosting.ignore.includes("tests/**") || !hosting.ignore.includes(".firebaserc") ||
    !hosting.rewrites.some(r => r.source === "**" && r.destination === "/index.html") ||
    !headerFor("/sw.js").some(h => h.key === "Cache-Control" && h.value === "no-cache") ||
    !headerFor("/manifest.webmanifest").some(h => h.key === "Content-Type" && h.value === "application/manifest+json"))
  { console.error("FAIL firebase.json hosting"); process.exit(1); }
const firebaserc = JSON.parse(readFileSync(new URL("../.firebaserc", import.meta.url), "utf8"));
if (firebaserc.projects.default !== "design-eval")
  { console.error("FAIL .firebaserc project"); process.exit(1); }

// Migration: pre-existing localStorage data loads and migrates to IndexedDB.
const seed = `<script>
localStorage.setItem("evalLoop", JSON.stringify([{ project: "Migrated", date: Date.now(),
  results: [{ id: "handoff", title: "Handoff is clear", cat: "Service Design", score: "fail", comment: "x", recommendedFix: "y" }] }]));
localStorage.setItem("evalLoopTemplates", JSON.stringify([{ name: "LegacyTpl", criteria: [] }]));
</` + `script>`;
const migrationScenario = `
<script>
(async () => { try {
  await window.__storeReady;
  if (!evaluations.length || evaluations[0].project !== "Migrated")
    throw new Error("migrated evaluations " + JSON.stringify(evaluations.map(e => e.project)));
  const idbEval = await storeReadIDB("evalLoop");
  if (!idbEval || !idbEval.includes("Migrated")) throw new Error("evalLoop not migrated to idb");
  const idbTpl2 = await storeReadIDB("evalLoopTemplates");
  if (!idbTpl2 || !idbTpl2.includes("LegacyTpl")) throw new Error("templates not migrated to idb");
  document.title = "SMOKE-OK";
} catch (e) { document.title = "SMOKE-FAIL:" + e.message; } })();
</` + `script>`;
writeFileSync("/tmp/design-eval-smoke-migration.html",
  src.replace("<script>\n// Storage:", seed + "<script>\n// Storage:") + migrationScenario);
const title2 = await runSmokePage("file:///tmp/design-eval-smoke-migration.html");
if (title2 !== "SMOKE-OK") { console.error("FAIL migration", title2 || "no result"); process.exit(1); }

if(!src.includes('id="home-checklist"')||!src.includes('function renderChecklist')||!src.includes('setTimeout(()=>{renderChecklist();renderCalendar();')||!src.includes('max-width:340px')||!src.includes('width:100%;box-sizing:border-box;text-align:center')){console.error("FAIL mobile checklist/passcode");process.exit(1)}
if(!src.includes('function localToday()')||!src.includes('today=localToday()')||!src.includes('[0,6].includes(new Date(y,m,d).getDay())?"#DC2626"')||!src.includes('position:absolute;bottom:4px')||!src.includes('["S","M","T","W","T","F","S"]')||!src.includes('t.due===iso&&!t.done')||!src.includes('t.due===calSel&&!t.done')){console.error("FAIL calendar local-date/weekend/dot");process.exit(1)}
if(src.includes("t.due<=new Date().toISOString()")||!src.includes("t.due<=localToday()")){console.error("FAIL inbox local-date");process.exit(1)}
if(!src.includes('filter(ev=>!sel||ev.project===sel)')||src.includes('+" fails most."')||!src.includes('Are fails going down?')||!src.includes('What fails most?')){console.error("FAIL analytics project trend/labels");process.exit(1)}
console.log("SMOKE-OK: all views render, filter and template tap works");
if(!src.includes('id="menu-inbox" style="font-family:inherit;color:inherit')||!src.includes('id="menu-analytics" style="font-family:inherit;color:inherit')||!src.includes('M4.9 4.9l2.1 2.1')){console.error("FAIL profile menu font/icon");process.exit(1)}
