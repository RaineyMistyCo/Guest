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
  const character = createCharacter(graphics.scene, Guest.readCharacterParameters());
  let pendingAppearance = null;
  let editorWindow = null;
  const editorLink = document.querySelector("#character-link");
  const messageOrigin = location.protocol === "file:" ? "*" : location.origin;

  function updateEditorLink(parameters) {
    const url = new URL("./character/index.html", location.href);
    url.hash = new URLSearchParams({ character: JSON.stringify(parameters) }).toString();
    editorLink.href = url.href;
  }
  updateEditorLink(Guest.getCurrentCharacter());
  Guest.onCharacterChange(parameters => {
    pendingAppearance = parameters;
    updateEditorLink(parameters);
  });

  // Keep this world and its existing resident alive while editing their look.
  editorLink.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    editorWindow = window.open(editorLink.href, "guest-character-editor");
    if (!editorWindow) location.assign(editorLink.href);
  });
  window.addEventListener("message", event => {
    const originMatches = event.origin === location.origin || (location.protocol === "file:" && event.origin === "null");
    if (!editorWindow || event.source !== editorWindow || !originMatches) return;
    if (event.data?.type === "guest:character-ready") {
      editorWindow.postMessage({ type: "guest:character-current", parameters: Guest.getCurrentCharacter() }, messageOrigin);
    } else if (event.data?.type === "guest:character-change") {
      Guest.setCurrentCharacter(event.data.parameters);
    }
  });
  const input = createInput();
  const state = createMotion();
  const view = createFollowCamera();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let contextLost = false;
  let last = performance.now();
  let elapsed = 0;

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
    last = performance.now();
    message.hidden = true;
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || contextLost) {
      last = now;
      return;
    }

    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;

    if (pendingAppearance) {
      character.setParameters(pendingAppearance);
      pendingAppearance = null;
    }
    stepMotion(state, input.sample(), world.obstacles, dt);
    character.root.position.set(state.x, WORLD.groundY, state.z);
    character.root.rotation.y = state.yaw;
    character.update(dt, elapsed, state.speed, reducedMotion.matches);
    world.update(elapsed, reducedMotion.matches);
    view.update(dt, state, reducedMotion.matches);
    graphics.renderer.render(graphics.scene, view.camera);
  }

  document.querySelector("#joystick").hidden = false;
  document.querySelector("#run-button").hidden = false;
  requestAnimationFrame(frame);
}
})();
