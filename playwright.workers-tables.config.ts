import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests-workers',workers:1,timeout:180000,
 use:{baseURL:'http://127.0.0.1:3110',channel:'msedge',headless:true,trace:'off',screenshot:'off'},
 webServer:{command:'node scripts/start-local-workers-experiment.mjs 3110',url:'http://127.0.0.1:3110/menu',reuseExistingServer:false,timeout:120000}});
