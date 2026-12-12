import { type Dataset, readTelemetry, summarize } from "./telemetry.ts";

const file = document.querySelector<HTMLInputElement>("#file")!;
const sample = document.querySelector<HTMLButtonElement>("#sample")!;
const select = document.querySelector<HTMLSelectElement>("#channel")!;
const lower = document.querySelector<HTMLInputElement>("#lower")!;
const upper = document.querySelector<HTMLInputElement>("#upper")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const results = document.querySelector<HTMLElement>("#results")!;
const title = document.querySelector<HTMLHeadingElement>("#channel-title")!;
const summary = document.querySelector<HTMLDListElement>("#summary")!;
const canvas = document.querySelector<HTMLCanvasElement>("#plot")!;
const palette = matchMedia("(prefers-color-scheme: dark)");
const number = new Intl.NumberFormat(undefined, {
  maximumSignificantDigits: 5,
});
let dataset: Dataset | undefined;
let request = 0;
let sourceLabel = "";

function setStatus(text: string, error = false) {
  status.textContent = text;
  status.toggleAttribute("data-error", error);
}

function load(csv: string, name: string) {
  dataset = readTelemetry(csv);
  sourceLabel =
    `${name} · ${dataset.rows.toLocaleString()} readings · ${dataset.channels.size} numeric channels`;
  select.replaceChildren(
    ...Array.from(
      dataset.channels.keys(),
      (channel) => new Option(channel, channel),
    ),
  );
  select.disabled = lower.disabled = upper.disabled = false;
  lower.value = upper.value = "";
  results.hidden = false;
  render();
}

function draw(
  values: (number | null)[],
  min: number,
  max: number,
  low: number,
  high: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);
  const styles = getComputedStyle(canvas);
  const color = (name: string) => styles.getPropertyValue(name).trim();
  const normalized = Math.max(Math.abs(min), Math.abs(max), Number.MIN_VALUE);
  const rangeMin = min / normalized;
  const rangeMax = max / normalized;
  const plotLeft = 68;
  const plotRight = width - 10;
  const plotTop = 14;
  const plotBottom = height - 16;
  const x = (index: number) =>
    values.length === 1
      ? (plotLeft + plotRight) / 2
      : plotLeft + index / (values.length - 1) * (plotRight - plotLeft);
  const y = (value: number) =>
    min === max ? (plotTop + plotBottom) / 2 : plotBottom -
      (value / normalized - rangeMin) / (rangeMax - rangeMin) *
        (plotBottom - plotTop);

  ctx.font = "11px system-ui";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = color("--line");
  ctx.fillStyle = color("--muted");
  for (let index = 0; index <= 4; index++) {
    const level = (rangeMin + index / 4 * (rangeMax - rangeMin)) * normalized;
    const position = min === max
      ? (plotTop + plotBottom) / 2
      : plotBottom - index / 4 * (plotBottom - plotTop);
    ctx.beginPath();
    ctx.moveTo(plotLeft, position);
    ctx.lineTo(plotRight, position);
    ctx.stroke();
    ctx.fillText(number.format(level), plotLeft - 8, position, plotLeft - 12);
    if (min === max) break;
  }

  ctx.strokeStyle = color("--accent");
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  let connected = false;
  values.forEach((value, index) => {
    if (value === null) connected = false;
    else {
      if (connected) ctx.lineTo(x(index), y(value));
      else ctx.moveTo(x(index), y(value));
      connected = true;
    }
  });
  ctx.stroke();
  values.forEach((value, index) => {
    if (value === null) return;
    const outside = value < low || value > high;
    if (!outside && (values[index - 1] != null || values[index + 1] != null)) {
      return;
    }
    ctx.fillStyle = color(outside ? "--warning" : "--accent");
    ctx.beginPath();
    ctx.arc(x(index), y(value), outside ? 3.4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  });
}

function render() {
  const values = dataset?.channels.get(select.value);
  if (!values) return;
  const low = lower.value === "" ? -Infinity : lower.valueAsNumber;
  const high = upper.value === "" ? Infinity : upper.valueAsNumber;
  if (lower.validity.badInput || upper.validity.badInput || low > high) {
    setStatus(
      "Use valid limits with the lower limit at or below the upper limit.",
      true,
    );
    results.hidden = true;
    return;
  }
  results.hidden = false;
  setStatus(sourceLabel);
  const stats = summarize(values, low, high);
  title.textContent = select.value;
  const rows: [string, number][] = [
    ["Valid", stats.valid],
    ["Missing or invalid", stats.missing],
    ["Minimum", stats.min],
    ["Maximum", stats.max],
    ["Outside limits", stats.outside],
  ];
  summary.replaceChildren(...rows.map(([label, value]) => {
    const entry = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = number.format(value);
    entry.append(term, detail);
    return entry;
  }));
  canvas.setAttribute(
    "aria-label",
    `${select.value} readings in CSV row order. ${stats.missing} gaps and ${stats.outside} outside limits.`,
  );
  draw(values, stats.min, stats.max, low, high);
}

file.addEventListener("change", async () => {
  const picked = file.files?.[0];
  if (!picked) return;
  const sequence = ++request;
  try {
    if (picked.size > 4 * 1024 * 1024) {
      throw new Error("Choose a CSV of 4 MB or less.");
    }
    const csv = await picked.text();
    if (sequence === request) load(csv, picked.name);
  } catch (error) {
    if (sequence === request) {
      setStatus(
        error instanceof Error ? error.message : "Could not read the CSV.",
        true,
      );
    }
  } finally {
    if (sequence === request) file.value = "";
  }
});

sample.addEventListener("click", () => {
  request++;
  file.value = "";
  const rows = Array.from({ length: 48 }, (_, i) => {
    const speed = i === 12 || i === 13
      ? ""
      : (8.4 + Math.sin(i / 6) * 1.7).toFixed(2);
    const vibration = (3.5 + Math.sin(i / 5) * .45 + (i === 31 ? 2.3 : 0))
      .toFixed(2);
    return `${i + 1},${speed},${vibration}`;
  });
  load(
    `Sample,Wind speed (m/s),Vibration (mm/s)\n${rows.join("\n")}`,
    "Sample turbine data",
  );
  select.value = "Vibration (mm/s)";
  lower.value = "2.5";
  upper.value = "4.5";
  render();
});

select.addEventListener("change", () => {
  lower.value = upper.value = "";
  render();
});
for (const input of [lower, upper]) input.addEventListener("input", render);
palette.addEventListener("change", render);
new ResizeObserver(() => {
  if (!results.hidden) render();
}).observe(canvas);
