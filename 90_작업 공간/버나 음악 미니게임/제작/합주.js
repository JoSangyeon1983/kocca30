"use strict";

const BeonaMusic = (() => {
  const DB = (value) => 10 ** (value / 20);
  const LEAD = 0.008;
  const LOOKAHEAD = 0.040;
  const TIME_EPSILON = 0.000001;
  const FLIGHT_SECONDS = 0.88;
  const TEMPO = { low: 108, high: 162 };
  const EVENT_PRIORITY = { trackingLost: 0, trackingRestored: 1, fall: 2, catch: 3, throw: 4, recover: 5 };
  const INPUTS = { x: 0.5, y: 0.5, rotation: 0.5, angle: 0 };
  const BEATS = [
    ["deong", "jing"],
    ["gaeng"],
    ["drum", "kung"],
    ["gaeng", "deok"],
  ];
  const EXTRA = [
    [],
    [[0.5, "ji"]],
    [[0.25, "deok"], [0.5, "ji"], [0.75, "deok"]],
  ];
  const FILES = {
    gaengStrong: { name: "꽹과리_갱_강.wav", family: "꽹과리", attack: 0.200 },
    gaengMedium: { name: "꽹과리_갱_중.wav", family: "꽹과리", attack: 0.210 },
    ji: { name: "꽹과리_지_약.wav", family: "꽹과리", attack: 0.200 },
    deong: { name: "장구_덩_중.wav", family: "장구", attack: 0.205 },
    kung: { name: "장구_쿵_중.wav", family: "장구", attack: 0.205 },
    deok: { name: "장구_덕_중.wav", family: "장구", attack: 0.200 },
    jingStrong: { name: "징_강.wav", family: "징", attack: 0.200 },
    jingSoft: { name: "징_약.wav", family: "징", attack: 0.225 },
    drum: { name: "북_강.wav", family: "북", attack: 0.425 },
    eolssu: { name: "얼쑤.wav", family: "추임새", attack: 0.250, end: 1.005 },
  };
  const SAMPLE_WEIGHT = { 장구: 0.90, 북: 0.94, 꽹과리: 0.86, 징: 0.74 };
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const nextBeat = (number) => (number % BEATS.length) + 1;
  const tempoFor = (rotation) => TEMPO.low + (TEMPO.high - TEMPO.low) * rotation;

  function densityAt(x, previous) {
    const boundary = [1 / 3, 2 / 3];
    while (previous < 2 && x >= boundary[previous] + 0.03) previous += 1;
    while (previous > 0 && x <= boundary[previous - 1] - 0.03) previous -= 1;
    return previous;
  }

  function timbreAt(y) {
    return { low: 0.85 - 0.50 * y, high: 0.35 + 0.50 * y };
  }

  function makeBeat(number, at, bpm, density) {
    const seconds = 60 / bpm;
    const slots = [{ at, notes: BEATS[number - 1], extra: false }];
    for (const [portion, note] of EXTRA[density]) {
      slots.push({ at: at + seconds * portion, notes: [note], extra: true });
    }
    return { number, at, bpm, density, seconds, slots, index: 0 };
  }

  function sampleFor(note, strong) {
    if (note === "gaeng") return strong ? "gaengStrong" : "gaengMedium";
    if (note === "jing") return strong ? "jingStrong" : "jingSoft";
    return note;
  }

  function noteGain(sample, strong, extra, y) {
    const family = FILES[sample].family;
    const timbre = timbreAt(y);
    const group = family === "장구" || family === "북" ? timbre.low : timbre.high;
    return SAMPLE_WEIGHT[family] * group * (strong ? 1 : DB(-6)) * (extra ? DB(-6) : 1);
  }

  class Ensemble {
    constructor(audio, emit = () => {}) {
      this.audio = audio;
      this.emit = emit;
      this.input = { ...INPUTS };
      this.smoothed = { ...INPUTS };
      this.angleReference = 1;
      this.step = 1;
      this.strong = false;
      this.state = "idle";
      this.holds = new Set();
      this.serial = 0;
      this.flight = null;
      this.flightTimer = null;
      this.cueVoice = null;
      this.lastBeat = 0;
      this.planAt = null;
      this.planNumber = 1;
      this.beat = null;
      this.pending = [];
      this.recent = [];
      this.controlTime = audio.now();
    }

    get playing() {
      return this.state === "playing" && this.holds.size === 0;
    }

    get bpm() {
      return tempoFor(this.smoothed.rotation);
    }

    get flightProgress() {
      if (!this.flightTimer) return 0;
      const { elapsed, startedAt } = this.flightTimer;
      const running = startedAt === null ? 0 : this.audio.now() - startedAt;
      return clamp((elapsed + running) / FLIGHT_SECONDS, 0, 1);
    }

    setInput(key, value) {
      if (!Object.hasOwn(INPUTS, key) || !Number.isFinite(value)) return;
      this.input[key] = clamp(value, key === "angle" ? -1 : 0, 1);
    }

    setAngleReference(value) {
      if (Number.isFinite(value) && value > 0) this.angleReference = clamp(value, 0.1, 1);
    }

    currentDensity() {
      return densityAt(this.input.x, this.step);
    }

    updateControls(now) {
      const elapsed = Math.max(0, now - this.controlTime);
      this.controlTime = now;
      const amount = 1 - Math.exp(-elapsed / 0.045);
      for (const key of ["y", "rotation", "angle"]) {
        this.smoothed[key] += (this.input[key] - this.smoothed[key]) * amount;
      }
      const tilt = Math.abs(this.smoothed.angle) / this.angleReference;
      if (tilt >= 0.65) this.strong = true;
      if (tilt <= 0.55) this.strong = false;
    }

    start() {
      if (this.state !== "idle") return false;
      const now = this.audio.now();
      this.smoothed = { ...this.input };
      this.updateControls(now);
      this.state = "playing";
      this.setPlan(1, now + LEAD);
      this.emit({ type: "start", at: now });
      this.tick();
      return true;
    }

    setPlan(number, at) {
      this.planNumber = number;
      this.planAt = at;
      this.beat = null;
    }

    commit(now, cutoff = Infinity) {
      while (this.pending.length && this.pending[0].at <= now + TIME_EPSILON &&
             this.pending[0].at < cutoff - TIME_EPSILON) {
        const slot = this.pending.shift();
        if (!slot.extra) {
          this.lastBeat = slot.number;
        }
        this.recent.push(slot);
        this.audio.started(slot.handles);
        this.emit({ type: "hit", at: slot.at, beat: slot.number, bpm: slot.bpm,
          extra: slot.extra, density: slot.density, notes: slot.notes, strong: slot.strong });
      }
      this.recent = this.recent.filter((slot) => slot.at >= now - 0.25);
    }

    clearPlan(at, fade, reportLate = false) {
      const now = this.audio.now();
      this.commit(now, now);
      if (reportLate) {
        const late = this.recent.filter((slot) => slot.at >= at - TIME_EPSILON);
        if (late.length) this.emit({ type: "late", at: now, count: late.length });
      }
      for (const slot of this.pending) {
        for (const handle of slot.handles) this.audio.cancel(handle);
      }
      this.pending.length = 0;
      this.planAt = null;
      this.beat = null;
      if (fade) this.audio.fadeAll();
    }

    eventTime(time) {
      const now = this.audio.now();
      return Number.isFinite(time) ? Math.min(time, now) : now;
    }

    dispatch(events) {
      const ordered = events.map((event) => ({ ...event, at: this.eventTime(event.at) }));
      ordered.sort((a, b) => a.at - b.at || EVENT_PRIORITY[a.type] - EVENT_PRIORITY[b.type]);
      let lossAt = -Infinity;
      for (const event of ordered) {
        if (event.type === "trackingLost") {
          lossAt = event.at;
          this.pause("tracker");
        } else if (event.type === "trackingRestored") {
          this.resume("tracker", event.snapshot);
        } else if (event.at !== lossAt) {
          switch (event.type) {
            case "throw": this.throw(event.at); break;
            case "catch": this.catch(event.flight, event.at); break;
            case "fall": this.fall(event.flight); break;
            case "recover": this.recover(); break;
          }
        }
      }
    }

    throw(time) {
      if (!this.playing) return null;
      const at = this.eventTime(time);
      this.clearPlan(at, false, true);
      this.state = "airborne";
      this.flight = ++this.serial;
      this.flightTimer = { elapsed: 0, startedAt: at };
      this.emit({ type: "throw", at, flight: this.flight });
      const cueAt = this.audio.now() + LEAD;
      this.cueVoice = this.audio.schedule("eolssu", cueAt, 1);
      this.emit({ type: "voiceCue", at: cueAt, flight: this.flight });
      return this.flight;
    }

    finishCue() {
      if (!this.cueVoice) return;
      this.audio.stopCue(this.cueVoice);
      this.cueVoice = null;
    }

    catch(flight, time) {
      if (this.state !== "airborne" || this.holds.size || flight !== this.flight) return false;
      const at = this.eventTime(time);
      const now = this.audio.now();
      this.finishCue();
      this.state = "playing";
      this.flight = null;
      this.flightTimer = null;
      this.resetBeatHistory();
      this.setPlan(1, Math.max(at, now + LEAD));
      this.emit({ type: "catch", at: now, flight });
      this.tick();
      return true;
    }

    fall(flight) {
      if (this.state !== "airborne" || this.holds.size || flight !== this.flight) return false;
      this.finishCue();
      this.flight = null;
      this.flightTimer = null;
      this.state = "fallen";
      this.emit({ type: "fall", at: this.audio.now() });
      return true;
    }

    recover() {
      if (this.state !== "fallen" || this.holds.size) return false;
      const now = this.audio.now();
      this.state = "playing";
      this.resetBeatHistory();
      this.setPlan(1, now + LEAD);
      this.emit({ type: "recover", at: now });
      this.tick();
      return true;
    }

    resetBeatHistory() {
      this.lastBeat = 0;
    }

    pause(reason) {
      if (this.state === "idle" || this.holds.has(reason)) return;
      const at = this.audio.now();
      if (!this.holds.size) {
        this.clearPlan(at, true);
        this.cueVoice = null;
        if (this.flightTimer) {
          this.flightTimer.elapsed = this.flightProgress * FLIGHT_SECONDS;
          this.flightTimer.startedAt = null;
        }
      }
      this.holds.add(reason);
      this.emit({ type: "pause", reason, at });
    }

    resume(reason, snapshot) {
      if (!this.holds.has(reason)) return;
      if (reason === "tracker" && snapshot?.preserved === false) {
        if (!["playing", "airborne", "fallen"].includes(snapshot.state)) return;
        this.state = snapshot.state;
        this.flight = this.state === "airborne" ? ++this.serial : null;
        this.flightTimer = this.flight === null ? null : { elapsed: 0, startedAt: null };
        this.resetBeatHistory();
      }
      this.holds.delete(reason);
      const at = this.audio.now();
      if (this.holds.size) return;
      if (this.state === "playing") this.setPlan(nextBeat(this.lastBeat), at + LEAD);
      if (this.flightTimer) this.flightTimer.startedAt = at;
      this.emit({ type: "resume", reason, at });
      this.tick();
    }

    tick() {
      const now = this.audio.now();
      this.updateControls(now);
      this.commit(now);
      if (this.flightTimer && !this.holds.size) {
        const landingAt = this.flightTimer.startedAt + FLIGHT_SECONDS - this.flightTimer.elapsed;
        if (now >= landingAt - TIME_EPSILON) this.catch(this.flight, landingAt);
        return;
      }
      if (!this.playing || this.planAt === null) return;

      const nextAt = this.beat?.slots[this.beat.index]?.at ?? this.planAt;
      if (nextAt < now - TIME_EPSILON) {
        this.clearPlan(now, false);
        this.setPlan(nextBeat(this.lastBeat), now + LEAD);
        this.emit({ type: "schedulerGap", at: now });
      }

      const horizon = now + LOOKAHEAD;
      while (this.planAt <= horizon) {
        if (!this.beat) {
          this.step = this.currentDensity();
          this.beat = makeBeat(this.planNumber, this.planAt, this.bpm, this.step);
        }
        const beat = this.beat;
        while (beat.index < beat.slots.length && beat.slots[beat.index].at <= horizon) {
          const slot = beat.slots[beat.index++];
          const handles = slot.notes.map((note) => {
            const sample = sampleFor(note, this.strong);
            return this.audio.schedule(sample, slot.at, noteGain(sample, this.strong, slot.extra, this.smoothed.y));
          });
          this.pending.push({ ...slot, handles, number: beat.number, bpm: beat.bpm,
            density: beat.density, strong: this.strong });
        }
        if (beat.index < beat.slots.length) break;
        this.setPlan(nextBeat(beat.number), beat.at + beat.seconds);
      }
    }
  }

  function rms(buffer, from) {
    const start = Math.floor(from * buffer.sampleRate);
    const end = Math.min(buffer.length, start + Math.floor(buffer.sampleRate / 10));
    let sum = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = start; i < end; i += 1) sum += data[i] ** 2;
    }
    return Math.sqrt(sum / ((end - start) * buffer.numberOfChannels));
  }

  class SamplePlayer {
    constructor(context, buffers) {
      this.context = context;
      this.buffers = buffers;
      this.voices = new Set();
      this.master = context.createGain();
      this.master.gain.value = DB(-9);
      this.master.connect(context.destination);
      const adjusted = (reference, sample) =>
        rms(buffers[reference], FILES[reference].attack) / rms(buffers[sample], FILES[sample].attack);
      this.adjust = {
        gaengMedium: adjusted("gaengStrong", "gaengMedium"),
        jingSoft: adjusted("jingStrong", "jingSoft"),
        ji: adjusted("gaengStrong", "ji"),
      };
    }

    now() {
      return this.context.currentTime;
    }

    schedule(sample, at, volume) {
      const spec = FILES[sample];
      const source = this.context.createBufferSource();
      const envelope = this.context.createGain();
      const peak = volume * (this.adjust[sample] ?? 1);
      const preRoll = Math.min(0.003, Math.max(0, at - this.now()));
      const start = Math.max(this.now(), at - preRoll);
      const offset = spec.attack - preRoll;
      source.buffer = this.buffers[sample];
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(peak, start + Math.min(0.002, preRoll));
      source.connect(envelope);
      envelope.connect(this.master);
      const voice = { source, envelope, peak, at, gong: spec.family === "징", fading: false };
      this.voices.add(voice);
      source.onended = () => {
        this.voices.delete(voice);
        source.disconnect();
        envelope.disconnect();
      };
      if (spec.end === undefined) {
        source.start(start, offset);
      } else {
        const duration = spec.end - offset;
        const end = start + duration;
        envelope.gain.setValueAtTime(peak, end - 0.015);
        envelope.gain.linearRampToValueAtTime(0, end);
        source.start(start, offset, duration);
      }
      return voice;
    }

    stopCue(voice) {
      if (!this.voices.has(voice)) return;
      if (voice.at >= this.now()) this.cancel(voice);
      else this.fade(voice, 0.006);
    }

    cancel(voice) {
      if (this.voices.has(voice)) {
        voice.envelope.gain.cancelScheduledValues(this.now());
        voice.envelope.gain.setValueAtTime(0, this.now());
        voice.source.stop(this.now());
        voice.fading = true;
      }
    }

    fade(voice, duration) {
      if (voice.fading) return;
      voice.fading = true;
      const now = this.now();
      const gain = voice.envelope.gain;
      gain.cancelAndHoldAtTime(now);
      gain.linearRampToValueAtTime(0, now + duration);
      voice.source.stop(now + duration);
    }

    fadeAll() {
      for (const voice of this.voices) {
        if (voice.at > this.now()) this.cancel(voice);
        else this.fade(voice, 0.055);
      }
    }

    started(voices) {
      if (!voices.some((voice) => voice.gong)) return;
      const ringing = [...this.voices].filter((voice) => voice.gong && !voice.fading && voice.at <= this.now());
      for (const voice of ringing.slice(0, -2)) this.fade(voice, 0.180);
    }
  }

  return { Ensemble, SamplePlayer, FILES, INPUTS, FLIGHT_SECONDS, TEMPO, tempoFor, makeBeat, noteGain, sampleFor, timbreAt };
})();

if (typeof module === "object") module.exports = BeonaMusic;
