"use strict";

const synth = new Synth();
const status = document.querySelector("#status");
const field = document.querySelector(".word-field");
const title = document.querySelector(".project-title");
const compact = matchMedia("(max-aspect-ratio: 5/4)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const adjustmentKeys = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home", "End", "PageUp", "PageDown"];

function hasSelectedSound() {
  return selectedColors.length > 0 || Object.values(patternSelection).some(index => index !== null);
}

async function syncPlayback() {
  try {
    if (hasSelectedSound() && synth.ctx?.state !== "running") await synth.unlock();
    if (!synth.ctx) return;
    for (const [track, index] of Object.entries(patternSelection)) synth.setPattern(track, index);
    synth.setColors(selectedColors);
    const running = hasSelectedSound();
    synth.setRunning(running);
    status.hidden = true;
    if (!running) {
      window.clearTimeout(visualTimer);
      drawPlayback();
    }
  } catch (error) {
    console.error(error);
    status.textContent = "не удалось запустить звук. попробуй ещё раз.";
    status.hidden = false;
  }
}

const panelData = {
  melody: [609, 29, 252, 315],
  bass: [889, 29, 552, 268],
  texture: [609, 493, 252, 301],
  beat: [889, 524, 552, 270],
};

const panels = Object.fromEntries(Object.keys(panelData).map(track => [track, document.querySelector("." + track)]));
const patternSelection = { melody: null, bass: null, texture: null, beat: null };

const sequence = document.createElement("div");
sequence.className = "sequence";
sequence.setAttribute("aria-label", "Шаги мелодии");
sequence.setAttribute("role", "img");
const stepLights = Array.from({ length: STEPS_PER_BAR }, () => {
  const light = document.createElement("i");
  sequence.append(light);
  return light;
});
panels.melody.append(sequence);

let visualTimer;
function drawPlayback({ pos = -1, melodySteps = [] } = {}) {
  stepLights.forEach((light, index) => {
    light.toggleAttribute("data-note", melodySteps.includes(index));
    light.toggleAttribute("data-current", index === pos);
  });
}

synth.onStep = step => {
  window.clearTimeout(visualTimer);
  visualTimer = window.setTimeout(() => {
    if (synth.running) drawPlayback(step);
  }, Math.max(0, (step.at - synth.ctx.currentTime) * 1000));
};

function placeInPanel(element, panel, x, y, length) {
  const [left, top, width, height] = panelData[panel];
  element.style.setProperty("--left", 100 * (x - left - 1) / (width - 2));
  element.style.setProperty("--top", 100 * (y - top - 1) / (height - 2));
  if (length) element.style.setProperty("--span", 100 * length / (width - 2));
}

const activePointers = new Map();

function addFaders(panel, x, length, controls) {
  const container = document.querySelector("." + panel);
  for (const [y, key, label, color] of controls) {
    const row = document.createElement("div");
    row.className = "fader";
    placeInPanel(row, panel, x, y, length);
    row.style.setProperty("--active", `var(--${color})`);

    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.value = String(Math.round(synth.settings[key] * 100));
    input.setAttribute("aria-label", label);
    input.title = label;
    input.addEventListener("input", () => synth.set(key, input.valueAsNumber / 100));
    input.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      row.dataset.adjusting = "";
      activePointers.set(event.pointerId, row);
    });
    input.addEventListener("keydown", (event) => {
      if (adjustmentKeys.includes(event.key)) row.dataset.adjusting = "";
    });
    input.addEventListener("keyup", (event) => {
      if (adjustmentKeys.includes(event.key)) delete row.dataset.adjusting;
    });
    input.addEventListener("blur", () => { delete row.dataset.adjusting; });
    row.append(input);
    container.append(row);
  }
}

function releasePointer(event) {
  const row = activePointers.get(event.pointerId);
  if (!row) return;
  delete row.dataset.adjusting;
  activePointers.delete(event.pointerId);
}

window.addEventListener("pointerup", releasePointer);
window.addEventListener("pointercancel", releasePointer);
window.addEventListener("blur", () => {
  for (const row of activePointers.values()) delete row.dataset.adjusting;
  activePointers.clear();
});

function choices(panel, label, color, points, names, onSelect) {
  const container = document.createElement("div");
  container.className = "choice-set";
  container.setAttribute("role", "group");
  container.setAttribute("aria-label", label);

  const buttons = points.map(([x, y], i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "round choice";
    button.style.setProperty("--active", `var(--${color})`);
    placeInPanel(button, panel, x, y);
    button.setAttribute("aria-label", names[i]);
    button.setAttribute("aria-pressed", "false");
    button.title = names[i];
    button.addEventListener("click", () => onSelect(i));
    container.append(button);
    return button;
  });
  document.querySelector("." + panel).append(container);
  return buttons;
}

function markSelection(buttons, selected) {
  buttons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(selected.includes(index)));
  });
}

function patternChoices(panel, label, color, points, names) {
  const buttons = choices(panel, label, color, points, names, (index) => {
    const next = index === patternSelection[panel] ? null : index;
    patternSelection[panel] = next;
    markSelection(buttons, [next]);
    syncPlayback();
  });
}

patternChoices("melody", "Выбор мелодии", "blue",
  [[649, 93], [706, 93], [763, 93], [820, 93]], MELODIES.map(({ name }) => name));
patternChoices("bass", "Два варианта баса", "green",
  [[932, 134], [932, 193]], BASS_PATTERNS.map(({ name }) => name));
patternChoices("beat", "Два варианта бита", "purple",
  [[932, 629], [932, 688]], BEAT_PATTERNS.map(({ name }) => name));
patternChoices("texture", "Два варианта подложки", "pink",
  [[768, 577], [818, 577]], TEXTURE_PATTERNS);

let selectedColors = [];
const textureButtons = choices("texture", "До двух дополнительных звуков", "green",
  [[652, 552], [701, 552], [652, 602], [701, 602]], TEXTURE_COLORS, (index) => {
    const next = selectedColors.includes(index)
      ? selectedColors.filter((color) => color !== index)
      : [...selectedColors.slice(-1), index];
    selectedColors = next;
    markSelection(textureButtons, next);
    syncPlayback();
  });

addFaders("melody", 632, 205, [
  [162, "tempo", "Общий темп", "green"],
  [221, "melodyLength", "Длина нот мелодии", "blue"],
  [280, "melody", "Громкость мелодии", "pink"],
]);
addFaders("bass", 974, 442, [
  [75, "bassLevel", "Громкость баса", "green"], [134, "bassTone", "Яркость баса", "pink"],
  [193, "bassLength", "Длина нот баса", "blue"], [252, "bassAttack", "Мягкость атаки баса", "yellow"],
]);
addFaders("texture", 632, 205, [
  [677, "textureLevel", "Громкость подложки", "yellow"], [736, "textureDensity", "Плотность подложки", "purple"],
]);
addFaders("beat", 974, 442, [
  [570, "beatLevel", "Громкость бита", "purple"], [629, "beatDensity", "Плотность бита", "yellow"],
  [688, "beatTone", "Яркость ударных", "green"], [747, "beatRoom", "Реверберация ударных", "pink"],
]);

const pad = document.querySelector(".xy");
const padTrack = document.querySelector(".xy-track");
const thumb = document.querySelector(".xy-thumb");
const padPosition = { x: 0, y: 0 };
let padDrag = null;

function movePad(x, y) {
  padPosition.x = clip(x);
  padPosition.y = clip(y);
  pad.style.setProperty("--pad-x", padPosition.x);
  pad.style.setProperty("--pad-y", padPosition.y);
  thumb.setAttribute("aria-label",
    `Ширина стерео ${Math.round(padPosition.x * 100)}%, модуляция ${Math.round(padPosition.y * 100)}%`);
  synth.setXY(padPosition.x, padPosition.y);
}

function dragPad(event) {
  const rect = padTrack.getBoundingClientRect();
  movePad(
    (event.clientX - padDrag.x - rect.left) / rect.width,
    (rect.bottom - (event.clientY - padDrag.y)) / rect.height,
  );
}

pad.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || padDrag) return;
  const fromThumb = event.target === thumb;
  const rect = padTrack.getBoundingClientRect();
  padDrag = {
    id: event.pointerId,
    x: fromThumb ? event.clientX - (rect.left + padPosition.x * rect.width) : 0,
    y: fromThumb ? event.clientY - (rect.bottom - padPosition.y * rect.height) : 0,
  };
  pad.setPointerCapture(event.pointerId);
  pad.dataset.adjusting = "";
  if (!fromThumb) dragPad(event);
});
pad.addEventListener("pointermove", (event) => {
  if (padDrag?.id === event.pointerId) dragPad(event);
});
pad.addEventListener("lostpointercapture", (event) => {
  if (padDrag?.id !== event.pointerId) return;
  padDrag = null;
  delete pad.dataset.adjusting;
});
thumb.addEventListener("keydown", (event) => {
  const amount = event.shiftKey ? .1 : .025;
  const vector = {
    ArrowLeft: [-amount, 0], ArrowRight: [amount, 0],
    ArrowUp: [0, amount], ArrowDown: [0, -amount],
  }[event.key];
  if (!vector) return;
  event.preventDefault();
  pad.dataset.adjusting = "";
  movePad(padPosition.x + vector[0], padPosition.y + vector[1]);
});
thumb.addEventListener("keyup", () => {
  if (!padDrag) delete pad.dataset.adjusting;
});
thumb.addEventListener("blur", () => {
  if (!padDrag) delete pad.dataset.adjusting;
});
movePad(0, 0);

const words = WORDS.map(({ text, label, x, y, color }) => {
  const button = document.createElement("button");
  const caption = document.createElement("span");
  caption.textContent = text;
  caption.lang = "en";
  button.type = "button";
  button.className = "word";
  button.style.setProperty("--word-bg", `var(--${color})`);
  if (color === "green" || color === "yellow") button.style.setProperty("--word-ink", "var(--ink)");
  button.setAttribute("aria-pressed", "false");
  button.setAttribute("aria-description", label);
  button.append(caption);
  field.append(button);

  const angle = Math.random() * Math.PI * 2;
  const word = {
    button, svgX: x, svgY: y, x: 0, y: 0, width: 0, height: 0,
    angle, heading: angle, speed: 6.2 + Math.random() * 7.5,
    nextTurn: 1.7 + Math.random() * 2.8, selected: false, scale: 1,
  };
  button.addEventListener("click", () => {
    const selected = !word.selected;
    word.selected = selected;
    button.setAttribute("aria-pressed", String(selected));
    if (reduced.matches) paint(word);
    synth.setEffect(text, selected);
  });
  return word;
});

let geometry;
const enlarged = 1.08;

function bounds(word, x, y) {
  const extraX = word.width * (enlarged - 1) / 2;
  const extraY = word.height * (enlarged - 1) / 2;
  return { left: x - extraX, right: x + word.width + extraX, top: y - extraY, bottom: y + word.height + extraY };
}

function overlaps(a, b) {
  return b && a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
}

function paint(word) {
  if (reduced.matches) word.scale = word.selected ? enlarged : 1;
  word.button.style.transform = `translate3d(${word.x}px,${word.y}px,0) scale(${word.scale})`;
}

function measure() {
  const fieldRect = field.getBoundingClientRect();
  const rect = title.getBoundingClientRect();
  const old = geometry;
  const mobile = compact.matches;
  const margin = mobile ? 3 : clip(fieldRect.width * .035, 10, 28);
  const titleMargin = 6;
  geometry = {
    width: fieldRect.width, height: fieldRect.height, margin, mobile,
    obstacle: mobile ? null : {
      left: rect.left - fieldRect.left - titleMargin,
      right: rect.right - fieldRect.left + titleMargin,
      top: rect.top - fieldRect.top - titleMargin,
      bottom: rect.bottom - fieldRect.top + titleMargin,
    },
  };
  for (const word of words) {
    const initial = !old || old.mobile !== mobile;
    word.width = word.button.offsetWidth;
    word.height = word.button.offsetHeight;
    const minX = margin + .08 * word.width;
    const minY = margin + .08 * word.height;
    const maxX = Math.max(minX, fieldRect.width - margin - 1.08 * word.width);
    const maxY = Math.max(minY, fieldRect.height - margin - 1.08 * word.height);
    const designX = mobile ? (word.svgX > 250 ? .92 : .08) : word.svgX / 608;
    const x = initial ? designX * (mobile ? maxX : geometry.width) : word.x * geometry.width / old.width;
    const y = initial ? word.svgY / 823 * geometry.height : word.y * geometry.height / old.height;
    word.x = clip(x, minX, maxX);
    word.y = clip(y, minY, maxY);
    if (overlaps(bounds(word, word.x, word.y), geometry.obstacle)) {
      word.x = Math.max(minX, geometry.obstacle.left - word.width * 1.08 - 1);
    }
    paint(word);
  }
}

function canMove(word, x, y) {
  const box = bounds(word, x, y);
  return box.left >= geometry.margin && box.right <= geometry.width - geometry.margin
    && box.top >= geometry.margin && box.bottom <= geometry.height - geometry.margin
    && !overlaps(box, geometry.obstacle)
    && !words.some(other => other !== word && overlaps(box, bounds(other, other.x, other.y)));
}

let previousTime = 0;
let frame = 0;

function animate(time) {
  const dt = Math.min((time - (previousTime || time)) / 1000, .04);
  previousTime = time;
  const pace = clip(geometry.width / 608, .55, 1.6);
  const focused = document.activeElement?.matches(":focus-visible") ? document.activeElement : null;
  for (const word of words) {
    const targetScale = word.selected ? enlarged : 1;
    word.scale += (targetScale - word.scale) * Math.min(dt * 12, 1);
    if (!word.selected && focused !== word.button && !word.button.matches(":hover")) {
      word.nextTurn -= dt;
      if (word.nextTurn < 0) {
        word.heading += (Math.random() - .5) * 2.95;
        word.nextTurn = 1.35 + Math.random() * 3.8;
      }
      const turn = Math.atan2(Math.sin(word.heading - word.angle), Math.cos(word.heading - word.angle));
      word.angle += turn * dt * 1.1;
      const x = word.x + Math.cos(word.angle) * word.speed * pace * dt;
      const y = word.y + Math.sin(word.angle) * word.speed * pace * dt;
      if (canMove(word, x, word.y)) word.x = x;
      else word.heading = word.angle = Math.PI - word.angle;
      if (canMove(word, word.x, y)) word.y = y;
      else word.heading = word.angle = -word.angle;
    }
    paint(word);
  }
  frame = requestAnimationFrame(animate);
}

function syncMotion() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  previousTime = 0;
  if (!reduced.matches) frame = requestAnimationFrame(animate);
  else words.forEach(paint);
}

measure();
syncMotion();
new ResizeObserver(measure).observe(field);
document.fonts.ready.then(measure);
reduced.addEventListener("change", syncMotion);
