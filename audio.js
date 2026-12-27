// Dreamlike corridor soundscape & stone footsteps (Web Audio, zero dependencies).
(function (global) {
  'use strict';

  class CorridorAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.droneGain = null;
      this.hearthGain = null;
      this.rainGain = null;
      this.windGain = null;
      this.realm = 'sanctuary';
      this.noiseBuf = null;
      this.unlocked = false;
      this.muted = this._loadMuted();
      this._dripTimer = null;
    }

    _loadMuted() {
      try { return localStorage.getItem('ft2_muted') === '1'; } catch { return false; }
    }

    toggleMute() {
      this.unlock();
      this.muted = !this.muted;
      try { localStorage.setItem('ft2_muted', this.muted ? '1' : '0'); } catch {}
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
      }
      return this.muted;
    }

    unlock() {
      if (this.unlocked && this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(this.ctx.destination);

        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // Deep dreaming cavern drone (soft sine/triangle fifth)
        this.droneGain = this.ctx.createGain();
        this.droneGain.gain.value = 0.08;
        this.droneGain.connect(this.master);

        const o1 = this.ctx.createOscillator();
        o1.type = 'sine'; o1.frequency.value = 55;
        const o2 = this.ctx.createOscillator();
        o2.type = 'triangle'; o2.frequency.value = 82.41;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 180;
        o1.connect(lp); o2.connect(lp); lp.connect(this.droneGain);
        o1.start(); o2.start();

        // Whispering corridor air
        const air = this.ctx.createBufferSource();
        air.buffer = this.noiseBuf; air.loop = true;
        const airF = this.ctx.createBiquadFilter();
        airF.type = 'bandpass'; airF.frequency.value = 260; airF.Q.value = 1.4;
        const airG = this.ctx.createGain(); airG.gain.value = 0.065;
        air.connect(airF); airF.connect(airG); airG.connect(this.master);
        air.start();

        // Warm hearth swell that rises as you near the Dungeon Master
        this.hearthGain = this.ctx.createGain();
        this.hearthGain.gain.value = 0.01;
        this.hearthGain.connect(this.master);
        const fire = this.ctx.createBufferSource();
        fire.buffer = this.noiseBuf; fire.loop = true;
        const fireF = this.ctx.createBiquadFilter();
        fireF.type = 'lowpass'; fireF.frequency.value = 220;
        fire.connect(fireF); fireF.connect(this.hearthGain);
        fire.start();

        // Outdoor storm rain-patter & ridge wind beds (crossfaded via setRealm)
        this.rainGain = this.ctx.createGain();
        this.rainGain.gain.value = 0.0;
        this.rainGain.connect(this.master);
        const rain = this.ctx.createBufferSource();
        rain.buffer = this.noiseBuf; rain.loop = true;
        const rainHP = this.ctx.createBiquadFilter();
        rainHP.type = 'highpass'; rainHP.frequency.value = 950;
        const rainLP = this.ctx.createBiquadFilter();
        rainLP.type = 'lowpass'; rainLP.frequency.value = 3400;
        rain.connect(rainHP); rainHP.connect(rainLP); rainLP.connect(this.rainGain);
        rain.start();

        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.0;
        this.windGain.connect(this.master);
        const wind = this.ctx.createBufferSource();
        wind.buffer = this.noiseBuf; wind.loop = true;
        const windBP = this.ctx.createBiquadFilter();
        windBP.type = 'bandpass'; windBP.frequency.value = 320; windBP.Q.value = 2.0;
        wind.connect(windBP); windBP.connect(this.windGain);
        wind.start();

        this._dripTimer = setInterval(() => {
          if (this.muted || !this.ctx || this.ctx.state !== 'running' || this.realm === 'blackwood') return;
          if (Math.random() < 0.28) this._drip();
        }, 2900);

        this.unlocked = true;
      } catch {}
    }

    setRealm(realm) {
      this.realm = realm === 'blackwood' ? 'blackwood' : 'sanctuary';
      if (!this.unlocked || !this.ctx) return;
      const now = this.ctx.currentTime;
      const out = this.realm === 'blackwood';
      if (this.droneGain) this.droneGain.gain.setTargetAtTime(out ? 0.015 : 0.08, now, 0.45);
      if (this.hearthGain && out) this.hearthGain.gain.setTargetAtTime(0.02, now, 0.45);
      if (this.rainGain) this.rainGain.gain.setTargetAtTime(out ? 0.085 : 0.0, now, 0.5);
      if (this.windGain) this.windGain.gain.setTargetAtTime(out ? 0.075 : 0.0, now, 0.5);
    }

    setProximity(t) {
      // t = 0 (far dark entrance) .. 1 (standing at the DM's lantern table)
      if (!this.unlocked || !this.hearthGain || !this.ctx || this.realm === 'blackwood') return;
      const clamped = Math.max(0, Math.min(1, t));
      this.hearthGain.gain.setTargetAtTime(0.01 + clamped * 0.14, this.ctx.currentTime, 0.25);
    }

    _drip() {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const f = 920 + Math.random() * 480;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.09);
      g.gain.setValueAtTime(0.025, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(g); g.connect(this.master);
      osc.start(now); osc.stop(now + 0.24);
    }

    step() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 280 + Math.random() * 140;
      f.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(now, Math.random() * 1.1, 0.12);
    }

    tone(freq, dur, vol = 0.07, type = 'triangle') {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(now); osc.stop(now + dur + 0.02);
    }

    chimeGreet() {
      this.unlock();
      this.tone(220, 1.4, 0.06, 'sine');
      setTimeout(() => this.tone(329.63, 1.2, 0.055, 'triangle'), 90);
      setTimeout(() => this.tone(440, 1.5, 0.045, 'sine'), 200);
    }

    uiTick() {
      this.tone(460, 0.045, 0.035, 'triangle');
    }

    uiConfirm() {
      this.unlock();
      this.tone(392, 0.12, 0.055, 'triangle');
      setTimeout(() => this.tone(587.33, 0.18, 0.04, 'sine'), 45);
    }

    dieRoll(isHigh = false) {
      this.unlock();
      const base = isHigh ? [523.25, 659.25, 783.99, 1046.5] : [349.23, 440, 523.25];
      base.forEach((f, i) => setTimeout(() => this.tone(f, 0.55, 0.055, 'triangle'), i * 65));
    }

    _noise(dur, freq, type = 'bandpass', vol = 0.2, q = 1.2) {
      if (this.muted || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = type; f.frequency.setValueAtTime(freq, now); f.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(now, Math.random() * 1.1, dur + 0.02);
    }

    steelClang(heavy = false) {
      this.unlock();
      this._noise(heavy ? 0.22 : 0.14, heavy ? 900 : 1850, 'bandpass', heavy ? 0.26 : 0.2, 2.2);
      this.tone(heavy ? 180 : 620, heavy ? 0.28 : 0.18, heavy ? 0.14 : 0.09, 'sawtooth');
      setTimeout(() => this.tone(heavy ? 120 : 940, 0.14, 0.06, 'triangle'), 30);
    }

    fireWhoosh() {
      this.unlock();
      this._noise(0.38, 620, 'bandpass', 0.24, 0.85);
      this.tone(190, 0.34, 0.08, 'sawtooth');
    }

    bowTwang() {
      this.unlock();
      this.tone(320, 0.18, 0.11, 'triangle');
      this._noise(0.1, 2400, 'highpass', 0.1, 1.5);
    }

    shieldBlock() {
      this.unlock();
      this.tone(240, 0.16, 0.13, 'square');
      this._noise(0.12, 520, 'lowpass', 0.22, 1.0);
    }

    drinkChime() {
      this.unlock();
      this.tone(523.25, 0.24, 0.08, 'sine');
      setTimeout(() => this.tone(659.25, 0.3, 0.08, 'sine'), 80);
      setTimeout(() => this.tone(783.99, 0.38, 0.07, 'triangle'), 160);
    }

    sentinelShatter() {
      this.unlock();
      this._noise(0.55, 1400, 'highpass', 0.28, 0.9);
      this.tone(130, 0.55, 0.16, 'sawtooth');
      setTimeout(() => this.dieRoll(true), 240);
    }

    gateRumble() {
      this.unlock();
      this._noise(1.4, 180, 'lowpass', 0.32, 0.7);
      this.tone(72, 1.3, 0.14, 'sawtooth');
      setTimeout(() => this._noise(0.45, 520, 'bandpass', 0.18, 1.2), 750);
    }

    thunder() {
      this.unlock();
      this._noise(1.8, 140, 'lowpass', 0.24, 0.65);
      this.tone(52, 1.4, 0.1, 'triangle');
    }
  }

  global.CorridorAudio = new CorridorAudio();
})(window);
