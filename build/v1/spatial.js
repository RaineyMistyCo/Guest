/* Relations are evaluated in the carrier's axes. They produce ordinary parts,
   so transforming or instancing the result requires no scene-side constraints. */
(() => {
  "use strict";
  const G=GuestLang,{bounds,transform,shift,multiply,rotation}=G;
  const spatial=new Set(["粘合","对齐","取点","跨接","连板","围合","合脊","平铺","自动排列"]);
  const EPS=1e-7;
  const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const basis=(x,y,z,o)=>x.flatMap((v,i)=>[v,y[i],z[i],o[i]]);
  const pos=(m,x,y,z)=>[0,4,8].map(i=>m[i]*x+m[i+1]*y+m[i+2]*z+m[i+3]);
  const axis=(m,i)=>[m[i],m[i+4],m[i+8]];
  const offset=(parts,delta)=>transform(parts,shift(...delta));
  const anchor=(box,dir)=>dir.map((v,i)=>box.center[i]+v*box.size[i]/2);
  const core=parts=>parts.filter(p=>!p.attached&&!p.fixture);
  const fixtures=parts=>parts.filter(p=>p.name==="窗"||p.name==="门");
  const defaultBoard=()=>({name:"木板",dims:[2,.1,.5],values:[2,.1,.5,1],m:shift(),weight:1,hue:1});
  function piece(stock,dims,m){
    return {...stock,dims,m,values:[...dims,stock.hue]};
  }
  function local(parts){
    const body=core(parts);
    // Restore a filled wall's axes even when it has been placed sideways.
    // Undo only the board grain angle, retaining the enclosing transform.
    const infill=body.every(p=>p.frame||p.infill)&&body.find(p=>p.infill);
    const ref=body.length===1?body[0]:infill;
    if(!ref)return {parts,back:shift()};
    return coordinates(parts,infill?multiply(ref.m,rotation(-ref.infill.angle,2)):ref.m);
  }
  function coordinates(parts,m){
    const o=pos(m,0,0,0);
    const axes=[0,1,2].map(i=>unit(axis(m,i)));
    const toLocal=axes.flatMap(v=>[...v,-dot(v,o)]);
    return {parts:transform(parts,toLocal),back:basis(...axes,o)};
  }
  function point(parts,dir){
    const {parts:ps,back}=local(parts);
    return pos(back,...anchor(bounds(core(ps)),dir));
  }
  // The centres of the two end faces must coincide with the two anchors.
  function span(start,end,stock,fail){
    const delta=add(end,start,-1),length=Math.hypot(...delta);
    if(length<.01)fail("两个端点太近，无法确定板长");
    const x=unit(delta);
    const z=unit(cross(x,Math.abs(x[1])>.999?[0,0,1]:[0,1,0]));
    const y=cross(z,x);
    const center=add(start,delta,.5);
    return piece(stock,[length,stock.dims[1],stock.dims[2]],basis(x,y,z,add(center,y,-stock.dims[1]/2)));
  }
  function turn(from,to){
    if(dot(from,to)>1-EPS)return shift();
    if(dot(from,to)<-1+EPS)return rotation(180,from[1]?0:1);
    const normal=cross(from,to),i=normal.findIndex(v=>v!==0);
    return rotation(normal[i]*90,i);
  }
  function merge(ranges){
    const out=[];
    for(const [l,r] of ranges.sort((a,b)=>a[0]-b[0])){
      if(out.length&&out.at(-1)[1]>=l-EPS)out.at(-1)[1]=Math.max(out.at(-1)[1],r);
      else out.push([l,r]);
    }
    return out;
  }
  // Intersect horizontal slices of the existing cut profiles across the
  // whole fixture height. This respects gables, mullions and prior openings.
  function usable(inserts,bottom,top,charge){
    const polys=inserts.flatMap(p=>p.profile.map(poly=>poly.map(([x,y])=>pos(p.m,x,y,0))));
    const marks=[bottom,top];
    for(const poly of polys)for(const [,y] of poly)if(y>bottom&&y<top)marks.push(y);
    marks.sort((a,b)=>a-b);
    let spans=[[-Infinity,Infinity]];
    for(let i=1;i<marks.length&&spans.length;i++){
      const a=marks[i-1],b=marks[i];
      if(b-a<EPS)continue;
      charge(polys.length*2);
      for(const y of [a,b]){
        const rows=[];
        for(const poly of polys){
          let l=Infinity,r=-Infinity;
          poly.forEach(([x,v],j)=>{
            const [u,w]=poly[(j+1)%poly.length];
            if((v>(a+b)/2)===(w>(a+b)/2))return;
            const p=x+(y-v)*(u-x)/(w-v);
            l=Math.min(l,p);r=Math.max(r,p);
          });
          if(r-l>EPS)rows.push([l,r]);
        }
        const next=[];
        for(const [l,r] of merge(rows))for(const [u,v] of spans){
          if(Math.min(r,v)-Math.max(l,u)>EPS)next.push([Math.max(l,u),Math.min(r,v)]);
        }
        spans=next;
      }
    }
    return spans;
  }
  function spread(ranges,width,n,fail){
    const fit=ranges.map(([l,r])=>({l,r,count:0}));
    for(let i=0;i<n;i++){
      // Place the next copy in the bay with the most remaining room per item.
      const best=fit.filter(b=>b.r-b.l+EPS>=(b.count+1)*width)
        .sort((a,b)=>(b.r-b.l)/(b.count+1)-(a.r-a.l)/(a.count+1))[0];
      if(!best)fail("这一排放不下，请减少数量、降低高度或加宽基准面");
      best.count++;
    }
    return fit.flatMap(({l,r,count})=>{
      const gap=Math.max(0,(r-l-width*count)/(count+1));
      return Array.from({length:count},(_,i)=>l+gap+width/2+i*(width+gap));
    });
  }
  function install(parts,item,n,height,align,fail,charge){
    const frame=parts.filter(p=>p.frame),inserts=parts.filter(p=>p.infill);
    const cut=frame.length&&inserts.length&&fixtures(item).length;
    const base=bounds(frame.length?frame:core(parts)),obj=bounds(fixtures(item).length?fixtures(item):item);
    const floor=cut?bounds(inserts).min[1]:base.min[1];
    const bottom=height===undefined?anchor(base,align)[1]-anchor(obj,align)[1]+obj.min[1]:
      height===0?floor:base.min[1]+height;
    const y=Math.max(floor,bottom),top=y+obj.size[1];
    if(height<0||top>base.max[1]+EPS)fail("超出基准面高度，请降低离地高度或缩小物件");
    let zones;
    if(cut){
      if(frame.some(p=>Math.abs(p.m[11]-base.center[2])>.001))
        fail("请先在单面墙上安装门窗，再旋转或围合");
      zones=usable(inserts,y,top,charge);
    }else{
      zones=[[base.min[0],base.max[0]]];
      for(const occupied of parts.filter(p=>p.attached||p.fixture)){
        const b=bounds([occupied]);
        if(b.max[1]<=y+EPS||b.min[1]>=top-EPS)continue;
        zones=zones.flatMap(([l,r])=>[[l,Math.min(r,b.min[0])],[Math.max(l,b.max[0]),r]]).filter(([l,r])=>l<r);
      }
    }
    const width=obj.size[0];
    let xs=spread(zones,width,n,fail);
    if(align?.[0]&&n===1){
      const valid=zones.filter(([l,r])=>r-l>=width-EPS);
      xs=[align[0]<0?valid[0][0]+width/2:valid.at(-1)[1]-width/2];
    }
    const z=cut?base.center[2]-obj.center[2]:base.max[2]-obj.min[2];
    if(n*item.length>1800)fail("排列的物件太多");
    const capacity=zones.reduce((sum,[l,r])=>sum+Math.floor((r-l+EPS)/width),0);
    const placed=xs.flatMap(x=>offset(item,[x-obj.center[0],y-obj.min[1],z])).map(p=>({...p,capacity}));
    if(!cut)return parts.concat(placed.map(p=>({...p,attached:true})));
    const first=inserts[0],spec=first.infill;
    if(spec.count!==1||parts.some(p=>!p.frame&&!p.fixture&&!p.infill))
      fail("请在单个填充面上安装门窗，然后再组合其他零件");
    const stock=piece({name:first.name,hue:first.hue,weight:1},spec.stock,shift());
    return G.infill(frame,[stock],spec.angle,0,parts.filter(p=>p.fixture).concat(placed),fail,charge);
  }
  function glue(parts,item,face,align,contact,fail,charge){
    const k=face.findIndex(Boolean);
    if(k===2&&face[2]>0&&parts.some(p=>p.infill)&&fixtures(item).length&&!contact)
      return install(parts,item,1,undefined,align,fail,charge);
    const a=bounds(core(parts));
    let child=item;
    if(contact){
      const internal=local(item);
      child=transform(internal.parts,turn(contact,face.map(v=>-v)));
    }
    const b=bounds(core(child));
    const delta=align.map((s,i)=>i===k?a.center[i]-b.center[i]+face[i]*(a.size[i]+b.size[i])/2:
      a.center[i]-b.center[i]+s*(a.size[i]-b.size[i])/2);
    return parts.concat(offset(child,delta).map(p=>({...p,attached:true})));
  }
  function perimeter(floor,walls,fail){
    const base=bounds(core(floor)),out=floor.slice();
    walls.forEach((wall,i)=>{
      const rotated=transform(wall,rotation(i*90));
      const frame=rotated.filter(p=>p.frame);
      const box=bounds(frame.length?frame:core(rotated));
      const axis=i%2?0:2;
      if(!box.size[1])fail("围合需要四个有高度的侧面");
      const delta=add(base.center,box.center,-1);
      delta[1]=base.min[1]-box.min[1];
      delta[axis]+=(i<2?1:-1)*base.size[axis]/2;
      out.push(...offset(rotated,delta).map(p=>({...p,edge:i})));
    });
    return out;
  }
  // Four upright supports must occupy the four distinct corners of a
  // rectangle on the slab. Insets are allowed. Gaps are never bridged.
  function footprint(floor,posts,fail){
    const slab=bounds([floor]),boxes=posts.map(p=>bounds([p]));
    const [x,z]=[0,2].map(i=>boxes.map(b=>b.center[i]).sort((a,b)=>a-b));
    const close=(a,b)=>Math.abs(a-b)<EPS;
    for(const u of [x[0],x[3]])for(const v of [z[0],z[3]]){
      if(boxes.filter(b=>close(b.center[0],u)&&close(b.center[2],v)).length!==1)
        fail("四根柱子没有围成闭合的矩形，请对齐柱脚");
    }
    const [w,h,d]=boxes[0].size;
    if(x[3]-x[0]<=w||z[3]-z[0]<=d||h<=Math.max(w,d))fail("柱间没有可填充的空间");
    boxes.forEach((b,i)=>{
      if(!close(b.min[1],slab.max[1])||[0,2].some(k=>b.min[k]<slab.min[k]-EPS||b.max[k]>slab.max[k]+EPS))
        fail("柱脚没有落在地板上，无法闭合");
      if(!close(Math.abs(unit(axis(posts[i].m,1))[1]),1)||b.size.some((s,k)=>!close(s,boxes[0].size[k])))
        fail("请使用等高、同截面的直立柱子");
    });
    return {x,z,w,d,top:boxes[0].max[1],slab};
  }
  // Slice the real slab and the undersides of both slopes at each pair
  // of posts. The thin sections are only cutting guides, never scene parts.
  function bays(parts,fail,edit){
    const floor=parts.find(p=>p.slab);
    const local=coordinates(parts,floor.m);
    const ps=local.parts,posts=ps.filter(p=>p.upright),roof=ps.filter(p=>p.slope);
    if(posts.length!==4||roof.length!==2||ps.filter(p=>p.slab).length!==1)
      fail("请逐个填充独立的屋架");
    const {x,z,w,d,top,slab}=footprint(ps.find(p=>p.slab),posts,fail);
    const result=ps.filter(p=>p.bay===undefined);
    const section=(width,height,at,y)=>piece(defaultBoard(),[width,height,.1],shift(at,y,0));
    for(let i=0;i<4;i++){
      const side=i%2,sign=i<2?1:-1;
      const fixed=(side?x:z)[sign===1?3:0];
      const ends=side?z:x;
      const origin=side?shift(fixed,0,0):shift(0,0,fixed);
      const outward=multiply(origin,rotation(90*i));
      const inward=multiply(rotation(-90*i),shift(-origin[3],0,-origin[11]));
      const frame=[section(slab.size[side?2:0],slab.size[1],0,0)];
      for(const end of [ends[0],ends[3]])
        frame.push(section(side?d:w,top-slab.max[1],end*sign*(side?-1:1),slab.max[1]));
      if(side){
        const slope=roof.find(p=>p.slope===(i===1?2:1));
        const m=slope.m;
        const y=m[7]+(fixed-m[3])*m[4]/m[0];
        if(y>top+EPS||y<=slab.max[1])fail("坡板与柱顶没有闭合");
        frame.push(section(slab.size[2],.1,0,y));
      }else{
        for(const p of transform(roof,inward)){
          p.m[11]=0;
          frame.push(piece(defaultBoard(),[p.dims[0],p.dims[1],.1],p.m));
        }
      }
      const old=transform(ps.filter(p=>p.bay===i),inward);
      const filled=edit(frame,old,i);
      for(const p of transform(filled.filter(p=>!p.frame),outward))result.push({...p,bay:i});
      if(result.length>1800)fail("填充的零件太多，请加宽木板");
    }
    return transform(result,local.back);
  }
  function fillStructure(parts,stock,angle,region,fixtures,fail,charge){
    if(!parts.some(p=>p.slab))return G.infill(parts,stock,angle,region,fixtures,fail,charge);
    if(fixtures.length)fail("请先填充屋架，再粘合门窗");
    if(region)fail("屋架会同时填充四周，请选择全部区域");
    const frame=parts.map(p=>p.slab||p.upright||p.slope?{...p,frame:true}:p);
    return bays(frame,fail,(guides,old)=>G.infill(guides,stock,angle,0,old.filter(p=>p.fixture),fail,charge));
  }
  function ridge(parts,rise,overhang,stock,fail){
    if(rise<=0||overhang<0)fail("升高需大于零，出檐不能为负");
    const supports=parts.filter(p=>(p.edge===1||p.edge===3)&&!p.fixture&&!p.attached);
    const body=supports.length?supports:core(parts);
    const box=bounds(body);
    let [left,,back]=box.min,[right,y,front]=box.max;
    const floor=body.find(p=>p.name==="木板"&&p.dims[1]<Math.min(p.dims[0],p.dims[2]));
    if(!supports.length&&body.length===5&&floor&&body.every(p=>!p.profile&&!p.bend&&["木板","柱"].includes(p.name))){
      const posts=body.filter(p=>p!==floor);
      const {x,w,top,slab}=footprint(floor,posts,fail);
      left=x[0]+w/2;right=x[3]-w/2;y=top;
      back=slab.min[2];front=slab.max[2];
      overhang+=Math.max(left-slab.min[0],slab.max[0]-right);
      parts=parts.map(p=>p===floor?{...p,slab:true}:posts.includes(p)?{...p,upright:true}:p);
    }else if(supports.length){
      const l=bounds(supports.filter(p=>p.edge===3)),r=bounds(supports.filter(p=>p.edge===1));
      if(Math.abs(l.max[1]-r.max[1])>.001)fail("请先对齐两侧支撑的顶面");
      left=l.center[0];right=r.center[0];
      const floor=bounds(parts.filter(p=>p.edge===undefined&&!p.attached));
      back=floor.min[2];front=floor.max[2];
    }else if(body.length===2){
      const [l,r]=body.map(p=>bounds([p])).sort((a,b)=>a.center[0]-b.center[0]);
      if(Math.abs(l.max[1]-r.max[1])>.001)fail("请先对齐两侧支撑的顶面");
      left=l.center[0];right=r.center[0];
    }
    if(right-left<.01)fail("两侧支撑距离太近");
    const run=(right-left)/2,x=(left+right)/2,z=(front+back)/2;
    const top=[x,y+rise,z],bottom=y-rise*overhang/run;
    const depth=front-back+2*overhang;
    const board={...stock,dims:[1,stock.dims[1],depth]};
    const slopes=[span([left-overhang,bottom,z],top,board,fail),span(top,[right+overhang,bottom,z],board,fail)];
    const incline=Math.atan2(rise,run)*180/Math.PI;
    return parts.concat(slopes.map((p,i)=>({...p,slope:i+1,incline:i?-incline:incline,
      m:parts.some(q=>q.slab)?multiply(p.m,shift(0,p.dims[1]/2,0)):p.m})));
  }
  function pave(parts,stock,fail){
    let panels=parts.filter(p=>p.slope);
    if(!panels.length)panels=core(parts);
    if(!panels.length||panels.some(p=>p.bend||p.profile||!["木板","砖","玻璃","土"].includes(p.name)))
      fail("平铺需要平直的板面，请先选一块木板或一对坡板");
    const out=parts.slice(),[length,height,width]=stock.dims;
    const tile=stock.name==="瓦片";
    for(const p of panels){
      const [w,h,d]=p.dims;
      const nx=Math.ceil(w/length-EPS),nz=Math.ceil(d/width-EPS);
      if(out.length+nx*nz>1800)fail("铺设数量太多，请换较大的材料");
      const dx=w/nx,dz=d/nz;
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
        const at=shift((i+.5)*dx-w/2,h,(j+.5)*dz-d/2);
        out.push({...piece(stock,[dx*(tile?1.06:1),height,dz],multiply(p.m,at)),attached:true});
      }
      if(tile&&p.slope===1){
        const n=Math.ceil(d/length);
        if(out.length+n>1800)fail("脊瓦太多，请换较长的瓦片");
        for(let i=0;i<n;i++){
          // Undo only the pitch of the left panel. Any later transforms of
          // the entire assembly also apply to the ridge tiles.
          const at=shift(w/2,h,(i+.5)*d/n-d/2);
          const cap=multiply(multiply(p.m,at),multiply(rotation(-p.incline,2),rotation(90)));
          out.push({...piece(stock,[d/n*1.06,height*1.5,width],cap),attached:true});
        }
      }
    }
    return out;
  }
  function relate(name,args,fail,charge){
    const obj=i=>{
      if(!Array.isArray(args[i])||!args[i].length)fail(name+" 的第 "+(i+1)+" 项需要物件");
      return args[i];
    };
    const num=(i,fallback)=>{
      const v=args[i]??fallback;
      if(!Number.isFinite(v))fail(name+" 的第 "+(i+1)+" 项需要数值");
      return v;
    };
    const dir=(i,fallback,face=false)=>{
      const v=G.anchors[args[i]===undefined?fallback:args[i]?.anchorName];
      if(!v||face&&dot(v,v)!==1)fail(name+" 的第 "+(i+1)+" 项需要"+(face?"一个面":"位置"));
      return v;
    };
    const material=(i,types=["木板"])=>{
      if(args[i]===undefined)return defaultBoard();
      const list=obj(i),p=list[0];
      if(list.length!==1||!types.includes(p.name)||p.bend||p.profile||p.m.some((v,i)=>v!==shift()[i]))
        fail("请提供一块未变形、未摆放的"+types.join("、"));
      return p;
    };
    if(name==="连板"){
      if(!args[0]?.point||!args[1]?.point)fail("连板需要两个取点结果");
      return [span(args[0].point,args[1].point,material(2),fail)];
    }
    const base=obj(0);
    if(name==="取点")return {point:point(base,dir(1))};
    if(name==="跨接"){
      const other=obj(1);
      return base.concat(other,span(point(base,dir(3,"顶面")),point(other,dir(4,"顶面")),material(2),fail));
    }
    if(name==="围合")return perimeter(base,[1,2,3,4].map(obj),fail);
    if(name==="合脊"){
      const body=core(base),stock=material(3);
      const deck=body.length===5&&body.find(p=>p.name==="木板"&&p.dims[1]<Math.min(p.dims[0],p.dims[2]));
      if(!deck)return ridge(base,num(1),num(2,.5),stock,fail);
      const ref=coordinates(base,deck.m);
      // Leave room for the outside corners of the posts under the pitch.
      if(!args[3])stock.dims[1]=.2;
      return transform(ridge(ref.parts,num(1),num(2,.5),stock,fail),ref.back);
    }
    if(name==="平铺")return pave(base,material(1,["瓦片","砖","木板","玻璃"]),fail);
    const item=obj(1);
    if(name==="对齐"){
      const a=bounds(base),b=bounds(item),align=dir(2);
      const delta=add(anchor(a,align),anchor(b,align),-1).map((v,i)=>align[i]||!dot(align,align)?v:0);
      return base.concat(offset(item,delta));
    }
    if(base.some(p=>p.slab)&&fixtures(item).length&&(name==="自动排列"||name==="粘合")){
      const row=name==="自动排列";
      const face=row&&!args[4]?null:dir(row?4:2,"前面",true);
      const side=face?[face[2],face[0],-face[2],-face[0]].indexOf(1):-1;
      if(face&&side===-1)fail("门窗请选择前面、右端、后面或左端");
      if(!row&&args[4])fail("门窗会自动贴合墙面，请省略接触面");
      const n=row?num(2):1;
      if(!Number.isInteger(n)||n<1||n>256)fail("数量需要是 1 到 256 的整数");
      return bays(base,fail,(frame,old,i)=>{
        if(side!==-1&&side!==i)return old;
        if(!old.some(p=>p.infill))fail("请先填充屋架，再安装门窗");
        const wall=frame.map(p=>({...p,frame:true})).concat(old);
        return install(wall,item,n,row?num(3,0):undefined,row?null:dir(3,"居中"),fail,charge);
      });
    }
    const {parts,back}=local(base);
    if(name==="粘合")return transform(glue(parts,item,dir(2,"前面",true),dir(3,"居中"),
      args[4]&&dir(4,null,true),fail,charge),back);
    const count=num(2);
    if(!Number.isInteger(count)||count<1||count>256)fail("数量需要是 1 到 256 的整数");
    return transform(install(parts,item,count,num(3,0),null,fail,charge),back);
  }
  Object.assign(G,{spatial,relate,fillStructure});
})();
