(() => {
  const canvas = document.getElementById('party-canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const strobeEl = document.getElementById('strobe-flash');
  const birthdayWrap = document.getElementById('birthday-wrap');
  const audio = document.getElementById('bg-music');
  const autoplayBanner = document.getElementById('autoplay-banner');
  const btnMusic = document.getElementById('btn-music');
  const btnStrobe = document.getElementById('btn-strobe');
  const btnBoom = document.getElementById('btn-boom');
  const photoEls = Array.from(document.querySelectorAll('.fly-photo'));

  let W = window.innerWidth;
  let H = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // =====================================================
  // 1. AUDIO + WEB AUDIO API BEAT ANALYSER (AUTOPLAY)
  // =====================================================
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let audioReady = false;
  let musicPlaying = false;
  let userPaused = false;
  let strobeEnabled = true;

  function setupWebAudio() {
    if (audioReady) {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtx = new AudioContextClass();
      const source = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
      audioReady = true;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    } catch (e) {
      // Fallback gracefully: plain <audio> still plays while synthetic beat drives visuals
      audioReady = false;
    }
  }

  function updateMusicButton() {
    if (musicPlaying) {
      btnMusic.textContent = '🔊 Nhạc: BẬT';
      btnMusic.classList.add('active');
    } else {
      btnMusic.textContent = '🔇 Nhạc: TẮT';
      btnMusic.classList.remove('active');
    }
  }

  async function startMusic(fromUserGesture = false) {
    if (userPaused && !fromUserGesture) return;
    audio.volume = 1.0;
    audio.muted = false;
    try {
      if (fromUserGesture) {
        setupWebAudio();
      }
      await audio.play();
      musicPlaying = true;
      userPaused = false;
      autoplayBanner.classList.add('hidden');
      updateMusicButton();
      // Attach analyser once playing if not yet attached
      if (!audioReady && fromUserGesture) {
        setupWebAudio();
      }
    } catch (err) {
      // Browser blocked unmuted autoplay until user interacts
      musicPlaying = false;
      autoplayBanner.classList.remove('hidden');
      updateMusicButton();
    }
  }

  // Try autoplay immediately on load
  window.addEventListener('load', () => {
    startMusic(false);
  });
  startMusic(false);

  // Unlock music on the very first user interaction anywhere on the screen
  function handleFirstGesture() {
    if (!musicPlaying && !userPaused) {
      startMusic(true);
      spawnFirework(W * 0.5, H * 0.5, 48);
    } else if (musicPlaying && !audioReady) {
      setupWebAudio();
    }
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, handleFirstGesture, { passive: true });
  });

  autoplayBanner.addEventListener('click', (e) => {
    e.stopPropagation();
    userPaused = false;
    startMusic(true);
    spawnFirework(W * 0.5, H * 0.45, 55);
  });

  btnMusic.addEventListener('click', (e) => {
    e.stopPropagation();
    if (musicPlaying) {
      audio.pause();
      musicPlaying = false;
      userPaused = true;
      updateMusicButton();
    } else {
      userPaused = false;
      startMusic(true);
    }
  });

  btnStrobe.addEventListener('click', (e) => {
    e.stopPropagation();
    strobeEnabled = !strobeEnabled;
    btnStrobe.classList.toggle('active', strobeEnabled);
    btnStrobe.textContent = strobeEnabled ? '⚡ Chớp' : '🌙 Dịu';
    if (!strobeEnabled) {
      strobeEl.style.opacity = '0';
    }
  });

  btnBoom.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerMegaPartyBurst();
  });

  // =====================================================
  // 2. 3 PHOTOS — CONTINUOUS SPIN + RANDOM MOVEMENT
  // =====================================================
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const photoStates = photoEls.map((el, i) => {
    const startPositions = [
      { x: W * 0.16, y: H * 0.22 },
      { x: W * 0.78, y: H * 0.25 },
      { x: W * 0.50, y: H * 0.78 },
    ];
    const sp = startPositions[i] || { x: rand(100, W - 100), y: rand(100, H - 100) };
    const speed = rand(210, 320);
    const dir = rand(0, Math.PI * 2);

    const state = {
      el,
      frame: el.querySelector('.photo-frame'),
      x: sp.x,
      y: sp.y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      targetX: rand(120, Math.max(160, W - 120)),
      targetY: rand(120, Math.max(160, H - 120)),
      retargetTimer: rand(0.8, 2.0),
      angle: rand(0, 360),
      angularVel: (i % 2 === 0 ? 1 : -1) * rand(150, 260), // degrees per second
      baseScale: 1,
      boost: 0,
      hueOffset: i * 120,
    };

    // Clicking a photo makes it turbo-spin & explode confetti!
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      state.angularVel = (Math.random() > 0.5 ? 1 : -1) * rand(540, 820);
      state.boost = 0.42;
      const angleKick = rand(0, Math.PI * 2);
      state.vx += Math.cos(angleKick) * 320;
      state.vy += Math.sin(angleKick) * 320;
      spawnFirework(state.x, state.y, 40);
      spawnEmojiBurst(state.x, state.y, 8);
      if (!musicPlaying && !userPaused) startMusic(true);
    });

    return state;
  });

  function updatePhotos(dt, bass, isBeat, elapsed) {
    for (let i = 0; i < photoStates.length; i++) {
      const p = photoStates[i];
      const rectW = p.el.offsetWidth || 160;
      const rectH = p.el.offsetHeight || 210;
      const padX = rectW * 0.55;
      const padY = rectH * 0.55;

      // Periodically pick a brand-new random waypoint across the viewport
      p.retargetTimer -= dt;
      if (p.retargetTimer <= 0) {
        p.targetX = rand(padX, Math.max(padX + 20, W - padX));
        p.targetY = rand(padY, Math.max(padY + 20, H - padY));
        p.retargetTimer = rand(0.9, 2.2);
      }

      // Steer smoothly toward random waypoint
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      const desiredSpeed = 240 + bass * 260;
      const ax = (dx / dist) * 520;
      const ay = (dy / dist) * 520;
      p.vx += ax * dt;
      p.vy += ay * dt;

      // Random chaotic jolt on heavy bass beats!
      if (isBeat) {
        const kickAngle = rand(0, Math.PI * 2);
        const kickForce = rand(90, 220);
        p.vx += Math.cos(kickAngle) * kickForce;
        p.vy += Math.sin(kickAngle) * kickForce;
        p.boost = Math.max(p.boost, 0.22);
        // Occasional spin direction flip or speed burst
        if (Math.random() < 0.28) {
          p.angularVel = -p.angularVel;
        }
        p.angularVel += Math.sign(p.angularVel || 1) * rand(30, 90);
      }

      // Gentle separation so the 3 photos don't stay glued on top of each other
      for (let j = 0; j < photoStates.length; j++) {
        if (i === j) continue;
        const other = photoStates[j];
        const sx = p.x - other.x;
        const sy = p.y - other.y;
        const sDist = Math.hypot(sx, sy) || 1;
        const minSep = Math.min(W, H) * 0.24;
        if (sDist < minSep) {
          const push = ((minSep - sDist) / minSep) * 700 * dt;
          p.vx += (sx / sDist) * push;
          p.vy += (sy / sDist) * push;
        }
      }

      // Clamp velocity so movement stays fast, chaotic, and readable
      const curSpeed = Math.hypot(p.vx, p.vy) || 1;
      const maxSpeed = 480 + bass * 260;
      const minSpeed = 165;
      if (curSpeed > maxSpeed) {
        p.vx = (p.vx / curSpeed) * maxSpeed;
        p.vy = (p.vy / curSpeed) * maxSpeed;
      } else if (curSpeed < minSpeed) {
        p.vx = (p.vx / curSpeed) * minSpeed;
        p.vy = (p.vy / curSpeed) * minSpeed;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Bounce off viewport walls with spin boost
      if (p.x < padX) {
        p.x = padX;
        p.vx = Math.abs(p.vx) * 1.05;
        p.angularVel = (p.angularVel >= 0 ? 1 : -1) * rand(180, 340);
      } else if (p.x > W - padX) {
        p.x = W - padX;
        p.vx = -Math.abs(p.vx) * 1.05;
        p.angularVel = (p.angularVel >= 0 ? 1 : -1) * rand(180, 340);
      }

      if (p.y < padY) {
        p.y = padY;
        p.vy = Math.abs(p.vy) * 1.05;
        p.angularVel = (p.angularVel >= 0 ? 1 : -1) * rand(180, 340);
      } else if (p.y > H - padY) {
        p.y = H - padY;
        p.vy = -Math.abs(p.vy) * 1.05;
        p.angularVel = (p.angularVel >= 0 ? 1 : -1) * rand(180, 340);
      }

      // Smoothly relax super-fast angular velocity back toward lively cruising spin
      const targetSpin = Math.sign(p.angularVel || 1) * (170 + bass * 190);
      p.angularVel += (targetSpin - p.angularVel) * Math.min(1, dt * 2.2);
      p.angle = (p.angle + p.angularVel * dt) % 360;

      // Beat-synced pulse scale
      p.boost *= Math.pow(0.08, dt);
      const scale = 0.92 + Math.sin(elapsed * 5 + i * 2) * 0.08 + bass * 0.22 + p.boost;

      // Apply transform centered on (p.x, p.y)
      p.el.style.transform = `translate3d(${(p.x - rectW / 2).toFixed(1)}px, ${(p.y - rectH / 2).toFixed(1)}px, 0) rotate(${p.angle.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    }
  }

  // =====================================================
  // 3. CANVAS PARTY EFFECTS (LASERS, RAYS, CONFETTI, EMOJIS, FIREWORKS, EQ)
  // =====================================================
  const NEON_COLORS = [
    '#ff0099',
    '#00f7ff',
    '#ffe600',
    '#00ff88',
    '#b700ff',
    '#ff4d00',
    '#ff66e5',
    '#ffffff',
  ];

  const PARTY_EMOJIS = ['🎂', '🎉', '🥳', '🔥', '💃', '🕺', '🎈', '⚡', '💥', '🍾', '🪩', '🎁', '🎊'];

  // Confetti rain
  const confetti = Array.from({ length: 130 }, () => ({
    x: rand(0, W),
    y: rand(-H, H),
    w: rand(7, 15),
    h: rand(5, 11),
    vx: rand(-90, 90),
    vy: rand(90, 240),
    rot: rand(0, Math.PI * 2),
    vrot: rand(-8, 8),
    color: pick(NEON_COLORS),
  }));

  // Floating & bouncing party emojis
  const floatingEmojis = Array.from({ length: 24 }, () => ({
    emoji: pick(PARTY_EMOJIS),
    x: rand(40, W - 40),
    y: rand(40, H - 40),
    vx: rand(-130, 130),
    vy: rand(-130, 130),
    size: rand(24, 44),
    rot: rand(0, Math.PI * 2),
    vrot: rand(-4, 4),
  }));

  // Fireworks / sparks / shockwaves
  const sparks = [];
  const shockwaves = [];
  const burstEmojis = [];

  function spawnFirework(x, y, count = 34) {
    const baseHue = rand(0, 360);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + rand(-0.15, 0.15);
      const speed = rand(120, 480);
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 1,
        decay: rand(0.9, 1.7),
        size: rand(3, 7.5),
        color: `hsl(${(baseHue + rand(-40, 40) + 360) % 360}, 100%, 62%)`,
      });
    }
    shockwaves.push({
      x,
      y,
      r: 12,
      maxR: rand(180, Math.max(W, H) * 0.45),
      life: 1,
      color: pick(NEON_COLORS),
    });
  }

  function spawnEmojiBurst(x, y, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const speed = rand(140, 420);
      burstEmojis.push({
        emoji: pick(PARTY_EMOJIS),
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 90,
        size: rand(24, 42),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-9, 9),
        life: 1,
      });
    }
  }

  function triggerMegaPartyBurst() {
    for (let k = 0; k < 4; k++) {
      spawnFirework(rand(W * 0.15, W * 0.85), rand(H * 0.15, H * 0.85), 42);
    }
    spawnEmojiBurst(W * 0.5, H * 0.5, 16);
    photoStates.forEach((p) => {
      p.angularVel = (Math.random() > 0.5 ? 1 : -1) * rand(500, 780);
      p.boost = 0.35;
    });
  }

  // Click anywhere on screen to fire fireworks + emojis!
  window.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.hud-controls') || e.target.closest('#autoplay-banner')) return;
    spawnFirework(e.clientX, e.clientY, 36);
    spawnEmojiBurst(e.clientX, e.clientY, 6);
  });

  // Laser beams state
  const lasers = Array.from({ length: 8 }, (_, i) => ({
    originXRatio: i < 4 ? 0 : 1,
    originYRatio: (i % 4) * 0.3,
    angle: rand(-0.8, 0.8),
    speed: rand(1.4, 3.2) * (i % 2 === 0 ? 1 : -1),
    color: NEON_COLORS[i % NEON_COLORS.length],
  }));

  // =====================================================
  // 4. MAIN ANIMATION LOOP (60FPS CHAOS)
  // =====================================================
  let lastTime = performance.now();
  let prevBass = 0;
  let lastBeatTime = 0;
  let autoFireworkTimer = 0.6;
  let strobeCooldown = 0;

  function sampleAudio(elapsed) {
    // Hardtekk ~155 BPM synthetic groove fallback
    const bpm = 155;
    const beatPhase = (elapsed * (bpm / 60)) % 1;
    const synthKick = Math.pow(Math.max(0, 1 - beatPhase * 3.6), 2.2);

    if (audioReady && analyser && freqData && musicPlaying && audioCtx && audioCtx.state === 'running') {
      analyser.getByteFrequencyData(freqData);
      let bassSum = 0;
      const bassBins = 10;
      for (let i = 0; i < bassBins; i++) {
        bassSum += freqData[i];
      }
      const bassNorm = bassSum / (bassBins * 255);
      return {
        bass: Math.min(1, Math.pow(bassNorm, 1.15) * 1.25),
        bins: freqData,
      };
    }

    // Synthetic frequency bars when Web Audio isn't active yet
    const fakeBins = new Uint8Array(48);
    for (let i = 0; i < fakeBins.length; i++) {
      const wave =
        Math.sin(elapsed * 12 + i * 0.45) * 0.3 +
        Math.cos(elapsed * 7 - i * 0.25) * 0.25 +
        0.45;
      const lowBoost = i < 10 ? synthKick * 0.65 : synthKick * 0.25;
      fakeBins[i] = Math.min(255, Math.floor((wave * 0.55 + lowBoost) * 230));
    }

    return {
      bass: synthKick * 0.85,
      bins: fakeBins,
    };
  }

  function animate(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = now / 1000;

    const { bass, bins } = sampleAudio(elapsed);

    // Beat onset detection
    const isBeat = bass > 0.52 && bass - prevBass > 0.09 && now - lastBeatTime > 210;
    if (isBeat) {
      lastBeatTime = now;
      shockwaves.push({
        x: W * 0.5,
        y: H * 0.5,
        r: 40,
        maxR: Math.max(W, H) * 0.72,
        life: 1,
        color: pick(NEON_COLORS),
      });
    }
    prevBass = bass;

    // Strobe flash on beat ("nhảy tùng phèo")
    strobeCooldown -= dt;
    if (strobeEnabled && (isBeat || (bass > 0.72 && strobeCooldown <= 0))) {
      strobeCooldown = 0.14;
      strobeEl.style.background = pick([
        'radial-gradient(circle, rgba(255,0,200,0.45), rgba(0,240,255,0.22))',
        'radial-gradient(circle, rgba(255,235,0,0.42), rgba(255,0,120,0.22))',
        'radial-gradient(circle, rgba(0,255,170,0.42), rgba(140,0,255,0.22))',
        'radial-gradient(circle, rgba(255,255,255,0.38), rgba(255,0,170,0.2))',
      ]);
      strobeEl.style.opacity = String(0.35 + bass * 0.45);
    } else {
      const curOp = parseFloat(strobeEl.style.opacity || '0');
      if (curOp > 0.01) {
        strobeEl.style.opacity = String(Math.max(0, curOp - dt * 4.5));
      }
    }

    // Stage bass shake & crazy dance bounce
    const shakeMag = bass * 11 + (isBeat ? 7 : 0);
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag;
    const stageTilt = Math.sin(elapsed * 9) * (0.4 + bass * 1.4);
    stage.style.transform = `translate3d(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px, 0) rotate(${stageTilt.toFixed(2)}deg)`;

    // Center "HAPPY BIRTHDAY" continuous zoom in/out + bass kick punch!
    const zoomWave = Math.sin(elapsed * 5.2); // smooth continuous zoom in/out
    const zoomScale = 0.94 + zoomWave * 0.24 + bass * 0.22 + (isBeat ? 0.08 : 0);
    const textTilt = Math.sin(elapsed * 3.7) * 5.5;
    birthdayWrap.style.transform = `scale(${zoomScale.toFixed(4)}) rotate(${textTilt.toFixed(2)}deg)`;

    // Update 3 randomly moving & continuously rotating photos
    updatePhotos(dt, bass, isBeat, elapsed);

    // Periodic automatic fireworks
    autoFireworkTimer -= dt;
    if (autoFireworkTimer <= 0) {
      spawnFirework(rand(W * 0.12, W * 0.88), rand(H * 0.12, H * 0.82), 28);
      autoFireworkTimer = rand(0.75, 1.55);
    }

    // =====================================================
    // DRAW CANVAS EFFECTS
    // =====================================================
    ctx.clearRect(0, 0, W, H);

    // 1) Rotating Disco Spotlight Rays from center
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    const rayCount = 12;
    const maxLen = Math.hypot(W, H);
    for (let i = 0; i < rayCount; i++) {
      const angle = elapsed * 1.35 + (i * Math.PI * 2) / rayCount;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxLen, angle, angle + 0.14 + bass * 0.06);
      ctx.closePath();
      ctx.fillStyle = `hsla(${(elapsed * 140 + i * 30) % 360}, 100%, 60%, ${0.07 + bass * 0.12})`;
      ctx.fill();
    }
    ctx.restore();

    // 2) Sweeping Rave Laser Beams
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    lasers.forEach((l, i) => {
      const ox = l.originXRatio * W;
      const oy = l.originYRatio * H;
      const sweep = Math.sin(elapsed * l.speed + i) * 1.15;
      const baseAngle = l.originXRatio === 0 ? 0.35 : Math.PI - 0.35;
      const a = baseAngle + sweep;
      const tx = ox + Math.cos(a) * maxLen;
      const ty = oy + Math.sin(a) * maxLen;

      ctx.strokeStyle = l.color;
      ctx.globalAlpha = 0.25 + bass * 0.45;
      ctx.lineWidth = 2.5 + bass * 4;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    });
    ctx.restore();

    // 3) Bass Shockwave Rings
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 6.5) + 180 * dt;
      sw.life -= dt * 1.6;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = sw.life * 0.7;
      ctx.lineWidth = 3 + sw.life * 7;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4) Dual Rainbow Audio Equalizer Bars (bottom + top)
    const barCount = Math.min(44, bins.length);
    const barW = W / barCount;
    for (let i = 0; i < barCount; i++) {
      const val = bins[i] / 255;
      const barH = Math.max(8, val * H * 0.26);
      const hue = (i * 9 + elapsed * 160) % 360;
      ctx.fillStyle = `hsla(${hue}, 100%, 58%, 0.72)`;
      // Bottom equalizer
      ctx.fillRect(i * barW + 2, H - barH, Math.max(2, barW - 4), barH);
      // Top mirrored equalizer (smaller)
      const topH = barH * 0.42;
      ctx.fillStyle = `hsla(${(hue + 180) % 360}, 100%, 60%, 0.42)`;
      ctx.fillRect(i * barW + 2, 0, Math.max(2, barW - 4), topH);
    }

    // 5) Floating & Bouncing Party Emojis
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    floatingEmojis.forEach((em) => {
      em.x += em.vx * dt * (1 + bass * 1.1);
      em.y += em.vy * dt * (1 + bass * 1.1);
      em.rot += em.vrot * dt * (1 + bass * 1.5);
      if (em.x < 24 || em.x > W - 24) em.vx *= -1;
      if (em.y < 24 || em.y > H - 24) em.vy *= -1;
      em.x = Math.max(24, Math.min(W - 24, em.x));
      em.y = Math.max(24, Math.min(H - 24, em.y));

      ctx.save();
      ctx.translate(em.x, em.y);
      ctx.rotate(em.rot);
      const emScale = 1 + bass * 0.35;
      ctx.scale(emScale, emScale);
      ctx.font = `${em.size}px sans-serif`;
      ctx.fillText(em.emoji, 0, 0);
      ctx.restore();
    });

    // 6) Burst Emojis (from clicks / explosions)
    for (let i = burstEmojis.length - 1; i >= 0; i--) {
      const be = burstEmojis[i];
      be.x += be.vx * dt;
      be.y += be.vy * dt;
      be.vy += 420 * dt;
      be.rot += be.vrot * dt;
      be.life -= dt * 0.9;
      if (be.life <= 0) {
        burstEmojis.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, be.life);
      ctx.translate(be.x, be.y);
      ctx.rotate(be.rot);
      ctx.font = `${be.size}px sans-serif`;
      ctx.fillText(be.emoji, 0, 0);
      ctx.restore();
    }

    // 7) Swirling Confetti Rain
    confetti.forEach((c) => {
      c.x += (c.vx + Math.sin(elapsed * 4 + c.rot) * 65) * dt;
      c.y += c.vy * dt * (1 + bass * 0.8);
      c.rot += c.vrot * dt;
      if (c.y > H + 20) {
        c.y = -20;
        c.x = rand(0, W);
      }
      if (c.x < -20) c.x = W + 20;
      if (c.x > W + 20) c.x = -20;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * (0.4 + Math.abs(Math.sin(c.rot * 2)) * 0.6));
      ctx.restore();
    });

    // 8) Firework Sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.25, dt);
      s.vy = s.vy * Math.pow(0.25, dt) + 220 * dt;
      s.life -= s.decay * dt;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
})();
