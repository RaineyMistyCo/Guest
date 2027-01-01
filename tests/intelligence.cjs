// Headless acceptance tests. Read the same ordinary scripts as the studio.
"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict");
const file=s=>fs.readFileSync(path.join(__dirname,"..",s),"utf8").replace(/\r/g,"");
const env={console,location:{hash:""}};
env.window=env;vm.createContext(env);
const scripts=[...file("build/index.html").matchAll(/<script defer src="([\w/]+)\.js/g)].map(m=>m[1]);
for(const s of scripts.filter(x=>!["view","guides","objects","studio"].includes(x)))
  vm.runInContext(file("build/"+s+".js"),env,{filename:s});
vm.runInContext(file("src/island.js"),env);
const G=env.GuestLang,I=G.intelligence;
function inspect(source){
  let model,error;
  const trace=new Map();
  try{model=G.compile(source,1,"main",false,trace);}
  catch(e){error=e;}
  return I.analyze(source,{model,error,trace});
}
function candidates(source){
  const pos=source.indexOf("|");
  return inspect(source.replace("|","")).complete(pos,true).items.map(c=>c.label);
}
function refactor(action,source,selection,name){
  const from=source.indexOf(selection);
  assert.notEqual(from,-1);
  return I.apply(source,I.refactor(inspect(source),action,{from,to:from+selection.length,name}));
}
for(const [name,source] of Object.entries(G.examples)){
  const a=inspect(source);
  assert.equal(a.error,undefined,name);
  assert.equal(a.diagnostics.length,name==="屋顶缺口"?1:0,name);
  for(const h of a.hints)assert(h.from>=0&&h.from<=source.length,name);
  const formatted=refactor("format",source,"");
  assert.equal(I.format(inspect(formatted)),formatted,name);
  for(const symbol of a.symbols){
    assert.equal(a.tokenAt(symbol.from).symbol,symbol);
    for(const ref of symbol.refs)assert.equal(a.tokenAt(ref.from).symbol,symbol);
  }
  for(let i=1;i<source.length;i+=31){
    const partial=I.analyze(source.slice(0,i));
    partial.complete(i,true);partial.callAt(i);partial.hover(i);
  }
}
for(const src of ["main=__proto__","main=constructor","main=toString.","main=构造{","main=木板{宽="]){
  const a=inspect(src);
  assert(a.error);a.hover(src.length);a.complete(src.length,true);
}
const chalet=inspect(G.examples.杏子小屋),windows=chalet.globals.get("四周木窗"),hover=chalet.hover(windows.from);
assert.equal(hover.parts.length,40);
assert(hover.info.some(x=>x.includes("数量 8")));
assert(hover.info.some(x=>x.includes("承载 外墙区域")));
assert(hover.info.some(x=>x.includes("宽 0.92 m")));
assert.equal(chalet.selectedParts(windows).length,40);
assert(chalet.affected(windows).some(x=>x.name==="外墙木板"));
const board=inspect("板材=木板\n顶板=上移(板材,1)\nmain=板材+顶板");
assert.equal(board.model.parts[0].source,board.model.parts[1].source);
for(const [i,k] of ["板材","顶板"].entries()){
  assert.equal(board.pick(board.model.parts[i]).name,k);
  const selected=board.selectedParts(board.globals.get(k));
  assert.equal(selected.length,1);assert.equal(selected[0],board.model.parts[i]);
}
const formula=inspect("层高=2.5\n地板=木板{厚=.15}\n实际柱高=层高-地板.厚\nmain=木柱{高=实际柱高}");
assert(formula.hints.some(h=>h.kind==="value"&&h.text==="= 2.35 m"));
const proto="木窗{宽=1}={\n外框=矩形(宽,2)\n返回 {实体=木板 铺 外框.内部, 外轮廓=外框}\n}\n";
for(const name of ["实体","宽","外轮廓"])assert(candidates(proto+"main=木窗{宽=2}.|").includes(name));
assert(candidates(proto+"main=木窗.外轮廓.内部.|").includes("法向"));
assert(candidates("窗()={\n    外框=矩形(1,2)\n    返回(外框.|)\n}").includes("内部"));
assert(candidates("地板=木板\nmain=地板.局部包围盒.顶面.|").includes("中心"));
assert(candidates("main=木板{颜色=|}").includes("松绿"));
assert(!candidates("main=木板{颜色=|}").includes("木梁"));
assert.equal(candidates("墙面=矩形(5,3).内部\nmain=木板 铺 |")[0],"墙面");
assert.equal(candidates("路径=线段(点(0,0),点(1,0))\nmain=木梁 沿 |")[0],"路径");
assert.equal(candidates("柱脚=矩形(4,5)\nmain=木柱 在 |")[0],"柱脚.顶点");
const ghost=inspect("柱脚=矩形(4,5)\nmain=木柱 在");
assert.equal(ghost.complete(ghost.source.length).ghost," 柱脚.顶点");
const adjust=inspect("制板(宽=1)=木板{宽=宽*2,厚=0.25}\nmain=制板()");
const literal=G.editing.handles(adjust.model).find(h=>h.target.value===2);
assert.equal(G.editing.transaction(adjust.model,[[literal,.25]]),adjust.source.replace("*2","*2.25"));
const help=inspect("main=木板{宽=1,厚=0.2}");
assert.equal(help.callAt(help.source.indexOf("0.2")).params[1].initial,"0.16");
assert.equal(help.callAt(help.source.indexOf("0.2")).active,1);
const rect=inspect("边界=矩形(2, 3)");
assert.equal(rect.callAt(rect.source.indexOf("3")).active,1);
assert(rect.hints.some(h=>h.kind==="param"&&h.text.startsWith("高")));
for(const [src,expect] of [
  ["main=木板 铺 矩形(4,5)","main=木板 铺 矩形(4,5).内部"],
  ["main=木板{宽=1","main=木板{宽=1}"],
  ["main=木版","main=木板"],
  ["main=木板(2,.1,3)","main=木板{宽=2,厚=.1,深=3}"],
  ["main=木板 铺 矩形(4).内部","main=木板 铺 矩形(4, 高=1).内部"],
  ["main=木板{}","main=木板"]
]){
  const a=inspect(src),fix=a.diagnostics[0].fixes[0];
  assert.equal(I.apply(src,fix.changes),expect);
  assert.doesNotThrow(()=>G.compile(expect));
}
assert.equal(inspect("摆件=苹果\nmain=球").diagnostics[0].severity,"warning");
assert.equal(inspect("main=木板{}").diagnostics[0].severity,"info");
for(const [src,re] of [["甲=1\n甲=2",/重复/],["甲=乙\n乙=甲",/循环/],["main=木板{宽=1/0}",/除数/]]){
  const problem=inspect(src).diagnostics[0];
  assert.equal(problem.severity,"error");assert.match(problem.message,re);
}
const chain=inspect("制造(宽)=木板{宽=宽}\n上层()=制造(-1)\nmain=上层()");
assert(chain.diagnostics[0].path.includes("制造"));
assert(chain.diagnostics[0].path.includes("上层"));
const scopes="木窗{宽=1}=木板{宽=宽}\n木门{宽=2}=木板{宽=宽}\nmain=木窗{宽=3}+木门 // 宽";
assert.equal(refactor("rename",scopes,"宽","窗宽"),
  "木窗{窗宽=1}=木板{宽=窗宽}\n木门{宽=2}=木板{宽=宽}\nmain=木窗{窗宽=3}+木门 // 宽");
assert.throws(()=>refactor("rename",scopes,"木窗","木门"),/占用/);
const exported=proto+"main=木板 铺 木窗.外轮廓.内部";
assert.equal(refactor("rename",exported,"外轮廓","开孔边界"),exported.replaceAll("外轮廓","开孔边界"));
assert.equal(refactor("inline","板宽=2\nmain=木板{宽=板宽}","板宽"),"main=木板{宽=2}");
assert.equal(refactor("variable","main=木板{宽=1+1}","1+1","板宽"),"板宽 = 1+1\nmain=木板{宽=板宽}");
assert.equal(refactor("parameter","制板()=木板{宽=2}\nmain=制板()","2","板宽"),"制板(板宽=2)=木板{宽=板宽}\nmain=制板()");
assert.equal(refactor("named","区域=矩形(4,5).内部","矩形"),"区域=矩形(宽=4,高=5).内部");
assert.match(refactor("function","甲=木板\n乙=上移(甲,1)\nmain=乙","甲=木板\n乙=上移(甲,1)","制作"),/制作\(\) = \{/);
assert.match(refactor("component","main=木板+玻璃","木板+玻璃","窗板"),/窗板\{\} = 木板\+玻璃/);
assert.throws(()=>refactor("inline","共享=木板\nmain=共享+共享","共享"),/重复实体/);
console.log("Guest intelligence, incomplete source, geometry mapping, fixes and refactoring passed");
