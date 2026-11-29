// Usage:
//   node --experimental-strip-types scripts/seed-firestore.mjs --dry-run     (parse + validate only)
//   FIREBASE_PROJECT_ID=.. FIREBASE_CLIENT_EMAIL=.. FIREBASE_PRIVATE_KEY=.. \
//     node --experimental-strip-types scripts/seed-firestore.mjs             (write to Firestore)
// Re-runnable: documents use stable slug ids and are fully replaced, never duplicated.
import { buildSeed } from "./seed-rows.mjs";
import { encodeFields } from "../src/lib/firebase/codec.ts";

const docs = buildSeed();
const counts = docs.reduce((a, d) => ((a[d.collection] = (a[d.collection] ?? 0) + 1), a), {});
console.log("Parsed seed:", counts);

if (process.argv.includes("--dry-run")) process.exit(0);

const { SignJWT, importPKCS8 } = await import("jose");
const { FIREBASE_PROJECT_ID: pid, FIREBASE_CLIENT_EMAIL: email } = process.env;
const pem = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
if (!pid || (!emulator && (!email || !pem))) {
  console.error("Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (or FIRESTORE_EMULATOR_HOST).");
  process.exit(1);
}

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

for (let i = 0; i < docs.length; i += 400) {
  const writes = docs.slice(i, i + 400).map((d) => ({
    update: { name: `${base}/${d.collection}/${d.id}`, fields: encodeFields(d.data) },
  }));
  const res = await fetch(`${root}/v1/${base}:commit`, {
    method: "POST", headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) { console.error(await res.text()); process.exit(1); }
  console.log(`Committed ${Math.min(i + 400, docs.length)}/${docs.length}`);
}
console.log("Seed complete.");
