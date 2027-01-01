/* An invitation is a portable, read-only snapshot. Local ids, unrelated
   districts, the draft, the library and free-island placements stay private. */
(() => {
  "use strict";
  const G=GuestLang,T=G.town,S=G.store;
  const count=T.doors.length;
  const slot=(i,n=count)=>Number.isInteger(i)&&i>=0&&i<n;
  function projectData(p){
    if(!S.valid(p)||p.version!==G.version)throw Error("请使用 Guest "+G.version+" 的作品");
    return {name:p.name,seed:p.seed,source:p.source,version:p.version};
  }
  function residence(value){
    if(value===null)return null;
    if(!value||typeof value.name!=="string"||!value.name.trim()||value.name.length>16||
      typeof value.note!=="string"||value.note.length>72||
      !slot(value.roof,T.roofs.length)||!slot(value.garden,T.gardens.length))
      throw Error("门牌资料不完整");
    const r={name:value.name.trim(),note:value.note.trim(),roof:value.roof,garden:value.garden};
    if(value.gift!==undefined){
      if(typeof value.gift!=="string"||!Object.hasOwn(T.gifts,value.gift))throw Error("不认识这份纪念品");
      r.gift=value.gift;
    }
    if(value.project)r.project=projectData(value.project);
    return r;
  }
  function district(plots=Array(count).fill(null)){
    if(!Array.isArray(plots)||plots.length!==count)throw Error("街区门牌数量不符");
    return {id:S.id(),plots:plots.map(residence)};
  }
  const first=()=>({districts:[district()],active:0});
  function validBook(b){
    return Array.isArray(b?.districts)&&slot(b.active,b.districts.length)&&b.districts.every(d=>
      typeof d?.id==="string"&&Array.isArray(d.plots)&&d.plots.length===count);
  }
  function book(){
    const key="town-v1";
    let stored=S.read(key,null);
    if(stored!==null&&!validBook(stored))throw Error("门牌簿无法读取，已保留原记录");
    let state=stored??first();
    function write(districts,active){
      if(JSON.stringify(S.read(key,null))!==JSON.stringify(stored))
        throw Error("另一页改过门牌簿，请刷新后再试");
      const next={districts,active};
      if(!S.write(key,next))throw Error("无法保存，请检查浏览器的本地存储空间");
      state=stored=next;
    }
    return {
      get all(){return state.districts;},
      get active(){return state.active;},
      get current(){return state.districts[state.active];},
      use(index){
        if(!slot(index,state.districts.length))throw Error("找不到这个街区");
        write(state.districts,index);
      },
      add(plots){write([...state.districts,district(plots)],state.districts.length);},
      set(i,record){
        if(!slot(i))throw Error("找不到这扇门");
        const d=this.current;
        const updated={...d,plots:d.plots.map((v,j)=>j===i?residence(record):v)};
        write(state.districts.map(b=>b===d?updated:b),state.active);
      }
    };
  }

  const limit=480000;
  async function through(bytes,stream){
    const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const chunks=[];
    let size=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>limit){await reader.cancel();throw Error("邀请内容过长");}
      chunks.push(value);
    }
    const result=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
    return result;
  }
  async function pack(plots,focus){
    if(!slot(focus))throw Error("请选择一个门牌");
    const data=JSON.stringify([1,focus,district(plots).plots]);
    let bytes=new TextEncoder().encode(data),tag="a";
    if(bytes.length>limit)throw Error("小镇源码过长，无法制作邀请");
    if(typeof CompressionStream!=="undefined"&&bytes.length>140){
      bytes=await through(bytes,new CompressionStream("gzip"));tag="z";
    }
    if(bytes.length>72000)throw Error("邀请链接过长，请精简自建房屋的源码");
    let text="";
    for(const n of bytes)text+=String.fromCharCode(n);
    return "#visit="+tag+btoa(text).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  }
  async function unpack(hash){
    if(hash.length>96008||!/^#visit=[az][\w-]+$/.test(hash))throw Error("邀请链接不完整");
    const raw=atob(hash.slice(8).replaceAll("-","+").replaceAll("_","/"));
    let bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    if(hash[7]==="z")bytes=await through(bytes,new DecompressionStream("gzip"));
    const [version,focus,plots]=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if(version!==1||!slot(focus))throw Error("邀请版本不符");
    return {focus,plots:district(plots).plots};
  }
  Object.assign(T,{book,pack,unpack,projectData});
})();
