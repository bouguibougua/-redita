(function (root) {
  "use strict";

  const saveKey = "eredita-player-v5";
  const equipmentLimit = 32;
  const initialDust = 10000;
  const branches = [
    { label: "Attaque", color: "#d65a43", logo: "assets/competences/attaque/09.png" },
    { label: "Défense", color: "#529bd6", logo: "assets/competences/defense/09.png" },
    { label: "Maléfice", color: "#a965cc", logo: "assets/competences/malefice/09.png" },
    { label: "Bénéfice", color: "#89ad51", logo: "assets/competences/benefice/01.png", wheat: true }
  ];

  function readGuest() {
    try {
      return JSON.parse(root.localStorage.getItem(saveKey)) || {};
    } catch {
      return {};
    }
  }

  function read() {
    return root.Eredita.PlayerAccount?.read() ?? readGuest();
  }

  function write(save) {
    const account = root.Eredita.PlayerAccount;
    if (account?.current()) {
      const { neutral, banks, levels, equipped, claimedRewards, destinyStars, legendCollection, legendStarterGiven } = save;
      return account.write({ neutral, banks, levels, equipped, claimedRewards, destinyStars, legendCollection, legendStarterGiven });
    }
    try { root.localStorage.setItem(saveKey, JSON.stringify(save)); return true; }
    catch { return false; }
  }

  function normalizeEquipment(loadout, skills) {
    if (!Array.isArray(loadout)) return {};
    const ranks = {};
    const ids = new Set(skills.map(skill => skill.id));
    for (const entry of loadout) {
      if (Object.keys(ranks).length === equipmentLimit) break;
      if (!Array.isArray(entry)) continue;
      const [id, rank] = entry;
      if (ids.has(id) && Number.isInteger(rank) && rank >= 1 && rank <= 3 && !Object.hasOwn(ranks, id)) ranks[id] = rank;
    }
    return ranks;
  }

  function equippedLevels(save, skills) {
    const equipped = Array.isArray(save.equipped) ? save.equipped : [];
    return normalizeEquipment(equipped.map(id => [id, save.levels?.[id]]), skills);
  }

  function progression(save, skills) {
    const equipped = equippedLevels(save, skills);
    const validAmount = amount => Number.isSafeInteger(amount) && amount >= 0;
    return {
      ...save,
      skills,
      neutral: validAmount(save.neutral) ? save.neutral : initialDust,
      banks: branches.map((_, i) => validAmount(save.banks?.[i]) ? save.banks[i] : 0),
      levels: Object.fromEntries(skills.filter(({ id }) =>
        Number.isInteger(save.levels?.[id]) && save.levels[id] >= 1 && save.levels[id] <= 3
      ).map(({ id }) => [id, save.levels[id]])),
      equipped: Object.keys(equipped)
    };
  }

  // Récompenses gagnées en partie (Réincarnation) : poussière neutre uniquement, une fois par clé.
  // Les clés déjà créditées sont gardées pour qu'une reconnexion ne crédite pas deux fois.
  const claimedLimit = 256;
  function creditRewards(rewards) {
    const save = read();
    const claimed = new Set(Array.isArray(save.claimedRewards) ? save.claimedRewards : []);
    const fresh = [];
    for (const reward of rewards) {
      if (typeof reward?.key !== "string" || claimed.has(reward.key) || !Number.isSafeInteger(reward.amount) || reward.amount <= 0) continue;
      claimed.add(reward.key); fresh.push(reward);
    }
    if (!fresh.length) return [];
    const neutral = Number.isSafeInteger(save.neutral) && save.neutral >= 0 ? save.neutral : initialDust;
    save.neutral = neutral + fresh.reduce((sum, reward) => sum + reward.amount, 0);
    save.claimedRewards = [...claimed].slice(-claimedLimit);
    return write(save) ? fresh : [];
  }

  (root.Eredita ||= {}).CompetenceProfile = {
    saveKey, equipmentLimit, initialDust, branches, read, write, readGuest, equippedLevels, normalizeEquipment, progression, creditRewards
  };
}(window));
