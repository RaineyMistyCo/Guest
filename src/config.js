(() => {
  "use strict";
  const Guest = (window.Guest = {});

// World units are metres. The shore, walking surface and stream share the same island coordinates.
const WORLD = Object.freeze({
  radius: 16.5,
  groundY: 0.1,
  playerRadius: 0.27,
  seed: 617,
});
const MOTION = Object.freeze({
  walkSpeed: 2.15,
  runSpeed: 4.1,
  acceleration: 16,
  deceleration: 21,
  turnRate: 16,
});
const VIEW = Object.freeze({
  height: 5.75,
  followRate: 11,
});
const PALETTE = Object.freeze({
  sky: "#dfe9d8",
  grass: "#a5c66f",
  grassLight: "#b0cc7c",
  grassDark: "#86ae58",
  dirt: "#c5ab80",
  soil: "#dbbf90",
  foliage: "#77a768",
  foliageLight: "#9cbd72",
  trunk: "#b78759",
  ivory: "#fff3d7",
  coral: "#dc8f74",
  gold: "#ecc76b",
  skin: "#edbf97",
  hair: "#5c4037",
  shirt: "#d77b52",
  shorts: "#5c7772",
  shoe: "#f4e6c8",
});

function seededRandom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

Object.assign(Guest, { WORLD, MOTION, VIEW, PALETTE, seededRandom });
})();
