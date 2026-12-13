import application from 'vinext/server/fetch-handler';
import {createProductionHandler} from './src/lib/deployment/worker-handler';
import {routeBoundary} from './src/lib/deployment/public-boundary';
export {OrderSignalRoom} from './src/lib/order-signals';

// Called inside the security envelope, including for JS/CSS/font requests.
// The pinned adapter omits clientBuildFiles from its asset manifest.
export async function dispatchApplication(request,env,ctx){
  if(new URL(request.url).pathname.startsWith('/_next/static/')&&routeBoundary(request)==='customer'){
    if(typeof env.ASSETS?.fetch!=='function')throw Error('STATIC_ASSETS_UNAVAILABLE');
    return env.ASSETS.fetch(request);
  }
  return application.fetch(request,env,ctx);
}
const preparationWorker={...application,fetch:createProductionHandler(dispatchApplication)};
export default preparationWorker;
