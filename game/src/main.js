import { RaceAudioSynthesizer } from './audio.js';
import {
  ITEM_CATALOG,
  activateHeldItem,
  collectItemBoxPickups,
  updateItemHazardsAndEffects,
  updateRivalItemUsage,
} from './items.js';
import {
  computeRaceStandings,
  createStartingGrid,
  formatRaceTime,
  getOrdinalSuffix,
  resolveKartToKartCollisions,
  updatePlayerDrivingPhysics,
  updateRivalRacingLineAI,
} from './karts.js';
import { renderRaceFrame } from './render.js';
import { createSeededRandom, parseShotQueryConfig, setupDeterministicShotState } from './shots.js';
import { TOTAL_LAPS, buildTrackGeometry } from './tracks.js';

export class LanternGrandPrixGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shotConfig = parseShotQueryConfig(window.location.search);
    this.rng = createSeededRandom(this.shotConfig.seed);
    this.audio = new RaceAudioSynthesizer(Boolean(this.shotConfig.shot));

    this.selectedTrackId = 'canyon';
    this.difficulty = 'casual';
    this.state = 'title'; // 'title' | 'grid' | 'play' | 'paused' | 'end'

    this.track = buildTrackGeometry(this.selectedTrackId);
    this.karts = createStartingGrid(this.track, this.difficulty);
    this.player = this.karts.find((k) => k.isPlayer) || this.karts[0];
    this.hazards = [];
    this.particles = [];

    this.raceTime = 0;
    this.countdownValue = 3.2;
    this.lastBeepSecond = 4;
    this.skyOffset = 0;

    this.bannerTimer = 0;
    this.bannerMain = '';
    this.bannerSub = '';

    this.input = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      drift: false,
    };

    this.cacheDomElements();
    this.bindKeyboardAndTouchControls();

    if (this.shotConfig.shot) {
      setupDeterministicShotState(this, this.shotConfig);
    }

    this.syncHudOverlayElements();
    this.exposeGlobalDebugHandle();
  }

  cacheDomElements() {
    this.dom = {
      titleScreen: document.getElementById('title-screen'),
      raceHud: document.getElementById('race-hud'),
      pauseOverlay: document.getElementById('pause-overlay'),
      resultsScreen: document.getElementById('results-screen'),
      posValue: document.getElementById('hud-position-value'),
      lapValue: document.getElementById('hud-lap-value'),
      trackName: document.getElementById('hud-track-name'),
      itemCard: document.getElementById('hud-item-card'),
      itemSlot: document.getElementById('hud-item-slot'),
      itemIcon: document.getElementById('hud-item-icon'),
      itemName: document.getElementById('hud-item-name'),
      itemDesc: document.getElementById('hud-item-desc'),
      timeTotal: document.getElementById('hud-time-total'),
      timeLap: document.getElementById('hud-time-lap'),
      timeBest: document.getElementById('hud-time-best'),
      banner: document.getElementById('hud-banner'),
      bannerMain: document.getElementById('hud-banner-main'),
      bannerSub: document.getElementById('hud-banner-sub'),
      standingsList: document.getElementById('hud-standings-list'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),
      btnRestart: document.getElementById('btn-restart'),
      trackBtnCanyon: document.getElementById('track-btn-canyon'),
      trackBtnHarbor: document.getElementById('track-btn-harbor'),
      diffBtnCasual: document.getElementById('diff-btn-casual'),
      diffBtnPro: document.getElementById('diff-btn-pro'),
      btnStartRace: document.getElementById('btn-start-race'),
      btnResumeRace: document.getElementById('btn-resume-race'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),
      resultsTrophy: document.getElementById('results-trophy-badge'),
      resultsHeadline: document.getElementById('results-headline'),
      resultsSubline: document.getElementById('results-subline'),
      resultsTbody: document.getElementById('results-tbody'),
      btnRaceAgain: document.getElementById('btn-race-again'),
      btnChangeTrack: document.getElementById('btn-change-track'),
    };
  }

  setTrack(trackId) {
    this.selectedTrackId = trackId === 'harbor' ? 'harbor' : 'canyon';
    this.track = buildTrackGeometry(this.selectedTrackId);
    this.karts = createStartingGrid(this.track, this.difficulty);
    this.player = this.karts.find((k) => k.isPlayer) || this.karts[0];
    this.dom.trackBtnCanyon?.classList.toggle('active', this.selectedTrackId === 'canyon');
    this.dom.trackBtnHarbor?.classList.toggle('active', this.selectedTrackId === 'harbor');
  }

  setDifficulty(diff) {
    this.difficulty = diff === 'pro' ? 'pro' : 'casual';
    this.dom.diffBtnCasual?.classList.toggle('active', this.difficulty === 'casual');
    this.dom.diffBtnPro?.classList.toggle('active', this.difficulty === 'pro');
  }

  startRaceSession(trackId = this.selectedTrackId, difficulty = this.difficulty) {
    this.selectedTrackId = trackId;
    this.difficulty = difficulty;
    this.track = buildTrackGeometry(this.selectedTrackId);
    this.karts = createStartingGrid(this.track, this.difficulty);
    this.player = this.karts.find((k) => k.isPlayer) || this.karts[0];
    this.hazards = [];
    this.particles = [];
    this.raceTime = 0;
    this.countdownValue = 3.0;
    this.lastBeepSecond = 4;
    this.state = 'grid';
    this.triggerBanner('3', 'GET READY ON THE GRID', 3.2);
    this.syncHudOverlayElements();
    this.exposeGlobalDebugHandle();
  }

  triggerBanner(mainText, subText = '', duration = 1.2) {
    this.bannerMain = mainText;
    this.bannerSub = subText;
    this.bannerTimer = duration;
  }

  spawnKartParticle(kart, kind) {
    if (this.particles.length > 70) return;
    const cx = this.canvas.width * 0.5;
    const cy = this.canvas.height * 0.85;
    const colorMap = {
      blueSpark: '#38bdf8',
      goldSpark: '#facc15',
      flame: '#f97316',
      dust: '#d97706',
    };
    this.particles.push({
      x: cx + (this.rng() - 0.5) * 90,
      y: cy + (this.rng() - 0.5) * 24,
      vx: (this.rng() - 0.5) * 180 - (kart.steerAngle || 0) * 90,
      vy: -30 - this.rng() * 90,
      size: kind === 'dust' ? 6 + this.rng() * 5 : 4 + this.rng() * 4,
      color: colorMap[kind] || '#fef08a',
      life: 0.35 + this.rng() * 0.2,
      maxLife: 0.55,
    });
  }

  updateGameSimulationStep(dt) {
    // Shot modes remain frozen on their deterministic frame
    if (this.shotConfig.shot) {
      return;
    }

    if (this.state === 'title') {
      this.raceTime += dt;
      this.skyOffset += dt * 18;
      if (this.player) {
        this.player.z = (this.player.z + 680 * dt) % this.track.trackLength;
      }
      return;
    }

    if (this.state === 'paused' || this.state === 'end') {
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }

    if (this.state === 'grid') {
      this.countdownValue -= dt;
      const wholeSec = Math.ceil(this.countdownValue);
      if (wholeSec < this.lastBeepSecond && wholeSec >= 1) {
        this.lastBeepSecond = wholeSec;
        this.audio.playCountdownBeep(false);
        this.triggerBanner(String(wholeSec), 'HOLD GAS TO REV ENGINE', 1.0);
      }
      if (this.countdownValue <= 0) {
        this.state = 'play';
        this.audio.playCountdownBeep(true);
        this.triggerBanner('GO!', `${this.track.name.toUpperCase()} — 3 LAPS`, 1.1);
        // Optional launch boost if gas held at GO
        if (this.input.gas && this.player) {
          this.player.speed = this.player.maxSpeed * 0.55;
          this.player.boostTimer = 0.65;
          this.player.boostPower = 1.18;
        }
      }
      this.audio.updateContinuousAudio(dt, this.state, this.player);
      return;
    }

    // Active 'play' state simulation
    this.raceTime += dt;

    updatePlayerDrivingPhysics(
      this.player,
      this.input,
      this.karts,
      this.track,
      dt,
      this.raceTime,
      this.audio,
      (m, s, d) => this.triggerBanner(m, s, d),
      (k, kind) => this.spawnKartParticle(k, kind)
    );

    for (const kart of this.karts) {
      if (kart.isPlayer) continue;
      updateRivalRacingLineAI(kart, this.karts, this.track, dt, this.raceTime, this.difficulty);
    }

    resolveKartToKartCollisions(this.karts, this.track, this.audio);
    collectItemBoxPickups(this.track, this.karts, dt, this.audio, this.rng);
    updateRivalItemUsage(this.karts, this.track, this.hazards, dt, this.audio, this.rng);
    updateItemHazardsAndEffects(
      this.karts,
      this.track,
      this.hazards,
      dt,
      this.audio,
      (m, s, d) => this.triggerBanner(m, s, d)
    );

    const standings = computeRaceStandings(this.karts, this.track);

    // Parallax sky tracks player steering & road curvature
    const segIndex = Math.floor(this.player.z / 100) % this.track.totalSegments;
    const seg = this.track.segments[segIndex];
    this.skyOffset += (seg.curve * (this.player.speed / 1200) * 42 + this.player.steerAngle * 25) * dt;

    // Update foreground particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    // Check if player has crossed the finish line after 3 laps
    if (this.player.finished) {
      // Assign projected finish times for any AI rivals still on track
      standings.forEach((k, idx) => {
        k.rank = idx + 1;
        if (!k.finished) {
          const remaining = Math.max(200, TOTAL_LAPS * this.track.trackLength - k.progress);
          k.finishTime = this.raceTime + remaining / Math.max(1600, k.maxSpeed * 0.92);
          k.bestLapTime = k.bestLapTime ?? 24.5 + idx * 0.45;
          k.finished = true;
        }
      });
      this.state = 'end';
      this.populateResultsTable();
    }

    this.audio.updateContinuousAudio(dt, this.state, this.player);
    this.exposeGlobalDebugHandle();
  }

  populateResultsTable() {
    const standings = computeRaceStandings(this.karts, this.track);
    const pRank = this.player ? this.player.rank : 1;
    const suffix = getOrdinalSuffix(pRank);

    if (this.dom.resultsTrophy) {
      this.dom.resultsTrophy.textContent =
        pRank === 1
          ? 'GOLDEN LANTERN TROPHY WINNER'
          : pRank <= 3
            ? 'PODIUM FINISH'
            : 'GRAND PRIX FINISH';
    }
    if (this.dom.resultsHeadline) {
      this.dom.resultsHeadline.textContent =
        pRank === 1 ? '1ST PLACE VICTORY!' : `${pRank}${suffix} PLACE FINISH`;
    }
    if (this.dom.resultsSubline) {
      this.dom.resultsSubline.textContent = `${this.track.name} • ${TOTAL_LAPS} Laps Completed`;
    }

    if (this.dom.resultsTbody) {
      this.dom.resultsTbody.innerHTML = standings
        .map((k) => {
          const ord = `${k.rank}${getOrdinalSuffix(k.rank)}`;
          const totalStr = formatRaceTime(k.finishTime ?? this.raceTime);
          const bestStr = formatRaceTime(k.bestLapTime ?? (k.finishTime ? k.finishTime / 3 : 24.5));
          const status = k.rank === 1 ? 'CHAMPION' : k.rank <= 3 ? 'PODIUM' : 'FINISHED';
          return `<tr class="${k.isPlayer ? 'player-row' : ''}">
            <td>${ord}</td>
            <td><span class="standings-dot" style="background:${k.bodyColor};margin-right:6px"></span>${k.name}</td>
            <td>${k.kartName}</td>
            <td>${totalStr}</td>
            <td>${bestStr}</td>
            <td>${status}</td>
          </tr>`;
        })
        .join('');
    }
  }

  syncHudOverlayElements() {
    const { dom, state, player, track } = this;

    dom.titleScreen?.classList.toggle('hidden', state !== 'title');
    dom.raceHud?.classList.toggle('hidden', !(state === 'grid' || state === 'play' || state === 'paused'));
    dom.pauseOverlay?.classList.toggle('hidden', state !== 'paused');
    dom.resultsScreen?.classList.toggle('hidden', state !== 'end');

    if (state === 'title' || state === 'end') return;

    const rank = player ? player.rank : 1;
    if (dom.posValue) {
      dom.posValue.innerHTML = `${rank}<span id="hud-position-suffix" class="pos-suffix">${getOrdinalSuffix(rank)}</span>`;
    }
    if (dom.lapValue) {
      dom.lapValue.textContent = `LAP ${player ? player.lap : 1}/${TOTAL_LAPS}`;
    }
    if (dom.trackName) {
      dom.trackName.textContent = track.name;
    }

    // Held item / roulette slot
    if (dom.itemSlot && dom.itemIcon && dom.itemName && dom.itemDesc) {
      if (player && player.rouletteTimer > 0) {
        const spec = ITEM_CATALOG[player.rouletteDisplayItem] || ITEM_CATALOG.pepper;
        dom.itemSlot.className = 'item-slot roulette';
        dom.itemIcon.textContent = spec.shortCode;
        dom.itemName.textContent = 'SPINNING...';
        dom.itemDesc.textContent = spec.name;
      } else if (player && player.heldItem) {
        const spec = ITEM_CATALOG[player.heldItem] || ITEM_CATALOG.pepper;
        dom.itemSlot.className = 'item-slot ready';
        dom.itemIcon.textContent = spec.shortCode;
        dom.itemName.textContent = spec.name;
        dom.itemDesc.textContent = spec.description;
      } else {
        dom.itemSlot.className = 'item-slot empty';
        dom.itemIcon.textContent = '--';
        dom.itemName.textContent = 'NO ITEM';
        dom.itemDesc.textContent = 'Drive through glowing item cubes';
      }
    }

    // Timers
    if (dom.timeTotal) dom.timeTotal.textContent = formatRaceTime(this.raceTime);
    if (dom.timeLap) {
      const curLap = player ? Math.max(0, this.raceTime - player.lapStartTime) : 0;
      dom.timeLap.textContent = formatRaceTime(curLap);
    }
    if (dom.timeBest) {
      dom.timeBest.textContent = formatRaceTime(player ? player.bestLapTime : null);
    }

    // Center Banner
    if (dom.banner) {
      const showBanner = this.bannerTimer > 0;
      dom.banner.classList.toggle('hidden', !showBanner);
      if (showBanner) {
        if (dom.bannerMain) dom.bannerMain.textContent = this.bannerMain;
        if (dom.bannerSub) dom.bannerSub.textContent = this.bannerSub;
      }
    }

    // Live Standings list
    if (dom.standingsList) {
      const standings = computeRaceStandings(this.karts, this.track);
      dom.standingsList.innerHTML = standings
        .map(
          (k) => `<li class="standings-row ${k.isPlayer ? 'is-player' : ''}">
            <div class="standings-left">
              <span class="standings-rank">${k.rank}.</span>
              <span class="standings-dot" style="background:${k.bodyColor}"></span>
              <span>${k.shortName}</span>
            </div>
            <span class="standings-tag">L${k.lap}/${TOTAL_LAPS}</span>
          </li>`
        )
        .join('');
    }
  }

  usePlayerItem() {
    if (this.state !== 'play' || !this.player) return;
    activateHeldItem(
      this.player,
      this.karts,
      this.track,
      this.hazards,
      this.audio,
      (m, s, d) => this.triggerBanner(m, s, d)
    );
  }

  togglePauseState() {
    if (this.state === 'play' || this.state === 'grid') {
      this.previousRaceState = this.state;
      this.state = 'paused';
    } else if (this.state === 'paused') {
      this.state = this.previousRaceState || 'play';
    }
    this.syncHudOverlayElements();
    this.exposeGlobalDebugHandle();
  }

  bindKeyboardAndTouchControls() {
    const keyMap = {
      ArrowUp: 'gas',
      KeyW: 'gas',
      ArrowDown: 'brake',
      KeyS: 'brake',
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ShiftLeft: 'drift',
      ShiftRight: 'drift',
    };

    window.addEventListener('keydown', (e) => {
      this.audio.ensureUnlocked();

      if (e.code in keyMap) {
        this.input[keyMap[e.code]] = true;
      }

      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        this.usePlayerItem();
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        this.togglePauseState();
      } else if (e.code === 'KeyM') {
        const muted = this.audio.toggleMute();
        if (this.dom.btnMute) {
          this.dom.btnMute.textContent = muted ? 'SOUND: OFF (M)' : 'SOUND: ON (M)';
        }
      } else if (e.code === 'KeyR') {
        if (this.state !== 'title') {
          this.startRaceSession(this.selectedTrackId, this.difficulty);
        }
      } else if (e.code === 'Enter') {
        if (this.state === 'title' || this.state === 'end') {
          this.startRaceSession(this.selectedTrackId, this.difficulty);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code in keyMap) {
        this.input[keyMap[e.code]] = false;
      }
    });

    // Menu & HUD buttons
    this.dom.trackBtnCanyon?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      this.setTrack('canyon');
    });
    this.dom.trackBtnHarbor?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      this.setTrack('harbor');
    });
    this.dom.diffBtnCasual?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      this.setDifficulty('casual');
    });
    this.dom.diffBtnPro?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      this.setDifficulty('pro');
    });
    this.dom.btnStartRace?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      this.startRaceSession(this.selectedTrackId, this.difficulty);
    });
    this.dom.itemCard?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      this.usePlayerItem();
    });
    this.dom.btnMute?.addEventListener('click', () => {
      this.audio.ensureUnlocked();
      const muted = this.audio.toggleMute();
      this.dom.btnMute.textContent = muted ? 'SOUND: OFF (M)' : 'SOUND: ON (M)';
    });
    this.dom.btnPause?.addEventListener('click', () => this.togglePauseState());
    this.dom.btnRestart?.addEventListener('click', () =>
      this.startRaceSession(this.selectedTrackId, this.difficulty)
    );
    this.dom.btnResumeRace?.addEventListener('click', () => this.togglePauseState());
    this.dom.btnPauseRestart?.addEventListener('click', () =>
      this.startRaceSession(this.selectedTrackId, this.difficulty)
    );
    this.dom.btnPauseMenu?.addEventListener('click', () => {
      this.state = 'title';
      this.syncHudOverlayElements();
      this.exposeGlobalDebugHandle();
    });
    this.dom.btnRaceAgain?.addEventListener('click', () =>
      this.startRaceSession(this.selectedTrackId, this.difficulty)
    );
    this.dom.btnChangeTrack?.addEventListener('click', () => {
      this.state = 'title';
      this.syncHudOverlayElements();
      this.exposeGlobalDebugHandle();
    });

    // Touch / pointer hold buttons
    const touchBtns = document.querySelectorAll('.touch-btn');
    touchBtns.forEach((btn) => {
      const action = btn.getAttribute('data-action');
      if (!action) return;

      const press = (ev) => {
        ev.preventDefault();
        this.audio.ensureUnlocked();
        btn.classList.add('pressed');
        if (action === 'item') {
          this.usePlayerItem();
        } else if (action in this.input) {
          this.input[action] = true;
        }
      };

      const release = (ev) => {
        ev.preventDefault();
        btn.classList.remove('pressed');
        if (action in this.input) {
          this.input[action] = false;
        }
      };

      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);
    });
  }

  exposeGlobalDebugHandle() {
    window.__game = {
      state: this.state,
      track: this.track.id,
      difficulty: this.difficulty,
      lap: this.player ? this.player.lap : 1,
      totalLaps: TOTAL_LAPS,
      position: this.player ? this.player.rank : 1,
      speedKmh: this.player ? Math.round((Math.max(0, this.player.speed) / 2520) * 185) : 0,
      heldItem: this.player ? this.player.heldItem : null,
      kartsCount: this.karts.length,
    };
  }
}

const canvas = document.getElementById('race-canvas');
const game = new LanternGrandPrixGame(canvas);

// Render initial frame immediately and mark __shotReady = true for deterministic screenshots
renderRaceFrame(game.ctx, game);
game.syncHudOverlayElements();
game.exposeGlobalDebugHandle();
window.__shotReady = true;

let lastFrameTime = performance.now();
const FIXED_STEP = 1 / 60;
let accumulator = 0;

function animationFrameLoop(now) {
  const frameDt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  if (!game.shotConfig.shot) {
    accumulator += frameDt;
    while (accumulator >= FIXED_STEP) {
      game.updateGameSimulationStep(FIXED_STEP);
      accumulator -= FIXED_STEP;
    }
    game.syncHudOverlayElements();
  }

  renderRaceFrame(game.ctx, game);
  requestAnimationFrame(animationFrameLoop);
}

requestAnimationFrame(animationFrameLoop);
