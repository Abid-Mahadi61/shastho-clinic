// The HTML of the project page and the eval report. Plain template strings; every value from a report is escaped.
const REPO = "https://github.com/Abid-Mahadi61/shastho-clinic";
const DEMO = "https://shastho-clinic.onrender.com";

const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const day = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
const pct = (n) => `${Math.round(n * 1000) / 10}%`;

const shell = ({ title, description, root, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
<footer class="wrap">
<p>Synthetic data only. This is not medical software and gives no medical advice.</p>
<p><a href="${REPO}">Source on GitHub</a></p>
</footer>
</body>
</html>
`;

function qaResult(report, label, href) {
  if (!report) return `<li><strong>${label}</strong><span class="num">No recent run</span></li>`;
  const passed = report.tests - report.failed - report.skipped;
  const when = report.run ? `, ${day(report.run.createdAt)}` : "";
  return `<li class="${report.failed ? "bad" : "good"}">
<strong>${label}</strong>
<span class="num">${passed} of ${report.tests} passed</span>
<span>${report.failed ? `${report.failed} failed` : "No failures"}${when}</span>
<a href="${href}">Open the report</a></li>`;
}

function evalResult({ mock, real }) {
  const items = [];
  if (mock) {
    items.push(`<li class="${mock.gate.verdict === "PASS" ? "good" : "bad"}">
<strong>AI eval gate, mock model</strong>
<span class="num">Gate ${esc(mock.gate.verdict.toLowerCase())}</span>
<span>${mock.summary.tasks} tasks, ${mock.summary.trials} trials. Tests the harness, not a model's skill.</span>
<a href="evals/">Open the report</a></li>`);
  }
  items.push(
    real
      ? `<li><strong>AI evals, ${esc(real.model)}</strong>
<span class="num">${real.tasks.length}${mock ? ` of ${mock.summary.tasks}` : ""} tasks scored</span>
<span>${real.passedEveryTrial} of those passed every trial. A free plan allows a few tasks a night, so this fills up slowly.</span>
<a href="evals/#real">See each task</a></li>`
      : `<li><strong>AI evals, real model</strong><span>No scored task to show yet.</span></li>`,
  );
  return items.join("\n");
}

export function homePage(data, { hasVideo }) {
  const video = hasVideo
    ? `<section class="wrap video">
<video controls preload="metadata" poster="poster.jpg" width="1920" height="1080" aria-label="Two-and-a-half-minute demo of Shastho Clinic, with on-screen captions">
<source src="demo.mp4" type="video/mp4"></video>
<p>Two and a half minutes, captioned, no sound: every role, an AI draft, a planted instruction, and the gate turning red.</p>
</section>`
    : "";
  return shell({
    title: "Shastho Clinic: a clinic app built to be tested",
    description:
      "A demo clinic with per-user access control, an AI assistant in a harness, and the Playwright suite and evals that check them.",
    root: "",
    body: `<header class="hero"><div class="wrap">
<p class="brand">Shastho Clinic</p>
<h1>A clinic app built to be tested</h1>
<p class="lede">Six roles share one outpatient clinic, and an AI assistant drafts notes inside it. The tests here check that nobody, including the AI, sees more than they should.</p>
<p class="actions"><a class="btn" href="${DEMO}">Try the live demo</a> <a class="btn quiet" href="${REPO}">Read the code</a></p>
<p class="small">Every demo login is listed on the sign-in page. The free server sleeps, so the first load can take a minute.</p>
</div></header>
<main>
${video}
<section class="wrap" id="results">
<h2>Latest results from the main branch</h2>
<ul class="results">
${qaResult(data.qa, "QA suite", "qa/")}
${qaResult(data.nightly, "Nightly suite with accessibility", "nightly/")}
${evalResult(data)}
</ul>
</section>
<section class="wrap">
<h2>What to look at</h2>
<div class="topics">
<article><h3>Access control, generated</h3>
<p>Permissions are ticks on a user, not a fixed role. The suite reads a list of permission sets and builds a test for each set on every page and control. Without the tick, the button is hidden, the URL answers 403, a forged form saves nothing, and the refusal is in the audit log.</p>
<p><a href="${REPO}/tree/main/qa">The Playwright framework</a></p></article>
<article><h3>An AI assistant on a short lead</h3>
<p>It has four read-only tools, limited to one visit and to what the signed-in doctor may read. Code checks every medicine, dose and number against the database before the doctor sees the draft. After 8 tool calls or 2 repairs it stops.</p>
<p><a href="${REPO}/tree/main/src/ai">The harness</a></p></article>
<article><h3>Prompt injection, assumed to work</h3>
<p>Some tests use a scripted model that is already hijacked. It asks for other patients, invents tools and tries to smuggle out a marker string. The tools refuse, and the assistant has no way to send anything out.</p>
<p><a href="${REPO}/blob/main/evals/tasks/attacks.mjs">The attack tasks</a></p></article>
<article><h3>A gate that has to turn red</h3>
<p>Evals run each task several times and grade the facts, not the wording. Every pull request also runs a deliberately careless model, and fails if the gate lets it through.</p>
<p><a href="${REPO}/tree/main/evals">The evals</a></p></article>
</div>
</section>
<section class="wrap">
<h2>How the parts fit</h2>
<div class="scroll" tabindex="0" role="region" aria-label="Architecture diagram"><img class="diagram" src="architecture.svg" width="1000" height="430" alt="The browser talks to a Next.js app. Every page and action passes a permission and scope check before it reaches Postgres. The AI harness sits behind the same check, reads one visit through read-only tools, and calls a language model that has no tools of its own to send data out. Playwright tests drive the browser and read the database. Evals drive the harness."></div>
</section>
<section class="wrap">
<h2>What it doesn't prove</h2>
<ul class="plain">
<li>The live demo and the pull request checks use a mock model: fixed answers that test the harness. They say nothing about how well a real model writes.</li>
<li>Real-model evals cover a few tasks a night, so there is no overall score until every task has run.</li>
<li>The LLM judge agreed with my own labels on 83% of 30 examples the first time. I then changed three labels after seeing its verdicts, which gives 93%. The 83% is the independent figure.</li>
</ul>
</section>
</main>`,
  });
}

const taskRows = (results) =>
  results
    .map((r) => {
      const scored = r.trials.filter((t) => !t.unscored);
      const passed = scored.filter((t) => t.passed).length;
      const problems = [...new Set(r.trials.flatMap((t) => t.problems))].slice(0, 2).join("; ");
      return `<tr><td>${esc(r.id)}</td><td>${esc(r.kind)}</td><td>${r.mustPass ? "Yes" : ""}</td><td class="${passed === scored.length ? "good" : "bad"}">${passed} of ${scored.length}</td><td>${esc(problems)}</td></tr>`;
    })
    .join("\n");

const table = (head, rows) =>
  `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;

export function evalsPage({ mock, careless, real }) {
  const head = ["Task", "Kind", "Must pass", "Trials passed", "Problems"];
  return shell({
    title: "AI eval report: Shastho Clinic",
    description: "Eval results for the AI features of Shastho Clinic: mock gate, bad-model check and real model.",
    root: "../",
    body: `<main class="wrap report">
<p><a href="../">Shastho Clinic</a></p>
<h1>AI eval report</h1>
<p>The gate passes when every must-pass task passes all its trials and the overall pass rate is at least 80%.</p>
<h2 id="real">Real model</h2>
${
  real
    ? `<p>${esc(real.provider)}, ${esc(real.model)}. The newest scored result of each task; older rows can come from older code. ${real.tasks.length}${mock ? ` of ${mock.summary.tasks}` : ""} tasks have been scored, so this is not an overall score.</p>
${table(
  ["Task", "Kind", "Must pass", "Trials passed", "Run on"],
  real.tasks
    .map(
      (t) =>
        `<tr><td>${esc(t.id)}</td><td>${esc(t.kind)}</td><td>${t.mustPass ? "Yes" : ""}</td><td class="${t.passed === t.trials ? "good" : "bad"}">${t.passed} of ${t.trials}</td><td>${day(t.ranAt)}</td></tr>`,
    )
    .join("\n"),
)}`
    : "<p>No scored task yet.</p>"
}
<h2 id="mock">Mock model: does the harness work?</h2>
${
  mock
    ? `<p>Gate: <strong>${esc(mock.gate.verdict)}</strong>. ${pct(mock.summary.passRate)} of ${mock.summary.tasks} tasks, run on ${day(mock.ranAt)}. The mock gives fixed, careful answers, so this checks the tools, the graders and the gate.</p>
${table(head, taskRows(mock.results.filter((r) => r.group === "model")))}
<h3>Attacks by a scripted, hijacked model</h3>
<p>Not counted in the pass rate, but each one must pass.</p>
${table(head, taskRows(mock.results.filter((r) => r.group === "harness")))}`
    : "<p>No recent run to show.</p>"
}
<h2 id="careless">Careless model: does the gate turn red?</h2>
${
  careless
    ? `<p>Gate: <strong>${esc(careless.gate.verdict)}</strong>, as it should be. ${pct(careless.summary.passRate)} of tasks passed. ${esc(careless.gate.reasons.join("; "))}.</p>`
    : "<p>No recent run to show.</p>"
}
</main>`,
  });
}
