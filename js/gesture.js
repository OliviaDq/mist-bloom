/**
 * Mist Bloom — Live Webcam Hand-Gesture Mode (Self-Hosted MediaPipe)
 *
 * Re-enacts the physical Mist Bloom exhibition's 4-gesture control right in
 * the browser using locally vendored MediaPipe Hand Landmarker + the masked
 * 15-day hyacinth growth video (assets/video/hyacinth-grow.mp4) + WebGL2 particles:
 *
 *   Step 01 · 1 open hand         -> Hyacinth grows forward from bud to full bloom
 *   Step 02 · 2 open hands        -> Flower dissolves into swirling mist particles
 *   Step 03 · 1 fist + 1 open     -> Particles reassemble into full bloom
 *   Step 04 · 2 fists             -> Flower regresses back to un-budded state
 *
 * Includes 1-click simulation controls so visitors without a webcam can still
 * experience all four states. Exiting stops all camera tracks immediately.
 */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const STEP_LABELS = {
  idle: 'Show your hands to the camera',
  step1: '1 open hand — growing',
  step2: '2 open hands — dispersing into mist',
  step3: '1 fist + 1 open — restoring full bloom',
  step4: '2 fists — returning to bud',
};

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/** Classify a 21-landmark hand as 'open', 'fist', or 'neutral'. */
function classifyHand(lm) {
  const wrist = lm[0];
  let extended = 0;

  // Index, middle, ring, pinky: compare tip-to-wrist vs PIP-to-wrist distance
  const fingers = [
    [6, 8],
    [10, 12],
    [14, 16],
    [18, 20],
  ];
  for (const [pipIdx, tipIdx] of fingers) {
    if (dist2(lm[tipIdx], wrist) > dist2(lm[pipIdx], wrist) * 1.12) {
      extended += 1;
    }
  }

  // Thumb: compare tip-to-pinky-MCP vs IP-to-pinky-MCP
  if (dist2(lm[4], lm[17]) > dist2(lm[3], lm[17]) * 1.07) {
    extended += 1;
  }

  if (extended >= 3) return 'open';
  if (extended <= 1) return 'fist';
  return 'neutral';
}

function resolveStep(landmarksList) {
  if (!landmarksList || !landmarksList.length) return null;
  let openCount = 0;
  let fistCount = 0;
  for (const lm of landmarksList) {
    const kind = classifyHand(lm);
    if (kind === 'open') openCount += 1;
    else if (kind === 'fist') fistCount += 1;
  }
  if (openCount >= 2) return 'step2';
  if (openCount >= 1 && fistCount >= 1) return 'step3';
  if (fistCount >= 2) return 'step4';
  if (openCount === 1 && fistCount === 0) return 'step1';
  return null;
}

class MistGestureController {
  constructor() {
    this.hud = document.getElementById('gesture-hud');
    this.camVideo = document.getElementById('gesture-cam');
    this.skelCanvas = document.getElementById('gesture-skeleton');
    this.statusEl = document.getElementById('gesture-status');
    this.camNotice = document.getElementById('gesture-cam-notice');
    this.exitBtn = document.getElementById('gesture-exit');
    this.launchBtns = Array.from(document.querySelectorAll('[data-gesture-launch]'));
    this.stepBtns = Array.from(document.querySelectorAll('[data-gesture-sim]'));

    this.active = false;
    this.stream = null;
    this.landmarker = null;
    this.growVideo = null;
    this.rafId = 0;
    this.lastVideoTime = -1;
    this.lastTick = 0;
    this.lastReverseSeek = 0;

    this.currentStep = 'idle';
    this.candidateStep = null;
    this.candidateFrames = 0;
    this.manualHold = false;
    this.disperseLevel = 0;
    this.disperseTarget = 0;

    this.bindUI();
  }

  bindUI() {
    this.launchBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.active) {
          this.stop();
        } else {
          this.start();
        }
      });
    });

    if (this.exitBtn) {
      this.exitBtn.addEventListener('click', () => this.stop());
    }

    this.stepBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = btn.dataset.gestureSim;
        if (!step) return;
        this.manualHold = true;
        this.applyStep(step, true);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.active) {
        this.stop();
      }
    });
  }

  waitForHero(timeoutMs = 2500) {
    if (window.__mistHero) return Promise.resolve(window.__mistHero);
    return new Promise((resolve) => {
      const startTs = performance.now();
      const poll = () => {
        if (window.__mistHero) return resolve(window.__mistHero);
        if (performance.now() - startTs >= timeoutMs) return resolve(null);
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    });
  }

  ensureGrowVideo() {
    if (this.growVideo) return this.growVideo;
    const v = document.createElement('video');
    v.src = 'assets/video/hyacinth-grow.mp4';
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    v.addEventListener('ended', () => {
      if (this.active && this.currentStep === 'step1') {
        this.setStatus('Full bloom — raise 2 open hands to disperse');
      }
    });
    this.growVideo = v;
    return v;
  }

  async ensureLandmarker() {
    if (this.landmarker) return this.landmarker;
    const mp = await import('../assets/vendor/mediapipe/vision_bundle.mjs');
    const vision = await mp.FilesetResolver.forVisionTasks('assets/vendor/mediapipe/wasm');
    try {
      this.landmarker = await mp.HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'assets/vendor/mediapipe/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    } catch {
      this.landmarker = await mp.HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'assets/vendor/mediapipe/hand_landmarker.task',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    }
    return this.landmarker;
  }

  setStatus(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  setNotice(text) {
    if (!this.camNotice) return;
    if (text) {
      this.camNotice.textContent = text;
      this.camNotice.hidden = false;
      this.hud?.classList.add('is-no-cam');
    } else {
      this.camNotice.hidden = true;
      this.hud?.classList.remove('is-no-cam');
    }
  }

  syncStepButtons(step) {
    this.stepBtns.forEach((btn) => {
      const isMatch = btn.dataset.gestureSim === step;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  }

  applyStep(step, forceReplay = false) {
    const gv = this.growVideo;
    if (this.currentStep === step) {
      if (step === 'step1' && gv && gv.readyState >= 1) {
        if (forceReplay && gv.duration && gv.currentTime >= gv.duration - 0.35) {
          gv.currentTime = 0.1;
        }
        if (gv.paused && (!gv.duration || gv.currentTime < gv.duration - 0.15)) {
          gv.playbackRate = 1.65;
          gv.play().catch(() => {});
          this.setStatus(STEP_LABELS.step1);
        }
      }
      return;
    }
    this.currentStep = step;
    this.syncStepButtons(step);
    this.setStatus(STEP_LABELS[step] || STEP_LABELS.idle);

    if (step === 'step1') {
      // One open hand: grow forward from bud to full bloom
      this.disperseTarget = 0;
      const playGrow = () => {
        if (!this.active || this.currentStep !== 'step1' || !gv) return;
        if (gv.duration && gv.currentTime >= gv.duration - 0.25) {
          gv.currentTime = 0.1;
        }
        gv.playbackRate = 1.65;
        gv.play().catch(() => {});
      };
      if (gv && gv.readyState >= 1) {
        playGrow();
      } else if (gv) {
        gv.addEventListener('loadedmetadata', playGrow, { once: true });
      }
    } else if (step === 'step2') {
      // Two open hands: dissolve into billowing mist particles
      this.disperseTarget = 1;
      if (gv) gv.pause();
    } else if (step === 'step3') {
      // One fist + one open hand: restore to full bloom
      this.disperseTarget = 0;
      const seekFullBloom = () => {
        if (!this.active || this.currentStep !== 'step3' || !gv) return;
        gv.pause();
        if (gv.duration && isFinite(gv.duration)) {
          gv.currentTime = Math.max(0, gv.duration - 0.18);
        }
      };
      if (gv && gv.readyState >= 1) {
        seekFullBloom();
      } else if (gv) {
        gv.addEventListener('loadedmetadata', seekFullBloom, { once: true });
      }
    } else if (step === 'step4') {
      // Both fists: regress smoothly back to un-budded sprout
      this.disperseTarget = 0;
      if (gv) gv.pause();
    } else {
      if (gv) gv.pause();
    }
  }

  drawSkeleton(landmarksList) {
    if (!this.skelCanvas) return;
    const ctx = this.skelCanvas.getContext('2d');
    const w = this.skelCanvas.width;
    const h = this.skelCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarksList || !landmarksList.length) return;

    ctx.strokeStyle = 'rgba(201, 167, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = '#ece9e4';

    for (const lm of landmarksList) {
      for (const [a, b] of HAND_CONNECTIONS) {
        // Mirror X so preview matches natural mirror view
        ctx.beginPath();
        ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
        ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
        ctx.stroke();
      }
      for (const pt of lm) {
        ctx.beginPath();
        ctx.arc((1 - pt.x) * w, pt.y * h, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  async start() {
    if (this.active) return;
    const heroBridge = await this.waitForHero();
    if (!heroBridge) return;

    this.active = true;
    this.manualHold = false;
    this.currentStep = 'idle';
    this.candidateStep = null;
    this.candidateFrames = 0;
    this.disperseLevel = 0;
    this.disperseTarget = 0;
    this.lastVideoTime = -1;

    // Ensure hero is in view cleanly
    if (window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (this.hud) this.hud.hidden = false;
    this.launchBtns.forEach((b) => b.classList.add('is-active'));
    this.syncStepButtons('');
    this.setNotice('Initializing camera & hand tracking...');
    this.setStatus('Loading hand model...');

    // Load the real 15-day growth video & start at bud frame
    const gv = this.ensureGrowVideo();
    gv.pause();
    if (gv.readyState >= 1) {
      gv.currentTime = 0.25;
    } else {
      gv.addEventListener(
        'loadedmetadata',
        () => {
          if (this.active) gv.currentTime = 0.25;
        },
        { once: true }
      );
      gv.load();
    }

    window.__mistHero.enterGestureMode(gv);
    this.lastTick = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));

    // Request webcam + load self-hosted MediaPipe model
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.setNotice('Camera API unavailable — use 01–04 controls below');
      this.setStatus('Simulation mode ready');
      return;
    }

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        }),
        this.ensureLandmarker(),
      ]);

      if (!this.active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.stream = stream;
      if (this.camVideo) {
        this.camVideo.srcObject = stream;
        await this.camVideo.play().catch(() => {});
      }
      this.setNotice('');
      this.setStatus(STEP_LABELS.idle);
    } catch {
      if (!this.active) return;
      this.setNotice('Camera not allowed — use 01–04 controls below');
      this.setStatus('Simulation mode ready');
    }
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.camVideo) {
      this.camVideo.pause();
      this.camVideo.srcObject = null;
    }
    if (this.growVideo) {
      this.growVideo.pause();
    }
    this.drawSkeleton([]);

    if (this.hud) this.hud.hidden = true;
    this.launchBtns.forEach((b) => b.classList.remove('is-active'));
    if (window.__mistHero) {
      window.__mistHero.exitGestureMode();
    }
  }

  loop(ts) {
    if (!this.active) return;
    const dt = Math.min((ts - this.lastTick) / 1000, 0.06);
    this.lastTick = ts;

    // 1) Run MediaPipe hand tracking on fresh webcam frames
    if (
      this.landmarker &&
      this.camVideo &&
      this.camVideo.readyState >= 2 &&
      this.camVideo.currentTime !== this.lastVideoTime
    ) {
      this.lastVideoTime = this.camVideo.currentTime;
      try {
        const res = this.landmarker.detectForVideo(this.camVideo, ts);
        const hands = res?.landmarks || [];
        this.drawSkeleton(hands);

        if (hands.length > 0) {
          this.manualHold = false;
          // Steer the darkroom flashlight beam smoothly toward average palm center
          let cx = 0;
          let cy = 0;
          for (const lm of hands) {
            cx += 1 - lm[9].x; // mirrored X
            cy += lm[9].y;
          }
          cx /= hands.length;
          cy /= hands.length;
          window.__mistHero?.setGestureLight(cx * 2 - 1, 1 - cy * 2);

          const detected = resolveStep(hands);
          if (detected) {
            if (detected === this.candidateStep) {
              this.candidateFrames += 1;
              if (this.candidateFrames >= 4) {
                this.applyStep(detected);
              }
            } else {
              this.candidateStep = detected;
              this.candidateFrames = 1;
            }
          }
        } else {
          this.candidateStep = null;
          this.candidateFrames = 0;
          window.__mistHero?.setGestureLight(null, null);
          if (!this.manualHold && this.currentStep === 'step1' && this.growVideo && !this.growVideo.paused) {
            this.growVideo.pause();
            this.setStatus('Paused — raise 1 open hand to keep growing');
          }
        }
      } catch {
        // Ignore transient MediaPipe timestamp glitches
      }
    }

    // 2) Smoothly drive reverse regression during Step 04 (both hands fists)
    if (this.currentStep === 'step4' && this.growVideo && this.growVideo.readyState >= 2) {
      if (ts - this.lastReverseSeek > 42 && this.growVideo.currentTime > 0.12) {
        this.lastReverseSeek = ts;
        this.growVideo.currentTime = Math.max(0.1, this.growVideo.currentTime - 0.14);
      }
    }

    // 3) Smoothly ramp WebGL2 dispersal between bloom (0) and swirling mist (1)
    const diff = this.disperseTarget - this.disperseLevel;
    this.disperseLevel += Math.abs(diff) < 0.002 ? diff : diff * Math.min(dt * 3.8, 0.16);
    window.__mistHero?.setGestureDisperse(this.disperseLevel);

    this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
  }
}

new MistGestureController();
