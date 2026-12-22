import { ITEM_CATALOG } from './items.js';
import { SEGMENT_LENGTH, relativeTrackDelta, wrapTrackDistance } from './tracks.js';

const DRAW_SEGMENTS = 95;
const CAMERA_BACK_Z = 260;
const FOCAL_X = 116000;
const FOCAL_Y = 84000;
const ELEVATION_SCALE = 260;

export function renderRaceFrame(ctx, game) {
  const { width, height } = ctx.canvas;
  const { track, karts, player, hazards, particles, state, countdownValue } = game;
  const palette = track.palette;

  ctx.save();

  // Apply subtle camera shake when off-road or bumping
  if (player && player.screenShake > 0 && state === 'play') {
    const mag = player.screenShake * 7;
    const sx = Math.sin(game.raceTime * 55) * mag;
    const sy = Math.cos(game.raceTime * 48) * mag;
    ctx.translate(sx, sy);
  }

  const cameraZ = wrapTrackDistance((player ? player.z : 0) - CAMERA_BACK_Z, track.trackLength);
  const baseSegIndex = Math.floor(cameraZ / SEGMENT_LENGTH) % track.totalSegments;
  const baseFrac = (cameraZ % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const baseSeg = track.segments[baseSegIndex];
  const cameraWorldY = baseSeg.y1 + (baseSeg.y2 - baseSeg.y1) * baseFrac;
  const cameraX = player ? player.x : 0;
  const horizonY = Math.floor(height * 0.41);

  renderSkyAndParallaxBackdrop(ctx, width, height, horizonY, palette, track.id, game.skyOffset, game.raceTime);

  const projected = projectAndDrawRoadSegments(
    ctx,
    width,
    height,
    horizonY,
    track,
    baseSegIndex,
    baseFrac,
    cameraX,
    cameraWorldY,
    game.raceTime
  );

  // Back-to-front painter's algorithm for roadside props, item boxes, oil hazards, and karts
  drawDepthSortedWorldObjects(
    ctx,
    track,
    projected,
    karts,
    hazards,
    cameraZ,
    state,
    countdownValue,
    game.raceTime
  );

  // Foreground particles (drift sparks, boost flames, off-road dust)
  drawForegroundParticles(ctx, particles);

  // Boost speed lines & subtle vignette when racing
  if (player && player.boostTimer > 0 && state === 'play') {
    drawBoostSpeedLines(ctx, width, height, game.raceTime);
  }

  if (state === 'play' || state === 'grid' || state === 'paused') {
    drawMinimapAndSpeedometer(ctx, width, height, track, karts, player);
  }

  ctx.restore();
}

export function renderSkyAndParallaxBackdrop(
  ctx,
  width,
  height,
  horizonY,
  palette,
  trackId,
  skyOffset,
  raceTime
) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.58, palette.skyMid);
  skyGrad.addColorStop(1, palette.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY + 4);

  // Stars in upper sky
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  for (let i = 0; i < 36; i++) {
    const sx = ((i * 197 + Math.floor(skyOffset * 0.15)) % width + width) % width;
    const sy = (i * 53) % Math.floor(horizonY * 0.55);
    const r = i % 3 === 0 ? 2 : 1.2;
    ctx.fillRect(sx, sy, r, r);
  }

  // Sun or Neon Moon disc
  const sunX = width * 0.72 - ((skyOffset * 0.12) % 180);
  const sunY = horizonY - 76;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 86);
  sunGrad.addColorStop(0, palette.sunCore);
  sunGrad.addColorStop(0.45, palette.sunGlow);
  sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 86, 0, Math.PI * 2);
  ctx.fill();

  // Far parallax mountain / skyline silhouette
  ctx.fillStyle = palette.mountainFar;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const shiftFar = ((skyOffset * 0.35) % 320 + 320) % 320;
  for (let x = -320; x <= width + 320; x += 80) {
    const px = x - shiftFar;
    const peakH =
      trackId === 'canyon'
        ? 42 + Math.abs(Math.sin(x * 0.012)) * 58 + (x % 160 === 0 ? 18 : 0)
        : 34 + ((Math.abs(x * 17) % 5) * 14);
    ctx.lineTo(px, horizonY - peakH);
  }
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();

  // Near parallax mesa / harbor silhouette
  ctx.fillStyle = palette.mountainNear;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const shiftNear = ((skyOffset * 0.65) % 240 + 240) % 240;
  for (let x = -240; x <= width + 240; x += 60) {
    const px = x - shiftNear;
    const h =
      trackId === 'canyon'
        ? 22 + Math.abs(Math.cos(x * 0.019)) * 36
        : 18 + ((Math.abs(x * 23) % 4) * 12);
    ctx.lineTo(px, horizonY - h);
  }
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();

  // Harbor city window lights on skyline
  if (trackId === 'harbor') {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    for (let x = 20; x < width; x += 48) {
      const wx = ((x - shiftNear) % width + width) % width;
      ctx.fillRect(wx, horizonY - 26, 6, 4);
      ctx.fillRect(wx + 10, horizonY - 18, 6, 4);
    }
  }

  // Base ground fill below horizon
  ctx.fillStyle = palette.groundDark;
  ctx.fillRect(0, horizonY, width, height - horizonY);
}

export function projectAndDrawRoadSegments(
  ctx,
  width,
  height,
  horizonY,
  track,
  baseSegIndex,
  baseFrac,
  cameraX,
  cameraWorldY,
  raceTime
) {
  const palette = track.palette;
  const halfW = width * 0.5;
  const projected = [];

  let dx = 0;
  let curveAccumX = -dx * baseFrac;
  let clipY = height;

  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const segIdx = (baseSegIndex + n) % track.totalSegments;
    const seg = track.segments[segIdx];

    const relZ1 = Math.max(28, (n - baseFrac) * SEGMENT_LENGTH);
    const relZ2 = Math.max(32, (n + 1 - baseFrac) * SEGMENT_LENGTH);

    const x1World = -cameraX + curveAccumX;
    dx += seg.curve * 0.00058;
    curveAccumX += dx;
    const x2World = -cameraX + curveAccumX;

    const y1World = seg.y1 - cameraWorldY;
    const y2World = seg.y2 - cameraWorldY;

    const p1 = {
      relZ: relZ1,
      x: halfW + (x1World * FOCAL_X) / relZ1,
      y: horizonY + FOCAL_Y / relZ1 - (y1World * ELEVATION_SCALE) / relZ1,
      w: FOCAL_X / relZ1,
    };
    const p2 = {
      relZ: relZ2,
      x: halfW + (x2World * FOCAL_X) / relZ2,
      y: horizonY + FOCAL_Y / relZ2 - (y2World * ELEVATION_SCALE) / relZ2,
      w: FOCAL_X / relZ2,
    };

    const segProj = {
      n,
      seg,
      p1,
      p2,
      clipY,
    };
    projected.push(segProj);

    if (p2.y >= clipY || p1.y <= horizonY) {
      continue;
    }

    const drawY1 = Math.min(clipY, p1.y);
    const drawY2 = Math.min(clipY, p2.y);
    if (drawY1 <= drawY2) continue;

    const stripeAlt = Math.floor(seg.index / 3) % 2 === 0;

    // Ground band
    ctx.fillStyle = stripeAlt ? palette.groundLight : palette.groundDark;
    ctx.fillRect(0, drawY2, width, drawY1 - drawY2 + 1);

    // Off-road shortcut branch lane if active on this segment
    if (seg.isShortcutZone && track.shortcut) {
      const sc = track.shortcut;
      const scLeft1 = p1.x + (sc.xCenter - sc.halfWidth) * p1.w;
      const scRight1 = p1.x + (sc.xCenter + sc.halfWidth) * p1.w;
      const scLeft2 = p2.x + (sc.xCenter - sc.halfWidth) * p2.w;
      const scRight2 = p2.x + (sc.xCenter + sc.halfWidth) * p2.w;

      fillQuad(
        ctx,
        scLeft1,
        drawY1,
        scRight1,
        drawY1,
        scRight2,
        drawY2,
        scLeft2,
        drawY2,
        seg.hasShortcutPad ? '#22d3ee' : palette.shortcutSurface
      );

      // Shortcut edge stripe
      fillQuad(
        ctx,
        scLeft1 - p1.w * 0.04,
        drawY1,
        scLeft1,
        drawY1,
        scLeft2,
        drawY2,
        scLeft2 - p2.w * 0.04,
        drawY2,
        palette.shortcutEdge
      );
    }

    // Outer rumble strips
    const rW1 = p1.w * 1.15;
    const rW2 = p2.w * 1.15;
    const rumbleColor =
      Math.floor(seg.index / 2) % 2 === 0 ? palette.rumbleLight : palette.rumbleDark;
    fillQuad(
      ctx,
      p1.x - rW1,
      drawY1,
      p1.x + rW1,
      drawY1,
      p2.x + rW2,
      drawY2,
      p2.x - rW2,
      drawY2,
      rumbleColor
    );

    // Main asphalt surface
    const roadColor = stripeAlt ? palette.roadLight : palette.roadDark;
    fillQuad(
      ctx,
      p1.x - p1.w,
      drawY1,
      p1.x + p1.w,
      drawY1,
      p2.x + p2.w,
      drawY2,
      p2.x - p2.w,
      drawY2,
      roadColor
    );

    // Crisp shoulder edge lines
    const edgeW1 = Math.max(2, p1.w * 0.03);
    const edgeW2 = Math.max(1, p2.w * 0.03);
    fillQuad(
      ctx,
      p1.x - p1.w,
      drawY1,
      p1.x - p1.w + edgeW1,
      drawY1,
      p2.x - p2.w + edgeW2,
      drawY2,
      p2.x - p2.w,
      drawY2,
      '#f8fafc'
    );
    fillQuad(
      ctx,
      p1.x + p1.w - edgeW1,
      drawY1,
      p1.x + p1.w,
      drawY1,
      p2.x + p2.w,
      drawY2,
      p2.x + p2.w - edgeW2,
      drawY2,
      '#f8fafc'
    );

    // Glowing turbo pad chevrons on road
    if (seg.hasBoostPad) {
      const pulse = 0.65 + 0.35 * Math.sin(raceTime * 12);
      ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
      fillQuad(
        ctx,
        p1.x - p1.w * 0.55,
        drawY1,
        p1.x + p1.w * 0.55,
        drawY1,
        p2.x + p2.w * 0.55,
        drawY2,
        p2.x - p2.w * 0.55,
        drawY2,
        '#38bdf8'
      );
    }

    // Start / Finish checkered line across segments 8 and 9
    if (seg.index === 8 || seg.index === 9) {
      const cols = 10;
      for (let c = 0; c < cols; c++) {
        const f1 = -1 + (c / cols) * 2;
        const f2 = -1 + ((c + 1) / cols) * 2;
        const isWhite = (c + seg.index) % 2 === 0;
        fillQuad(
          ctx,
          p1.x + f1 * p1.w,
          drawY1,
          p1.x + f2 * p1.w,
          drawY1,
          p2.x + f2 * p2.w,
          drawY2,
          p2.x + f1 * p2.w,
          drawY2,
          isWhite ? '#ffffff' : '#0f172a'
        );
      }
    } else if (seg.index % 4 < 2) {
      // Dashed lane dividers
      for (const laneX of [-0.34, 0.34]) {
        const lw1 = Math.max(1.5, p1.w * 0.02);
        const lw2 = Math.max(1, p2.w * 0.02);
        fillQuad(
          ctx,
          p1.x + laneX * p1.w - lw1,
          drawY1,
          p1.x + laneX * p1.w + lw1,
          drawY1,
          p2.x + laneX * p2.w + lw2,
          drawY2,
          p2.x + laneX * p2.w - lw2,
          drawY2,
          palette.laneColor
        );
      }
    }

    clipY = drawY2;
  }

  return projected;
}

function drawDepthSortedWorldObjects(
  ctx,
  track,
  projected,
  karts,
  hazards,
  cameraZ,
  state,
  countdownValue,
  raceTime
) {
  // Bucket karts and oil hazards into their corresponding projected segment index
  const kartsBySeg = new Map();
  for (const kart of karts) {
    const dz = relativeTrackDelta(cameraZ, kart.z, track.trackLength);
    if (dz < 15 || dz >= DRAW_SEGMENTS * SEGMENT_LENGTH) continue;
    const n = Math.floor(dz / SEGMENT_LENGTH);
    const frac = (dz % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    if (!kartsBySeg.has(n)) kartsBySeg.set(n, []);
    kartsBySeg.get(n).push({ kart, frac, dz });
  }

  const hazardsBySeg = new Map();
  for (const h of hazards) {
    const dz = relativeTrackDelta(cameraZ, h.z, track.trackLength);
    if (dz < 20 || dz >= DRAW_SEGMENTS * SEGMENT_LENGTH) continue;
    const n = Math.floor(dz / SEGMENT_LENGTH);
    const frac = (dz % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    if (!hazardsBySeg.has(n)) hazardsBySeg.set(n, []);
    hazardsBySeg.get(n).push({ hazard: h, frac });
  }

  // Render back-to-front from farthest segment to nearest
  for (let i = projected.length - 1; i >= 0; i--) {
    const proj = projected[i];
    const { seg, p1, p2, clipY, n } = proj;

    if (p1.y <= 300) continue;

    // Start / Finish overhead gantry on segment 9
    if (seg.index === 9 && p1.y <= clipY + 40) {
      drawStartFinishGantry(ctx, p1, state, countdownValue, track.name);
    }

    // Roadside props
    for (const sp of seg.sprites) {
      const sx = p1.x + sp.x * p1.w;
      const sy = p1.y;
      if (sy > clipY + 12) continue;
      drawRoadsidePropSprite(ctx, sp.type, sx, sy, p1.w * 0.34 * (sp.scale || 1), raceTime);
    }

    // Glowing item boxes on this segment
    for (const box of seg.itemBoxes) {
      if (box.cooldown > 0) continue;
      const bx = p1.x + box.x * p1.w;
      const by = p1.y;
      if (by > clipY + 8) continue;
      drawItemBoxCube(ctx, bx, by, p1.w * 0.17, box.bobPhase);
    }

    // Oil slick hazards
    const segHazards = hazardsBySeg.get(n);
    if (segHazards) {
      for (const { hazard, frac } of segHazards) {
        const cx = p1.x + (p2.x - p1.x) * frac;
        const cy = p1.y + (p2.y - p1.y) * frac;
        const cw = p1.w + (p2.w - p1.w) * frac;
        if (cy <= clipY + 8) {
          drawOilSlickHazard(ctx, cx + hazard.x * cw, cy, cw * 0.22);
        }
      }
    }

    // Karts on this segment (sorted far-to-near within segment)
    const segKarts = kartsBySeg.get(n);
    if (segKarts) {
      segKarts.sort((a, b) => b.dz - a.dz);
      for (const { kart, frac } of segKarts) {
        const cx = p1.x + (p2.x - p1.x) * frac;
        const cy = p1.y + (p2.y - p1.y) * frac;
        const cw = p1.w + (p2.w - p1.w) * frac;
        if (cy <= clipY + 28 || kart.isPlayer) {
          const kx = cx + kart.x * cw;
          drawKartSpriteWithDriver(ctx, kart, kx, cy, cw * 0.31, raceTime);
        }
      }
    }
  }
}

export function drawStartFinishGantry(ctx, p, state, countdownValue, trackName) {
  const postW = Math.max(6, p.w * 0.08);
  const archH = p.w * 0.62;
  const leftX = p.x - p.w * 1.08;
  const rightX = p.x + p.w * 1.08;
  const topY = p.y - archH;

  ctx.save();
  // Support pillars
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(leftX - postW * 0.5, topY, postW, archH);
  ctx.fillRect(rightX - postW * 0.5, topY, postW, archH);

  // Overhead banner beam
  const beamH = Math.max(18, p.w * 0.18);
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(2, p.w * 0.015);
  ctx.fillRect(leftX - postW * 0.5, topY, rightX - leftX + postW, beamH);
  ctx.strokeRect(leftX - postW * 0.5, topY, rightX - leftX + postW, beamH);

  // Checkered strip along top of gantry
  const checkH = Math.max(4, beamH * 0.26);
  const cols = 12;
  const totalW = rightX - leftX;
  for (let i = 0; i < cols; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#0f172a';
    ctx.fillRect(leftX + (i / cols) * totalW, topY, totalW / cols + 1, checkH);
  }

  // Banner text
  if (p.w > 75) {
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 ${Math.max(10, Math.floor(beamH * 0.38))}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`LANTERN GP • ${trackName.toUpperCase()}`, p.x, topY + beamH * 0.72);
  }

  // 3-2-1-GO signal lights pod hanging beneath the gantry
  if (p.w > 90) {
    const podW = p.w * 0.56;
    const podH = p.w * 0.14;
    const podX = p.x - podW * 0.5;
    const podY = topY + beamH + 3;
    ctx.fillStyle = '#090d16';
    ctx.strokeStyle = '#475569';
    ctx.fillRect(podX, podY, podW, podH);
    ctx.strokeRect(podX, podY, podW, podH);

    const lightR = podH * 0.32;
    for (let l = 0; l < 4; l++) {
      const lx = podX + ((l + 0.5) / 4) * podW;
      const ly = podY + podH * 0.5;
      let color = '#334155';
      if (state === 'play') {
        color = '#22c55e';
      } else if (state === 'grid') {
        const activeRed = 4 - Math.ceil(countdownValue);
        if (l < 3 && l <= activeRed) color = '#ef4444';
        if (countdownValue <= 0.15) color = '#22c55e';
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx, ly, lightR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawRoadsidePropSprite(ctx, type, x, y, size, raceTime) {
  if (size < 4 || x < -200 || x > 1480) return;
  ctx.save();
  ctx.translate(x, y);

  if (type === 'lanternPost' || type === 'neonLamp') {
    const isNeon = type === 'neonLamp';
    ctx.fillStyle = '#334155';
    ctx.fillRect(-size * 0.06, -size * 1.35, size * 0.12, size * 1.35);
    ctx.fillRect(-size * 0.25, -size * 1.35, size * 0.5, size * 0.08);
    const glowColor = isNeon ? '#22d3ee' : '#fb923c';
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(0, -size * 1.12, size * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(0, -size * 1.12, size * 0.11, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'cactus') {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-size * 0.14, -size * 1.2, size * 0.28, size * 1.2);
    ctx.fillRect(-size * 0.42, -size * 0.85, size * 0.28, size * 0.16);
    ctx.fillRect(-size * 0.42, -size * 1.1, size * 0.16, size * 0.35);
    ctx.fillRect(size * 0.14, -size * 0.7, size * 0.28, size * 0.16);
    ctx.fillRect(size * 0.26, -size * 0.98, size * 0.16, size * 0.35);
  } else if (type === 'mesaRock' || type === 'canyonArch') {
    ctx.fillStyle = '#9a3412';
    ctx.beginPath();
    ctx.moveTo(-size * 0.9, 0);
    ctx.lineTo(-size * 0.65, -size * 1.1);
    ctx.lineTo(size * 0.55, -size * 0.95);
    ctx.lineTo(size * 0.9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(-size * 0.5, -size * 0.55, size * 0.9, size * 0.18);
  } else if (type === 'palmTree') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-size * 0.08, -size * 1.35, size * 0.16, size * 1.35);
    ctx.fillStyle = '#0d9488';
    for (let a = -2; a <= 2; a++) {
      ctx.beginPath();
      ctx.ellipse(a * size * 0.22, -size * 1.32 + Math.abs(a) * size * 0.06, size * 0.32, size * 0.1, a * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'containerStack' || type === 'harborCrane') {
    ctx.fillStyle = type === 'harborCrane' ? '#0284c7' : '#be123c';
    ctx.fillRect(-size * 0.75, -size * 1.15, size * 1.5, size * 1.15);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.strokeRect(-size * 0.75, -size * 1.15, size * 1.5, size * 1.15);
  } else if (type === 'grandstand' || type === 'lanternArch') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-size * 0.95, -size * 1.1, size * 1.9, size * 1.1);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-size * 0.95, -size * 1.1, size * 1.9, size * 0.22);
    // Crowd dots
    ctx.fillStyle = '#fef08a';
    for (let c = -3; c <= 3; c++) {
      ctx.fillRect(c * size * 0.22, -size * 0.65 + Math.sin(raceTime * 8 + c) * 2, size * 0.1, size * 0.12);
    }
  } else if (type === 'chevronLeft' || type === 'chevronRight' || type === 'shortcutSign') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(-size * 0.06, -size * 0.9, size * 0.12, size * 0.9);
    ctx.fillStyle = type === 'shortcutSign' ? '#22d3ee' : '#facc15';
    ctx.fillRect(-size * 0.45, -size * 0.95, size * 0.9, size * 0.48);
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.max(8, Math.floor(size * 0.26))}px sans-serif`;
    ctx.textAlign = 'center';
    const label = type === 'shortcutSign' ? 'CUT' : type === 'chevronRight' ? '>>>' : '<<<';
    ctx.fillText(label, 0, -size * 0.62);
  }

  ctx.restore();
}

export function drawItemBoxCube(ctx, x, y, size, bobPhase) {
  if (size < 4 || x < -100 || x > 1380) return;
  const hoverY = y - size * 0.85 - Math.sin(bobPhase) * (size * 0.22);

  ctx.save();
  ctx.translate(x, hoverY);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(0, y - hoverY, size * 0.55, size * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer aura
  const grad = ctx.createRadialGradient(0, 0, size * 0.15, 0, 0, size * 0.95);
  grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
  grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.78)');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.95, 0, Math.PI * 2);
  ctx.fill();

  // Rotated diamond / cube body
  ctx.rotate(Math.sin(bobPhase * 0.5) * 0.22);
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = Math.max(1.5, size * 0.09);
  ctx.fillRect(-size * 0.48, -size * 0.48, size * 0.96, size * 0.96);
  ctx.strokeRect(-size * 0.48, -size * 0.48, size * 0.96, size * 0.96);

  if (size > 9) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.floor(size * 0.68)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
  }
  ctx.restore();
}

export function drawOilSlickHazard(ctx, x, y, size) {
  if (size < 4) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.95, size * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = Math.max(1.5, size * 0.08);
  ctx.stroke();
  ctx.restore();
}

export function drawKartSpriteWithDriver(ctx, kart, x, y, size, raceTime) {
  if (size < 5 || x < -180 || x > 1460) return;

  ctx.save();
  ctx.translate(x, y);

  // Spin-out wobble or steering lean
  const tilt =
    kart.spinTimer > 0
      ? Math.sin(kart.spinAngle) * 0.42
      : kart.steerAngle * 0.12 + (kart.driftDir || 0) * 0.1;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.04, size * 0.68, size * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(tilt);

  // Rear & Front Tires
  const wheelBounce = Math.abs(kart.speed) > 80 ? Math.sin(raceTime * 36 + kart.number) * 1.5 : 0;
  ctx.fillStyle = '#0f172a';
  // Left & right rear tires
  ctx.fillRect(-size * 0.66, -size * 0.38 + wheelBounce, size * 0.22, size * 0.34);
  ctx.fillRect(size * 0.44, -size * 0.38 - wheelBounce, size * 0.22, size * 0.34);
  // Front tires
  ctx.fillRect(-size * 0.56, -size * 0.6 + wheelBounce, size * 0.16, size * 0.22);
  ctx.fillRect(size * 0.4, -size * 0.6 - wheelBounce, size * 0.16, size * 0.22);

  // Tire rim highlights
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-size * 0.62, -size * 0.28 + wheelBounce, size * 0.12, size * 0.14);
  ctx.fillRect(size * 0.48, -size * 0.28 - wheelBounce, size * 0.12, size * 0.14);

  // Main Kart Chassis Body
  ctx.fillStyle = kart.bodyColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.5, size * 0.04);
  ctx.beginPath();
  ctx.moveTo(-size * 0.52, -size * 0.12);
  ctx.lineTo(-size * 0.42, -size * 0.58);
  ctx.lineTo(size * 0.42, -size * 0.58);
  ctx.lineTo(size * 0.52, -size * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Racing trim stripe & rear spoiler wing
  ctx.fillStyle = kart.trimColor;
  ctx.fillRect(-size * 0.16, -size * 0.56, size * 0.32, size * 0.42);
  ctx.fillRect(-size * 0.48, -size * 0.68, size * 0.96, size * 0.1);

  // Twin Exhaust Pipes
  ctx.fillStyle = '#475569';
  ctx.fillRect(-size * 0.32, -size * 0.22, size * 0.12, size * 0.16);
  ctx.fillRect(size * 0.2, -size * 0.22, size * 0.12, size * 0.16);

  // Twin Boost Afterburner Flames
  if (kart.boostTimer > 0) {
    const flameLen = size * (0.35 + Math.abs(Math.sin(raceTime * 40)) * 0.28);
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-size * 0.32, -size * 0.1);
    ctx.lineTo(-size * 0.26, flameLen * 0.5);
    ctx.lineTo(-size * 0.2, -size * 0.1);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(size * 0.2, -size * 0.1);
    ctx.lineTo(size * 0.26, flameLen * 0.5);
    ctx.lineTo(size * 0.32, -size * 0.1);
    ctx.fill();
  }

  // Drift sparks under rear tires
  if (kart.driftTier > 0) {
    ctx.fillStyle = kart.driftTier >= 2 ? '#facc15' : '#38bdf8';
    for (let s = 0; s < 4; s++) {
      const ang = raceTime * 25 + s * 1.5;
      const sx = (kart.driftDir > 0 ? -size * 0.58 : size * 0.58) + Math.cos(ang) * size * 0.15;
      const sy = -size * 0.15 + Math.sin(ang) * size * 0.1;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2, size * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Driver Torso & Helmet
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-size * 0.22, -size * 0.76, size * 0.44, size * 0.22);

  ctx.fillStyle = kart.helmetColor;
  ctx.beginPath();
  ctx.arc(0, -size * 0.88, size * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet Visor Stripe
  ctx.fillStyle = kart.visorColor;
  ctx.fillRect(-size * 0.16, -size * 0.92, size * 0.32, size * 0.08);

  // Number plate on rear bumper
  if (size > 22) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-size * 0.14, -size * 0.36, size * 0.28, size * 0.2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.max(8, Math.floor(size * 0.15))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(kart.number), 0, -size * 0.21);
  }

  ctx.restore();

  // Energy Bubble Shield Dome
  if (kart.shieldTimer > 0) {
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.beginPath();
    ctx.arc(0, -size * 0.52, size * 0.76, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Spin-out dizzy stars or Thunder Bell lightning jolt
  if (kart.spinTimer > 0 || kart.lightningTimer > 0) {
    ctx.fillStyle = '#facc15';
    for (let st = 0; st < 3; st++) {
      const a = raceTime * 10 + (st * Math.PI * 2) / 3;
      const sx = Math.cos(a) * size * 0.38;
      const sy = -size * 1.18 + Math.sin(a) * size * 0.08;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2.5, size * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Overhead Rival Nameplate & Position Tag
  if (!kart.isPlayer && size > 15 && size < 155) {
    const labelY = -size * 1.24;
    const tagText = `${kart.rank}. ${kart.shortName}`;
    ctx.font = `900 ${Math.max(10, Math.min(15, Math.floor(size * 0.22)))}px "Trebuchet MS", sans-serif`;
    const textW = ctx.measureText(tagText).width + 12;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = kart.bodyColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-textW * 0.5, labelY - 14, textW, 18);
    ctx.strokeRect(-textW * 0.5, labelY - 14, textW, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(tagText, 0, labelY - 1);
  }

  ctx.restore();
}

function drawForegroundParticles(ctx, particles) {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBoostSpeedLines(ctx, width, height, raceTime) {
  ctx.save();
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.42)';
  ctx.lineWidth = 2.5;
  const cx = width * 0.5;
  const cy = height * 0.42;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + ((raceTime * 3) % 0.4);
    const r1 = 220 + ((i * 37) % 90);
    const r2 = r1 + 160;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawMinimapAndSpeedometer(ctx, width, height, track, karts, player) {
  // Bottom-Right HUD cluster on canvas: 2D Circuit Minimap + Analog/Digital Speedometer
  const mapW = 132;
  const mapH = 132;
  const mapX = width - mapW - 155;
  const mapY = height - mapH - 18;

  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 28, 0.84)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(mapX, mapY, mapW, mapH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '900 10px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CIRCUIT MAP', mapX + 10, mapY + 15);

  const pad = 22;
  const innerW = mapW - pad * 2;
  const innerH = mapH - pad * 2 - 6;
  const ox = mapX + pad;
  const oy = mapY + pad + 6;

  const pts = track.minimap.points;
  if (pts.length > 0) {
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const px = ox + pt.nx * innerW;
      const py = oy + pt.ny * innerH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();

    // Plot all 8 karts on the minimap
    for (const k of karts) {
      const segIdx = Math.floor(wrapTrackDistance(k.z, track.trackLength) / SEGMENT_LENGTH) % pts.length;
      const pt = pts[segIdx];
      const kx = ox + pt.nx * innerW;
      const ky = oy + pt.ny * innerH;
      ctx.fillStyle = k.isPlayer ? '#fbbf24' : k.bodyColor;
      ctx.beginPath();
      ctx.arc(kx, ky, k.isPlayer ? 5.2 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (k.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  // Speedometer Gauge next to Minimap
  const gaugeR = 62;
  const gx = width - 78;
  const gy = height - 82;

  ctx.fillStyle = 'rgba(11, 15, 28, 0.88)';
  ctx.strokeStyle = player && player.boostTimer > 0 ? '#fb923c' : 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(gx, gy, gaugeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const rawSpeed = player ? Math.max(0, player.speed) : 0;
  const kmh = Math.round((rawSpeed / 2520) * 185);
  const speedRatio = Math.min(1.25, rawSpeed / 2520);

  // Speed arc
  const startAng = Math.PI * 0.75;
  const endAng = Math.PI * 2.25;
  const valAng = startAng + (endAng - startAng) * Math.min(1, speedRatio / 1.2);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(gx, gy, gaugeR - 10, startAng, endAng);
  ctx.stroke();

  ctx.strokeStyle = player && player.boostTimer > 0 ? '#f97316' : '#38bdf8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(gx, gy, gaugeR - 10, startAng, valAng);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), gx, gy + 5);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 10px "Trebuchet MS", sans-serif';
  ctx.fillText('KM/H', gx, gy + 21);

  if (player && player.driftTier > 0) {
    ctx.fillStyle = player.driftTier >= 2 ? '#facc15' : '#38bdf8';
    ctx.font = '900 10px "Trebuchet MS", sans-serif';
    ctx.fillText(player.driftTier >= 2 ? 'MAX DRIFT!' : 'DRIFTING', gx, gy + 38);
  } else if (player && player.boostTimer > 0) {
    ctx.fillStyle = '#fb923c';
    ctx.font = '900 10px "Trebuchet MS", sans-serif';
    ctx.fillText('TURBO!', gx, gy + 38);
  }

  ctx.restore();
}

function fillQuad(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}
