import {Coordinator} from '../../v07/src/coordinator.ts';
import {loadPacket} from '../../v07/src/packet.ts';
import {BoundaryStop,requireBoundary,monotonic} from './contracts.ts';
import type {Clock,ProtectedBackend,SessionVerifier,SessionPolicy,TransportDriver} from './contracts.ts';
import {SessionBoundary} from './session.ts';
import {ProtectedApprovalAdapter} from './approval.ts';
import {BoundedTransport} from './transport.ts';
export function productionAdapters():never {throw new BoundaryStop();}
/** Injected preparation harness, not a CLI, route, session loader or authority factory. */
export function prepareInjectedCoordinator(options:{backend?:ProtectedBackend;sessionVerifier?:SessionVerifier;driver?:TransportDriver;sessionPolicy:SessionPolicy;reviewedV07PackageSha256:string;reviewedV09ArtifactSha256:string;clock?:Clock;timeoutMs?:number}){
 requireBoundary(options.backend&&options.sessionVerifier&&options.driver);
 const clock=monotonic(options.clock??Date.now),input=loadPacket(options.reviewedV07PackageSha256);
 const session=new SessionBoundary(options.sessionVerifier,options.sessionPolicy,clock);
 const approval=new ProtectedApprovalAdapter(options.backend,input.binding,options.reviewedV09ArtifactSha256,session,clock);
 const transport=new BoundedTransport(options.driver,approval,session,input.packet,input.binding.packetSha256,clock,options.timeoutMs);
 const coordinator=new Coordinator({adapter:transport.adapter(),approvalPort:approval,reviewedV07PackageSha256:options.reviewedV07PackageSha256,clock});
 return{coordinator,accounting:()=>transport.accounting()};
}
