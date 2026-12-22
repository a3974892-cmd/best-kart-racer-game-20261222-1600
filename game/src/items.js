import { SEGMENT_LENGTH, getSegmentAtZ, relativeTrackDelta, wrapTrackDistance } from './tracks.js';

export const ITEM_CATALOG = {
  pepper: {
    id: 'pepper',
    name: 'TURBO PEPPER',
    shortCode: 'PEP',
    badgeColor: '#fb923c',
    description: 'High-velocity twin flame boost + off-road grip',
  },
  shield: {
    id: 'shield',
    name: 'BUBBLE SHIELD',
    shortCode: 'SHD',
    badgeColor: '#38bdf8',
    description: 'Energy dome blocks 1 oil slick or lightning hit',
  },
  oil: {
    id: 'oil',
    name: 'OIL SLICK',
    shortCode: 'OIL',
    badgeColor: '#a855f7',
    description: 'Drop behind your kart to spin out tailgaters',
  },
  bell: {
    id: 'bell',
    name: 'THUNDER BELL',
    shortCode: 'zap',
    badgeColor: '#facc15',
    description: 'Calls lightning on all leaders ahead of you',
  },
};

export const ITEM_KEYS = ['pepper', 'shield', 'oil', 'bell'];

export function rollComebackItem(rank, rng = Math.random) {
  const r = rng();
  // Leaders get defensive items; trailing karts get strong comeback items
  if (rank <= 2) {
    if (r < 0.48) return 'oil';
    if (r < 0.84) return 'shield';
    return 'pepper';
  }
  if (rank <= 5) {
    if (r < 0.42) return 'pepper';
    if (r < 0.68) return 'shield';
    if (r < 0.86) return 'oil';
    return 'bell';
  }
  if (r < 0.46) return 'pepper';
  if (r < 0.82) return 'bell';
  return 'shield';
}

export function collectItemBoxPickups(track, karts, dt, audio, rng = Math.random) {
  // Tick down item box respawn timers
  for (const seg of track.segments) {
    for (const box of seg.itemBoxes) {
      box.bobPhase += dt * 4.2;
      if (box.cooldown > 0) {
        box.cooldown = Math.max(0, box.cooldown - dt);
      }
    }
  }

  for (const kart of karts) {
    if (kart.finished) continue;

    // Advance item roulette if currently spinning
    if (kart.rouletteTimer > 0) {
      kart.rouletteTimer = Math.max(0, kart.rouletteTimer - dt);
      kart.rouletteTick += dt;
      if (kart.rouletteTick >= 0.08) {
        kart.rouletteTick = 0;
        const nextIdx = (ITEM_KEYS.indexOf(kart.rouletteDisplayItem) + 1) % ITEM_KEYS.length;
        kart.rouletteDisplayItem = ITEM_KEYS[nextIdx];
      }
      if (kart.rouletteTimer === 0 && kart.pendingItem) {
        kart.heldItem = kart.pendingItem;
        kart.pendingItem = null;
      }
    }

    if (kart.heldItem || kart.rouletteTimer > 0) continue;

    const seg = getSegmentAtZ(track, kart.z);
    if (!seg || seg.itemBoxes.length === 0) continue;

    for (const box of seg.itemBoxes) {
      if (box.cooldown > 0) continue;
      if (Math.abs(kart.x - box.x) < 0.23) {
        box.cooldown = 4.5;
        kart.pendingItem = rollComebackItem(kart.rank || 4, rng);
        kart.rouletteTimer = kart.isPlayer ? 0.85 : 0.45;
        kart.rouletteTick = 0;
        kart.rouletteDisplayItem = ITEM_KEYS[Math.floor(rng() * ITEM_KEYS.length)];
        if (kart.isPlayer && audio) {
          audio.playItemPickupChime();
        }
        break;
      }
    }
  }
}

export function activateHeldItem(kart, karts, track, hazards, audio, triggerBanner) {
  // If player presses use while roulette is nearly done, snap-finish it
  if (!kart.heldItem && kart.rouletteTimer > 0 && kart.pendingItem) {
    kart.heldItem = kart.pendingItem;
    kart.pendingItem = null;
    kart.rouletteTimer = 0;
  }

  const itemKey = kart.heldItem;
  if (!itemKey) return false;
  kart.heldItem = null;

  if (itemKey === 'pepper') {
    kart.boostTimer = Math.max(kart.boostTimer, 2.5);
    kart.boostPower = 1.34;
    kart.speed = Math.max(kart.speed, kart.maxSpeed * 1.24);
    if (kart.isPlayer) {
      kart.screenShake = Math.max(kart.screenShake || 0, 0.45);
      if (audio) audio.playBoostWhooshSound();
      if (triggerBanner) triggerBanner('TURBO PEPPER!', 'MAXIMUM AFTERBURNER BOOST', 1.2);
    }
    return true;
  }

  if (itemKey === 'shield') {
    kart.shieldTimer = 9.0;
    if (kart.isPlayer) {
      if (audio) audio.playItemPickupChime();
      if (triggerBanner) triggerBanner('BUBBLE SHIELD', 'PROTECTED AGAINST NEXT HIT', 1.2);
    }
    return true;
  }

  if (itemKey === 'oil') {
    const dropZ = wrapTrackDistance(kart.z - SEGMENT_LENGTH * 1.8, track.trackLength);
    hazards.push({
      id: `oil-${Date.now()}-${Math.random()}`,
      type: 'oil',
      z: dropZ,
      x: kart.x,
      ownerId: kart.id,
      graceTimer: 0.65,
      ttl: 18.0,
    });
    if (kart.isPlayer) {
      if (audio) audio.playCrashThudSound();
      if (triggerBanner) triggerBanner('OIL SLICK DROPPED!', 'WATCH RIVALS SPIN BEHIND YOU', 1.1);
    }
    return true;
  }

  if (itemKey === 'bell') {
    let struckCount = 0;
    for (const target of karts) {
      if (target.id === kart.id || target.finished) continue;
      if (target.progress > kart.progress) {
        struckCount++;
        if (target.shieldTimer > 0) {
          target.shieldTimer = 0;
        } else {
          target.lightningTimer = 2.6;
          target.spinTimer = Math.max(target.spinTimer, 0.65);
          target.speed *= 0.58;
        }
      }
    }
    if (audio && (kart.isPlayer || struckCount > 0)) {
      audio.playThunderBellStrike();
    }
    if (kart.isPlayer && triggerBanner) {
      triggerBanner(
        'THUNDER BELL!',
        struckCount > 0 ? `STRUCK ${struckCount} RIVAL${struckCount > 1 ? 'S' : ''} AHEAD!` : 'LIGHTNING SURGE!',
        1.4
      );
    }
    return true;
  }

  return false;
}

export function updateItemHazardsAndEffects(karts, track, hazards, dt, audio, triggerBanner) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.ttl -= dt;
    if (h.graceTimer > 0) h.graceTimer = Math.max(0, h.graceTimer - dt);
    if (h.ttl <= 0) {
      hazards.splice(i, 1);
      continue;
    }

    for (const kart of karts) {
      if (kart.finished || kart.spinTimer > 0 || kart.spinImmunityTimer > 0) continue;
      if (h.graceTimer > 0 && h.ownerId === kart.id) continue;

      const dz = Math.abs(relativeTrackDelta(kart.z, h.z, track.trackLength));
      const dx = Math.abs(kart.x - h.x);
      if (dz < SEGMENT_LENGTH * 0.85 && dx < 0.24) {
        // Consume hazard so it spins the victim out exactly once
        hazards.splice(i, 1);
        if (kart.shieldTimer > 0) {
          kart.shieldTimer = 0;
          kart.spinImmunityTimer = 1.0;
          if (kart.isPlayer && triggerBanner) {
            triggerBanner('SHIELD BLOCKED OIL!', 'BUBBLE ABSORBED THE HAZARD', 1.1);
          }
        } else {
          kart.spinTimer = 1.05;
          kart.spinImmunityTimer = 2.1;
          kart.speed *= 0.42;
          kart.driftState = 0;
          kart.driftCharge = 0;
          if (kart.isPlayer) {
            if (audio) audio.playSpinOutWhistle();
            if (triggerBanner) triggerBanner('OIL SPIN-OUT!', 'RECOVERING TRACTION...', 1.1);
          }
        }
        break;
      }
    }
  }
}

export function updateRivalItemUsage(karts, track, hazards, dt, audio, rng = Math.random) {
  for (const kart of karts) {
    if (kart.isPlayer || kart.finished || !kart.heldItem) continue;
    kart.aiItemDelay = (kart.aiItemDelay ?? 1.1) - dt;
    if (kart.aiItemDelay <= 0) {
      activateHeldItem(kart, karts, track, hazards, audio, null);
      kart.aiItemDelay = 1.0 + rng() * 1.6;
    }
  }
}
