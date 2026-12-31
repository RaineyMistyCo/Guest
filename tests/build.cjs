"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const base=path.join(__dirname,"..");
const env={AbortController,console};
env.window=env;
vm.createContext(env);
for (const script of ["build/language","build/compiler","build/infill","build/spatial","build/library","build/examples","build/editing","src/island"])
  vm.runInContext(fs.readFileSync(path.join(base,script+".js"),"utf8"),env,{filename:script});
const {compile,examples,land,store,patch,Diagnostic}=env.GuestLang;
function near(a,b){assert(Math.abs(a-b)<1e-6,a+" != "+b);}
function bad(text,pattern){
  assert.throws(()=>compile(text),e=>e instanceof Diagnostic&&pattern.test(e.message));
}

for(const [name,text] of Object.entries(examples)){
  const r=compile(text,617);
  const project=store.example(name);
  assert.equal(project.source,text);
  if(name!=="空白作品"){
    assert.match(text,/^\/\//m,name);
    assert(r.roots.some((_,i)=>env.GuestLang.controlsFor(r,i).length),name);
    for(const match of text.matchAll(/\d+\.\d+/g))near(Number(match[0])*20,Math.round(Number(match[0])*20));
    // Rotating the sides of a box or cutting a polygon may leave tiny offsets.
    const placed=land([{project,x:1e-16,z:1,angle:45,scale:.75}]);
    assert.equal(placed.parts.length,r.parts.length,name);
    near(placed.box.min[1],0);
  }
  const formatted=env.GuestLang.format(text);
  assert.equal(env.GuestLang.format(formatted),formatted,name);
  const layout=parts=>parts.map(({name,hue,dims,m})=>({name,hue,dims,m}));
  const copy=store.include(store.example("空白作品"),project);
  assert.deepEqual(layout(compile(copy.text+"main = "+copy.name+"()",617).parts),layout(r.parts),name);
  assert.deepEqual(layout(compile(formatted,617).parts),layout(r.parts));
  assert.equal(r.parts.length===0,name==="空白作品");
  assert.deepEqual(compile(text,617).parts,r.parts);
  assert(r.box.size.every(Number.isFinite));
}
assert.notDeepEqual(compile(examples["环形花圃"],617).parts,compile(examples["环形花圃"],6).parts);
const expr="长＝2＋3×4\n板(宽) = 木板（宽，0.1，1，奶油） // draft\nmain = 板(长)";
const program=compile(expr);
near(program.box.size[0],14);
assert.equal(patch(expr,[[program.body,"花"]]),expr.replace("板(长)","花"));
near(compile("木板(8/2/2,0.2,1)").box.size[0],2);
near(compile("旋转(木板(3, 1, 2),90)").box.size[0],2);
near(compile("上(木板, 苹果)").box.size[1],.5);
near(compile("右(木板, 木板, 0.2)").box.size[0],4.2);
const table=compile(examples["四脚方桌"]);
assert.equal(table.parts.length,6);
near(table.box.min[1],-.75);
near(table.parts[1].m[3],-.875);
near(table.parts[1].m[11],-.625);
assert.equal(table.parts[0].joint,table.parts[4].joint);
assert.equal(table.parts[5].joint,undefined);
for(const match of fs.readFileSync(path.join(base,"build/LANGUAGE.md"),"utf8").matchAll(/```text\r?\n([\s\S]+?)```/g))
  assert(compile(match[1]).parts.length);
near(compile("缩放(弯曲(木板, 0.5),2)").box.size[1],1.32);
const hole=compile("开孔(木板(4,3,0.2), 1.2, 2, 0.4, 0)");
assert.equal(hole.parts.length,3);
near(hole.parts.reduce((s,p)=>s+p.dims[0]*p.dims[1],0),9.6);
assert.equal(compile("种植(土, 花)").parts.at(-1).planted,true);
const ring=compile("花环(株,半径)=环绕(花,株,半径,1)\nmain=花环(12,2)");
for(const p of ring.parts)near(Math.hypot(p.m[3],p.m[11]),2);
assert.equal(ring.parts.length,12);
assert.equal(compile("阵列(柱(0.2,序号+1), 3, 4)").box.size[1],12);
const apples=compile(examples["一箱苹果"]);
assert.equal(apples.parts.filter(p=>p.joint).length,5);
assert.equal(apples.parts.filter(p=>!p.joint).length,7);
assert.equal(new Set(compile("一排(固定(苹果,花),4)").parts.map(p=>p.joint)).size,4);
const sample=store.example("一箱苹果");
const slot={project:sample,x:1,z:2,angle:90,scale:.5};
const island=land([slot,{...slot,x:-1}]);
assert.equal(island.parts.length,24);
assert.equal(new Set(island.parts.map(p=>p.root)).size,2);
assert.equal(new Set(island.parts.filter(p=>p.joint).map(p=>p.joint)).size,2);
near(island.box.min[1],0);near(island.box.size[0],2.75);
const extra=store.include(sample,sample);
assert.equal(compile(extra.text+sample.source.replace("main = 组合(","main = 组合("+extra.name+"(),")).parts.length,24);
for(const [s,pattern] of [
  ["",/main/],["main = 错误(12)",/找不到/],["main = 1/0",/除以零/],["木板(-1)",/尺寸/],
  ["a=b\nb=a\nmain=花",/循环/],["树=花\nmain=树",/内置/],["组合(1)",/物件/],
  ["环绕(花,2.5,3)",/整数/],["阵列(花,256,256)",/太多/],["main=1+1",/物件/],
  ["木板(1",/右|）|\)/],["main = window.alert(1)",/换行/],["__proto__()",/找不到/],
  ["函数(x,x)=x\nmain=花",/不同/],["a(x)=x\nmain=a()",/参数/],
  ["开孔(木板,4,1)",/超出/],["裁切(花,1,1,1)",/板材/],["缩放(球,0)",/缩放/],
  ["阵列(树,22,22)",/复杂/],["(".repeat(120)+"花"+")".repeat(120),/过深/]
]) bad(s,pattern);
const {fieldsFor,appendCall,format,materials,describe,grid}=env.GuestLang;
const cottage=compile(examples["杏子小屋"]);
assert(!materials.has("屋顶")&&materials.has("瓦片"));
assert(cottage.parts.filter(p=>p.name==="瓦片").length>100);
assert(!compile(examples["双坡瓦顶"]).parts.some(p=>p.name==="窗"));
assert(!/围框|围合|前墙|右墙|左墙|后墙|侧墙|屋瓦/.test(cottage.source));
const step=name=>compile(cottage.source,617,new Map(),name);
assert.equal(step("地板").parts.length,1);
assert.equal(step("柱架").parts.length,5);
assert.equal(step("屋架").parts.length,7);
assert.equal(step("开窗").parts.filter(p=>p.name==="窗").length,8);
assert.equal(step("房身").parts.filter(p=>p.fixture).length,0);
// Compare actual sawn areas, not the bounding boxes of sloping end cuts.
const inserts=r=>r.parts.filter(p=>p.infill);
const area=parts=>parts.reduce((total,p)=>total+p.profile.reduce((s,polygon)=>
  s+polygon.reduce((sum,[x,y],i)=>{
    const [a,b]=polygon[(i+1)%polygon.length];
    return sum+(x*b-y*a)/2;
  },0),0),0);
const fill=s=>inserts(compile("填充("+s+")"));
const beam="木板(3, 0.2, 0.2)";
const posts="移动(一排(木板(0.2, 1.8, 0.2), 2, 2.8), 0, 0.2, 0)";
const manual=(y,z)=>"固定("+beam+", 移动("+beam+",0,"+y+","+z+"),"+posts+")";
near(area(fill(manual(2,0)+",木板")),2.6*1.8);
bad("填充("+manual(2.01,0)+",木板)",/闭合/);
bad("填充("+manual(2,.1)+",木板)",/同一平面/);
bad("填充(围框(4,3),瓦片)",/木板或玻璃/);
bad("填充(围框(4,3),木板,0,2)",/闭合面/);
bad("填充(围框(8,6),木板(.01,.01,.01))",/太多/);
bad("多边框(2,1)",/边/);
for(const n of [3,7,8,12]){
  const expected=n*(2*Math.cos(Math.PI/n)-.08)**2*Math.tan(Math.PI/n);
  for(const angle of [-45,0,30,90]){
    const sawn=fill("旋转(多边框("+n+",2),33,25,11),木板(1.4,.1,.31),"+angle);
    near(area(sawn),expected);
    assert(sawn.every(p=>p.dims[0]<=.310001&&p.dims[1]<=1.400001&&p.dims[2]===.1));
  }
}
const split="固定(围框(4,3),木板(.16,3,.16))";
const firstFill="填充("+split+",木板(3,.1,.3),0,1)";
const mixed=fill(firstFill+",玻璃,0,2");
near(area(mixed),3.68*2.68);
assert.equal(mixed.filter(p=>p.name==="玻璃").length,1);
assert(mixed.every(p=>p.name===(p.infill.id===1?"木板":"玻璃")));
const turned=fill("镜像("+firstFill+"),玻璃,0,1");
near(area(turned),area(mixed));
assert(turned.every(p=>p.name===(p.infill.id===1?"玻璃":"木板")));
const replaced=fill(firstFill+",玻璃,0,1");
assert.equal(replaced.length,1);
near(area(replaced),1.84*2.68);
for(const angle of [-45,0,45,90]){
  const left=fill(split+",木板,"+angle+",1");
  near(area(left),1.84*2.68);
  near(env.GuestLang.bounds(left).center[0],-1);
  const right=fill(split+",玻璃,"+angle+",2");
  assert.equal(right.length,1);
  near(env.GuestLang.bounds(right).center[0],1);
  const opened=fill("围框(4,3),木板(4,.1,.3),"+angle+",0,移动(窗(1,.8),.2,1,0)");
  near(area(opened),3.84*2.68-.8);
}
assert.equal(cottage.parts.filter(p=>p.frame).length,7);
assert.equal(cottage.parts.filter(p=>p.upright).length,4);
assert.equal(cottage.parts.filter(p=>p.name==="门").length,1);
for(const i of [0,1,2,3]){
  const panels=step("房身").parts.filter(p=>p.bay===i);
  assert(panels.length);
  const installed=cottage.parts.filter(p=>p.bay===i);
  assert.equal(installed.filter(p=>p.name==="窗").length,2);
  near(area(panels)-area(installed.filter(p=>p.infill)),2*.92*1.05+(i===0?1.02*1.86:0));
}
const tower="上四角(木板(5,.25,4),柱(.25,3))";
const shell="填充(合脊("+tower+",1),木板)";
assert.equal(compile("自动排列("+shell+",窗,1,1,后面)").parts.find(p=>p.name==="窗").bay,2);
near(area(inserts(compile("旋转("+shell+",35)"))),area(inserts(compile("填充(旋转(合脊("+tower+",1),35),木板)"))));
bad("填充("+tower+",木板)",/平面|闭合/);
bad("合脊(上四角(木板(4,.25,3),柱,-1),1)",/柱脚/);
assert(inserts(cottage).length>40&&cottage.parts.length<=320);
assert.equal(env.GuestLang.fillCall(cottage.roots[0],cottage).name,"填充");
assert(inserts(compile(cottage.source.replace("染色(木板, 奶油)","木板(2, 0.15, 0.25, 奶油)"))).length>inserts(cottage).length);
const placed=land([{project:store.example("杏子小屋"),x:0,z:0,angle:70,scale:.8}]);
near(area(inserts(placed)),area(inserts(cottage)));
assert.equal(compile("门").parts.length,1);
const old=store.upgrade({name:"旧屋",source:"main = 屋顶(4, 2)",seed:7});
assert(compile(old.source).parts.some(p=>p.name==="瓦片"));
assert.equal(store.upgrade(old).source,old.source);
assert.equal(env.GuestLang.controlsFor(cottage,0).map(x=>x.label).join(","),"板色,升高,宽度,进深");
const garden=compile("宽度=4\nmain=组合(木板(宽度),摆放(一排(花(0.9,玫瑰),4,0.25),2,0,2),摆放(一排(花(0.8,雪白),5,0.25),-2,0,2))");
for(const index of [1,2])assert(!fieldsFor(garden,index).some(f=>f.parent==="引用参数"));
assert.equal(describe(garden.roots[1]),"摆放一排花（玫瑰）");
assert.match(describe(garden.roots[2]),/一排.*花.*雪白/);
assert.equal(fieldsFor(compile("缩放(球, 1)"),0)[0].label,"整体倍率");
assert.equal(fieldsFor(compile("宽=3\nf(宽)=木板(宽)\nmain=f(1)"),0).length,1);
const row=compile("次数=4\nf(n)=一排(花,n)\ng(x)=f(x)\nmain=组合(g(次数), g(5))");
for(const index of [0,1]){
  const count=grid(fieldsFor(row,index)[0]);
  assert.equal(count.snap(3.7),4);
  assert.equal(count.max,32);
  assert.equal(count.step,1);
}
const tile=grid(fieldsFor(compile("瓦片(0.56, 0.12, 0.36)"),0)[1]);
assert.equal(tile.min,5);
assert.equal(tile.snap(.12),10);
assert.equal(grid({label:"宽度",n:{value:4}}).step,25);
assert.equal(grid({label:"大小",n:{value:1}}).step,10);
for(const name of materials.keys())assert.equal(compile(env.GuestLang.stockRecipe(name)).parts.length,1);
// A relationship retains its host and recomputes dimensions from the anchors.
const {bounds}=env.GuestLang;
const boxOf=part=>bounds([part]);
// The examples should teach a relation that survives the edit they suggest.
const span=compile(examples["两柱架板"].replace("柱高 = 3","柱高 = 6")).parts;
for(const post of span.slice(0,2))near(boxOf(post).min[1],0);
near(span[2].dims[0],5);
for(const width of [3,4,5]){
  const frame=examples["分格木框"].replace("宽度 = 4","宽度 = "+width);
  const structure=compile(frame);
  near(structure.parts.at(-1).dims[0],bounds(structure.parts.slice(0,-1)).size[0]);
  const filled=compile(patch(frame,[[structure.body,"填充(固定(外框, 横梁), 木板)"]]));
  assert.equal(inserts(filled)[0].infill.count,2);
}
const bridge=compile(examples["萤火小桥"].replace("跨度 = 5","跨度 = 7")).parts;
assert.equal(bridge.filter(p=>p.bend&&p.dims[0]===7).length,3);
assert.equal(bridge.filter(p=>p.name==="灯"&&Math.abs(p.m[3])===3.5).length,4);
const longSeat=compile(examples["海边长椅"].replace("长度 = 2.5","长度 = 4")).parts;
near(boxOf(longSeat[0]).max[1],boxOf(longSeat[5]).min[1]);
near(boxOf(longSeat[0]).min[2],boxOf(longSeat[5]).min[2]);
near(longSeat[5].dims[0],4);
for(const depth of [2,3.5,6]){
  const step=compile("粘合(木板(4,.2,"+depth+"),木板(1,.15,.5),前面,底面)").parts;
  near(boxOf(step[1]).min[2],depth/2);
  near(boxOf(step[1]).min[1],0);
  near(boxOf(step[1]).center[0],0);
  assert.equal(step[1].joint,step[0].joint);
}
const endJoint=compile("粘合(旋转(木板,90),木板,右端)").parts;
near(boxOf(endJoint[0]).min[2],boxOf(endJoint[1]).max[2]);
const elbow=compile("粘合(木板,木板,底面,右端,右端)").parts;
near(boxOf(elbow[1]).max[0],1);near(boxOf(elbow[1]).max[1],0);
near(boxOf(elbow[1]).size[1],2);
const aligned=compile("对齐(木板,移动(柱,3,5,0),底面)").parts;
near(boxOf(aligned[1]).min[1],0);near(boxOf(aligned[1]).center[0],3);
const strut=compile("跨接(柱,移动(柱,3,4,0),木板)").parts.at(-1);
near(strut.dims[0],5);near(strut.m[0],.6);near(strut.m[4],.8);
const solo=compile("连板(取点(柱,顶面),取点(移动(柱,3,4,0),顶面))").parts;
assert.equal(solo.length,1);near(solo[0].dims[0],5);
const wall="填充(围框(5,3),木板(3,.1,.25),45)";
for(const angle of [0,90]){
  const installed=compile("自动排列(粘合(旋转("+wall+","+angle+"),门,前面,底面),窗,2,1)");
  const windows=installed.parts.filter(p=>p.name==="窗");
  assert.equal(windows.length,2);
  const axis=angle?2:0;
  near(windows[0].m[axis*4+3],-windows[1].m[axis*4+3]);
  assert(Math.abs(windows[0].m[axis*4+3])>1);
  near(boxOf(windows[0]).min[1],1);
  near(area(inserts(installed)),area(inserts(compile(wall)))-1.02*1.86-2*.92*1.05);
}
const ridge=compile("合脊(一排(柱,2,4),1.5,0)");
assert.equal(ridge.parts.length,4);
for(const p of ridge.parts.slice(2))near(p.dims[0],2.5);
const tiled=compile("平铺(旋转(木板(2,.1,1),0,0,30),瓦片(.5,.1,.25))");
assert.equal(tiled.parts.length,17);
near(tiled.parts.at(-1).m[4],.5);
const panels="合脊(一排(木板(.15,2,3),2,4),1.25)";
const before=compile("平铺(旋转("+panels+",35),瓦片)").parts;
const after=compile("旋转(平铺("+panels+",瓦片),35)").parts;
assert.equal(before.length,after.length);
before.forEach((p,i)=>p.m.forEach((v,j)=>near(v,after[i].m[j])));
assert(cottage.parts.filter(p=>p.slope).length===2);
assert(!/反正切|平方根|0\.59|1\.68|2\.68/.test(examples["杏子小屋"]));
assert(compile(cottage.source.replace("木板(4.5","木板(5.25")).parts.length>cottage.parts.length);
bad("跨接(柱,柱)",/太近/);
bad("粘合(木板,木板,居中)",/面/);
bad("自动排列("+wall+",窗,10,1)",/放不下/);
bad("自动排列("+wall+",窗,1,4)",/高度/);
bad("平铺(球,瓦片)",/板面/);
bad("平铺(木板(4,1,4),砖(.01,.1,.01))",/太多/);
bad("合脊(木板,0)",/升高/);
const angle=grid({label:"转角",n:{value:0}});
assert.equal(angle.snap(400),180);
assert.equal(angle.snap(-47),-45);
for(const s of ["组合()","组合(门,)","组合(门 // 注释\n)","组合(门, # 注释\n)","组合（门，）","门"]){
  const next=appendCall(compile(appendCall(compile(s),"窗")),"一排(花, 4, 1)");
  assert(!/\n\s*,/.test(next),next);
  assert.equal(compile(next).parts.length,s==="组合()"?5:6);
  if(s.includes("注释"))assert(next.includes("注释"));
}
assert.equal(format("main=组合(门\n,窗)"),"main = 组合(\n  门,\n  窗\n)");
try{compile("// 示例\nmain = 坏名字");assert.fail();}catch(e){assert.equal(e.line,2);assert.equal(e.column,8);}
console.log("Guest language, materials, templates, placement and error limits passed");
