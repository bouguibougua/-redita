// Étoile du destin — sauvegarde : étoiles à ouvrir, ouverture en cours, collection des légendes.
// Tout vit dans la sauvegarde existante du joueur (`eredita-player-v5`, CompetenceProfile) :
//   destinyStars = { count, active, last, history, claimed, serial }   legendCollection = { [idLégende]: exemplaires }
// Les poussières vont au véritable solde neutre (`neutral`), avec la même clé anti-doublon que
// les récompenses de partie (`claimedRewards`). Le bac à sable (mode développement) ne touche jamais
// la sauvegarde réelle.
(function (root) {
  "use strict";
  const E = root.Eredita = root.Eredita || {};
  const claimLimit = 256;
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  const clone = value => JSON.parse(JSON.stringify(value ?? {}));
  const core = () => E.StarOpeningCore;
  const config = () => core().normalizeConfig(E.Config.starOpening);
  const legendIds = () => (E.Mythology?.all || []).map(legend => legend.id);

  function localStore() {
    return {
      sandbox: false,
      read: () => E.CompetenceProfile.read(),
      write(save) {
        try { root.localStorage.setItem(E.CompetenceProfile.saveKey, JSON.stringify(save)); return true; } catch { return false; }
      }
    };
  }
  function memoryStore(initial) {
    let data = clone(initial);
    return { sandbox: true, read: () => clone(data), write(save) { data = clone(save); return true; } };
  }

  // Profil sans section Étoile du destin : il reçoit la dotation de départ (Config.starOpening.initialStars).
  const initialStars = () => valid(E.Config.starOpening.initialStars) ? E.Config.starOpening.initialStars : 0;
  function remember(stars, opening) {
    if (!opening?.id || !opening.result || stars.history.some(entry => entry.id === opening.id)) return;
    stars.history.unshift({ id: opening.id, completedAt: opening.completedAt || null, result: clone(opening.result) });
  }
  function section(save) {
    const raw = save.destinyStars && typeof save.destinyStars === "object" ? save.destinyStars : null;
    if (!raw) return { count: initialStars(), active: null, last: null, history: [], claimed: [], serial: 0 };
    const stars = { count: valid(raw.count) ? raw.count : 0, active: raw.active && typeof raw.active === "object" ? raw.active : null,
      last: raw.last && typeof raw.last === "object" ? raw.last : null, claimed: Array.isArray(raw.claimed) ? raw.claimed : [],
      history: Array.isArray(raw.history) ? raw.history.filter(entry => entry && typeof entry.id === "string" && entry.result) : [],
      serial: valid(raw.serial) ? raw.serial : 0 };
    // Les anciens profils ne conservaient que le dernier résultat : on le reprend sans inventer sa date.
    remember(stars, stars.last);
    if (stars.active?.finished && stars.active.distributed) remember(stars, stars.active);
    return stars;
  }
  const neutral = save => valid(save.neutral) ? save.neutral : E.CompetenceProfile.initialDust;
  function collectionOf(save) {
    const raw = save.legendCollection && typeof save.legendCollection === "object" ? save.legendCollection : {};
    const known = new Set(legendIds());
    return Object.fromEntries(Object.entries(raw).filter(([id, copies]) => known.has(id) && valid(copies) && copies > 0));
  }

  function createProfile(store = localStore()) {
    // Lecture, modification et écriture en une seule fois : aucune étape ne peut être rejouée à moitié.
    function mutate(change) {
      const save = store.read(), stars = section(save);
      const result = change(save, stars);
      save.destinyStars = stars;
      if (!store.write(save)) throw new Error("Sauvegarde impossible : stockage local indisponible");
      return result;
    }
    // Distribution unique : poussières au solde neutre, exemplaire de légende dans la collection.
    function distribute(save, stars, opening) {
      if (opening.distributed) { remember(stars, opening); return opening; }
      const cfg = config(), reward = core().rewards(opening, cfg);
      const claimedRewards = new Set(Array.isArray(save.claimedRewards) ? save.claimedRewards : []);
      const dustKey = `etoile:${opening.id}:poussieres`;
      if (reward.dust > 0 && !claimedRewards.has(dustKey)) {
        save.neutral = neutral(save) + reward.dust;
        claimedRewards.add(dustKey);
        save.claimedRewards = [...claimedRewards].slice(-claimLimit);
      }
      let legend = null;
      if (reward.legendId) {
        const key = `etoile:${opening.id}:legende`, claimed = new Set(stars.claimed);
        const collection = collectionOf(save);
        const copy = core().addLegendCopy(collection[reward.legendId] || 0, cfg.thresholds);
        if (!claimed.has(key)) {
          collection[reward.legendId] = copy.after.copies;
          save.legendCollection = collection;
          claimed.add(key); stars.claimed = [...claimed].slice(-claimLimit);
        }
        legend = { id: reward.legendId, mention: copy.mention, before: copy.before, after: copy.after };
      }
      const done = { ...opening, distributed: true, completedAt: opening.completedAt || Date.now(),
        result: { dust: reward.dust, entries: reward.entries, finalRarity: reward.finalRarity, legend } };
      // Même écriture que les gains : fermer avant l’animation finale ne perd pas l’historique.
      remember(stars, done);
      return done;
    }

    return {
      sandbox: store.sandbox,
      snapshot() {
        const save = store.read(), stars = section(save);
        return { count: stars.count, active: stars.active, last: stars.last, history: stars.history, neutral: neutral(save), collection: collectionOf(save) };
      },
      // Crédit d’étoiles, une seule fois par clé (ex. « <partie>:victoire:red »).
      grant(key, amount = 1) {
        if (typeof key !== "string" || !key || !valid(amount) || amount <= 0) return 0;
        return mutate((save, stars) => {
          const claimed = new Set(stars.claimed);
          if (claimed.has("gain:" + key)) return 0;
          claimed.add("gain:" + key); stars.claimed = [...claimed].slice(-claimLimit);
          stars.count += amount;
          return amount;
        });
      },
      // Commence une ouverture (consomme une étoile) ou reprend celle qui est en cours.
      start({ forced = null } = {}) {
        return mutate((save, stars) => {
          if (stars.active) return stars.active;
          if (stars.count < 1) return null;
          stars.count -= 1; stars.serial += 1;
          // Tirages forcés : bac à sable uniquement, jamais sur la sauvegarde réelle.
          stars.active = core().createOpening(config(), { id: `${Date.now().toString(36)}-${stars.serial}`, forced: store.sandbox ? forced : null });
          return stars.active;
        });
      },
      // Un clic : le résultat est enregistré avant toute animation ; la fin distribue dans la même écriture.
      click() {
        return mutate((save, stars) => {
          if (!stars.active || stars.active.finished) return null;
          const { opening, step } = core().resolveClick(stars.active, config(), { legendIds: legendIds() });
          stars.active = opening.finished ? distribute(save, stars, opening) : opening;
          return { opening: stars.active, step };
        });
      },
      // Termine une ouverture distribuée (ou rattrape une distribution interrompue).
      acknowledge() {
        return mutate((save, stars) => {
          if (!stars.active?.finished) return null;
          const done = distribute(save, stars, stars.active);
          stars.last = { id: done.id, result: done.result, mythic: done.mythic, rarity: done.rarity, completedAt: done.completedAt || null };
          stars.active = null;
          return done;
        });
      },
      // Au chargement : une ouverture terminée mais non distribuée est rattrapée sans doublon.
      recover() {
        return mutate((save, stars) => {
          if (stars.active?.finished && !stars.active.distributed) stars.active = distribute(save, stars, stars.active);
          return stars.active;
        });
      },
      legendStatus(id) {
        const save = store.read();
        return core().legendLevel(collectionOf(save)[id] || 0, config().thresholds);
      }
    };
  }

  // Effets par niveau, à configurer légende par légende (aucun bonus n’est appliqué en partie pour l’instant).
  const levelEffects = (id, level) => E.Config.legendLevels?.effects?.[id]?.[level] || null;

  const real = createProfile();
  E.StarProfile = Object.freeze({
    ...real,
    createSandbox: (seed = {}) => createProfile(memoryStore({ ...E.CompetenceProfile.read(), ...seed })),
    levelEffects,
    config
  });
}(window));
