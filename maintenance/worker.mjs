// No public fetch handler. Use a service binding so a redirect cannot leak the secret.
export default {
 async scheduled({scheduledTime},env){
  if(!env.CRON_SECRET||env.CRON_SECRET.length<24)throw Error("Missing maintenance credential");
  const collect=new Date(scheduledTime).getUTCMinutes()===55;
  const response=await env.KEH.fetch("https://keh.internal/api/account/delete",{
   method:"POST",redirect:"manual",headers:{"x-cron-secret":env.CRON_SECRET,"content-type":"application/json"},
   body:JSON.stringify(collect?{collect:true}:{next:true})
  });
  await response.body?.cancel();
  if(!response.ok)throw Error("Maintenance returned "+response.status);
 }
}
