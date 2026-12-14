import catalogue from "./catalogue.json" with {type:"json"};
export function buildSeed(){
  const now = new Date().toISOString();
  return structuredClone(catalogue).map(row=>{
    for(const k of ["created_at","updated_at"]) if(row.data[k]) row.data[k]=now;
    return row;
  });
}
