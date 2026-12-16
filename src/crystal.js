(() => {
  "use strict";
  const {Guest,THREE:T}=window;
  const {unit,shape}=Guest.fitModel;
  const gold="#f1aa4f";
  function setting(kit){
    const {set,lathe,sweep,bead}=kit;
    const {star}=Guest.celestialMetal(kit);
    set("stand","rigid");
    lathe(gold,[[47,1,1],[51,30,30],[58,34,34],[64,27,27],[71,25,25],
      [72,33,33],[78,34,34],[80,31,31],[80,1,1]],null,"gold",56);
    for(const side of [1,-1]){
      const horn=rows=>sweep(gold,rows.map(([x,...v])=>[side*x,...v]),1,[0,0,1],"gold",1,24,7);
      horn([[0,58,0,12,28],[27,54,0,12,24],[47,40,0,10,18],[59,22,0,8,13],
        [63,4,0,5,7],[60,-6,0,.6,.6]]);
      horn([[0,59,41,7,10],[21,54,45,8,9],[36,40,44,6,7],[38,24,43,4,5],[34,18,44,.3,.4]]);
    }
    bead(gold,0,51,38,17,15,13,"gold");
    star(0,50,56,25,8,0,1.12);
    star(0,50,65,12,4,0,1.18,"#b693dc");
  }
  // View-space reflections and two depth layers inside the spherical lens.
  function sky(){
    return new T.ShaderMaterial({
      uniforms:{clock:{value:0}},
      vertexShader:`varying vec3 N;
        void main(){
          N=normalMatrix*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`uniform float clock;
        varying vec3 N;
        float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
          q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float shine(vec2 v){
          vec2 a=abs(v);
          return exp(-12.*length(a))+.76*exp(-185.*min(a.x,a.y)-9.*max(a.x,a.y));
        }
        void main(){
          vec3 n=normalize(N);
          vec2 p=n.xy;
          float r=length(p), phase=clock*.38;
          vec3 c=mix(vec3(.46,.84,1.),vec3(.095,.115,.38),smoothstep(-.92,.53,p.y));
          float a=atan(p.y,p.x)-r*4.+.24*sin(phase);
          float dust=sin(9.*p.x+5.*p.y+phase)+.4*sin(25.*p.y-14.*p.x);
          float ribbon=abs(p.y-.4*p.x+.14*sin(p.x*4.+phase)+.025*dust);
          c+=vec3(.39,.27,.46)*exp(-13.*ribbon-1.65*r);
          c+=vec3(.3,.21,.34)*exp(-55.*abs(ribbon-.12-.08*sin(4.*p.x))-1.75*r);
          float band=sin(2.*a+1.1*sin(5.*r+phase)+.2*sin(22.*p.x-14.*p.y));
          c+=vec3(.55,.34,.51)*pow(.5+.5*band,5.)*exp(-r*2.2);
          c+=vec3(.33,.47,.76)*exp(-3.*r);
          vec2 v=p*(8.-n.z)+vec2(.25*sin(phase),.12*cos(phase));
          float id=hash(floor(v));
          c+=vec3(.85,.79,.94)*smoothstep(.65,1.,id)*exp(-17.*length(fract(v)-.5))*(1.+sin(phase*4.+id*51.));
          c+=vec3(.94,1.,1.)*(1.7*shine(p+vec2(.03,.08))+.87*shine(p-vec2(.38,.35))+.53*shine(p+vec2(.56,.04)));
          c=mix(c,vec3(.63,.86,1.),.86*pow(1.-max(n.z,0.),.76));
          vec2 q=p-vec2(-.52,.59);
          c+=vec3(1.,.83,.81)*1.67*exp(-18.*pow(q.x-q.y,2.)-94.*pow(q.x+q.y,2.));
          c+=.44*exp(-112.*abs(r-.966));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`
    });
  }
  Guest.crystalAction=(joints,anchors,low)=>{
    // Attached to Chest, outside ClayBody and the saved appearance.
    const carrier=new T.Group();
    carrier.name="CrystalAction";
    carrier.visible=false;
    joints[2].add(carrier);
    const material=sky();
    carrier.add(new T.Mesh(new T.SphereGeometry(58,low?24:64,low?16:40),material));
    for(const {xyz,rgb,ids} of Guest.buildGeometry(low,setting)){
      const g=new T.PlaneGeometry(),Attr=g.attributes.position.constructor;
      g.deleteAttribute("normal").deleteAttribute("uv");
      g.setAttribute("position",new Attr(xyz.map((v,i)=>i%3===1?-v:v),3));
      g.setAttribute("color",new Attr(rgb,3));
      g.setIndex(ids);g.computeVertexNormals();
      carrier.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:2,roughness:.25,metalness:.32})));
    }
    const elbow=new T.Vector3(),palm=elbow.clone(),upper=elbow.clone(),lower=elbow.clone();
    const turn=carrier.quaternion.clone(),direction=new T.Vector3();
    // Solve the two links in chest space. The free depth is set by the
    // length of the fitted forearm, keeping the contacts symmetric.
    function pose(p,state){
      carrier.visible=!!state.orb;
      if(!carrier.visible)return;
      const scale=unit*(.72+.28*p.handSize);
      carrier.scale.setScalar(scale);
      material.uniforms.clock.value=state.orbTime;
      for(const i of [5,11]){
        const s=i===5?1:-1;
        upper.subVectors(anchors[i+1],anchors[i]);
        shape(181*s,631,22,p,palm);
        lower.subVectors(palm,anchors[i+1]);
        elbow.set(s*.36,-.88,.5).setLength(upper.length());
        const shoulder=joints[i],forearm=joints[i+1];
        shoulder.quaternion.setFromUnitVectors(upper.normalize(),direction.copy(elbow).normalize());
        elbow.add(anchors[i]);
        // Settle the hands into the hold as the star field wakes up.
        const settle=1-Guest.fitModel.ramp(0,.64,state.orbTime);
        const x=s*49*scale-elbow.x,y=-unit*(50+4*state.breath+14*settle);
        const z=Math.sqrt(Math.max(0,lower.lengthSq()-x*x-y*y));
        palm.set(x,y,z);
        carrier.position.copy(elbow).add(palm).sub(anchors[2]);
        carrier.position.x=0;
        carrier.position.y+=74*scale;
        carrier.position.z+=21*scale;
        turn.setFromUnitVectors(lower.normalize(),palm.normalize());
        forearm.quaternion.copy(shoulder.quaternion).invert().multiply(turn);
        joints[i+2].rotation.set(0,0,0);
      }
    }
    function dispose(){
      for(const mesh of carrier.children){mesh.geometry.dispose();mesh.material.dispose();}
      carrier.removeFromParent();
    }
    return {pose,dispose};
  };
})();
