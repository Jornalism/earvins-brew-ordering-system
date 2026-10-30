// LOCAL loopback-only isolated component test; no environment credentials loaded.
import webpack from 'next/dist/compiled/webpack/webpack.js';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),out=resolve(root,'tmp/section-navigation-fixture');
await new Promise((done,fail)=>webpack.webpack({mode:'development',devtool:false,entry:resolve(root,'tests-local/section-navigation-fixture.tsx'),output:{path:out,filename:'fixture.bundle'},resolve:{extensions:['.tsx','.ts','.js']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:resolve(root,'tests-local/navigation-ts-loader.cjs')}]},optimization:{minimize:false}},(error,stats)=>error||stats.hasErrors()?fail(Error('Fixture compilation failed')):done()));
const bundle=await readFile(resolve(out,'fixture.bundle'));
const css=(await readFile(resolve(root,'src/app/globals.css'),'utf8')).replace(/^@import.*$/m,'').replace(/@theme\s*\{[^}]*\}/,'');
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>LOCAL category regression fixture</title><style>'+css+'</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>';
const server=createServer((req,res)=>{if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle);}else if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);}else{res.statusCode=404;res.end();}});
server.listen(3014,'127.0.0.1',()=>console.log('Isolated UI fixture: http://127.0.0.1:3014/'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
