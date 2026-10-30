import {defineConfig} from '@playwright/test';
const workers=process.env.EARVINS_CART_RUNTIME==='workers';
export default defineConfig({testDir:'./tests-workers',testMatch:'cart-readiness.spec.ts',workers:1,timeout:60000,
 use:{baseURL:'http://127.0.0.1:3110',channel:'msedge',headless:true,trace:'off',screenshot:'off'},
 webServer:{command:workers?'node scripts/start-local-workers-experiment.mjs 3110':'node scripts/start-local-customer-ordering.mjs 3110',url:'http://127.0.0.1:3110/menu',reuseExistingServer:false,timeout:120000},
 projects:[{name:'mobile',use:{viewport:{width:375,height:812}}},{name:'tablet',use:{viewport:{width:768,height:1024}}},{name:'desktop',use:{viewport:{width:1440,height:1000}}}]});
