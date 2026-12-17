/**
 * Generates short placeholder WAV samples for SFX.
 * Swap files under public/assets/sfx/ later; keep the same filenames (or update catalog urls).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SAMPLE_RATE = 22_050;
const OUT_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../public/assets/sfx",
);

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function writeWav(path, samples) {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = clamp(Math.round(samples[i] * 32_767), -32_768, 32_767);
    buffer.writeInt16LE(sample, 44 + i * 2);
  }
  writeFileSync(path, buffer);
}

function render(durationSeconds, fn) {
  const count = Math.floor(SAMPLE_RATE * durationSeconds);
  const samples = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const t = i / SAMPLE_RATE;
    const envelopeEnd = Math.max(0, 1 - t / durationSeconds);
    samples[i] = fn(t, i) * envelopeEnd;
  }
  return samples;
}

function chirp(startHz, endHz, duration, gain = 0.45) {
  return render(duration, (t) => {
    // Integral of a linear frequency sweep from startHz to endHz.
    const phase =
      2 *
      Math.PI *
      (startHz * t + ((endHz - startHz) * t * t) / (2 * duration));
    const attack = Math.min(1, t / 0.005);
    return Math.sin(phase) * gain * attack;
  });
}

function noiseBurst(duration, gain = 0.35) {
  let prev = 0;
  return render(duration, (t) => {
    const white = Math.random() * 2 - 1;
    prev = prev * 0.6 + white * 0.4;
    const attack = Math.min(1, t / 0.002);
    const shape = Math.exp(-t * 18);
    return prev * gain * attack * shape;
  });
}

function thud(duration, hz, gain = 0.5) {
  return render(duration, (t) => {
    const body = Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 28);
    const click = (Math.random() * 2 - 1) * Math.exp(-t * 80) * 0.25;
    return (body + click) * gain;
  });
}

function blip(hz, duration, gain = 0.35) {
  return render(duration, (t) => {
    const attack = Math.min(1, t / 0.004);
    return Math.sin(2 * Math.PI * hz * t) * gain * attack;
  });
}

function arpeggio(freqs, noteDuration, gain = 0.35) {
  const samples = [];
  for (const hz of freqs) {
    const note = render(noteDuration, (t) => {
      const attack = Math.min(1, t / 0.008);
      return Math.sin(2 * Math.PI * hz * t) * gain * attack;
    });
    samples.push(...note);
  }
  return Float64Array.from(samples);
}

function descendingBuzz(startHz, endHz, duration, gain = 0.4) {
  return render(duration, (t) => {
    const progress = t / duration;
    const hz = startHz + (endHz - startHz) * progress;
    const square = Math.sign(Math.sin(2 * Math.PI * hz * t));
    return square * gain * 0.55;
  });
}

function seededNoise(seed) {
  let noiseState = (seed + 1) * 97_531;
  return () => {
    noiseState = (noiseState * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return (noiseState / 4_294_967_296) * 2 - 1;
  };
}

/** Soft footfall with slight pitch / noise variation for round-robin steps. */
function footstep(seed, gain = 0.32) {
  const nextNoise = seededNoise(seed);
  const bodyHz = 95 + seed * 18;
  const clickHz = 240 + seed * 35;
  return render(0.055, (t) => {
    const body = Math.sin(2 * Math.PI * bodyHz * t) * Math.exp(-t * 42);
    const click =
      Math.sin(2 * Math.PI * clickHz * t) * Math.exp(-t * 90) * 0.35;
    const grit = nextNoise() * Math.exp(-t * 55) * 0.45;
    return (body + click + grit) * gain;
  });
}

/** Lower, scrapier wall-climb hand/foot placement for round-robin steps. */
function climbStep(seed, gain = 0.26) {
  const nextNoise = seededNoise(seed + 17);
  const bodyHz = 68 + seed * 11;
  const scrapeHz = 160 + seed * 22;
  return render(0.09, (t) => {
    const body = Math.sin(2 * Math.PI * bodyHz * t) * Math.exp(-t * 28);
    const scrape =
      Math.sin(2 * Math.PI * scrapeHz * t) * Math.exp(-t * 48) * 0.4;
    const grit = nextNoise() * Math.exp(-t * 32) * 0.55;
    return (body + scrape + grit) * gain;
  });
}

/** Constant-amplitude render (no end fade) for seamless looping samples. */
function renderLoop(durationSeconds, fn) {
  const count = Math.floor(SAMPLE_RATE * durationSeconds);
  const samples = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    samples[i] = fn(i / SAMPLE_RATE, i);
  }
  return samples;
}

/** Crossfade the end onto the start so the buffer loops without a click. */
function makeSeamless(samples, crossfadeMs = 25) {
  const fade = Math.min(
    Math.floor((SAMPLE_RATE * crossfadeMs) / 1000),
    Math.floor(samples.length / 4),
  );
  if (fade <= 0) {
    return samples;
  }
  const out = Float64Array.from(samples);
  for (let i = 0; i < fade; i += 1) {
    const t = i / fade;
    out[i] = samples[samples.length - fade + i] * (1 - t) + samples[i] * t;
  }
  return out;
}

/** Continuous wall-scrape noise; loop while sliding, stop when the slide ends. */
function wallSlideLoop(duration = 0.4, gain = 0.2) {
  const nextNoise = seededNoise(7);
  let prev = 0;
  const raw = renderLoop(duration, (t) => {
    const white = nextNoise();
    prev = prev * 0.78 + white * 0.22;
    const rumble = Math.sin(2 * Math.PI * 52 * t) * 0.18;
    const scrape = Math.sin(2 * Math.PI * 175 * t) * 0.1;
    return (prev * 0.9 + rumble + scrape) * gain;
  });
  return makeSeamless(raw);
}

/** Ice scrape based on the wall slide, with a slightly brighter pitch. */
function iceGlideLoop(duration = 0.4, gain = 0.18) {
  const nextNoise = seededNoise(7);
  let prev = 0;
  const raw = renderLoop(duration, (t) => {
    const white = nextNoise();
    prev = prev * 0.78 + white * 0.22;
    const rumble = Math.sin(2 * Math.PI * 65 * t) * 0.18;
    const scrape = Math.sin(2 * Math.PI * 220 * t) * 0.1;
    return (prev * 0.9 + rumble + scrape) * gain;
  });
  return makeSeamless(raw);
}

/** Lower, softer wind noise for in-air speed; volume scaled at runtime. */
function airWindLoop(duration = 0.8, gain = 0.18) {
  const nextNoise = seededNoise(41);
  let prev = 0;
  const raw = renderLoop(duration, (t) => {
    const white = nextNoise();
    // Heavier low-pass than wall-slide for a hollow whoosh.
    prev = prev * 0.9 + white * 0.1;
    const swell = Math.sin(2 * Math.PI * 0.7 * t) * 0.15 + 0.85;
    const rumble = Math.sin(2 * Math.PI * 38 * t) * 0.12;
    const hush = Math.sin(2 * Math.PI * 95 * t) * 0.05;
    return (prev * swell + rumble + hush) * gain;
  });
  return makeSeamless(raw, 40);
}

/** Low, gritty stone rumble loop for a shaking crumble platform. */
function crumbleRumbleLoop(duration = 0.6, gain = 0.24) {
  const nextNoise = seededNoise(83);
  let prev = 0;
  const raw = renderLoop(duration, (t) => {
    const white = nextNoise();
    prev = prev * 0.94 + white * 0.06;
    const lowBody =
      Math.sin(2 * Math.PI * 42 * t) * 0.32 +
      Math.sin(2 * Math.PI * 57 * t) * 0.18;
    const grit = nextNoise() * 0.12;
    return (prev * 0.9 + lowBody + grit) * gain;
  });
  return makeSeamless(raw, 45);
}

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(join(OUT_DIR, "run"), { recursive: true });
mkdirSync(join(OUT_DIR, "climb"), { recursive: true });

const files = {
  "jump.wav": chirp(420, 880, 0.09, 0.42),
  "wall-jump.wav": chirp(360, 720, 0.1, 0.4),
  "climb-jump.wav": chirp(300, 640, 0.11, 0.38),
  "dash.wav": noiseBurst(0.12, 0.4),
  "land.wav": thud(0.08, 90, 0.55),
  "climb-grab.wav": blip(520, 0.045, 0.3),
  "wall-boost.wav": chirp(500, 1100, 0.07, 0.35),
  "stamina-depleted.wav": descendingBuzz(340, 140, 0.18, 0.32),
  "death.wav": descendingBuzz(280, 70, 0.28, 0.38),
  "checkpoint.wav": arpeggio([660, 880], 0.07, 0.32),
  "level-complete.wav": arpeggio([523, 659, 784], 0.09, 0.34),
  "win.wav": arpeggio([523, 659, 784, 1046], 0.1, 0.36),
  "menu-navigate.wav": blip(440, 0.04, 0.28),
  "menu-confirm.wav": blip(660, 0.06, 0.32),
  "run/step-1.wav": footstep(0, 0.3),
  "run/step-2.wav": footstep(1, 0.31),
  "run/step-3.wav": footstep(2, 0.29),
  "run/step-4.wav": footstep(3, 0.32),
  "run/step-5.wav": footstep(4, 0.3),
  "climb/step-1.wav": climbStep(0, 0.25),
  "climb/step-2.wav": climbStep(1, 0.26),
  "climb/step-3.wav": climbStep(2, 0.24),
  "climb/step-4.wav": climbStep(3, 0.27),
  "climb/step-5.wav": climbStep(4, 0.25),
  "ice-glide.wav": iceGlideLoop(0.4, 0.18),
  "wall-slide.wav": wallSlideLoop(0.4, 0.2),
  "air-wind.wav": airWindLoop(0.8, 0.18),
  "crumble.wav": noiseBurst(0.24, 0.38),
  "crumble-rumble.wav": crumbleRumbleLoop(0.6, 0.24),
  "crumble-return.wav": chirp(220, 520, 0.12, 0.3),
  "key-collect.wav": arpeggio([784, 1046, 1397], 0.045, 0.3),
  "key-unlock.wav": chirp(1050, 320, 0.24, 0.36),
  "door-open.wav": noiseBurst(0.42, 0.34),
};

const requestedFiles = new Set(process.argv.slice(2));
for (const [name, samples] of Object.entries(files)) {
  if (requestedFiles.size > 0 && !requestedFiles.has(name)) {
    continue;
  }
  writeWav(join(OUT_DIR, name), samples);
  console.log(`wrote ${name} (${samples.length} samples)`);
}
