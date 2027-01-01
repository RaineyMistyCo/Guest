// Evaluate projects twice: the core with inline Guest definitions and the
// editor's optional standard library. Neither registers a native wall operator.
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const env={};env.window=env;vm.createContext(env);
const load=name=>vm.runInContext(fs.readFileSync(path.join(__dirname,"../build",name+".js"),"utf8"),env,{filename:name});
for(const file of ["language","geometry","cut","matter","layout","relations","compiler"])load(file);
const G=env.GuestLang;
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+" != "+b);
const eq=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);
const reject=(src,re)=>assert.throws(()=>G.compile(src,"结果"),e=>e instanceof G.Diagnostic&&e.line>0&&e.column>0&&re.test(e.message));
const data=`闭=矩形(4,2).顶点
开=折线(点(0,0),点(1,0),点(3,0),点(6,0)).顶点
配对(a,b)=连(a,b)
差(a,b)=b.x-a.x
量(a,b,c)=c.x-a.x+b.x
`;
const get=(expr,prefix=data)=>G.compile(prefix+"结果="+expr,"结果").value;
const list=(expr,fn=x=>x)=>get(expr).items.map(fn);
const xs=expr=>list(expr,x=>x.p[0]);

assert(!G.ops.has("逐对"));
reject("结果=逐对(点(0,0),点(1,0))",/找不到名称/);
eq(xs("开[]"),[0,1,3,6]);
eq(xs("开[+1]"),[1,3,6]);
eq(xs("开[-1]"),[0,1,3]);
eq(xs("开［＋2］"),[3,6]);
eq(xs("开[-9]"),[]);
eq(xs("闭[-1]"),[-2,-2,2,2]);
eq(xs("闭[+5]"),[2,2,-2,-2]);
eq(list("差(开[],开[+1])"),[1,2,3]);
eq(list("差(b=开[],a=开[-1])"),[1,2,3]);
eq(list("量(开[-1],开[],开[+1])"),[4,8]);
eq(get("量(开[-1],开[],开[+1])").positions,[1,2]);
eq(list("连(闭[],闭[+1])",e=>e.length),[4,2,4,2]);
eq(list("连(闭[],上移(闭,2)[])",e=>e.length),[2,2,2,2]);
eq(list("连(闭[],上移(闭[],2))",g=>g.items.length),[4,4,4,4]);
eq(list("配对(闭[],闭[+1])",e=>e.length),[4,2,4,2]);
eq(list("连(开[],开[+1])",e=>e.length),[1,2,3]);
eq(list("连(开[],闭[])",e=>e.a[0]),[0,1,3,6]);
eq(list("点(开[].x*2,闭[].z)",p=>p.p[0]),[0,2,6,12]);
eq(list("木柱{高=开[].x+1}",v=>v.fields.高),[1,2,4,7]);
eq(list("木板{颜色=(松绿+蜜木)[]}",v=>v.parts[0].hue),[8,0]);
eq(list("花 在 开[]",x=>x.at[0]),[0,1,3,6]);
eq(xs("连(开[],开[+1]).中点"),[.5,2,4.5]);
eq(list("闭[].x + 闭[+1].x"),[0,4,0,-4]);
assert.equal(get("连(均布(圆(点(0,0),2),5)[],均布(圆(点(0,0),2),5)[+2])").items.length,5);
assert.equal(get("连(开[],闭[])").closed,false);
assert.equal(get("闭[]").closed,true);
assert.equal(get("木板 在 均布(闭.承载面.底边,0)[]").items.length,0);
assert.equal(get("连(均布(矩形(3,3).底边,1)[],点(0,0))").items.length,1);
reject(data+"结果=连(开[],正多边形(5,2).顶点[])",/等长/);
reject(data+"结果=点(0,0)[]",/方括号/);
for(const bad of ["[1]","[+1.5]","[+a]","[+]","[+9007199254740992]","[-1"])
  reject(data+"结果=开"+bad,/位置|整数|需要/);
reject(data+"结果=木板{宽=开[].x/0}",/除数/);
reject(data+"结果=开[].未知属性",/没有公开/);
reject(data+"结果=结果[]",/循环/);
reject("结果=花 在 均布(线段(点(1,1),点(4,1)), 6001)[]",/预算/);

// A marked parameter varies. The other argument, even a group, is shared.
const shared=get("记录(开[],矩形(3,3).顶点)",data+"记录(p,组)={返回 {位置=p, 集合=组}}\n");
assert.equal(shared.items[0].props.get("集合"),shared.items[3].props.get("集合"));
eq(get("列(开[],闭)",data+"列(p,组)=连(p,组)\n").items.map(g=>g.items.length),[4,4,4,4]);
eq(get("比(开[],点(0,0))",data+"比(a,b,c=a.x+1)=c\n").items,[1,2,4,7]);
const stations=`面=矩形(6,4).内部
装(p)=灯 贴 p
前=装(面.中心)
中=装(面.中心)
复制(x,物件)=物件
后=复制(面.顶点[],前)
`;
for(const order of ["中+后","后+中"]){
  const out=G.compile(stations+"main="+order);
  near(out.values.get("前").center,3);
  near(out.values.get("中").center,2.68);
  assert.equal(out.parts.length,5);
}
const empty=G.compile(`面=矩形(6,4).内部
空=均布(面.底边,0)
试验(x)=灯 贴 面.中心
先=试验(空[])
后=灯 贴 面.中心
main=先+后`);
near(empty.values.get("后").center,3);
assert.equal(empty.parts.length,1);
const conditional=`面=矩形(6,4).内部
空=均布(面.底边,0)
共享=灯 贴 面.中心
试验(x,y)=y
先=试验(空[],共享)
后=灯 贴 面.中心
main=先+后`;
near(G.compile(conditional).values.get("后").center,3);
near(G.compile(conditional+"+共享").values.get("后").center,2.68);

// Four independent queries, with two hits, one hit, no hit and one hit.
const intersections=`切线(x)=线段(点(x,-4),点(x,4))
位置=点(0,0)+点(1,0)+点(4,0)+点(-1,0)
裁片=矩形(4,4).内部-矩形(1,1).内部
线组=切线(位置[].x)
`;
const chunks=get("求交(线组[],裁片)",intersections);
eq(chunks.items.map(x=>G.geo.flat(x).length),[2,1,0,1]);
eq(chunks.positions,[0,1,2,3]);
assert.equal(chunks.items[3].a[0],-1);

load("construction");
load("examples");
const src=G.library.get("生成围合面").source;
assert(fs.readFileSync(path.join(__dirname,"../GENERATIVE-DESIGN.md"),"utf8").replace(/\r/g,"").includes(src));
assert(!G.ops.has("围面"));
const home=G.examples.杏子小屋;
const expected=G.compile(home);
assert.equal(expected.parts.length,216);
assert.equal(expected.contacts.length,813);
const area=f=>Math.abs(G.geo.area(f.pts.map(p=>G.geo.uv(f,p))));
near(expected.values.get("外墙区域").items.reduce((s,f)=>s+area(f),0),40.3125);
for(const change of ["旋转(木板{宽=4.5,厚=.15,深=3.5},30)","镜像(木板{宽=4.5,厚=.15,深=3.5})"]){
  const r=G.compile(home.replace("木板{宽=4.5, 深=3.5, 厚=0.15}",change));
  assert.equal(r.contacts.length,813);
  near(G.geo.dot(r.values.get("正门").host.n,r.values.get("小屋地板").top?.v??r.values.get("柱脚区域").v),1);
}
for(const n of [3,4,5,6,7,8,12,16]){
  const project=G.examples.围面试验.replace("边数=6","边数="+n);
  const out=G.compile(project),sides=out.values.get("玻璃安装面");
  assert.equal(sides.items.length,n);
  assert.equal(out.warnings.length,0);
  for(const f of sides.items){
    near(area(f),(6*Math.sin(Math.PI/n)-.25)*2.5);
    assert(G.geo.dot(G.geo.mean(f.pts),f.n)>0);
  }
}
// Tilted beams cut true profiles out of the span. Twisted axes are skew.
const slant=`底=矩形(4,4).内部
脚=内退(底,.2)
顶=上移(内退(脚,.5),2)
支撑=木梁 沿 连(脚.顶点,顶.顶点)
面组=围面(底,支撑,顶)
main=玻璃 铺 面组`;
const inclined=G.compile(slant);
const tilted=inclined.values.get("面组").items;
assert.equal(inclined.warnings.length,0);
assert.equal(tilted.length,4);
assert.equal(tilted[0].pts.length,6);
near(tilted[0].pts[0][0],1.8-.08*Math.SQRT2);
const outline=G.compile(slant.replace("围面(底,支撑,顶)","围面(底.轮廓,支撑,顶.轮廓)"));
eq(outline.values.get("面组").items.map(f=>f.pts),JSON.parse(JSON.stringify(tilted.map(f=>f.pts))));
const twist=G.compile(slant.replace("上移(内退(脚,.5),2)","旋转(上移(脚,2),10)"));
assert.equal(twist.warnings.length,4);
assert.equal(twist.parts.length,0);
eq(twist.values.get("面组").items.map(g=>g.items.length),[0,0,0,0]);
const open=`底=矩形(8,8).内部
路线=折线(点(-3,0),点(-1,0),点(1,1),点(3,1))
支=木柱{高=2} 在 路线.顶点
`;
assert.equal(get("围面(底,支,上移(底,2))",open).items.length,3);
const gap=`底=矩形(4,4).内部
顶=上移(底-移动(矩形(1,2).内部,0,0,2),2.5)
支=木柱 在 底.顶点
墙=围面(底,支,顶)
线=偏移(墙.底边,1)
main=灯 贴 均布(线,数量=2)`;
const hit=G.compile(gap);
assert.equal(hit.warnings.length,1);
assert.equal(hit.parts.length,6);
eq(hit.values.get("墙").items.map(x=>G.geo.flat(x).length),[1,1,0,1]);
assert.equal(hit.warnings[0].at,gap.indexOf("围面"));
const outer="框=矩形(3.25,2.5).内部\n切口=矩形(.25,2.5).内部\n净=框-移动(切口,1.625,0,0)-移动(切口,-1.625,0,0)\n";
near(get("净.宽",outer),3);
assert.equal(get("净.孔",outer).items.length,0);
assert.equal(G.compile(outer+"main=木板 铺 净").parts.length,12);
near(get("截面(木柱,平面(点(0,0),Z轴)).宽",""),.25);
assert.equal(G.compile(home+"\n生成柱间填充面()=苹果").parts.length,216);
assert.equal(get("围面(立柱组=支,上界=上移(底,2),下界=底)",open).items.length,3);

const previousCall="生成沿立柱依次围合的所有侧面(限定填充范围的底面=底,按路径排列的全部立柱=支,限定填充范围的顶面=上移(底,2))";
assert.equal(get(previousCall,open).items.length,3);

// The exact same source runs in an interpreter with an empty library.
G.library.clear();
assert(!G.library.size);
reject("结果=围面(苹果,木板,灯)",/找不到名称/);
const inline=G.compile(home+"\n"+src);
assert.equal(JSON.stringify(inline.parts),JSON.stringify(expected.parts));
assert.equal(JSON.stringify(inline.contacts),JSON.stringify(expected.contacts));
assert.equal(G.compile(G.examples.围面试验).parts.length,14);
assert.equal(G.compile(G.examples["杏子小屋·展开围面"]).contacts.length,813);
console.log("Guest relative positions, shared arguments, open spans and source-only enclosure passed");
