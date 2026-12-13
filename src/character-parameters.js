(() => {
  "use strict";
  const Guest = window.Guest;
  const DRESS_SLOTS = Object.freeze(["hair","features","expression","outfit","shoes"]);
  const CHARACTER_DEFAULTS = Object.freeze({
    height: 1, build: 1, headSize: 1, faceShape: "round", skinColor: "#fac09b",
    hair:"", features:"", expression:"", outfit:"", shoes:"",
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
    for (const slot of DRESS_SLOTS) if (["A","B","C"].includes(source[slot])) result[slot]=source[slot];
    return result;
  }

  function randomCharacterParameters() {
    const sample = (a,b) => Math.round(100*(a+Math.random()*(b-a)))/100;
    return { ...getCurrentCharacter(), height: sample(0.87,1.16), build: sample(0.81,1.24),
      headSize: sample(0.9,1.12), faceShape: CHARACTER_OPTIONS.faceShape[Math.floor(Math.random()*4)] };
  }

  const storageKey = "guest.clay-body.v1";
  const listeners = new Set();
  const source = Math.random().toString(36).slice(2);
  let current = normalizeCharacterParameters(Object.fromEntries(DRESS_SLOTS.map(k=>[k,"A"])));
  let revision = -1, writer = "";
  let channel = null, addressTimer;
  let stored = false;

  function getCurrentCharacter() { return { ...current }; }
  function characterSnapshot() { return { ...current, revision, writer }; }
  function onCharacterChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  // Navigation payloads bootstrap a new document only once. A stale URL must
  // never replace a more recent edit on reload or back/forward navigation.
  function syncAddress() {
    clearTimeout(addressTimer);
    try {
      const url = new URL(location.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      if (stored) hash.delete("character");
      else hash.set("character", JSON.stringify(characterSnapshot()));
      url.hash = hash.toString();
      if (url.href !== location.href) history.replaceState(history.state, "", url.href);
    } catch { /* The links carry a copy even when history is unavailable. */ }
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(characterSnapshot()));
      stored = true;
    } catch { stored = false; }
    if (!stored) {
      clearTimeout(addressTimer);
      addressTimer = setTimeout(syncAddress, 160);
    }
  }

  // One ordering for storage events, direct window messages and fallback
  // broadcasts. A receiver never publishes the same edit as a new one.
  function receiveCharacter(record, fromStorage = false) {
    if (!record || !Number.isFinite(record.height)) return;
    const stamp = Number.isSafeInteger(record.revision) && record.revision >= 0 ? record.revision : 0;
    const author = typeof record.writer === "string" ? record.writer : "";
    if (stamp < revision || (stamp === revision && author <= writer)) return;
    revision = stamp;
    writer = author;
    const next = normalizeCharacterParameters(record);
    const changed = JSON.stringify(next) !== JSON.stringify(current);
    current = next;
    if (fromStorage) stored = true;
    else if (location.protocol === "file:" || !stored) save();
    if (changed) listeners.forEach(listener => listener(getCurrentCharacter()));
  }

  function readStorage() {
    try {
      const value = localStorage.getItem(storageKey);
      if (value) receiveCharacter(JSON.parse(value), true);
      stored = true;
    } catch { /* Local storage may be unavailable. */ }
  }

  function readCharacterParameters() {
    readStorage();
    const encoded = new URLSearchParams(location.hash.slice(1)).get("character");
    if (encoded) {
      try {
        const before = revision;
        receiveCharacter(JSON.parse(encoded));
        if (revision > before && stored && location.protocol !== "file:") save();
      } catch { /* Ignore malformed links. */ }
      syncAddress();
    }
    if (revision < 0) revision = 0;
    return getCurrentCharacter();
  }

  function setCurrentCharacter(value) {
    const next = normalizeCharacterParameters(value);
    if (JSON.stringify(next) === JSON.stringify(current)) return getCurrentCharacter();
    current = next;
    revision = Math.max(Date.now(), revision + 1);
    writer = source;
    save();
    listeners.forEach(listener => listener(getCurrentCharacter()));
    if (!stored && channel) channel.postMessage(characterSnapshot());
    return getCurrentCharacter();
  }

  try {
    channel = new BroadcastChannel(storageKey);
    channel.addEventListener("message", event => receiveCharacter(event.data));
  } catch { /* Direct messages still cover an editor opened by the world. */ }
  window.addEventListener("storage", event => {
    if (event.key !== storageKey || !event.newValue) return;
    try { receiveCharacter(JSON.parse(event.newValue), true); } catch { /* Ignore invalid settings. */ }
  });
  window.addEventListener("pageshow", event => { if (event.persisted) readStorage(); });
  window.addEventListener("hashchange", readCharacterParameters);
  window.addEventListener("pagehide", () => { if (!stored) syncAddress(); });

  Object.assign(Guest, {
    DRESS_SLOTS, CHARACTER_DEFAULTS, CHARACTER_OPTIONS, CHARACTER_RANGES, CHARACTER_COLORS,
    normalizeCharacterParameters, randomCharacterParameters, readCharacterParameters,
    getCurrentCharacter, setCurrentCharacter, onCharacterChange, characterSnapshot, receiveCharacter,
  });
})();
