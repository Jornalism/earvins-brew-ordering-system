import {defineConfig} from '@playwright/test';
import base from './playwright.config';
export default defineConfig({...base,workers:2,use:{...base.use,baseURL:'http://127.0.0.1:3103'},webServer:[{command:'node scripts/serve-local-preview-tests.mjs',url:'http://127.0.0.1:3103/menu',reuseExistingServer:false,timeout:120000},{command:'node scripts/serve-local-preview-tests.mjs off',url:'http://127.0.0.1:3104/menu',reuseExistingServer:false,timeout:120000}]});
