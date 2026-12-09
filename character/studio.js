(() => {
  "use strict";
  const THREE = window.THREE;
  const Guest = window.Guest;
  const {
    CHARACTER_COLORS, normalizeCharacterParameters,
    randomCharacterParameters, readCharacterParameters,
    createCharacter, clay,
  } = Guest;
  const $ = selector => document.querySelector(selector);

  const names = {
    faceShape: { round: "团子脸", oval: "鹅蛋脸", softSquare: "圆方脸", wide: "饱满脸" },
    hairStyle: { crop: "蓬松短发", bob: "圆圆波波", curly: "软软卷发", bun: "丸子头", pigtails: "双马尾", long: "柔顺长发" },
    eyeStyle: { dot: "豆豆眼", round: "圆眼睛", smile: "笑眼", sleepy: "慵懒眼" },
    browStyle: { soft: "柔和", straight: "平眉", arched: "弯眉" },
    mouthStyle: { smile: "微笑", neutral: "平静", grin: "露齿笑" },
    outfit: { tee: "口袋短袖", sweater: "软软毛衣", overalls: "背带裤", dress: "圆摆连衣裙" },
  };
  const colorNames = {
    skin: ["白杏", "奶油", "蜜桃", "小麦", "蜂蜜", "栗子", "可可", "深棕"],
    hair: ["墨棕", "巧克力", "栗棕", "奶茶", "麦金", "红棕", "烟紫", "银白"],
    eyes: ["深棕", "浅棕", "苔绿", "灰蓝", "雾紫"],
    clothes: ["陶土橙", "杏桃", "麦黄", "鼠尾草", "松石绿", "雾蓝", "藤紫", "莓粉", "奶油白", "炭灰"],
  };

  try {
    start();
  } catch (error) {
    console.error(error);
    $("#viewer-error").textContent = "人物预览暂时无法打开。请使用支持 WebGL 2 的浏览器并开启硬件加速。";
    $("#viewer-error").hidden = false;
  }

  function start() {
    let parameters = readCharacterParameters();
    let category = "body";
    let motion = "idle";
    let framing = "body";
    let pendingRebuild = false;
    let contextLost = false;
    let noticeTimeout;
    const worldWindow = window.opener;
    const messageOrigin = location.protocol === "file:" ? "*" : location.origin;
    let connectedToWorld = false;

    const container = $("#canvas-container");
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "三维人物。拖动旋转，滚轮缩放；键盘左右方向键旋转，加减键缩放，Home 恢复正面。");
    container.append(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e7e9e1");
    scene.add(new THREE.HemisphereLight("#fff9eb", "#a0ac96", 2.1));
    const sun = new THREE.DirectionalLight("#fff0da", 3);
    sun.position.set(-3, 6, 5);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 0.5, far: 18 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.025;
    sun.shadow.bias = -0.0001;
    sun.shadow.radius = 4;
    scene.add(sun);
    const fill = new THREE.DirectionalLight("#eef4ff", 0.7);
    fill.position.set(4, 3, -3);
    scene.add(fill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), clay("#e7e9e1"));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.13;
    floor.receiveShadow = true;
    scene.add(floor);
    const profile = [[0, -0.1], [1.04, -0.1], [1.15, -0.075], [1.18, -0.03], [1.13, 0], [0, 0]];
    const plinth = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 96), clay("#f2eee2"));
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    scene.add(plinth);

    const character = createCharacter(scene, parameters);
    const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let yaw = -0.22;
    let pitch = 0.14;
    let zoom = 1;
    let halfHeight = 1.5;
    let focusY = 0.96;
    let width = 1;
    let height = 1;
    const focus = new THREE.Vector3();

    function resize() {
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    window.addEventListener("resize", resize);
    resize();

    function notice(text) {
      const element = $("#notice");
      element.textContent = text;
      element.hidden = false;
      clearTimeout(noticeTimeout);
      noticeTimeout = setTimeout(() => { element.hidden = true; }, 3200);
    }

    function updateWorldLink() {
      const target = new URL("../index.html", location.href);
      target.hash = new URLSearchParams({ character: JSON.stringify(parameters) }).toString();
      $("#world-link").href = target.href;
    }

    function setParameters(value) {
      parameters = normalizeCharacterParameters(value);
      pendingRebuild = true;
      Guest.setCurrentCharacter(parameters);
      updateWorldLink();
      if (worldWindow && !worldWindow.closed) {
        try {
          worldWindow.postMessage({ type: "guest:character-change", parameters }, messageOrigin);
        } catch { /* The current appearance is also carried by the return link. */ }
      }
    }

    Guest.onCharacterChange(value => {
      if (JSON.stringify(value) === JSON.stringify(parameters)) return;
      parameters = value;
      pendingRebuild = true;
      updateWorldLink();
      renderPanel();
    });
    window.addEventListener("message", event => {
      const originMatches = event.origin === location.origin || (location.protocol === "file:" && event.origin === "null");
      if (!worldWindow || event.source !== worldWindow || !originMatches) return;
      if (event.data?.type !== "guest:character-current") return;
      connectedToWorld = true;
      setParameters(event.data.parameters);
      renderPanel();
    });

    function formatValue(key, value) {
      return `${Math.round(value * 100)}%`;
    }

    function range(label, key, min, max, step, left, right) {
      return `<div class="field range-field"><label class="field-heading" for="param-${key}"><span>${label}</span><output for="param-${key}" data-output="${key}">${formatValue(key, parameters[key])}</output></label><input id="param-${key}" data-param="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${parameters[key]}" /><div class="range-ends"><span>${left}</span><span>${right}</span></div></div>`;
    }

    function choices(label, key, preview = "") {
      const compact = preview ? "" : " compact";
      const buttons = Object.entries(names[key]).map(([value, title]) => {
        const sample = preview ? `<span class="${preview}-preview ${value}" aria-hidden="true"></span>` : "";
        return `<button type="button" class="choice" data-param="${key}" data-value="${value}" aria-pressed="${parameters[key] === value}">${sample}<span>${title}</span></button>`;
      }).join("");
      return `<div class="field"><div class="field-heading">${label}</div><div class="choice-grid${compact}" role="group" aria-label="${label}">${buttons}</div></div>`;
    }

    function colors(label, key, palette) {
      const buttons = CHARACTER_COLORS[palette].map((color, i) => `<button type="button" class="swatch" data-param="${key}" data-value="${color}" style="--swatch:${color}" aria-label="${colorNames[palette][i]}" title="${colorNames[palette][i]}" aria-pressed="${parameters[key] === color}"></button>`).join("");
      return `<div class="field"><div class="field-heading">${label}</div><div class="swatches" role="group" aria-label="${label}">${buttons}</div><label class="custom-color" for="param-${key}"><span>也可以选一个自己的颜色</span><input id="param-${key}" type="color" data-param="${key}" value="${parameters[key]}" aria-label="自选${label}" /></label></div>`;
    }

    function heading(title, description) {
      return `<div class="panel-heading"><h2>${title}</h2><p>${description}</p></div>`;
    }

    function renderPanel() {
      let html = "";
      if (category === "body") {
        html = heading("小小的比例。", "调一调身高和体态，找到舒服的样子。")
          + range("身高", "height", 0.84, 1.18, 0.01, "矮一点", "高一点")
          + range("体型", "build", 0.82, 1.24, 0.01, "纤细", "圆润")
          + range("头部大小", "headSize", 0.9, 1.12, 0.01, "小一点", "大一点");
      } else if (category === "face") {
        html = heading("脸颊的弧度。", "每种轮廓，都保留柔和的玩具体积。")
          + choices("脸型", "faceShape", "face")
          + range("腮红", "blush", 0, 1, 0.05, "清淡", "红扑扑");
      } else if (category === "skin") {
        html = heading("暖暖的底色。", "从这些肤色开始，也可以自由选择。")
          + colors("肤色", "skinColor", "skin");
      } else if (category === "hair") {
        html = heading("换个新发型。", "转到侧面和背面，看看头发的轮廓。")
          + choices("发型", "hairStyle", "hair")
          + colors("发色", "hairColor", "hair");
      } else if (category === "features") {
        html = heading("一点小表情。", "眼睛、眉毛和微笑，慢慢调到喜欢。")
          + choices("眼睛", "eyeStyle")
          + range("眼睛大小", "eyeSize", 0.75, 1.3, 0.05, "小一点", "大一点")
          + range("眼间距", "eyeSpacing", 0.8, 1.2, 0.05, "靠近", "分开")
          + colors("眼睛颜色", "eyeColor", "eyes")
          + choices("眉毛", "browStyle")
          + range("鼻子大小", "noseSize", 0.6, 1.4, 0.05, "小一点", "大一点")
          + choices("嘴型", "mouthStyle");
      } else {
        html = heading("今天穿什么。", "衣服也有圆润的厚度和自己的颜色。")
          + choices("服装", "outfit", "outfit")
          + colors("上衣 / 连衣裙", "topColor", "clothes")
          + colors(parameters.outfit === "dress" ? "腰带" : "下装 / 背带", "bottomColor", "clothes")
          + colors("鞋子", "shoeColor", "clothes");
      }
      $("#options").innerHTML = html;
    }

    function selectCategory(value, focusTab = false) {
      category = value;
      document.querySelectorAll("[data-category]").forEach(button => {
        const selected = button.dataset.category === value;
        button.setAttribute("aria-selected", String(selected));
        button.tabIndex = selected ? 0 : -1;
        if (selected && focusTab) button.focus();
      });
      $("#options").setAttribute("aria-labelledby", `tab-${value}`);
      renderPanel();
      $("#options").scrollTop = 0;
    }

    $("#categories").addEventListener("click", event => {
      const tab = event.target.closest("[data-category]");
      if (tab) selectCategory(tab.dataset.category);
    });
    $("#categories").addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const values = ["body", "face", "skin", "hair", "features", "clothes"];
      let index = values.indexOf(category);
      if (event.key === "Home") index = 0;
      else if (event.key === "End") index = values.length - 1;
      else index = (index + (event.key === "ArrowRight" ? 1 : -1) + values.length) % values.length;
      selectCategory(values[index], true);
    });

    $("#options").addEventListener("input", event => {
      const input = event.target.closest("input[data-param]");
      if (!input) return;
      const key = input.dataset.param;
      const value = input.type === "range" ? Number(input.value) : input.value;
      setParameters({ ...parameters, [key]: value });
      const output = $("#options").querySelector(`[data-output="${key}"]`);
      if (output) output.textContent = formatValue(key, parameters[key]);
      $("#options").querySelectorAll(`button[data-param="${key}"]`).forEach(button => button.setAttribute("aria-pressed", String(button.dataset.value === parameters[key])));
    });
    $("#options").addEventListener("click", event => {
      const button = event.target.closest("button[data-param]");
      if (!button) return;
      const key = button.dataset.param;
      setParameters({ ...parameters, [key]: button.dataset.value });
      if (key === "outfit") {
        renderPanel();
        $("#options").querySelector(`button[data-param="outfit"][data-value="${parameters.outfit}"]`).focus({ preventScroll: true });
        return;
      }
      $("#options").querySelectorAll(`button[data-param="${key}"]`).forEach(option => option.setAttribute("aria-pressed", String(option.dataset.value === parameters[key])));
      const input = $("#options").querySelector(`input[data-param="${key}"]`);
      if (input) input.value = parameters[key];
    });

    $("#random-button").addEventListener("click", () => {
      setParameters(randomCharacterParameters());
      renderPanel();
      notice("一个新的小小模样。");
    });

    document.querySelectorAll("[data-motion]").forEach(button => {
      button.addEventListener("click", () => {
        motion = button.dataset.motion;
        document.querySelectorAll("[data-motion]").forEach(option => option.setAttribute("aria-pressed", String(option === button)));
      });
    });
    document.querySelectorAll("[data-frame]").forEach(button => {
      button.addEventListener("click", () => {
        framing = button.dataset.frame;
        zoom = 1;
        document.querySelectorAll("[data-frame]").forEach(option => option.setAttribute("aria-pressed", String(option === button)));
      });
    });

    function returnToWorld(event) {
      event?.preventDefault();
      setParameters(parameters);
      if (connectedToWorld && worldWindow && !worldWindow.closed) {
        worldWindow.focus();
        window.close();
      } else {
        location.assign($("#world-link").href);
      }
    }
    $("#return-button").addEventListener("click", returnToWorld);
    $("#world-link").addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      returnToWorld(event);
    });

    function setZoom(value) { zoom = THREE.MathUtils.clamp(value, 0.65, 1.7); }
    $("#zoom-in").addEventListener("click", () => setZoom(zoom * 1.15));
    $("#zoom-out").addEventListener("click", () => setZoom(zoom / 1.15));
    $("#front-view").addEventListener("click", () => { yaw = 0; pitch = 0.14; zoom = 1; });

    const pointers = new Map();
    let pinchDistance = 0;
    function distance() {
      const values = [...pointers.values()];
      return values.length >= 2 ? Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y) : 0;
    }
    canvas.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      pinchDistance = distance();
    });
    canvas.addEventListener("pointermove", event => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        yaw += (event.clientX - previous.x) * 0.012;
        pitch = THREE.MathUtils.clamp(pitch + (event.clientY - previous.y) * 0.003, 0.04, 0.52);
      } else {
        const next = distance();
        if (pinchDistance > 2) setZoom(zoom * next / pinchDistance);
        pinchDistance = next;
      }
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => canvas.addEventListener(type, event => {
      pointers.delete(event.pointerId);
      pinchDistance = distance();
    }));
    canvas.addEventListener("wheel", event => {
      event.preventDefault();
      setZoom(zoom * Math.exp(-event.deltaY * 0.001));
    }, { passive: false });
    canvas.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "+", "=", "-", "Home"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "ArrowLeft") yaw -= 0.12;
      else if (event.key === "ArrowRight") yaw += 0.12;
      else if (event.key === "-") setZoom(zoom / 1.1);
      else if (event.key === "Home") { yaw = 0; pitch = 0.14; zoom = 1; }
      else setZoom(zoom * 1.1);
    });
    window.addEventListener("blur", () => { pointers.clear(); pinchDistance = 0; });

    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      contextLost = true;
      $("#viewer-error").textContent = "人物预览正在恢复，请稍候。";
      $("#viewer-error").hidden = false;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      contextLost = false;
      last = performance.now();
      $("#viewer-error").hidden = true;
    });

    renderPanel();
    updateWorldLink();
    if (worldWindow && !worldWindow.closed) {
      try { worldWindow.postMessage({ type: "guest:character-ready" }, messageOrigin); } catch { /* Standalone editor. */ }
    }
    let last = performance.now();
    let elapsed = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || contextLost) { last = now; return; }
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      if (pendingRebuild) {
        character.setParameters(parameters);
        pendingRebuild = false;
      }
      character.root.rotation.y = yaw;
      character.update(dt, elapsed, motion === "run" ? 4.1 : motion === "walk" ? 2.15 : 0, reducedMotion.matches);
      const desiredHeight = framing === "face" ? 0.75 * parameters.headSize : 1.5 * (0.8 + parameters.height * 0.2);
      const desiredFocus = framing === "face" ? 1.32 * parameters.height + 0.15 * parameters.headSize : 0.96 * parameters.height;
      halfHeight = THREE.MathUtils.damp(halfHeight, desiredHeight / zoom, 8, dt);
      focusY = THREE.MathUtils.damp(focusY, desiredFocus, 8, dt);
      camera.left = -halfHeight * width / height;
      camera.right = halfHeight * width / height;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      focus.set(0, focusY, 0);
      camera.position.set(0, focusY + Math.sin(pitch) * 6, Math.cos(pitch) * 6);
      camera.lookAt(focus);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    window.addEventListener("pagehide", event => {
      pointers.clear();
      if (event.persisted) return;
      observer.disconnect();
      character.dispose();
      floor.geometry.dispose();
      plinth.geometry.dispose();
      renderer.dispose();
    });
  }
})();
