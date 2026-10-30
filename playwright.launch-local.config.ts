import {defineConfig}from'@playwright/test';
export default defineConfig({testDir:'./tests-launch-local',workers:1,retries:0,timeout:45000,outputDir:'tmp/production-preparation-v01/browser-artifacts',
 reporter:[['list'],['json',{outputFile:'tmp/production-preparation-v01/browser-results.json'}]],
 use:{baseURL:'http://127.0.0.1:3147',channel:'msedge',headless:true,trace:'off',screenshot:'off',video:'off'},
 webServer:{command:'node scripts/start-launch-browser.mjs',url:'http://127.0.0.1:3147/menu',reuseExistingServer:false,timeout:60000},
 projects:[{name:'mobile',use:{viewport:{width:375,height:812}}},{name:'tablet',use:{viewport:{width:768,height:1024}}},{name:'desktop',use:{viewport:{width:1440,height:1000}}}]});
