(() => {
  "use strict";
  const {Guest,THREE}=window;
  const {designs,curve,smooth,lerp,tau}=Guest.closet;
  const {sin,cos,PI}=Math;
  const palette={A:["#723735","#8b4236","#a45437"],B:["#522239","#873349","#a4464c"],C:["#2a2036","#45334b","#62455b"]};
  const bell=(x,w)=>Math.exp(-((x/w)**2));
  // Elliptical locks with a shallow channel and a travelling highlight.
  // Each strand has its own taper, independent of the underlying scalp.
  function strand(g,color,path,cols=22){
    g.grid(color,cols,(path.length-1)*(g.world?4:5),(u,v)=>{
      const [x,y,z,w,h]=curve(path,v);
      const a=curve(path,Math.max(0,v-.002)),b=curve(path,Math.min(1,v+.002));
      const dx=b[0]-a[0],dy=b[1]-a[1],angle=tau*u;
      const channel=cos(5*angle+.86*sin(PI*v)+.5);
      const r=1+.039*channel, k=r*w*sin(angle)/(Math.hypot(dx,dy)||1);
      const glint=bell(y-107-14*sin(angle)-11*sin(x*.04),21);
      const light=(.84+.11*channel+.36*glint+.15*bell(y-263,30))*(.69+.38*sin(PI*v)**.42);
      return [x+k*dy,y-k*dx,z+h*r*cos(angle),light];
    },true);
  }
  designs.hair=(g,id)=>{
    g.region="hair";
    const A=id==="A",B=id==="B";
    const [base,shine]=palette[id];
    const cap=[
      [15,0,0,-14,-14],[26,-4,68,-83,65],[54,-7,119,-136,112],
      [107,-5,159,-172,149],[175,0,174,-184,163],
      [227,0,B?167:181,-190,145],[275,0,B?152:A?181:165,-188,103],
      [313,0,B?116:A?165:151,-170,57],[337,0,B?66:131,-144,20],
      [342,0,B?25:84,-119,-28],[320,0,0,-79,-79]
    ];
    g.grid(base,96,46,(u,v)=>{
      const angle=u*tau,edge=smooth(.84,A?1.62:1.72,Math.acos(cos(angle)));
      const end=.274+.726*edge+.032*(1-edge)*(1-cos(angle*4));
      const [y,x,r,b,f]=curve(cap,end*Math.min(1,v*1.07));
      const lip=smooth(.93,1,v)*(1-edge);
      const wave=smooth(20,154,y),loose=smooth(154,325,y);
      const phase=angle*14+(A?1.18*sin(y*.024):y*.012);
      const ridge=(cos(phase)-.32*cos(2*phase))*wave;
      const bump=ridge*(2.3+(B?1:4)*loose)-17*lip;
      const shade=.99+.135*ridge+.27*bell(y-118,34)-.23*loose;
      return [x+sin(angle)*(r+bump),y-13*lip+(A?9*ridge:B?-7:-23)*loose,
        lerp(b,f,.5+.5*cos(angle))+cos(angle)*(bump-11*lip),shade*(1-.42*smooth(.8,1,v))];
    },true);
    if(B){
      g.oval(base,0,307,-161,107,69,78);
      for(let i=0;i<8;i++){
        const a=i*tau/8;
        g.oval(i%2?base:shine,59*cos(a),309+32*sin(a),-191,48,35,47,a+.71);
      }
    }
    for(const s of [-1,1]){
      strand(g,base,[[111*s,116,50,0,0],[134*s,172,67,24,30],[137*s,211,62,16,24],[130*s,258,56,0,0]]);
      if(A){
        // Layers bend around the back and curl out at different heights.
        strand(g,shine,[[s*21,33,-36,0,0],[s*94,86,-109,39,44],[s*128,157,-114,46,53],
          [s*118,229,-127,47,61],[s*140,302,-99,47,54],[s*162,336,-68,27,34],[s*206,324,-31,0,0]]);
        strand(g,base,[[s*25,32,-46,0,0],[s*62,99,-148,39,38],[s*58,212,-168,49,39],
          [s*79,273,-158,49,40],[s*69,321,-137,43,51],[s*39,348,-124,29,35],[s*1,359,-98,0,0]]);
        strand(g,base,[[s*108,81,-27,0,0],[s*150,134,-40,38,64],[s*168,191,-53,43,64],
          [s*154,255,-45,47,70],[s*167,294,-43,36,49],[s*192,313,-29,17,28],[s*217,307,-16,0,0]]);
      }
    }
  };
  function pin(g,id){
    if(id==="C"){
      for(const y of [119,138])g.lock("#f3b969",[[99,y+11,151,0,0],[117,y,148,4,5],[135,y-10,135,4,5],[146,y-16,115,0,0]],12,4);
      return;
    }
    const x=id==="A"?130:145,y=id==="A"?147:166,z=id==="A"?145:125;
    const petal=id==="A"?"#fff1c7":"#ff9ba6";
    for(const s of [-1,1]){
      g.oval(id==="A"?"#70a48a":"#ebba64",x+8*s,y+26*s,z-6*s,8,21,6,-.47);
    }
    for(let i=0;i<5;i++){
      const a=i*tau/5-PI/2;
      g.oval(petal,x+11*cos(a),y+13*sin(a),z-6*cos(a),11,8,7,a);
    }
    g.oval("#ffaf39",x,y,z+7,8.5,8.5,7);
  }
  designs.fringe=(g,id,p)=>{
    const A=id==="A",B=id==="B";
    const [dark,base,shine]=palette[p.hair||id];
    g.region="fringe";
    if(A){
      strand(g,base,[[65,62,61,0,0],[27,52,104,39,44],[-35,75,133,46,42],
        [-80,120,130,41,44],[-121,163,105,34,46],[-147,179,74,16,22],[-157,193,56,0,0]],36);
      strand(g,shine,[[36,57,98,0,0],[5,89,146,23,31],[-29,126,162,23,25],
        [-67,149,153,16,16],[-101,151,126,0,0]]);
      strand(g,base,[[21,58,114,0,0],[35,92,151,22,28],[36,131,166,15,17],
        [18,160,170,7,10],[4,166,162,0,0]]);
      strand(g,base,[[26,43,65,0,0],[75,62,96,33,46],[108,102,114,40,44],
        [134,146,101,36,44],[151,183,68,22,31],[165,202,46,0,0]],32);
      strand(g,shine,[[40,54,102,0,0],[61,104,143,21,28],[83,139,145,18,20],[116,160,132,0,0]]);
      for(const s of [-1,1]){
        strand(g,base,[[s*103,112,90,0,0],[s*138,155,98,30,34],[s*157,200,82,33,46],
          [s*147,246,85,30,39],[s*148,279,92,24,33],[s*167,308,92,14,20],[s*193,316,87,0,0]]);
        g.region="tips";
        strand(g,shine,[[s*118,142,116,0,0],[s*142,190,125,11,13],[s*135,229,125,11,12],
          [s*125,261,114,8,11],[s*135,283,106,0,0]],16);
        g.region="fringe";
      }
    }else if(B){
      strand(g,base,[[56,56,74,0,0],[8,57,111,37,45],[-55,102,136,39,46],
        [-111,143,117,33,40],[-157,164,64,27,38],[-166,167,8,0,0]],32);
      strand(g,shine,[[60,63,88,0,0],[13,104,147,21,26],[-44,140,157,16,24],[-96,146,126,0,0]]);
      strand(g,base,[[24,45,61,0,0],[79,72,110,38,42],[113,134,121,32,35],
        [149,167,80,22,33],[165,167,18,0,0]]);
      for(const s of [-1,1]){
        strand(g,dark,[[s*103,99,92,0,0],[s*142,163,67,29,38],[s*150,219,31,29,42],
          [s*136,257,-20,31,42],[s*111,295,-76,28,44],[s*61,315,-142,0,0]]);
        g.region="tips";
        strand(g,base,[[s*116,141,98,0,0],[s*139,177,99,14,21],[s*134,224,92,10,13],
          [s*126,262,93,7,11],[s*140,287,80,0,0]],18);
        g.region="fringe";
      }
    }else{
      strand(g,base,[[73,73,54,0,0],[38,53,101,34,39],[-28,65,136,42,47],
        [-82,119,149,44,39],[-132,182,106,41,48],[-160,244,70,33,48],
        [-138,301,74,22,31],[-94,328,78,0,0]],34);
      strand(g,shine,[[62,55,107,0,0],[29,97,155,28,27],[-26,140,169,25,24],
        [-75,159,160,16,14],[-111,183,123,0,0]]);
      strand(g,base,[[53,48,76,0,0],[89,76,109,34,43],[120,122,105,32,37],
        [155,166,61,27,41],[162,201,4,24,31],[142,238,-42,0,0]]);
      strand(g,dark,[[118,115,62,0,0],[133,178,77,18,21],[128,233,76,0,0]]);
    }
    pin(g,id);
  };

  designs.earrings=(g,id)=>{
    g.region="earring";
    if(id!=="C")for(const s of [-1,1]){
      if(id==="B")for(let j=0;j<5;j++){
        const a=tau*j/5;
        g.oval("#ea9d82",s*153+8*cos(a),293+8*sin(a),20,7,6,5,a);
      }
      g.oval(id==="A"?"#fff4d9":"#ffcd78",s*153,293,23,id==="A"?10:6,id==="A"?10:6,7);
    }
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
    const A=id==="A",B=id==="B";
    const ink=A?"#38202b":B?"#411e2b":"#261c31";
    const rim=new THREE.Color(ink);
    const glow=new THREE.Color(A?"#ed9943":B?"#ffbc51":"#71c5c1");
    const hue=rim.clone();
    for(const s of [-1,1]){
      const eye=(u,v,d,l)=>{
        const [top,span]=Guest.fitModel.eyeContour(id,u);
        return face(s*(33+68*u),top+v*span,d,l);
      };
      g.region="eye";
      g.grid("#fff8ee",40,10,(u,v)=>eye(u,v,2.4,.99-.36*(1-v)**4));
      g.region="iris";
      // Sample the iris in lid coordinates so the gradient, pupil and
      // reflections stay inside the eye even at the extremes of a glance.
      const radius=A?.343:B?.318:.278;
      const [mid,height]=Guest.fitModel.eyeContour(id,.5);
      const disk=(color,x,y,w,h,d,cols=22,rows=8)=>{
        g.grid(color,cols,rows,(u,v)=>{
          const t=.5+x*s-w*cos(PI*u),r=h*sin(PI*u);
          const [top,span]=Guest.fitModel.eyeContour(id,t);
          const lo=Math.max(0,(mid+height*(y-r)-top)/span);
          const hi=Math.min(1,(mid+height*(y+r)-top)/span);
          return eye(t,lerp(lo,hi,v),d);
        });
      };
      disk(ink,0,.465,radius,.543,3.35,32);
      disk((u,v)=>hue.copy(rim).lerp(glow,.03+.94*v**2*sin(PI*u)**.72),
        0,.462,radius-.045,.477,3.95,32,14);
      disk("#241625",0,.406,radius*.55,.333,4.52);
      disk("#fffdfa",-.116,.294,.073,.104,5.18,16,5);
      disk("#fff2d6",.12,.65,.035,.054,5.16,12,4);
      if(!g.world)disk("#ffda8b",-.067,.84,.044,.028,5.1,12,4);
      g.region="lid";
      g.grid(ink,52,5,(u,v)=>{
        const t=1.126*u,k=Math.min(.86,t);
        const [top]=Guest.fitModel.eyeContour(id,k);
        const q=Math.max(0,(t-.86)/.266);
        const y=top+(A?22:16)*q-(A?25:22)*q*q;
        const width=(A?7.9:B?7.4:8.5)*sin(PI*u**1.34)**.71+3.5*smooth(.64,.84,u)*(1-smooth(.84,1,u));
        return face(s*(33+68*t),y+width*(v-.54),6.3+.38*sin(PI*v));
      });
      // Lower lash, warm waterline and a tapered outer corner.
      g.region="eye";
      g.grid("#9e4e47",24,3,(u,v)=>{
        const t=.32+.68*u;
        const [x,y]=eye(t,1,0);
        return face(x,y+(v-.45)*2.8*sin(PI*u)**.7,3);
      });
      g.grid(ink,14,3,(u,v)=>face(s*(94+11*u), (A?221:B?219:224)-10*u+v*5*(1-u),6.6));
    }
    g.nose=g.xyz.length;
  };

  designs.brows=(g,id)=>{
    const A=id==="A",B=id==="B",C=id==="C";
    const brow=A?"#82503a":B?"#7d392d":"#442826";
    for(const s of [-1,1]){
      g.region="brow";
      g.grid(brow,26,5,(u,v)=>{
        const x=s*(35+62*u), y=A?Guest.fitModel.woodlandBrow(u):(B?171:183)-sin(PI*u)*(C?6:13)-u*(C?9:2);
        return face(x,y+(v-.5)*(A?8:C?10:9)*sin(PI*u**.68)**.6,2.6+sin(PI*v),.86+.14*sin(PI*v));
      });
    }
    g.nose=g.xyz.length;
  };
  designs.nose=(g,id)=>{
    g.region="nose"; g.nose=0;
    const [w,h,d]=id==="A"?[8,6,5]:id==="B"?[7,8,6]:[10,6,6];
    g.grid("#ffffff",32,15,(u,v)=>{
      const a=u*tau,r=sin(v*PI*.5);
      return face(w*cos(a)*r,264+h*r*sin(a)-1.6*r*cos(a),d*(1-r*r)**1.55-.55);
    },true);
  };
  designs.expression=(g,id)=>{
    const A=id==="A", B=id==="B";
    g.region="mouth";
    const mouth=(u,v,d)=>{
      const arch=sin(PI*u),x=(u-.5)*(A?44:48);
      const y=292+(A?6.3:B?5:4)*arch-(A?1.4:B?1:6)*u;
      return face(x,y+v*arch**(A?.32:.55),d);
    };
    if(!A){
      g.grid(B?"#de785d":"#b86054",32,10,(u,v)=>mouth(u,lerp(-3+1.8*cos(4*PI*u),8,v),2.2+2*sin(PI*v)));
    }
    g.grid(A?"#973f40":"#8b3e34",32,4,(u,v)=>mouth(u,(v-.5)*(A?5.2:2.9),A?1.35:4.3));
  };
})();
