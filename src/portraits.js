(() => {
  "use strict";
  const {Guest}=window;
  const {designs,curve,smooth,lerp,tau}=Guest.closet;
  const {sin,cos,PI,abs,sqrt}=Math;
  designs.hair=(g,id)=>{
    g.region="hair";
    const A=id==="A",B=id==="B";
    const base=A?"#763b25":B?"#77352f":"#402a2b";
    const shine=A?"#975139":B?"#93493f":"#503637";
    const cap=[
      [20,0,0,-14,-14,1],[29,-5,64,-75,55,1],[60,-7,118,-123,102,1],
      [110,-4,155,-163,139,1],[177,0,171,-180,161,.94],
      [231,0,B?150:182,-183,159,.86],[275,0,B?126:195,-180,142,.83],
      [315,-5,B?99:180,-161,108,.76],[342,-6,B?56:149,-128,77,.7],
      [350,-8,B?20:99,-75,44,.65],[336,-8,30,-28,16,.6]
    ];
    g.grid(base,88,48,(u,v)=>{
      const a=u*tau, edge=smooth(.69,1.54,Math.acos(cos(a)));
      const end=.235+.757*edge+.066*(1-edge)*(1-cos(a*3-.45));
      const [y,x,r,b,f,l]=curve(cap,end*v);
      const sway=smooth(180,320,y);
      return [x+sin(a)*r-(B?0:A?5:16)*sway,y-(B?9:0)*sway-(A||B?0:sin(a)*21*sway),
        lerp(b,f,.5+.5*cos(a)),l];
    },true);
    for(const s of [-1,1]){
      g.lock(base,[[116*s,121,51,0,0],[132*s,172,66,24,30],[135*s,211,73,14,25],[132*s,246,65,0,0]]);
    }
    // Turn the part over the forehead, then around the ear and into the nape.
    g.region="fringe";
    const fringe=[
      [56,86,76,9,12,.73],[30,55,101,33,35,.93],[-18,55,113,B?36:44,53,1.04],
      [A?-57:-69,A?99:93,129,B?35:43,47,1.04],[-113,A?162:149,119,B?35:39,45,1],
      [B?-153:-168,190,92,B?33:41,48,.96],[B?-173:A?-202:-188,230,52,B?32:36,56,.93]
    ];
    g.lock(shine,fringe.concat(A?[
      [-187,271,22,27,48,.84],[-164,300,-6,25,32,.75],[-133,301,-29,0,0,.64]
    ]:B?[
      [-168,266,-4,31,55,.88],[-134,301,-58,27,46,.83],[-75,311,-128,0,0,.74]
    ]:[
      [-191,275,35,39,61,.86],[-168,325,13,34,53,.77],[-118,361,-5,4,10,.68]
    ]),36,7);
    if(A) g.lock("#8c462f",[
      [-155,177,69,0,0],[-174,223,85,29,36],[-194,277,68,32,44],
      [-174,328,59,24,38],[-133,356,52,0,0]
    ]);
    g.lock(base,[
      [15,78,94,14,13],[69,77,92,32,35],[110,104,93,34,30],[143,155,70,29,37],
      [B?157:A?186:177,205,34,30,44],[B?156:A?181:170,254,-26,32,46],
      [B?126:151,297,-50,32,44],[78,320,-87,0,0]
    ],32);
    if(B) {
      for(const s of [-1,1]){
        g.lock(base,[[s*146,187,-5,0,0],[s*152,234,-9,29,34],
          [s*150,272,-26,30,48],[s*108,309,-79,26,37],[s*58,311,-140,0,0]]);
      }
      g.oval(base,0,321,-165,103,67,77);
      for(let i=0;i<6;i++){
        const a=i*tau/6;
        g.oval(i%2?base:shine,56*cos(a),322+26*sin(a),-192,50,43,49,a+.53);
      }
    }
    // Locks have their own tapered tips and a progressively lighter root.
    g.region="tips";
    if(A) {
      g.lock("#8a472b",[[-108,168,94,0,0],[-163,204,101,18,22],[-203,250,76,21,31],
        [-212,297,51,18,26],[-189,339,44,12,21],[-143,359,56,0,0]],22);
      g.lock(base,[[132,162,42,0,0],[177,210,37,22,24],[204,263,16,21,27],
        [188,307,-7,16,19],[151,325,18,0,0]],22);
    } else if(B) {
      for(const s of [-1,1]) g.lock(shine,[[s*121,143,70,0,0],[s*146,187,71,11,12],
        [s*146,222,53,8,10],[s*137,248,46,5,9],[s*142,276,44,0,0]],16);
    } else {
      g.lock(shine,[[-113,149,90,0,0],[-155,199,104,24,22],[-178,259,90,21,26],
        [-164,311,71,14,20],[-121,355,41,0,0]],24);
      g.lock(base,[[114,128,34,0,0],[153,171,47,20,21],[177,220,9,17,18],
        [175,269,1,10,14],[152,301,-7,0,0]],20);
    }
    g.region="earring";
    if(id==="C") for(const s of [-1,1]){
      g.grid("#edbb6c",28,12,(u,v)=>{
        const a=tau*u,b=tau*v,r=13+6*cos(b);
        return [s*(153+r*cos(a)*.45+6*sin(b)),299+16*sin(a)+6*cos(b)*sin(a),14+r*cos(a),.88+.25*cos(a)];
      },true);
    }
  };
  // Eyelids, iris boundaries and lip contours follow the cheek surface in depth.
  const face=(x,y,d,l=1)=>[x,y,Guest.faceDepth(x,y)+d,l];
  designs.features=(g,id)=>{
    const A=id==="A",B=id==="B",C=id==="C";
    const ink=A?"#48261e":B?"#48241b":"#301c19";
    const brow=A?"#814530":B?"#7d392d":"#442826";
    for(const s of [-1,1]) {
      g.region="eye";
      const eye=(u,v,d)=>{
        const wave=sin(PI*u), h=C?18:B?33:31;
        const top=244-(C?13:9)*u-(C?9:20)*wave**.79;
        return face(s*(33+68*u),top+v*h*wave**.78,d,1-.24*(1-v)**4);
      };
      if(!C) g.grid("#fff3dc",32,9,(u,v)=>eye(u,v,2.3));
      g.region="iris";
      const cx=.5+(A?.17:B?.098:-.085)*s, rx=C?.235:.223;
      g.grid(A?"#573022":B?"#773b24":"#39221c",24,15,(u,v)=>{
        const a=2*u-1, h=sqrt(1-a*a);
        const pt=eye(cx+rx*a,lerp(Math.max(0,.27-.71*h),Math.min(C?1.38:1,.27+(C?1.12:.82)*h),v),3.7);
        pt[3]=.57+.54*v;return pt;
      });
      if(B) {
        g.grid("#422219",18,10,(u,v)=>eye(cx+.13*(2*u-1),.35+.35*(2*v-1)*sqrt(4*u*(1-u)),4.6));
        const [x,y,z]=eye(cx-.069*s,.26,5.2);
        g.oval("#ffe9ce",x,y,z,2.4,2.5,1.6);
      }
      g.region="lid";
      g.grid(ink,42,5,(u,v)=>{
        const t=u*1.15,w=Math.min(t,1), [x,y]=eye(w,0,0);
        const width=(C?10:8)*sin(PI*u)**.62+3.5*smooth(.65,.92,u)*(1-smooth(.92,1,u));
        return face(x+s*Math.max(0,t-1)*77,y+width*(v-.76)-smooth(.92,1.15,t)*9,5.7,.82+.18*v);
      });
      g.region="brow";
      g.grid(brow,26,5,(u,v)=>{
        const x=s*(35+62*u), y=(A?174:B?171:183)-sin(PI*u)*(C?6:13)-u*(C?9:2);
        return face(x,y+(v-.5)*(C?10:9)*sin(PI*u**.68)**.6,2.6+sin(PI*v),.86+.14*sin(PI*v));
      });
    }
    g.region="nose";
    g.nose=g.xyz.length;
    g.oval("#ffffff",0,264,147,10,7.5,9,-.18);
  };
  designs.expression=(g,id)=>{
    const A=id==="A", B=id==="B";
    g.region="mouth";
    const mouth=(u,v,d)=>{
      const arch=sin(PI*u),x=(u-.5)*(A?43:51);
      const y=292+(A?9:B?5:4)*arch-(A?3:B?1:6)*u;
      return face(x,y+v*arch**.55,d);
    };
    if(!A){
      g.grid(B?"#de785d":"#b86054",32,10,(u,v)=>mouth(u,lerp(-3+1.8*cos(4*PI*u),8,v),2.2+2*sin(PI*v)));
    }
    g.grid(A?"#9b432f":"#8b3e34",32,4,(u,v)=>mouth(u,(v-.5)*(A?4.8:2.4),A?1.8:4.3));
  };
})();
