// Optional local preview server. No hosted/database configuration is loaded here.
import {spawn} from 'node:child_process';
import {access} from 'node:fs/promises';
const port=Number(process.argv[2]||3001);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a local port from 1024–65535');
await access(new URL('../.next-guest-tests/BUILD_ID',import.meta.url)).catch(()=>{throw Error('Build the isolated preview first: set EARVINS_GUEST_TEST_DIST=1 for npm run build.');});
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:new URL('../',import.meta.url),stdio:'inherit',windowsHide:true,env:{...process.env,EARVINS_GUEST_TEST_DIST:'1',EARVINS_MENU_PREVIEW:'1',EARVINS_GUEST_LOCAL_BACKEND:'0'}});
console.log(`Local file-only preview: http://127.0.0.1:${port}/local-menu-preview`);
child.on('exit',code=>process.exitCode=code||0);
