(() => {
  const canvas = document.querySelector("main canvas");
  const waves = document.querySelector("#waves");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  waves.checked = !reduced.matches;
  const gl = canvas.getContext("webgl2", { alpha: true });
  if (!gl || !window.THREE) {
    waves.parentElement.remove();
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0, 20, 20);
  camera.lookAt(0, 0, 0);

  const time = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: `
      varying vec2 sea;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        sea = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      varying vec2 sea;

      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }

      // One short reflection per jittered cell, with occasional star glints.
      float glint(vec2 p) {
        vec2 cell = floor(p);
        float seed = hash(cell);
        float phase = time*(.8+seed) + seed*83.;
        vec2 d = fract(p)-.5;
        d -= vec2((seed-.5)*.30+.065*sin(phase), (hash(cell+5.)-.5)*.66);
        d.y += .024*sin(d.x*14.+phase);
        float pulse = .5+.5*sin(phase);
        float line = 1.-smoothstep(.66,1.,length(d*vec2(5.5/(.5+pulse),22.)));
        float star = max(0.,1.-sqrt(abs(d.x)*23.)-abs(d.y)*7.);
        return pulse*(line*.65 + step(.89,seed)*star*2.);
      }

      void main() {
        vec2 p = sea * vec2(.42,.95);
        float swell = noise(p*.48 + vec2(.06,-.07)*time);
        float ripple = noise(p*1.7 + swell + vec2(.04,.16)*time);
        float light = .46*swell + .22*ripple + .32*noise(p*.19+3.);
        vec3 color = mix(vec3(.18,.65,.77),vec3(.53,.88,.82),
                         clamp(light + .025*sea.y,0.,1.));
        color += .032*smoothstep(.60,.63,light);
        color += .04*smoothstep(.69,.72,ripple);
        color += glint(p*1.18)*.66 + glint(p*2.3+8.)*.27;
        gl_FragColor = vec4(color,1.);
      }
    `,
  });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = -0.30;
  scene.add(surface);

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const half = Math.max(5, Math.min(9, height / 120));
    camera.top = half;
    camera.bottom = -half;
    camera.right = half * width / height;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    surface.scale.set(camera.right * 2.1, half * 3.2, 1);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
  }

  let frame, last;
  function animate(now) {
    if (now - last >= 1000 / 30) {
      time.value += Math.min(now - last, 100) / 1000;
      last = now;
      renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(animate);
  }
  function syncMotion() {
    cancelAnimationFrame(frame);
    last = performance.now();
    if (waves.checked && !document.hidden) frame = requestAnimationFrame(animate);
  }
  reduced.addEventListener("change", () => {
    waves.checked = !reduced.matches;
    syncMotion();
  });
  waves.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
  window.addEventListener("resize", resize);
  canvas.addEventListener("webglcontextrestored", resize);
  resize();
  syncMotion();
})();
