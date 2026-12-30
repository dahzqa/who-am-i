"use strict";

const midiHz = (note) => 440 * 2 ** ((note - 69) / 12);
const clip = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const SILENCE = .0001;

class Synth {
  constructor() {
    this.settings = {
      tempo: 0, melodyLength: 0, melody: .5, width: 0, drift: 0,
      bassLevel: 0, bassTone: 0, bassLength: 0, bassAttack: 0,
      beatLevel: 0, beatDensity: 0, beatTone: 0, beatRoom: 0,
      textureLevel: 0, textureDensity: 0,
    };
    this.patterns = new Map();
    this.colors = new Map();
    this.effects = new Set();
    this.running = false;
    this.variation = null;
    this.automationStart = 0;
    this.shiftBassAccent = false;
    this.step = 0;
    this.timer = null;
  }

  async unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error("Web Audio API недоступен.");
      this.ctx = new Context({ latencyHint: "interactive" });
      this.createGraph();
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  gain(value) {
    const node = this.ctx.createGain();
    node.gain.value = value;
    return node;
  }

  filter(type, frequency, q = .55) {
    const node = this.ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  }

  connect(nodes) {
    for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
  }

  createGraph() {
    const ctx = this.ctx;
    this.input = this.gain(1);
    this.melodyGain = this.gain(.87);
    this.bassTone = this.filter("lowpass", 415);
    this.bassGain = this.gain(.77);
    this.beatTone = this.filter("lowpass", 4850);
    this.beatGain = this.gain(.76);
    this.textureGain = this.gain(.68);
    this.trackInputs = {
      melody: this.melodyGain,
      bass: this.bassTone,
      beat: this.beatTone,
      texture: this.textureGain,
    };
    const melodyPan = ctx.createStereoPanner();
    melodyPan.pan.value = .24;
    const bassComp = ctx.createDynamicsCompressor();
    bassComp.threshold.value = -22;
    bassComp.ratio.value = 2.5;
    this.bassSweep = ctx.createConstantSource();
    this.bassSweep.offset.value = 0;
    this.bassSweep.connect(this.bassTone.frequency);
    this.bassSweep.start();
    const texturePan = ctx.createStereoPanner();
    texturePan.pan.value = -.24;
    this.textureMotion = this.gain(1);
    this.connect([this.melodyGain, melodyPan, this.input]);
    this.connect([this.bassTone, bassComp, this.bassGain, this.input]);
    this.connect([this.beatTone, this.beatGain, this.input]);
    this.connect([this.textureGain, this.textureMotion, texturePan, this.input]);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -13;
    comp.knee.value = 16;
    comp.ratio.value = 4;
    comp.attack.value = .009;
    comp.release.value = .22;
    const sum = this.filter("highpass", 28);
    this.master = this.gain(0);
    this.connect([this.input, sum, comp, this.master, ctx.destination]);

    const ambience = this.filter("highpass", 310);
    this.input.connect(ambience);
    const room = ctx.createConvolver();
    room.buffer = this.impulse();
    this.connect([ambience, this.gain(.17), room, sum]);
    this.connect([texturePan, this.gain(.18), room]);
    this.beatRoomSend = this.gain(0);
    this.connect([this.beatGain, this.filter("highpass", 500), this.beatRoomSend, room]);

    this.stereo = ctx.createConstantSource();
    this.stereo.offset.value = .31;
    this.stereo.start();
    const pitchLfo = ctx.createOscillator();
    pitchLfo.frequency.value = .38;
    this.pitchDepth = this.gain(0);
    pitchLfo.connect(this.pitchDepth);
    pitchLfo.start();

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const noiseSamples = this.noise.getChannelData(0);
    for (let i = 0; i < noiseSamples.length; i++) noiseSamples[i] = Math.random() * 2 - 1;
    this.customWaves = {
      string: this.periodicWave([1, .41, .24, .17, .082, .049, .025, .012]),
      roundBass: this.periodicWave([1, .29, .145, .063, .026]),
    };
    this.updateGraph();
  }

  periodicWave(harmonics) {
    return this.ctx.createPeriodicWave(
      new Float32Array(harmonics.length + 1),
      Float32Array.from([0, ...harmonics]),
    );
  }

  impulse() {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * 2.45);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const samples = buffer.getChannelData(ch);
      const preDelay = Math.round(ctx.sampleRate * (.018 + .005 * ch));
      let low = 0;
      for (let i = preDelay; i < length; i++) {
        low = .69 * low + .31 * (Math.random() * 2 - 1);
        samples[i] = low * (1 - i / length) ** 3.6;
      }
    }
    return buffer;
  }

  smooth(param, value, time = .035) {
    param.setTargetAtTime(value, this.ctx.currentTime, time);
  }

  get beat() { return 60 / (BPM + 39 * this.settings.tempo); }

  updateGraph() {
    if (!this.ctx) return;
    const s = this.settings;
    const melodyLevel = s.melody <= .5 ? .87 * (2 * s.melody) ** 2 : .87 + 1.06 * (s.melody - .5);
    this.smooth(this.melodyGain.gain, melodyLevel);
    this.smooth(this.bassGain.gain, .77 + .48 * s.bassLevel);
    this.smooth(this.bassTone.frequency, 415 * 5.2 ** s.bassTone);
    this.smooth(this.beatGain.gain, .76 + .56 * s.beatLevel);
    this.smooth(this.beatTone.frequency, 4850 * 2.95 ** s.beatTone);
    this.smooth(this.beatRoomSend.gain, .59 * s.beatRoom);
    this.smooth(this.textureGain.gain, .68 + .55 * s.textureLevel);
    this.smooth(this.stereo.offset, .31 + .59 * s.width);
    this.smooth(this.pitchDepth.gain, 1.15 + 24 * s.drift);
  }

  set(name, value) {
    this.settings[name] = value;
    this.updateGraph();
  }

  setXY(x, y) {
    this.settings.width = x;
    this.settings.drift = y;
    this.updateGraph();
  }

  setPattern(track, index) {
    const previous = this.patterns.get(track);
    if ((previous?.index ?? null) === index) return;
    if (track === "melody") this.variation = null;
    if (previous) this.fadeOut(previous.output);
    if (index === null) this.patterns.delete(track);
    else this.patterns.set(track, { index, output: this.voiceBus(this.trackInputs[track]) });
  }

  fadeOut(output) {
    this.smooth(output.gain, 0, .023);
    window.setTimeout(() => output.disconnect(), 225);
  }

  voiceBus(input) {
    const output = this.gain(0);
    output.connect(input);
    this.smooth(output.gain, 1, .019);
    return output;
  }

  setColors(indices) {
    for (const [color, output] of this.colors) {
      if (indices.includes(color)) continue;
      this.fadeOut(output);
      this.colors.delete(color);
    }
    for (const color of indices) {
      if (!this.colors.has(color)) this.colors.set(color, this.voiceBus(this.textureGain));
    }
  }

  resetMotion(param, value) {
    const now = this.ctx.currentTime;
    param.cancelAndHoldAtTime(now);
    param.setTargetAtTime(value, now, .045);
  }

  setEffect(effect, enabled) {
    if (enabled) this.effects.add(effect);
    else this.effects.delete(effect);

    if (effect === "inventor") this.variation = null;
    if (effect === "creator") {
      this.automationStart = Math.ceil(this.step / STEPS_PER_BAR) * STEPS_PER_BAR;
      if (!enabled && this.ctx) {
        this.resetMotion(this.bassSweep.offset, 0);
        this.resetMotion(this.textureMotion.gain, 1);
      }
    }
  }

  setRunning(running) {
    if (this.running === running) return;
    this.running = running;
    this.resetMotion(this.master.gain, running ? .77 : 0);
    if (running) {
      this.nextAt = this.ctx.currentTime + .024;
      this.timer = window.setInterval(() => this.tick(), 24);
      this.tick();
      return;
    }

    window.clearInterval(this.timer);
    this.timer = null;
    this.step = 0;
    this.variation = null;
    this.automationStart = 0;
    this.shiftBassAccent = false;
    this.resetMotion(this.bassSweep.offset, 0);
    this.resetMotion(this.textureMotion.gain, 1);
  }

  ramp(param, target, at, length) {
    param.cancelAndHoldAtTime(at);
    param.linearRampToValueAtTime(target, at + length);
  }

  varyMelody(notes, pattern, bar, pitches) {
    if (!notes.length) return null;
    const [position, pitch] = notes[Math.floor(Math.random() * notes.length)];
    const alternatives = pitches.flatMap(note => [note - 12, note, note + 12])
      .filter(note => note !== pitch && Math.abs(note - pitch) <= 7);
    return {
      position, pattern, bar,
      pitch: alternatives.length && Math.random() >= .27
        ? alternatives[Math.floor(Math.random() * alternatives.length)] : null,
    };
  }

  tick() {
    if (!this.running || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (this.nextAt < now - .08) this.nextAt = now + .014;
    while (this.nextAt < now + .084) {
      const sixteenth = this.beat / 4;
      const swing = .086 * sixteenth;
      this.musicStep(this.step, Math.max(now + .004, this.nextAt + (this.step % 2 ? swing : 0)), sixteenth);
      this.step++;
      this.nextAt += sixteenth;
    }
  }

  musicStep(step, at, length) {
    const pos = step % STEPS_PER_BAR;
    const bar = Math.floor(step / STEPS_PER_BAR) % HARMONY.length;
    const chord = HARMONY[bar];

    if (pos === 0) this.shiftBassAccent = this.effects.has("traveler");

    let cycleBar = -1;
    if (this.effects.has("creator") && step >= this.automationStart) {
      const cycleLength = STEPS_PER_BAR * 4;
      const cycleStep = (step - this.automationStart) % cycleLength;
      cycleBar = Math.floor(cycleStep / STEPS_PER_BAR);
      const progress = (cycleStep + 1) / cycleLength;
      const amount = (1 - Math.cos(2 * Math.PI * progress)) / 2;
      this.ramp(this.bassSweep.offset, 2550 * amount, at, length);
      this.ramp(this.textureMotion.gain, 1 + .60 * amount, at, length);
    }

    const melody = this.patterns.get("melody");
    let melodySteps = [];
    let variation = null;
    if (melody) {
      const phrase = MELODIES[melody.index];
      const notes = phrase.bars[bar];
      melodySteps = notes.map(([position]) => position);
      if (this.effects.has("dreamer")) {
        const replyStep = STEPS_PER_BAR - 1;
        melodySteps.push(replyStep);
        if (pos === replyStep) {
          this.note(phrase.patch, chord.notes[1] + 12, at, length * 1.2, .15, .32, melody.output);
        }
      }
      if (pos === 0 && this.effects.has("inventor")) {
        this.variation = this.varyMelody(notes, melody.index, bar, chord.notes);
      }
      if (this.effects.has("inventor") && this.variation?.pattern === melody.index && this.variation.bar === bar) {
        variation = this.variation;
      }
      const articulation = 1 + .85 * this.settings.melodyLength;
      for (const [when, pitch, gate, accent] of notes) {
        if (pos !== when) continue;
        const actualPitch = variation?.position === when ? variation.pitch : pitch;
        if (actualPitch !== null) this.note(phrase.patch, actualPitch, at, length * gate * articulation,
          .24 * accent, when % 4 === 0 ? -.22 : .28, melody.output);
      }
    } else {
      this.variation = null;
    }

    this.onStep?.({ at, pos, melodySteps });

    const bass = this.patterns.get("bass");
    if (bass) {
      const pattern = BASS_PATTERNS[bass.index];
      const lastStep = pattern.notes.at(-1)[0];
      for (const [when, interval, gate, accent] of pattern.notes) {
        const playAt = this.shiftBassAccent && when === lastStep ? when - 1 : when;
        if (pos === playAt) this.note(pattern.patch, chord.bass + interval, at,
          length * gate * (.75 + 1.10 * this.settings.bassLength), .235 * accent, 0, bass.output);
      }
    }

    const beat = this.patterns.get("beat");
    if (beat) this.playBeat(BEAT_PATTERNS[beat.index], pos, at, beat.output);

    const texture = this.patterns.get("texture");
    if (texture) {
      this.playTexture(texture, pos, at, length, chord);
      if ((cycleBar === 1 || cycleBar === 2) && pos === STEPS_PER_BAR - 1) {
        this.note("glass", chord.notes[4] + 12, at, length * 2.3, .11, -.48, texture.output);
      }
    }

    for (const [color, output] of this.colors) {
      this.playColor(color, output, pos, at, length, chord);
    }
  }

  playBeat(pattern, pos, at, output) {
    const density = this.settings.beatDensity;
    if (pattern.kick.includes(pos) || (density > .74 && pos === 15)) {
      this.kick(at, pos % 4 === 0 ? .259 : .157, output);
    }
    if (pattern.snare.includes(pos)) {
      this.noiseHit("bandpass", at, 1650, .115, .184, -.12, output);
      this.noiseHit("bandpass", at, 430, .073, .058, 0, output);
    }
    const hatIndex = pattern.hat.indexOf(pos);
    const regularHat = hatIndex !== -1;
    const sparse = this.effects.has("sleepyhead");
    if (sparse ? regularHat && hatIndex % 2 === 0
      : regularHat || (density > .28 && pattern.extra.includes(pos))) {
      this.noiseHit("highpass", at, 3580, pos === 14 ? .073 : .043,
        regularHat ? .091 + .033 * density : .047, pos % 4 === 2 ? .42 : -.28, output);
    }
    if (density > .58 && pos === 10) {
      this.noiseHit("bandpass", at, 2100, .083, .066, .47, output);
    }
  }

  playTexture({ index, output }, pos, at, length, { notes }) {
    const density = this.settings.textureDensity;
    if (index === 0 && (pos === 0 || pos === 8)) {
      const voicing = density > .53 ? [0, 1, 2, 4] : [0, 2, 4];
      for (const [i, degree] of voicing.entries()) {
        this.note("haze", notes[degree], at + i * .026, length * 6.4,
          (pos === 0 ? .064 : .051) / Math.sqrt(voicing.length), (i % 3 - 1) * .69, output);
      }
    }
    if (index === 1 && (pos % 4 === 0 || (density > .45 && pos % 4 === 2))) {
      const pitch = notes[Math.floor(pos / 2) % notes.length] + 12;
      this.note("glass", pitch, at, length * 2.4, pos % 8 === 0 ? .084 : .055, pos % 8 === 0 ? -.63 : .73, output);
    }
  }

  playColor(color, output, pos, at, length, { notes }) {
    const density = this.settings.textureDensity;
    if (color === 0 && (pos === 0 || (density > .52 && pos === 8))) {
      this.note("haze", notes[1], at, length * 9.0, .055, -.67, output);
    } else if (color === 1 && (pos === 8 || (density > .56 && pos === 14))) {
      this.note("glass", notes[4] + 12, at, length * 1.9, .076, .68, output);
    } else if (color === 2 && (pos === 4 || pos === 12)) {
      this.note("pluck", notes[2], at, length * 1.6, .076, pos === 4 ? -.64 : .55, output);
    } else if (color === 3 && (pos === 3 || pos === 11 || (density > .47 && pos === 15))) {
      this.noiseHit("bandpass", at, 1250, .17, .112, pos === 3 ? -.55 : .65, output);
    }
  }

  channel(source, output, pan) {
    if (pan === 0) {
      source.connect(output);
      return () => source.disconnect();
    }
    const panner = this.ctx.createStereoPanner();
    const spread = this.gain(pan);
    this.connect([this.stereo, spread, panner.pan]);
    this.connect([source, panner, output]);
    return () => {
      this.stereo.disconnect(spread);
      spread.disconnect();
      panner.disconnect();
      source.disconnect();
    };
  }

  note(patchKey, note, at, gate, amount, pan, output = this.input) {
    const patch = PATCHES[patchKey];
    const pitch = midiHz(note);
    const lowVoice = patchKey === "sub" || patchKey === "bass";
    const contour = this.gain(0);
    const tone = this.filter("lowpass", patch.cutoff);
    this.connect([tone, contour]);
    const dispose = this.channel(contour, output, pan);
    const attack = patch.attack + (lowVoice ? .102 * this.settings.bassAttack : 0);
    const peak = at + attack;
    const releaseAt = at + Math.max(gate, attack + .016);
    const decayEnd = Math.min(peak + patch.decay, releaseAt);
    const sustain = Math.max(SILENCE, amount * patch.sustain);
    const releaseEnd = releaseAt + patch.release;
    const env = contour.gain;
    env.setValueAtTime(SILENCE, at);
    env.linearRampToValueAtTime(amount, peak);
    env.exponentialRampToValueAtTime(sustain, decayEnd);
    env.setValueAtTime(sustain, releaseAt);
    env.exponentialRampToValueAtTime(SILENCE, releaseEnd);
    if (patchKey === "pluck") {
      tone.frequency.setValueAtTime(patch.cutoff, at);
      tone.frequency.exponentialRampToValueAtTime(1740, at + .115);
    }
    const sources = patch.waves.map(([wave, ratio, level, cents]) => {
      const osc = this.ctx.createOscillator();
      if (this.customWaves[wave]) osc.setPeriodicWave(this.customWaves[wave]);
      else osc.type = wave;
      osc.frequency.value = pitch * ratio;
      if (patch.bend) {
        osc.detune.setValueAtTime(cents + patch.bend, at);
        osc.detune.setTargetAtTime(cents, at + .005, .031);
      } else {
        osc.detune.value = cents;
      }
      if (!lowVoice) this.pitchDepth.connect(osc.detune);
      this.connect([osc, this.gain(level), tone]);
      return osc;
    });
    let fm;
    let fmDepth;
    if (patch.fm) {
      fm = this.ctx.createOscillator();
      fm.frequency.value = pitch * patch.fm[0];
      fmDepth = this.gain(0);
      fmDepth.gain.setValueAtTime(pitch * patch.fm[1], at);
      fmDepth.gain.exponentialRampToValueAtTime(Math.max(.02, pitch * .035), at + .25);
      this.connect([fm, fmDepth, sources[0].frequency]);
      fm.start(at);
      fm.stop(releaseEnd + .012);
    }
    for (const osc of sources) {
      osc.start(at);
      osc.stop(releaseEnd + .012);
    }
    sources[0].onended = () => {
      for (const osc of sources) {
        if (!lowVoice) this.pitchDepth.disconnect(osc.detune);
        osc.disconnect();
      }
      fm?.disconnect();
      fmDepth?.disconnect();
      tone.disconnect();
      dispose();
    };
  }

  kick(at, amount, output) {
    const osc = this.ctx.createOscillator();
    const gain = this.gain(0);
    this.connect([osc, gain, output]);
    osc.frequency.setValueAtTime(89, at);
    osc.frequency.exponentialRampToValueAtTime(53, at + .044);
    osc.frequency.exponentialRampToValueAtTime(46, at + .13);
    gain.gain.setValueAtTime(SILENCE, at);
    gain.gain.linearRampToValueAtTime(amount, at + .012);
    gain.gain.exponentialRampToValueAtTime(amount * .15, at + .12);
    gain.gain.exponentialRampToValueAtTime(SILENCE, at + .215);
    osc.start(at);
    osc.stop(at + .22);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  noiseHit(type, at, cutoff, duration, amount, pan, output) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const filter = this.filter(type, cutoff, .68);
    const gain = this.gain(0);
    this.connect([noise, filter, gain]);
    const dispose = this.channel(gain, output, pan);
    gain.gain.setValueAtTime(SILENCE, at);
    gain.gain.linearRampToValueAtTime(amount, at + .008);
    gain.gain.exponentialRampToValueAtTime(SILENCE, at + duration);
    noise.start(at, Math.random() * .7);
    noise.stop(at + duration + .008);
    noise.onended = () => { noise.disconnect(); filter.disconnect(); dispose(); };
  }
}
