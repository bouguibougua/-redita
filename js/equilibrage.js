// Page d’analyse du journal d’équilibrage (equilibrage.html) : vue d’ensemble, légendes, parties,
// valeurs provisoires de config.js. Lecture seule, sauf import (fusion) et « Vider le journal ».
(function () {
  "use strict";
  const E = window.Eredita;
  const J = E.MatchJournal;
  const $ = selector => document.querySelector(selector);
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const nameOf = id => E.Mythology?.get(id)?.name || id;
  const modeNames = { solo: "Solo contre l’IA", local: "Local partagé", host: "En ligne (hôte)", guest: "En ligne (invité)" };
  const sideNames = { red: "Rouge", blue: "Bleu", draw: "Égalité" };
  const reasons = { destruction: "Villages détruits", concede: "Abandon", draw: "Égalité" };
  const percent = value => value === null || value === undefined ? "—" : `${Math.round(value * 100)} %`;
  const clock = seconds => {
    if (!Number.isFinite(seconds)) return "—";
    const total = Math.round(seconds), minutes = Math.floor(total / 60);
    return `${minutes} min ${String(total % 60).padStart(2, "0")} s`;
  };
  const currentHash = J.fingerprint(E.Config);
  let entries = J.read();

  function filtered() {
    const mode = $("#journal-mode").value, config = $("#journal-config").value;
    return entries.filter(entry => (!mode || (mode === "online" ? ["host", "guest"].includes(entry.mode) : entry.mode === mode))
      && (!config || entry.configHash === config));
  }
  function table(target, head, rows) {
    target.replaceChildren();
    const thead = el("thead"), headRow = el("tr");
    head.forEach(label => { const th = el("th", "", label); th.scope = "col"; headRow.append(th); });
    thead.append(headRow);
    const tbody = el("tbody");
    for (const row of rows) {
      const tr = el("tr");
      row.forEach((value, index) => { const cell = el(index === 0 ? "th" : "td"); if (index === 0) cell.scope = "row"; cell.append(value instanceof Node ? value : document.createTextNode(String(value))); tr.append(cell); });
      tbody.append(tr);
    }
    target.append(thead, tbody);
  }
  function tile(label, value, detail = "") {
    const box = el("div", "journal-tile");
    box.append(el("p", "journal-tile-label", label), el("p", "journal-tile-value", value));
    if (detail) box.append(el("p", "journal-tile-detail", detail));
    return box;
  }
  function renderConfigs() {
    const select = $("#journal-config"), chosen = select.value;
    const hashes = [...new Set(entries.map(entry => entry.configHash))];
    select.replaceChildren(new Option("Tous", ""));
    for (const hash of hashes) select.append(new Option(hash === currentHash ? `Actuels (${hash})` : `Anciens (${hash})`, hash));
    if ([...select.options].some(option => option.value === chosen)) select.value = chosen;
  }
  function renderHistogram(list) {
    const box = $("#journal-histogram"); box.replaceChildren();
    if (!list.length) return;
    const step = 120, bins = new Map();
    for (const entry of list) { const bin = Math.floor(entry.duration / step); bins.set(bin, (bins.get(bin) || 0) + 1); }
    const first = Math.min(...bins.keys()), last = Math.max(...bins.keys()), peak = Math.max(...bins.values());
    const labels = [];
    for (let bin = first; bin <= last; bin += 1) {
      const count = bins.get(bin) || 0, bar = el("div", "journal-bar");
      const label = `${bin * 2}–${bin * 2 + 2} min`;
      bar.style.setProperty("--h", String(count / peak));
      bar.append(el("span", "journal-bar-count", String(count)), el("span", "journal-bar-fill"), el("span", "journal-bar-label", label));
      bar.title = `${label} : ${count} partie${count > 1 ? "s" : ""}`;
      labels.push(`${label} : ${count}`);
      box.append(bar);
    }
    box.setAttribute("aria-label", `Répartition des durées : ${labels.join(", ")}`);
  }
  function render() {
    renderConfigs();
    const list = filtered(), summary = J.summarize(list);
    $("#journal-empty").hidden = entries.length > 0;
    document.querySelectorAll(".journal-section").forEach(section => { section.hidden = "always" in section.dataset ? false : !list.length; });
    $("#journal-status").textContent = `${entries.length} partie${entries.length > 1 ? "s" : ""} dans ce navigateur${list.length !== entries.length ? ` · ${list.length} avec ces filtres` : ""}.`;
    // Vue d’ensemble.
    $("#journal-tiles").replaceChildren(
      tile("Parties", String(summary.count), `${summary.conceded} abandon${summary.conceded > 1 ? "s" : ""} · ${summary.overtime} prolongation${summary.overtime > 1 ? "s" : ""}`),
      tile("Durée moyenne", clock(summary.duration.average), `médiane ${clock(summary.duration.median)}`),
      tile("Plus courte · plus longue", `${clock(summary.duration.min)} · ${clock(summary.duration.max)}`),
      tile("Victoires Rouge · Bleu", `${percent(summary.winRate.red)} · ${percent(summary.winRate.blue)}`, `${summary.wins.red} · ${summary.wins.blue} · ${summary.draws} égalité${summary.draws > 1 ? "s" : ""}`),
      tile("Première légende", clock(summary.firstLegendAt.average), "moment moyen du premier lancer"));
    renderHistogram(list);
    table($("#journal-modes"), ["Mode", "Parties", "Rouge", "Bleu", "Égalités", "Durée moyenne"],
      Object.entries(summary.byMode).map(([mode, item]) => [modeNames[mode] || mode, item.count, item.wins.red, item.wins.blue, item.wins.draw, clock(item.duration.average)]));
    const average = value => value === null ? "—" : value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    table($("#journal-sides"), ["Camp", "Pertes", "Or restant", "Villages debout", "Légendes invoquées"],
      ["red", "blue"].map(side => [sideNames[side], average(summary.sides[side].lost), average(summary.sides[side].gold),
        average(summary.sides[side].villagesStanding), average(summary.sides[side].legends)]));
    // Légendes.
    table($("#journal-legends"), ["Légende", "Lancers", "Parties", "Victoires", "Moment moyen", "Niveaux (lancers)"],
      summary.legends.map(item => [nameOf(item.id), item.activations, item.matches, `${percent(item.winRate)} (${item.wins}/${item.matches})`, clock(item.averageAt),
        Object.entries(item.byLevel).map(([level, count]) => `niv. ${level} : ${count}`).join(" · ")]));
    const used = new Set(summary.legends.map(item => item.id));
    const unused = (E.Mythology?.all || []).filter(legend => !used.has(legend.id)).map(legend => legend.name);
    $("#journal-unused").textContent = unused.length ? `Jamais lancées dans ces parties : ${unused.join(", ")}.` : "Toutes les légendes ont été lancées au moins une fois.";
    // Parties.
    const legendsOf = (entry, side) => (entry.activations || []).filter(item => item.playerId === side).map(item => nameOf(item.legendId)).join(", ") || "—";
    table($("#journal-matches"), ["Date", "Mode", "Durée", "Vainqueur", "Fin", "Légendes Rouge", "Légendes Bleu", "Villages debout (R · B)"],
      list.map(entry => [new Date(entry.recordedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }), modeNames[entry.mode] || entry.mode,
        clock(entry.duration), sideNames[entry.result] || "—", reasons[entry.reason] || entry.reason, legendsOf(entry, "red"), legendsOf(entry, "blue"),
        `${entry.players.red?.villagesStanding ?? "—"} · ${entry.players.blue?.villagesStanding ?? "—"}`]));
  }

  // Valeurs provisoires : lues dans le texte de config.js (commentaires TEMP_BALANCE_VALUE et ligne de réglage suivante).
  async function renderTemporaryValues() {
    const box = $("#journal-temp");
    let text = "";
    try { text = await fetch("js/config.js", { cache: "no-cache" }).then(response => response.ok ? response.text() : ""); } catch {}
    if (!text) { box.textContent = "Lecture de js/config.js impossible ici (ouvrez la page depuis le serveur du jeu)."; return; }
    // Réglages de présentation (affichage, sons, menus, casque) : listés à part, ils ne changent pas l’équilibre.
    const presentationSections = new Set(["villagePresentation", "villageModels", "cropModels", "livestockModels", "audio", "intro", "menu", "xr",
      "characterModels", "characterLocomotion", "legendMotion", "visualEffects", "characterHud"]);
    const presentationNote = /visuel|présentation|sans effet|sans incidence|rendu|échelle|confort|volumes|disposition|fenêtres|révélation/i;
    const lines = text.split("\n"), rules = new Map(), visual = new Map();
    // Seuls les réglages comptent : l’en-tête de config.js explique le marqueur avant l’objet Config.
    const start = Math.max(0, lines.findIndex(line => /Eredita\.Config\s*=\s*\{/.test(line)));
    let section = "Général";
    lines.forEach((line, index) => {
      if (index < start) return;
      const top = line.match(/^ {4}([A-Za-z][\w]*): [{[]/);
      if (top) section = top[1];
      if (!line.includes("TEMP_BALANCE_VALUE")) return;
      const [code, comment = ""] = line.split("//");
      let setting = code.trim();
      if (!setting) for (let next = index + 1; next < lines.length; next += 1) {
        const candidate = lines[next].trim();
        if (candidate && !candidate.startsWith("//")) { setting = candidate.replace(/\s*\/\/.*$/, ""); break; }
      }
      const note = comment.replace(/TEMP_BALANCE_VALUE\s*[—-]?\s*/, "").trim();
      const presentation = presentationSections.has(section) || presentationNote.test(note);
      const target = presentation ? visual : rules;
      if (!target.has(section)) target.set(section, []);
      target.get(section).push({ line: index + 1, setting, note });
    });
    const count = groups => [...groups.values()].reduce((sum, list) => sum + list.length, 0);
    const total = count(rules) + count(visual);
    $("#temp-title").textContent = `Valeurs provisoires (${total})`;
    box.replaceChildren();
    const block = (title, groups, kind) => {
      const heading = el("h3", "", `${title} (${count(groups)})`); heading.dataset.kind = kind; box.append(heading);
      for (const [name, list] of groups) {
        const details = el("details", "journal-temp-group"); details.dataset.kind = kind;
        details.append(el("summary", "", `${name} · ${list.length}`));
        const items = el("ul");
        for (const item of list) {
          const li = el("li");
          li.append(el("code", "", item.setting), el("span", "journal-temp-line", ` ligne ${item.line}`));
          if (item.note) li.append(el("p", "", item.note));
          items.append(li);
        }
        details.append(items); box.append(details);
      }
    };
    block("Règles de jeu à équilibrer", rules, "rules");
    block("Présentation, sans effet sur l’équilibre", visual, "visual");
    box.dataset.count = String(total); box.dataset.rules = String(count(rules));
  }

  // Fluidité mesurée (js/perf-probe.js, « ?perf=1 ») : mesures gardées dans ce navigateur.
  function perfVerdict(item) {
    const ratio = item.fps / (item.target || 60);
    if (ratio >= .95 && item.slow < 5) return ["Fluide", "good"];
    if (ratio >= .8 && item.slow < 15) return ["À surveiller", "warn"];
    return ["Saccadé", "bad"];
  }
  function renderPerf() {
    const probe = E.PerfProbe, list = probe ? probe.read() : [];
    $("#perf-empty").hidden = list.length > 0;
    $("#perf-export").disabled = $("#perf-clear").disabled = !list.length;
    $("#perf-title").textContent = list.length ? `Fluidité mesurée (${list.length} mesure${list.length > 1 ? "s" : ""})` : "Fluidité mesurée";
    const groups = new Map();
    for (const item of list) {
      const key = `${item.screen} · ${item.device?.name || "?"}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    const number = (value, digits = 0) => Number.isFinite(value) ? value.toLocaleString("fr-FR", { maximumFractionDigits: digits }) : "—";
    $("#perf-tiles").replaceChildren(...[...groups].map(([key, items]) => {
      const fps = items.reduce((sum, item) => sum + item.fps, 0) / items.length;
      const worst = items.reduce((max, item) => Math.max(max, item.p95 ?? 0), 0);
      const [label, kind] = perfVerdict({ fps, target: items[0].target, slow: items.reduce((sum, item) => sum + item.slow, 0) / items.length });
      const box = tile(key, `${number(fps)} i/s`, `cible ${items[0].target} · pire p95 ${number(worst, 1)} ms · ${label}`);
      box.dataset.verdict = kind;
      return box;
    }));
    table($("#perf-table"), ["Date", "Écran", "Appareil", "Durée", "Images/s (cible)", "Médiane · p95", "Lentes", "Appels", "Triangles", "Textures", "Mémoire JS", "Verdict"],
      list.map(item => {
        const [label, kind] = perfVerdict(item), verdict = el("span", `journal-verdict journal-verdict-${kind}`, label);
        return [new Date(item.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium" }), item.screen,
          `${item.device?.name || "?"} · ×${item.device?.pixelRatio ?? "?"} · ${item.device?.screen || "?"}`, `${number(item.seconds)} s`,
          `${number(item.fps)} (${item.target})`, `${number(item.median, 1)} · ${number(item.p95, 1)} ms`, `${number(item.slow, 1)} %`,
          number(item.calls), number(item.triangles), number(item.textures), item.memoryMb === null ? "—" : `${number(item.memoryMb)} Mo`, verdict];
      }));
  }

  function download(name, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = el("a"); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  $("#journal-export-json").addEventListener("click", () => download(`eredita-journal-${stamp()}.json`, "application/json", JSON.stringify(filtered(), null, 2)));
  // BOM : les tableurs reconnaissent l’UTF-8 (accents).
  $("#journal-export-csv").addEventListener("click", () => download(`eredita-journal-${stamp()}.csv`, "text/csv;charset=utf-8", "﻿" + J.toCSV(filtered(), nameOf)));
  $("#journal-import").addEventListener("change", async event => {
    let added = 0, rejected = 0;
    for (const file of event.target.files) {
      try {
        const data = JSON.parse(await file.text()), list = Array.isArray(data) ? data : [];
        const before = J.read().length; J.importEntries(list); added += J.read().length - before;
        if (!Array.isArray(data)) rejected += 1;
      } catch { rejected += 1; }
    }
    event.target.value = "";
    entries = J.read(); render();
    $("#journal-status").textContent = `${added} partie${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""}${rejected ? ` · ${rejected} fichier${rejected > 1 ? "s" : ""} illisible${rejected > 1 ? "s" : ""}` : ""}.`;
  });
  $("#journal-clear").addEventListener("click", () => {
    if (!confirm("Vider le journal de ce navigateur ? Exportez-le d’abord si vous voulez le garder.")) return;
    J.clear(); entries = []; render();
  });
  $("#journal-mode").addEventListener("change", render);
  $("#journal-config").addEventListener("change", render);
  $("#perf-export").addEventListener("click", () => download(`eredita-fluidite-${stamp()}.json`, "application/json", JSON.stringify(E.PerfProbe?.read() || [], null, 2)));
  $("#perf-clear").addEventListener("click", () => {
    if (!confirm("Effacer les mesures de fluidité de ce navigateur ?")) return;
    E.PerfProbe?.clear(); renderPerf();
  });
  render();
  renderPerf();
  renderTemporaryValues();
  window.addEventListener("storage", event => {
    if (event.key === J.KEY) { entries = J.read(); render(); }
    if (event.key === E.PerfProbe?.KEY) renderPerf();
  });
}());
