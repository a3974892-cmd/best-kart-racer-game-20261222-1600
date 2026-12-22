import {
  SEGMENT_LENGTH,
  TOTAL_LAPS,
  getSegmentAtZ,
  relativeTrackDelta,
  sampleShortcutLane,
  wrapTrackDistance,
} from './tracks.js';

export const RACER_ROSTER = [
  {
    id: 'player',
    name: 'YOU (SOLARIS)',
    shortName: 'YOU',
    kartName: 'Solaris GT',
    isPlayer: true,
    bodyColor: '#ef4444',
    trimColor: '#fbbf24',
    helmetColor: '#fef08a',
    visorColor: '#0f172a',
    number: 1,
    skill: 1.0,
    aggression: 0.5,
  },
  {
    id: 'kiko',
    name: 'Kiko Blaze',
    shortName: 'KIKO',
    kartName: 'Comet X9',
    isPlayer: false,
    bodyColor: '#06b6d4',
    trimColor: '#fde047',
    helmetColor: '#ecfeff',
    visorColor: '#083344',
    number: 7,
    skill: 0.99,
    aggression: 0.78,
  },
  {
    id: 'vex',
    name: 'Vex Volt',
    shortName: 'VEX',
    kartName: 'Phantom V',
    isPlayer: false,
    bodyColor: '#a855f7',
    trimColor: '#38bdf8',
    helmetColor: '#f3e8ff',
    visorColor: '#3b0764',
    number: 4,
    skill: 0.97,
    aggression: 0.72,
  },
  {
    id: 'sora',
    name: 'Sora Drift',
    shortName: 'SORA',
    kartName: 'Jade Apex',
    isPlayer: false,
    bodyColor: '#10b981',
    trimColor: '#f8fafc',
    helmetColor: '#d1fae5',
    visorColor: '#064e3b',
    number: 12,
    skill: 0.95,
    aggression: 0.58,
  },
  {
    id: 'mako',
    name: 'Mako Tide',
    shortName: 'MAKO',
    kartName: 'Marlin RS',
    isPlayer: false,
    bodyColor: '#3b82f6',
    trimColor: '#f43f5e',
    helmetColor: '#dbeafe',
    visorColor: '#1e3a8a',
    number: 9,
    skill: 0.93,
    aggression: 0.64,
  },
  {
    id: 'zia',
    name: 'Zia Spark',
    shortName: 'ZIA',
    kartName: 'Sunburst 8',
    isPlayer: false,
    bodyColor: '#f97316',
    trimColor: '#fef08a',
    helmetColor: '#ffedd5',
    visorColor: '#7c2d12',
    number: 8,
    skill: 0.91,
    aggression: 0.55,
  },
  {
    id: 'taro',
    name: 'Taro Gale',
    shortName: 'TARO',
    kartName: 'Vector Lime',
    isPlayer: false,
    bodyColor: '#84cc16',
    trimColor: '#1e293b',
    helmetColor: '#ecfccb',
    visorColor: '#365314',
    number: 5,
    skill: 0.89,
    aggression: 0.48,
  },
  {
    id: 'nyx',
    name: 'Nyx Nova',
    shortName: 'NYX',
    kartName: 'Starlight Z',
    isPlayer: false,
    bodyColor: '#ec4899',
    trimColor: '#fde047',
    helmetColor: '#fce7f3',
    visorColor: '#831843',
    number: 11,
    skill: 0.87,
    aggression: 0.52,
  },
];

export function createStartingGrid(track, difficulty = 'casual') {
  const baseMaxSpeed = difficulty === 'pro' ? 2750 : 2520;
  // Place karts in 4 rows of 2 staggered columns right behind/across the start gantry
  // Player starts in slot 7 (row 4 left) so all 7 rivals are visible ahead on the grid
  const gridOrder = ['kiko', 'vex', 'sora', 'mako', 'zia', 'taro', 'nyx', 'player'];

  const karts = gridOrder.map((id, gridIdx) => {
    const spec = RACER_ROSTER.find((r) => r.id === id) || RACER_ROSTER[0];
    const row = Math.floor(gridIdx / 2); // 0 is front row, 3 is back row
    const col = gridIdx % 2;
    const startZ = (9 - row * 1.65 - col * 0.45) * SEGMENT_LENGTH;
    const lateralX = col === 0 ? -0.42 : 0.42;

    return {
      ...spec,
      gridIndex: gridIdx,
      z: wrapTrackDistance(startZ, track.trackLength),
      x: lateralX,
      yOffset: 0,
      speed: 0,
      maxSpeed: spec.isPlayer ? baseMaxSpeed : baseMaxSpeed * (0.93 + spec.skill * 0.06),
      accel: spec.isPlayer ? 1320 : 1220,
      steerInput: 0,
      steerAngle: 0,
      driftDir: 0,
      driftCharge: 0,
      driftTier: 0,
      boostTimer: 0,
      boostPower: 1.0,
      slipstreamCharge: 0,
      shieldTimer: 0,
      lightningTimer: 0,
      spinTimer: 0,
      spinImmunityTimer: 0,
      spinAngle: 0,
      offRoad: false,
      inShortcut: false,
      heldItem: null,
      pendingItem: null,
      rouletteTimer: 0,
      rouletteTick: 0,
      rouletteDisplayItem: 'pepper',
      lap: 1,
      lapsCompleted: 0,
      totalDistance: startZ,
      progress: startZ,
      rank: gridIdx + 1,
      lapStartTime: 0,
      currentLapTime: 0,
      bestLapTime: null,
      finishTime: null,
      finished: false,
      aiLaneOffset: (col === 0 ? -0.25 : 0.25) + (gridIdx - 3.5) * 0.04,
      aiLaneTimer: 1.2 + gridIdx * 0.35,
      aiItemDelay: 1.4,
      screenShake: 0,
    };
  });

  computeRaceStandings(karts, track);
  return karts;
}

export function updatePlayerDrivingPhysics(
  player,
  input,
  karts,
  track,
  dt,
  raceTime,
  audio,
  triggerBanner,
  spawnParticles
) {
  if (player.finished) {
    // Cruise autonomously after crossing the finish line
    updateRivalRacingLineAI(player, karts, track, dt, raceTime, 'casual');
    return;
  }

  if (player.spinImmunityTimer > 0) player.spinImmunityTimer = Math.max(0, player.spinImmunityTimer - dt);
  if (player.shieldTimer > 0) player.shieldTimer = Math.max(0, player.shieldTimer - dt);
  if (player.lightningTimer > 0) player.lightningTimer = Math.max(0, player.lightningTimer - dt);
  if (player.screenShake > 0) player.screenShake = Math.max(0, player.screenShake - dt * 4);

  const seg = getSegmentAtZ(track, player.z);
  const { inShortcut, onShortcutBoost } = sampleShortcutLane(track, seg.index, player.x);
  player.inShortcut = inShortcut;

  // Trigger pad boost on main road or shortcut corridor
  const onMainPad = seg.hasBoostPad && Math.abs(player.x) < 0.72;
  if ((onMainPad || onShortcutBoost) && player.boostTimer < 0.4) {
    player.boostTimer = 1.15;
    player.boostPower = 1.24;
    player.speed = Math.max(player.speed, player.maxSpeed * 1.16);
    if (audio) audio.playBoostWhooshSound();
    if (onShortcutBoost && triggerBanner) {
      triggerBanner('SHORTCUT BOOST!', track.shortcut.name.toUpperCase(), 0.9);
    }
  }

  if (player.boostTimer > 0) {
    player.boostTimer = Math.max(0, player.boostTimer - dt);
    if (player.boostTimer === 0) player.boostPower = 1.0;
  }

  // Handle spin-out state
  if (player.spinTimer > 0) {
    player.spinTimer = Math.max(0, player.spinTimer - dt);
    player.spinAngle += dt * 16.0;
    player.speed = Math.max(0, player.speed - player.accel * 1.4 * dt);
    advanceKartAlongTrack(player, track, dt, raceTime, audio, triggerBanner);
    return;
  }
  player.spinAngle = 0;

  // Slipstream check behind any rival ahead
  let drafting = false;
  for (const rival of karts) {
    if (rival.id === player.id) continue;
    const dz = relativeTrackDelta(player.z, rival.z, track.trackLength);
    if (dz > SEGMENT_LENGTH * 1.2 && dz < SEGMENT_LENGTH * 6.5 && Math.abs(rival.x - player.x) < 0.28) {
      drafting = true;
      break;
    }
  }
  if (drafting && player.speed > player.maxSpeed * 0.55) {
    player.slipstreamCharge = Math.min(1.2, player.slipstreamCharge + dt);
    if (player.slipstreamCharge >= 0.95 && player.boostTimer < 0.25) {
      player.boostTimer = 0.85;
      player.boostPower = 1.16;
      player.slipstreamCharge = 0;
      if (triggerBanner) triggerBanner('SLIPSTREAM SURGE!', 'DRAFTING SPEED BONUS', 0.8);
    }
  } else {
    player.slipstreamCharge = Math.max(0, player.slipstreamCharge - dt * 0.6);
  }

  // Determine effective top speed
  const isOffRoad = Math.abs(player.x) > 1.04 && !inShortcut;
  player.offRoad = isOffRoad;

  let topSpeed = player.maxSpeed;
  if (player.boostTimer > 0) {
    topSpeed *= player.boostPower;
  } else if (isOffRoad) {
    topSpeed *= 0.64;
  }
  if (player.lightningTimer > 0) {
    topSpeed *= 0.72;
  }

  // Longitudinal acceleration / braking / reverse
  if (input.gas) {
    const boostAccel = player.boostTimer > 0 ? player.accel * 1.8 : player.accel;
    player.speed += boostAccel * dt;
  } else if (input.brake) {
    if (player.speed > 40) {
      player.speed -= player.accel * 2.1 * dt;
    } else {
      player.speed = Math.max(-520, player.speed - player.accel * 0.9 * dt);
    }
  } else {
    // Natural rolling drag
    const drag = isOffRoad ? 1150 : 540;
    if (player.speed > 0) player.speed = Math.max(0, player.speed - drag * dt);
    else if (player.speed < 0) player.speed = Math.min(0, player.speed + drag * dt);
  }

  if (player.speed > topSpeed) {
    player.speed = Math.max(topSpeed, player.speed - player.accel * 1.6 * dt);
  }

  // Steering & Power-Drift mechanics
  const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  player.steerInput = steerDir;
  const speedRatio = Math.min(1.25, Math.abs(player.speed) / player.maxSpeed);

  if (input.drift && Math.abs(player.speed) > player.maxSpeed * 0.45) {
    if (player.driftDir === 0 && steerDir !== 0) {
      player.driftDir = steerDir;
      player.driftCharge = 0;
    }
    if (player.driftDir !== 0) {
      player.driftCharge += dt * (steerDir === player.driftDir ? 1.25 : 0.75);
      player.driftTier = player.driftCharge >= 1.05 ? 2 : player.driftCharge >= 0.38 ? 1 : 0;
      if (spawnParticles) {
        spawnParticles(player, player.driftTier === 2 ? 'goldSpark' : 'blueSpark');
      }
    }
  } else {
    if (player.driftDir !== 0) {
      if (player.driftTier >= 2) {
        player.boostTimer = Math.max(player.boostTimer, 1.65);
        player.boostPower = 1.28;
        player.speed = Math.max(player.speed, player.maxSpeed * 1.2);
        if (audio) audio.playBoostWhooshSound();
        if (triggerBanner) triggerBanner('ULTRA DRIFT BOOST!', 'GOLD SPARK TURBO RELEASED', 1.0);
      } else if (player.driftTier === 1) {
        player.boostTimer = Math.max(player.boostTimer, 0.95);
        player.boostPower = 1.18;
        player.speed = Math.max(player.speed, player.maxSpeed * 1.12);
        if (audio) audio.playBoostWhooshSound();
      }
      player.driftDir = 0;
      player.driftCharge = 0;
      player.driftTier = 0;
    }
  }

  const effectiveSteer =
    player.driftDir !== 0 ? player.driftDir * 0.85 + steerDir * 0.45 : steerDir;
  player.steerAngle = effectiveSteer;

  const turnRate = player.driftDir !== 0 ? 2.15 : 1.78;
  player.x += effectiveSteer * turnRate * Math.max(0.25, speedRatio) * dt;

  // Centrifugal curve force pushes kart outward on corners
  const centrifugal = seg.curve * 0.24 * speedRatio * speedRatio;
  player.x -= centrifugal * dt;

  // Off-road dust & roadside prop collision check
  if (isOffRoad && Math.abs(player.speed) > 350 && spawnParticles) {
    spawnParticles(player, 'dust');
    player.screenShake = Math.max(player.screenShake, 0.18);
  }

  // Roadside prop collision bounce
  for (const sp of seg.sprites) {
    if (Math.abs(player.x - sp.x) < 0.22 && Math.abs(sp.x) > 1.15) {
      player.speed *= 0.62;
      player.x = sp.x > 0 ? sp.x - 0.28 : sp.x + 0.28;
      player.screenShake = 0.55;
      if (audio) audio.playCrashThudSound();
      break;
    }
  }

  player.x = Math.max(-1.95, Math.min(1.95, player.x));

  if (player.boostTimer > 0 && spawnParticles) {
    spawnParticles(player, 'flame');
  }

  advanceKartAlongTrack(player, track, dt, raceTime, audio, triggerBanner);
}

export function updateRivalRacingLineAI(kart, karts, track, dt, raceTime, difficulty = 'casual') {
  if (kart.spinImmunityTimer > 0) kart.spinImmunityTimer = Math.max(0, kart.spinImmunityTimer - dt);
  if (kart.shieldTimer > 0) kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  if (kart.lightningTimer > 0) kart.lightningTimer = Math.max(0, kart.lightningTimer - dt);
  if (kart.boostTimer > 0) {
    kart.boostTimer = Math.max(0, kart.boostTimer - dt);
    if (kart.boostTimer === 0) kart.boostPower = 1.0;
  }

  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    kart.spinAngle += dt * 15.0;
    kart.speed = Math.max(0, kart.speed - kart.accel * 1.4 * dt);
    advanceKartAlongTrack(kart, track, dt, raceTime, null, null);
    return;
  }
  kart.spinAngle = 0;

  const seg = getSegmentAtZ(track, kart.z);
  const lookAheadSeg = getSegmentAtZ(track, kart.z + SEGMENT_LENGTH * 8);

  // Periodically adjust personal racing line offset
  kart.aiLaneTimer -= dt;
  if (kart.aiLaneTimer <= 0) {
    kart.aiLaneTimer = 1.5 + (kart.number % 4) * 0.45;
    const apexTarget = Math.max(-0.68, Math.min(0.68, -lookAheadSeg.curve * 0.16));
    kart.aiLaneOffset = apexTarget + ((kart.gridIndex % 3) - 1) * 0.18;
  }

  let desiredX = kart.aiLaneOffset;

  // Skilled Pro AI can take the shortcut lane
  if (
    difficulty === 'pro' &&
    kart.skill >= 0.96 &&
    seg.index >= track.shortcut.startSeg - 8 &&
    seg.index <= track.shortcut.endSeg
  ) {
    desiredX = track.shortcut.xCenter;
  }

  // Overtake steering around slower karts directly ahead
  for (const other of karts) {
    if (other.id === kart.id) continue;
    const dz = relativeTrackDelta(kart.z, other.z, track.trackLength);
    if (dz > 0 && dz < SEGMENT_LENGTH * 3.8 && Math.abs(other.x - kart.x) < 0.28) {
      desiredX = other.x > 0 ? other.x - 0.45 : other.x + 0.45;
      break;
    }
  }

  const dx = desiredX - kart.x;
  kart.steerAngle = Math.max(-1, Math.min(1, dx * 2.6));
  kart.x += kart.steerAngle * 1.45 * dt;
  kart.x = Math.max(-1.65, Math.min(1.65, kart.x));

  // Mild rubber-banding relative to player (never teleporting)
  const player = karts.find((k) => k.isPlayer);
  let rubberBand = 1.0;
  if (player && !kart.finished) {
    const gap = player.progress - kart.progress;
    const normGap = gap / track.trackLength;
    const bandStrength = difficulty === 'pro' ? 0.1 : 0.08;
    rubberBand = Math.max(0.91, Math.min(1.09, 1.0 + normGap * bandStrength));
  }

  const cornerSlowdown = Math.abs(lookAheadSeg.curve) > 2.6 ? 0.93 : 1.0;
  let targetSpeed = kart.maxSpeed * rubberBand * cornerSlowdown;
  if (kart.boostTimer > 0) targetSpeed *= kart.boostPower;
  if (kart.lightningTimer > 0) targetSpeed *= 0.72;
  if (kart.finished) targetSpeed *= 0.75;

  if (kart.speed < targetSpeed) {
    kart.speed = Math.min(targetSpeed, kart.speed + kart.accel * dt);
  } else {
    kart.speed = Math.max(targetSpeed, kart.speed - kart.accel * 1.2 * dt);
  }

  advanceKartAlongTrack(kart, track, dt, raceTime, null, null);
}

function advanceKartAlongTrack(kart, track, dt, raceTime, audio, triggerBanner) {
  const prevZ = kart.z;
  const deltaZ = kart.speed * dt;
  kart.totalDistance += deltaZ;
  kart.z = wrapTrackDistance(kart.z + deltaZ, track.trackLength);

  // Detect lap crossing forward across segment 0
  if (deltaZ > 0 && prevZ > track.trackLength * 0.75 && kart.z < track.trackLength * 0.25) {
    kart.lapsCompleted += 1;
    const lapTime = Math.max(5.0, raceTime - kart.lapStartTime);
    kart.currentLapTime = lapTime;
    if (kart.bestLapTime === null || lapTime < kart.bestLapTime) {
      kart.bestLapTime = lapTime;
    }
    kart.lapStartTime = raceTime;

    if (kart.lapsCompleted >= TOTAL_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = raceTime;
      kart.lap = TOTAL_LAPS;
      if (kart.isPlayer && audio) {
        audio.playFinishFanfare();
      }
    } else {
      kart.lap = Math.min(TOTAL_LAPS, kart.lapsCompleted + 1);
      if (kart.isPlayer && triggerBanner) {
        triggerBanner(
          kart.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${kart.lap} / ${TOTAL_LAPS}`,
          `LAST LAP: ${formatRaceTime(lapTime)}`,
          1.35
        );
      }
    }
  } else if (deltaZ < 0 && prevZ < track.trackLength * 0.25 && kart.z > track.trackLength * 0.75) {
    kart.lapsCompleted = Math.max(0, kart.lapsCompleted - 1);
  }

  kart.progress = kart.lapsCompleted * track.trackLength + kart.z;
}

export function resolveKartToKartCollisions(karts, track, audio) {
  const n = karts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = karts[i];
      const b = karts[j];
      const dz = relativeTrackDelta(a.z, b.z, track.trackLength);
      const dx = b.x - a.x;

      if (Math.abs(dz) < SEGMENT_LENGTH * 0.78 && Math.abs(dx) < 0.26) {
        const pushX = dx >= 0 ? 0.09 : -0.09;
        a.x = Math.max(-1.9, Math.min(1.9, a.x - pushX));
        b.x = Math.max(-1.9, Math.min(1.9, b.x + pushX));

        // Transfer a bit of momentum from rear kart to front kart
        if (dz > 0 && a.speed > b.speed) {
          const avg = (a.speed + b.speed) * 0.5;
          a.speed = avg * 0.94;
          b.speed = avg * 1.04;
        } else if (dz <= 0 && b.speed > a.speed) {
          const avg = (a.speed + b.speed) * 0.5;
          b.speed = avg * 0.94;
          a.speed = avg * 1.04;
        }

        if ((a.isPlayer || b.isPlayer) && audio) {
          audio.playCrashThudSound();
        }
      }
    }
  }
}

export function computeRaceStandings(karts, track) {
  for (const k of karts) {
    k.progress = k.lapsCompleted * track.trackLength + k.z;
  }
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    }
    if (a.finished !== b.finished) {
      return a.finished ? -1 : 1;
    }
    return b.progress - a.progress;
  });

  sorted.forEach((kart, idx) => {
    kart.rank = idx + 1;
  });
  return sorted;
}

export function formatRaceTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '--:--.--';
  }
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function getOrdinalSuffix(rank) {
  if (rank === 1) return 'ST';
  if (rank === 2) return 'ND';
  if (rank === 3) return 'RD';
  return 'TH';
}
