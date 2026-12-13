(() => {
  "use strict";
  const Guest = window.Guest;
  const CHARACTER_DEFAULTS = Object.freeze({
    height: 1, build: 1, headSize: 1, faceShape: "round", skinColor: "#fac09b",
  });
  const CHARACTER_RANGES = Object.freeze({
    height: [0.84, 1.18], build: [0.78, 1.28], headSize: [0.88, 1.14],
  });
  const CHARACTER_OPTIONS = Object.freeze({ faceShape: ["round","oval","softSquare","wide"] });
  const CHARACTER_COLORS = Object.freeze({
    skin: ["#ffe0c2","#fac09b","#df956f","#bc7957","#8d553e","#643e32"],
  });

  function normalizeCharacterParameters(value) {
    const source = value?.appearance ?? value ?? {};
    const result = { ...CHARACTER_DEFAULTS };
    for (const [key,[min,max]] of Object.entries(CHARACTER_RANGES)) {
      if (Number.isFinite(source[key])) result[key] = Math.max(min,Math.min(max,source[key]));
    }
    if (CHARACTER_OPTIONS.faceShape.includes(source.faceShape)) result.faceShape = source.faceShape;
    if (typeof source.skinColor === "string" && /^#[0-9a-f]{6}$/i.test(source.skinColor)) result.skinColor = source.skinColor.toLowerCase();
    return result;
  }

  function randomCharacterParameters() {
    const sample = (a,b) => Math.round(100*(a+Math.random()*(b-a)))/100;
    return { ...getCurrentCharacter(), height: sample(0.87,1.16), build: sample(0.81,1.24),
      headSize: sample(0.9,1.12), faceShape: CHARACTER_OPTIONS.faceShape[Math.floor(Math.random()*4)] };
  }

  // Both pages edit one current character. Storage remembers browser settings;
  // the channel updates already-open pages on the same website.
  const storageKey = "guest.clay-body.v1";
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
