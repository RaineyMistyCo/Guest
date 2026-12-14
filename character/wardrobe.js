(() => {
  "use strict";
  const {Guest,THREE}=window;
  const {shape,vertical,unit,ramp}=Guest.fitModel;
  const {sin,cos,PI,abs,max,min,sign,pow}=Math;
  const tau=2*PI, mix=(a,b,t)=>a+(b-a)*t;
  const soft=(a,e)=>sign(a)*pow(abs(a),e);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const r=Math.hypot(...a)||1;return a.map(x=>x/r);};
  // Uniform Catmull-Rom interpolation of a design line and its section radii.
  function curve(rows,u){
    const v=max(0,min(1,u))*(rows.length-1), i=min(rows.length-2,Math.floor(v)),t=v-i;
    const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(rows.length-1,i+2)];
    return b.map((x,j)=>mix(x,c[j],t*t*(3-2*t))+
      .5*t*(1-t)*((1-t)*(c[j]-a[j])-t*(d[j]-x)));
  }
  const templates=new Map();
  // Geometry lives in the same Y-down design coordinates as body-surface.
  // Batch by wearable and finish. Copies in the turnaround share the buffers.
  function patterns(low){
    if(templates.has(low))return templates.get(low);
    const groups=new Map();
    let part,region,map;
    const detail=(n,least=5)=>low?max(least,Math.round(n*.47)):n;
    function grid(color,n,m,sample,finish="matte"){
      const key=part+"."+finish;
      if(!groups.has(key))groups.set(key,{key,part,finish,xyz:[],rgb:[],ids:[],regions:[]});
      const {xyz,rgb,ids,regions}=groups.get(key),base=xyz.length/3;
      const tint=new THREE.Color(color),w=n;
      for(let j=0;j<=m;j++){
        for(let i=0;i<w;i++){
          const [x,y,z,s=1]=sample(tau*i/n,j/m,j);
          const q=map?map(x,y,z):[x,y,z];
          xyz.push(...q);regions.push(region);
          rgb.push(tint.r*s,tint.g*s,tint.b*s);
          if(j<m){
            const a=base+j*w+i,b=base+j*w+(i+1)%w;
            ids.push(a,a+w,b,b,a+w,b+w);
          }
        }
      }
    }
    function bead(color,x,y,z,w,h=w,d=w,finish="matte",n=16){
      grid(color,detail(n,8),detail(Math.ceil(n*.66),5),(a,t)=>{
        const k=(t-.5)*(PI-.002),r=cos(k);
        return [x+w*sin(a)*r,y+h*sin(k),z+d*cos(a)*r];
      },finish);
    }
    // Rounded ribbons, braid-like locks and piping swept around a centreline.
    function sweep(color,rows,radius,normal=[0,0,1],finish="matte",exponent=1,n=12,steps=5){
      let prev,axis,front,c;
      grid(color,detail(n,6),detail((rows.length-1)*steps),(a,t)=>{
        if(t!==prev){
          prev=t;c=curve(rows,t);
          const next=curve(rows,t+.001),last=curve(rows,t-.001);
          const tangent=norm([0,1,2].map(k=>next[k]-last[k]));
          axis=norm(cross(tangent,typeof normal==="function"?normal(c,t):normal));
          front=cross(axis,tangent);
        }
        const w=max(.05,c[3]??radius)*soft(sin(a),exponent);
        const d=max(.05,c[4]??c[3]??radius)*soft(cos(a),exponent);
        const v=[0,1,2].map(k=>c[k]+axis[k]*w+front[k]*d);
        v.push(finish==="hair" ? .76+.24*cos(a)+.018*cos(8*a)+.012*cos(19*a) : 1);
        return v;
      },finish);
    }
    function lathe(color,rows,alter,finish="matte",n=32,steps=3){
      grid(color,detail(n,12),detail((rows.length-1)*steps),(a,t)=>{
        const [y,rx,rz,z=0]=curve(rows,t);
        return alter?alter(a,y,rx,rz,z,t):[rx*sin(a),y,z+rz*cos(a)];
      },finish);
    }
    const red="#8b2224",gold="#efb354",cream="#ffe2c3",teal="#254745";
    part="features";region="face";
    // Offset in Z is measured from the skull at each point, including the lashes.
    for(const s of [-1,1]){
      bead("#ffbd9c",s*78,268,-.55,22,16,1.95,"blush",24);
      bead("#ed8c64",s*23,240,.45,2.6,2.6,1.3);
      bead("#ed8c64",s*31,252,.45,2.4,2.4,1.3);
      sweep("#663829",[[s*36,179,1,.8],[s*49,172,1,2.3],[s*65,171,1,2.1],[s*78,178,1,.5]]);
      region="eye";
      sweep("#391e17",[[s*68,211,1.6,2.6],[s*79,210,1.6,3.2],[s*86,204,1.5,.7]]);
      bead("#43251b",s*60,224,1,12,29,4.6,"eye",24);
      bead("#fff6ec",s*60+4.6,210,5.3,2.8,5.2,1.6,"light");
      region="face";
    }
    bead("#ffffff",0,247,-2.8,6,5,5.5,"nose");
    sweep("#87432e",[[-16,272,1,.9],[-10,277,1,1.45],[0,279,1,1.55],[10,277,1,1.45],[16,272,1,.9]]);

    part="hair";region="wig";
    const chestnut="#70382f",deep="#562920";
    // Hollow fringe opening. The under-cap ends behind the ears.
    grid(deep,detail(72),detail(34),(a,t)=>{
      const front=ramp(-.45,.16,cos(a));
      const polar=.002+t*(2.64-1.77*front);
      return [167*sin(a)*sin(polar),188-181*cos(polar),-12+166*cos(a)*sin(polar),.82];
    },"hair");
    // Separate lobes share a crown and fan into two rows of inward rolls.
    for(let i=-4;i<=4;i++){
      const a=i*.365, k=abs(i)/4,s=sign(i);
      const radial=(r,y,w,d,bend=0)=>[r*sin(a+bend)+26*max(0,1-r/127),y,-r*cos(a+bend)-10,w,d];
      const out=[sin(a),0,-cos(a)];
      sweep(i%2?"#623027":deep,[radial(120,214,26,27),radial(145,299,40,35),
        radial(122,353-14*k,44,34),radial(85,365-19*k,30,22),radial(66,352-16*k,1,1)],1,out,"hair",1,18);
      sweep([chestnut,"#773b32","#69332b"][abs(i)%3],[
        [27,31,59,8,7],radial(45,25+9*k,32,34),radial(111,56,50,44,.06*s),
        radial(155,119,54,42,.047*s),radial(171,191,52,39,-.045*s),
        radial(176+9*k,239,50,36,-.11*s-.18*s*k**6),radial(184+5*k,289-8*k,52,41,-.075*s-.17*s*k**6),
        radial(161,332-11*k,46,35,.01*s),radial(123,340-11*k,26,23,.07*s),
        radial(107,322-10*k,1,1,.1*s)
      ],1,out,"hair",1,24,6);
    }
    for(const s of [-1,1]){
      const mirror=rows=>rows.map(([x,...v])=>[x*s,...v]);
      const out=[s*.79,0,.61];
      sweep("#663027",mirror([[151,159,14,23],[186,206,-47,34],[187,264,-64,38],
        [179,305,-29,30],[152,334,9,22],[120,318,35,1]]),1,out,"hair",1,22);
      sweep(chestnut,mirror([[109,152,68,16],[132,193,67,24],[127,241,67,18],
        [117,279,77,14],[100,292,90,8],[85,289,102,1]]),1,out,"hair",1,20);
    }
    // The two halves of the part deliberately differ in fullness and length.
    const lock=(color,line,n=[0,0,1])=>sweep(color,line,1,n,"hair",1,26,7);
    lock("#69342c",[[36,63,99,8],[11,32,86,35],[-55,28,63,42],[-125,67,49,44],
      [-164,127,33,40],[-192,185,28,42],[-193,217,20,31],[-169,253,11,3]],[-.38,-.25,.88]);
    lock("#793c31",[[38,65,108,6],[10,61,131,30],[-41,82,139,39],[-99,128,122,42],
      [-156,171,88,36],[-175,206,68,27],[-162,235,61,16],[-139,245,63,1]],[-.38,-.22,.9]);
    lock("#6c332a",[[38,65,113,3],[13,83,138,21],[-15,119,154,21],[-49,149,148,13],[-84,168,133,1]]);
    lock("#70362d",[[33,59,91,7],[74,49,75,32],[128,82,55,44],[156,142,46,44],
      [192,183,9,42],[205,218,-26,39],[199,262,-51,24],[182,292,-64,2]],[.63,-.23,.74]);
    lock("#773b32",[[37,63,109,4],[69,81,125,34],[108,123,111,42],
      [148,167,86,37],[186,192,43,30],[202,222,9,22],[196,262,-22,1]],[.53,-.16,.82]);
    lock("#71372f",[[39,64,112,3],[59,99,142,21],[88,141,133,24],
      [117,176,107,21],[148,196,83,1]],[.43,0,.9]);
    map=(x,y,z)=>[120+x*.76+z*.65,119+y,156-x*.65+z*.76];
    for(const s of [-1,1]){
      const h=s===1?47:36;
      sweep(gold,[[0,0,0],[s*11,13,11],[s*16,h,10]],2.4,[0,0,1],"gold");
      bead("#ae2227",s*17,h,12,18.5,18,17,"lacquer",24);
      lockLeaf(s);
    }
    function lockLeaf(s){
      const end=s===1?-9:-29;
      sweep("#a5a361",[[0,0,1,2,2],[s*14,end*.48,3,11,5],[s*30,end*.8,4,12,6],
        [s*46,end,2,.5,.5]],1,[0,0,1],"matte",1,18);
      sweep("#b7af71",[[0,0,3,.5],[s*15,end*.48,8,1.2],[s*30,end*.8,10,.8],[s*44,end,3,.1]]);
    }
    bead("#b3a967",0,0,6,5,6,4);
    map=null;


    part="outfit";region="torso";
    // The blouse, collar and belt are independent profiles around the spine.
    lathe("#ffe0bd",[[369,27,28,1],[377,47,41,3],[392,76,55,6],[420,78,66,13],
      [451,68,70,17],[481,65,66,19],[506,61,58,20]],null,"matte",48);
    for(const s of [-1,1]){
      for(const x of [10,19]){
        sweep("#f3cca6",[[s*x,397,59],[s*x,419,79-x*.16],[s*x,451,87-x*.14],[s*x,481,85-x*.14]],1.45);
      }
      sweep(teal,[[s*42,497,68,13,3],[s*44,464,74,13,3],[s*52,421,67,13,4],
        [s*58,391,43,13,4],[s*60,380,8,13,4],[s*59,393,-33,13,4],
        [s*53,429,-46,13,4],[s*41,489,-39,13,4]],1,(c,t)=>[s*.37,-sin(t*PI),cos(t*PI)],"matte",.28,20);
    }
    for(const [y,z] of [[419,79],[441,86],[464,86]])bead(cream,0,y,z,5.7,5.7,4,"satin");
    lathe("#ffebcf",[[368,29,30,0],[369,35,37,1],[376,50,49,2],[389,63,59,4],
      [396,60,58,4],[397,50,49,4]],(a,y,rx,rz,z,t)=>{
        const notch=pow(abs(cos(a)),22);
        return [rx*sin(a),y+(8-18*notch)*t,z+rz*cos(a)+10*t];
      },"matte",64);
    for(const s of [-1,1]){
      const ribbon=line=>sweep(red,line.map(([x,...v])=>[x*s,...v]),3.3,[0,0,1],"satin");
      ribbon([[0,392,83],[18,393,85],[33,403,85],[32,414,86],[22,415,88],[10,403,87],[0,392,85]]);
      ribbon([[1,394,81],[9,413,87],[16,445,91]]);
      bead(red,16*s,445,91,3.3);
    }
    bead("#99262a",0,392,87,7,8,6,"satin");
    for(const s of [-1,1]){
      region="arm";
      // Oblique cuff plane is perpendicular to the forearm. Gathered folds
      // disappear towards the shoulder and deepen at the wrist.
      map=(x,y,z)=>[s*x,y,z];
      lathe("#ffe2bf",[[393,4,7,0],[401,24,26,0],[427,36,38,1],[468,39,41,2],
        [508,46,49,6],[540,51,54,10],[563,47,50,12],[577,34,36,14]],
        (a,y,rx,rz,z)=>{
          const fold=(.018+.073*ramp(500,580,y))*(cos(9*a+.01*y)-.28*cos(18*a+.02*y));
          const u=rx*sin(a)*(1+fold);
          return [73+.49*(y-416)+u,y-.48*u*ramp(421,573,y),z+rz*cos(a)*(1+fold),.96+fold];
        },"matte",64);
      map=(x,y,z)=>[s*(155+.48*y+.88*x),578+.88*y-.48*x,15+z];
      lathe(cream,[[-13,27,26],[-12,35,37],[-8,36,38],[12,36,38],[16,34,36],[16,25,24],[13,24,23]],null,"matte",40);
      bead("#ffdfb5",29,2,22,7,7,7,"satin");
      map=null;
    }
    region="torso";
    lathe("#1e403e",[[470,63,61,18],[471,70,71,18],[475,72,73,18],[509,73,73,18],
      [514,71,72,18],[515,64,66,18]],null,"matte",52);
    for(const s of [-1,1])bead(gold,s*39,492,83,11.5,11.5,10,"gold",22);

    region="skirt";
    // Pleat valleys are recessed at their seams. The contrast piping follows
    // the same section function as the wool, including the rolled lower edge.
    function pleat(a,y,r,d,z){
      const f=ramp(510,751,y),valley=pow(.5-.5*cos(12*a),13);
      const inset=(.065+.052*f)*valley;
      return [sin(a)*r*(1-inset), y-3*f*valley, z+d*cos(a)*(1-inset),1-.56*valley];
    }
    const sections=[[503,65,68,18],[520,80,79,17],[570,108,101,14],[641,140,122,11],
      [715,166,141,9],[747,175,148,8],[750,174,147,8],[750,169,142,8],[743,165,138,8]];
    lathe(teal,sections,pleat,"matte",192,5);
    lathe("#ffe8c8",[[720,167,142,9],[721,170,145,9],[725,171,146,9],[728,170,145,9],[728,168,143,9]],
      pleat,"matte",192,2);

    // Strap wraps over the right shoulder, then returns to the far gusset.
    region="strap";
    const leather="#ad5932",edge="#824127";
    const strap=[ [54,590,135],[39,568,120],[21,541,108],[-3,503,98],[-29,456,90],[-53,413,72],
      [-59,386,47],[-60,373,8],[-60,387,-33],[-49,420,-56],[-11,479,-59],
      [37,539,-73],[85,574,-66],[117,589,-35],[132,598,17],[141,593,67] ];
    sweep(leather,strap.map(v=>[...v,10,2.6]),1,(c,t)=>[.06+ramp(.77,.99,t),-sin(min(1,t*1.32)*PI),cos(min(1,t*1.32)*PI)],"satin",.3,16);
    region="bag";
    // Local X is tangent to the flared skirt. The flap and its stitches stay
    // together even when the waist or the character's height changes.
    map=(x,y,z)=>[101+.81*x+.586*z+.15*y,622+y-.23*z,101-.586*x+.81*z+.25*y];
    function pouch(color,rows){
      lathe(color,rows,(a,y,r,d,z)=>[r*soft(sin(a),.51),y,z+d*soft(cos(a),.51)],"satin",40);
    }
    pouch("#93502e",[[-53,43,12,0],[-48,59,22,0],[-27,62,26,0],[20,62,26,0],
      [43,54,23,0],[53,35,17,0],[55,1,1,0]]);
    pouch(leather,[[-52,44,5,6],[-50,57,11,12],[-34,60,11,22],[-10,58,7,27],
      [3,46,6,29],[9,26,5,30],[10,1,1,30]]);
    for(const [r,start,end,z] of [[53,-31,3,35],[51,-10,43,26]]){
      const seam=[[-r,start,z-4],[-r+5,end-12,z-1],[-29,end-2,z], [0,end,z],[29,end-2,z],[r-5,end-12,z-1],[r,start,z-4]];
      if(!low)for(let i=0;i<26;i++)sweep("#ffc17b",[curve(seam,i/26),curve(seam,(i+.62)/26)],.68,[0,0,1],"matte",1,6,1);
    }
    bead(gold,0,4,38,12,12,8,"gold",22);
    for(const s of [-1,1]){
      bead(gold,s*58,-34,3,7,11,9,"gold");
      sweep(gold,[[s*49,-40,5],[s*53,-33,18],[s*63,-30,19],[s*68,-35,6]],2.6,[0,1,0],"gold");
    }
    map=null;

    part="shoes";region="shoe";
    for(const s of [-1,1]){
      map=(x,y,z)=>[s*(91+x*1.045),y,z*1.06];
      const rib=(a,y,r,d,z)=>{
        const knit=1-.017*cos(28*a)*(1-ramp(918,953,y));
        return [r*knit*sin(a)-2,y,z+d*knit*cos(a),.97-.04*cos(28*a)];
      };
      lathe("#ffe2c7",[[882,44,49,-14],[928,42,47,-12],[953,43,51,-6],[973,42,58,2],
        [991,46,69,9],[1006,39,60,9]],rib,"matte",112);
      lathe(cream,[[872,39,43,-14],[872,45,50,-14],[876,48,53,-14],[897,47,52,-14],
        [902,45,50,-14],[903,40,44,-14]],rib,"matte",112);
      const last=(a,y,r,d,z)=>[r*soft(sin(a),.84)*(1+.06*cos(a)),y,z+d*soft(cos(a),.84)];
      lathe("#641e20",[[999,47,76,12],[1005,54,85,12],[1011,55,87,12],
        [1023,53,84,12],[1026,50,81,12],[1026,1,1,12]],(a,y,r,d,z)=>{
          const v=last(a,y,r,d,z);
          v[1]-=8*ramp(1009,1025,y)*ramp(25,-29,v[2]);return v;
        },"satin",48);
      lathe("#5b1e1d",[[1012,45,26,-44],[1023,44,26,-44],[1026,40,24,-44],[1026,1,1,-44]],last,"satin");
      lathe(red,[[949,39,52,-5],[945,45,58,-5],[949,49,61,-5],[958,51,75,10],
        [978,55,86,12],[997,55,86,12],[1007,54,86,12],[1011,46,80,12]],(a,y,r,d,z,t)=>{
          const v=last(a,y,r,d,z);
          v[1]+=(11+9*cos(a)-3*cos(2*a))*(1-ramp(.33,.8,t));return v;
        },"lacquer",56,5);
      // A narrow rolled welt around the opening covers the edge of the sock.
      lathe("#93282a",[[946,43,56,-5],[944,45,58,-5],[945,47,60,-5],[948,48,61,-5]],
        (a,y,r,d,z)=>last(a,y+11+9*cos(a)-3*cos(2*a),r,d,z),"satin",56,2);
      const band=[[-51,968,5,10,4],[-46,953,16,10,4],[-29,942,30,10,4],[0,937,40,10,4],
        [29,942,30,10,4],[46,953,16,10,4],[51,968,5,10,4]];
      sweep(red,band,1,c=>[c[0]/48,-.8,.56],"lacquer",.33,16);
      bead(red,51,964,7,5,14,14,"lacquer");
      bead(gold,56,964,7,5,9,9,"gold");
    }
    templates.set(low,[...groups.values()]);
    return templates.get(low);
  }


  // Fit each layer in rest space. Never classify a skirt vertex as an arm
  // just because its radius crosses the body's shoulder-to-wrist seam.
  function tailor(x,y,z,region,p,v){
    const s=sign(x),fat=p.build-1;
    if(region==="wig"){
      shape(x,min(y,345),z,p,v);
      if(y>345)v.y-=unit*(y-345)*p.headSize;
      return v;
    }
    if(region==="arm"){
      const center=73+.49*(y-416)+.10*max(0,y-509);
      shape(s*center,y,12*ramp(455,570,y),p,v);
      const mass=1+.62*fat+.7*(p.handSize-1)*ramp(545,580,y);
      v.x+=unit*(x-s*center)*mass;
      v.z+=unit*(z-12*ramp(455,570,y))*mass;
      return v;
    }
    if(region==="shoe"){
      shape(s*88,949,-12,p,v);
      const size=p.footSize+.16*fat;
      v.x+=unit*(x-s*88)*size;
      v.y=vertical(y,p);
      v.z+=unit*(z+12)*size;
      if(y<934){
        const t=1-ramp(875,934,y);
        const ankle=1+.4*fat+.27*(p.thigh-1);
        v.x+=unit*t*((x-s*88)*(ankle-size)-s*5);
        v.z+=unit*t*(z+12)*(ankle-size);
      }
      return v;
    }
    const belt=ramp(427,490,y),flare=ramp(514,680,y);
    const width=1+.56*fat+.54*(p.shoulders-1)*(1-belt)+
      .63*(p.waist-1)*belt*(1-flare)+flare*(.43*(p.hips-1)+.26*(p.thigh-1));
    const depth=1+.57*fat+.42*(p.waist-1)*belt*(1-flare)+
      .36*(p.chest-1)*ramp(382,450,y)*(1-belt)*ramp(0,50,z)+
      .27*flare*(p.hips-1)+.27*(p.seat-1)*flare*ramp(0,65,-z);
    return v.set(unit*x*width,vertical(y,p),unit*z*depth);
  }
  function weights(region,x,y){
    if(region==="face"||region==="eye"||region==="wig")return [4,4,0];
    const i=x>0?5:11;
    if(region==="arm")return y<470?[2,i,ramp(388,418,y)]:[i,i+1,ramp(479,550,y)];
    if(region==="shoe")return [i+4,i+5,ramp(898,967,y)];
    if(y<516)return [2,1,ramp(440,514,y)];
    return [1,0,ramp(517,573,y)];
  }

  Guest.createWardrobe=(body,points,low,updateNormals)=>{
    const original=body.geometry.index, layers=[],sample=new THREE.Vector3();
    const masks=new Map([[0,original]]);
    const finishes={hair:.61,matte:.83,gold:.29,satin:.45,eye:.39,light:.65,blush:.95,nose:.85,lacquer:.24};

    let p;
    for(const {key,part,finish,xyz,rgb,ids,regions} of patterns(low)){
      const g=new THREE.PlaneGeometry(), Attr=g.attributes.position.constructor;
      g.deleteAttribute("uv").deleteAttribute("normal");
      g.setAttribute("position",new Attr(xyz,3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute("color",new Attr(rgb,3));
      g.setIndex(ids);
      const m=new THREE.MeshStandardMaterial({vertexColors:true,side:2,roughness:finishes[finish],
        metalness:finish==="gold" ? .30 : 0});
      if(finish==="light")m.emissive.set("#b5a08c");
      const mesh=new THREE.Mesh(g,m);
      mesh.name=key;mesh.castShadow=true;mesh.frustumCulled=false;
      body.add(mesh);
      const rest=new Float32Array(xyz.length),skin=new Float32Array(xyz.length);
      const eyes=[],skirt=[];
      for(let j=0;j<xyz.length;j+=3){
        const region=regions[j/3];
        skin.set(weights(region,xyz[j],xyz[j+1]),j);
        if(region==="eye")eyes.push(j);
        if(region==="skirt"||region==="bag"||region==="strap")skirt.push(j);
      }
      layers.push({mesh,part,finish,xyz,regions,skin,rest,eyes,skirt});
    }

    // Keep the underlying editable mesh intact. Only skip triangles fully
    // inside fabric, so elbows and feet cannot poke through when bent.
    function mask(){
      const key=Number(p.outfit)+2*Number(p.shoes);
      if(masks.has(key)){body.geometry.setIndex(masks.get(key));return;}
      const keep=[],index=original.array;
      for(let i=0;i<index.length;i+=3){
        let covered=true;
        for(let k=i;k<i+3;k++){
          const j=index[k]*3, x=abs(points[j]),y=points[j+1];
          const arm=y<671 && x>88+max(0,y-497)*.36;
          if(!(p.shoes&&y>883) && !(p.outfit&&y>378&&y<(arm?572:713))){
            covered=false;break;
          }
        }
        if(!covered)keep.push(index[i],index[i+1],index[i+2]);
      }
      body.geometry.setIndex(keep);
      masks.set(key,body.geometry.index);
    }
    function facePoint(x,y,z){
      return shape(x,y,Guest.faceDepth(x,y)+z+(low?1.65:0),p,sample);
    }
    function fit(next){
      if(!p || next.outfit!==p.outfit || next.shoes!==p.shoes){
        p=next;mask();
      }
      p=next;
      for(const l of layers){
        const {mesh,part,xyz,regions,rest,finish}=l;
        mesh.visible=p[part];
        if(!mesh.visible)continue;
        if(finish==="nose"||finish==="blush"){
          const nose=finish==="nose";
          mesh.material.color.set(p.skinColor).lerp(new THREE.Color(nose?"#ff9871":"#ffffff"),nose ? .24 : .7);
        }
        for(let i=0;i<xyz.length;i+=3){
          const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
          const v=part==="features"?facePoint(x,y,z):tailor(x,y,z,regions[i/3],p,sample);
          v.toArray(rest,i);
        }
        const g=mesh.geometry;
        g.attributes.position.array.set(rest);
        updateNormals(g);
        l.normals??=new Float32Array(rest.length);
        l.normals.set(g.attributes.normal.array);
      }
    }

    function pose(matrices,motion,gait,swing){
      const blink=motion.blink, glance=motion.glance;
      for(const {mesh,xyz,skin,rest,normals,eyes,skirt,finish} of layers){
        if(!mesh.visible)continue;
        const {position,normal}=mesh.geometry.attributes, out=position.array,n=normal.array;
        for(const i of eyes){
          const x=xyz[i]+glance*3.4;
          const y=226+(xyz[i+1]-226)*(1-.92*blink);
          const z=xyz[i+2]*(1-.6*blink)-(finish==="light"?blink*5:0);
          facePoint(x,y,z).toArray(rest,i);
        }
        if(!matrices){
          out.set(rest);n.set(normals);
        }else{
          for(let i=0;i<rest.length;i+=3){
            const a=matrices[skin[i]].elements,b=matrices[skin[i+1]].elements,t=skin[i+2];
            const x=rest[i],y=rest[i+1],z=rest[i+2];
            for(let k=0;k<3;k++){
              const u=mix(a[k],b[k],t),v=mix(a[k+4],b[k+4],t),w=mix(a[k+8],b[k+8],t);
              out[i+k]=x*u+y*v+z*w+mix(a[12+k],b[12+k],t);
              n[i+k]=normals[i]*u+normals[i+1]*v+normals[i+2]*w;
            }
          }
          // Ease the hem out around the leading thigh without splitting the
          // continuous skirt at the centre. The bag follows its front panel.
          if(gait>0)for(const i of skirt){
            const f=ramp(542,750,xyz[i+1]);
            out[i+2]+=unit*f*(xyz[i+2]*.32*gait+xyz[i]*.22*swing+23*gait);
          }
        }
        position.needsUpdate=normal.needsUpdate=true;
      }
    }
    function dispose(){
      for(const {mesh} of layers){
        mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();
      }
    }
    return {fit,pose,dispose};
  };
})();
