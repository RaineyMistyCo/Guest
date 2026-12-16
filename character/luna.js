(() => {
  "use strict";
  const {Guest}=window;
  const {sin,cos,abs,PI,pow,max}=Math, tau=2*PI;
  const {ramp}=Guest.fitModel;
  const gold="#f2b457",ivory="#ffe3c9",velvet="#45385e",plum="#946289";
  const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  // Shared dimensional metalwork. Duplicate the edges of the facets to
  // keep the star points sharp under the moving studio lights.
  Guest.celestialMetal=({grid,sweep,bead,low})=>{
    function star(x,y,z,r,n=8,angle=0,tall=1,color=gold){
      const steps=2*n;
      grid(color,steps*2,2,(u,t)=>{
        const k=Math.round(u*steps/PI),i=Math.floor(k/2)+(k%2);
        const a=i*PI/n+angle, b=r*(i%2?.41:(i%4?.77:1));
        const scale=t===.5?1:.001;
        return [x+b*sin(a)*scale,y-b*cos(a)*scale*tall,z+r*(1-2*t)*.37,
          (.75+.25*(k%4<2))*(i%2?.8:1.14)];
      },"gold");
    }
    function moon(x,y,z,r,tilt=-.55){
      sweep(gold,path(18,t=>{
        const a=tilt+(t-.5)*4.62,w=r*(.009+.286*pow(sin(PI*t),.78));
        return [x-r*.8*cos(a),y+r*.8*sin(a),z,w,w*.78];
      }),1,[0,0,1],"gold",1,16,2);
    }
    function chain(line,r,count){
      sweep(gold,line,.52,[0,0,1],"gold",1,7,2);
      if(!low)for(let i=0;i<line.length;i+=count)bead(gold,...line[i],r,r,r,"gold",9);
    }
    return {star,moon,chain};
  };
  Guest.drawLuna=kit=>{
    const {low,grid,bead,sweep,lathe,soft,detail,locks,set,transform}=kit;
    const {star,moon,chain}=Guest.celestialMetal(kit);
    const sides=[-1,1];
    const trim=(rows,r,normal=[0,0,1])=>sweep(gold,rows,r,normal,"gold",1,12,3);
    function bow(x,y,z,f){
      for(const s of sides){
        const ribbon=line=>sweep(plum,line.map(([a,b,c,w,d])=>
          [x+s*a*f,y+b*f,z+c*f,w*f,d*f]),1,[0,0,1],"satin",.64,16,5);
        ribbon([[3,2,-5,8,3],[16,18,-5,10,4],[23,34,-2,9,3],[32,48,1,8,3],[32,50,1,.2,.1]]);
        ribbon([[0,1,0,6,4],[21,-9,-2,9,5],[42,-12,-3,10,6],[49,0,0,8,7],
          [44,13,3,10,7],[24,8,6,9,5],[0,0,5,6,4]]);
      }
      bead(gold,x,y,z+5*f,11*f,13*f,8*f,"gold");
    }
    // Bind-space landmarks from 月夜星象师与水晶球-7. The head spans
    // y=56..352. Remove the portrait's yaw and tilt before mirroring the eyes.
    set("features","face");
    for(const s of sides){
      const stroke=(color,rows)=>sweep(color,rows.map(([x,...v])=>[s*x,...v]),
        1,[0,0,1],"matte",1,12,6);
      // Shallow pigment patches follow the cheek rather than bulging at the rim.
      grid("#ffded7",detail(48,24),detail(10),(a,r)=>[
        s*(78+18.95*r*cos(a)-2*r*sin(a)),292+19.8*r*sin(a),.27+.24*(1-r*r),1.04+.205*r*sin(a)
      ],"blush");
      for(const [x,y,r] of [[22,259,2.65],[30,271,2.5]]){
        bead("#ffccc0",s*x,y,.28,r,r,.54,"blush",18);
      }
      for(const [x,y,r] of [[6,259,1.4],[11,263,1.15],[16,267,.92]]){
        grid("#fff9ee",detail(12,8),detail(8),(a,t)=>[
          s*x+r*t*cos(a),y+r*t*sin(a),.18+1.04*(1-t*t),1.38-.35*t
        ],"nose");
      }
      stroke("#995f67",[[41,180,.74,.24,.2],[43,178.6,.85,2.6,.75],[52,176,.9,3.8,1.1],
        [63,178,.85,3.4,.9],[75,184,.7,2.1,.64],[84,190,.62,.18,.12]]);
      stroke("#eaa37d",[[43,229,.55,.12,.15],[46,227,.62,.85,.4],
        [54,225.5,.6,.64,.35],[60,225.5,.5,.08,.08]]);
      set("features","eye");
      // A dark upper lid casts a gradient over the iris. Keep a fine dark
      // outline around the warm pool of reflected light at its lower edge.
      grid("#a65831",detail(48,24),detail(30,14),(a,t)=>{
        const b=-1.02+2.59*t,u=sin(a)*cos(b),v=sin(b),w=cos(a)*cos(b);
        const glow=Math.exp(-(u*u*1.85+(v-.74)**2*7.7));
        const shade=(.102+.045*(v+1)/2+.65*glow)*(.38+.62*ramp(.02,.48,w));
        return [s*(62.6+15.25*u),253.5+20.25*v,1+3.4*w,shade];
      },"eye");
      stroke("#542c1b",[[40,241,.2,.4,.32],[42,239.8,.8,2.6,1.1],[49,237.4,2.25,3.7,2.5],
        [63,236.5,3.5,4.15,2.85],[76,237.5,2.8,4,2.55],[85,239,3,4.1,1.8],
        [92,239,2.2,3.4,1.42],[96,236.8,1.7,2,1.05],[97,234.6,1,.25,.2]]);
      stroke("#542c1b",[[73,237,3,2.4,1.3],[80,236.5,3.1,2.9,1.4],
        [85,233.6,2.4,1.85,1],[87,230.7,1.6,.22,.2]]);
      stroke("#542c1b",[[85,239,2.8,2.9,1.3],[88.4,241,2.6,3.05,1.36],
        [88.9,244.4,2.2,2,1],[88,248.1,1.4,.32,.24]]);
      bead("#e9d6cd",s*62.6-6.5,247.5,4.64,2.95,4.15,.91,"light",24);
      set("features","face");
    }
    // Rounded, skin-tinted tip with a smooth falloff into the bridge.
    grid("#ffffff",detail(36),detail(14),(a,r)=>[
      8.4*r*cos(a),276.2+8.1*r*sin(a)-1.4*r*r,(low ? -.76 : -.12)+3.75*(1-r*r)**3,1-.1*r*(1-r)*sin(a)
    ],"nose");
    // Sink the lip stroke into the relaxed chin, especially in profile.
    const lip=low ? -1.34 : -.36;
    sweep("#b4502f",[[-16,299,lip,.28,.2],[-14.65,299.7,lip,1.28,.67],
      [-9,303.7,lip,1.26,.7],[0,305.6,lip,1.22,.63],[9,303.7,lip,1.38,.73],
      [16,298.8,lip,1.75,.82],[17.35,297.55,lip,.25,.2]],1);

    set("hair","wig");
    const hair=locks(), L=hair.lock;
    const wine="#865169",rose="#b87392",pink="#c782a2";
    grid("#77435f",detail(84),detail(38),(a,t)=>{
      const edge=2.57-(1.75-.55*ramp(.12,.95,abs(sin(a))))*ramp(-.55,.17,cos(a));
      const k=.002+t*edge;
      return [169*sin(a)*sin(k),186-179*cos(k),-8+169*cos(a)*sin(k),.8];
    },"lining");
    lathe("#75425e",[[84,62,53,-88],[185,160,89,-69],[274,171,81,-72],
      [347,155,63,-106],[433,164,53,-134],[516,158,47,-154],[568,107,30,-170],[578,1,1,-172]],null,"lining",60);
    // Nine cascades wrap from the crown around the occiput. The depth
    // oscillates out of phase with the width so they also curl in profile.
    for(let j=-4;j<=4;j++){
      const a=j*.356,s=sin(a),c=cos(a),h=abs(j)*9;
      const rows=[[4,24,2,2],[49,20,32,24],[106,45,42,31],[150,91,46,35],
        [169,154,48,35],[176,212,49,34],[165,268,48,38],[168,323,46,38],
        [182,389,49,40],[191,443,48,41],[195,501,46,37],[187,563,43,34],
        [159,601,36,31],[133,609,26,22],[115,597,11,10],[111,579,.35,.25]];
      L([rose,"#a86486","#b16e8d","#a36080"][abs(j+1)%4],rows.map(([r,y,w,d],i)=>{
        const f=ramp(3,8,i),q=i*1.46+j*.67;
        return [s*r+f*(27*sin(q)+6*j),y-f*h,-12-c*r-f*(82*(1-c)+21*cos(q)+.28*(y-340)),w,d];
      }),[s,0,-c],.46,32);
    }
    for(const s of sides){
      const curl=(tint,line,face,pivot=.55,n=34)=>L(tint,line.map(([x,...v])=>[s*x,...v]),
        [s*face[0],face[1],face[2]],pivot,n);
      curl("#a76688",[[18,23,-34,3,3],[83,34,-34,32,28],[143,85,-37,42,35],
        [168,158,-39,43,35],[197,211,-51,45,37],[186,273,-60,40,36],
        [174,332,-66,34,30],[221,389,-94,44,36],[236,433,-101,40,30],
        [211,479,-117,37,28],[190,520,-110,26,20],[211,540,-94,17,13],
        [232,527,-86,9,8],[232,509,-86,.3,.3]],[1,0,.4]);
      curl(rose,[[6,28,-1,3,2],[80,38,30,34,32],[133,82,48,44,37],[164,147,38,44,35],
        [192,184,13,41,36],[202,222,-4,33,29],[188,255,-20,27,24],[171,258,-39,9,7],
        [163,246,-48,.5,.4]],[.86,-.2,.53],.45);
      curl(pink,[[41,41,28,2,2],[118,83,42,36,29],[161,159,31,39,32],[183,212,-15,41,33],
        [151,260,-28,37,32],[151,313,-12,35,30],[195,354,-1,39,34],
        [211,395,-7,41,34],[190,437,-15,38,32],[158,472,-29,32,29],[155,508,-36,29,24],
        [183,528,-37,23,18],[211,521,-29,13,10],[220,503,-25,6,6],[215,492,-20,.4,.4]],
        [.32,0,.95],.49,38);
      curl("#b67696",[[108,110,84,2,2],[139,166,83,23,22],[143,218,80,28,23],
        [135,261,93,24,20],[113,282,114,17,15],[93,279,126,10,9],[86,264,127,.5,.5]],
        [.55,0,.9]);
    }
    L("#bf7b9e",[[-170,276,-35,1,1],[-174,331,-41,22,20],[-214,373,-53,24,21],
      [-243,368,-44,18,16],[-251,341,-34,14,13],[-238,321,-23,11,9],
      [-218,321,-21,7,6],[-213,334,-23,4,4],[-220,340,-26,.3,.2]],[-.43,0,1],.6,26);
    // Raised part, split fringe and the swept-up left tip.
    L("#ab6587",[[12,98,132,1,1],[35,55,104,36,27],[52,26,42,48,32],
      [42,19,-29,49,30],[9,44,-97,45,30],[-35,106,-143,4,3]],[0,-1,0],.5,38);
    L("#ae6a89",[[-167,181,81,2,2],[-143,112,96,41,33],[-90,66,102,48,36],
      [-32,45,87,46,34],[13,61,86,38,28],[25,98,105,2,2]],[0,-.75,.68],.45,36);
    L(rose,[[15,94,91,2,2],[39,75,120,33,25],[89,90,120,45,34],[134,133,109,46,36],
      [170,164,82,40,31],[195,157,54,25,22],[202,126,27,.3,.2]],[.45,-.35,.84],.47,38);
    L(pink,[[8,106,123,1,1],[35,102,145,24,22],[67,133,149,33,28],[101,167,139,37,29],
      [144,180,119,31,24],[172,163,92,18,14],[178,140,88,.3,.2]],[.4,0,.94],.47,34);
    L("#b47294",[[30,91,120,.5,.4],[-9,76,136,28,24],[-56,92,138,42,34],
      [-101,140,125,42,35],[-147,171,92,36,26],[-184,163,59,22,19],[-194,135,42,.5,.4]],
      [-.45,-.19,.86],.52,36);
    L("#cf89a9",[[10,116,130,.3,.2],[-5,101,156,22,18],[-37,101,169,33,27],
      [-69,124,170,38,30],[-105,162,155,38,30],[-143,181,132,32,26],
      [-177,175,110,23,19],[-198,155,94,11,9],[-199,137,82,.3,.3]],[-.33,0,.94],.46,42);
    hair.shade();
    if(!low)hair.filaments();

    const band=path(48,t=>{
      const a=t*tau,f=cos(a),s=sin(a);
      return [(197+21*s)*s,117-72*f+35*s+14*s*s,(f>0?170+10*s:208)*f-9];
    });
    trim(band,3,c=>[c[0],-90,c[2]]);
    for(let j=0;j<48;j+=4)bead("#ffdbbc",...band[j],9,9,9,"satin");
    trim([[46,94,189],[91,107,184],[141,147,155],[192,165,110],[218,165,45],[218,166,1]],2.6);
    transform((x,y,z)=>[134+.82*x+.57*z,95+y,164-.57*x+.82*z]);
    moon(0,0,0,55,.85);
    star(-41,-4,13,11,4,0,1.4);
    transform(null);
    star(50,89,191,29,8,0,1.07);
    for(const [x,y,z] of [[218,165,45],[192,165,110]])
      bead("#ffe0c2",x,y,z,10,10,10,"satin");
    chain(path(25,t=>[119+98*t,128+64*t+20*sin(t*PI),164-78*t]),3.6,1);
    for(const [x,y,z,h,r] of [[183,188,135,109,21],[217,192,86,63,16]]){
      chain(path(12,t=>[x,y+h*t,z+7*t]),3,1);
      for(const t of [0,.38,.88])bead(gold,x,y+h*t,z+7*t,6.7,7.6,6.7,"gold");
      star(x,y+h+r,z+7,r,4,0,1.48);
    }
    set("outfit","torso");
    lathe(ivory,[[364,29,29,0],[378,53,47,5],[401,79,60,11],[441,77,75,17],[484,69,69,18],[506,65,65,19]],
      (a,y,w,d,z)=>[sin(a)*w,y,z+d*cos(a)+1.3*cos(22*a),.94+.06*cos(22*a)],"matte",96);
    function frill(a,y,w,d,z,f){
      const k=1+(.035+.066*f)*cos(16*a);
      return [w*sin(a)*k,y+f*2*cos(16*a),z+d*cos(a)*k,.94+.06*cos(16*a)];
    }
    lathe(ivory,[[385,40,46],[367,40,44],[356,45,49],[355,49,53],[360,50,54],[381,45,51]],frill,"matte",96);
    lathe("#765073",[[465,64,68,18],[470,79,76,18],[481,78,75,18],[493,80,76,18],[496,75,69,18]],null,"satin",64);
    // The hood rolls down at the front, leaving space for the bow.
    const hood=(a,y,w,d,z)=>[w*sin(a),y+31*pow(abs(cos(a)),3),z+d*cos(a)];
    lathe(velvet,[[363,39,42,5],[350,65,58,6],[355,87,66,6],[372,99,73,6],
      [383,97,75,6],[393,103,78,6],[408,92,73,6],[414,62,52,6]],hood,"matte",80);
    lathe(gold,[[352,62,57,6],[348,68,60,6],[351,74,64,6],[355,77,65,6]],hood,"gold",80);
    for(const s of sides){
      set("outfit","arm",(x,y,z)=>[s*x,y,z]);
      lathe(ivory,[[392,6,10,0],[410,33,35,0],[440,43,46,2],[480,48,50,4],
        [518,52,55,9],[546,49,52,10],[563,40,43,13],[573,29,31,14]],
        (a,y,w,d,z)=>{
          const k=1+(.024+.055*ramp(469,565,y))*cos(10*a+.008*y),u=w*sin(a)*k;
          return [73+.49*(y-416)+u,y-.48*u*ramp(421,540,y),z+d*k*cos(a),k];
        },"matte",68);
      transform((x,y,z)=>[s*(155+.48*y+.88*x),578+.88*y-.48*x,15+z]);
      lathe("#83608c",[[-19,28,29],[-17,37,39],[1,38,40],[5,34,36],[6,28,28]],null,"satin",48);
      for(const y of [-14,-2])lathe(gold,[[y-2,37,39],[y,39,41],[y+2,37,39]],null,"gold",40);
      bead(gold,22,-8,33,7,7,6,"gold");
      lathe(ivory,[[2,31,32],[11,36,37],[21,42,44],[24,40,42],[19,35,37],[11,25,26]],frill,"matte",96);
    }
    // Hem coordinates, embroidery and piping share one surface evaluation.
    // Each open mantle has a lined reverse and closed edges along both arms.
    function mantle(short){
      set("outfit",short?"cape":"skirt");
      const petals=short?7:5;
      function point(u,t,offset=0){
        const edge=short?.085+.42*t:1.46+.06*t;
        const a=edge+u*(tau-2*edge),f=cos(a),wave=.5+.5*cos(tau*petals*u);
        const drop=short?25:33;
        const r=(short?92+106*t:106+107*t)+4*sin(PI*t)-t*wave*6+offset;
        const d=(short?78+86*t:81+102*t)+offset;
        const y=(short?382+132*t:405+291*t)-pow(t,3)*drop*wave
          + (short?(-22*f*t+13*pow(abs(f),3)):0);
        return [sin(a)*r,y,7+f*d+6*cos(tau*petals*u)*t];
      }
      function fabric(color,t0,t1,offset,finish){
        grid(color,detail(224)*2,finish==='gold'?3:detail(30),(a,t)=>{
          const u=1-abs(a/PI-1),back=a>PI;
          const [x,y,z]=point(u,t0+(t1-t0)*t,offset-(back?4:0));
          return [x,y,z,back?.58:.96-.07*cos(tau*petals*u)];
        },finish);
      }
      fabric(short?"#514266":"#49385e",0,1,0,"matte");
      fabric(gold,short?.928:.965,1.002,2.1,"gold");
      for(const u of [0,1])trim(path(18,t=>point(u,t,.5)),3.1,[0,0,1]);
      trim(path(84,u=>point(u,1,0)),2.2,[0,1,0]);
      for(let j=0;j<petals;j++){
        const pos=(v,t,d=1)=>point((j+v)/petals,t,d);
        const [x,y,z]=pos(.5,short?.55:.78,4), a=(.5-(j+.5)/petals)*(short?5.48:3.28);
        transform((i,h,k)=>[x-i*cos(a)+(k+h*(short?.72:.34))*sin(a),y+h,z-i*sin(a)-(k+h*(short?.72:.34))*cos(a)]);
        if(!short&&j===2)moon(0,0,1,19,1.47);
        else star(0,0,0,short?24:17,8,.07,1.1);
        transform(null);
        for(let k=0;k<13;k++){
          const v=(k+.5)/13, f=sin(v*PI);
          const p=pos(v,(short?.53:.75)+(short?.29:.17)*f);
          bead(gold,...p,k%6===0?3.2:1.65,2,2.1,"gold",8);
          if(!low&&k%2===0)bead(gold,...pos(v,.28+.16*sin(k*7+j)),1.4,1.7,1.4,"gold",8);
        }
      }
      if(!short)for(const u of [0,1]){
        const [x,y,z]=point(u,.59,4);
        chain(path(8,t=>[x,y+t*48,z+10*t]),3,2);
        star(x,y+58,z+10,14,4,0,1.6);
      }
    }
    mantle(false);
    mantle(true);
    set("outfit","torso");
    bow(0,400,101,1.13);
    star(0,400,117,28,8,0,1.12);
    star(0,400,126,15,4,0,1.2,"#ae8ec8");

    set("outfit","skirt");
    function skirt(a,t,offset=0){
      const scallop=.5-.5*cos(14*a),pinch=pow(scallop,5);
      const r=73+t*129+9*sin(PI*t)-pinch*(5+8*t)+offset;
      const d=71+109*t+10*sin(PI*t)-pinch*(5+8*t)+offset;
      return [sin(a)*r,489+244*t-19*t*t*t*pow(scallop,2.2),18-10*t+d*cos(a),1-.35*pinch+.09*cos(14*a)];
    }
    function underskirt(color,y,r,d,n,drop){
      lathe(color,[[y-86,r-48,d-48,9],[y-51,r-29,d-29,9],[y-22,r-11,d-11,9],
        [y,r,d,9],[y+3,r-4,d-4,9],[y-2,r-10,d-10,9],[y-15,r-21,d-21,9]],
        (a,h,w,b,z)=>{
          const k=cos(n*a),fold=6*k*ramp(y-68,y,h);
          return [sin(a)*(w+fold),h-drop*(1-k),z+cos(a)*(b+fold),.91+.09*k];
        },"matte",216);
    }
    underskirt(ivory,774,201,177,32,2);
    underskirt("#b194cd",744,198,175,28,4);
    grid("#ad7daa",detail(224),detail(44),(a,t)=>skirt(a,t));
    grid(gold,detail(224),7,(a,t)=>skirt(a,.96+.042*t,1.6+sin(PI*t)),"gold");
    trim(path(154,t=>skirt(tau*t,1).slice(0,3)),2.2,[0,1,0]);
    for(let j=0;j<14;j++){
      const a=j*tau/14;
      const local=(t,offset)=>{const [x,y,z]=skirt(a,t,offset);
        transform((i,h,k)=>[x+cos(a)*(i)+sin(a)*(k+h*.48),y+h,z-sin(a)*i+cos(a)*(k+h*.48)]);
      };
      local(.728,4);
      if(j===1 || j===13 || j===5 || j===9)moon(0,0,0,18,.65);
      else star(0,0,0,21,8,.12,1.1);
      local(.868,5);star(0,0,0,7,4,0,1.65);
      transform(null);
      for(let k=0;k<14;k+=low?2:1){
        const b=(k-7)/14;
        const dot=(t,r)=>bead(gold,...skirt(a+b*tau/14,t,2).slice(0,3),r,r,r,"gold",8);
        dot(.87-.46*b*b,k%4===0?1.9:1.25);
        if(!low)dot(.42+.185*sin(5*k+j*3),k%3===0?1.6:.9);
      }
    }

    for(const s of sides){
      set("shoes","shoe",(x,y,z)=>[s*(91+x*1.045),y,z*1.06]);
      lathe(ivory,[[844,40,44,-14],[843,47,51,-14],[851,51,54,-14],[882,43,48,-14],[905,41,47,-13]],
        (a,y,w,d,z)=>frill(a,y,w,d,z,1-ramp(848,888,y)),"matte",108);
      const last=(a,y,r,d,z)=>[r*soft(sin(a),.84)*(1+.06*cos(a)),y,z+d*soft(cos(a),.84)];
      lathe("#362e51",[[879,42,48,-13],[884,49,55,-13],[924,48,55,-12],[949,49,61,-5],
        [961,51,75,10],[978,55,86,12],[997,55,86,12],[1007,53,84,12],[1009,46,80,12]],last,"satin",64,5);
      lathe("#44385b",[[879,41,46,-13],[875,49,54,-13],[878,52,57,-13],[892,52,57,-13],
        [896,49,55,-13],[896,46,51,-13]],last,"satin",56);
      lathe("#cd8a44",[[1002,49,80,12],[1005,55,87,12],[1009,56,88,12],
        [1023,55,87,12],[1026,52,84,12],[1026,44,72,12],[1026,21,35,12],[1026,1,1,12]],(a,y,r,d,z)=>{
          const v=last(a,y,r,d,z);
          v[1]-=9*ramp(1009,1025,y)*ramp(25,-29,v[2]);return v;
        },"gold",56);
      lathe("#b47840",[[1012,45,26,-44],[1023,44,26,-44],[1026,40,24,-44],[1026,30,19,-44],[1026,1,1,-44]],last,"gold",40);
      for(const h of sides){
        const p=(i,k)=>[h*24,908+17*i,32+2.4*i+4*i*i+k];
        for(let i=0;i<4;i++){
          const [x,y,z]=p(i,0);
          bead(gold,x,y,z,7,7,6,"gold");
          bead("#322941",x,y,z+3,4.6,4.6,4.6);
          if(i===3)continue;
          const [u,v,w]=p(i+1,5);
          sweep("#dbabc2",[[x,y,z+4,3,3],[0,y+9,12+(z+w)*.5+h*2,4.2,2.3],[-u,v,w,3,3]],1,[0,0,1],"satin",.42);
        }
        sweep("#55476a",[[0,921,-68],[h*19,946,-64],[h*41,974,-45],[h*52,1006,-12]],1.15,[0,0,1],"satin");
      }
      bow(0,901,51,.83);
      chain([[0,906,61],[0,919,67],[0,933,71]],2,1);
      star(0,933,74,18,8,0,1.17);
    }
  };
})();
