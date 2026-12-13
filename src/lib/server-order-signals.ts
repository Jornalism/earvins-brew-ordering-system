import 'server-only';
import {productionRequest} from './deployment/request-context';
import {publishOrderSignal} from './order-signals';
export function orderCommitted(id:string){
 const context=productionRequest();if(!context?.orderSignals)return;
 const work=publishOrderSignal(context.orderSignals,id).catch(()=>{});
 if(context.waitUntil){try{context.waitUntil(work);}catch{/* A notification lifetime error cannot undo a committed order. */}return;}return work;
}
