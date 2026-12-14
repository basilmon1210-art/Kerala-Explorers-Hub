import { buildSeed } from "./seed-rows.mjs";
import { encodeFields } from "../src/lib/firebase/codec.ts";

const docs = buildSeed();
const counts = docs.reduce((a, d) => ((a[d.collection] = (a[d.collection] ?? 0) + 1), a), {});
console.log("Parsed seed:", counts);

const args=process.argv.slice(2);
if(args.some(a=>!["--dry-run","--plan","--apply","--replace"].includes(a)))throw Error("Unknown flag");
const apply=args.includes("--apply"),replace=args.includes("--replace");
if(args.includes("--dry-run")){console.log("Offline validation only. Use --plan for record decisions.");process.exit(0);}
if(apply&&args.includes("--plan"))throw Error("Choose one mode");

const { SignJWT, importPKCS8 } = await import("jose");
const { FIREBASE_PROJECT_ID: pid, FIREBASE_CLIENT_EMAIL: email } = process.env;
const pem = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
if (!pid || (!emulator && (!email || !pem))) {
  console.error("Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (or FIRESTORE_EMULATOR_HOST).");
  process.exit(1);
}

if(!/^[a-z0-9-]+$/.test(pid)||emulator&&!/^(localhost|127[.]0[.]0[.]1):[0-9]+$/.test(emulator))throw Error("Check project or emulator host");
if(apply && process.env.KEH_CONFIRM_SEED!==pid)throw Error("Set KEH_CONFIRM_SEED to the exact project ID");
if(apply && !emulator && process.env.KEH_ALLOW_REMOTE_SEED!=="CREATE-"+pid)throw Error("Remote writes disabled");
if(apply && replace && process.env.KEH_REPLACE_SEED!=="REPLACE-"+pid)throw Error("Replacement not authorized");
async function token() {
  if (emulator) return "owner";
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(email).setSubject(email)
    .setAudience("https://oauth2.googleapis.com/token").setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(await importPKCS8(pem, "RS256"));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
  return (await res.json()).access_token;
}

const root = emulator ? `http://${emulator}` : "https://firestore.googleapis.com";
const base = `projects/${pid}/databases/(default)/documents`;
const bearer = await token();

async function request(op,body){
 const res=await fetch(root+"/v1/"+base+":"+op,{method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw Error(op+" failed ("+res.status+"). Re-plan before any retry.");
 return res.json();
}
const wanted=new Map(docs.map(d=>[base+"/"+d.collection+"/"+d.id,encodeFields(d.data)]));
const rows=await request("batchGet",{documents:[...wanted.keys()]});
const seen=new Set(),writes=[],totals={create:0,skip:0,modify:0};
function canonical(x){
 if(Array.isArray(x))return x.map(canonical);
 if(x&&typeof x==="object")return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
 return x;
}
for(const {found,missing} of rows){
 const name=found?.name??missing;
 if(!wanted.has(name)||seen.has(name)||found&&!found.updateTime)throw Error("Unexpected or incomplete snapshot");
 seen.add(name);
 const fields=wanted.get(name);
 const action=!found?"create":replace&&JSON.stringify(canonical(fields))!==JSON.stringify(canonical(found.fields))?"modify":"skip";
 totals[action]++; console.log(action,name.slice(base.length+1));
 if(action!=="skip")writes.push({update:{name,fields},currentDocument:found?{updateTime:found.updateTime}:{exists:false}});
}
if(seen.size!==wanted.size||writes.length>500)throw Error("Incomplete or oversized plan");
console.log(JSON.stringify({project:pid,mode:apply?"apply":"plan",...totals}));
if(apply&&writes.length){await request("commit",{writes});console.log("Committed",writes.length);}
