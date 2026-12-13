(() => {
  "use strict";
  const {Guest}=window;
  const {designs,curve,lerp,tau,smooth}=Guest.closet;
  const {sin,cos,PI,sqrt,abs}=Math;
  const cream="#ffe6c8", petal="#ffeada", rose="#de9487", olive="#89845a", lilac="#ac849d", pants="#51474e";
  const sides=[-1,1];
  // Wrapped panels use the same section curves as the garment underneath.
  function wrap(rows,v,a,offset=0) {
    const [y,cx,r,b,f]=curve(rows,v);
    return [cx+(r+offset)*sin(a),y,(b+f)/2+((f-b)/2+offset)*cos(a)];
  }
  function sleeves(g,id) {
    g.region="sleeve";
    for(const s of sides) {
      if(id==="B"){
        g.loft(petal,[[386,63*s,1,0,1],[397,70*s,32,-34,34],[432,84*s,46,-49,49],
          [456,93*s,45,-47,47],[467,94*s,34,-34,34],[457,94*s,24,-24,24]],
          (x,y,z,a,v)=>[x,y+10*cos(a*5)*smooth(.32,.76,v),z,1-.1*cos(5*a)*v]);
        continue;
      }
      const A=id==="A";
      g.loft(A?olive:lilac,[[A?400:385,65*s,3,-3,3,.64],[A?408:402,69*s,30,-32,33,.77],
        [432,80*s,41,-42,44,1],[484,103*s,41,-41,45,1],[529,128*s,48,-42,54,1],
        [550,140*s,51,-41,60,1],[564,149*s,46,-36,56,.95],[A?555:578,151*s,36,-26,50,.8],[A?551:578,152*s,25,-15,39,.68]],
        (x,y,z,a,v,l)=>[x,y+-(A?17:9)*s*sin(a)*smooth(.39,.8,v),z,l],32);
      if(A) g.loft("#78744e",[[556,143*s,31,-23,41],[557,148*s,41,-33,52],[579,157*s,40,-27,54],[586,161*s,36,-21,48],[584,161*s,28,-16,42]],
        (x,y,z,a)=>[x,y-s*15*sin(a),z],32);
    }
    g.region="trunk";
  }
  function forest(g){
    const rows=[[382,0,35,-33,33,.7],[406,0,72,-49,62,.65],[440,0,74,-57,87,.88],
      [495,0,67,-50,87,1],[552,0,93,-70,100,1],[625,0,129,-98,112,1],
      [719,0,168,-130,146,1],[809,0,197,-153,168,.96],[825,0,198,-154,169,.93],[829,0,191,-147,162,.71]];
    g.loft(olive,rows,(x,y,z,a,v,l)=>{
      const edge=Math.exp(-(((x-rows[4][2]*.27)/13)**2+((y-500)/110)**2));
      return [x,y,z,l-.13*edge-.16*Math.exp(-(((y-422)/22)**2))];
    },64);
    const trim=t=>.27-.51*smooth(.45,1,t);
    g.grid("#aca16a",8,60,(u,v)=>wrap(rows,v,trim(v)+(u-.5)*.066,1+3*sin(PI*u)));
    for(const t of [.32,.46,.59]){
      const [x,y,z]=wrap(rows,t,trim(t)-.16,3);
      g.region="button";
      g.oval("#645737",x,y+2,z-1,12,12,4);
      g.oval(cream,x,y,z+3,10,10,5);
      g.region="trunk";
    }
    for(const s of sides) {
      g.grid("#969065",26,18,(u,v)=>{
        const k=2*u-1;
        const t=.526+.13*v-.035*v**4*(1-sqrt(1-k**4));
        return wrap(rows,t,s*(.78+.30*k*(1-.17*v)),1+6*sin(PI*u)**.23*sin(PI*v)**.25);
      });
      g.grid(cream,34,14,(u,v)=>{
        const a=PI*u, dip=sin(PI*sqrt(u))**.75;
        const r=31+(84+7*dip)*v;
        const z=32+(64+12*dip)*v;
        return [s*r*sin(a),362+(21+39*dip)*v+16*cos(a)-13*sin(v*PI)-10*v**2*(1-smooth(0,.08,u))+8*v**2*sin(2*a),z*cos(a),1-.23*v**7-.17*(1-smooth(0,.055,u))];
      });
      g.lock("#c26242",[[0,392,99,2,3],[s*9,414,106,12,7],[s*20,s<0?444:429,101,17,8],[s*26,s<0?478:455,94,1,1]]);
    }
    g.oval("#b65234",0,399,102,12,11,8);
  }
  function blossom(g){
    const dress=[[387,0,57,-40,44,.86],[404,0,76,-56,67,.84],[442,0,70,-55,84,1],
      [501,0,66,-45,83,1],[539,0,79,-58,93,.95],[608,0,121,-92,118,.98],
      [704,0,174,-134,151,1],[775,0,193,-155,170,1],[805,0,180,-144,164,.93],[810,0,163,-129,151,.81]];
    g.loft(petal,dress.slice(0,5));
    g.loft(rose,dress.slice(3), (x,y,z,a,t,l)=>[x,y+10*sin(a*5+.2)*t**2,z,l],64);
    for(let i=0;i<6;i++) {
      g.grid(petal,32,36,(u,v)=>{
        const k=u*2-1, a=tau*i/6+.45-.77*v+k*.73*(1-.13*v);
        const w=v*(1-.42*abs(k)**1.35);
        const t=.346+.491*w;
        const h=sin(PI*v)*sin(PI*u);
        const [x,y,z]=wrap(dress,t,a,3+14*h+8*u+6*w);
        return [x,y+v**4*8,z,.64+.36*h**.38+.1*(1-u)];
      });
    }
    g.grid("#a2a17b",60,12,(u,v)=>{
      const a=tau*u,t=.309+.084*v-.034*sin(a);
      return wrap(dress,t,a,11+5*sin(PI*v));
    },true);
    g.lock(rose,[[-105,406,4,0,1],[-84,392,32,13,14],[-60,394,51,15,12],
      [-34,415,75,14,7],[-7,432,85,2,4]]);
    // Fold the rose neckline up over one shoulder.
    g.grid(rose,72,20,(u,v)=>{
      const a=tau*u,r=42+86*v, dx=sin(a);
      const y=378+57*v+13*cos(a)-32*dx-9*sin(PI*v)-30*Math.max(0,-dx)**4;
      return [r*dx,y,(42+55*v+17*sin(PI*v))*cos(a)+5,.88+.14*sin(PI*v)];
    },true);
  }
  function modern(g) {
    g.loft(cream,[[353,0,32,-34,34],[357,0,37,-37,37],[372,0,42,-42,45],[393,0,78,-56,69],
      [444,0,70,-52,84],[502,0,64,-44,80],[524,0,64,-47,78]]);
    const blazer=[[369,0,42,-42,42,.86],[395,0,90,-59,77,1],[434,0,83,-66,98,1],
      [490,0,74,-55,95,1],[516,0,84,-66,99,1],[521,0,79,-60,93,.72]];
    for(const s of sides){
      g.grid(lilac,36,26,(u,v)=>{
        const open=.47+.25*cos(tau*v);
        return wrap(blazer,v,s*lerp(open,PI,u),3*(1-u));
      });
      g.grid("#cca3bb",22,28,(u,v)=>{
        const angle=.22+1.51*u+.57*(1-v)**2;
        const t=.02+.61*v*(1-.74*u)+.18*u;
        const [x,y,z]=wrap(blazer,t,s*angle,5+19*sin(PI*u)*sin(PI*v));
        return [x,y-5*sin(PI*v),z,.68+.38*sin(PI*v)**.42];
      });
    }
    const tailored=[[495,0,68,-47,85],[519,0,72,-50,85],[569,0,103,-74,100],
      [612,0,119,-87,99],[650,0,124,-86,94],[693,58,68,-73,86],
      [774,67,61,-65,71],[847,78,54,-72,52],[917,86,46,-63,36],[923,86,45,-62,35],[923,86,39,-54,30]];
    g.loft("#60545a",[[491,0,65,-46,82],[494,0,70,-49,86],[514,0,73,-54,88],[518,0,71,-51,85]]);
    g.region="leg";
    for(const s of sides) {
      // Morph a half-waist into a closed leg ring. Both halves meet on the inseam.
      g.grid(pants,48,48,(u,v)=>{
        const a=tau*(u-.25),b=Math.min(PI,Math.max(0,a));
        const [y,,r,back,front]=curve(tailored,v);
        const t=smooth(559,690,y), width=v<.5 ? curve(tailored,Math.min(v,.4))[2] : r;
        const cx=v<.5?58:curve(tailored,v)[1];
        const x=lerp(width*sin(b),cx+(v<.5?68:r)*sin(a),t);
        const z=(back+front)/2+(front-back)/2*lerp(cos(b),cos(a),t);
        const crease=Math.exp(-(((x-cx)/9)**2))*smooth(515,660,y)*smooth(0,50,z);
        return [s*x,y,z+3*crease,.95+.07*crease-.09*t*(1-smooth(0,32,x))];
      },true);
    }
  }
  designs.outfit=(g,id)=>{
    sleeves(g,id);
    ({A:forest,B:blossom,C:modern})[id](g);
  };
  designs.shoes=(g,id)=>{
    const A=id==="A",B=id==="B";
    g.region="shoe";
    for(const s of sides) {
      const shoe=A?"#82432e":B?"#ffe8ce":"#f6ddc9";
      const rows=A?[[899,87*s,38,-56,29],[897,87*s,46,-63,34],[902,87*s,47,-64,36],
        [947,89*s,44,-62,37],[973,92*s,48,-67,77],[997,96*s,55,-69,102],[1012,96*s,54,-68,104],[1017,96*s,49,-62,98]]:
        [[972,90*s,38,-54,40],[968,90*s,45,-64,50],[970,92*s,49,-67,76],[990,95*s,53,-69,99],
        [1008,96*s,54,-68,103],[1016,96*s,51,-65,100]];
      g.loft(shoe,rows,(x,y,z,a,v)=>[x,y+(A?0:15*cos(a)*(1-smooth(.1,.69,v))),z]);
      g.loft(A?"#613523":B?"#aa7954":"#503a33",[[1009,96*s,50,-65,98],[1011,96*s,55,-70,105],[1022,96*s,55,-70,105],[1026,96*s,50,-65,100],[1026,96*s,1,14,16]]);
      if(B) g.grid("#eabb96",32,7,(u,v)=>{
        const a=(u-.5)*3.9;
        return [90*s+44*sin(a),974-34*cos(a)+v*18,13+21*cos(a)+10*v,1-.19*v**5];
      });
    }
  };
})();
