/** Frozen demo UI: allow initial dev synchronization and React debug records,
 * never development messages that refresh/navigate the customer's page. */
export function serverFrameRelay(send,stop){
 let buffer=Buffer.alloc(0),fragment=0,textFrames=[],textBytes=[],sentSync=false;
 return chunk=>{buffer=Buffer.concat([buffer,chunk]);if(buffer.length>1048600){stop();return;}while(buffer.length>=2){const first=buffer[0],opcode=first&15,fin=!!(first&128);let length=buffer[1]&127,offset=2;if(buffer[1]&128||first&112){stop();return;}if(length===126){if(buffer.length<4)return;length=buffer.readUInt16BE(2);offset=4;}else if(length===127){if(buffer.length<10)return;const large=buffer.readBigUInt64BE(2);if(large>1048576n){stop();return;}length=Number(large);offset=10;}if(length>1048576){stop();return;}if(buffer.length<offset+length)return;const raw=Buffer.from(buffer.subarray(0,offset+length)),payload=raw.subarray(offset);buffer=buffer.subarray(offset+length);if([8,9,10].includes(opcode)){send(raw);continue;}if(opcode!==0)fragment=opcode;
   if(fragment===2)send(raw);
   else if(fragment===1){textFrames.push(raw);textBytes.push(payload);if(textBytes.reduce((n,b)=>n+b.length,0)>1048576){stop();return;}if(fin){try{const value=JSON.parse(Buffer.concat(textBytes).toString());if(value.type==='sync'&&!sentSync){for(const frame of textFrames)send(frame);sentSync=true;}}catch{/* Unrecognized dev messages never affect the frozen demo UI. */}textFrames=[];textBytes=[];}}
   else{stop();return;}if(fin)fragment=0;
 }};
}
