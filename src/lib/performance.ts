// Pure scheduling helpers. No credentials, data persistence or public caching.
export function terminalStatus(status?:string){return status==='Completed'||status==='Cancelled';}
export function pollingDelay(status?:string,failures=0,retryAfter=0){
 if(terminalStatus(status))return null;
 if(failures)return Math.max(retryAfter,Math.min(120000,10000*2**Math.min(failures,4)));
 return status==='Preparing'?10000:20000;
}
export function createSingleFlight<T>(){
 const pending=new Map<string,Promise<T>>();
 return (key:string,read:()=>Promise<T>)=>{
  const old=pending.get(key);if(old)return old;
  const task=Promise.resolve().then(read).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);return task;
 };
}
