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
  // All control points are in the unposed head's space, +Y down, +Z forward.
  // Each section sets [x,y,z,half-width,half-depth]. The crown is 111 units
  // above the scalp and the hem of the hair is staggered around y=640.
  function lunaHair(kit){
    const {set,grid,detail,locks,low}=kit;
    set("hair","wig");
    const hair=locks(),L=hair.lock;
    const rose="#9f6983",lilac="#b17b95",plum="#88556e",wine="#754358";
    const back=[0,0,-1],front=[0,0,1];
    const side=(s,tone,rows,normal,pivot=.45,count=32)=>L(tone,
      rows.map(([x,...args])=>[s*x,...args]),[s*normal[0],normal[1],normal[2]],pivot,count);

    // The cap closes the roots inside the wig. Leave both temples open.
    grid("#683b51",detail(92),detail(46),(a,t)=>{
      const edge=2.8-(1.63-.51*ramp(.05,.94,abs(sin(a))))*ramp(-.72,.36,cos(a));
      const k=.002+edge*t;
      return [156*sin(a)*sin(k),178-191*cos(k),-8+163*cos(a)*sin(k),.68];
    },"lining");

    // Elevated fan swept from the part, over the dome and into the circlet.
    const dome=(color,rows)=>L(color,rows,[0,-1,0],.41,36);
    dome(rose,[[49,104,135,8,7],[46,43,119,39,24],[26,-10,67,43,29],
      [24,-26,0,54,30],[-3,-11,-70,43,31],[-11,35,-128,41,31],
      [-3,98,-165,30,20],[6,153,-169,15,12]]);
    for(const s of [-1,1]){
      side(s,plum,[[12,105,108,4,4],[35,46,108,33,27],[51,4,76,47,31],
        [62,-9,9,53,31],[67,5,-66,41,31],[56,53,-133,36,27],[40,115,-163,32,22],
        [21,157,-165,13,8]],[.5,-1,0],.41);
      side(s,rose,[[21,96,94,6,6],[83,52,92,29,27],[99,24,38,44,34],[115,47,-35,44,36],
        [110,92,-105,39,28],[73,133,-150,34,26],[32,165,-163,6,6]],[.9,-.6,0]);
    }

    // A second skirt of waves lines the inside. Its scalloped edge is
    // visible below the nape and through the outside curls when unworn.
    const fall=(color,rows)=>L(color,rows,back,.48,38);
    L(wine,[[0,86,-112,7,6],[-15,196,-85,52,34],[-10,320,-75,57,32],[25,398,-94,57,27],
      [-19,468,-96,53,31],[5,528,-87,52,29],[0,602,-103,41,24],[5,633,-109,3,3]],front,.5,28);
    for(const s of [-1,1]){
      side(s,wine,[[60,106,-115,6,4],[52,211,-83,41,28],[73,308,-68,44,31],
        [54,359,-104,42,29],[85,416,-103,49,32],[41,478,-88,44,29],[76,552,-82,44,28],
        [66,590,-77,33,21],[31,604,-95,4,4]],front,.55,24);
      side(s,plum,[[99,167,-83,9,7],[105,265,-72,35,29],[124,329,-81,53,33],
        [107,392,-78,46,30],[145,455,-80,47,33],[113,514,-81,47,28],[126,557,-70,32,26],
        [156,577,-79,5,5]],front,.54,26);
      side(s,wine,[[142,267,-67,3,3],[149,345,-65,39,25],[167,401,-37,46,29],
        [173,465,-39,54,35],[147,522,-60,51,35],[166,559,-72,37,29],[176,578,-90,4,3]],front,.53,26);
    }

    // Tuck the ends under the outer waves. The central fold overlaps the
    // edge of the cape even on the narrowest head preset.
    fall(wine,[[-34,433,-122,6,5],[-56,494,-123,38,29],[-45,553,-142,39,30],
      [-31,599,-143,31,22],[-12,614,-126,20,16],[12,594,-104,5,4]]);
    fall(plum,[[130,426,-119,7,5],[157,470,-111,40,30],[185,528,-102,46,33],
      [164,565,-99,39,29],[129,566,-113,7,5]]);

    // Seven staggered S curves. The centre one has an extra turn at the nape.
    fall(rose,[[-6,102,-148,9,8],[5,157,-164,38,27],[-15,212,-178,42,33],
      [-3,249,-182,42,36],[36,291,-182,42,35],[35,334,-180,44,36],
      [-16,380,-182,45,38],[-30,423,-196,49,39],[7,471,-208,46,41],
      [30,515,-199,46,36],[4,577,-181,47,38],[-3,607,-153,40,33],
      [24,626,-128,23,20],[52,609,-100,9,8],[54,589,-106,.3,.3]]);
    fall(plum,[[26,107,-132,9,7],[56,160,-150,41,31],[47,209,-167,38,33],
      [58,249,-163,39,35],[101,289,-149,41,38],[93,344,-150,46,39],
      [53,390,-164,42,37],[45,420,-173,42,37],[83,464,-181,43,39],
      [99,508,-174,45,38],[73,548,-155,44,37],[71,580,-158,39,33],
      [105,601,-126,29,23],[138,581,-123,12,10],[133,557,-131,.4,.4]]);
    fall(plum,[[-27,99,-143,8,6],[-58,166,-152,40,31],[-83,205,-152,39,36],
      [-82,249,-155,42,35],[-37,309,-169,43,38],[-45,346,-168,42,39],
      [-96,400,-158,44,37],[-99,446,-166,45,38],[-55,497,-187,45,36],
      [-49,542,-175,43,34],[-79,584,-159,41,34],[-62,616,-119,30,23],
      [-33,610,-102,17,13],[-22,584,-98,.35,.3]]);
    for(const s of [-1,1]){
      const stagger=s*14;
      side(s,rose,[[62,100,-109,8,6],[94,154,-121,35,28],[131-s*13,212,-123,43,37],
        [145-s*16,254,-118,44,39],[134+s*15,303,-118,42,37],[114+s*16,347,-131,44,37],
        [133-s*12,395,-139,43,37],[172-s*15,441,-143,46,40],[171,472+stagger,-145,46,41],
        [124,527+stagger,-133,42,35],[138,591+stagger,-120,44,37],
        [175,599+stagger,-103,30,26],[204,562+stagger,-86,16,14],[178,538+stagger,-95,.35,.25]],[.52,0,-.9]);
      side(s,plum,[[97,111,-68,9,8],[142,164,-70,39,31],[192,219,-58,41,34],
        [193,269,-67,44,37],[155,315,-69,42,35],[159,348,-79,44,39],
        [220,389,-91,48,39],[243,436,-95,47,40],[228,476,-105,45,36],
        [195,519,-110,40,34],[209,562,-92,29,24],[242,542,-74,13,11],
        [223,513,-72,.35,.3]],[1,0,-.45]);
      // Outer ringlets turn towards the back, exposing the tucked tips.
      side(s,lilac,[[133,300,-91,4,4],[151,362,-132,24,20],[199,411,-140,28,24],
        [214,454,-165,32,25],[179,509,-158,32,27],[176,544,-151,30,25],
        [208,563,-150,24,22],[235,552,-134,18,16],[244,522,-116,10,9],
        [231,506,-108,.4,.35]],[.68,0,-1],.49,30);

      // A small curl in front of the ear, two tucked behind it. The tips
      // separate at the cheek and come off the surface as they turn up.
      side(s,rose,[[98,164,78,6,5],[117,214,90,24,19],[131,264,102,22,19],
        [130,301,118,21,17],[112,321,126,15,13],[94,314,134,8,7],
        [93,298,136,.45,.4]],[.55,0,1],.46);
      side(s,lilac,[[118,193,84,3,3],[135,246,87,17,13],[140,290,102,17,15],
        [125,318,121,14,11],[103,322,132,8,7],[94,313,135,.4,.4]],[.48,0,1]);
      side(s,plum,[[51,64,-66,8,6],[123,106,-74,41,31],[153,164,-38,41,35],
        [171,221,-40,41,29],[142,278,-79,40,27],[121,327,-65,37,27],
        [157,372,-54,4,3]],[1,0,0]);
      side(s,rose,[[81,79,39,6,5],[148,133,25,44,35],[177,181,6,43,33],
        [221,215,-18,40,32],[237,253,-39,32,27],[202,289,-44,23,19],
        [174,300,-41,10,8],[155,285,-29,.4,.3]],[.74,0,.8]);
      side(s,lilac,[[129,124,33,6,4],[151,173,10,21,18],[193,196,9,27,22],
        [232,229,7,27,24],[218,270,-23,22,19],[171,289,-30,11,9],[157,280,-30,.5,.4]],
        [.56,0,.84],.45,30);
      // Shoulder wave. Curl outwards first and then hook back up.
      side(s,rose,[[138,186,-33,4,4],[182,241,-42,33,31],[162,296,-73,33,27],
        [142,348,-33,39,31],[163,392,4,41,34],[222,425,15,43,37],
        [243,466,11,44,36],[212,506,11,42,33],[211,537,17,35,30],
        [235,555,23,25,22],[256,545,19,13,11],[259,534,15,.35,.35]],
        [.53,0,1],.46,40);
    }
    L(lilac,[[-142,260,-85,4,3],[-159,306,-37,32,26],[-145,346,50,31,27],
      [-157,385,68,33,26],[-219,421,69,31,28],[-248,458,63,33,29],
      [-241,500,59,30,27],[-209,543,32,21,18],[-229,557,29,12,10],[-262,535,17,.4,.3]],
      [-.43,0,1],.5,36);
    L(lilac,[[143,251,-83,5,5],[153,298,-70,27,23],[136,338,-9,27,25],
      [156,374,32,27,23],[231,411,50,32,28],[268,439,39,34,28],
      [276,468,28,33,27],[240,512,37,30,27],[232,542,55,27,23],[253,556,52,19,16],
      [278,542,36,10,8],[279,523,28,.35,.3]],[.6,0,.84],.52,36);
    L(lilac,[[-175,415,-31,4,4],[-233,391,0,23,20],[-266,373,27,22,20],
      [-270,347,32,17,15],[-253,328,42,14,12],[-227,332,42,10,9],
      [-218,346,41,6,5],[-224,351,39,.35,.35]],front,.42,28);
    // Two inner turns between the nape and the shoulder, and a wider S
    // carrying the outer silhouette behind the pendant.
    L(rose,[[-154,224,-42,6,5],[-159,279,-49,30,23],[-141,337,6,38,31],
      [-173,397,34,41,35],[-232,452,24,37,32],[-229,485,6,27,24],
      [-203,510,1,12,9],[-192,523,3,.4,.3]],[-1,0,.38],.5,30);
    L(plum,[[162,207,-74,6,5],[190,247,-57,35,29],[181,308,-54,42,32],
      [177,348,-39,40,33],[215,396,-55,38,33],[246,440,-52,36,34],
      [235,489,-59,40,37],[208,518,-32,41,33],[206,553,-23,31,23],
      [224,570,-16,20,16],[252,558,-7,.4,.3]],[1,0,.1],.46,34);
    L(rose,[[172,317,-69,5,4],[175,345,-109,18,16],[224,388,-130,28,25],
      [263,431,-127,30,28],[254,474,-120,29,25],[221,519,-98,23,18],
      [210,542,-67,11,8],[222,557,-58,.35,.3]],[.89,0,-.52],.43,32);
    // Swept wings close the side of the crown above the ear.
    for(const s of [-1,1]){
      side(s,plum,[[60,55,16,7,6],[116,72,18,39,31],[145,111,-2,38,30],
        [161,156,-44,32,29],[136,190,-95,20,17],[109,218,-115,.5,.4]],[1,-.18,0]);
      side(s,rose,[[93,62,59,7,6],[132,88,51,32,25],[157,124,12,32,26],
        [164,174,-39,29,25],[139,222,-74,20,17],[144,269,-79,.5,.4]],[1,0,.3]);
    }
    // A loose curl on the right is seen edge-on in the side view. It
    // connects the temple waves to the outward roll at the shoulder.
    L(rose,[[154,158,-11,6,5],[179,202,-26,26,21],[198,259,-61,36,28],
      [177,304,-57,36,28],[190,357,-61,34,31],[252,403,-44,39,35],
      [274,448,-48,36,35],[247,503,-28,35,26],[246,538,6,20,16],[265,537,17,.4,.3]],
      [1,0,.25],.48,34);
    // Lay the outermost side curl across the joins, sweeping back at
    // shoulder height and returning towards the viewer at its point.
    L(rose,[[183,283,-79,4,3],[174,349,-72,23,19],[226,391,-67,30,26],
      [276,422,-78,32,30],[284,455,-86,34,30],[260,491,-70,31,28],
      [231,527,-47,26,22],[241,550,-19,15,13],[257,545,-3,6,5],
      [262,537,-4,.35,.35]],[.96,0,-.23],.44,34);
    // A deep central fold under the two different sweeps of the fringe.
    L(plum,[[33,123,127,4,4],[31,97,147,24,23],[2,96,159,30,25],
      [-42,126,151,34,26],[-74,157,154,29,22],[-121,176,120,18,15],
      [-160,146,92,.4,.3]],[-.35,0,.91],.37,32);
    L(rose,[[62,119,120,4,4],[68,63,107,33,29],[22,34,116,36,32],
      [-52,51,116,41,35],[-120,106,100,44,35],[-169,176,70,40,33],
      [-229,216,42,33,29],[-250,248,26,26,21],[-229,274,-4,16,14],[-182,271,-29,.45,.35]],
      [-.54,-.5,.79],.43,40);
    L(rose,[[58,123,131,3,3],[62,80,158,30,26],[26,63,167,36,31],[-32,94,171,40,33],
      [-78,148,169,36,31],[-133,166,147,29,22],[-161,151,136,11,9],[-171,148,130,.4,.4]],
      [-.45,-.27,.92],.39,40);
    L(lilac,[[61,126,144,3,3],[66,94,164,24,22],[46,81,186,33,26],[11,88,199,37,29],
      [-20,127,207,40,29],[-62,159,201,36,29],[-111,170,181,30,24],
      [-149,163,157,21,17],[-178,145,133,11,9],[-185,120,128,.35,.3]],[-.4,-.25,1],.41,44);
    L("#bf889d",[[61,99,162,3,3],[50,84,190,11,10],[19,83,205,16,13],
      [-21,104,213,18,13],[-69,149,213,17,12],[-114,162,190,14,10],
      [-162,153,153,7,5],[-178,141,134,.45,.35]],[-.33,0,1],.46,28);
    L(rose,[[53,114,115,5,4],[85,66,116,30,26],[122,78,98,42,34],
      [162,124,84,45,35],[188,176,56,38,32],[193,202,24,12,11],[176,219,8,.45,.35]],
      [.54,-.4,.85],.49,36);
    L(rose,[[54,123,133,5,5],[86,123,145,20,16],[123,165,149,34,27],
      [163,203,134,34,27],[192,218,110,28,23],[213,207,81,15,13],[223,188,72,.4,.35]],
      [.52,0,.86],.49,38);
    L(lilac,[[60,122,144,3,3],[86,114,154,15,12],[111,141,164,19,16],
      [139,179,160,24,19],[167,203,143,23,18],[199,206,108,15,12],
      [219,196,86,7,6],[223,185,73,.3,.3]],[.52,0,.86],.49,32);
    // A narrow broken crest on the reverse catches the rim light.
    fall(rose,[[-26,177,-172,4,4],[-56,226,-175,18,15],[-43,268,-190,22,18],
      [-13,308,-198,23,16],[-27,350,-190,22,16],[-73,395,-187,22,19],
      [-78,442,-188,23,18],[-43,495,-208,21,16],[-36,530,-193,13,10],[-68,579,-155,.5,.4]]);
    hair.shade();
    if(!low)hair.filaments();
    lunaDiadem(kit);
  }

  function lunaDiadem({grid,bead,sweep,transform,detail,low,curve}){
    const gilt="#f3b967",pearl="#fcd8c4";
    const wire=(line,r)=>sweep(gilt,line,r,c=>[c[0],-47,c[2]],"gold",1,12,6);
    const gem=(x,y,z,r)=>bead(gilt,x,y,z,r,1.06*r,r,"gold",18);
    // The front of the crown rises behind the fringe. The rear follows the
    // seam between the gathered roots and the hanging waves.
    const halo=[[234,125,-26],[196,137,-70],[155,146,-117],[109,149,-160],
      [55,149,-185],[0,150,-191],[-60,149,-182],[-111,145,-160],[-152,135,-123],
      [-168,115,-74],[-163,85,-21],[-153,60,35],[-126,36,87],[-81,23,122],
      [-21,13,140],[29,6,146],[70,17,146],[120,42,146],[163,75,134],
      [195,129,113],[222,136,65],[232,128,19],[234,125,-26]];
    wire(halo,3.35);
    const lower=[[130,93,173],[154,110,163],[186,142,147],[208,161,121],
      [236,178,94],[253,182,54],[262,184,1],[249,168,-34],[231,148,-58],[196,137,-70]];
    wire(lower,2.9);
    for(const [line,index,r] of [[halo,0,12],[halo,2,9],[halo,5,14],[halo,8,9],
      [halo,13,7],[halo,14,9.5],[halo,15,9],[halo,17,10.5],[lower,2,7.8],[lower,6,12]]){
      bead(pearl,...line[index],r,r,r,"satin",24);
    }

    // The convex and concave edges are separate circular arcs sharing two
    // horns. The rounded gold face thins to a point at both tips.
    const tilt=.75,ct=cos(tilt),st=sin(tilt);
    transform((x,y,z)=>{
      const u=ct*x+st*y,v=ct*y-st*x;
      return [217+.59*u+.264*v+.762*z,101+.945*v-.325*z,99-.807*u+.192*v+.56*z];
    });
    const outer=63,inner=49,cut=30;
    const meet=(outer*outer-inner*inner+cut*cut)/(2*cut);
    const outside=Math.acos(-meet/outer),inside=Math.acos((cut-meet)/inner);
    grid(gilt,detail(38,18),detail(72,34),(a,t)=>{
      const k=1.9998*(t-.5),u=k*outside,v=k*inside;
      const w=.5+.5*sin(a),h=pow(max(.0001,1-k*k),.8);
      return [-(1-w)*outer*cos(u)+w*(cut-inner*cos(v)),
        (1-w)*outer*sin(u)+w*inner*sin(v),14*h*cos(a),
        .91+.1*cos(a)+.095*sin(a)];
    },"gold");
    // A raised four-ray maker's mark and two tiny lozenges.
    jewel(-36,-26,13.8,13,4,1.42,tilt);
    jewel(-38,5,14.5,3.8,4,1.8,.52);
    jewel(-33,24,13.4,3.5,4,1.75,.62);
    transform(null);

    // Bevelled perimeter and high central ridge on each alternating ray.
    function jewel(x,y,z,r,n,tall,angle=0){
      const steps=n*2;
      grid("#ffcc80",steps*2,4,(a,t,j)=>{
        const k=Math.round(a*steps/PI),i=Math.floor(k/2)+k%2;
        const theta=i*PI/n+angle,b=r*(i%2 ? (n===8 ? .455 : .41) : n===8 && i%4 ? .85 : 1);
        const radius=b*[.001,.93,1,.85,.001][j];
        return [x+radius*sin(theta),y-radius*cos(theta)*tall,
          z+r*[-.22,-.07,0,.065,.35][j],(k%4<2 ? .82 : 1.06)*(j===2 ? 1.21 : 1)];
      },"gold");
    }
    transform((x,y,z)=>[132+.84*x+.54*z,94+y,170-.54*x+.84*z]);
    jewel(0,0,0,33,8,1.045,.05);
    transform(null);

    // Place pearls by travelled distance, not by control point index. Keep
    // the fine supporting thread even at the lower level of detail.
    function strand(rows,spacing,r){
      sweep(gilt,rows,1.05,[0,0,1],"gold",1,8,5);
      let last=rows[0],distance=0,next=spacing*.55;
      for(let i=1;i<=112;i++){
        const c=curve(rows,i/112);
        distance+=Math.hypot(c[0]-last[0],c[1]-last[1],c[2]-last[2]);
        if(distance>=next){
          bead(gilt,...c,r,r,r,"gold",low?9:14);
          next+=spacing;
        }
        last=c;
      }
    }
    strand([[212,142,129],[225,184,146],[233,211,122],[240,226,83],
      [248,231,54],[261,229,25],[265,212,4],[262,184,1]],9,4.2);
    for(const [x,y,z,end,r] of [[240,226,83,368,25],[261,229,25,299,20]]){
      const h=end-y-r*1.34;
      strand([[x,y,z],[x-1,y+h*.55,z+3],[x-2,y+h,z+6]],10,3.8);
      gem(x,y,z,9);
      gem(x-1,y+h*.36,z+2,8.3);
      gem(x-2,y+h-6,z+6,7.1);
      transform((u,v,w)=>[x-2+.81*u+.587*w,end+v,z+6-.587*u+.81*w]);
      jewel(0,0,0,r,4,1.34);
      transform(null);
    }
  }
  // Gown meshes use the same Y-down bind coordinates and pose regions as sewn garments.
  // Each batch contains Int16 XYZ (1/32 unit) and region, then Uint16 triangle indices.
  function importedGown(kit,batches){
    const regions=["torso","arm","skirt","cape"];
    const palette=["#ffe4c8","#483d69","#926087","#ac7fb1","#ffc36a","#6c4d79","#ba95d5"];
    const finishes=["matte","matte","satin","satin","gold","satin","satin"];
    const pieces=new Map();
    for(const [color,count,encoded] of batches){
      const binary=atob(encoded),data=new Uint8Array(binary.length);
      for(let i=0;i<data.length;i++)data[i]=binary.charCodeAt(i);
      const points=new Int16Array(data.buffer,0,count*4),indices=new Uint16Array(data.buffer,count*8);
      const tint=new window.THREE.Color(palette[color]),finish=finishes[color];
      if(!pieces.has(finish))pieces.set(finish,{part:"outfit",key:"outfit."+finish,finish,
        xyz:[],rgb:[],ids:[],regions:[],flow:[]});
      const part=pieces.get(finish),base=part.xyz.length/3;
      for(let i=0;i<points.length;i+=4){
        part.xyz.push(points[i]/32,points[i+1]/32,points[i+2]/32);
        part.rgb.push(tint.r,tint.g,tint.b);
        part.regions.push(regions[points[i+3]]);
      }
      for(const index of indices)part.ids.push(base+index);
    }
    for(const part of pieces.values())kit.addPattern(part);
  }

  Guest.drawLuna=kit=>{
    const {low,grid,bead,sweep,lathe,soft,detail,set,transform}=kit;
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

    if(Guest.lunaMesh){
      for(const pattern of Guest.lunaMesh(low))kit.addPattern(pattern);
    }else lunaHair(kit);

    function frill(a,y,w,d,z,f){
      const k=1+(.035+.066*f)*cos(16*a);
      return [w*sin(a)*k,y+f*2*cos(16*a),z+d*cos(a)*k,.94+.06*cos(16*a)];
    }
    const gown=Guest.gownData?.[low?"world":"studio"];
    if(gown)importedGown(kit,gown);
    else drawClassicGown();

    function drawClassicGown(){
      set("outfit","torso");
      lathe(ivory,[[364,29,29,0],[378,53,47,5],[401,79,60,11],[441,77,75,17],[484,69,69,18],[506,65,65,19]],
        (a,y,w,d,z)=>[sin(a)*w,y,z+d*cos(a)+1.3*cos(22*a),.94+.06*cos(22*a)],"matte",96);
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
