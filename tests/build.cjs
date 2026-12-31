"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const base=path.join(__dirname,"..");
const env={AbortController,console};
env.window=env;
vm.createContext(env);
for (const script of ["build/language","build/compiler","build/library","build/examples","src/island"])
  vm.runInContext(fs.readFileSync(path.join(base,script+".js"),"utf8"),env,{filename:script});
const {compile,examples,land,store,patch,Diagnostic}=env.GuestLang;
function near(a,b){assert(Math.abs(a-b)<1e-6,a+" != "+b);}
function bad(text,pattern){
  assert.throws(()=>compile(text),e=>e instanceof Diagnostic&&pattern.test(e.message));
}

for(const [name,text] of Object.entries(examples)){
  const r=compile(text,617);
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
  ["一排(屋顶,220)",/复杂/],["(".repeat(120)+"花"+")".repeat(120),/过深/]
]) bad(s,pattern);
try{compile("// 示例\nmain = 坏名字");assert.fail();}catch(e){assert.equal(e.line,2);assert.equal(e.column,8);}
console.log("Guest language, materials, templates, placement and error limits passed");
