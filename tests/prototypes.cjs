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
const G=env.GuestLang,{compile,examples,editing:E,store:S}=G;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+" != "+b);
const bad=(s,re)=>assert.throws(()=>compile(s),e=>e instanceof G.Diagnostic&&e.line>0&&e.column>0&&re.test(e.message),s);
const eq=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);

assert.equal(G.version,"0.4");
const boards=compile(`薄 = {厚=0.1}
宽板 = {宽=2}
桃木 = {颜色=桃色}
薄桃木 = 薄 + 桃木
桃木板 = 木板{薄, 桃木}
长桃木板 = 桃木板{宽=5}
厚桃木板 = 桃木板{厚=0.3}
main = 长桃木板 + 厚桃木板 + 木板{薄桃木} + 木板{薄,桃木,宽=3} + 木板{厚=0.1}{宽=2}`);
eq(boards.parts.map(p=>p.dims),[[5,.1,.5],[2,.3,.5],[2,.1,.5],[3,.1,.5],[2,.1,.5]]);
assert.ok(boards.parts.slice(0,4).every(p=>G.swatches[p.hue]==="桃色"));
assert.equal(boards.values.get("薄").props.size,1);
assert.equal(boards.values.get("薄桃木").props.size,2);
const layers=compile(`底板 = 木板{规格, 厚=0.2}
规格 = {宽=2, 厚=0.1}
修订 = 规格 + {宽=4}
加长(原板, 设置) = 原板{设置}
main = 底板 + 底板{} + 加长(底板, 修订) + 木板{宽=5, 规格}{厚=修订.厚}`);
eq(layers.parts.map(p=>p.dims.slice(0,2)),[[2,.2],[2,.2],[4,.1],[2,.1]]);
const pillars=compile(`地板 = 木板{宽=4.5, 深=3.5, 厚=0.15}
柱材 = 木柱{直径=0.25, 高=2.5, 颜色=胡桃}
柱脚 = 内退(地板.顶面, 柱材.直径/2)
柱列 = 柱材 在 柱脚.顶点
main = 地板 + 柱列`);
assert.equal(pillars.values.get("柱列").items.length,4);
eq(compile("main=木板{宽=矩形(4,4).顶点[].x+3}{厚=.1}").parts.map(p=>p.dims[0]),[1,5,5,1]);
eq(compile("色组=松绿+桃色\nmain=木板{颜色=色组[]}{宽=3}").parts.map(p=>G.swatches[p.hue]),["松绿","桃色"]);

// A prototype inherits actual overrides. Defaults follow the new dimensions.
const template=`双长板{宽=1, 深=宽*2} = 木板{宽=宽, 深=深}
加宽板 = 双长板{宽=3}
定深板 = 加宽板{深=5}
main = 双长板 + 加宽板 + 加宽板{宽=2} + 定深板{宽=2}`;
eq(compile(template).parts.map(p=>[p.dims[0],p.dims[2]]),[[1,2],[3,6],[2,4],[2,5]]);
eq(compile(template,"双长板").value.fields.深,2);
eq(compile("main=木板{宽=木板.宽+1, 颜色=木板{颜色=桃色}.颜色}").parts[0].dims,[3,.16,.5]);
const placed=compile(`墙面=矩形(6,4).内部
装饰{挂件=灯 贴 墙面.中心}=挂件
画框=装饰{挂件=苹果}
墙灯=灯 贴 墙面.中心
main=画框+墙灯`);
near(placed.values.get("墙灯").center,3);
const hanging=`墙面=矩形(6,4).内部
装饰{挂件=苹果}=挂件
壁饰=装饰{挂件=灯 贴 墙面.中心}
画框=壁饰{挂件=苹果}
墙灯=灯 贴 墙面.中心
main=画框+墙灯`;
near(compile(hanging).values.get("墙灯").center,3);
assert.notEqual(compile(hanging.replace("画框=壁饰{挂件=苹果}","画框=壁饰{}")).values.get("墙灯").center,3);
const windows=compile(`木窗{宽=1, 高=1.5, 框厚=0.07} = {
    外框 = 矩形(宽, 高)
    内口 = 内退(外框.内部, 框厚)
    边框 = 木板 铺 (外框.内部 - 内口)
    玻片 = 玻璃 铺 内口
    返回 {
        实体 = 边框 + 玻片
        基准 = 外框.底边.中点
        外轮廓 = 外框
    }
}
法式窗 = 木窗{宽=1.2, 高=1.8}
小法式窗 = 法式窗{宽=0.6}
墙面 = 矩形(8,4).内部
基线 = 偏移(墙面.底边,1)
窗列 = 法式窗 贴 均布(基线, 数量=2)
main = 窗列 + 小法式窗 + (木板 铺 (墙面 - 窗列.外轮廓.内部))`);
eq(windows.values.get("小法式窗").fields,{宽:.6,高:1.8,框厚:.07});
for(const w of windows.values.get("窗列").items){
  near(w.width,1.2);
  assert.equal(w.props.get("外轮廓").kind,"path");
}

// The editor modifies exactly one source span. Openings and glass follow.
const gallery=compile(examples.木窗派生);
const handles=E.handles(gallery);
const width=handles.find(h=>h.name==="法式窗"&&h.key==="宽");
const frame=handles.find(h=>h.name==="木窗"&&h.key==="框厚");
assert.equal(frame.target.value,.07);
const updated=E.transaction(gallery,[[width,.3]]);
assert.equal(updated,examples.木窗派生.replace("宽=1.2","宽=1.5"));
for(const [model,side] of [[gallery,1.2],[compile(updated),1.5]]){
  const span=ring=>Math.max(...ring.map(p=>p[0]))-Math.min(...ring.map(p=>p[0]));
  const openings=model.values.get("外墙木板").top.holes.map(span).sort((a,b)=>a-b);
  assert.equal(openings.length,3);
  near(openings[0],.6);near(openings[1],side);near(openings[2],side);
  for(const w of [model.values.get("中央木窗"),...model.values.get("两侧木窗").items]){
    near(span(w.props.get("开孔轮廓").pts),w.width);
    near(span(w.props.get("玻璃区域").pts),w.width-.14);
  }
}

for(const [source,diagnostic] of [
  ["main=木板(宽=1)",/花括号/],["窗{宽=1}=木板\nmain=窗()",/花括号/],
  ["main=矩形{宽=2}",/小括号/],["制板()=木板\nmain=制板{宽=2}",/函数/],
  ["main=木板{2}",/属性集/],["main=木板{宽=2,宽=3}",/重复/],
  ["main={厚=.1}+木板",/属性集/],["main=木板{颜色=1}",/色板/],
  ["无效板=木板{高度=1}",/没有属性/],["窗{宽}=木板",/默认值/],
  ["窗{宽=1}=宽\nmain=窗",/需要返回实体/],["窗{宽=1}={宽=2\n返回(木板)}",/名字重复/],
  ["原件=上移(木板,1)\nmain=原件{宽=3}",/派生/],["甲=乙{宽=1}\n乙=甲{宽=2}",/循环/]
])bad(source,diagnostic);
assert.throws(()=>compile("规格={高度=1}\nmain=木板{规格}"),e=>e.line===1&&e.column===5&&/高度/.test(e.message));

// Migrate old stock calls through each versioned input without editing storage.
const old={...S.example("木板派生"),version:"0.3",source:`制板(厚度=木板(2,0.1).厚)=木板(
  3 // 木板(5) 保留注释
  ,厚度, 深=1, 颜色=松绿)
main=上移(制板(),3)`};
const converted=S.copy(old);
assert.equal(converted.version,"0.4");
assert.equal(converted.source,`制板(厚度=木板{宽=2,厚=0.1}.厚)=木板{
  宽=3 // 木板(5) 保留注释
  ,厚=厚度, 深=1, 颜色=松绿}
main=上移(制板(),3)`);
assert.equal(S.copy(converted).source,converted.source);
eq(G.compileProject(old).parts[0].dims,[3,.1,1]);
env.location.hash=S.link("",old);
assert.equal(S.incoming().source,converted.source);
S.write("draft",old);S.write("library",[old]);
assert.equal(S.read("draft").source,converted.source);
assert.equal(S.read("library")[0].source,converted.source);
assert.equal(G.v1.store.read("draft").source,old.source);
const slot={project:old,x:0,z:0,angle:0,scale:1};
S.write("land",[slot]);
assert.equal(S.read("land")[0].project.source,converted.source);
near(G.land([slot]).box.min[1],3);
near(G.land(S.read("land")).box.min[1],3);
console.log("Guest 0.4 prototypes, attribute sets, re-evaluation, editor and migration passed");
