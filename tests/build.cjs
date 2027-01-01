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
const area=r=>r.parts.reduce((s,p)=>s+p.profile.reduce((a,poly)=>a+G.geo.area(poly),0),0);
const docs=[...file("GENERATIVE-DESIGN.md").matchAll(/\x60{3}guest\n([\s\S]*?)\x60{3}/g)].map(m=>m[1].trim());
const house=examples.杏子小屋;
assert.equal(house,docs[1]+"\n\n"+docs[3]);
assert.equal(examples.六角亭,docs[5]);
assert.equal(examples.开放围栏,docs[6]);
assert.equal(examples.圆形花坛,docs[7]);
const displayed=Object.values(G.exampleSections).flat();
assert.deepEqual([...displayed,"空白作品"].sort(),Object.keys(examples).sort());
const studySizes={
  风车:[63,171],"风车·六叶":[81,226],吊桥:[60,145],"吊桥·十米":[65,156],
  椅子:[15,26],"椅子·七杆":[17,30],小船:[21,57],"小船·直舷":[21,49],
  螺旋楼梯:[38,59],"螺旋楼梯·只改角度":[38,59],"螺旋楼梯·十五级":[47,74],
  平顶柱廊:[14,24],倾斜骨架:[24,90],斜梁截面:[52,144],五角星连线:[10,20],
  "杏子小屋·展开围面":[216,813],围面试验:[14,24]
};
for(const name in studySizes)assert.ok(displayed.includes(name),name);
for(const [name,src] of Object.entries(examples)){
  const model=compile(src);
  assert.ok(!src||model.parts.length>0,name);
  if(studySizes[name])eq([model.parts.length,model.contacts.length],studySizes[name]);
  assert.equal(model.warnings.length,name==="屋顶缺口"?1:0,name);
  if(name==="屋顶缺口"){
    assert.match(model.warnings[0].message,/第 3 项/);
    assert.equal(model.values.get("沿剩余外墙排列的灯").items.length,6);
    const closed=compile(src.replace("缺口沿前后方向的偏移量 = 2","缺口沿前后方向的偏移量 = 4"));
    assert.equal(closed.warnings.length,0);
    assert.equal(closed.values.get("沿剩余外墙排列的灯").items.length,8);
  }
  if(name==="先装门再装窗"||name==="先装窗再装门"){
    const door=model.values.get("贴在墙上的木门"),window=model.values.get("贴在墙上的木窗").items[0];
    eq([door.center,window.center],name==="先装门再装窗"?[2,.75]:[1,2]);
  }
  assert(!src.includes("逐对"),name);
  for(const d of model.defs.values()){
    // The gallery is a teaching resource. Keep author names distinct from operators.
    for(const k of [d.name,...d.params.map(p=>p.name),...d.locals.keys()])
      assert.doesNotMatch(k,/^(?:[A-Z甲乙丙丁]|处理|一跨|上界|下界|上缘|下缘)$/,name+" / "+k);
  }
  assert.equal(JSON.stringify(model.parts),JSON.stringify(compile(src).parts));
  for(const d of model.defs.values())if(!d.fn||d.params.every(p=>p.fallback))compile(src,d.name);
}
const standalone={};standalone.window=standalone;vm.createContext(standalone);
for(const s of ["language","geometry","cut","matter","layout","relations","compiler","construction"])
  vm.runInContext(file("build/"+s+".js"),standalone);
const model=compile(house),get=name=>model.values.get(name);
assert.equal(JSON.stringify(standalone.GuestLang.compile(house).parts),JSON.stringify(model.parts));
assert.equal(get("支撑屋顶的四根立柱").items.length,4);
assert.equal(get("从两侧屋檐通向屋脊的坡面").items.length,2);
assert.equal(get("地板与屋顶之间的四面外墙").items.length,4);
assert.equal(get("沿四面外墙排列的木窗").items.length,8);
assert.ok(get("安装在前墙中央的木门").at[2]>0);
near(get("安装在前墙中央的木门").at[0],0);
const front=get("安装在前墙中央的木门").host;
eq(front.n,[0,0,1]);
const netFront=get("留出门窗位置的外墙木板").items.find(x=>x.top.n[2]>.99).top;
assert.equal(netFront.holes.length,2); // The door is a notch, not a third inner ring.
assert.equal(netFront.pts.length,11);
const frontWindows=get("沿四面外墙排列的木窗").items.filter(x=>x.host===front);
assert.equal(frontWindows.length,2);
assert(frontWindows[0].center<1&&frontWindows[1].center>3);
assert.equal(compile(house,"安装在前墙中央的木门").value.center,get("安装在前墙中央的木门").center);
assert.equal(compile(house,"制作十字窗棂的木窗").value.kind,"item");
near(compile(house.replace("小屋的整块地板 = 木板(宽=4.5, 深=3.5, 厚=0.15)","小屋的整块地板 = 旋转(木板(4.5, 0.15, 3.5), 90)")).values.get("安装在前墙中央的木门").at[0],1.625);
const glass=compile(house.replace(/^四角立柱使用的柱材 = 木柱\([^)]*\)/m,docs[4]));
assert.equal(glass.parts.filter(p=>p.substance==="玻璃"&&p.name==="柱").length,4);
assert.equal(glass.parts.length,model.parts.length);
for(const n of [6,7,8]){
  const pavilion=compile(examples.六角亭.replace("边数=6","边数="+n));
  assert.equal(pavilion.values.get("覆盖亭顶各个坡面的木板").items.length,n);
  assert.equal(pavilion.values.get("支撑亭顶的外围立柱").items.length,n);
}
const framework="底=矩形(4,4).内部\n柱列=木柱 在 底.顶点\n";
const lowerGap=compile(framework+"面组=围面(内退(底,1),柱列,上移(底,2.5))\nmain=柱列+(木板 铺 面组)");
assert.equal(lowerGap.parts.length,4);
assert.equal(lowerGap.warnings.length,4);
const gap=framework+"面组=围面(底,柱列,上移(底-移动(矩形(1,2).内部,0,0,2),2.5))\n";
const open=compile(gap+"main=木板 铺 面组");
assert.equal(open.warnings.length,1);
eq(open.values.get("面组").items.map(x=>x.kind),["face","face","group","face"]);
assert.equal(open.values.get("面组").items[2].items.length,0);
bad(gap+"main=木板 铺 面组.前",/前面/);
const frame="框=整片(木板) 铺 (矩形(4,4).内部-矩形(2,2).内部)\n";
assert.equal(compile(frame+"main=固定(框+木板(1,.1,1))").contacts.length,0);
assert.equal(compile(frame+"main=固定(框+木板(2,.1,1))").contacts.length,1);
bad("main=木板 铺 圆(点(0,0),1)",/内部/);
bad("main=木板 铺 苹果.顶面",/支撑/);
const fence=compile(examples.开放围栏);
assert.equal(G.matter.collect(fence.values.get("连接各个柱顶的木扶手")).length,3);
assert.equal(fence.values.get("安装在每根立柱顶端的灯").items.length,4);
const garden=compile(examples.圆形花坛.replace("软木条 沿","木板(厚=1) 沿"));
const flowers=garden.values.get("沿花坛边缘均匀种下的花").items;
assert.equal(flowers.length,12);
near(flowers[0].parts[0].m[3],2);
near(flowers[3].parts[0].m[11],2);
assert.equal(garden.values.get("围住花坛的软木条").parts.length,1);
assert.equal(compile("圆形 = 圆(点(0,0),1).顶点","圆形").sketch.length,0);
assert.equal(compile("main = 木板 沿 圆(点(0,0),0.1)").parts.length,1);
const base=docs[3]+"\n墙 = 矩形(4, 3).内部\n";
const win="窗列 = 制作十字窗棂的木窗(1, 1) 贴 均布(墙, 每面=1, 底高=1)\n";
const door="入口 = 制作松绿色木门(1, 2) 贴 墙.底边.中点\n";
const both="main = 入口 + 窗列";
const run=(lines,output=both)=>compile(base+lines+output).values;
const centers=v=>v.get("窗列").items.map(x=>x.center);
for(const main of [both,"main = 窗列 + 入口","main = 入口 + 入口 + 窗列"]){
  const items=run(win+door,main);
  eq(centers(items),[2]);near(items.get("入口").center,1);
  near(run(door+win,main).get("入口").center,2);
  near(run(win.replace("底高=1","底高=2")+door,main).get("入口").center,2);
  near(run(win.replace("均布(墙","均布(矩形(4,3).内部")+door,main).get("入口").center,2);
}
near(run(win+door,"main = 入口").get("入口").center,2);
near(run(door,"main = 入口").get("入口").center,2);
const func="装窗(面) = 制作十字窗棂的木窗(1,1) 贴 均布(面, 每面=1, 底高=1)\n";
near(run("窗列=装窗(墙)\n"+door+func).get("入口").center,1);
near(run(func+door+"窗列=装窗(墙)\n").get("入口").center,2);
near(compile(base+win+door+both,"入口").value.center,1);
near(compile(base+win+door,"入口").value.center,2);
near(run("忽略(参数)=苹果\n摆件=忽略(制作十字窗棂的木窗() 贴 墙.底边.中点)\n"+door,"main=入口+摆件").get("入口").center,2);
const cut="main = 木板 铺 (墙 - (入口 + 窗列).门窗在墙上的开孔轮廓.内部)";
near(area(compile(base+win+door+cut)),9);
near(area(compile(base+door+"main = 木板 铺 (墙 - 入口.门窗在墙上的开孔轮廓.内部)")),10);
const crowded=compile(base.replace("4, 3","2, 3")+win.replace("1, 1","0.9, 1").replace("每面=1","每面=4")+
  "main = 木板 铺 (墙 - 窗列.门窗在墙上的开孔轮廓.内部)");
eq(centers(crowded.values),[.25,.75,1.25,1.75]);
near(area(crowded),4);
for(const x of crowded.values.get("窗列").items)near(x.width,.9);
near(area(compile("main = 木板 铺 轮廓(点(0,0),点(3,0),点(0,2)).内部")),3);
near(area(compile("main = 木板 铺 矩形(1.1,1.05).内部")),1.155);
assert.equal(compile("main = 整片(木板) 铺 矩形(40,20).内部").parts.length,1);
for(const material of ["木板","砖块","石块","玻璃"])near(area(compile("main = "+material+" 铺 矩形(4,2).内部")),8);
assert.equal(compile("main = 花 在 均布(线段(点(1,0),点(3,0)),1)").box.center[0],2);
assert.equal(compile("main = 灯 在 均布(线段(点(1,0),点(3,0)),0)").parts.length,0);
assert.equal(compile("main = 花 在 (点(0,0)+点(1,0)+点(2,0))").parts.length,3);
assert.equal(compile("甲=矩形(4,3)\nmain=木梁 沿 连(甲.顶点,上移(甲,2).顶点)").parts.length,4);
assert.equal(compile("main=木梁 沿 连(矩形(4,3).顶点[],上移(矩形(4,3),2).顶点[])").parts.length,4);
assert.equal(compile("甲=折线(点(0,0),点(1,1))\nmain=木梁 沿 连(甲.顶点,上移(甲,2).顶点)").parts.length,2);
bad("main=木梁 沿 连(矩形(4,3).顶点,上移(矩形(4,3),2).顶点)",/\[\]/);
assert.equal(compile("A = 苹果\nmain=A+A").parts.length,1);
assert.equal(compile("A()=苹果\nmain=A()+A()").parts.length,2);
assert.equal(compile("原件=苹果\n副本()=原件\nmain=副本()+副本()").parts.length,2);
assert.equal(compile("原件=苹果\n副本(x)=x\n一份=副本(原件)\nmain=一份+一份").parts.length,1);
assert.equal(compile("一组()=固定(木板+木板)\nmain=一组()+上移(一组(),3)").contacts.length,2);
assert.equal(compile("main=上移(固定(木板 + 木板),1)").contacts.length,1);
assert.equal(compile("main=固定(木板 + 上移(木板,1))").contacts.length,0);
assert.equal(compile("main=木板+木板").contacts.length,0);
assert.equal(compile("纸=点(-2,0)").parts.length,0);
eq(compile("纸=点(-2,0)\nmain=错","纸").sketch[0].p,[-2,0,0]);
assert.equal(compile("main=自制(高=3)\n自制(宽=1,高=宽*2)={\n 宽度=宽+1\n 返回(木板(宽度,高))\n}").box.size[1],3);
near(compile("甲=2 # 注释\nmain＝木板（宽＝甲＋3×2，深＝.125）").box.size[0],8);
for(const [src,re] of [
  ["甲=甲",/循环/],["甲=乙\n乙=甲",/循环/],["甲()=甲()",/循环/],["甲()={\n乙=乙\n返回(乙)\n}",/循环/],
  ["甲=1\n甲=2",/重复/],["main = 木板(宽=2, 宽=3)",/重复/],["main=木板(宽=2,1)",/位置参数/],
  ["main=木板(高度=1)",/没有参数/],["main=点(1)",/缺少/],["main=未知",/找不到/],
  ["main=木板(1/0)",/除数/],["main=木板.假面",/没有公开/],["main=点(0,0)",/物件/],
  ["main=花 在 矩形(1,1)",/位置/],["main=花+树 在 点(0,0)",/括号/],
  ["main=花 在 均布(矩形(2,2),1.5)",/整数/],["main=花 在 均布(矩形(2,2),6001)",/预算/],
  ["main=木板 铺 矩形(1000,1000).内部",/6000/],["main=木梁 沿 连(点(1,2),点(1,2))",/重合/]
])bad(src,re);
const source="高值=2 # 注释\n甲=木柱(高=高值)\n乙=木柱(高=高值)\n丙=木柱(高=高值+1)\nmain=甲+乙+丙";
const editable=compile(source),hands=E.handles(editable).filter(h=>h.key==="高");
assert.equal(hands.length,2);
assert.equal(E.transaction(editable,hands.map(h=>[h,.28])),source.replace("2","2.25"));
assert.throws(()=>E.transaction(editable,[[hands[0],1],[hands[1],2]]),/冲突/);
assert.throws(()=>E.transaction(editable,[[hands[0],1]],source+" "),/已更新/);
assert.ok(E.bind(editable,hands[0],null).source.includes("甲=木柱(高=2)"));
const slot=(project,x)=>({project,x,z:0,angle:45,scale:1});
const old=G.v1.store.example("一箱苹果"),next=S.example("杏子小屋");
const former={...next,source:"主框=矩形(3,4)\n副框=上移(矩形(4,3),2)\nmain=木梁 沿 连(逐对(主框.顶点,副框.顶点))"};
const migrated=S.copy(former);
assert.equal(G.compileProject(migrated).parts.length,4);
assert(!migrated.source.includes("逐对"));
assert(former.source.includes("逐对"));
const commented=S.copy({...former,source:former.source.replace("逐对(主框.顶点,副框.顶点)",
  "(逐对(乙=副框.顶点, // 逐对保留这条注释\n 甲=主框.顶点))")});
assert(commented.source.includes("// 逐对保留这条注释"));
assert.equal(G.compileProject(commented).parts.length,4);
assert.equal(S.copy(commented).source,commented.source);
S.write("library",[former]);
assert.equal(S.read("library",[])[0].source,migrated.source);
S.write("land",[slot(former,0)]);
assert.equal(G.land(S.read("land",[])).parts.length,4);
assert.equal(S.copy({...former,version:1}).source,former.source);
const floating=G.land([slot({...next,source:"main=上移(木板,3)"},0)]);
near(floating.box.min[1],3);
const land=G.land([slot(old,0),slot(next,1),slot(next,2)]);
assert.equal(land.parts.length,12+model.parts.length*2);
assert.equal(land.contacts.length,model.contacts.length*2);
assert.equal(land.roots.length,3);
for(const p of [old,next]){
  env.location.hash=S.link("",p);
  assert.equal(S.incoming().version,p.version);
  assert.equal(S.incoming().source,p.source);
}
assert.ok(!S.valid({...next,version:42}));
console.log("Guest 0.3 declarations, geometry, source order, cuts, contacts, editing and mixed land passed");
