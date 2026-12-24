/**
 * Web Audio API 演算法背景音樂 (BGM) 與氣球物理音效 (SFX) 合成引擎
 * 零外部音檔依賴，支援使用者互動自動喚醒與一鍵靜音
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.enabled = true;
    this.bgmEnabled = true;
    this.sfxEnabled = true;
    this.bgmTimer = null;
    this.stepIndex = 0;

    // 輕快工作室 BGM 旋律 (C 大調愉悅和弦與主旋律頻率 Hz)
    this.melodyNotes = [
      523.25, 659.25, 783.99, 659.25, // C5 E5 G5 E5
      587.33, 698.46, 880.00, 698.46, // D5 F5 A5 F5
      659.25, 783.99, 1046.5, 783.99, // E5 G5 C6 G5
      587.33, 783.99, 659.25, 523.25  // D5 G5 E5 C5
    ];
    this.bassNotes = [
      130.81, 0, 196.00, 0, // C3, G3
      146.83, 0, 220.00, 0, // D3, A3
      164.81, 0, 196.00, 0, // E3, G3
      196.00, 0, 130.81, 0  // G3, C3
    ];
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.85 : 0;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.22;
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  startBGM() {
    if (!this.bgmEnabled || this.bgmTimer) return;
    if (!this.ensureContext()) return;

    const tempoMs = 260;
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.stepIndex % this.melodyNotes.length;

      // 彈奏主旋律 (溫暖正弦波 + 泛音)
      const freq = this.melodyNotes[idx];
      if (freq > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

        osc.connect(gain);
        gain.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.24);
      }

      // 彈奏輕柔低音節奏
      const bassFreq = this.bassNotes[idx];
      if (bassFreq > 0) {
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(bassFreq, now);

        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        bOsc.connect(bGain);
        bGain.connect(this.bgmGain);
        bOsc.start(now);
        bOsc.stop(now + 0.33);
      }

      this.stepIndex += 1;
    }, tempoMs);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  setBgmEnabled(val) {
    this.bgmEnabled = val;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(val ? 0.22 : 0, this.ctx.currentTime, 0.05);
    }
    if (val) {
      this.startBGM();
    } else {
      this.stopBGM();
    }
  }

  setSfxEnabled(val) {
    this.sfxEnabled = val;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(val ? 0.9 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.setBgmEnabled(enabled);
    this.setSfxEnabled(enabled);
  }

  /**
   * 氣球橡膠扭轉摩擦聲 (Squeak)
   */
  playTwistSqueak() {
    if (!this.sfxEnabled || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(890, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * 折彎與選取輕快彈跳音 (Blip)
   */
  playBendBlip(pitchRatio = 1) {
    if (!this.sfxEnabled || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(340 * pitchRatio, now);
    osc.frequency.exponentialRampToValueAtTime(520 * pitchRatio, now + 0.06);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * 相機快門聲 (Shutter)
   */
  playShutter() {
    if (!this.sfxEnabled || !this.ensureContext()) return;
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.07;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.35, now);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
  }

  /**
   * 氣球爆裂震撼音效 (Pop!)
   */
  playBalloonPop() {
    if (!this.sfxEnabled || !this.ensureContext()) return;
    const now = this.ctx.currentTime;

    // 1. 高壓白噪音衝擊波
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.28);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.16));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.24);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.85, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);

    // 2. 低頻爆破重擊音
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);

    oGain.gain.setValueAtTime(0.9, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(oGain);
    oGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }
}

export const soundEngine = new SoundEngine();
