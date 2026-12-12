/* City Bloxx — Procedural Web Audio Synthesizer (Cheerful Jazzy City BGM + Tactile SFX, iOS Safari safe) */

(() => {
  const KEY_MUSIC = 'city_bloxx_music_v1';
  const KEY_SFX = 'city_bloxx_sfx_v1';

  let ctx = null;
  let masterMusic = null;
  let masterSfx = null;
  let noiseBuf = null;
  let bgmTimer = null;
  let stepIdx = 0;
  let musicActive = false;

  let musicOn = localStorage.getItem(KEY_MUSIC) !== '0';
  let sfxOn = localStorage.getItem(KEY_SFX) !== '0';

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      masterMusic = ctx.createGain();
      masterMusic.gain.value = musicOn ? 0.22 : 0;
      masterMusic.connect(ctx.destination);

      masterSfx = ctx.createGain();
      masterSfx.gain.value = sfxOn ? 0.52 : 0;
      masterSfx.connect(ctx.destination);

      const len = Math.floor(ctx.sampleRate * 0.4);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    const c = ensureCtx();
    if (!c) return;
    try {
      const b = c.createBuffer(1, 1, 22050);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
    } catch (_) {}
    if (musicOn && musicActive && !bgmTimer) startMusic();
  }

  function midi(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Cheerful upbeat city-sim swing-marimba loop (C major / Am7 / Fmaj7 / G7)
  const MELODY = [
    72, 0, 76, 79, 76, 0, 72, 0,
    74, 0, 77, 81, 79, 0, 76, 0,
    72, 0, 76, 79, 84, 0, 79, 76,
    74, 72, 71, 74, 72, 0, 0, 0
  ];
  const BASS = [
    48, 0, 52, 0, 55, 0, 52, 0,
    45, 0, 48, 0, 52, 0, 48, 0,
    41, 0, 45, 0, 48, 0, 45, 0,
    43, 0, 47, 0, 50, 0, 47, 0
  ];

  function tickBgm() {
    if (!musicOn || !musicActive || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime + 0.02;
    const i = stepIdx % MELODY.length;

    const m = MELODY[i];
    if (m > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midi(m), now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(masterMusic);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    const b = BASS[i];
    if (b > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midi(b), now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(masterMusic);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    if (i % 4 === 2 && noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.04, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(hp);
      hp.connect(g);
      g.connect(masterMusic);
      src.start(now);
      src.stop(now + 0.055);
    }

    stepIdx++;
  }

  function startMusic() {
    stopMusic();
    if (!musicOn || !musicActive) return;
    ensureCtx();
    bgmTimer = setInterval(tickBgm, 225);
  }

  function stopMusic() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function setPlaying(active) {
    musicActive = active;
    if (active && musicOn) startMusic();
    else stopMusic();
  }

  function toggleMusic() {
    musicOn = !musicOn;
    localStorage.setItem(KEY_MUSIC, musicOn ? '1' : '0');
    const c = ensureCtx();
    if (c && masterMusic) {
      masterMusic.gain.setTargetAtTime(musicOn ? 0.22 : 0, c.currentTime, 0.04);
    }
    if (musicOn && musicActive) startMusic();
    else stopMusic();
    return musicOn;
  }

  function toggleSfx() {
    sfxOn = !sfxOn;
    localStorage.setItem(KEY_SFX, sfxOn ? '1' : '0');
    const c = ensureCtx();
    if (c && masterSfx) {
      masterSfx.gain.setTargetAtTime(sfxOn ? 0.52 : 0, c.currentTime, 0.04);
    }
    return sfxOn;
  }

  // ---- SFX ----
  function playRelease() {
    if (!sfxOn) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.08);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(masterSfx);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  const PERFECT_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 24];
  function playLand(isPerfect, combo) {
    if (!sfxOn) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;

    // Solid concrete thud
    const sub = c.createOscillator();
    const sg = c.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(46, now + 0.14);
    sg.gain.setValueAtTime(0.45, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    sub.connect(sg);
    sg.connect(masterSfx);
    sub.start(now);
    sub.stop(now + 0.17);

    if (isPerfect) {
      const idx = Math.min(PERFECT_SCALE.length - 1, Math.max(0, combo - 1));
      const root = 67 + PERFECT_SCALE[idx];
      [root, root + 4, root + 7].forEach((m, k) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midi(m), now + k * 0.028);
        g.gain.setValueAtTime(0.001, now + k * 0.028);
        g.gain.linearRampToValueAtTime(0.24, now + k * 0.028 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + k * 0.028 + 0.3);
        osc.connect(g);
        g.connect(masterSfx);
        osc.start(now + k * 0.028);
        osc.stop(now + k * 0.028 + 0.32);
      });
    }
  }

  function playMiss() {
    if (!sfxOn) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.32);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(lp);
    lp.connect(g);
    g.connect(masterSfx);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  function playRoofWin() {
    if (!sfxOn) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const notes = [60, 64, 67, 72, 76, 79, 84];
    notes.forEach((m, i) => {
      const t = now + i * 0.06;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midi(m), t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(masterSfx);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  function playDemolish() {
    if (!sfxOn) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, now);
    lp.frequency.exponentialRampToValueAtTime(200, now + 0.25);
    const g = c.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(lp);
    lp.connect(g);
    g.connect(masterSfx);
    src.start(now);
    src.stop(now + 0.3);
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });

  window.CityAudio = {
    unlock,
    setPlaying,
    toggleMusic,
    toggleSfx,
    isMusicOn: () => musicOn,
    isSfxOn: () => sfxOn,
    playRelease,
    playLand,
    playMiss,
    playRoofWin,
    playDemolish
  };
})();
