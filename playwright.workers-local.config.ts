import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests-local',testMatch:'customer-ordering.spec.ts',workers:1,timeout:90000,
 use:{baseURL:'http://127.0.0.1:3105',channel:'msedge',headless:true,trace:'off',screenshot:'off'},
 webServer:{command:'node scripts/start-local-workers-experiment.mjs 3105',url:'http://127.0.0.1:3105/menu',reuseExistingServer:false,timeout:120000},
 projects:[{name:'mobile',use:{viewport:{width:375,height:812}}},{name:'tablet',use:{viewport:{width:768,height:1024}}},{name:'desktop',use:{viewport:{width:1440,height:1000}}}]});
