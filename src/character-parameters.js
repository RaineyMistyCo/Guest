(() => {
  "use strict";
  const Guest = window.Guest;

  const CHARACTER_DEFAULTS = Object.freeze({
    height: 1,
    build: 1,
    headSize: 1,
    faceShape: "round",
    skinColor: "#edbf97",
    hairStyle: "crop",
    hairColor: "#5c4037",
    eyeStyle: "dot",
    eyeSize: 1,
    eyeSpacing: 1,
    eyeColor: "#42342e",
    browStyle: "soft",
    noseSize: 1,
    mouthStyle: "smile",
    blush: 0.6,
    outfit: "tee",
    topColor: "#d77b52",
    bottomColor: "#5c7772",
    shoeColor: "#f4e6c8",
  });

  const CHARACTER_OPTIONS = Object.freeze({
    faceShape: ["round", "oval", "softSquare", "wide"],
    hairStyle: ["crop", "bob", "curly", "bun", "pigtails", "long"],
    eyeStyle: ["dot", "round", "smile", "sleepy"],
    browStyle: ["soft", "straight", "arched"],
    mouthStyle: ["smile", "neutral", "grin"],
    outfit: ["tee", "sweater", "overalls", "dress"],
  });

  const CHARACTER_RANGES = Object.freeze({
    height: [0.84, 1.18],
    build: [0.82, 1.24],
    headSize: [0.9, 1.12],
    eyeSize: [0.75, 1.3],
    eyeSpacing: [0.8, 1.2],
    noseSize: [0.6, 1.4],
    blush: [0, 1],
  });

  const CHARACTER_COLORS = Object.freeze({
    skin: ["#f6dfc8", "#f0ceaf", "#edbf97", "#dca77e", "#bc855e", "#a36d4f", "#87563f", "#653e30"],
    hair: ["#382d2b", "#5c4037", "#825b40", "#b08b58", "#d9bd83", "#ac6b4e", "#8b8591", "#dedbd0"],
    eyes: ["#42342e", "#6c5140", "#62705a", "#526b7a", "#797085"],
    clothes: ["#d77b52", "#e7b075", "#e6cb85", "#8b9b72", "#5c7772", "#7296a4", "#8a829e", "#bd8893", "#f1e4ca", "#4c535a"],
  });

  function normalizeCharacterParameters(value) {
    const candidate = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const source = candidate.appearance && typeof candidate.appearance === "object" ? candidate.appearance : candidate;
    const result = { ...CHARACTER_DEFAULTS };
    for (const key of Object.keys(result)) {
      if (Object.hasOwn(CHARACTER_RANGES, key)) {
        const number = Number(source[key]);
        if (Number.isFinite(number)) {
          const [min, max] = CHARACTER_RANGES[key];
          result[key] = Math.max(min, Math.min(max, number));
        }
      } else if (Object.hasOwn(CHARACTER_OPTIONS, key)) {
        if (CHARACTER_OPTIONS[key].includes(source[key])) result[key] = source[key];
      } else if (typeof source[key] === "string" && /^#[0-9a-f]{6}$/i.test(source[key])) {
        result[key] = source[key].toLowerCase();
      }
    }
    return result;
  }

  function randomCharacterParameters() {
    const pick = values => values[Math.floor(Math.random() * values.length)];
    const between = (min, max) => Math.round((min + Math.random() * (max - min)) * 100) / 100;
    return normalizeCharacterParameters({
      height: between(0.9, 1.12), build: between(0.9, 1.17), headSize: between(0.95, 1.08),
      faceShape: pick(CHARACTER_OPTIONS.faceShape), skinColor: pick(CHARACTER_COLORS.skin),
      hairStyle: pick(CHARACTER_OPTIONS.hairStyle), hairColor: pick(CHARACTER_COLORS.hair),
      eyeStyle: pick(CHARACTER_OPTIONS.eyeStyle), eyeSize: between(0.9, 1.16),
      eyeSpacing: between(0.9, 1.1), eyeColor: pick(CHARACTER_COLORS.eyes),
      browStyle: pick(CHARACTER_OPTIONS.browStyle), noseSize: between(0.8, 1.2),
      mouthStyle: pick(CHARACTER_OPTIONS.mouthStyle), blush: between(0.25, 0.8),
      outfit: pick(CHARACTER_OPTIONS.outfit), topColor: pick(CHARACTER_COLORS.clothes),
      bottomColor: pick(CHARACTER_COLORS.clothes), shoeColor: pick(CHARACTER_COLORS.clothes),
    });
  }

  // Both pages edit one current character. Storage remembers browser settings;
  // the channel updates already-open pages on the same website.
  const storageKey = "guest.current-character.v1";
  const listeners = new Set();
  let current = normalizeCharacterParameters({});
  let channel = null;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) current = normalizeCharacterParameters(JSON.parse(saved));
  } catch { /* Local file and private browsing storage can be unavailable. */ }
  try {
    channel = new BroadcastChannel(storageKey);
    channel.addEventListener("message", event => {
      if (event.data?.type === "character-change") commit(event.data.parameters, false);
    });
  } catch { /* Direct page navigation and the world/editor link still work. */ }

  function rememberInAddress(parameters) {
    if (location.protocol !== "file:") return;
    try {
      const url = new URL(location.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      hash.set("character", JSON.stringify(parameters));
      url.hash = hash.toString();
      history.replaceState(null, "", url.href);
    } catch { /* The navigation links also carry the current appearance. */ }
  }

  function commit(value, broadcast) {
    const next = normalizeCharacterParameters(value);
    const changed = JSON.stringify(next) !== JSON.stringify(current);
    current = next;
    try { localStorage.setItem(storageKey, JSON.stringify(current)); } catch { /* Optional browser persistence. */ }
    rememberInAddress(current);
    if (changed) {
      listeners.forEach(listener => listener({ ...current }));
      if (broadcast && channel) channel.postMessage({ type: "character-change", parameters: current });
    }
    return { ...current };
  }

  function readCharacterParameters() {
    try {
      const encoded = new URLSearchParams(location.hash.slice(1)).get("character");
      if (encoded) commit(JSON.parse(encoded), true);
    } catch { /* Keep the current character if the address has invalid data. */ }
    return { ...current };
  }

  function getCurrentCharacter() {
    return { ...current };
  }

  function setCurrentCharacter(value) {
    return commit(value, true);
  }

  function onCharacterChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  window.addEventListener("storage", event => {
    if (event.key !== storageKey || !event.newValue) return;
    try { commit(JSON.parse(event.newValue), false); } catch { /* Ignore invalid settings. */ }
  });
  window.addEventListener("hashchange", readCharacterParameters);

  Object.assign(Guest, {
    CHARACTER_DEFAULTS, CHARACTER_OPTIONS, CHARACTER_RANGES, CHARACTER_COLORS,
    normalizeCharacterParameters, randomCharacterParameters, readCharacterParameters,
    getCurrentCharacter, setCurrentCharacter, onCharacterChange,
  });
})();
