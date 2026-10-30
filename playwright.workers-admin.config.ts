import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests-local',testMatch:'admin-live.admin.ts',workers:1,timeout:180000,
 use:{baseURL:'http://127.0.0.1:3106',channel:'msedge',headless:true,trace:'off',screenshot:'off'},
 webServer:{command:'node scripts/start-local-workers-experiment.mjs 3106',url:'http://127.0.0.1:3106/menu',reuseExistingServer:false,timeout:120000},
 projects:[{name:'desktop',use:{viewport:{width:1440,height:1000}}}]});
