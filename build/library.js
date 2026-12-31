(() => {
  "use strict";
  const G=GuestLang,legacy=G.v1.store;
  // Use the same local storage namespace. The version belongs to the project,
  // including copies embedded in the land, never to the enclosing collection.
  const {read,write,id,upgrade}=legacy;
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
    const v=upgrade(p);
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
