// Explicit local opt-in; never reads hosted credentials or prints the DB URL.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { guardLocal,readConfig,audit,ROOT,assert } from './local-guest-db-tools.mjs';
try {
  await guardLocal(); await audit(); const cfg=await readConfig();
  const port=Number(process.argv[2]||'3000');assert(Number.isInteger(port)&&port>=1024&&port<=65535,'invalid-port');
  const child=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port',String(port)],{
    cwd:ROOT,windowsHide:true,stdio:'inherit',env:{...process.env,
      EARVINS_GUEST_LOCAL_BACKEND:'1',EARVINS_GUEST_ALLOW_INSECURE_LOCAL_HTTP:'1',
      EARVINS_GUEST_DATABASE_URL:cfg.url.toString(),EARVINS_GUEST_ORIGIN:`http://127.0.0.1:${port}`,
      EARVINS_GUEST_IP_HMAC_KEY:randomBytes(32).toString('base64url'),
    }});
  child.on('exit',code=>{process.exitCode=code||0;});
} catch {console.log('Local guest backend could not start; verify Docker, scoped login and protected configuration.');process.exitCode=1;}
