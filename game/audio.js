// audio.js — every sound is synthesized live with WebAudio: no audio files, no network.
// Kick thump, pass tap, whistle, goal cheer, crowd bed, and the full-time whistle.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    kick(power = 1) {
      tone(150, 0.12, 'sine', 0.5 * power, 55);
      noiseBurst(0.06, 0.25 * power, 900);
    },
    pass() {
      tone(220, 0.07, 'triangle', 0.22, 140);
    },
    tackle() {
      noiseBurst(0.09, 0.3, 500);
    },
    whistle(times = 1) {
      for (let i = 0; i < times; i++) {
        setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 340);
        setTimeout(() => tone(2480, 0.28, 'square', 0.1), i * 340 + 40);
      }
    },
    goalCheer() {
      // A rising crowd roar: filtered noise swell + a little air-horn chord.
      noiseBurst(1.8, 0.5, 700, 1600);
      noiseBurst(1.4, 0.35, 1200, 2200);
      tone(392, 0.7, 'sawtooth', 0.06);
      tone(494, 0.7, 'sawtooth', 0.06);
      tone(587, 0.7, 'sawtooth', 0.05);
    },
    startCrowdBed() {
      if (!ensure() || crowdNodes) return;
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.035;
      src.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      src.start();
      crowdNodes = { src, filter };
    },
    setCrowdExcitement(level) {
      if (crowdGain && ctx) {
        crowdGain.gain.setTargetAtTime(0.03 + level * 0.1, ctx.currentTime, 0.4);
        if (crowdNodes) crowdNodes.filter.frequency.setTargetAtTime(420 + level * 900, ctx.currentTime, 0.4);
      }
    },
  };
}
