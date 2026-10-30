// Deterministic LOCAL vinext adapter settings. Never a deploy command.
import{resolve}from'node:path';
export function imageAdapterAliases(root){return[
 {find:/^\.\/image-runtime$/,replacement:resolve(root,'src/lib/admin/workers-image-runtime.ts').replaceAll('\\','/')},
 {find:resolve(root,'src/lib/admin/image-runtime.ts').replaceAll('\\','/'),replacement:resolve(root,'src/lib/admin/workers-image-runtime.ts').replaceAll('\\','/')}
];}
