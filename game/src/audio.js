// Sound, synthesised: no audio files, no network. A sawtooth hum follows
// the player's speed, a filtered noise burst is the tyres, and the countdown
// and the finish get their own beeps. Everything waits for a first gesture.
export function makeAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, dur, vol) {
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    /** Call from any user gesture; also (re)starts the engine hum. */
    unlock() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume();
    },
    /** Continuous engine note: speed 0..1 and throttle 0..1 shape it. */
    engine(speedRatio, throttle) {
      if (ctx === null || engine === null || muted) return;
      engine.frequency.setTargetAtTime(58 + speedRatio * 210 + throttle * 22, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.028 + throttle * 0.03 + speedRatio * 0.02, ctx.currentTime, 0.08);
    },
    /** Short tyre noise while drifting. */
    skid() {
      if (ctx === null || muted) return;
      const dur = 0.16;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const gain = ctx.createGain();
      gain.gain.value = 0.05;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    },
    countdownTick(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.12);
    },
    finish() {
      beep(523, 0, 0.22, 0.12);
      beep(659, 0.18, 0.22, 0.12);
      beep(784, 0.36, 0.4, 0.12);
    },
    toggleMute() {
      muted = !muted;
      if (engineGain !== null) engineGain.gain.value = 0;
      return muted;
    },
  };
}
