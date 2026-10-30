import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests-performance',workers:1,timeout:60000,
 use:{baseURL:'http://127.0.0.1:3107',channel:'msedge',headless:true,trace:'off',screenshot:'off'},
 webServer:{command:'node scripts/start-local-customer-ordering.mjs 3107',env:{EARVINS_GUEST_TEST_DIST:'1'},url:'http://127.0.0.1:3107/menu',reuseExistingServer:false,timeout:120000},
 projects:[{name:'mobile',use:{viewport:{width:375,height:812}}},{name:'tablet',use:{viewport:{width:768,height:1024}}},{name:'desktop',use:{viewport:{width:1440,height:1000}}}]});
