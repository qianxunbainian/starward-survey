// All sound is synthesised live with Web Audio: no files, no network. A
// scanner ping that rises as the pulse travels, a two-note chime when a
// discovery lands, a low thud for hull damage, a soft arpeggio for the gate.
// The context is created lazily on the first user gesture, as browsers
// require; until then (and in staged screenshot scenes) every call is a
// quiet no-op.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  /** Call from a click or key handler so the browser unlocks audio. */
  unlock() {
    if (this.ctx !== null) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext ?? window.webkitAudioContext;
    if (AudioCtor === undefined) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.16;
    this.master.connect(this.ctx.destination);
  }

  /** One oscillator note with a quick envelope. */
  tone(freqFrom, freqTo, seconds, type, volume, delay = 0) {
    if (this.ctx === null || this.master === null) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  uiClick() {
    this.tone(660, 520, 0.07, 'triangle', 0.5);
  }

  scanPing() {
    this.tone(420, 1180, 0.55, 'sine', 0.55);
  }

  scanEcho() {
    this.tone(1180, 840, 0.18, 'sine', 0.3);
  }

  discovery() {
    this.tone(523, 523, 0.12, 'triangle', 0.5);
    this.tone(784, 784, 0.16, 'triangle', 0.5, 0.09);
    this.tone(1046, 1046, 0.24, 'triangle', 0.45, 0.18);
  }

  scoop() {
    this.tone(240, 480, 0.3, 'sine', 0.4);
  }

  thud() {
    this.tone(120, 45, 0.22, 'square', 0.6);
  }

  alarm() {
    this.tone(880, 880, 0.1, 'square', 0.25);
    this.tone(880, 880, 0.1, 'square', 0.25, 0.16);
  }

  gateOpen() {
    this.tone(392, 392, 0.14, 'triangle', 0.5);
    this.tone(523, 523, 0.14, 'triangle', 0.5, 0.11);
    this.tone(659, 659, 0.14, 'triangle', 0.5, 0.22);
    this.tone(784, 784, 0.3, 'triangle', 0.55, 0.33);
  }

  jump() {
    this.tone(180, 1400, 0.7, 'sawtooth', 0.22);
  }
}
