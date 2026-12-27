(() => {
  "use strict";
  const { THREE, Guest } = window;

  // The view is orthographic with a constant orientation. All scenery moves
  // by the same screen-space offset, regardless of its distance to the camera.
  function createScrollPass(renderer) {
    const frame = new THREE.WebGLRenderTarget(1, 1, {
      colorSpace: THREE.SRGBColorSpace,
      samples: Math.min(4,renderer.capabilities.maxSamples)
    });
    const screen = new THREE.Scene();
    const lens = new THREE.OrthographicCamera(-1,1,1,-1,0,2);
    const previous = new THREE.Vector3(), player = new THREE.Vector3();
    const shift = new THREE.Vector2(), span = new THREE.Vector2();
    let ready = false;
    const material = new THREE.ShaderMaterial({
      uniforms: {
        picture: { value:frame.texture }, shift:{value:shift},
        player:{value:player}, span:{value:span}
      },
      depthTest:false, depthWrite:false, toneMapped:false,
      vertexShader:`
        varying vec2 coord;
        varying vec2 relative;
        uniform vec2 span;
        uniform vec3 player;
        void main() {
          coord = uv;
          relative = (uv-player.xy)*span / vec2(0.76,1.52);
          gl_Position = vec4(position.xy,0.,1.);
        }`,
      fragmentShader:`
        uniform sampler2D picture;
        uniform vec2 shift;
        varying vec2 coord;
        varying vec2 relative;
        void main() {
          vec4 color = texture2D(picture,coord);
          // Integrate a short exposure along the pan, using this frame only.
          // Nothing from an earlier pose survives a direction change.
          float radius2 = dot(relative,relative);
          if (dot(shift,shift)>0.0 && radius2>1.0) {
            float amount = smoothstep(1.0,1.85,radius2);
            vec2 d = shift * amount;
            color = color*0.28
              + 0.23*(texture2D(picture,coord-d)+texture2D(picture,coord+d))
              + 0.13*(texture2D(picture,coord-2.0*d)+texture2D(picture,coord+2.0*d));
          }
          gl_FragColor = color;
          #include <colorspace_fragment>
        }`
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
    quad.frustumCulled = false;
    screen.add(quad);
    function reset() { ready = false; }
    function resize(width,height) {
      frame.setSize(width,height);
      reset();
    }
    function draw(scene,camera,position,disable) {
      renderer.setRenderTarget(frame);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      span.set(camera.right-camera.left,camera.top-camera.bottom);
      if (ready && !disable) {
        const e = camera.matrixWorldInverse.elements;
        const dx = camera.position.x-previous.x;
        const dz = camera.position.z-previous.z;
        shift.set((dx*e[0]+dz*e[8])/span.x,(dx*e[1]+dz*e[9])/span.y);
        const distance = Math.hypot(shift.x*frame.width,shift.y*frame.height);
        // Keep still frames and very small subpixel movements sharp.
        const shutter = Math.min(0.19,1.18/Math.max(distance,1));
        shift.multiplyScalar(shutter*THREE.MathUtils.smoothstep(distance,0.65,2.5));
      } else shift.set(0,0);
      previous.copy(camera.position);
      ready = true;
      if (shift.lengthSq()>0) {
        player.copy(position);
        player.y += 1.16;
        player.project(camera).multiplyScalar(0.5).addScalar(0.5);
      }
      renderer.render(screen,lens);
    }
    return {resize,reset,draw};
  }

  function createRenderer(container) {
    const renderer=new THREE.WebGLRenderer({antialias:false,alpha:false});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.domElement.setAttribute("aria-label","风车岛 · 可自由探索的三维花园");
    container.append(renderer.domElement);
    const scene=new THREE.Scene();
    scene.background=new THREE.Color("#72c8ce");
    // The garden has baked lighting. Only the doll needs dynamic light.
    scene.add(new THREE.HemisphereLight("#fff8f0","#ffe2c3",1.76));
    const key=new THREE.DirectionalLight("#fff3e7",1.74);
    key.position.set(-5,8,4);
    scene.add(key);
    const rim=new THREE.DirectionalLight("#fff1dd",1.15);
    rim.position.set(4,3,-4);
    scene.add(rim);
    const scroll=createScrollPass(renderer);
    return {
      renderer,scene,resetScroll:scroll.reset,
      draw(camera,position,disable) {
        scroll.draw(scene,camera,position,disable);
      },
      resize(width,height) {
        renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.35,Math.sqrt(1900000/Math.max(1,width*height))));
        renderer.setSize(width,height,false);
        scroll.resize(renderer.domElement.width,renderer.domElement.height);
      },
    };
  }
  Guest.createRenderer=createRenderer;
})();
