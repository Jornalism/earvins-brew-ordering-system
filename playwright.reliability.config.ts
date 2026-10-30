import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests-reliability',workers:1,timeout:45000,
 reporter:[['line'],['json',{outputFile:'docs/phase-5t-browser-results.json'}]],
 use:{baseURL:'http://127.0.0.1:3130',channel:'msedge',headless:true,trace:'off'},
 webServer:{command:'node scripts/start-local-customer-ordering.mjs 3130',url:'http://127.0.0.1:3130/menu',reuseExistingServer:false,timeout:120000},
 projects:[320,390,768,1024,1440].map(width=>({name:String(width),use:{viewport:{width,height:1000}}}))});
