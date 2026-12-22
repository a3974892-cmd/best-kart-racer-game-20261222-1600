import { computeRaceStandings } from './karts.js';
import { SEGMENT_LENGTH } from './tracks.js';

export function createSeededRandom(seed = 1) {
  let s = (Number(seed) || 1) >>> 0;
  if (s === 0) s = 1;
  return function nextRandom() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function parseShotQueryConfig(searchString = window.location.search) {
  const params = new URLSearchParams(searchString);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') ?? '1') || 1;
  const track = params.get('track');
  return {
    shot: shot ? shot.toLowerCase() : null,
    seed,
    track: track === 'harbor' || track === 'canyon' ? track : null,
  };
}

export function setupDeterministicShotState(game, shotConfig) {
  const { shot } = shotConfig;
  if (!shot) return false;

  if (shot === 'start') {
    game.setTrack(shotConfig.track || 'canyon');
    game.state = 'title';
    game.raceTime = 6.5;
    game.skyOffset = 140;
    if (game.player) {
      game.player.z = 14 * SEGMENT_LENGTH;
      game.player.x = 0;
    }
    return true;
  }

  if (shot === 'grid') {
    game.startRaceSession(shotConfig.track || 'canyon', game.difficulty);
    game.state = 'grid';
    game.countdownValue = 2.4;
    game.raceTime = 0.6;
    game.triggerBanner('3', 'ENGINES REVVING ON THE STARTING GRID', 3.0);
    return true;
  }

  if (shot === 'play') {
    game.startRaceSession(shotConfig.track || 'canyon', 'pro');
    game.state = 'play';
    game.countdownValue = 0;
    game.bannerTimer = 0;
    game.raceTime = 46.84;
    game.skyOffset = 420;

    const L = game.track.trackLength;
    const baseZ = 18.2 * SEGMENT_LENGTH;

    // Position player on Lap 2/3 in 2nd place chasing the leader into item boxes at seg 22
    const placements = [
      { id: 'kiko', z: baseZ + 3.1 * SEGMENT_LENGTH, x: 0.34, speed: 2480, lap: 2, lapsCompleted: 1 },
      { id: 'player', z: baseZ, x: -0.16, speed: 2680, lap: 2, lapsCompleted: 1 },
      { id: 'vex', z: baseZ + 1.65 * SEGMENT_LENGTH, x: -0.48, speed: 2410, lap: 2, lapsCompleted: 1, shield: 5.0 },
      { id: 'sora', z: baseZ + 5.2 * SEGMENT_LENGTH, x: -0.12, speed: 2390, lap: 1, lapsCompleted: 0 },
      { id: 'mako', z: baseZ + 6.8 * SEGMENT_LENGTH, x: 0.46, speed: 2350, lap: 1, lapsCompleted: 0 },
      { id: 'zia', z: baseZ - 2.5 * SEGMENT_LENGTH, x: 0.25, speed: 2320, lap: 2, lapsCompleted: 1 },
      { id: 'taro', z: baseZ - 5.0 * SEGMENT_LENGTH, x: -0.35, speed: 2290, lap: 2, lapsCompleted: 1 },
      { id: 'nyx', z: baseZ - 8.0 * SEGMENT_LENGTH, x: 0.15, speed: 2250, lap: 2, lapsCompleted: 1 },
    ];

    for (const p of placements) {
      const kart = game.karts.find((k) => k.id === p.id);
      if (!kart) continue;
      kart.z = p.z;
      kart.x = p.x;
      kart.speed = p.speed;
      kart.lap = p.lap;
      kart.lapsCompleted = p.lapsCompleted;
      kart.totalDistance = p.lapsCompleted * L + p.z;
      kart.progress = kart.totalDistance;
      kart.lapStartTime = 24.18;
      kart.bestLapTime = 24.18;
      if (p.shield) kart.shieldTimer = p.shield;
    }

    if (game.player) {
      game.player.heldItem = 'pepper';
      game.player.boostTimer = 1.1;
      game.player.boostPower = 1.26;
      game.player.driftDir = 1;
      game.player.driftTier = 2;
      game.player.steerAngle = 0.45;
    }

    // Place an oil slick hazard ahead on the asphalt
    game.hazards = [
      {
        id: 'shot-oil-1',
        type: 'oil',
        z: baseZ + 2.35 * SEGMENT_LENGTH,
        x: 0.06,
        ownerId: 'kiko',
        graceTimer: 0,
        ttl: 15,
      },
    ];

    computeRaceStandings(game.karts, game.track);
    return true;
  }

  if (shot === 'end') {
    game.startRaceSession(shotConfig.track || 'harbor', 'pro');
    game.state = 'end';
    game.raceTime = 71.42;
    game.skyOffset = 680;
    const L = game.track.trackLength;

    const finishOrder = [
      { id: 'player', finishTime: 71.42, bestLap: 22.84 },
      { id: 'kiko', finishTime: 72.15, bestLap: 23.12 },
      { id: 'vex', finishTime: 73.08, bestLap: 23.45 },
      { id: 'sora', finishTime: 74.22, bestLap: 23.89 },
      { id: 'mako', finishTime: 75.64, bestLap: 24.18 },
      { id: 'zia', finishTime: 76.91, bestLap: 24.52 },
      { id: 'taro', finishTime: 78.35, bestLap: 25.04 },
      { id: 'nyx', finishTime: 79.88, bestLap: 25.41 },
    ];

    finishOrder.forEach((entry, idx) => {
      const kart = game.karts.find((k) => k.id === entry.id);
      if (!kart) return;
      kart.lapsCompleted = 3;
      kart.lap = 3;
      kart.finished = true;
      kart.finishTime = entry.finishTime;
      kart.bestLapTime = entry.bestLap;
      kart.z = (11 + idx * 1.2) * SEGMENT_LENGTH;
      kart.progress = 3 * L + (8 - idx) * 100;
      kart.rank = idx + 1;
    });

    computeRaceStandings(game.karts, game.track);
    game.populateResultsTable();
    return true;
  }

  return false;
}
