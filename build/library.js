(() => {
  "use strict";
  const G=GuestLang;
  const prefix="guest.build.v1.";
  const state=new Map();
  // Upgrade only saved v1 recipes that actually called the former built-in.
  // Keep the generated definitions visible and editable, even in old drafts.
  function upgrade(p){
    if(!valid(p)||!p.source.includes("屋顶"))return p;
    let defs;
    try{defs=G.parse(p.source).defs;}catch{return p;}
    if(defs.has("屋顶"))return p;
    const changes=[];
    for(const def of defs.values()){
      if(def.params.includes("屋顶"))continue;
      G.walk(def.body,n=>{
        if(n.kind!=="call"||n.name!=="屋顶")return;
        const args=n.args.map(a=>p.source.slice(a.start,a.end));
        changes.push([n,"屋顶("+args.concat(["5","1.45","4","赤陶"].slice(args.length)).join(", ")+")"]);
      });
    }
    if(!changes.length)return p;
    let recipe=G.roofRecipe;
    for(const name of ["瓦面","半坡","山墙"]){
      let next=name;
      while(defs.has(next))next+="_";
      recipe=recipe.replaceAll(name,next);
    }
    return {...p,source:recipe+"\n"+G.patch(p.source,changes)};
  }
  function read(key,fallback) {
    try {
      const text=localStorage.getItem(prefix+key);
      const value=text?JSON.parse(text):fallback;
      if(key==="draft")return upgrade(value);
      if(key==="library")return value.map(upgrade);
      if(key==="land")return value.map(slot=>({...slot,project:upgrade(slot.project)}));
      return value;
    } catch {return state.get(key)??fallback;}
  }
  function write(key,value) {
    state.set(key,value);
    try {
      localStorage.setItem(prefix+key,JSON.stringify(value));
      return true;
    } catch {return false;}
  }
  const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  function valid(p) {
    return p&&typeof p.source==="string"&&p.source.length<=32000&&
      typeof p.name==="string"&&p.name.length<=48&&Number.isSafeInteger(p.seed)&&
      (!p.version||p.version===1);
  }
  function example(name) {
    return {name,source:G.examples[name],seed:617,version:1,id:id()};
  }
  // One explicitly requested copy crosses between file:// storage scopes.
  // Imported data is a draft, never a write into a user's land.
  function link(path,p) {
    return path+"#copy="+encodeURIComponent(JSON.stringify({
      name:p.name,source:p.source,version:1,seed:p.seed,placement:p.placement
    }));
  }
  function incoming(){
    if(!location.hash.startsWith("#copy="))return;
    try {
      const value=upgrade(JSON.parse(decodeURIComponent(location.hash.slice(6))));
      if(valid(value))return {name:value.name,source:value.source,seed:value.seed,id:id(),version:1,
        placement:typeof value.placement==="string"?value.placement:undefined};
    } catch { /* Report an invalid copy instead of changing the current work. */ }
    return null;
  }
  // Copy dependencies with fresh names. Existing projects and saved copies remain independent.
  function include(project,other) {
    const base=G.compile(project.source,project.seed);
    const {source,defs}=G.compile(other.source,other.seed);
    const names=new Map();
    function unique(key){
      let name=key,i=1;
      while(G.reserved(name)||base.defs.has(name)||defs.has(name)||[...names.values()].includes(name)) name=key+(++i);
      return name;
    }
    let title=other.name.replace(/[^\p{L}\p{N}_]/gu,"");
    if(!/^[\p{L}_]/u.test(title))title="作品"+title;
    names.set("main",unique(title));
    for(const key of defs.keys())if(key!=="main")names.set(key,unique(names.get("main")+"_"+key));
    let text="";
    for(const def of defs.values()){
      const changes=[];
      G.walk(def.body,node=>{
        if(node.kind==="call"&&!def.params.includes(node.name)&&names.has(node.name)){
          changes.push([{start:node.start-def.body.start,end:node.start-def.body.start+node.name.length},names.get(node.name)]);
        }
      });
      text+=names.get(def.name)+"("+def.params.join(", ")+") = "+
        G.patch(source.slice(def.body.start,def.body.end),changes)+"\n";
    }
    return {text,name:names.get("main")};
  }
  G.store={read,write,valid,example,link,incoming,id,include,upgrade};
})();
