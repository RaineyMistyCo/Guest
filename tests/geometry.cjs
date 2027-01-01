// Geometry and component contracts. Exercise the public Guest syntax without Three.js.
"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict");
const env={};env.window=env;vm.createContext(env);
const load=name=>vm.runInContext(fs.readFileSync(path.join(__dirname,"../build",name+".js"),"utf8"),env,{filename:name});
for(const name of ["language","geometry","cut","matter","layout","relations","compiler"])load(name);
const G=env.GuestLang;
const read=(expr,source="")=>G.compile(source+"\n结果="+expr,"结果").value;
const fails=(fn,re)=>assert.throws(fn,e=>e instanceof G.Diagnostic&&re.test(e.message));
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+" != "+b);
const vector=(p,q)=>{assert.equal(p.length,q.length);p.forEach((x,i)=>near(x,q[i]));};
const area=f=>{
  const size=ps=>Math.abs(G.geo.area(ps.map(p=>G.geo.uv(f,p))));
  return size(f.pts)-f.holes.reduce((s,ps)=>s+size(ps),0);
};
const paved=r=>r.parts.reduce((s,p)=>s+p.profile.reduce((s,ps)=>s+G.geo.area(ps),0),0);

// Paths, regions and their genuine clipped chords.
const trap="轮廓(点(0,0),点(4,0),点(3,2),点(1,2))";
assert.equal(read(trap).kind,"path");
assert.equal(read(trap+".内部").kind,"face");
for(const expr of [trap+".横中线","取线("+trap+".内部,横向,1/2)","偏移("+trap+".底边,1)"]){
  const e=read(expr);
  vector(e.a,[.5,0,1]);vector(e.b,[3.5,0,1]);
}
near(read("取线("+trap+",纵向,1/3)").a[0],4/3);
near(read("取线(圆(点(0,0),2),方向(1,1),.5)").length,4);
near(read("取线(矩形(2,2),方向(1,0,1),.5)").length,Math.sqrt(8));
near(read("旋转("+trap+",45,轴=X轴).横中线").length,3);
fails(()=>read("取线(矩形(1,1),Y轴,.5)"),/平面/);
fails(()=>read("取线(矩形(1,1),纵向,2)"),/比例/);
const u="轮廓(点(0,0),点(4,0),点(4,4),点(3,4),点(3,1),点(1,1),点(1,4),点(0,4))";
vector(read(u+".横中线").items.map(e=>e.length),[1,1]);
const frame="甲=矩形(4,4).内部\n乙=矩形(1,1).内部\n丙=甲-乙\n丁=内退(丙,.1)\n";
const inset=read("丁",frame);
assert.equal(inset.holes.length,1);
near(area(inset),13);
near(paved(G.compile(frame+"main=木板 铺 丁")),13);
vector(read("丁.横中线",frame).items.map(e=>e.length),[1.3,1.3]);
vector(read("丁.孔",frame).items.map(area),[1.44]);
near(read("内退(甲-圆(点(0,0),.5).内部,.1).孔",frame).items[0].circle,.6);
assert.equal(read("内退(丙,-.6)",frame).holes.length,0);
assert.equal(read("内退(丙,1)",frame).items.length,0);
assert.equal(read("内退(甲-(乙+移动(乙,1.1,0,0)),.15)",frame).holes.length,1);
near(area(read("求交(丙,矩形(3,3).内部)",frame)),8);
near(area(read("甲-丙",frame)),1);
near(area(read("截面(整片(木板) 铺 丙,平面(点(0,-.08,0),Y轴))",frame)),15);
const platform="截面(木板 铺 矩形(6,6).内部,平面(点(0,-.08,0),Y轴))";
near(read("偏移("+platform+".底边,1)").length,6);
vector(read("偏移("+platform+".底边,1).中点").p,[0,-.08,-2]);
near(area(read("求交(木板{宽=3,厚=.2,深=3},乙)",frame)),1);
assert.equal(read("截面(木柱,平面(点(0,1,0),Y轴))").pts.length,18);
near(read("截面(甲,平面(点(0,0),Z轴))",frame).length,4);
near(read("求交(甲,旋转(乙,90,轴=X轴))",frame).length,1);
vector(read("求交(甲.横中线,乙.纵中线)",frame).p,[0,0,0]);
near(read("延伸(线段(点(0,0),点(1,0)),甲)",frame).length,2);
near(area(read("延伸(甲,平面(点(0,3),Z轴),边=甲.顶边)",frame)),20);
near(area(read("修剪(丙,平面(点(0,0),X轴))",frame)),7.5);
near(read("修剪(线段(点(-5,0),点(5,0)),甲)",frame).length,4);
vector(read("投影(点(1,2,3),平面(点(0,0),Y轴))").p,[1,0,3]);
near(area(read("填面(甲.边,乙.轮廓)",frame)),15);
fails(()=>read("填面(折线(点(0,0),点(2,0),点(0,1)))"),/闭合/);
const sail="放样(线段(点(0,0),点(2,0)),点(0,3,0))";
near(area(read(sail).items[0]),3);
const shade="罩=放样(正多边形(8,3),上移(正多边形(8,2),2))";
assert.equal(read("罩",shade).items.length,8);
assert.equal(read("朝向(罩,方向(1,0,1))",shade).items.length,2);
const sheet="放样(折线(点(0,0),点(0,2),点(1,3)),折线(点(2,0),点(2,1,2),点(4,1,4)))";
assert.equal(read(sheet).items.length,3);
assert(G.compile("main=玻璃 铺 "+sheet).parts.length>=3);
const shell="壳=放样(矩形(4,2),上移(矩形(4,2),2))";
vector(read("朝向(壳,Z轴)",shell).n,[0,0,1]);
vector(read("旋转(壳,90).前",shell).n,[1,0,0]);
vector(read("最接近(壳,点(0,1,5))",shell).n,[0,0,1]);
vector(read("最远离(壳,点(0,1,5))",shell).n,[0,0,-1]);
assert.equal(read("平行于(壳,壳.前)",shell).items.length,2);
assert.equal(read("垂直于(壳,壳.前)",shell).items.length,2);
assert.equal(read("平行于(甲.边,平面(点(0,0),Y轴))",frame).items.length,4);

// Assembly and body features use the same pose. A world box is explicitly requested.
const plank="木板{宽=2,厚=.2,深=1}";
vector(read("朝向(木板.顶面+木板.底面,方向(0,-1,0))").n,[0,-1,0]);
const feet=read("木柱{高=1} 在 内退(木板{宽=4,厚=.2,深=4}.底面,.1).顶点");
near(G.bounds(G.matter.collect(feet)).max[1],1);
const lights=read("灯 贴 均布(偏移(木板{宽=4,厚=.2,深=4}.底面.底边,2),数量=3)");
near(G.bounds(G.matter.collect(lights)).max[1],0);
near(G.bounds(G.matter.collect(lights)).min[1],-.54);
const panel=read("木板{宽=.65,厚=1.05,深=.15} 贴 旋转(矩形(3,3).内部,-90,轴=X轴).底边.中点");
near(G.bounds(panel.parts).size[1],1.05);
near(G.bounds(panel.parts).size[2],.15);
const two=read("灯 贴 均布(丙.横中线,数量=2)",frame);
assert.equal(two.items.length,2);
vector(two.items.map(obj=>obj.at[0]),[-1.25,1.25]);
for(const raw of [plank,"装件("+plank+",点(0,0))"]){
  const board="旋转("+raw+",90,轴=Z轴)";
  for(const prop of ["顶端","顶面.中心","局部包围盒.顶面.中心"])
    vector(read(board+"."+prop).p,[-.2,0,0]);
  vector(read(board+".世界包围盒.顶面.中心").p,[-.1,1,0]);
  near(read("极点("+board+",Y轴)").p[1],1);
}
const custom=`片() = {
  框=矩形(1,1)
  板=整片(木板) 铺 框.内部
  返回 {
    实体=板
    基准=框.底边.中点
    外缘=框
    任意名=框.内部
    末端=框.顶边.中点
    转轴=框.左边
    朝向标记=X轴
    尺寸=1
    包络=板.局部包围盒
  }
}
面=旋转(矩形(6,4).内部,90,轴=X轴)
基线=偏移(面.底边,1)
布置(墙)=片() 贴 均布(偏移(墙.底边,1),数量=2)
`;
assert.equal(read("片()",custom).entity,"assembly");
assert.equal(read("片().实体",custom).entity,"body");
vector(read("上移(旋转(片(),90),3).末端",custom).p,[.5,3,0]);
vector(read("镜像(片()).转轴",custom).a,[.5,0,.5]);
vector(read("移动(片(),1,2,3).包络.顶面.中心",custom).p,[1,2,3]);
near(read("旋转(片(),90).朝向标记.z",custom),-1);
vector(read("旋转(片().末端,90,轴=片().转轴)",custom).p,[-.5,-.5,.5]);
vector(read("旋转(点(1,0,0),120,轴=方向(1,1,1))").p,[0,1,0]);
vector(read("旋转(点(1,0,0),0,轴=方向(1,1,1))").p,[1,0,0]);
near(read("上移(片(),1).尺寸",custom),1);
vector(read("(片() 在 点(2,3,4)).末端",custom).p,[2,3,5]);
vector(read("上移(数据(),3).中心","数据()={返回 {中心=点(0,0)}}").p,[0,3,0]);
fails(()=>read("片()","片()={返回 {a=1,a=2}}"),/重复/);
for(const placement of ["片() 贴 均布(基线,数量=2)","布置(面)"]){
  const src=custom+"列="+placement+"\n";
  near(paved(G.compile(src+"main=木板 铺 (面-列.外缘.内部)")),22);
  const cut=read("面-列.任意名",src);
  assert.equal(cut.holes.length,2);
  vector(read("列.末端",src).items.map(v=>v.p[1]),[0,0]);
}
const legacy="装件(木板,点(0,0),矩形(1,1).内部) 贴 面.中心";
near(paved(G.compile(custom+"旧="+legacy+"\nmain=木板 铺 (面-旧.洞口)")),23);
const line="列=片() 贴 均布(基线,数量=1)\n",single="单=片() 贴 基线.中点\n";
for(const order of [line+single,single+line]){
  const out=G.compile(custom+order+"main=单+列").values;
  const before=order.startsWith(line);
  near(out.get("单").center,before?2:3);
  near(out.get("列").items[0].center,before?3:1.25);
}
assert.equal(read("连(均布(甲.底边,2)[],均布(甲.顶边,2)[])",frame).items.length,2);

// Process descriptors can be reused by stock with a different name and mesh.
const pathExpr=" 沿 线段(点(0,0),点(2.5,0))";
assert.equal(read("木条"+pathExpr).parts.length,1);
assert.equal(read("木条{材料=瓦片}"+pathExpr).parts.length,3);
const spec=G.materials.get("木条"),original=spec.process;
spec.process={...original,path:"segment",datum:"base",offset:.2};
const run=read("木条"+pathExpr);
vector(run.parts.map(p=>p.dims[0]),[1,1,.5]);
near(run.parts[0].m[7],.2);
spec.process=original;

// No construction vocabulary is needed by the core. The library is replaceable.
assert(!G.ops.has("围面"));
load("construction");
assert(!G.ops.has("围面"));
assert(G.library.get("生成围合面").source.includes("立柱组[+1]"));
near(area(read("围面(甲)","围面(x)=x\n"+frame)),16);
const tilted=`底=矩形(4,4).内部
脚=内退(底,.2)
顶=上移(内退(脚,.5),2)
支撑=木梁 沿 连(脚.顶点,顶.顶点)
面组=围面(底,支撑,顶)
main=玻璃 铺 面组`;
for(const src of [tilted,tilted.replace("木梁 沿 ",""),tilted.replace("内退(脚,.5)","脚")
  .replace("木梁 沿 连(脚.顶点,顶.顶点)","装件(木柱{高=2}+木柱{直径=.1,高=2},点(0,0)) 在 脚.顶点")]){
  const result=G.compile(src);
  assert.equal(result.warnings.length,0);
  assert.equal(result.values.get("面组").items.length,4);
}
console.log("Guest geometry, selection, exported frames, placement and processes passed");
