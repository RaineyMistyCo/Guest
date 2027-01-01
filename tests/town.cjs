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
assert.equal(a.district.size,T.sites.length+15);
assert.deepEqual(plain(a.actors.map(v=>v.key)),["mill","sail","boat"]);
assert.ok(a.actors.every(v=>v.local.length>0));
assert.ok(!a.onLand(5,1)&&!a.onLand(5,-4.35));
assert.ok(a.parts.every((p,i)=>p.id===i&&p.m.every(Number.isFinite)&&a.district.has(p.root)));
for(const site of a.district.values()){
  const p={name:site.name,seed:617,source:site.source,version:G.version};
  assert.ok(S.valid(p),site.name+" should fit in one studio project");
  const model=G.compileProject(S.copy(p));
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
const start={x:-4,z:2.33};
for(const [i,d] of T.doors.entries()){
  assert.ok(a.onLand(d.x,d.z));
  const path=connects(start,T.origin(d,0,3.83));
  if(d.x>7)assert.ok(path.some(p=>p.x>=5&&p.x<=6&&(Math.abs(p.z-1)<.53||Math.abs(p.z+4.35)<.58)));
  const house=G.compile(T.cottage(i));
  assert.ok(house.parts.length>300);
  assert.deepEqual(plain(T.fit(house)),plain(G.shift()));
  for(const roof of T.roofs.keys())assert.ok(G.compile(T.cottage(i,roof)).parts.length);
}
connects(start,{x:-1.5,z:17});
connects({x:1,z:-4.3},{x:9,z:-4.3});
assert.ok(paths.floor(5,-2)<0);
const r={name:"阿杏",note:"花开了 🌸",garden:0,roof:2,gift:"mill"};
for(const gift of Object.keys(T.gifts))for(const garden of T.gardens.keys())
  assert.ok(G.compile(T.yard({...r,gift,garden})).parts.length>G.compile(T.yard({...r,note:"",gift:null,garden})).parts.length);
const project={name:"自己的房子",version:"0.4",seed:313,source:"main = 木板{宽=48, 颜色=樱粉}"};
const adapted=T.assemble([{...r,project}]);
assert.ok(G.bounds(adapted.district.get("home0").parts).size[0]<7);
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
  console.log("Town checks passed: "+a.parts.length+" parts, seven editable homes, walkways, gifts, storage and invitations");
})().catch(e=>{console.error(e);process.exitCode=1;});
