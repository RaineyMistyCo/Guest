import {build} from "esbuild";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
const output="../vendor/guest-editor.min.js";
const {metafile}=await build({entryPoints:["editor.js"],bundle:true,minify:true,format:"iife",target:"es2022",charset:"utf8",legalComments:"inline",
  banner:{js:"/* Guest editor · build from ide/editor.js · licenses in LICENSE.editor.txt */"},outfile:output,metafile:true});
const packages=new Set(Object.keys(metafile.inputs).map(p=>p.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
const notices=[];
for(const name of [...packages].sort()){
  const dir="node_modules/"+name+"/";
  const license=["LICENSE","LICENSE.md","LICENSE.txt"].find(file=>existsSync(dir+file));
  if(!license)throw new Error("Missing license for "+name);
  const pkg=JSON.parse(readFileSync(dir+"package.json","utf8"));
  notices.push(name+" "+pkg.version+"\n\n"+readFileSync(dir+license,"utf8").trim());
}
writeFileSync("../vendor/LICENSE.editor.txt",notices.join("\n\n----------------\n\n")+"\n");
console.log("Bundled "+packages.size+" dependencies and license notices.");
