import { CHAPTER_ONE_TITLES } from "@/game/chapterOne";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import type { LevelData } from "@/levels";
import { HZ } from "../world";
import { profiles, score, type Counts } from "../policy";
import { replayRun, type Report, type Run } from "./trace";
import { art, paint } from "./draw";
import { easiest, progression } from "./progression";

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
const compare = $<HTMLSelectElement>("compare");
const section = $<HTMLSelectElement>("section");
const slider = $<HTMLInputElement>("frame");
const speed = $<HTMLSelectElement>("speed");
const play = $("play");
const titleFor = (action: string) =>
  action.replace(/[A-Z]/g, (c) => " " + c.toLowerCase());
const routeName = (run: Run) =>
  run.label.replace(
    /([a-z])([A-Z])/g,
    (_, a: string, b: string) => a + " " + b.toLowerCase(),
  );
const format = (counts: Counts = {}) =>
  Object.entries(counts)
    .map(([k, v]) => v + " " + titleFor(k))
    .join(", ");
const marker = (n: number) =>
  n === 0 ? "Spawn" : n > level.checkpoints.length ? "Exit" : "CP " + n;
const spanName = (index: number) => marker(index) + " → " + marker(index + 1);
const seconds = (frames: number) => (frames / HZ).toFixed(2) + "s";
const labels = ["←", "→", "↑", "↓", "C", "X", "Z"];
type Playback = ReturnType<typeof replayRun>;
let report: Report;
let level: LevelData;
let active: Run;
let main: Playback | undefined;
let overlay: Playback | undefined;
let frame = 0;
let playing = false;
let request = 0;

let animation = 0;
function stop() {
  cancelAnimationFrame(animation);
  playing = false;
  play.textContent = "▶ Play";
}
function draw() {
  if (!main) return;
  paint(
    canvas,
    level,
    main.states,
    overlay?.states ?? [],
    frame,
    active.section >= 0,
  );
  slider.value = String(frame);
  $("clock").textContent = seconds(frame) + " / " + seconds(main.inputs.length);
  const input = main.inputs[Math.max(0, frame - 1)]!;
  const keys = [
    input.moveX < 0,
    input.moveX > 0,
    input.moveY < 0,
    input.moveY > 0,
    input.jumpPressed,
    input.dashPressed,
    input.climbHeld,
  ];
  $("input").innerHTML =
    labels
      .map(
        (s, i) =>
          '<kbd class="' + (frame && keys[i] ? "on" : "") + '">' + s + "</kbd>",
      )
      .join("") +
    "<small>Frame " +
    frame +
    "</small>";
  for (const node of $("events").children)
    node.classList.toggle(
      "active",
      Number((node as HTMLElement).dataset["frame"]) === frame,
    );
}
function seek(i: number) {
  stop();
  frame = i;
  draw();
}
function toggle() {
  if (playing) {
    stop();
    return;
  }
  if (!main) return;
  if (frame >= main.inputs.length) frame = 0;
  playing = true;
  play.textContent = "Ⅱ Pause";
  let last = performance.now(),
    cursor = frame;
  const running = main;
  function advance(time: number) {
    if (!playing || running !== main) return;
    cursor += ((time - last) * HZ * parseFloat(speed.value)) / 1000;
    last = time;
    frame = Math.min(running.inputs.length, Math.floor(cursor));
    draw();
    if (frame < running.inputs.length)
      animation = requestAnimationFrame(advance);
    else stop();
  }
  animation = requestAnimationFrame(advance);
}
play.onclick = toggle;
slider.oninput = () => seek(slider.valueAsNumber);
window.addEventListener("resize", draw);
window.addEventListener("keydown", (event) => {
  if (event.target !== document.body || !main) return;
  if (event.key === " ") {
    event.preventDefault();
    toggle();
  }
  if (event.key === "ArrowLeft") seek(Math.max(0, frame - 1));
  if (event.key === "ArrowRight") seek(Math.min(main.inputs.length, frame + 1));
});
function sectionScores() {
  const legs = progression(report);
  const ceiling = Math.max(
    12,
    ...legs.map(({ best, lesson }) =>
      Math.max(best?.score ?? 0, lesson.minScore ?? 0),
    ),
  );
  $("sections").replaceChildren();
  $("curve").hidden = !legs.some((leg) => leg.best);
  for (const { lesson, section: index, best, failed } of legs) {
    const button = document.createElement("button");
    const floor = lesson.minScore ?? 0;
    button.classList.toggle("failed", !!best && best.score < floor);
    button.classList.toggle("violation", failed);
    button.disabled = !best;
    button.title =
      lesson.title +
      (best
        ? " · " + routeName(best.route) + " · " + best.route.start
        : " · No recording");
    button.setAttribute(
      "aria-label",
      [
        spanName(index),
        lesson.title,
        best ? "Lowest score " + best.score : "No score",
        "Target " + floor,
        failed ? "Violation" : "",
      ].join(" "),
    );
    const label = document.createElement("span");
    label.textContent = spanName(index).replaceAll("CP ", "CP");
    const value = document.createElement("span");
    const score = document.createElement("b");
    score.textContent = String(best?.score ?? "—");
    value.append(score, "/" + floor);
    const track = document.createElement("span");
    track.className = "track";
    track.style.setProperty(
      "--observed",
      (100 * (best?.score ?? 0)) / ceiling + "%",
    );
    track.style.setProperty("--target", (100 * floor) / ceiling + "%");
    button.append(label, value, track);
    button.onclick = () => {
      section.value = String(index);
      showSection(best?.route);
    };
    $("sections").append(button);
  }
}

function showMetrics(run: Run, playback: Playback) {
  const { score, techniques, links, chain } = playback.complexity;
  const row = $<HTMLTableSectionElement>("metrics").insertRow();
  const label = routeName(run) + " · " + run.start;
  for (const value of [
    label,
    score,
    techniques.length,
    links.length,
    chain,
    seconds(playback.inputs.length),
  ]) {
    row.insertCell().textContent = String(value);
  }
  const names = document.createElement("div");
  names.textContent =
    techniques.map(titleFor).join(" · ") || "No scored techniques";
  names.title = label;
  $("skills").append(names);
  const pairs = document.createElement("div");
  pairs.textContent = links.map(titleFor).join("  ·  ") || "No links";
  pairs.title = label;
  $("links").append(pairs);
}

function compareRoute() {
  const ref = report.runs[Number(compare.value)];
  overlay = ref?.log ? replayRun(level, report, ref) : undefined;
  for (const id of ["metrics", "skills", "links"]) $(id).replaceChildren();
  if (main) showMetrics(active, main);
  if (ref && overlay) showMetrics(ref, overlay);
  draw();
}
compare.onchange = compareRoute;
function eventButton(at: number, text: string) {
  const button = document.createElement("button");
  button.textContent = text;
  button.dataset["frame"] = String(at);
  button.onclick = () => seek(at);
  return button;
}
function choose(run: Run) {
  stop();
  frame = 0;
  active = run;
  main = replayRun(level, report, run);
  $("route").textContent = routeName(run) + " · " + run.start;
  $("duration").textContent =
    run.log!.changes.reduce((n, c) => n + c.down.length, 0) +
    " presses · " +
    score(
      main.counts,
      main.inputs.length / HZ,
      profiles.minimalist.weights,
    ).toFixed(1) +
    " minimalist cost";
  $("duration").title = "Cost using the same minimalist weights on every route";
  slider.max = String(main.inputs.length);
  compare.replaceChildren(new Option("Off", "-1"));
  for (const [index, r] of report.runs.entries()) {
    if (r.log && r.section === run.section && r !== run)
      compare.add(
        new Option(
          routeName(r) + (r.start === "restart" ? " · restart" : ""),
          String(index),
        ),
      );
  }
  if (compare.options.length > 1) {
    // When viewing a low score, prefer the normal run from the same
    // starting conditions over an arrival with different momentum.
    const expected = run.start === "restart" ? "Recovery" : "Explorer";
    const reference = report.runs.findIndex(
      (r) =>
        r !== run && r.log && r.label === expected && r.section === run.section,
    );
    if (reference >= 0) compare.value = String(reference);
    else compare.selectedIndex = 1;
  }
  for (const b of $("runs").children)
    b.classList.toggle(
      "active",
      report.runs[Number((b as HTMLElement).dataset["index"])] === run,
    );
  $("stats").innerHTML = Object.entries(main.counts)
    .map(([k, n]) => "<span><b>" + n + "</b>" + titleFor(k) + "</span>")
    .join("");
  $("events").replaceChildren();
  main.timeline.forEach((list, i) => {
    if (list.length)
      $("events").append(
        eventButton(i + 1, seconds(i) + " " + list.map(titleFor).join(" + ")),
      );
  });
  const measurements = report.runs
    .filter(
      (r) =>
        (run.section < 0 ? r.section >= 0 : r.section === run.section) &&
        r.timing,
    )
    .map((r) => r.timing!);
  const totals = measurements.reduce(
    (s, t) => ({
      wins: s.wins + t.wins,
      trials: s.trials + t.trials,
      corrections: s.corrections + t.corrections,
      recovered: s.recovered + t.recovered,
    }),
    { wins: 0, trials: 0, corrections: 0, recovered: 0 },
  );
  const panel = $("timing");
  panel.textContent =
    (run.section >= 0
      ? "Explorer in this section"
      : "Explorer across all sections") +
    " · " +
    totals.wins +
    "/" +
    totals.trials +
    " shifted inputs still reached the target.";
  if (!totals.trials) panel.textContent = "No timing samples for this section.";
  if (totals.corrections)
    panel.append(
      " With replanning, " +
        totals.recovered +
        "/" +
        totals.corrections +
        " shifts of ±6 frames succeeded.",
    );
  if (run.timing) {
    const t = run.timing;
    panel.append(
      " Tightest sampled window ",
      eventButton(t.frame + 1, t.button + " · " + t.window + " frames"),
      " (±6 tested).",
    );
  }
  compareRoute();
}

function showSection(selected?: Run) {
  const index = Number(section.value);
  const spec = report.design.sections[index] ?? report.design.whole;
  const rows = report.runs.filter((r) => r.section === index);
  for (const [i, button] of Array.from($("sections").children).entries())
    button.setAttribute("aria-pressed", String(i === index));
  $("lesson").textContent = spec.title;
  const best = easiest(rows);
  const lowest = $<HTMLButtonElement>("lowest");
  lowest.hidden = !best;
  if (best) {
    lowest.textContent = "View lowest score · " + best.score;
    lowest.onclick = () => {
      choose(best.route);
      $("route").scrollIntoView({ block: "nearest" });
    };
    const limits = [
      ["Score", best.score, spec.minScore],
      ["Techniques", best.techniques, spec.minTechniques],
      ["Peak chain", best.chain, spec.minChain],
    ] as const;
    const floors = document.createElement("div");
    floors.id = "floors";
    floors.title =
      "Lowest observed / target. Different routes can set each low.";
    for (const [name, value, target] of limits) {
      const field = document.createElement("span");
      const heading = document.createElement("small");
      heading.textContent = name;
      const number = document.createElement("b");
      number.textContent = String(value);
      if (value < (target ?? 0)) number.className = "failed";
      field.append(heading, number, target ? " / " + target : "");
      floors.append(field);
    }
    const label = document.createElement("small");
    label.textContent = "Lowest observed per metric / target";
    $("lesson").append(label, floors);
  }
  for (const [label, counts] of [
    ["Required", spec.required],
    ["Encouraged", spec.encouraged],
    ["Route with at most", spec.allowed],
  ] as const) {
    if (!format(counts)) continue;
    const small = document.createElement("small");
    small.textContent = label + " · " + format(counts);
    $("lesson").append(small);
  }
  const known = rows.filter((r) => r.counts).map((r) => r.counts?.dash ?? 0);
  if (known.length) {
    const small = document.createElement("small");
    small.textContent = "Fewest dashes found · " + Math.min(...known);
    $("lesson").append(small);
  }
  $("tally").textContent = rows.length + " checks";
  $("runs").replaceChildren();
  for (const run of rows) {
    const button = document.createElement("button");
    button.dataset["index"] = String(report.runs.indexOf(run));
    button.className = run.result;
    button.disabled = !run.log;
    button.onclick = () => {
      choose(run);
      $("route").scrollIntoView({ block: "nearest" });
    };
    const info = document.createElement("span");
    const title = document.createElement("b");
    title.textContent = routeName(run);
    const detail = document.createElement("small");
    detail.textContent =
      run.start +
      " · " +
      (run.log
        ? seconds(run.log.frames) +
          (run.complexity ? " · score " + run.complexity.score : "") +
          " · " +
          (run.counts?.dash ?? 0) +
          ((run.counts?.dash ?? 0) === 1 ? " dash" : " dashes")
        : run.expanded +
          " states · " +
          (run.stop === "budget" ? "limit" : "exhausted"));
    info.append(title, detail);
    const status = document.createElement("span");
    status.textContent = run.result;
    button.append(info, status);
    $("runs").append(button);
  }
  const first =
    selected ??
    rows.find((r) => r.result === "violation" && r.log) ??
    rows.find((r) => r.label === "Explorer" && r.log) ??
    rows.find((r) => r.log);
  $("difficulty").hidden = !first;
  if (first) choose(first);
  else {
    stop();
    main = undefined;
    canvas.getContext("2d")?.reset();
    $("route").textContent = "No complete route";
    for (const id of [
      "input",
      "duration",
      "clock",
      "stats",
      "events",
      "timing",
      "compare",
    ])
      $(id).replaceChildren();
  }
}
section.onchange = () => showSection();
async function load(id: number) {
  const token = ++request;
  stop();
  main = undefined;
  overlay = undefined;
  $("warning").hidden = true;
  $("workspace").hidden = true;
  $("curve").hidden = true;
  $("coverage").replaceChildren();
  $("runs").replaceChildren();
  section.replaceChildren();
  compare.replaceChildren();
  canvas.getContext("2d")?.reset();
  history.replaceState(null, "", "#" + id);
  for (const [i, b] of Array.from($("levels").children).entries())
    b.classList.toggle("active", i === id - 1);
  if ($("levels").scrollWidth > $("levels").clientWidth)
    $("levels").children[id - 1]?.scrollIntoView({
      block: "nearest",
      inline: "center",
    });
  $("number").textContent =
    "Chapter 01   /   Level " + String(id).padStart(2, "0");
  $("title").textContent = CHAPTER_ONE_TITLES[id - 1]!;
  try {
    const [json, map] = await Promise.all([
      fetch("/playtests/audit/level" + id + ".json", {
        cache: "no-cache",
      }).then((r) => r.json() as Promise<Report>),
      fetch("/assets/maps/chapter-1/level" + id + ".json", {
        cache: "no-cache",
      }).then((r) => r.text()),
      art,
    ]);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(map),
    );
    if (request !== token) return;
    if (
      Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("") !== json.sha256
    )
      throw Error(
        "Map changed. Run npm run playtest and npm run playtest:audit to refresh.",
      );
    level = createLevelFromTiled(JSON.parse(map));
    report = json;
    const count = (label: string) =>
      json.runs.filter((r) => r.section >= 0 && r.label === label && r.log)
        .length;
    const errors = json.runs.filter((r) => r.result === "violation");
    $("coverage").classList.toggle("failed", errors.length > 0);
    $("coverage").innerHTML =
      "<span><b>" +
      (json.runs.find((r) => r.label === "Explorer" && r.section === -1)
        ?.contacts?.length ?? 0) +
      "/" +
      level.checkpoints.length +
      "</b>checkpoints</span><span><b>" +
      count("Recovery") +
      "</b>restarts</span><span><b>" +
      errors.length +
      "</b>violations</span>";
    const unknown = json.runs.filter((r) => r.result === "inconclusive");
    if (unknown.length) {
      $("warning").hidden = false;
      $("warning").textContent =
        "Inconclusive checks · " +
        unknown
          .map(
            (r) =>
              routeName(r) +
              (r.section < 0 ? "" : " in section " + (r.section + 1)),
          )
          .join(", ");
    }
    section.replaceChildren(new Option("Entire level", "-1"));
    sectionScores();
    json.design.sections.forEach((_, i) =>
      section.add(
        new Option(
          spanName(i) + (errors.some((r) => r.section === i) ? "  !" : ""),
          String(i),
        ),
      ),
    );
    section.value = String(errors[0]?.section ?? -1);
    $("workspace").hidden = false;
    showSection();
  } catch (e) {
    if (request !== token) return;
    $("warning").hidden = false;
    $("warning").textContent = String(e);
  }
}
CHAPTER_ONE_TITLES.forEach((name, i) => {
  const button = document.createElement("button");
  button.innerHTML =
    "<span>" + String(i + 1).padStart(2, "0") + "</span>" + name;
  button.onclick = () => load(i + 1);
  $("levels").append(button);
});
// This small CSV keeps navigation independent of loading all 20 replay files.
// The leading numeric columns are always unquoted. Omit partial measurements.
async function chapterMeans() {
  const response = await fetch("/playtests/audit/progression.csv", {
    cache: "no-cache",
  });
  if (!response.ok) return;
  const [header, ...lines] = (await response.text()).trim().split("\n");
  const column = header?.split(",").indexOf("lowestScore") ?? -1;
  if (column < 0) return;
  const series = new Map<number, number[]>();
  for (const line of lines) {
    const fields = line.split(",");
    const id = Number(fields[0]);
    const values = series.get(id) ?? [];
    values.push(fields[column] ? Number(fields[column]) : NaN);
    series.set(id, values);
  }
  for (const [id, values] of series) {
    const button = $("levels").children[id - 1];
    if (!button || !values.every(Number.isFinite)) continue;
    const mean = values.reduce((sum, n) => sum + n, 0) / values.length;
    const low = document.createElement("small");
    low.textContent = mean.toFixed(1);
    low.title = "Mean of the lowest scores found in each section";
    button.append(low);
    $("mean-label").hidden = false;
  }
}
void chapterMeans().catch(() => undefined);
const initial = Number(location.hash.slice(1));
await load(CHAPTER_ONE_TITLES[initial - 1] ? initial : 4);
