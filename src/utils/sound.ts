class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.08,
    endFreq?: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  public playFlap() {
    this.playTone(320, 0.09, 'triangle', 0.1, 560);
  }

  public playScore() {
    this.playTone(659.25, 0.08, 'square', 0.07, undefined, 0);
    this.playTone(987.77, 0.16, 'square', 0.07, undefined, 0.07);
  }

  public playGateTrigger() {
    this.playTone(440, 0.06, 'square', 0.06, undefined, 0);
    this.playTone(554.37, 0.09, 'square', 0.06, undefined, 0.06);
  }

  public playCorrect() {
    this.playTone(523.25, 0.08, 'square', 0.07, undefined, 0);
    this.playTone(659.25, 0.08, 'square', 0.07, undefined, 0.07);
    this.playTone(783.99, 0.16, 'square', 0.08, undefined, 0.14);
  }

  public playWrong() {
    this.playTone(220, 0.14, 'sawtooth', 0.08, 140, 0);
    this.playTone(150, 0.18, 'sawtooth', 0.08, 95, 0.12);
  }

  public playHit() {
    this.playTone(180, 0.22, 'sawtooth', 0.12, 55, 0);
  }

  public playClick() {
    this.playTone(520, 0.04, 'square', 0.04);
  }
}

export const soundFX = new RetroSoundEngine();
