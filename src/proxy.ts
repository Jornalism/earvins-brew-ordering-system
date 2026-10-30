import {NextResponse} from 'next/server';
import {preparationResponse, productionEnvelopeRequired} from './lib/deployment/policy';
import {productionRequest} from './lib/deployment/request-context';

// Preparation-only fail-closed envelope, not authentication and not launch
// authorization. Includes API, RSC, preview and asset requests; no path bypass.
export function proxy() {
  if (!productionRequest()&&(process.env.EARVINS_RELEASE_ARTIFACT === '1' || productionEnvelopeRequired(process.env))) return preparationResponse();
  return NextResponse.next();
}
