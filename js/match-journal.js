// Journal d’équilibrage : chaque partie terminée (solo, local, en ligne ; pas le tutoriel) est notée automatiquement
// dans le navigateur, pour régler les valeurs provisoires (TEMP_BALANCE_VALUE) sur des chiffres réels.
// Rien n’est envoyé sur le réseau : les journaux de plusieurs testeurs se fusionnent dans equilibrage.html
// (import de fichiers JSON). Voir EQUILIBRAGE.md.
(function (root) {
  "use strict";
  const E = root.Eredita = root.Eredita || {};
  const KEY = "eredita-match-journal-v1", LIMIT = 300, VERSION = 1;
  const round = (value, digits = 1) => Math.round((Number(value) || 0) * 10 ** digits) / 10 ** digits;
  const sides = ["red", "blue"];

  function read() {
    try {
      const list = JSON.parse(root.localStorage?.getItem(KEY) || "[]");
      return Array.isArray(list) ? list.filter(valid) : [];
    } catch { return []; }
  }
  function write(list) {
    try { root.localStorage?.setItem(KEY, JSON.stringify(list.slice(0, LIMIT))); return true; } catch { return false; }
  }
  function valid(entry) {
    return Boolean(entry && typeof entry === "object" && typeof entry.id === "string" && entry.id && Number.isFinite(entry.duration) && entry.players);
  }
  // Empreinte des réglages : distingue les parties jouées avant et après un changement de valeurs.
  function fingerprint(config = E.Config) {
    const text = JSON.stringify(config || {});
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
    return hash.toString(16).padStart(8, "0");
  }

  function playerSummary(state, id, mode) {
    const player = state.players?.[id] || {}, villages = player.villages || [], stats = state.matchStats?.[id] || {};
    const standing = villages.filter(village => !village.destroyed);
    return {
      name: player.name || id,
      ai: mode === "solo" && id === "blue",
      villagesStanding: standing.length, villagesTotal: villages.length,
      villageHp: Math.round(standing.reduce((sum, village) => sum + (Number(village.hp) || 0), 0)),
      residents: standing.reduce((sum, village) => sum + (village.residents || []).filter(person => !person.isLegend).length, 0),
      lost: stats.lost || 0, legends: stats.legends || 0, gold: Math.floor(Number(player.gold) || 0),
      collection: Array.isArray(player.legendPool) ? player.legendPool.length : null,
      competences: Object.keys(player.competenceBonuses || {}).length
    };
  }
  function buildEntry(state, mode, { now = Date.now(), config = E.Config } = {}) {
    if (!state || state.phase !== "ended" || mode === "tutorial") return null;
    const id = state.competenceMatchId || state.reinforcementEpoch;
    if (typeof id !== "string" || !id) return null;
    const result = ["red", "blue", "draw"].includes(state.result) ? state.result : "draw";
    return {
      version: VERSION, id, recordedAt: now, mode: mode || "inconnu", format: state.format || config?.defaultFormat || null,
      duration: round(state.elapsed), result, winner: result === "draw" ? null : result,
      reason: state.concededBy ? "concede" : result === "draw" ? "draw" : "destruction", concededBy: state.concededBy || null,
      overtime: Number.isFinite(config?.overtime?.start) && state.elapsed >= config.overtime.start,
      configHash: fingerprint(config),
      players: Object.fromEntries(sides.map(side => [side, playerSummary(state, side, mode)])),
      activations: (state.mythology?.activations || []).filter(item => sides.includes(item.playerId) && item.legendId)
        .map(item => ({ playerId: item.playerId, legendId: item.legendId, at: round(item.at), level: item.level || 0 }))
    };
  }
  // Une seule ligne par partie, même si l’écran de fin est redessiné ou si deux testeurs l’ont jouée ensemble.
  function record(state, mode) {
    const entry = buildEntry(state, mode);
    if (!entry) return null;
    const list = read();
    if (list.some(item => item.id === entry.id)) return null;
    write([entry, ...list]);
    return entry;
  }
  function merge(...lists) {
    const byId = new Map();
    for (const entry of lists.flat()) if (valid(entry) && !byId.has(entry.id)) byId.set(entry.id, entry);
    return [...byId.values()].sort((a, b) => (b.recordedAt || 0) - (a.recordedAt || 0));
  }
  function importEntries(list) {
    const merged = merge(read(), Array.isArray(list) ? list : []);
    write(merged);
    return merged.length;
  }
  function clear() { try { root.localStorage?.removeItem(KEY); } catch {} }

  function stats(values) {
    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (!sorted.length) return { average: null, median: null, min: null, max: null };
    const middle = Math.floor(sorted.length / 2);
    return { average: round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
      median: round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2), min: sorted[0], max: sorted.at(-1) };
  }
  function summarize(entries) {
    const list = entries.filter(valid), wins = { red: 0, blue: 0, draw: 0 }, byMode = {}, legends = new Map(), firsts = [];
    for (const entry of list) {
      wins[entry.result] = (wins[entry.result] || 0) + 1;
      const mode = byMode[entry.mode] ||= { count: 0, wins: { red: 0, blue: 0, draw: 0 }, durations: [] };
      mode.count += 1; mode.wins[entry.result] += 1; mode.durations.push(entry.duration);
      const seen = new Set();
      for (const activation of entry.activations || []) {
        const legend = legends.get(activation.legendId) || { id: activation.legendId, activations: 0, matches: 0, wins: 0, times: [], byLevel: {} };
        legend.activations += 1; legend.times.push(activation.at);
        legend.byLevel[activation.level || 0] = (legend.byLevel[activation.level || 0] || 0) + 1;
        const key = `${activation.legendId}:${activation.playerId}`;
        if (!seen.has(key)) { seen.add(key); legend.matches += 1; if (entry.winner === activation.playerId) legend.wins += 1; }
        legends.set(activation.legendId, legend);
      }
      if (entry.activations?.length) firsts.push(Math.min(...entry.activations.map(item => item.at)));
    }
    const decisive = list.length - wins.draw;
    return {
      count: list.length, decisive, draws: wins.draw,
      conceded: list.filter(entry => entry.reason === "concede").length,
      overtime: list.filter(entry => entry.overtime).length,
      duration: stats(list.map(entry => entry.duration)),
      wins, winRate: { red: decisive ? round(wins.red / decisive, 3) : null, blue: decisive ? round(wins.blue / decisive, 3) : null },
      byMode: Object.fromEntries(Object.entries(byMode).map(([mode, item]) => [mode, { count: item.count, wins: item.wins, duration: stats(item.durations) }])),
      legends: [...legends.values()].map(item => ({ id: item.id, activations: item.activations, matches: item.matches, wins: item.wins,
        winRate: item.matches ? round(item.wins / item.matches, 3) : null, averageAt: stats(item.times).average, byLevel: item.byLevel }))
        .sort((a, b) => b.activations - a.activations || a.id.localeCompare(b.id)),
      firstLegendAt: stats(firsts),
      // Moyennes par camp : pertes, or restant, villages debout (prix et économie).
      sides: Object.fromEntries(sides.map(side => [side, Object.fromEntries(["lost", "gold", "villagesStanding", "legends"].map(key =>
        [key, stats(list.map(entry => Number(entry.players?.[side]?.[key]))).average]))])),
      configs: [...new Set(list.map(entry => entry.configHash))].length
    };
  }
  // Export tableur (séparateur « ; » pour les tableurs en français).
  function toCSV(entries, nameOf = id => id) {
    const cell = value => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const legendsOf = (entry, side) => (entry.activations || []).filter(item => item.playerId === side)
      .map(item => `${nameOf(item.legendId)} (niv. ${item.level}, ${item.at} s)`).join(", ");
    const header = ["partie", "date", "mode", "format", "durée (s)", "vainqueur", "fin", "prolongation", "légendes Rouge", "légendes Bleu",
      "villages debout Rouge", "villages debout Bleu", "pertes Rouge", "pertes Bleu", "réglages"];
    const rows = entries.filter(valid).map(entry => [entry.id, new Date(entry.recordedAt).toISOString(), entry.mode, entry.format, entry.duration,
      entry.winner || "égalité", entry.reason, entry.overtime ? "oui" : "non", legendsOf(entry, "red"), legendsOf(entry, "blue"),
      entry.players.red?.villagesStanding, entry.players.blue?.villagesStanding, entry.players.red?.lost, entry.players.blue?.lost, entry.configHash]);
    return [header, ...rows].map(row => row.map(cell).join(";")).join("\n");
  }

  E.MatchJournal = Object.freeze({ KEY, LIMIT, VERSION, read, record, buildEntry, merge, importEntries, clear, summarize, toCSV, fingerprint });
}(typeof window !== "undefined" ? window : globalThis));
