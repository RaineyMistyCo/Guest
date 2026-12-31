"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const base=path.join(__dirname,"..");
const env={AbortController,console};
env.window=env;
vm.createContext(env);
for (const script of ["build/language","build/compiler","build/library","build/examples","build/editing","src/island"])
  vm.runInContext(fs.readFileSync(path.join(base,script+".js"),"utf8"),env,{filename:script});
const {compile,examples,land,store,patch,Diagnostic}=env.GuestLang;
function near(a,b){assert(Math.abs(a-b)<1e-6,a+" != "+b);}
function bad(text,pattern){
  assert.throws(()=>compile(text),e=>e instanceof Diagnostic&&pattern.test(e.message));
}

for(const [name,text] of Object.entries(examples)){
  const r=compile(text,617);
  const formatted=env.GuestLang.format(text);
  assert.equal(env.GuestLang.format(formatted),formatted,name);
  const layout=parts=>parts.map(({name,hue,dims,m})=>({name,hue,dims,m}));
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
near(table.box.min[1],-.86);
near(table.parts[1].m[3],-.76);
near(table.parts[1].m[11],-.46);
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
near(island.box.min[1],0);near(island.box.size[0],2.65);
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
assert(cottage.defs.has("屋顶"));
assert.equal(compile("门").parts.length,1);
const old=store.upgrade({name:"旧屋",source:"main = 屋顶(4, 2)",seed:7});
assert(compile(old.source).parts.some(p=>p.name==="瓦片"));
assert.equal(store.upgrade(old).source,old.source);
assert.equal(fieldsFor(cottage,0).map(x=>x.label).join(","),"屋瓦,宽度,进深");
for(const index of [1,2,3,4])assert(!fieldsFor(cottage,index).some(f=>f.parent==="引用参数"));
assert.equal(describe(cottage.roots[3]),"摆放一排花（玫瑰）");
assert.match(describe(cottage.roots[4]),/一排.*花.*雪白/);
assert.equal(fieldsFor(compile("缩放(球, 1)"),0)[0].label,"整体倍率");
assert.equal(fieldsFor(compile("宽=3\nf(宽)=木板(宽)\nmain=f(1)"),0).length,1);
const row=compile("次数=4\nf(n)=一排(花,n)\ng(x)=f(x)\nmain=组合(g(次数), g(5))");
for(const index of [0,1]){
  const count=grid(fieldsFor(row,index)[0]);
  assert.equal(count.snap(3.7),4);
  assert.equal(count.max,64);
  assert.equal(count.step,1);
}
const tile=grid(fieldsFor(compile("瓦片(0.56, 0.12, 0.36)"),0)[1]);
assert.equal(tile.min,1);
assert.equal(tile.snap(.12),12);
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
