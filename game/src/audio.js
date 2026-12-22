export class RaceAudioSynthesizer {
  constructor(silentMode = false) {
    this.silentMode = Boolean(silentMode);
    this.muted = false;
    this.ctx = null;
    this.masterGain = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.musicStep = 0;
    this.lastThudTime = 0;
  }

  ensureUnlocked() {
    if (this.silentMode || this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.22;
      this.masterGain.connect(this.ctx.destination);

      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 65;
      this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.22, this.ctx.currentTime);
    }
    return this.muted;
  }

  updateContinuousAudio(dt, state, player) {
    if (this.silentMode || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const activeRace = state === 'play' || state === 'grid';
    if (this.engineOsc && this.engineGain) {
      if (!activeRace || !player) {
        this.engineGain.gain.setTargetAtTime(0.0, now, 0.08);
      } else {
        const speedNorm = Math.min(1.35, Math.abs(player.speed) / Math.max(1, player.maxSpeed));
        const pitch = 58 + speedNorm * 145 + (player.driftDir !== 0 ? 18 : 0);
        this.engineOsc.frequency.setTargetAtTime(pitch, now, 0.05);
        this.engineGain.gain.setTargetAtTime(state === 'grid' ? 0.04 : 0.075, now, 0.06);
      }
    }

    // Procedural bass + synth arpeggio loop during play
    if (state === 'play') {
      this.musicTimer += dt;
      if (this.musicTimer >= 0.22) {
        this.musicTimer = 0;
        const bassNotes = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 98.0];
        const arpNotes = [220, 261.63, 329.63, 392.0, 440, 392.0, 329.63, 293.66];
        const idx = this.musicStep % bassNotes.length;
        this.playSynthNote(bassNotes[idx], 0.16, 'triangle', 0.055);
        if (this.musicStep % 2 === 0) {
          this.playSynthNote(arpNotes[idx], 0.11, 'sine', 0.038);
        }
        this.musicStep++;
      }
    }
  }

  playSynthNote(freq, duration, waveType = 'sine', volume = 0.1) {
    if (this.silentMode || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = waveType;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  playCountdownBeep(isGo = false) {
    this.playSynthNote(isGo ? 880 : 440, isGo ? 0.36 : 0.18, 'square', 0.14);
  }

  playItemPickupChime() {
    this.playSynthNote(587.33, 0.1, 'triangle', 0.12);
    setTimeout(() => this.playSynthNote(880, 0.16, 'triangle', 0.12), 70);
  }

  playBoostWhooshSound() {
    if (this.silentMode || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.35);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playCrashThudSound() {
    if (this.silentMode || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastThudTime < 0.18) return;
    this.lastThudTime = now;
    this.playSynthNote(92, 0.16, 'sawtooth', 0.15);
  }

  playSpinOutWhistle() {
    if (this.silentMode || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.linearRampToValueAtTime(280, now + 0.45);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  playThunderBellStrike() {
    this.playSynthNote(987.77, 0.25, 'square', 0.14);
    setTimeout(() => this.playSynthNote(196.0, 0.32, 'sawtooth', 0.16), 90);
  }

  playFinishFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playSynthNote(n, 0.26, 'triangle', 0.15), idx * 110);
    });
  }
}
