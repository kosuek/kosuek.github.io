(function (global) {
  'use strict';

  const BMB = (global.BMB = global.BMB || {});

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.muted) return;
      try {
        if (!this.ctx) {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (!AudioCtx) return;
          this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      } catch (_) {}
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _tone(freq, endFreq, duration, type, gainVal, delay) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    _noise(duration, gainVal) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(85, now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    }

    play(name) {
      if (this.muted) return;
      switch (name) {
        case 'bomb':
          this._tone(210, 110, 0.08, 'triangle', 0.14);
          break;
        case 'explode':
          this._noise(0.28, 0.24);
          this._tone(115, 36, 0.22, 'sawtooth', 0.12);
          break;
        case 'item':
          this._tone(520, 660, 0.08, 'sine', 0.12, 0);
          this._tone(660, 880, 0.11, 'sine', 0.12, 0.07);
          break;
        case 'death':
          this._tone(340, 95, 0.32, 'sawtooth', 0.12);
          break;
        case 'tick':
          this._tone(480, 480, 0.06, 'sine', 0.09);
          break;
        case 'go':
          this._tone(740, 980, 0.16, 'triangle', 0.14);
          break;
        case 'hurry':
          this._tone(660, 660, 0.09, 'square', 0.08, 0);
          this._tone(880, 880, 0.12, 'square', 0.08, 0.11);
          break;
        case 'win':
          this._tone(523, 523, 0.1, 'triangle', 0.12, 0);
          this._tone(659, 659, 0.1, 'triangle', 0.12, 0.1);
          this._tone(784, 784, 0.22, 'triangle', 0.14, 0.2);
          break;
        default:
          break;
      }
    }
  }

  BMB.SoundManager = SoundManager;
})(window);
