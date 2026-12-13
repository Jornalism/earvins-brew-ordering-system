// No authentication/config discovery or external traffic is allowed in dry-run.
const{syncBuiltinESMExports}=require('node:module');const deny=()=>{throw Error('OFFLINE_NETWORK_FORBIDDEN');};
globalThis.fetch=deny;for(const m of ['node:http','node:https']){const x=require(m);x.request=deny;x.get=deny;}const net=require('node:net');net.connect=deny;net.createConnection=deny;require('node:tls').connect=deny;syncBuiltinESMExports();
