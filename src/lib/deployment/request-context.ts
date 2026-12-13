import 'server-only';
import {AsyncLocalStorage} from 'node:async_hooks';
import type {productionConfig} from './production-config';
import type {PreviewIdentity} from './private-access';
import type {SignalNamespace} from '../order-signals';
type Context={config:ReturnType<typeof productionConfig>;identity?:PreviewIdentity;customerIpHash?:string;orderSignals?:SignalNamespace;waitUntil?:(work:Promise<unknown>)=>void};
const requests=new AsyncLocalStorage<Context>();
// Module-owned context, not a trusted HTTP header or mutable global env.
export const productionRequest=()=>requests.getStore();
export function withProductionRequest<T>(context:Context,fn:()=>T):T{return requests.run(context,fn);}
