(() => {
  "use strict";
  const Guest = window.Guest;
const { createRenderer, createWorld, createCharacter, createInput, createMotion, stepMotion, createFollowCamera, WORLD } = Guest;

const message = document.querySelector("#message");

try {
  start();
} catch (error) {
  console.error(error);
  message.textContent = "无法创建三维画面，请使用支持 WebGL 2 的浏览器并开启硬件加速。";
  message.hidden = false;
}

function start() {
  const graphics = createRenderer(document.querySelector("#world"));
  const world = createWorld(graphics.scene);
  const character = createCharacter(graphics.scene, Guest.readCharacterParameters(), {worldView:true});
  let pendingAppearance = null;
  let editorWindow = null;
  const editorLink = document.querySelector("#character-link");
  const messageOrigin = location.protocol === "file:" ? "*" : location.origin;

  function updateEditorLink() {
    const url = new URL("./character/index.html", location.href);
    url.hash = new URLSearchParams({ character: JSON.stringify(Guest.characterSnapshot()) }).toString();
    editorLink.href = url.href;
  }
  updateEditorLink();
  Guest.onCharacterChange(parameters => {
    pendingAppearance = parameters;
    updateEditorLink();
  });

  // Keep this world and its existing resident alive while editing their look.
  editorLink.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    input.clear();
    if (editorWindow && !editorWindow.closed) {
      editorWindow.focus();
      return;
    }
    updateEditorLink();
    editorWindow = window.open(editorLink.href, "_blank");
    if (!editorWindow) {
      // Same-tab fallback when the browser blocks popups.
      const url = new URL(editorLink.href);
      const hash = new URLSearchParams(url.hash.slice(1));
      hash.set("pose",JSON.stringify([state.x,state.z,state.yaw]));
      url.hash = hash.toString();
      location.assign(url.href);
    }
  });
  window.addEventListener("message", event => {
    const originMatches = event.origin === location.origin || (location.protocol === "file:" && event.origin === "null");
    if (!editorWindow || event.source !== editorWindow || !originMatches) return;
    if (event.data?.type === "guest:character-ready") {
      Guest.receiveCharacter(event.data.parameters);
      editorWindow.postMessage({ type: "guest:character-current", parameters: Guest.characterSnapshot() }, messageOrigin);
    } else if (event.data?.type === "guest:character-change") {
      Guest.receiveCharacter(event.data.parameters);
    }
  });
  const input = createInput();
  const state = createMotion();
  const view = createFollowCamera();
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has("pose")) {
    try {
      const [x,z,yaw] = JSON.parse(hash.get("pose"));
      if ([x,z,yaw].every(Number.isFinite) && Math.hypot(x,z)<=WORLD.radius-0.6) {
        Object.assign(state,{x,z,yaw});
        view.update(2,state,true);
      }
      hash.delete("pose");
      const url = new URL(location.href);
      url.hash = hash.toString();
      history.replaceState(history.state,"",url.href);
    } catch { /* Invalid optional pose: use the normal spawn. */ }
  }
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let contextLost = false;
  let last = performance.now();
  let elapsed = 0;
  let lastMoving = 0, lastShadow = -Infinity;
  const shadows = graphics.renderer.shadowMap;

  function resize() {
    graphics.resize(innerWidth, innerHeight);
    view.resize(innerWidth, innerHeight);
  }
  window.addEventListener("resize", resize);
  resize();

  graphics.renderer.domElement.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    input.clear();
    message.textContent = "三维画面正在恢复，请稍候。";
    message.hidden = false;
  });
  graphics.renderer.domElement.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    shadows.needsUpdate = true;
    last = performance.now();
    message.hidden = true;
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || contextLost) {
      last = now;
      return;
    }

    const controls = input.sample();
    if (controls.x || controls.z || state.speed || !character.isStanding()) lastMoving = now;
    const resting = now-lastMoving>1200;
    if (resting && !pendingAppearance && !shadows.needsUpdate && now-last<40) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;

    const changed = !!pendingAppearance;
    if (pendingAppearance) {
      character.setParameters(pendingAppearance);
      pendingAppearance = null;
    }
    stepMotion(state, controls, world.obstacles, dt);
    character.root.position.set(state.x, WORLD.groundY, state.z);
    character.root.rotation.y = state.yaw;
    character.update(dt, elapsed, state.speed, reducedMotion.matches);
    world.update(elapsed, reducedMotion.matches);
    view.update(dt, state, reducedMotion.matches);
    // Refresh after the final stride, but reuse the depth map for slow foliage sway.
    if (changed || !resting || now-lastShadow>=500 || shadows.needsUpdate) {
      shadows.needsUpdate = true;
      lastShadow = now;
    }
    graphics.renderer.render(graphics.scene, view.camera);
  }

  document.querySelector("#joystick").hidden = false;
  document.querySelector("#run-button").hidden = false;
  requestAnimationFrame(frame);
}
})();
