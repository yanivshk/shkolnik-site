"use client";

/**
 * צלילי משחקי המירוץ — מסונתזים בקוד (Web Audio), רכים ונעימים:
 * רעש מנוע רציף שהגובה שלו עולה עם המהירות, ואפקטים קצרים (מטבע, עקיפה, תאונה, ניטרו, ספירה לאחור).
 */
export class RaceSound {
  ctx: AudioContext | null = null;
  muted = false;
  private bus: GainNode | null = null;
  private eng: { o1: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      this.bus = this.ctx.createGain(); this.bus.gain.value = 2.2;
      const dl = this.ctx.createDelay(1); dl.delayTime.value = 0.1;
      const fb = this.ctx.createGain(); fb.gain.value = 0.18;
      const wet = this.ctx.createGain(); wet.gain.value = 0.12;
      this.bus.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(comp);
      this.bus.connect(comp).connect(this.ctx.destination);
      // מנוע: שני מתנדים מעט מכוונים זה מזה דרך מסנן נמוך — "זמזום" עמוק ולא צורם
      const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o1.type = "sawtooth"; o2.type = "triangle"; o1.frequency.value = 50; o2.frequency.value = 50.8;
      f.type = "lowpass"; f.frequency.value = 420; f.Q.value = 2; g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g).connect(comp);
      o1.start(); o2.start();
      this.eng = { o1, o2, g, f };
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }
  /** k: 0..1 מהירות יחסית; on: האם המנוע פעיל */
  engine(k: number, on: boolean, boost = false) {
    if (!this.ctx || !this.eng) return;
    const t = this.ctx.currentTime, e = this.eng;
    const f = 46 + k * 74 + (boost ? 22 : 0);
    e.o1.frequency.setTargetAtTime(f, t, 0.08); e.o2.frequency.setTargetAtTime(f * 1.012, t, 0.08);
    e.f.frequency.setTargetAtTime(320 + k * 700 + (boost ? 500 : 0), t, 0.1);
    e.g.gain.setTargetAtTime(this.muted || !on ? 0 : 0.016 + k * 0.012, t, 0.12);
  }
  private midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
  private tone(freq: number, dur: number, vol: number, slideTo?: number, delay = 0, type: OscillatorType = "sine") {
    if (this.muted || !this.ctx || !this.bus) return;
    const t0 = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.bus); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  private noise(dur: number, vol: number, freq = 900, delay = 0) {
    if (this.muted || !this.ctx || !this.bus) return;
    const n = Math.floor(this.ctx.sampleRate * dur), buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = buf; f.type = "lowpass"; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(this.bus); s.start(this.ctx.currentTime + delay);
  }
  private pluck(n: number, vol = 0.05, delay = 0, decay = 0.25) { const f = this.midi(n); this.tone(f, decay, vol, undefined, delay); this.tone(f * 2, decay * 0.6, vol * 0.25, undefined, delay); }
  private tune(notes: [number, number][], beat: number, vol: number, delay = 0) { let t = delay; for (const [n, l] of notes) { if (n) this.pluck(n, vol, t, 0.3); t += l * beat; } }

  coin() { this.pluck(88, 0.04); this.pluck(95, 0.035, 0.05); }
  near(combo: number) { this.tone(700 + combo * 60, 0.18, 0.03, 1300 + combo * 80, 0, "triangle"); }
  crash() { this.noise(0.5, 0.22, 700); this.tone(140, 0.4, 0.07, 50); }
  bump() { this.noise(0.12, 0.08, 500); }
  nitro() { this.noise(0.9, 0.06, 2400); this.tone(300, 0.8, 0.04, 900, 0, "triangle"); }
  ready() { this.tune([[84, 1], [88, 1], [91, 2]], 0.06, 0.05); }
  zone() { this.tune([[76, 1], [79, 1], [83, 1], [88, 2]], 0.08, 0.055); }
  heart() { this.tune([[84, 1], [88, 1], [91, 1], [96, 2]], 0.06, 0.055); }
  count() { this.tone(660, 0.18, 0.06, undefined, 0, "triangle"); }
  go() { this.tone(1320, 0.45, 0.07, undefined, 0, "triangle"); }
  lap() { this.tune([[79, 1], [84, 2]], 0.08, 0.055); }
  finalLap() { this.tune([[79, 1], [83, 1], [86, 1], [91, 2]], 0.08, 0.06); }
  overtake() { this.tone(900, 0.12, 0.025, 1400, 0, "triangle"); }
  offroad() { this.noise(0.3, 0.05, 300); }
  finish(pos: number) {
    if (pos <= 1) { this.tune([[72, 1], [76, 1], [79, 1], [84, 2], [0, 1], [79, 1], [84, 4]], 0.1, 0.07); this.tune([[48, 4], [55, 4], [60, 4]], 0.1, 0.06); }
    else if (pos <= 3) this.tune([[76, 1], [79, 1], [84, 3]], 0.1, 0.06);
    else this.tune([[67, 2], [64, 2], [60, 4]], 0.12, 0.05);
  }
  over() { this.tune([[67, 2], [64, 2], [62, 2], [55, 4]], 0.13, 0.055); }
  start() { this.tune([[72, 1], [76, 1], [79, 1], [84, 1], [79, 1], [84, 3]], 0.09, 0.055); }
  /* ---- משחקי יריות ---- */
  private lastPew = 0;
  /** ירייה קצרה ורכה (מוגבלת בקצב — לא מציפה) */
  pew(pitch = 1) { const t = this.ctx?.currentTime ?? 0; if (t - this.lastPew < 0.07) return; this.lastPew = t; this.tone(1400 * pitch, 0.06, 0.012, 700 * pitch, 0, "triangle"); }
  boom(big = false) { this.noise(big ? 0.9 : 0.28, big ? 0.24 : 0.1, big ? 900 : 1500); this.tone(big ? 110 : 220, big ? 0.7 : 0.2, big ? 0.08 : 0.035, big ? 35 : 80); }
  power() { this.tune([[79, 1], [83, 1], [86, 1], [91, 2]], 0.045, 0.05); }
  shieldHit() { this.tone(520, 0.25, 0.05, 260, 0, "triangle"); this.noise(0.15, 0.05, 2600); }
  warn() { for (let i = 0; i < 3; i++) { this.tone(440, 0.18, 0.045, 330, i * 0.32, "square"); } }
  chain(n: number) { this.tone(880 + Math.min(n, 12) * 60, 0.09, 0.025, undefined, 0, "triangle"); }
  stage() { this.tune([[72, 1], [76, 1], [79, 1], [84, 1], [88, 2]], 0.07, 0.055); }
  silence() { this.engine(0, false); if (this.ctx?.state === "running") void this.ctx.suspend(); }
}
