(() => {
  "use strict";
  const {Guest,THREE}=window;
  Guest.studioLight=scene=>{
    scene.add(new THREE.HemisphereLight("#fffaf7","#ffe0da",2.04));
    for(const [color,power,x,y,z] of [
      ["#fff8f2",1.67,-3,5,4],["#fffdfc",1.05,4,2,4],["#fff1de",2.08,2,3,-4]]){
      const light=new THREE.DirectionalLight(color,power);
      light.position.set(x,y,z);
      scene.add(light);
    }
  };

  // Static studio shots only. Depth is packed in two channels to avoid
  // requiring floating point render targets. The live world never loads this.
  Guest.studioPass=renderer=>{
    const color=new THREE.WebGLRenderTarget(1,1,{samples:4});
    const depth=new THREE.WebGLRenderTarget(1,1);
    const shadow=new THREE.WebGLRenderTarget(1280,1280);
    const light=new THREE.OrthographicCamera(-1.85,1.85,1.85,-1.85,.1,50);
    const zMaterial=new THREE.ShaderMaterial({
      side:2,
      vertexShader:`varying float d;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          d=(-p.z-3.)/6.;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`varying float d;
        void main(){gl_FragColor=vec4(floor(d*255.)/255.,fract(d*255.),0.,1.);}`
    });
    const scene2=new THREE.Scene(), lens=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
    const uniforms={beauty:{value:color.texture},depthMap:{value:depth.texture},
      lightMap:{value:shadow.texture},toLight:{value:new THREE.Matrix4()},sx:{value:1},sy:{value:1}};
    const shade=new THREE.ShaderMaterial({
      uniforms,
      vertexShader:`varying vec2 coord;
        void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 coord;
        uniform sampler2D beauty,depthMap,lightMap;
        uniform mat4 toLight;
        uniform float sx,sy;
        float depthAt(vec2 p){
          vec4 z=texture2D(depthMap,p);
          return z.a<.65?20.:6.*(z.r+z.g/255.);
        }
        float lightDepth(vec2 p){
          vec4 z=texture2D(lightMap,p);
          return z.a<.9?20.:6.*(z.r+z.g/255.);
        }
        float hash(vec2 p){
          vec3 v=fract(vec3(p.xyx)*.1031);
          v+=dot(v,v.yzx+33.33);
          return fract((v.x+v.y)*v.z);
        }
        void main(){
          vec3 col=texture2D(beauty,coord).rgb;
          float d=depthAt(coord),grain=hash(gl_FragCoord.xy)-.5;
          if(d<7.){
            float occlusion=0.,phi=grain*6.283185;
            vec2 axis=vec2(cos(phi),sin(phi));
            for(int i=0;i<16;i++){
              float t=(float(i)+.45)/16.;
              float radius=.004+.094*t*t;
              vec2 du=axis*vec2(sx,sy)*radius;
              float f=d-depthAt(coord+du),b=d-depthAt(coord-du);
              // Opposite taps cancel the gradient on a flat or sloping surface.
              vec2 h=vec2(f,b);
              vec2 occ=h*inversesqrt(h*h+vec2(radius*radius))*(1.-smoothstep(.11,.36,abs(h)));
              occlusion+=max(0.,occ.x+occ.y-.09);
              axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
            }
            col*=exp(-vec3(.037,.046,.055)*occlusion);
            // Reproject into a softbox above the camera. Occluders close
            // to the receiver produce a tighter shadow than distant hair.
            vec3 q=(toLight*vec4((coord-.5)/vec2(sx,sy),-3.-d,1.)).xyz;
            float penumbra=0.;
            for(int j=0;j<24;j++){
              float r=(float(j)+.5)/24.;
              float offset=.004+.166*r*r;
              float dz=-q.z-3.-lightDepth(vec2(.5)+((q.xy+axis*offset)/3.7));
              penumbra+=smoothstep(offset*.93+.004,offset*3.2+.007,dz);
              axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
            }
            col*=1.-vec3(.30,.37,.415)*(penumbra/24.);
          }else{
            col*=1.02-.085*length(coord-.5);
          }
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
          gl_FragColor.rgb+=grain*(d<7.?.024:.001);
        }`
    });
    const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),shade);
    quad.frustumCulled=false;
    scene2.add(quad);
    return {
      draw(scene,camera){
        const {width,height}=renderer.domElement;
        color.setSize(width,height); depth.setSize(width,height);
        uniforms.sx.value=1/(camera.right-camera.left);
        uniforms.sy.value=1/(camera.top-camera.bottom);
        const hidden=[];
        try{
          renderer.setRenderTarget(color);
          renderer.render(scene,camera);
          scene.traverse(o=>{
            if(o.isMesh && o.visible && o.material.transparent){o.visible=false;hidden.push(o);}
          });
          renderer.setClearColor(0,0);
          renderer.setRenderTarget(depth);
          scene.overrideMaterial=zMaterial;
          renderer.render(scene,camera);
          const focus=camera.position.clone();
          focus.z-=camera.matrixWorld.elements[10]*6;
          focus.y-=camera.matrixWorld.elements[9]*6;
          light.position.set(-.49,.78,.49).normalize().multiplyScalar(6).add(focus);
          light.lookAt(focus);
          renderer.setRenderTarget(shadow);
          renderer.render(scene,light);
          uniforms.toLight.value.multiplyMatrices(light.matrixWorldInverse,camera.matrixWorld);
        }finally{
          for(const o of hidden)o.visible=true;
          scene.overrideMaterial=null;
          renderer.setClearColor("#eee3e0",1);
          renderer.setRenderTarget(null);
        }
        renderer.render(scene2,lens);
      },
      dispose(){for(const obj of [quad.geometry,shade,color,depth,shadow,zMaterial])obj.dispose();}
    };
  };
})();
