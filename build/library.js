(() => {
  "use strict";
  const G=GuestLang,legacy=G.v1.store;
  // Use the same local storage namespace. The version belongs to the project,
  // including copies embedded in the land, never to the enclosing collection.
  const {write,id,upgrade}=legacy;
  // Migrate only the retired syntax in persisted 0.3 projects. No fallback
  // operator in the compiler, and no edits to user definitions or comments.
  function migrate(p){
    if(p?.version!==G.version||!p.source?.includes("逐对"))return p;
    const {source}=p,edits=[];
    try{
      const {defs,tokens}=G.parse(source);
      if(defs.has("逐对"))return p;
      const offsets=new Map(tokens.map((t,i)=>[t.start,i]));
      for(const d of defs.values()){
        for(const expr of [d.body,...d.params.map(x=>x.fallback),...[...d.locals.values()].map(x=>x.body)]){
          G.walk(expr,n=>{
            if(n.kind!=="call"||n.name!=="连"||n.args.length!==1)return;
            let pair=n.args[0].expr;
            while(pair.kind==="group")pair=pair.inner;
            if(pair.kind!=="call"||pair.name!=="逐对"||pair.args.length!==2)return;
            // Drop only wrapper tokens. Keep whitespace, comments, names
            // of arguments and their order even in a multiline expression.
            for(let i=offsets.get(n.start)+2;tokens[i].start<pair.args[0].start;i++)
              edits.push([tokens[i],""]);
            for(let i=offsets.get(n.end-1)-1;tokens[i].start>=pair.args[1].expr.end;i--)
              edits.push([tokens[i],""]);
            for(const {expr:{start,end}} of pair.args){
              edits.push([{start,end:start},"("],[{start:end,end},")[]"]);
            }
          });
        }
      }
      return edits.length?{...p,source:G.patch(source,edits)}:p;
    }catch{return p;}
  }
  function read(key,fallback){
    const value=legacy.read(key,fallback);
    if(key==="draft")return migrate(value);
    if(!Array.isArray(value))return value;
    if(key==="library")return value.map(migrate);
    if(key==="land")return value.map(s=>({...s,project:migrate(s.project)}));
    return value;
  }
  function valid(p){
    return !!p&&(p.version===undefined||p.version===1||p.version===G.version)&&
      legacy.valid({...p,version:1});
  }
  function example(name){
    return {name,source:G.examples[name],seed:617,version:G.version,id:id()};
  }
  function link(path,{name,source,seed,placement,version}){
    return path+"#copy="+encodeURIComponent(JSON.stringify({name,source,seed,placement,version:version??1}));
  }
  function copy(p){
    const v=migrate(upgrade(p));
    if(!valid(v))throw Error("无法读取作品或版本不受支持");
    return {name:v.name,source:v.source,seed:v.seed,id:id(),version:v.version??1,
      placement:typeof v.placement==="string"?v.placement:undefined};
  }
  function incoming(){
    if(!location.hash.startsWith("#copy="))return;
    try{return copy(JSON.parse(decodeURIComponent(location.hash.slice(6))));}
    catch{return null;}
  }
  G.store={read,write,id,valid,example,link,copy,incoming};
  G.compileProject=(project,entry="main")=>project.version===G.version
    ?G.compile(project.source,project.seed,entry)
    :G.v1.compile(project.source,project.seed);
})();
