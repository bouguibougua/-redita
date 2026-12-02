// Lac d'A Fata (ajout du concepteur du 2 décembre 2026) : la fée fait apparaître un vrai lac dans une de ses propres
// régions, à un endroit fixe selon le biome (Config.fataLake.spots). Géométrie commune à la simulation (placement,
// obstacle, rive des pêcheurs) et aux plateaux 2D/3D ; aucune dépendance à Three.js.
//
// Repère de la tuile : x latéral en unités de terrainOffset (avant l'élargissement du format Simplifié, comme les
// emplacements de Config.villagePresentation), z depuis le centre de la région vers la frontière (comme slotsFour).
// Un lac vaut { x, z, rx, rz, seed } : ellipse de demi-axes rx (même unité que x) et rz, au bord irrégulier mais
// toujours contenu dans l'ellipse, qui sert seule aux règles.
(function () {
  "use strict";
  const E = window.Eredita = window.Eredita || {};
  const TAU = Math.PI * 2;
  const cfg = () => E.Config.fataLake;
  const sign = ownerId => ownerId === "red" ? 1 : -1;
  const round = value => Math.round(value * 1000) / 1000;
  const widthOf = state => E.Board.widthScale(state);

  // ── Forme ──────────────────────────────────────────────────────────────────────────────────────────────────────
  // Facteur du rayon selon l'angle, entre 1 − wobble et 1 : rives découpées, jamais hors de l'ellipse.
  function shoreFactor(lake, angle) {
    const s = lake.seed || 0, w = cfg().wobble;
    const g = .55 * Math.sin(2 * angle + s) + .3 * Math.sin(3 * angle + s * 1.7) + .15 * Math.sin(5 * angle + s * 2.3);
    return 1 - w * (1 + g) / 2;
  }
  // Contour du lac en coordonnées de la tuile élargie (x × widthScale), z dans le repère du propriétaire.
  function outline(lake, width, count = 48, scale = 1) {
    return Array.from({ length: count }, (_, i) => {
      const angle = i / count * TAU, f = shoreFactor(lake, angle) * scale;
      return [lake.x * width + lake.rx * width * f * Math.cos(angle), lake.z + lake.rz * f * Math.sin(angle)];
    });
  }

  // ── Placement ──────────────────────────────────────────────────────────────────────────────────────────────────
  function slotCenters(village) {
    const presentation = E.Config.villagePresentation;
    return village.slots.length === 2 ? presentation.slotsTwo : presentation.slotsFour;
  }
  // Ellipse de centre (X, Z) et demi-axes (RX, RZ), coordonnées élargies : dans la région, hors de l'enceinte, de la mer
  // du Littoral et des parcelles, avec un passage libre le long du bord de la colonne.
  function fits(village, width, X, Z, RX, RZ) {
    const c = cfg(), presentation = E.Config.villagePresentation, env = E.Config.environment3d;
    if (Math.abs(X) + RX > E.Config.characterAI.columnHalfWidth * width - c.corridor) return false;
    if (Z - RZ < presentation.front + c.wallClearance) return false;
    const far = village.biome === "littoral" ? env.waterStart - c.seaClearance : env.tileHalfDepth - c.edgeClearance;
    if (Z + RZ > far) return false;
    for (const [slotX, slotZ] of slotCenters(village)) {
      const SX = slotX * width;
      if (((SX - X) / RX) ** 2 + ((slotZ - Z) / RZ) ** 2 <= 1) return false;
      for (let i = 0; i < 32; i++) {
        const angle = i / 32 * TAU;
        if (Math.hypot(X + RX * Math.cos(angle) - SX, Z + RZ * Math.sin(angle) - slotZ) < c.slotClearance) return false;
      }
    }
    return true;
  }
  // Lac posé à l'endroit de son biome : la plus grande taille (toutes formes confondues) qui tient, au plus près de
  // cet endroit. Toujours le même lac pour une même région.
  function place(state, village) {
    const c = cfg(), width = widthOf(state), [x0, z0] = c.spots[village.biome] || c.spots.plaine;
    const X0 = x0 * width, Z0 = z0;
    let chosen = null;
    for (const scale of c.scales) {
      let best = null;
      for (const [ax, az] of c.shapes) {
        const RX = ax * width * scale, RZ = az * scale;
        // Autour de l'endroit prévu (search), au pas fin step.
        for (let Z = Z0 - c.search; Z <= Z0 + c.search + 1e-9; Z += c.step) for (let X = X0 - c.search; X <= X0 + c.search + 1e-9; X += c.step) {
          const distance = (X - X0) ** 2 + (Z - Z0) ** 2;
          if (best && distance >= best.distance - 1e-12) continue;
          if (fits(village, width, X, Z, RX, RZ)) best = { X, Z, RX, RZ, distance };
        }
      }
      if (best) { chosen = best; break; }
    }
    if (!chosen) {
      // Aucune place libre (ne devrait pas arriver) : plus petit lac, à l'endroit prévu et gardé dans la région.
      const scale = c.scales[c.scales.length - 1], RX = c.shapes[0][0] * width * scale, RZ = c.shapes[0][1] * scale;
      const limit = E.Config.characterAI.columnHalfWidth * width - RX;
      chosen = { X: Math.max(-limit, Math.min(limit, X0)), Z: Math.max(E.Config.villagePresentation.front + RZ, Math.min(E.Config.environment3d.tileHalfDepth - RZ, Z0)), RX, RZ };
    }
    const seed = round(((village.lane + 1) * 2.399 + (village.ownerId === "red" ? 0 : 1.37) + chosen.X * 3.1 + chosen.Z * 1.7) % TAU);
    return { x: round(chosen.X / width), z: round(chosen.Z), rx: round(chosen.RX / width), rz: round(chosen.RZ), seed };
  }

  // ── Obstacle ───────────────────────────────────────────────────────────────────────────────────────────────────
  // Point du plateau (position 0–100, lanePosition, terrainOffset) → lac de la région où il se trouve.
  function locate(state, point) {
    if (!point || !Number.isFinite(point.position)) return null;
    const owner = point.position < E.Config.movement.columnLength / 2 ? "red" : "blue";
    const lane = Math.round(point.lanePosition || 0), village = state.players?.[owner]?.villages?.[lane];
    const lake = village?.terrain?.lake;
    if (!lake || village.destroyed) return null;
    const width = widthOf(state), s = sign(owner);
    return { village, lake, width, s, lane,
      X: ((point.terrainOffset || 0) + ((point.lanePosition || 0) - lane) * E.Config.board.laneSpacing) * width,
      Z: s * E.Board.combatZ(point.position) + E.Config.villagePresentation.regionCenter };
  }
  // Dans l'eau, corps de rayon radius compris (unités du plateau).
  function wet(state, point, radius = 0) {
    const at = locate(state, point);
    if (!at) return false;
    const { lake, width, X, Z } = at;
    return ((X - lake.x * width) / (lake.rx * width + radius)) ** 2 + ((Z - lake.z) / (lake.rz + radius)) ** 2 < 1;
  }
  // Point ramené sur la rive (corps de rayon radius) s'il est dans l'eau ; null s'il est déjà au sec.
  function ashore(state, point, radius = 0) {
    const at = locate(state, point);
    if (!at) return null;
    const { lake, width, s, X, Z } = at, RX = lake.rx * width + radius, RZ = lake.rz + radius;
    let dx = X - lake.x * width, dz = Z - lake.z;
    const f = (dx / RX) ** 2 + (dz / RZ) ** 2;
    if (f >= 1) return null;
    if (f < 1e-9) { dx = 0; dz = -RZ; }
    const k = (f < 1e-9 ? 1 : 1 / Math.sqrt(f)) * (1 + 1e-4);
    const X2 = lake.x * width + dx * k, Z2 = lake.z + dz * k;
    return { ...point, terrainOffset: (point.terrainOffset || 0) + (X2 - X) / width,
      position: E.Board.combatPosition(s * (Z2 - E.Config.villagePresentation.regionCenter)) };
  }

  // ── Rive des pêcheurs ──────────────────────────────────────────────────────────────────────────────────────────
  // Places au sec autour du lac, les plus proches de la porte du village d'abord ; anneaux successifs au besoin.
  function shoreSpots(state, village, count) {
    const lake = village.terrain?.lake;
    if (!lake || count <= 0) return [];
    const c = cfg(), ai = E.Config.characterAI, presentation = E.Config.villagePresentation, env = E.Config.environment3d;
    const width = widthOf(state), slots = slotCenters(village), spots = [];
    const far = village.biome === "littoral" ? env.waterStart - .04 : env.tileHalfDepth - .05;
    for (let ring = 0; spots.length < count && ring < 4; ring++) {
      const extra = ai.bodyRadius + c.shoreGap + ring * c.fisherSpacing;
      const RX = lake.rx * width + extra, RZ = lake.rz + extra;
      const perimeter = Math.PI * (3 * (RX + RZ) - Math.sqrt((3 * RX + RZ) * (RX + 3 * RZ)));
      const n = Math.max(6, Math.floor(perimeter / c.fisherSpacing)), found = [];
      for (let i = 0; i < n; i++) {
        const angle = i / n * TAU + ring * .37, X = lake.x * width + RX * Math.cos(angle), Z = lake.z + RZ * Math.sin(angle);
        if (Math.abs(X) > ai.columnHalfWidth * width - ai.bodyRadius || Z < presentation.front + .05 || Z > far) continue;
        if (slots.some(([sx, sz]) => Math.hypot(sx * width - X, sz - Z) < E.Config.economicHitboxes.cropRadius)) continue;
        found.push({ X, Z, d: Math.hypot(X, Z - presentation.front) });
      }
      found.sort((a, b) => a.d - b.d);
      spots.push(...found);
    }
    return spots.slice(0, count).map(({ X, Z }) => ({ x: X / width, z: Z }));
  }
  // Point du plateau d'une place de la tuile (x non élargi, z du propriétaire).
  function boardPoint(village, x, z) {
    return { lanePosition: village.lane, terrainOffset: x,
      position: E.Board.combatPosition(sign(village.ownerId) * (z - E.Config.villagePresentation.regionCenter)) };
  }

  // ── Plateau 2D ─────────────────────────────────────────────────────────────────────────────────────────────────
  // Même projection que les personnages du plateau 2D (js/ui.js), ramenée à la région : rouge en haut, bleu en bas,
  // chaque région occupant la moitié de la hauteur. Pourcentages de la région.
  function region2D(village, x, z) {
    const projection = E.Config.boardProjection, s = sign(village.ownerId);
    const top = (s * (z - E.Config.villagePresentation.regionCenter) - projection.originZ) / projection.positionScale;
    return { left: (.5 + x / E.Config.board.laneSpacing) * 100, top: (village.ownerId === "red" ? top : top - 50) * 2 };
  }

  E.FataLake = Object.freeze({ place, fits, outline, shoreFactor, wet, ashore, shoreSpots, boardPoint, region2D });
}());
