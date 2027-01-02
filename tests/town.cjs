"use strict";
// Run with node tests/town.cjs. Use the live DSL rather than a fixture mesh.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict");
const file=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
const data=new Map();
const env={console,Blob,CompressionStream,DecompressionStream,TextDecoder,TextEncoder,atob,btoa,
  localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
env.window=env;
vm.createContext(env);
for(const [,src] of file("index.html").matchAll(/<script defer src="\.\/(.*?)\.js\?/g)){
  if(!/objects|view|sea|village|guest/.test(src))vm.runInContext(file(src+".js"),env,{filename:src});
}
const G=env.GuestLang,T=G.town,S=G.store;
const plain=v=>JSON.parse(JSON.stringify(v));
const a=T.assemble();
const atlas=G.compile(T.atlas);
assert.equal(atlas.warnings.length,0);
for(const place of [...T.doors,...T.sites.filter(s=>s.x||s.z)]){
  const props=atlas.values.get(place.name).props;
  assert.deepEqual(plain(props.get("落点").p),[place.x,place.y,place.z]);
  assert.equal(props.get("方向角"),place.angle);
}
assert.equal(T.doors.length,7);
const sizes=T.shores.map(name=>G.geo.area(atlas.values.get(name).pts.map(([x,y,z])=>[x,z])));
assert.equal(sizes.length,6);
assert.ok(sizes[0]+sizes[1]>2200&&sizes.reduce((a,b)=>a+b)>3300);
assert.ok(T.doors.every(d=>d.scale>=1.4));
for(const [i,d] of T.doors.entries()){
  for(const other of T.doors.slice(i+1))assert.ok(Math.hypot(other.x-d.x,other.z-d.z)>11);
}
assert.equal(a.district.size,T.sites.length+15);
assert.deepEqual(plain(a.actors.map(v=>v.key)),["mill","sail","boat","hour","minute"]);
assert.ok(a.actors.every(v=>v.local.length>0));
const hands=a.actors.slice(-2);
assert.deepEqual(hands[0].basis,hands[1].basis);
for(const hand of hands){
  assert.equal(hand.local.length,1);
  assert.ok(Number.isFinite(hand.rest));
}
const decks=[...a.district.values()].filter(d=>d.deck);
assert.equal(decks.length,7);
for(const d of decks){
  assert.ok(!a.onLand(d.x,d.z),d.name);
  for(const sign of [-1,1]){
    const end=T.origin({...d,scale:1},sign*(d.deck[0]/2-.3),0);
    assert.ok(a.onLand(end.x,end.z),d.name+" must reach both banks");
  }
}
assert.ok(a.parts.every((p,i)=>p.id===i&&p.m.every(Number.isFinite)&&a.district.has(p.root)));
for(const site of a.district.values()){
  const p={name:site.name,seed:617,source:site.source,version:G.version};
  assert.ok(S.valid(p),site.name+" should fit in one studio project");
  const model=G.compileProject(S.copy(p));
  if(!site.deck&&!["dock","coast","sail","boat","grass"].includes(site.key)){
    assert.ok(site.parts.every(p=>a.onLand(p.m[3],p.m[11])),site.name+" extends offshore");
  }
  assert.equal(model.parts.length,site.parts.length);
  assert.equal(model.warnings.length,0,site.name);
}
assert.ok(G.compile(T.courier).parts.length>0);
const paths=T.paths(a);
function connects(from,to){
  const path=paths.route(from,to);
  assert.ok(path.length);
  let p=from;
  for(const point of path){
    assert.ok(Math.hypot(point.x-p.x,point.z-p.z)<.5);
    assert.ok(paths.floor(point.x,point.z)>=0);
    p=point;
  }
  assert.ok(Math.hypot(to.x-p.x,to.z-p.z)<.34,JSON.stringify(to));
  return path;
}
const start=T.start;
assert.ok(paths.floor(start.x,start.z)>=0);
const crosses=(path,d)=>path.some(p=>T.onDeck(d,p.x,p.z)&&!a.onLand(p.x,p.z));
for(const d of decks)connects(start,d);
for(const [building,bridge] of [["hall","westBell"],["stars","starWay"],["lodge","sailWay"],["glasshouse","glassWay"]]){
  const path=connects(start,T.entrance(a,a.district.get(building)));
  assert.ok(crosses(path,a.district.get(bridge)),building);
}
const loop=connects(T.entrance(a,a.district.get("hall")),T.origin(T.doors[4],0,3.83));
assert.ok(crosses(loop,a.district.get("eastBell")));
for(const [i,d] of T.doors.entries()){
  assert.ok(a.onLand(d.x,d.z));
  const path=connects(start,T.origin(d,0,3.83));
  if(d.x>7)assert.ok(decks.slice(0,2).some(bridge=>crosses(path,bridge)));
  const house=G.compile(T.cottage(i));
  assert.ok(house.parts.length>300);
  assert.deepEqual(plain(T.fit(house)),plain(G.shift()));
  for(const roof of T.roofs.keys())assert.ok(G.compile(T.cottage(i,roof)).parts.length);
}
connects(start,T.entrance(a,a.district.get("dock")));
assert.ok(paths.floor(7,-2)<0);
const r={name:"阿杏",note:"花开了 🌸",garden:0,roof:2,gift:"mill"};
for(const gift of Object.keys(T.gifts))for(const garden of T.gardens.keys())
  assert.ok(G.compile(T.yard({...r,gift,garden})).parts.length>G.compile(T.yard({...r,note:"",gift:null,garden})).parts.length);
const project={name:"自己的房子",version:"0.4",seed:313,source:"main = 木板{宽=48, 颜色=樱粉}"};
const adapted=T.assemble([{...r,project}]);
assert.ok(G.bounds(adapted.district.get("home0").parts).size[0]<7*T.doors[0].scale);
assert.throws(()=>T.fit({box:{size:[1,1,1]},parts:Array(1201)}),/1200/);
assert.throws(()=>T.fit({box:{size:[1,1,1]},parts:[]}),/1200/);
const book=T.book(),stale=T.book();
book.set(2,r);
assert.throws(()=>stale.add(),/另一页/);
assert.throws(()=>book.set(7,r));
book.set(3,{...r,project:{...project,placement:"private",extra:"hidden"}});
book.add();
assert.equal(book.all.length,2);
assert.equal(book.current.plots[2],null);
book.use(0);
assert.deepEqual(plain(T.book().current.plots[2]),r);
assert.deepEqual(plain(book.current.plots[3].project),project);
const saved=plain(book.current.plots);
(async()=>{
  const fragment=await T.pack(saved,3);
  assert.ok(fragment.startsWith("#visit=z"));
  const result=await T.unpack(fragment);
  assert.deepEqual(plain(result),{focus:3,plots:saved});
  assert.ok(T.assemble(result.plots).parts.length>0);
  book.add(result.plots);
  book.set(3,null);
  assert.deepEqual(plain(book.all[0].plots),saved);
  const empty=Array(7).fill(null);
  assert.deepEqual(plain(await T.unpack(await T.pack(empty,0))),{focus:0,plots:empty});
  for(const invalid of ["#visit=","#visit=znot_gzip","#visit=a"+btoa("[1,90,[]]").replace(/=+$/,""),"#visit=a"+"a".repeat(97000)])
    await assert.rejects(T.unpack(invalid));
  for(const invalid of [{garden:3},{name:" "},{gift:"constructor"},{note:7},{project:{...project,version:1}}])
    await assert.rejects(T.pack([{...r,...invalid},...empty.slice(1)],0));
  console.log("Town checks passed: "+a.parts.length+" parts, six islands, seven editable homes, seven bridges, gifts, storage and invitations");
})().catch(e=>{console.error(e);process.exitCode=1;});
