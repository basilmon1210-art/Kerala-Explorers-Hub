// Use a separate, protected working directory for the JSON reference snapshot.
// This tool never calls a provider or deletes files.
import {readFileSync,readdirSync,statSync} from "node:fs";
import {join} from "node:path";
const [snapshot,checkout]=process.argv.slice(2);
if(!snapshot||!checkout)throw Error("Expected a reference JSON file and a full GitHub asset checkout");
const refs=JSON.parse(readFileSync(snapshot,"utf8"));
if(!refs||typeof refs!=="object"||Object.keys(refs).length===0)throw Error("Empty reference inventory");
const text=JSON.stringify(refs);
for(const dir of ["site","categories","subcategories","destinations"]){
 const base=join(checkout,"public","uploads",dir);
 for(const file of readdirSync(base,{withFileTypes:true})){
  if(!file.isFile()||!/^([a-z0-9]+)-[a-f0-9]{12}\.(jpg|jpeg|png|webp)$/.test(file.name))continue;
  const created=parseInt(file.name.split("-")[0],36);
  if(!Number.isSafeInteger(created)||created<1577836800000||created>Date.now()-30*86400000)continue;
  if(!text.includes(file.name))console.log(JSON.stringify({review:join("public","uploads",dir,file.name),bytes:statSync(join(base,file.name)).size}));
 }
}
