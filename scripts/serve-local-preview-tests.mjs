import {spawn} from 'node:child_process';
const disabled=process.argv[2]==='off',port=disabled?3104:3103;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:new URL('../',import.meta.url),windowsHide:true,stdio:'inherit',env:{...process.env,EARVINS_LOCAL_ORDERING:'0',EARVINS_MENU_PREVIEW:disabled?'0':'1',EARVINS_GUEST_TEST_DIST:process.env.EARVINS_BROWSER_NORMAL_BUILD==='1'?'0':'1',EARVINS_GUEST_LOCAL_BACKEND:'0',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'local-mock-ui-unused'}});
child.on('exit',code=>process.exitCode=code||0);
