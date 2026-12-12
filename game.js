/* City Bloxx — Swinging Crane Skyscraper Builder + 5x5 City Map Mode */

(() => {
  'use strict';

  // ---- Storage Keys ----
  const KEY_BEST = 'city_bloxx_best_v1';       // Synced with Game Center (max of Quick Best & City Total Pop)
  const KEY_QUICK_BEST = 'city_bloxx_quick_best_v1';
  const KEY_CITY_MAP = 'city_bloxx_map_v1';

  // ---- Building Tiers ----
  const TIERS = {
    blue: {
      id: 'blue', name: '住宅大樓', emoji: '🟦', floors: 10, basePop: 9,
      wallA: '#3b82f6', wallB: '#1d4ed8', trim: '#93c5fd', dark: '#1e3a8a',
      winOff: '#1e3a8a', winOn: '#fef08a', roof: '#1e40af',
      reqText: '任意空地皆可蓋'
    },
    red: {
      id: 'red', name: '商辦大樓', emoji: '🟥', floors: 15, basePop: 15,
      wallA: '#f43f5e', wallB: '#be123c', trim: '#fda4af', dark: '#881337',
      winOff: '#4c0519', winOn: '#fde047', roof: '#9f1239',
      reqText: '須鄰近 🟦'
    },
    green: {
      id: 'green', name: '景觀豪宅', emoji: '🟩', floors: 20, basePop: 24,
      wallA: '#10b981', wallB: '#047857', trim: '#6ee7b7', dark: '#064e3b',
      winOff: '#022c22', winOn: '#fef9c3', roof: '#065f46',
      reqText: '須鄰近 🟦+🟥'
    },
    gold: {
      id: 'gold', name: '金色地標', emoji: '🟨', floors: 25, basePop: 38,
      wallA: '#facc15', wallB: '#d97706', trim: '#fef08a', dark: '#78350f',
      winOff: '#451a03', winOn: '#ffffff', roof: '#b45309',
      reqText: '須鄰近 🟦+🟥+🟩'
    }
  };
  const TIER_ORDER = ['blue', 'red', 'green', 'gold'];

  // ---- Logical World Coordinates (uniform 1:1 scaling on both iPhone & Desktop) ----
  let viewW = 420;
  let viewH = 740;
  const BLOCK_W = 108;
  const BLOCK_H = 62;
  const GROUND_Y = 0;         // World Y = 0 is ground plaza surface, +Y goes UP!
  const PERFECT_TOL = 10.5;
  const MAX_OVERHANG = BLOCK_W * 0.62;
  const GRAVITY = 2150;

  // ---- DOM Elements ----
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const hudEl = document.getElementById('hud');
  const btnExitBuild = document.getElementById('btnExitBuild');
  const floorValEl = document.getElementById('floorVal');
  const popValEl = document.getElementById('popVal');
  const heartsEl = document.getElementById('heartsEl');
  const targetBarWrap = document.getElementById('targetBarWrap');
  const targetTagEl = document.getElementById('targetTag');
  const targetFillEl = document.getElementById('targetFill');
  const targetTextEl = document.getElementById('targetText');
  const comboToastEl = document.getElementById('comboToast');
  const tapHintEl = document.getElementById('tapHint');

  const menuOverlay = document.getElementById('menuOverlay');
  const menuQuickBestEl = document.getElementById('menuQuickBest');
  const menuCityPopEl = document.getElementById('menuCityPop');
  const btnQuickMode = document.getElementById('btnQuickMode');
  const btnCityMode = document.getElementById('btnCityMode');

  const cityOverlay = document.getElementById('cityOverlay');
  const btnCityBack = document.getElementById('btnCityBack');
  const cityTotalPopEl = document.getElementById('cityTotalPop');
  const cityCountEl = document.getElementById('cityCount');
  const cityGridEl = document.getElementById('cityGrid');
  const drawerPromptEl = document.getElementById('drawerPrompt');
  const drawerBuildOptsEl = document.getElementById('drawerBuildOpts');
  const drawerInspectEl = document.getElementById('drawerInspect');
  const inspectInfoEl = document.getElementById('inspectInfo');
  const btnRebuildPlot = document.getElementById('btnRebuildPlot');
  const btnCloseInspect = document.getElementById('btnCloseInspect');

  const resultOverlay = document.getElementById('resultOverlay');
  const resBadgeEl = document.getElementById('resBadge');
  const resTitleEl = document.getElementById('resTitle');
  const resDescEl = document.getElementById('resDesc');
  const resFloorsEl = document.getElementById('resFloors');
  const resPopEl = document.getElementById('resPop');
  const resComboEl = document.getElementById('resCombo');
  const btnResPrimary = document.getElementById('btnResPrimary');
  const btnResSecondary = document.getElementById('btnResSecondary');

  const musicBtns = [
    document.getElementById('btnMusic'),
    document.getElementById('btnMusicMenu'),
    document.getElementById('btnMusicCity')
  ];
  const sfxBtns = [
    document.getElementById('btnSfx'),
    document.getElementById('btnSfxMenu'),
    document.getElementById('btnSfxCity')
  ];

  // ---- Persistent Progress ----
  let quickBestPop = Math.max(0, Number(localStorage.getItem(KEY_QUICK_BEST) || 0));
  let cityMap = loadCityMap();
  let selectedCellIdx = -1;

  function loadCityMap() {
    try {
      const raw = localStorage.getItem(KEY_CITY_MAP);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 25) return parsed;
      }
    } catch (_) {}
    return new Array(25).fill(null);
  }

  function calcCityTotalPop() {
    let sum = 0;
    for (let i = 0; i < 25; i++) {
      if (cityMap[i] && cityMap[i].pop) sum += cityMap[i].pop;
    }
    return sum;
  }

  function saveProgress() {
    try {
      localStorage.setItem(KEY_QUICK_BEST, String(quickBestPop));
      localStorage.setItem(KEY_CITY_MAP, JSON.stringify(cityMap));
      const bestForHub = Math.max(quickBestPop, calcCityTotalPop());
      localStorage.setItem(KEY_BEST, String(bestForHub));
    } catch (_) {}
  }

  // ---- Screen & Gameplay State ----
  // screen: 'menu' | 'city' | 'playing' | 'result'
  let screen = 'menu';
  // buildMode: 'quick' | 'city'
  let buildMode = 'quick';
  let activeTierKey = 'blue';
  let activeCityPlot = -1;
  let targetFloors = 0; // 0 = endless (quick mode)

  let blocks = [];       // Stacked blocks: { floor, offsetX, tierKey, litMask, squash, isRoof, perfect }
  let fallingBlock = null; // Active falling block: { x, y, vx, vy, angle, tierKey, isRoof }
  let tumbledBlocks = [];  // Missed blocks tumbling down
  let parachutes = [];     // Tiny cute citizens floating down into windows
  let particles = [];      // Sparkles, dust, confetti
  let popups = [];         // Floating +pop texts

  let cranePhase = 0;
  let craneSpeed = 1.95;
  let craneAmp = 0.56;
  let craneReady = true;
  let craneCooldown = 0;

  let swayPhase = 0;
  let swayAmp = 0;
  let targetSwayAmp = 0;

  let camY = 0;            // World Y of bottom of screen (0 at start, rises as tower grows)
  let targetCamY = 0;
  let shakeTime = 0;

  let lives = 3;
  let population = 0;
  let combo = 0;
  let maxCombo = 0;
  let hasTappedOnce = false;
  let pendingRoof = false;
  let finishTimer = 0;

  // Pre-generated background clouds & stars (normalized u in 0..1 across any viewport width)
  const CLOUDS = Array.from({ length: 12 }, (_, i) => ({
    u: (i * 0.19) % 1.2 - 0.1,
    y: 240 + i * 185 + (i % 3) * 40,
    w: 74 + (i % 4) * 24,
    speed: 0.014 + (i % 3) * 0.008
  }));
  const STARS = Array.from({ length: 75 }, (_, i) => ({
    u: ((i * 73 + 19) % 100) / 100,
    y: 1650 + ((i * 151) % 2400),
    r: 1 + (i % 3) * 0.7,
    twinkle: i * 0.9
  }));

  // ---- Audio UI Sync ----
  function syncAudioUi() {
    if (!window.CityAudio) return;
    const mOn = window.CityAudio.isMusicOn();
    const sOn = window.CityAudio.isSfxOn();
    musicBtns.forEach((b) => b && b.classList.toggle('muted', !mOn));
    sfxBtns.forEach((b) => b && b.classList.toggle('muted', !sOn));
  }

  musicBtns.forEach((b) => {
    if (!b) return;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!window.CityAudio) return;
      window.CityAudio.unlock();
      window.CityAudio.toggleMusic();
      syncAudioUi();
    });
  });

  sfxBtns.forEach((b) => {
    if (!b) return;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!window.CityAudio) return;
      window.CityAudio.unlock();
      window.CityAudio.toggleSfx();
      syncAudioUi();
    });
  });

  // ---- City Map Logic ----
  function getAdjacentTiers(idx) {
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const found = new Set();
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5) {
        const cell = cityMap[nr * 5 + nc];
        if (cell && cell.tier) found.add(cell.tier);
      }
    }
    return found;
  }

  function isTierUnlockedAt(idx, tierKey) {
    if (tierKey === 'blue') return true;
    const adj = getAdjacentTiers(idx);
    if (tierKey === 'red') return adj.has('blue');
    if (tierKey === 'green') return adj.has('blue') && adj.has('red');
    if (tierKey === 'gold') return adj.has('blue') && adj.has('red') && adj.has('green');
    return false;
  }

  function renderCityMap() {
    const totalPop = calcCityTotalPop();
    const builtCount = cityMap.filter(Boolean).length;
    cityTotalPopEl.textContent = totalPop.toLocaleString();
    cityCountEl.textContent = String(builtCount);

    cityGridEl.innerHTML = '';
    for (let i = 0; i < 25; i++) {
      const cell = cityMap[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'city-cell' + (cell ? ` tier-${cell.tier}` : ' empty') + (i === selectedCellIdx ? ' selected' : '');
      if (cell) {
        const t = TIERS[cell.tier] || TIERS.blue;
        btn.innerHTML = `<span class="cell-ico">${t.emoji}</span><span class="cell-pop">${cell.pop}</span>`;
      } else {
        btn.innerHTML = `<span class="cell-plus">+</span>`;
      }
      btn.addEventListener('click', () => {
        if (window.CityAudio) window.CityAudio.unlock();
        selectedCellIdx = i;
        renderCityMap();
      });
      cityGridEl.appendChild(btn);
    }

    // Drawer panel
    if (selectedCellIdx < 0) {
      drawerPromptEl.classList.remove('hidden');
      drawerBuildOptsEl.classList.add('hidden');
      drawerInspectEl.classList.add('hidden');
      return;
    }

    const cell = cityMap[selectedCellIdx];
    drawerPromptEl.classList.add('hidden');
    if (!cell) {
      drawerInspectEl.classList.add('hidden');
      drawerBuildOptsEl.classList.remove('hidden');
      drawerBuildOptsEl.innerHTML = '';
      for (const tk of TIER_ORDER) {
        const t = TIERS[tk];
        const unlocked = isTierUnlockedAt(selectedCellIdx, tk);
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = `tier-pick ${tk}` + (unlocked ? '' : ' locked');
        pick.innerHTML = `
          <strong>${t.emoji} ${t.name.slice(0, 2)}</strong>
          <span>${unlocked ? `${t.floors} 層` : t.reqText}</span>
        `;
        pick.addEventListener('click', () => {
          if (!unlocked) return;
          startBuild('city', tk, selectedCellIdx);
        });
        drawerBuildOptsEl.appendChild(pick);
      }
    } else {
      drawerBuildOptsEl.classList.add('hidden');
      drawerInspectEl.classList.remove('hidden');
      const t = TIERS[cell.tier] || TIERS.blue;
      inspectInfoEl.innerHTML = `<strong>${t.emoji} ${t.name}</strong>（${t.floors} 層）<br/>進駐人口：<strong style="color:#fde047">${cell.pop.toLocaleString()} 人</strong>`;
    }
  }

  btnRebuildPlot.addEventListener('click', () => {
    if (selectedCellIdx < 0 || !cityMap[selectedCellIdx]) return;
    cityMap[selectedCellIdx] = null;
    saveProgress();
    if (window.CityAudio) window.CityAudio.playDemolish();
    renderCityMap();
  });

  btnCloseInspect.addEventListener('click', () => {
    selectedCellIdx = -1;
    renderCityMap();
  });

  // ---- Navigation ----
  function showMenu() {
    screen = 'menu';
    if (window.CityAudio) window.CityAudio.setPlaying(false);
    menuQuickBestEl.textContent = `${quickBestPop.toLocaleString()} 人`;
    menuCityPopEl.textContent = `${calcCityTotalPop().toLocaleString()} 人`;
    hudEl.classList.add('hidden');
    targetBarWrap.classList.add('hidden');
    tapHintEl.classList.add('hidden');
    cityOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    menuOverlay.classList.remove('hidden');
  }

  function showCityMap() {
    screen = 'city';
    if (window.CityAudio) window.CityAudio.setPlaying(false);
    hudEl.classList.add('hidden');
    targetBarWrap.classList.add('hidden');
    tapHintEl.classList.add('hidden');
    menuOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    cityOverlay.classList.remove('hidden');
    renderCityMap();
  }

  btnQuickMode.addEventListener('click', () => {
    if (window.CityAudio) window.CityAudio.unlock();
    startBuild('quick', 'blue', -1);
  });

  btnCityMode.addEventListener('click', () => {
    if (window.CityAudio) window.CityAudio.unlock();
    selectedCellIdx = -1;
    showCityMap();
  });

  btnCityBack.addEventListener('click', showMenu);

  btnExitBuild.addEventListener('click', (e) => {
    e.stopPropagation();
    if (buildMode === 'city') showCityMap();
    else showMenu();
  });

  // ---- Start Building Session ----
  function startBuild(mode, tierKey, plotIdx) {
    buildMode = mode;
    activeTierKey = tierKey;
    activeCityPlot = plotIdx;
    targetFloors = mode === 'city' ? TIERS[tierKey].floors : 0;

    blocks = [];
    fallingBlock = null;
    tumbledBlocks = [];
    parachutes = [];
    particles = [];
    popups = [];

    cranePhase = 0;
    craneSpeed = mode === 'city' ? (1.85 + TIER_ORDER.indexOf(tierKey) * 0.22) : 1.9;
    craneAmp = 0.56;
    craneReady = true;
    craneCooldown = 0;

    swayPhase = 0;
    swayAmp = 0;
    targetSwayAmp = 0;

    camY = 0;
    targetCamY = 0;
    shakeTime = 0;

    lives = 3;
    population = 0;
    combo = 0;
    maxCombo = 0;
    pendingRoof = false;
    finishTimer = 0;

    screen = 'playing';
    menuOverlay.classList.add('hidden');
    cityOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    hudEl.classList.remove('hidden');

    if (mode === 'city') {
      const t = TIERS[tierKey];
      targetTagEl.textContent = `${t.emoji} ${t.name}`;
      targetBarWrap.classList.remove('hidden');
    } else {
      targetBarWrap.classList.add('hidden');
    }

    tapHintEl.classList.toggle('hidden', hasTappedOnce);
    updateBuildHud();
    if (window.CityAudio) window.CityAudio.setPlaying(true);
  }

  function updateBuildHud() {
    const builtFloors = blocks.filter((b) => !b.isRoof).length;
    floorValEl.textContent = String(builtFloors);
    popValEl.textContent = population.toLocaleString();
    heartsEl.textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, 3 - lives));

    if (buildMode === 'city' && targetFloors > 0) {
      const pct = Math.min(100, (builtFloors / targetFloors) * 100);
      targetFillEl.style.width = `${pct.toFixed(1)}%`;
      targetTextEl.textContent = `${builtFloors}/${targetFloors}`;
    }
  }

  function showToast(text, color) {
    comboToastEl.textContent = text;
    comboToastEl.style.color = color || '#fde047';
    comboToastEl.classList.remove('show');
    void comboToastEl.offsetWidth;
    comboToastEl.classList.add('show');
  }

  function openResult(won) {
    screen = 'result';
    if (window.CityAudio) window.CityAudio.setPlaying(false);
    tapHintEl.classList.add('hidden');

    const builtFloors = blocks.filter((b) => !b.isRoof).length;
    resFloorsEl.textContent = `${builtFloors} 層`;
    resPopEl.textContent = `${population.toLocaleString()} 人`;
    resComboEl.textContent = `×${maxCombo}`;

    if (buildMode === 'quick') {
      const isNewBest = population > quickBestPop;
      if (isNewBest) quickBestPop = population;
      saveProgress();

      resBadgeEl.textContent = isNewBest ? '🏆 NEW RECORD!' : 'QUICK BUILD OVER';
      resTitleEl.textContent = isNewBest ? '刷新摩天紀錄！' : '建造結束';
      resDescEl.textContent = `這棟摩天大樓共蓋了 ${builtFloors} 層，進駐 ${population.toLocaleString()} 位居民！`;
      btnResPrimary.textContent = '再蓋一棟';
      btnResSecondary.textContent = '返回主選單';
      btnResPrimary.onclick = () => startBuild('quick', 'blue', -1);
      btnResSecondary.onclick = showMenu;
    } else {
      const t = TIERS[activeTierKey];
      if (won) {
        cityMap[activeCityPlot] = { tier: activeTierKey, pop: population };
        saveProgress();
        resBadgeEl.textContent = `${t.emoji} ${t.name} 竣工`;
        resTitleEl.textContent = '🎉 完美落成！';
        resDescEl.textContent = `已正式進駐城市地圖，為你的城市新增 ${population.toLocaleString()} 位居民！`;
        btnResPrimary.textContent = '回到城市地圖 ›';
        btnResSecondary.textContent = '重蓋這塊地';
        btnResPrimary.onclick = showCityMap;
        btnResSecondary.onclick = () => {
          cityMap[activeCityPlot] = null;
          saveProgress();
          startBuild('city', activeTierKey, activeCityPlot);
        };
      } else {
        resBadgeEl.textContent = '施工失誤';
        resTitleEl.textContent = '大樓蓋歪啦！';
        resDescEl.textContent = `差 ${Math.max(1, targetFloors - builtFloors)} 層就能完成 ${t.name}，再試一次吧！`;
        btnResPrimary.textContent = '重新施工';
        btnResSecondary.textContent = '返回城市地圖';
        btnResPrimary.onclick = () => startBuild('city', activeTierKey, activeCityPlot);
        btnResSecondary.onclick = showCityMap;
      }
    }

    resultOverlay.classList.remove('hidden');
  }

  // ---- Crane Geometry Helper ----
  function getCraneState() {
    const anchorX = viewW * 0.5;
    const anchorY = camY + viewH - 106; // maps cleanly to screenY = 14px below top edge
    const ropeLen = Math.min(165, viewH * 0.23);
    const angle = craneAmp * Math.sin(cranePhase);
    const hookX = anchorX + Math.sin(angle) * ropeLen;
    const hookY = anchorY - Math.cos(angle) * ropeLen;
    const blockBottomY = hookY - BLOCK_H;
    return { anchorX, anchorY, ropeLen, angle, x: hookX, hookY, blockBottomY };
  }

  function getTowerSwayAt(floorIndex) {
    if (floorIndex <= 0) return 0;
    const factor = Math.min(1.6, floorIndex / 8);
    return Math.sin(swayPhase) * swayAmp * factor;
  }

  function getQuickTierForFloor(floorIdx) {
    if (floorIdx < 10) return 'blue';
    if (floorIdx < 20) return 'red';
    if (floorIdx < 32) return 'green';
    return 'gold';
  }

  // ---- Drop Action ----
  function dropCurrentBlock() {
    if (screen !== 'playing' || !craneReady || fallingBlock || finishTimer > 0) return;
    if (window.CityAudio) window.CityAudio.unlock();

    if (!hasTappedOnce) {
      hasTappedOnce = true;
      tapHintEl.classList.add('hidden');
    }

    const c = getCraneState();
    const nextFloorIdx = blocks.length;
    const tk = buildMode === 'city' ? activeTierKey : getQuickTierForFloor(nextFloorIdx);

    fallingBlock = {
      x: c.x,
      y: c.blockBottomY,
      vx: Math.cos(cranePhase) * craneAmp * craneSpeed * 26, // gentle realistic carry
      vy: -60,
      angle: c.angle * 0.45,
      tierKey: tk,
      isRoof: pendingRoof
    };
    craneReady = false;
    if (window.CityAudio) window.CityAudio.playRelease();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (screen !== 'playing') return;
    e.preventDefault();
    dropCurrentBlock();
  });

  document.addEventListener('touchmove', (e) => {
    if (e.target === canvas) e.preventDefault();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (screen === 'playing' && (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      dropCurrentBlock();
    }
  });

  // ---- Particle & Effect Spawners ----
  function spawnLandingFX(worldX, worldY, isPerfect, tierKey) {
    const t = TIERS[tierKey] || TIERS.blue;
    const count = isPerfect ? 22 : 10;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isPerfect ? 90 : 45) + Math.random() * 140;
      particles.push({
        x: worldX + (Math.random() - 0.5) * BLOCK_W,
        y: worldY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6 + 65,
        size: isPerfect ? (3.5 + Math.random() * 4) : (2.5 + Math.random() * 3),
        color: isPerfect ? (i % 2 === 0 ? '#fde047' : '#ffffff') : t.trim,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.85
      });
    }
  }

  function spawnParachutes(targetX, targetY, count) {
    const colors = ['#f43f5e', '#38bdf8', '#fde047', '#4ade80', '#c084fc'];
    for (let i = 0; i < count; i++) {
      parachutes.push({
        x: targetX + (Math.random() - 0.5) * 140,
        y: targetY + 110 + Math.random() * 75,
        targetX: targetX + (Math.random() - 0.5) * (BLOCK_W * 0.55),
        targetY: targetY + BLOCK_H * 0.45,
        sway: Math.random() * Math.PI * 2,
        color: colors[i % colors.length],
        life: 1.5
      });
    }
  }

  function spawnPopup(worldX, worldY, text, color) {
    popups.push({ x: worldX, y: worldY, text, color, life: 1.0, maxLife: 1.0 });
  }

  function spawnFireworks(worldX, worldY) {
    const cols = ['#fde047', '#fb7185', '#38bdf8', '#4ade80', '#ffffff'];
    for (let i = 0; i < 48; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 240;
      particles.push({
        x: worldX + (Math.random() - 0.5) * 90,
        y: worldY + Math.random() * 40,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + 110,
        size: 3 + Math.random() * 4.5,
        color: cols[i % cols.length],
        life: 1.1 + Math.random() * 0.5,
        maxLife: 1.6
      });
    }
  }

  // ---- Update Simulation ----
  function update(dt) {
    // Animate clouds
    for (let i = 0; i < CLOUDS.length; i++) {
      CLOUDS[i].u += CLOUDS[i].speed * dt;
      if (CLOUDS[i].u > 1.15) CLOUDS[i].u = -0.15;
    }

    if (screen !== 'playing') {
      // Gentle showcase swing on menu
      cranePhase += 1.3 * dt;
      return;
    }

    // Crane pendulum swing
    const builtCount = blocks.filter((b) => !b.isRoof).length;
    const speedBoost = Math.min(1.45, builtCount * 0.032);
    cranePhase += (craneSpeed + speedBoost) * dt;
    craneAmp = Math.min(0.76, 0.54 + builtCount * 0.008);

    // Building sway physics
    swayPhase += (1.7 + Math.min(1.1, swayAmp * 0.03)) * dt;
    swayAmp += (targetSwayAmp - swayAmp) * Math.min(1, dt * 3.5);

    // Recover block squash animations
    for (let i = 0; i < blocks.length; i++) {
      if (blocks[i].squash > 0) {
        blocks[i].squash = Math.max(0, blocks[i].squash - dt * 5.2);
      }
    }

    // Cooldown before next crane block spawns
    if (!craneReady && !fallingBlock && finishTimer <= 0) {
      craneCooldown -= dt;
      if (craneCooldown <= 0) {
        craneReady = true;
      }
    }

    // Celebration timer after City Building rooftop lands
    if (finishTimer > 0) {
      finishTimer -= dt;
      if (finishTimer <= 0) {
        openResult(true);
        return;
      }
    }

    // Falling block physics & landing check
    if (fallingBlock) {
      const fb = fallingBlock;
      fb.vy -= GRAVITY * dt;
      fb.x += fb.vx * dt;
      fb.vx *= Math.pow(0.2, dt); // damp horizontal drift smoothly
      fb.y += fb.vy * dt;
      fb.angle *= Math.pow(0.05, dt);

      const floorIdx = blocks.length;
      const landingY = GROUND_Y + floorIdx * BLOCK_H;

      if (fb.y <= landingY) {
        const centerX = viewW * 0.5;
        const baseCenterX = floorIdx === 0
          ? centerX
          : centerX + blocks[floorIdx - 1].offsetX + getTowerSwayAt(floorIdx - 1);

        const dx = fb.x - baseCenterX;
        const absDx = Math.abs(dx);

        // First block on ground plaza is slightly more forgiving; rooftop snaps generously!
        const allowed = floorIdx === 0 ? BLOCK_W * 0.95 : (fb.isRoof ? BLOCK_W * 0.78 : MAX_OVERHANG);

        if (absDx <= allowed) {
          // Landed!
          const isPerfect = floorIdx > 0 && absDx <= PERFECT_TOL;
          const snappedOffset = floorIdx === 0
            ? Math.max(-46, Math.min(46, dx))
            : (isPerfect ? blocks[floorIdx - 1].offsetX : blocks[floorIdx - 1].offsetX + dx);

          const tierInfo = TIERS[fb.tierKey] || TIERS.blue;

          blocks.push({
            floor: floorIdx,
            offsetX: snappedOffset,
            tierKey: fb.tierKey,
            litMask: isPerfect ? 7 : (1 + Math.floor(Math.random() * 6)),
            squash: 1.0,
            isRoof: fb.isRoof,
            perfect: isPerfect
          });

          const landWorldX = centerX + snappedOffset + getTowerSwayAt(floorIdx);

          if (fb.isRoof) {
            // City Building Complete!
            const roofBonus = tierInfo.basePop * 3 + (isPerfect ? 80 : 0);
            population += roofBonus;
            spawnFireworks(landWorldX, landingY + BLOCK_H);
            spawnParachutes(landWorldX, landingY + BLOCK_H, 6);
            spawnPopup(landWorldX, landingY + BLOCK_H + 18, `🏆 完工 +${roofBonus}人`, '#fde047');
            showToast('🎉 大樓落成！', '#fde047');
            if (window.CityAudio) window.CityAudio.playRoofWin();
            finishTimer = 1.25;
          } else {
            if (isPerfect) {
              combo++;
              if (combo > maxCombo) maxCombo = combo;
              // Stabilize swaying tower on PERFECT!
              targetSwayAmp *= 0.55;
            } else {
              combo = 0;
              // Off-center adds sway tension
              const swayAdd = (absDx / BLOCK_W) * 14;
              targetSwayAmp = Math.min(34, targetSwayAmp + swayAdd);
            }

            const popGain = Math.round(tierInfo.basePop * (isPerfect ? (1.5 + Math.min(2.0, combo * 0.35)) : (0.75 + 0.25 * (1 - absDx / allowed))));
            population += popGain;

            spawnLandingFX(landWorldX, landingY, isPerfect, fb.tierKey);
            spawnParachutes(landWorldX, landingY, isPerfect ? Math.min(5, 2 + combo) : 1);
            spawnPopup(
              landWorldX,
              landingY + BLOCK_H + 10,
              isPerfect ? `✨ +${popGain}人` : `+${popGain}人`,
              isPerfect ? '#fde047' : '#ffffff'
            );

            if (isPerfect) {
              showToast(combo >= 2 ? `✨ PERFECT ×${combo}!` : '✨ PERFECT!', '#fde047');
            }

            if (window.CityAudio) window.CityAudio.playLand(isPerfect, combo);

            // Check if City Mode reached target floor -> queue Rooftop Crown next!
            const newBuiltCount = blocks.filter((b) => !b.isRoof).length;
            if (buildMode === 'city' && newBuiltCount >= targetFloors) {
              pendingRoof = true;
              showToast('🏛️ 放上屋頂完工！', '#7dd3fc');
            }
          }

          fallingBlock = null;
          craneCooldown = 0.24;

          // Smooth camera rise so top 3.5 floors stay comfortably below crane
          const desiredBottom = Math.max(0, (blocks.length - 3) * BLOCK_H);
          targetCamY = desiredBottom;
          updateBuildHud();
        } else {
          // MISSED / TIPPED OFF!
          tumbledBlocks.push({
            x: fb.x,
            y: fb.y,
            vx: dx >= 0 ? (95 + Math.random() * 45) : -(95 + Math.random() * 45),
            vy: 140,
            angle: fb.angle,
            vAngle: dx >= 0 ? 4.8 : -4.8,
            tierKey: fb.tierKey,
            isRoof: fb.isRoof,
            life: 1.4
          });
          fallingBlock = null;
          combo = 0;
          lives--;
          shakeTime = 0.24;
          updateBuildHud();
          if (window.CityAudio) window.CityAudio.playMiss();

          if (lives <= 0) {
            setTimeout(() => {
              if (screen === 'playing') openResult(false);
            }, 620);
          } else {
            showToast('歪掉了！-1 ❤️', '#fb7185');
            craneCooldown = 0.42;
          }
        }
      }
    }

    // Smooth camera
    camY += (targetCamY - camY) * Math.min(1, dt * 6.5);

    // Update tumbled blocks
    for (let i = tumbledBlocks.length - 1; i >= 0; i--) {
      const tb = tumbledBlocks[i];
      tb.life -= dt;
      if (tb.life <= 0) { tumbledBlocks.splice(i, 1); continue; }
      tb.vy -= GRAVITY * 0.85 * dt;
      tb.x += tb.vx * dt;
      tb.y += tb.vy * dt;
      tb.angle += tb.vAngle * dt;
    }

    // Update parachuting citizens
    for (let i = parachutes.length - 1; i >= 0; i--) {
      const p = parachutes[i];
      p.life -= dt;
      p.sway += dt * 4.5;
      p.x += (p.targetX - p.x) * Math.min(1, dt * 1.8) + Math.sin(p.sway) * 18 * dt;
      p.y -= 78 * dt;
      if (p.y <= p.targetY || p.life <= 0) {
        parachutes.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.vy -= 420 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    // Update floating score popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.life -= dt;
      if (pp.life <= 0) { popups.splice(i, 1); continue; }
      pp.y += 42 * dt;
    }

    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  }

  // ---- Color Lerp Helpers ----
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpRgb(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgb(${r},${g},${b})`;
  }

  // Convert world Y (0 at ground, +up) to screen Y (viewH at bottom, 0 at top)
  function toScreenY(worldY) {
    return viewH - 92 - (worldY - camY);
  }

  // ---- Render Helpers ----
  function drawSky(timeSec) {
    const alt = Math.max(0, camY / (BLOCK_H * 34)); // 0 (ground) -> 1 (deep space)

    let topCol, botCol;
    if (alt < 0.35) {
      const t = alt / 0.35;
      topCol = lerpRgb([24, 144, 232], [14, 102, 204], t);
      botCol = lerpRgb([186, 230, 253], [125, 211, 252], t);
    } else if (alt < 0.72) {
      const t = (alt - 0.35) / 0.37;
      topCol = lerpRgb([14, 102, 204], [49, 46, 129], t);
      botCol = lerpRgb([125, 211, 252], [249, 115, 22], t);
    } else {
      const t = Math.min(1, (alt - 0.72) / 0.35);
      topCol = lerpRgb([49, 46, 129], [6, 11, 36], t);
      botCol = lerpRgb([249, 115, 22], [23, 22, 68], t);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Stars & Crescent Moon in upper stratosphere / space
    if (camY > 900) {
      const starAlpha = Math.min(1, (camY - 900) / 700);
      for (let i = 0; i < STARS.length; i++) {
        const st = STARS[i];
        const sy = viewH - (st.y - camY * 0.75);
        if (sy < -10 || sy > viewH + 10) continue;
        const tw = 0.45 + 0.55 * Math.sin(timeSec * 3.2 + st.twinkle);
        ctx.fillStyle = `rgba(255,255,255,${(starAlpha * tw).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(st.u * viewW, sy, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crescent moon
      const moonY = viewH - (2100 - camY * 0.55);
      if (moonY > -60 && moonY < viewH + 60) {
        const moonX = viewW * 0.5 + 125;
        ctx.save();
        ctx.globalAlpha = starAlpha * 0.9;
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = topCol;
        ctx.beginPath();
        ctx.arc(moonX + 11, moonY - 6, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Fluffy clouds (fade out in deep space)
    if (camY < 2000) {
      const cloudAlpha = Math.max(0, 1 - Math.max(0, camY - 1200) / 800) * 0.72;
      ctx.fillStyle = `rgba(255,255,255,${cloudAlpha.toFixed(2)})`;
      for (let i = 0; i < CLOUDS.length; i++) {
        const cl = CLOUDS[i];
        const cx = cl.u * viewW;
        const sy = toScreenY(cl.y - camY * 0.35);
        if (sy < -60 || sy > viewH + 60) continue;
        ctx.beginPath();
        ctx.ellipse(cx, sy, cl.w * 0.5, cl.w * 0.21, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - cl.w * 0.22, sy - 6, cl.w * 0.28, cl.w * 0.18, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + cl.w * 0.2, sy - 8, cl.w * 0.26, cl.w * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ground skyline & plaza
    const groundSy = toScreenY(GROUND_Y);
    if (groundSy < viewH + 140) {
      const cx = viewW * 0.5;
      // Distant silhouette buildings flanking the center plaza
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      const bgBldgs = [
        [-280, 140, 56], [-210, 115, 48], [-156, 85, 44], [-108, 145, 50],
        [68, 130, 50], [122, 95, 46], [172, 150, 56], [234, 110, 50]
      ];
      for (const [dx, bh, bw] of bgBldgs) {
        ctx.fillRect(cx + dx, groundSy - bh, bw, bh + 140);
      }

      // Lush green park grass
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, groundSy, viewW, viewH - groundSy + 140);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, groundSy, viewW, 12);

      // Cute trees on left & right of plaza
      [-168, -124, 126, 170].forEach((dx, idx) => {
        const tx = cx + dx;
        const r = idx % 2 === 0 ? 18 : 14;
        ctx.fillStyle = '#78350f';
        ctx.fillRect(tx - 3, groundSy - 16, 6, 18);
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(tx, groundSy - 20, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Foundation concrete pad right under center
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx - BLOCK_W * 0.66, groundSy - 4, BLOCK_W * 1.32, 14);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(cx - BLOCK_W * 0.7, groundSy + 10, BLOCK_W * 1.4, 8);
    }
  }

  function drawBlockGraphic(cx, bottomSy, angle, tierKey, litMask, squash, isRoof) {
    const t = TIERS[tierKey] || TIERS.blue;
    const sx = 1 + squash * 0.1;
    const sy = 1 - squash * 0.12;

    ctx.save();
    ctx.translate(cx, bottomSy);
    ctx.rotate(angle);
    ctx.scale(sx, sy);

    if (isRoof) {
      // Ornate Rooftop Crown!
      const rw = BLOCK_W + 10;
      ctx.fillStyle = t.roof;
      ctx.fillRect(-rw * 0.5, -18, rw, 18);
      ctx.fillStyle = t.trim;
      ctx.fillRect(-rw * 0.5, -22, rw, 5);

      // Penthouse / spire
      ctx.fillStyle = t.wallA;
      ctx.fillRect(-BLOCK_W * 0.34, -46, BLOCK_W * 0.68, 24);
      ctx.fillStyle = t.winOn;
      ctx.fillRect(-BLOCK_W * 0.22, -39, BLOCK_W * 0.44, 11);

      // Antenna / Golden Spire
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -46);
      ctx.lineTo(0, -72);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, -74, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Main facade gradient
    const g = ctx.createLinearGradient(-BLOCK_W * 0.5, 0, BLOCK_W * 0.5, 0);
    g.addColorStop(0, t.wallA);
    g.addColorStop(0.75, t.wallA);
    g.addColorStop(1, t.wallB);

    ctx.fillStyle = g;
    ctx.fillRect(-BLOCK_W * 0.5, -BLOCK_H, BLOCK_W, BLOCK_H);

    // Architectural top cornice & bottom base shadow
    ctx.fillStyle = t.trim;
    ctx.fillRect(-BLOCK_W * 0.5 - 2, -BLOCK_H, BLOCK_W + 4, 6);
    ctx.fillStyle = t.dark;
    ctx.fillRect(-BLOCK_W * 0.5, -5, BLOCK_W, 5);

    // Crisp outline
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 2;
    ctx.strokeRect(-BLOCK_W * 0.5, -BLOCK_H, BLOCK_W, BLOCK_H);

    // 3 Glowing Apartment/Office Windows
    const winW = 20, winH = 26, gap = 11;
    const startX = -(winW * 3 + gap * 2) * 0.5;
    for (let i = 0; i < 3; i++) {
      const wx = startX + i * (winW + gap);
      const wy = -BLOCK_H + 17;
      const isLit = ((litMask >> i) & 1) === 1;
      ctx.fillStyle = isLit ? t.winOn : t.winOff;
      ctx.fillRect(wx, wy, winW, winH);
      // Window pane divider & sill
      ctx.strokeStyle = t.dark;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wx, wy, winW, winH);
      ctx.fillStyle = t.trim;
      ctx.fillRect(wx - 2, wy + winH, winW + 4, 3);
    }

    ctx.restore();
  }

  function drawCrane() {
    const c = getCraneState();
    const anchorSy = toScreenY(c.anchorY);
    const hookSy = toScreenY(c.hookY);
    const bottomSy = toScreenY(c.blockBottomY);

    // Top crane steel beam
    const beamH = Math.max(12, anchorSy);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, viewW, beamH);
    ctx.fillStyle = '#1e293b';
    for (let x = -20; x < viewW + 20; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 12, 0);
      ctx.lineTo(x + 2, beamH);
      ctx.lineTo(x - 10, beamH);
      ctx.closePath();
      ctx.fill();
    }

    // Swinging Cable
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(c.anchorX, anchorSy);
    ctx.lineTo(c.x, hookSy);
    ctx.stroke();

    // Steel Hook Clamp
    ctx.save();
    ctx.translate(c.x, hookSy);
    ctx.rotate(c.angle);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.fillRect(-16, -8, 32, 12);
    ctx.strokeRect(-16, -8, 32, 12);
    ctx.restore();

    // Suspended next block
    if (craneReady && finishTimer <= 0 && lives > 0) {
      const nextFloorIdx = blocks.length;
      const tk = buildMode === 'city' ? activeTierKey : getQuickTierForFloor(nextFloorIdx);
      drawBlockGraphic(c.x, bottomSy, c.angle * 0.45, tk, 7, 0, pendingRoof);
    }
  }

  function drawParachutes() {
    for (let i = 0; i < parachutes.length; i++) {
      const p = parachutes[i];
      const sy = toScreenY(p.y);
      ctx.save();
      ctx.translate(p.x, sy);
      // Canopy
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, -10, 9, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Strings
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-8, -10); ctx.lineTo(0, 2);
      ctx.moveTo(8, -10);  ctx.lineTo(0, 2);
      ctx.stroke();
      // Tiny happy citizen dot
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function render(timeSec) {
    ctx.save();

    // Optional impact screen shake
    if (shakeTime > 0) {
      const mag = (shakeTime / 0.24) * 6;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    drawSky(timeSec);

    // Draw stacked tower blocks (only visible range)
    const centerX = viewW * 0.5;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const worldY = GROUND_Y + b.floor * BLOCK_H;
      const bottomSy = toScreenY(worldY);
      if (bottomSy < -BLOCK_H * 2 || bottomSy > viewH + BLOCK_H * 2) continue;

      const swayX = getTowerSwayAt(b.floor);
      const swayTilt = b.floor > 0 ? (swayX / 480) : 0;
      const cx = centerX + b.offsetX + swayX;
      drawBlockGraphic(cx, bottomSy, swayTilt, b.tierKey, b.litMask, b.squash, b.isRoof);
    }

    // Draw falling block
    if (fallingBlock) {
      const fb = fallingBlock;
      drawBlockGraphic(fb.x, toScreenY(fb.y), fb.angle, fb.tierKey, 7, 0, fb.isRoof);
    }

    // Draw tumbled missed blocks
    for (let i = 0; i < tumbledBlocks.length; i++) {
      const tb = tumbledBlocks[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, tb.life));
      drawBlockGraphic(tb.x, toScreenY(tb.y), tb.angle, tb.tierKey, 0, 0, tb.isRoof);
      ctx.restore();
    }

    // Draw crane
    if (screen === 'playing' || screen === 'menu') {
      drawCrane();
    }

    // Draw parachuting citizens
    drawParachutes();

    // Draw particles
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const sy = toScreenY(pt.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, sy - pt.size * 0.5, pt.size, pt.size);
      ctx.restore();
    }

    // Draw floating +pop labels
    ctx.textAlign = 'center';
    ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "PingFang TC", sans-serif';
    for (let i = 0; i < popups.length; i++) {
      const pp = popups[i];
      const sy = toScreenY(pp.y);
      ctx.save();
      ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(pp.text, pp.x + 1, sy + 2);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, sy);
      ctx.restore();
    }

    ctx.restore();
  }

  // ---- Responsive Canvas Resize (1:1 Uniform Scale on iPhone & Wide Desktop) ----
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));

    const scale = Math.min(w / 420, h / 680);
    viewW = w / scale;
    viewH = h / scale;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- Main Loop (safe dt init on frame 1) ----
  let lastTime = null;
  function loop(now) {
    requestAnimationFrame(loop);
    if (lastTime === null) {
      lastTime = now;
      return;
    }
    const dt = Math.max(0, Math.min(0.033, (now - lastTime) / 1000));
    lastTime = now;

    update(dt);
    render(now * 0.001);
  }

  // ---- Boot ----
  syncAudioUi();
  showMenu();
  requestAnimationFrame(loop);
})();
