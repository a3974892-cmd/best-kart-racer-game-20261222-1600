export const SEGMENT_LENGTH = 100;
export const ROAD_WIDTH = 2000;
export const TOTAL_LAPS = 3;

export const TRACK_CATALOG = {
  canyon: {
    id: 'canyon',
    name: 'Canyon Sunset',
    subtitle: 'Desert Dusk Circuit',
    palette: {
      skyTop: '#1e1035',
      skyMid: '#7c2d12',
      skyHorizon: '#f97316',
      sunGlow: '#fde047',
      sunCore: '#fef9c3',
      mountainFar: '#3b1740',
      mountainNear: '#5b2218',
      groundLight: '#b45309',
      groundDark: '#9a3412',
      roadLight: '#475569',
      roadDark: '#334155',
      rumbleLight: '#f97316',
      rumbleDark: '#fef08a',
      laneColor: '#f8fafc',
      shortcutSurface: '#d97706',
      shortcutEdge: '#fde047',
      fogColor: 'rgba(180, 83, 9, 0.28)',
    },
    shortcut: {
      name: 'Red Mesa Cut',
      startSeg: 145,
      endSeg: 195,
      side: -1,
      xCenter: -1.38,
      halfWidth: 0.36,
      boostSegments: [155, 172, 188],
    },
    sections: [
      { length: 35, curve: 0, hill: 0 },
      { length: 40, curve: 2.2, hill: 18 },
      { length: 35, curve: -2.8, hill: -14 },
      { length: 30, curve: 0, hill: 26 },
      { length: 55, curve: 3.4, hill: -22 },
      { length: 35, curve: -1.8, hill: 10 },
      { length: 45, curve: -3.2, hill: -12 },
      { length: 35, curve: 2.4, hill: 15 },
      { length: 30, curve: -1.5, hill: -20 },
      { length: 20, curve: 0, hill: 0 },
    ],
    itemBoxSegments: [22, 78, 136, 208, 272, 325],
  },
  harbor: {
    id: 'harbor',
    name: 'Neon Harbor',
    subtitle: 'Midnight Waterfront Circuit',
    palette: {
      skyTop: '#040714',
      skyMid: '#0f172a',
      skyHorizon: '#0284c7',
      sunGlow: '#38bdf8',
      sunCore: '#e0f2fe',
      mountainFar: '#09152b',
      mountainNear: '#112240',
      groundLight: '#0f172a',
      groundDark: '#091020',
      roadLight: '#334155',
      roadDark: '#1e293b',
      rumbleLight: '#06b6d4',
      rumbleDark: '#f43f5e',
      laneColor: '#38bdf8',
      shortcutSurface: '#0e7490',
      shortcutEdge: '#22d3ee',
      fogColor: 'rgba(14, 116, 144, 0.26)',
    },
    shortcut: {
      name: 'Pier Crane Dock',
      startSeg: 165,
      endSeg: 215,
      side: 1,
      xCenter: 1.38,
      halfWidth: 0.36,
      boostSegments: [175, 192, 208],
    },
    sections: [
      { length: 35, curve: 0, hill: 0 },
      { length: 45, curve: -2.6, hill: 12 },
      { length: 35, curve: 3.1, hill: -10 },
      { length: 40, curve: -2.2, hill: 22 },
      { length: 50, curve: -3.5, hill: -18 },
      { length: 35, curve: 2.8, hill: 14 },
      { length: 40, curve: 1.9, hill: -16 },
      { length: 40, curve: -2.9, hill: 12 },
      { length: 20, curve: 1.4, hill: -12 },
      { length: 20, curve: 0, hill: 0 },
    ],
    itemBoxSegments: [24, 82, 148, 224, 286, 330],
  },
};

export function buildTrackGeometry(trackId = 'canyon') {
  const spec = TRACK_CATALOG[trackId] || TRACK_CATALOG.canyon;
  const segments = [];
  let currentY = 0;
  let segIndex = 0;

  for (const sec of spec.sections) {
    for (let i = 0; i < sec.length; i++) {
      const t = i / Math.max(1, sec.length);
      const smoothHill = Math.sin(t * Math.PI) * sec.hill;
      const nextY = currentY + smoothHill;
      segments.push({
        index: segIndex,
        z1: segIndex * SEGMENT_LENGTH,
        z2: (segIndex + 1) * SEGMENT_LENGTH,
        y1: currentY,
        y2: nextY,
        curve: sec.curve,
        sprites: [],
        itemBoxes: [],
        hasBoostPad: false,
        hasShortcutPad: false,
        isShortcutZone: false,
      });
      currentY = nextY;
      segIndex++;
    }
  }

  // Smooth closure of elevation back to 0 over the final 30 segments
  const closeLen = Math.min(30, segments.length);
  const startCloseIdx = segments.length - closeLen;
  const baseCloseY = segments[startCloseIdx].y1;
  for (let i = 0; i < closeLen; i++) {
    const idx = startCloseIdx + i;
    const ratio1 = 1 - i / closeLen;
    const ratio2 = 1 - (i + 1) / closeLen;
    segments[idx].y1 = baseCloseY * ratio1;
    segments[idx].y2 = baseCloseY * ratio2;
  }

  // Mark shortcut corridor & shortcut boost pads
  const sc = spec.shortcut;
  for (let i = sc.startSeg; i <= sc.endSeg && i < segments.length; i++) {
    segments[i].isShortcutZone = true;
    if (sc.boostSegments.includes(i)) {
      segments[i].hasShortcutPad = true;
    }
  }

  // Main track boost pads for exciting straightaways
  for (const padIdx of [52, 118, 250, 308]) {
    if (segments[padIdx]) {
      segments[padIdx].hasBoostPad = true;
    }
  }

  // Populate glowing item box rows across the track
  const boxLanes = [-0.66, -0.22, 0.22, 0.66];
  for (const segIdx of spec.itemBoxSegments) {
    if (!segments[segIdx]) continue;
    for (let b = 0; b < boxLanes.length; b++) {
      segments[segIdx].itemBoxes.push({
        id: `${segIdx}-${b}`,
        x: boxLanes[b],
        cooldown: 0,
        bobPhase: b * 1.3 + segIdx * 0.2,
      });
    }
  }
  // Also add an item box inside the shortcut corridor
  const scMid = Math.floor((sc.startSeg + sc.endSeg) / 2);
  if (segments[scMid]) {
    segments[scMid].itemBoxes.push({
      id: `sc-${scMid}`,
      x: sc.xCenter,
      cooldown: 0,
      bobPhase: 0.7,
    });
  }

  populateRoadsideProps(segments, spec);

  const totalSegments = segments.length;
  const trackLength = totalSegments * SEGMENT_LENGTH;
  const minimap = computeMinimapPath(segments);

  return {
    id: spec.id,
    name: spec.name,
    subtitle: spec.subtitle,
    palette: spec.palette,
    shortcut: spec.shortcut,
    segments,
    totalSegments,
    trackLength,
    minimap,
  };
}

function populateRoadsideProps(segments, spec) {
  const n = segments.length;
  for (let i = 0; i < n; i++) {
    const seg = segments[i];
    // Grandstands and festival banners near the starting grid
    if (i >= 2 && i <= 16 && i % 3 === 0) {
      seg.sprites.push({ type: 'grandstand', x: -1.85, scale: 1.3 });
      seg.sprites.push({ type: 'lanternArch', x: 1.75, scale: 1.2 });
      continue;
    }

    // Shortcut entry banner
    if (i === spec.shortcut.startSeg - 2) {
      seg.sprites.push({
        type: 'shortcutSign',
        x: spec.shortcut.side * 1.25,
        scale: 1.15,
      });
    }

    // Turn chevron signs before sharp curves
    if (Math.abs(seg.curve) >= 2.4 && i % 5 === 0) {
      const outerSide = seg.curve > 0 ? -1 : 1;
      seg.sprites.push({
        type: seg.curve > 0 ? 'chevronRight' : 'chevronLeft',
        x: outerSide * 1.32,
        scale: 1.0,
      });
    }

    // Track-specific scenic props
    if (spec.id === 'canyon') {
      if (i % 4 === 0) {
        seg.sprites.push({ type: 'lanternPost', x: -1.28, scale: 1.0 });
        seg.sprites.push({ type: 'lanternPost', x: 1.28, scale: 1.0 });
      }
      if (i % 6 === 2) {
        seg.sprites.push({ type: 'cactus', x: -1.75 - (i % 3) * 0.25, scale: 1.15 });
        seg.sprites.push({ type: 'mesaRock', x: 1.85 + (i % 2) * 0.3, scale: 1.35 });
      }
      if (i % 18 === 9) {
        seg.sprites.push({ type: 'canyonArch', x: -1.6, scale: 1.45 });
      }
    } else {
      if (i % 4 === 0) {
        seg.sprites.push({ type: 'neonLamp', x: -1.28, scale: 1.05 });
        seg.sprites.push({ type: 'neonLamp', x: 1.28, scale: 1.05 });
      }
      if (i % 7 === 3) {
        seg.sprites.push({ type: 'containerStack', x: -1.88, scale: 1.35 });
        seg.sprites.push({ type: 'palmTree', x: 1.72, scale: 1.2 });
      }
      if (i % 16 === 8) {
        seg.sprites.push({ type: 'harborCrane', x: 1.82, scale: 1.5 });
      }
    }
  }
}

export function sampleShortcutLane(track, segIndex, lateralX) {
  const sc = track.shortcut;
  if (!sc) return { inShortcut: false, onShortcutBoost: false };
  if (segIndex < sc.startSeg || segIndex > sc.endSeg) {
    return { inShortcut: false, onShortcutBoost: false };
  }
  const dist = Math.abs(lateralX - sc.xCenter);
  const inShortcut = dist <= sc.halfWidth;
  const seg = track.segments[segIndex];
  const onShortcutBoost = inShortcut && Boolean(seg && seg.hasShortcutPad);
  return { inShortcut, onShortcutBoost };
}

export function computeMinimapPath(segments) {
  const points = [];
  let x = 0;
  let y = 0;
  let heading = -Math.PI / 2;
  const n = segments.length;

  for (let i = 0; i < n; i++) {
    heading += segments[i].curve * 0.0068;
    x += Math.cos(heading) * 1.0;
    y += Math.sin(heading) * 1.0;
    points.push({ x, y });
  }

  // Close the loop smoothly so start and finish meet on the minimap
  const endX = points[n - 1].x;
  const endY = points[n - 1].y;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    points[i].x -= endX * t;
    points[i].y -= endY * t;
    if (points[i].x < minX) minX = points[i].x;
    if (points[i].x > maxX) maxX = points[i].x;
    if (points[i].y < minY) minY = points[i].y;
    if (points[i].y > maxY) maxY = points[i].y;
  }

  const span = Math.max(1, maxX - minX, maxY - minY);
  const normalized = points.map((p) => ({
    nx: (p.x - minX) / span,
    ny: (p.y - minY) / span,
  }));

  return { points: normalized };
}

export function getSegmentAtZ(track, z) {
  const wrapped = wrapTrackDistance(z, track.trackLength);
  const idx = Math.floor(wrapped / SEGMENT_LENGTH) % track.totalSegments;
  return track.segments[idx];
}

export function wrapTrackDistance(z, trackLength) {
  const mod = z % trackLength;
  return mod < 0 ? mod + trackLength : mod;
}

export function relativeTrackDelta(fromZ, toZ, trackLength) {
  let diff = wrapTrackDistance(toZ, trackLength) - wrapTrackDistance(fromZ, trackLength);
  if (diff > trackLength * 0.5) diff -= trackLength;
  if (diff < -trackLength * 0.5) diff += trackLength;
  return diff;
}
