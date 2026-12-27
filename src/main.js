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
  const orbButton=document.querySelector("#orb-action");
  let holding=false;
  function hold(value){
    holding=value;
    orbButton.setAttribute("aria-pressed",String(value));
    orbButton.textContent=value?"收起水晶球":"捧水晶球";
  }
  orbButton.addEventListener("click",()=>hold(!holding));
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
      if ([x,z,yaw].every(Number.isFinite) && Math.hypot(x,z)<=WORLD.radius &&
          Guest.island.edge(x,z)>0.4 && (Guest.island.bank(x,z)>0.4 ||
          Guest.island.bridges.some(b=>Math.abs(z-b.z)<=0.781 && Math.abs(x-b.x)<=b.span))) {
        Object.assign(state,{x,z,yaw});
      }
      hash.delete("pose");
      const url = new URL(location.href);
      url.hash = hash.toString();
      history.replaceState(history.state,"",url.href);
    } catch { /* Invalid optional pose: use the normal spawn. */ }
  }
  const reducedMotion = window.siteMotion;
  let contextLost = false;
  let last = performance.now();
  let interval=0, carry=0;
  let elapsed = 0;
  let lastRender = -Infinity;
  let lastActive = last, lastDraw = last;
  let animationDt = 0;
  const cast = Guest.contactShadow(graphics.scene,0.75,0.32);
  cast.scale.set(1.2,0.66,1);

  function resetTime() {
    lastActive=last=performance.now();
    interval=carry=animationDt=0;
  }
  document.addEventListener("visibilitychange",resetTime);
  // Smooth an occasional late refresh over the next few frames. A stall or
  // tab switch must never cause a large catch-up step across the landscape.
  function motionDelta(ms) {
    if(ms<=0)return 0;
    if(!interval || ms>150) {
      carry=0;
      interval=ms>150 || ms<4 ? 1000/60 : Math.min(ms,50);
      return interval/1000;
    }
    // Keep an isolated missed refresh from doubling the scroll distance.
    // A sustained cadence change still updates the estimate.
    const limit=interval*0.30;
    interval+=0.22*Math.max(-limit,Math.min(ms-interval,limit));
    interval=Math.min(50,interval);
    const available=ms+carry;
    const step=Math.min(50,interval*1.10,Math.max(interval*0.90,interval+(available-interval)*0.19));
    carry=Math.max(-interval,Math.min(interval,available-step));
    return step/1000;
  }
  function resize() {
    lastActive = performance.now();
    graphics.resize(innerWidth, innerHeight);
    view.resize(innerWidth, innerHeight);
    view.update(0,state);
  }
  const modeButton=document.querySelector("#view-mode");
  let fixed=false;
  function toggleView(){
    fixed=!fixed;
    modeButton.querySelector("span").textContent=fixed?"跟随":"全岛";
    view.setFixed(fixed);
    view.resize(innerWidth,innerHeight);
    view.update(0,state);
    graphics.resetScroll();
    lastActive=performance.now();
  }
  modeButton.addEventListener("click",toggleView);
  window.addEventListener("keydown",event=>{
    if(event.code==="KeyV" && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey)toggleView();
  });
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
    graphics.resetScroll();
    resetTime();
    message.hidden = true;
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || contextLost) {
      last = now;
      return;
    }

    const controls = input.sample();
    const dt = motionDelta(now-last);
    last = now;
    elapsed += dt;
    animationDt=Math.min(.06,animationDt+dt);
    // Keep input sampling at display frequency, even while the scenery rests.
    if (controls.x || controls.z || state.speed || !character.isStanding() || pendingAppearance) lastActive=now;
    if (now-lastActive>1200 && now-lastDraw<(reducedMotion.matches ? 250 : 40)) return;
    lastDraw=now;

    if (pendingAppearance) {
      character.setParameters(pendingAppearance);
      pendingAppearance = null;
    }
    stepMotion(state, controls, world, dt);
    const y=world.ground(state.x,state.z);
    character.root.position.set(state.x,y,state.z);
    cast.position.set(state.x+0.31,y+0.018,state.z-0.16);
    character.root.rotation.y = state.yaw;
    if(holding && (controls.x || controls.z))hold(false);
    character.update(holding && reducedMotion.matches ? 0 : animationDt, elapsed,
      state.speed, reducedMotion.matches && !holding, holding?"orb":"idle");
    animationDt=0;
    world.update(elapsed, reducedMotion.matches,state,dt);
    view.update(dt,state);
    if (reducedMotion.matches && now - lastRender < 48) return;
    lastRender = now;
    world.cull(view.camera);
    graphics.draw(view.camera, character.root.position, reducedMotion.matches || fixed);
  }

  document.querySelector("#joystick").hidden = false;
  document.querySelector("#run-button").hidden = false;
  requestAnimationFrame(frame);
}
})();
