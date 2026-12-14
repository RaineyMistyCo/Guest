(() => {
  "use strict";
  const THREE = window.THREE;
  const Guest = window.Guest;
  const {
    CHARACTER_COLORS, CHARACTER_DEFAULTS, normalizeCharacterParameters,
    randomCharacterParameters, readCharacterParameters,
    createCharacter,
  } = Guest;
  const $ = selector => document.querySelector(selector);

  const names = {
    faceShape: { round: "柔圆脸", oval: "鹅蛋脸", softSquare: "圆角脸", wide: "饱满脸" },
  };
  const colorNames = { skin: ["白杏","蜜桃","陶杏","蜂蜜","栗子","可可"] };

  try {
    start();
  } catch (error) {
    console.error(error);
    $("#viewer-error").textContent = "人物预览暂时无法打开。请使用支持 WebGL 2 的浏览器并开启硬件加速。";
    $("#viewer-error").hidden = false;
  }

  function start() {
    let parameters = readCharacterParameters();
    let skeleton = false;
    let motion = "idle", editor="dress", section=0, isolated=false;
    const groups=Guest.SCULPT_GROUPS;
    const pages={
      body:[["比例",groups.body.slice(0,4)],["曲线",groups.body.slice(4,9)],["细节",groups.body.slice(9)],["肤色",[]]],
      head:[["脸型",groups.head.slice(0,3)],["轮廓",groups.head.slice(3,6)],["头发",groups.head.slice(6)]],
      eyes:[["眉眼",groups.eyes.slice(0,-4)],["眼神",groups.eyes.slice(-4)],["鼻唇",groups.mouth]]
    };
    function preview(){
      if(!isolated) return parameters;
      const copy={...parameters};
      for(const [key,[group]] of Object.entries(Guest.CATALOG)){
        if(editor==="body"?["衣服","配件"].includes(group):group==="发型")copy[key]="";
      }
      return copy;
    }
    let framing = "show";
    let pendingRebuild = false;
    let contextLost = false;
    let noticeTimeout;
    const worldWindow = window.opener;
    const messageOrigin = location.protocol === "file:" ? "*" : location.origin;
    let connectedToWorld = false;

    const container = $("#canvas-container");
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio || 1, 1.5), 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor("#eee3e0",1);
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "三维人物。拖动旋转，滚轮缩放；键盘左右方向键旋转，加减键缩放，Home 恢复正面。");
    container.append(canvas);

    const scene = new THREE.Scene();
    Guest.studioLight(scene);
    const photo=Guest.studioPass(renderer);

    const character = createCharacter(scene, parameters);
    let metrics = character.getMetrics();
    const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
    let yaw=0, pitch=0;
    let zoom = 1;
    let halfHeight = 1.5;
    let focusY = 0.96;
    let width = 1;
    let height = 1;
    const focus = new THREE.Vector3();

    const overlay = $("#bones");
    const ctx = overlay.getContext("2d");
    const copies = [Math.PI/2,Math.PI].map(angle => {
      const group=new THREE.Group();
      group.rotation.y=angle;
      const mesh=new THREE.Mesh(character.body.geometry,character.body.material);
      group.add(mesh);
      scene.add(group);
      return group;
    });
    // The front orthographic view sees a floor plane edge-on. Soft shadows
    // sit behind the feet on camera-facing planes, even on the turnaround.
    const contacts=Array.from({length:6},()=>{
      const shadow=Guest.contactShadow(scene,0.27,0.68);
      shadow.material.color.set("#995c38");
      return shadow;
    });
    const scratch=new THREE.Vector3();
    const projected=Object.values(character.joints).map(()=>new THREE.Vector3());
    const nodes=Object.values(character.joints);
    const parents=nodes.map(node=>nodes.indexOf(node.parent));
    const inverse=new THREE.Matrix4();
    function placeShadows(groups) {
      inverse.copy(character.root.matrixWorld).invert();
      contacts.forEach((shadow,i)=>{
        const group=groups[Math.floor(i/2)];
        shadow.visible=!!group && framing!=="face" && Math.abs(pitch)<0.20;
        if (!shadow.visible) return;
        const joint=character.joints[i%2 ? "LeftFoot" : "RightFoot"];
        scratch.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse).applyMatrix4(group.matrixWorld);
        const lift=Math.max(0,scratch.y-0.175*parameters.height);
        shadow.position.set(scratch.x,-Math.sin(pitch)*0.46,-0.46);
        shadow.rotation.x=-pitch;
        shadow.scale.set(1.25,0.15,1);
        shadow.material.opacity=0.64*Math.exp(-lift*10)*(1-Math.abs(pitch)*5);
      });
    }
    function drawGuides(groups) {
      ctx.clearRect(0,0,width,height);
      if (!skeleton) return;
      inverse.copy(character.root.matrixWorld).invert();
      const radius=Math.max(2.4,Math.min(5,height/145));
      for (const group of groups) {
        nodes.forEach((joint,i)=>{
          scratch.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse).applyMatrix4(group.matrixWorld).project(camera);
          projected[i].set((1+scratch.x)*width/2,(1-scratch.y)*height/2,0);
        });
        ctx.strokeStyle="#89562d"; ctx.lineWidth=radius*0.65; ctx.lineCap="round"; ctx.beginPath();
        // The shoulder bar meets the spine just above the chest, as in the rig sketch.
        ctx.moveTo(projected[5].x,projected[5].y);
        ctx.lineTo(projected[11].x,projected[11].y);
        projected.forEach((point,i)=>{
          if (i===5 || i===11) return;
          const parent=projected[parents[i]];
          if (parent) { ctx.moveTo(parent.x,parent.y); ctx.lineTo(point.x,point.y); }
        });
        ctx.stroke();
        ctx.lineWidth=1.4; ctx.fillStyle="#fff6d8";
        for (const p of projected) {
          ctx.beginPath(); ctx.arc(p.x,p.y,radius,0,2*Math.PI); ctx.fill(); ctx.stroke();
        }
      }
    }
    let viewKey = "", refineAt=0;
    function resize() {
      viewKey = "";
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
      const ratio=renderer.getPixelRatio();
      overlay.width=width*ratio; overlay.height=height*ratio;
      ctx.setTransform(ratio,0,0,ratio,0,0);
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

    const returnPose = new URLSearchParams(location.hash.slice(1)).get("pose");
    function updateWorldLink() {
      const target = new URL("../index.html", location.href);
      const hash = new URLSearchParams({ character: JSON.stringify(Guest.characterSnapshot()) });
      if (returnPose) hash.set("pose", returnPose);
      target.hash = hash.toString();
      $("#world-link").href = $(".brand").href = target.href;
    }

    // Range input updates the label immediately. Coalesce the expensive
    // geometry, storage and window updates instead of sending every pointer event.
    let dirty = false;
    function flushEdit() {
      if (!dirty) return;
      dirty = false;
      Guest.setCurrentCharacter(parameters);
      updateWorldLink();
      if (worldWindow && !worldWindow.closed) {
        try {
          worldWindow.postMessage({ type:"guest:character-change", parameters:Guest.characterSnapshot() }, messageOrigin);
        } catch { /* Navigation also carries the final edit. */ }
      }
    }
    function setParameters(value, defer = false) {
      const next = normalizeCharacterParameters(value);
      if (JSON.stringify(next) === JSON.stringify(parameters)) return;
      parameters = next;
      markLook();
      pendingRebuild = dirty = true;
      if (!defer) flushEdit();
    }

    Guest.onCharacterChange(value => {
      if (dirty || JSON.stringify(value) === JSON.stringify(parameters)) return;
      parameters = value;
      markLook();
      pendingRebuild = true;
      updateWorldLink();
      // Preserve focus and pointer capture when external changes arrive.
      for (const input of document.querySelectorAll("#options input[data-param]")) {
        const key = input.dataset.param;
        input.value = parameters[key];
        const output = $("#options").querySelector('[data-output="'+key+'"]');
        if (output) output.textContent = formatValue(key,parameters[key]);
      }
      for (const button of document.querySelectorAll("#options button[data-param]"))
        button.setAttribute("aria-pressed",String(button.dataset.value === parameters[button.dataset.param]));
    });
    window.addEventListener("message", event => {
      const originMatches = event.origin === location.origin || (location.protocol === "file:" && event.origin === "null");
      if (!worldWindow || event.source !== worldWindow || !originMatches) return;
      if (event.data?.type !== "guest:character-current") return;
      connectedToWorld = true;
      Guest.receiveCharacter(event.data.parameters);
    });
    $("#options").addEventListener("change",flushEdit);
    document.addEventListener("visibilitychange",()=>{ if (document.hidden) flushEdit(); });
    window.addEventListener("pagehide",flushEdit);

    function formatValue(key, value) {
      return `${Math.round(value * 100)}%`;
    }

    $("#reset").addEventListener("click",()=>{
      const patch=Object.fromEntries(pages[editor][section][1].map(([k])=>[k,1]));
      if(editor==="head" && section===0) patch.faceShape=CHARACTER_DEFAULTS.faceShape;
      if(editor==="body" && section===3) patch.skinColor=CHARACTER_DEFAULTS.skinColor;
      setParameters({...parameters,...patch});
      renderPanel();
      notice("已重置当前区域，其他设置已保留。");
    });
    $("#skeleton").addEventListener("click",event=>{
      skeleton=!skeleton;
      event.currentTarget.setAttribute("aria-pressed",String(skeleton));
    });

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

    function renderPanel(){
      if(editor==="dress") return;
      const [,fields]=pages[editor][section];
      $(".sub-tabs").innerHTML=pages[editor].map(([label],i)=>
        '<button type="button" data-section="'+i+'" aria-pressed="'+(i===section)+'">'+label+'</button>'
      ).join("");
      const isolate=$("#isolate");
      isolate.hidden=editor==="head" && section===2;
      isolate.textContent=(isolated?"显示":"隐藏")+(editor==="body"?"服装":"头发");
      isolate.setAttribute("aria-pressed",isolated);
      const lead=editor==="head" && section===0?choices("脸型","faceShape","face"):
        editor==="body" && section===3?colors("黏土颜色","skinColor","skin"):"";
      let hint="";
      if(editor==="eyes" || (editor==="head" && section===2)){
        const needs=editor==="head"?["hair","fringe"]:section===2?["nose","expression"]:["features","brows"];
        hint=needs.map(k=>'<button type="button" data-add="'+k+'" '+(parameters[k]?"hidden":"")+'>装上'+parts[k][0]+'预览</button>').join("");
      }
      $("#options").innerHTML=lead+hint+fields.map(([k,name,lo,hi,a,b])=>range(name,k,lo,hi,.01,a,b)).join("");
      $("#options").scrollTop=0;
    }
    $(".sub-tabs").addEventListener("click",event=>{
      const b=event.target.closest("[data-section]");
      if(!b)return;
      section=Number(b.dataset.section);
      if(editor==="head" && section===2){isolated=false;pendingRebuild=true;}
      renderPanel();
    });
    $("#isolate").addEventListener("click",()=>{
      isolated=!isolated;
      pendingRebuild=true;
      renderPanel();
    });
    $("#options").addEventListener("click",event=>{
      const b=event.target.closest("[data-add]");
      if(b)setParameters({...parameters,[b.dataset.add]:"A"});
    });
    $("#options").addEventListener("input", event => {
      const input = event.target.closest("input[data-param]");
      if (!input) return;
      const key = input.dataset.param;
      const value = input.type === "range" ? Number(input.value) : input.value;
      setParameters({ ...parameters, [key]: value }, true);
      const output = $("#options").querySelector(`[data-output="${key}"]`);
      if (output) output.textContent = formatValue(key, parameters[key]);
      $("#options").querySelectorAll(`button[data-param="${key}"]`).forEach(button => button.setAttribute("aria-pressed", String(button.dataset.value === parameters[key])));
    });
    $("#options").addEventListener("click", event => {
      const button = event.target.closest("button[data-param]");
      if (!button) return;
      const key = button.dataset.param;
      setParameters({ ...parameters, [key]: button.dataset.value });
      $("#options").querySelectorAll(`button[data-param="${key}"]`).forEach(option => option.setAttribute("aria-pressed", String(option.dataset.value === parameters[key])));
      const input = $("#options").querySelector(`input[data-param="${key}"]`);
      if (input) input.value = parameters[key];
    });

    const sets=["A","B","C"];
    const titles=["林间物语","花瓷舞会","柔雾日常"];
    const parts=Object.fromEntries(Object.entries(Guest.CATALOG).map(([k,v])=>[k,v.slice(1,5)]));
    const dress=Guest.suit;
    function category(label){
      for(const row of document.querySelectorAll(".part"))row.hidden=row.dataset.group!==label;
      for(const b of document.querySelectorAll("[data-category]"))b.setAttribute("aria-pressed",b.dataset.category===label);
    }
    for(const label of new Set(Object.values(Guest.CATALOG).map(v=>v[0]))){
      const tab=document.createElement("button");
      tab.type="button"; tab.dataset.category=label;tab.textContent=label;
      $(".categories").append(tab);
    }
    const closet=$("#closet");
    $(".looks").innerHTML=sets.map((id,i)=>
      '<button class="look" type="button" data-set="'+id+'" aria-label="'+id+' '+titles[i]+'"><canvas width="220" height="250" aria-hidden="true"></canvas><span><b>'+id+'</b>'+titles[i]+'</span></button>'
    ).join("");
    for(const [key,[name,...items]] of Object.entries(parts)) {
      const row=document.createElement("div");
      row.className="part";
      row.role="group";
      row.dataset.group=Guest.CATALOG[key][0];
      row.setAttribute("aria-label",name);
      row.innerHTML='<strong>'+name+'</strong>'+[...sets,""].map((id,i)=>{
        const label=id ? items[i] : "无";
        return '<button type="button" data-part="'+key+'" data-id="'+id+'" aria-label="'+name+' · '+label+'">'+label+'</button>';
      }).join("");
      $(".parts").append(row);
    }
    category("发型");
    function markLook(){
      for(const b of closet.querySelectorAll("[data-size]"))
        b.setAttribute("aria-pressed",Object.entries(Guest.proportions[b.dataset.size]).every(([k,v])=>parameters[k]===v));
      for(const b of document.querySelectorAll("[data-add]")) b.hidden=!!parameters[b.dataset.add];
      for(const b of closet.querySelectorAll("[data-set]"))
        b.setAttribute("aria-pressed",Guest.DRESS_SLOTS.every(k=>parameters[k]===dress(b.dataset.set)[k]));
      for(const b of closet.querySelectorAll("[data-part]"))
        b.setAttribute("aria-pressed",parameters[b.dataset.part]===b.dataset.id);
      $("#clear-look").disabled=Guest.DRESS_SLOTS.every(k=>!parameters[k]);
    }
    // Capture a thumbnail per preset once with the same meshes and lights.
    // No extra WebGL context, continuous rendering or external assets.
    function thumbnails(){
      const portrait=new THREE.OrthographicCamera(-.607,.607,.69,-.69,.1,20);
      portrait.position.set(0,1.69,5);
      const model=createCharacter(scene,dress("A"),{worldView:true});
      character.root.visible=false;
      for(const copy of copies) copy.visible=false;
      for(const contact of contacts) contact.visible=false;
      renderer.setSize(220,250,false);
      sets.forEach((id,i)=>{
        model.setParameters(dress(id));
        model.root.rotation.y=[.33,.55,-.38][i];
        renderer.setClearColor(["#e9e8d9","#f4e0da","#ece3e7"][i]);
        renderer.render(scene,portrait);
        const preview=closet.querySelectorAll("canvas")[i];
        preview.getContext("2d").drawImage(canvas,0,0,220,250);
      });
      model.dispose();
      character.root.visible=true;
      renderer.setClearColor("#eee3e0",1);
      resize();
    }
    thumbnails();
    markLook();
    closet.addEventListener("click",event=>{
      const button=event.target.closest("button");
      if(!button)return;
      const {set,part,id,size}=button.dataset;
      if(button.dataset.category)return category(button.dataset.category);
      if(size)return setParameters({...parameters,...Guest.proportions[size]});
      if(!set&&!part)return;
      setParameters({...parameters,...(set?dress(set):{[part]:id})});
    });
    $("#clear-look").addEventListener("click",()=>setParameters({...parameters,...dress("")}));
    for(const mode of document.querySelectorAll("[data-mode]")) mode.addEventListener("click",()=>{
      if(mode.dataset.mode===editor)return;
      editor=mode.dataset.mode; section=0;isolated=false;
      const editing=editor!=="dress";
      closet.hidden=$("#clear-look").hidden=editing;
      $("#options").hidden=$("#reset").hidden=$(".edit-tools").hidden=!editing;
      $("#random-button span").textContent=({body:"随机体型",head:"随机头型",eyes:"随机五官",dress:"随机搭配"})[editor];
      if(framing!=="sheet"){
        selectFrame(editor==="eyes"||editor==="head"?"face":"body");
        if(editor==="eyes")selectAngle(0);
      }
      renderPanel();
      pendingRebuild=true;
      for(const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed",b===mode);
    });
    $("#random-button").addEventListener("click", () => {
      if(!closet.hidden){
        const picks=Guest.DRESS_SLOTS.map(k=>[k,sets[Math.floor(Math.random()*3)]]);
        setParameters({...parameters,...Object.fromEntries(picks)});
        return;
      }
      if(editor==="body"){
        const random=randomCharacterParameters();
        setParameters({...parameters,...Object.fromEntries(groups.body.map(([k])=>[k,random[k]]))});
      } else {
        const fields=editor==="head"?groups.head:[...groups.eyes,...groups.mouth];
        const patch=Object.fromEntries(fields.map(([k,,lo,hi])=>[k,Math.round((lo+(hi-lo)*(.14+.72*Math.random()))*100)/100]));
        if(editor==="head") patch.faceShape=Guest.CHARACTER_OPTIONS.faceShape[Math.floor(Math.random()*4)];
        setParameters({...parameters,...patch});
      }
      renderPanel();
    });

    document.querySelectorAll("[data-motion]").forEach(button => {
      button.setAttribute("aria-pressed",String(button.dataset.motion===motion));
      button.addEventListener("click", () => {
        if(framing==="show")selectFrame("body");
        motion = button.dataset.motion;
        document.querySelectorAll("[data-motion]").forEach(option => option.setAttribute("aria-pressed", String(option === button)));
      });
    });
    function selectFrame(value) {
      if(value==="show"){
        yaw=.58;pitch=.056;motion="portrait";
      }else if(motion==="portrait"){
        yaw=0;pitch=0;motion="still";
      }
      if(value==="sheet")motion="still";
      for(const b of document.querySelectorAll("[data-motion]"))b.setAttribute("aria-pressed",b.dataset.motion===motion);
      framing=value;
      zoom=1;
      if (framing==="sheet") { yaw=0; pitch=0; }
      document.querySelectorAll("[data-frame]").forEach(button=>{
        button.setAttribute("aria-pressed",String(button.dataset.frame===framing));
      });
      markAngle();
    }
    function markAngle() {
      document.querySelectorAll("[data-angle]").forEach(button=>{
        button.setAttribute("aria-pressed",String(framing!=="sheet" && pitch===0 && yaw===Number(button.dataset.angle)*Math.PI/180));
      });
    }
    function selectAngle(degrees) {
      if (framing==="sheet"||framing==="show") selectFrame("body");
      yaw=degrees*Math.PI/180; pitch=0; zoom=1;
      markAngle();
    }
    document.querySelectorAll("[data-frame]").forEach(button=>button.addEventListener("click",()=>selectFrame(button.dataset.frame)));
    document.querySelectorAll("[data-angle]").forEach(button=>button.addEventListener("click",()=>selectAngle(Number(button.dataset.angle))));

    function returnToWorld(event) {
      event?.preventDefault();
      flushEdit();
      updateWorldLink();
      if (connectedToWorld && worldWindow && !worldWindow.closed) {
        worldWindow.focus();
        window.close();
      } else {
        location.assign($("#world-link").href);
      }
    }
    $("#return-button").addEventListener("click", returnToWorld);
    for (const link of [$("#world-link"),$(".brand")]) link.addEventListener("click", event => {
      flushEdit();
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      returnToWorld(event);
    });

    function setZoom(value) { zoom = THREE.MathUtils.clamp(value, 0.65, 1.7); }
    $("#zoom-in").addEventListener("click", () => setZoom(zoom * 1.15));
    $("#zoom-out").addEventListener("click", () => setZoom(zoom / 1.15));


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
        if (framing==="sheet") selectFrame("body");
        yaw += (event.clientX - previous.x) * 0.012;
        pitch = THREE.MathUtils.clamp(pitch + (event.clientY - previous.y) * 0.003, -0.4, 0.65);
        markAngle();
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
      if (framing==="sheet" && event.key.startsWith("Arrow")) selectFrame("body");
      if (event.key === "ArrowLeft") yaw -= 0.12;
      else if (event.key === "ArrowRight") yaw += 0.12;
      else if (event.key === "-") setZoom(zoom / 1.1);
      else if (event.key === "Home") selectAngle(0);
      else setZoom(zoom * 1.1);
      markAngle();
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
      viewKey = "";
      last = performance.now();
      $("#viewer-error").hidden = true;
    });

    selectFrame("body");
    renderPanel();
    updateWorldLink();
    if (worldWindow && !worldWindow.closed) {
      try { worldWindow.postMessage({ type: "guest:character-ready", parameters: Guest.characterSnapshot() }, messageOrigin); } catch { /* Standalone editor. */ }
    }
    let capture=false;
    $("#save-photo").addEventListener("click",()=>{
      capture=true;
      viewKey="";
    });
    function saveShot(){
      capture=false;
      const prev=renderer.getPixelRatio();
      const scale=Math.min(2400/Math.max(width,height),1680/height);
      try{
        renderer.setPixelRatio(1);
        renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
        photo.draw(scene,camera);
        canvas.toBlob(blob=>{
          if(!blob){notice("保存未完成，请重新尝试。");return;}
          const a=document.createElement("a");
          a.href=URL.createObjectURL(blob);
          a.download="Guest-"+new Date().toISOString().replace(/[:.]/g,"-")+".png";
          a.click();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        },"image/png");
      }finally{
        renderer.setPixelRatio(prev);
        renderer.setSize(width,height,false);
      }
    }
    let last = performance.now();
    let elapsed = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || contextLost) { last = now; return; }
      // Cap gentle idle animation only. Pointer, slider and locomotion
      // frames immediately bypass the cap.
      const key = [yaw,pitch,zoom,framing,skeleton,width,height,motion].join("/");
      if(!pendingRebuild && motion==="idle" && viewKey===key && now-last<30) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      const staticPose=motion==="still"||motion==="portrait";
      if(!pendingRebuild && staticPose && character.isStanding() && viewKey===key){
        if(refineAt && now>=refineAt && !pointers.size){
          photo.draw(scene,camera);
          refineAt=0;
        }
        return;
      }
      viewKey=key;
      if (pendingRebuild) {
        flushEdit();
        character.setParameters(preview());
        metrics = character.getMetrics();
        pendingRebuild = false;
      }
      character.root.rotation.y = yaw;
      character.update(dt, elapsed, motion === "run" ? 4.1 : motion === "walk" ? 2.15 : 0, false, motion);
      const sheet=framing==="sheet", face=framing==="face";
      const spanWidth=metrics.width*(motion==="wave"?1.31:motion==="run"?1.55:1);
      const gap=spanWidth*1.05;
      character.root.position.x=sheet ? -gap : 0;
      const garments=sheet?character.garments():[];
      copies.forEach((group,i)=>{
        group.visible=sheet;
        group.position.x=i*gap;
        group.children[0].position.y=character.body.position.y;
        while(group.children.length>garments.length+1) group.remove(group.children.at(-1));
        garments.forEach((source,index)=>{
          let copy=group.children[index+1];
          if(!copy) {
            copy=new THREE.Mesh(source.geometry,source.material);
            copy.matrixAutoUpdate=false;
            copy.frustumCulled=false;
            group.add(copy);
          }
          copy.geometry=source.geometry;
          copy.material=source.material;
          if(source.matrixAutoUpdate) source.updateMatrix();
          copy.matrix.copy(source.matrix);
          copy.matrixWorldNeedsUpdate=true;
        });
      });
      const margin = Math.min(0.26,Math.max(0.067,(width<=440 ? 50 : 74)/height));
      const half=face ? metrics.headExtent*1.2 : metrics.height*0.5;
      const span=face ? metrics.headWidth : sheet ? 2*gap+spanWidth : spanWidth;
      halfHeight=Math.max(half/(1-2*margin),span*0.54*height/width)/zoom;
      focusY=face ? metrics.headCenter : metrics.height*0.5;
      camera.left = -halfHeight * width / height;
      camera.right = halfHeight * width / height;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      focus.set(0, focusY, 0);
      camera.position.set(0, focusY + Math.sin(pitch) * 6, Math.cos(pitch) * 6);
      camera.lookAt(focus);
      const groups=sheet ? [character.root,...copies] : [character.root];
      for (const group of groups) group.updateMatrixWorld(true);
      placeShadows(groups);
      if(capture)saveShot();
      renderer.render(scene,camera);
      refineAt=staticPose?now+105:0;
      drawGuides(groups);
    }
    requestAnimationFrame(frame);

    window.addEventListener("pagehide", event => {
      pointers.clear();
      if (event.persisted) return;
      observer.disconnect();
      character.dispose();
      for (const shadow of contacts) {
        shadow.geometry.dispose(); shadow.material.map.dispose(); shadow.material.dispose();
      }
      photo.dispose();
      renderer.dispose();
    });
  }
})();
