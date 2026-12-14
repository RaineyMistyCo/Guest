(() => {
  "use strict";
  const {Guest,THREE}=window;
  const {designs,curve,lerp,tau,smooth}=Guest.closet;
  const {sin,cos,PI,sqrt,abs}=Math;
  const cream="#fff0ca", petal="#fff1dd", rose="#cc536e";
  const forestGreen="#34796d", lilac="#726692", pants="#37324d";
  const brass="#efb454", leather="#703844";
  // Interpolate in linear light on the pattern grid, without a texture lookup.
  function dye(a,b,weight){
    const first=new THREE.Color(a),last=new THREE.Color(b),c=first.clone();
    return (u,v)=>c.copy(first).lerp(last,weight(u,v));
  }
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
      g.loft(A?forestGreen:lilac,[[A?387:385,60*s,3,-3,3,.64],[A?400:402,66*s,29,-32,30,.77],
        [432,80*s,41,-42,44,1],[484,103*s,41,-41,45,1],[524,125*s,48,-42,54,1],
        [543,136*s,52,-43,61,1],[554,142*s,49,-39,59,.97],[562,147*s,42,-31,52,.87],[A?560:578,151*s,36,-26,50,.8],[A?551:578,152*s,25,-15,39,.68]],
        (x,y,z,a,v,l)=>[x,y+-(A?17:9)*s*sin(a)*smooth(.39,.8,v),z,l],32);
      if(A){
        g.loft("#245555",[[557,148*s,28,-22,40,.64],[562,148*s,39,-30,51,.75],[571,153*s,40,-31,53,.98],[581,158*s,39,-26,52,1],[586,161*s,33,-19,48,.88],[582,161*s,26,-15,41,.61]],
          (x,y,z,a,v,l)=>[x,y-s*16*sin(a),z,l],36);
        g.grid(brass,36,4,(u,v)=>{
          const a=tau*u;
          return [154*s+41*sin(a),573+4*v-s*16*sin(a),11+43*cos(a)];
        },true);
        g.oval(brass,s*161,571,54,6,6,4);
      }else{
        g.oval(brass,151*s,570,53,6,6,4);
        g.loft("#554c77",[[557,s*145,40,-32,51],[562,s*147,43,-34,54],[580,s*152,40,-31,52],[583,s*154,35,-25,47]],
          (x,y,z,a)=>[x,y-9*s*sin(a),z],32,3);
      }
    }
    g.region="trunk";
  }
  designs.sleeves=sleeves;
  // Draft the bodice and skirts against one waist ring. Evaluate continuous
  // sections in height coordinates so other patterns can sample this surface.
  const coat=[[368,32,-34,34],[383,58,-46,48],[397,80,-53,62],[410,84,-54,68],[444,78,-57,89],
    [481,69,-48,86],[507,72,-51,89],[551,91,-68,100],[620,126,-94,115],
    [716,166,-124,146],[801,212,-159,182],[854,231,-174,192],[865,218,-167,184]];
  const blouse=[[380,38,-35,39],[402,78,-56,64],[447,72,-55,85],[495,68,-48,84],[519,73,-51,89]];
  const trouser=[[488,69,-48,84],[519,72,-50,85],[569,103,-74,100],[612,119,-87,99],[650,124,-86,94]];
  const flower=[[488,67,-48,84],[516,75,-54,92],[553,95,-72,108],[610,135,-110,140],[714,193,-154,176],[801,189,-148,166]];
  function section(table,y) {
    const end=table.length-1;
    let j=0;
    while(j<end-1 && y>table[j+1][0]) j++;
    const a=table[Math.max(0,j-1)],b=table[j],c=table[j+1],d=table[Math.min(end,j+2)];
    const span=c[0]-b[0], t=Math.max(0,Math.min(1,(y-b[0])/span));
    return [1,2,3].map(i=>lerp(b[i],c[i],t*t*(3-2*t))+span*t*(1-t)*
      ((1-t)*(c[i]-a[i])/(c[0]-a[0])-t*(d[i]-b[i])/(d[0]-b[0])));
  }
  const placket=y=>.19-.59*smooth(564,847,y);
  function surface(p,y,a,extra=0,upper=y<508){
    const id=upper?p.outfit:p.bottom;
    let r,b,f;
    if(!id){
      const {rx,rz,cz}=Guest.sectionAt("trunk",Math.min(606,y));
      r=rx+3;b=cz-rz-3;f=cz+rz+3;
    }else{
      [r,b,f]=section(id==="A"?coat:upper?blouse:id==="B"?flower:trouser,y);
    }
    if(id==="A"){
      // A single turned-over front edge, continuing across the waist.
      const edge=(a-placket(y))*r;
      extra+=(1-smooth(-2,2,edge))*smooth(-64,-7,edge)*5;
      const fall=smooth(522,819,y),fold=cos(10*a+.46*fall);
      extra+=fall*(9*fold-2*cos(20*a+.92*fall));
      y+=fall*(7*cos(a-.38)+5*sin(a-.58)-4*fold);
    }
    return [(r+extra)*sin(a),y,(b+f)/2+((f-b)/2+extra)*cos(a)];
  }
  function forest(g,upper){
    const start=upper?379:504,end=upper?507:825;
    const cloth={outfit:"A",bottom:"A"};
    g.grid(upper?forestGreen:dye(forestGreen,"#155054",(u,v)=>v*v),100,upper?22:41,(u,v)=>{
      const y=lerp(start,end,v),a=tau*(u-.5);
      const q=surface(cloth,y,a,upper?0:-.25*(1-smooth(504,529,y)));
      const shadow=Math.exp(-(((a-placket(y))*20)**2))*.16;
      return [...q,1+.105*cos(10*a+.46)*smooth(550,819,y)-shadow-.24*(1-smooth(394,448,y))-.04*smooth(755,860,y)];
    },true);
    g.grid("#76a187",12,upper?30:60,(u,v)=>{
      const y=lerp(upper?391:start,end,v),r=section(coat,y)[0];
      return surface(cloth,y,placket(y)+(u-.63)*8.4/r,3.1+2*sin(PI*u));
    });
    if(upper)return;
    forestTrim(g,cloth);
    g.grid("#18474b",100,9,(u,v)=>{
      const a=tau*(u-.5);
      const pt=surface(cloth,825,a,0);
      const roll=6*(1-cos(PI*v))+34*v**6;
      return [pt[0]-sin(a)*roll,pt[1]+6*sin(PI*v)-9*v**4,pt[2]-cos(a)*roll,.96-.62*v];
    },true);
  }
  function forestTrim(g,cloth){
    // Cut every band and embroidered leaf on the folded skirt surface.
    for(const [color,y,w] of [[brass,773,3.5],["#e8c482",806,7]]){
      g.grid(color,100,3,(u,v)=>surface(cloth,y+v*w,tau*(u-.5),2),true);
    }
    g.grid(cream,120,4,(u,v)=>{
      const a=tau*(u-.5),[x,y,z]=surface(cloth,825,a,-9);
      return [x,y+v*(19+4*cos(a*24)),z,.62+.31*v];
    },true);
    const leaf=(a,y,width,length,angle,color)=>{
      const r=section(coat,y)[0];
      g.grid(color,5,2,(u,v)=>{
        const t=length*(2*u-1),b=width*(2*v-1)*sin(PI*u)**.7;
        return surface(cloth,y+t*sin(angle)+b*cos(angle),a+(t*cos(angle)-b*sin(angle))/r,5);
      });
    };
    for(let i=0;i<20;i++){
      const a=tau*i/20+.12;
      leaf(a,789,4,9,PI/2,brass);
      for(const s of sides)leaf(a+.065*s,793,3.5,9,-s*.53,"#9dc598");
    }
  }

  function collar(g){
    // Double layer with a rolled edge. The lobes meet high beneath the scarf.
    for(const s of sides){
      g.grid(dye(cream,"#f4bc69",(u,v)=>.72*smooth(.415,.46,v)),48,32,(u,v)=>{
        const a=PI*u,front=cos(a);
        const arc=sin(PI*v),r=31+arc*(88+9*front);
        const scallop=sin(PI*u)**.62, petal=sin(PI*Math.min(1,u*2.04))**.81;
        const dip=27+3*front+9*scallop+23*petal+22*Math.max(0,-front);
        const x=s*(r*sin(a)-.7*arc*front**6);
        const y=372+5*front+dip*arc-11*sin(arc*PI)-6*cos(PI*v)-6*arc**3*front**24-4*scallop;
        const z=(28+(50+6*front+19*petal+10*scallop)*arc+6*sin(PI*arc))*front;
        return [x,y,z,1-.19*v-.12*front**16];
      });
    }
  }
  designs.tie=(g,id,p)=>{
    const z=p.collar==="A"?103:p.collar==="B"?105:p.collar==="C"?87:77;
    const y=p.collar==="B"?420:p.collar==="A"?404:415;
    g.knot={y,z};
    if(id==="A"){
      for(const s of sides){
        const end=s<0?76:52;
        g.lock("#d34e32",[[0,y-10,z-9,1,2,.77],[s*6,y+5,z,7,6,.85],
          [s*15,y+end*.46,106,s<0?19:15,10,1],[s*25,y+end*.75,105,s<0?17:11,9,.98],
          [s*(s<0?40:34),y+end,102,1,1,.88]],24,5);
        g.lock("#d94e2f",[[0,y,z+10,4,5],[s*17,y-4,z+16,10,8],
          [s*32,y-7,z+16,16,10],[s*41,y-7,z+13,13,9],[s*46,y-6,z+9,0,0]],20,4);
      }
      g.oval(leather,0,y,z+16,14,15,7);
      g.oval(brass,0,y,z+21,12,13,6);
      g.oval("#296058",0,y,z+25,8,9,5);
      return;
    }
    if(id==="B")for(const s of sides)g.oval(rose,20*s,y,z,23,14,10,-s*.35);
    g.oval("#e7b576",0,y-1,z+3,id==="C"?14:7,7,7);
  };
  designs.buttons=(g,id,p)=>{
    g.region="button";
    const color={A:brass,B:"#fff9e6",C:"#e6b776"}[id];
    for(const y of p.bottom==="C"?[441,498]:[p.belt?461:507,584,659]){
      if(y>610 && !p.bottom || p.tie && y<494)continue;
      const garment=y<508?p.outfit:p.bottom;
      const r=id==="B"?8:10;
      const [x,,z]=surface(p,y,garment==="A"?placket(y)-19/section(coat,y)[0]:0,3);
      g.oval("#432e31",x,y+2,z-2,r+1,r+1,4);
      g.oval(color,x,y,z+2,r,r,id==="B"?8:6);
    }
  };
  designs.pockets=(g,id,p)=>{
    const skirt=p.bottom==="A"||p.bottom==="B";
    const y0=skirt?604:552,h=skirt?90:65;
    if(!skirt && p.bottom)g.region="leg";
    for(const s of sides){
      g.grid(p.bottom==="B"?petal:p.bottom==="C"?"#504462":dye("#368073",brass,(u,v)=>1-smooth(.06,.10,v)),28,20,(u,v)=>{
        const k=2*u-1;
        const inset=(1-sqrt(1-k**(id==="B"?2:4)));
        const y=y0+h*(v-inset*v**3*(id==="B"?.48:.39))+(id==="C"?16*k:-3*k);
        const a=s*((skirt?.89:.68)+k*(skirt?.38:.27)*(1-.22*v));
        const plump=(sin(PI*u)*sin(PI*v))**.35;
        const offset=2+8*plump+4*(1-v)**8;
        const pt=surface(p,y,a,offset*.32,false);
        return [...pt,.77+.24*plump+.14*(1-v)**11,offset];
      });
    }
  };
  designs.belt=(g,id,p)=>{
    const w=id==="B"?46:22;
    g.grid(id==="B"?dye("#9a3558",brass,(u,v)=>smooth(.39,.5,abs(v-.5))):id==="C"?leather:"#96b996",80,17,(u,v)=>{
      const a=tau*(u-.5),y=508+w*(v-.5)-(id==="B"?16*sin(a):0);
      const upper=surface(p,y,a,0,true),lower=surface(p,y,a,0,false);
      const t=smooth(485,529,y);
      const e=9+5*sin(PI*v);
      return [lerp(upper[0],lower[0],t)+e*sin(a),y,lerp(upper[2],lower[2],t)+e*cos(a),.81+.22*sin(PI*v)];
    },true);
    if(id==="B"){
      for(const s of sides){
        g.lock(rose,[[22,504,93,6,9],[22+16*s,505-s*4,105-6*s,11,10],
          [22+29*s,503-s*6,104-9*s,16,10],[22+37*s,501-s*6,99-12*s,0,0]],16,4);
      }
      g.oval(brass,22,503,108,13,13,10);
      g.oval("#ffebe0",22,503,116,9,9,5);
    }
  };
  function blossom(g){
    const dress=[[387,0,57,-40,44,.86],[404,0,76,-56,67,.84],[442,0,70,-55,84,1],
      [501,0,66,-45,83,1],[539,0,79,-58,93,.95],[608,0,121,-92,118,.98],
      [704,0,174,-134,151,1],[775,0,193,-155,170,1],[805,0,180,-144,164,.93],[810,0,163,-129,151,.81]];
    g.loft(petal,dress.slice(0,5));
  }
  function petals(g){
    const dress=[[387,0,57,-40,44],[404,0,76,-56,67],[442,0,70,-55,84],[501,0,66,-45,83],[539,0,79,-58,93],[608,0,121,-92,118],[704,0,174,-134,151],[775,0,193,-155,170],[805,0,180,-144,164],[810,0,163,-129,151]];
    g.loft(rose,dress.slice(3), (x,y,z,a,t,l)=>[x,y+10*sin(a*5+.2)*t**2,z,l],64);
    for(let i=0;i<6;i++) {
      g.grid(dye(petal,"#ff8794",(u,v)=>.15*v+.69*v**3+.12*(2*u-1)**4),32,36,(u,v)=>{
        const k=u*2-1, a=tau*i/6+.45-.77*v+k*.73*(1-.13*v);
        const w=v*(1-.42*abs(k)**1.35);
        const t=.346+.491*w;
        const h=sin(PI*v)*sin(PI*u);
        const [x,y,z]=wrap(dress,t,a,3+14*h+8*u+6*w);
        return [x,y+v**4*8,z,.64+.36*h**.38+.1*(1-u)];
      });
    }
  }
  function stole(g){
    g.lock(rose,[[-105,406,4,0,1],[-84,392,32,13,14],[-60,394,51,15,12],
      [-34,415,75,14,7],[-7,432,85,2,4]]);
    for(let i=0;i<5;i++){
      const a=tau*i/5;
      g.oval("#ffe2c9",-37+12*cos(a),422+12*sin(a),97+5*cos(a),12,8,7,a);
    }
    g.oval(brass,-37,422,104,8,8,6);
    // Fold the rose neckline up over one shoulder.
    g.grid(dye(rose,"#ffb5a7",(u,v)=>.6*v+.4*smooth(.86,1,v)),72,24,(u,v)=>{
      const a=tau*u,r=42+86*v, dx=sin(a);
      const y=378+57*v+13*cos(a)-32*dx-9*sin(PI*v)-30*Math.max(0,-dx)**4;
      return [r*dx,y,(42+55*v+17*sin(PI*v))*cos(a)+5,.88+.14*sin(PI*v)];
    },true);
  }
  function modern(g) {
    g.loft(cream,[[353,0,32,-34,34],[357,0,37,-37,37],[372,0,42,-42,45],[393,0,78,-56,69],
      [444,0,70,-52,84],[502,0,64,-44,80],[524,0,64,-47,78]]);
    jacket(g,false);
    // A small enamel pendant set into the mock neck.
    g.lock("#594467",[[-39,382,53,0,0],[-27,399,69,2.7,3],[0,419,82,3,3],[27,399,69,2.7,3],[39,382,53,0,0]],12,5);
    g.oval(brass,0,426,88,10,13,6);
    g.oval("#508d98",0,426,93,6,9,4);
  }
  function jacket(g,lapels=true){
    const blazer=[[369,0,42,-42,42,.86],[395,0,90,-59,77,1],[434,0,83,-66,98,1],
      [490,0,74,-55,95,1],[516,0,84,-66,99,1],[521,0,79,-60,93,.72]];
    for(const s of sides){
      if(!lapels)g.grid(dye(lilac,"#493d69",(u,v)=>.65*smooth(.74,.89,v)),36,26,(u,v)=>{
        const open=.47+.25*cos(tau*v);
        return wrap(blazer,v,s*lerp(open,PI,u),3*(1-u));
      });
      else g.grid(dye("#a290bd",cream,(u,v)=>.7*smooth(.92,.98,v)),22,32,(u,v)=>{
        const angle=.22+1.51*u+.57*(1-v)**2;
        const t=.02+.61*v*(1-.74*u)+.18*u;
        const [x,y,z]=wrap(blazer,t,s*angle,5+19*sin(PI*u)*sin(PI*v));
        return [x,y-5*sin(PI*v),z,.68+.38*sin(PI*v)**.42];
      });
    }
  }
  function slacks(g){
    const tailored=[[495,0,68,-47,85],[519,0,72,-50,85],[569,0,103,-74,100],
      [612,0,119,-87,99],[650,0,124,-86,94],[693,58,68,-73,86],
      [774,67,61,-65,71],[847,78,54,-72,52],[917,86,46,-63,36],[923,86,45,-62,35],[923,86,39,-54,30]];
    g.loft("#55476c",[[491,0,65,-46,82],[494,0,70,-49,86],[514,0,73,-54,88],[518,0,71,-51,85]]);
    g.region="leg";
    for(const s of sides) {
      // Morph a half-waist into a closed leg ring. Both halves meet on the inseam.
      g.grid(dye(pants,"#645575",(u,v)=>.68*smooth(.75,.77,v)),40,48,(u,v)=>{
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
  designs.outfit=(g,id)=>id==="A"?forest(g,true):id==="B"?blossom(g):modern(g);
  designs.bottom=(g,id)=>id==="A"?forest(g,false):id==="B"?petals(g):slacks(g);
  designs.collar=(g,id)=>id==="A"?collar(g):id==="B"?stole(g):jacket(g);
  designs.shoes=(g,id)=>{
    const A=id==="A",B=id==="B";
    g.region="shoe";
    for(const s of sides) {
      const shoe=A?leather:B?"#a13658":"#473351";
      const rows=A?[[901,87*s,35,-53,26,.46],[898,87*s,40,-58,31,.7],[898,87*s,45,-63,35,.99],
        [903,87*s,44,-63,35,1],[935,88*s,40,-60,33,1],[956,89*s,42,-61,41,1],
        [971,92*s,46,-63,69,1],[986,95*s,51,-65,94,1],[1000,96*s,53,-68,102,1],
        [1012,96*s,51,-67,100,.92],[1017,96*s,48,-63,96,.76]]:
        [[972,90*s,38,-54,40],[968,90*s,45,-64,50],[970,92*s,49,-67,76],[990,95*s,53,-69,99],
        [1008,96*s,54,-68,103],[1016,96*s,51,-65,100]];
      g.loft(shoe,rows,(x,y,z,a,v,l)=>[x,y+(A?3*cos(a)*(1-smooth(.1,.45,v)):15*cos(a)*(1-smooth(.1,.69,v))),z,l],36,3);
      g.loft(A?"#392539":B?"#59263e":"#2f2139",[[1010,96*s,49,-64,96],[1013,96*s,54,-69,103],[1021,96*s,54,-69,103],[1026,96*s,50,-65,99],[1026,96*s,1,14,16]],null,36,2);
      if(A){
        g.loft("#ac5942",[[901,s*87,42,-60,33],[898,s*87,47,-66,37],[903,s*87,48,-67,38],
          [920,s*88,46,-65,37],[923,s*88,40,-58,30]],null,32,2);
        g.loft("#472436",[[942,s*89,41,-61,36],[945,s*89,44,-64,39],
          [958,s*90,45,-64,46],[961,s*90,43,-60,47]],null,32,2);
        g.oval(brass,112*s,951,36,10,10,5);
        g.oval("#62303a",112*s,951,40,6,6,4);
        g.loft("#bf7746",[[1006,s*96,53,-68,102],[1009,s*96,54,-69,103],[1013,s*96,54,-69,103]],null,40,2);
      }else{
        g.oval(brass,s*96,984,89,17,6,5);
        g.oval(B?"#ffede6":"#9183b8",s*96,983,93,7,7,5);
      }

      if(B) g.grid("#b34461",32,7,(u,v)=>{
        const a=(u-.5)*3.9;
        return [90*s+44*sin(a),974-34*cos(a)+v*18,13+21*cos(a)+10*v,1-.19*v**5];
      });
    }
  };
})();
