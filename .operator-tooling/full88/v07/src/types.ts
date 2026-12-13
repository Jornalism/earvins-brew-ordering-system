export type Row = Record<string, unknown>;
export type Phase = 'STAGE_88_DRAFTS_IMAGES_INSERT_ONLY' | 'APPROVE_88_OWNER_PRICES' | 'PUBLISH_88_STILL_UNAVAILABLE' | 'SET_88_OWNER_AVAILABILITY' | 'INITIALIZE_8_DB_GENERATED_TABLES';
export type Image = {productId:string;sha256:string;storagePath:string;file:string;bytes:number};
export type Packet = {projectRef:string;origin:string;executionApproved:false;checkoutEnabled:false;insertOnlyRows:Record<string,Row[]>;images:Image[];ownerDecisions:Row[];tables:Row[]};
export type Binding = {version:7;projectRef:string;origin:string;v06ManifestSha256:string;packetSha256:string;imageSetSha256:string;contractSha256:string;reviewedV07PackageSha256:string};
export type RequestBinding = Binding & {phase:Phase;attemptId:string};
export type Grant = {grantId:string;binding:RequestBinding;issuedAt:number;expiresAt:number;attestations:{schema:'ACCEPTED';schemaSqlSha256:string;backupRecovery:'ACCEPTED';ownerCatalogRules:'APPROVED'}};
export type Lease = {leaseId:string;grantId:string;resource:string;expiresAt:number};
/** A trusted protected implementation must validate real authority/custody.
 * Function presence and booleans from a caller are NOT production authority. */
export interface ApprovalPort {
 inspect(approvalReference:unknown,request:RequestBinding):Promise<Grant>;
 consumeOnce(grant:Grant,request:RequestBinding):Promise<Lease>;
 assertLease(lease:Lease,request:RequestBinding):Promise<void>;
 finish(lease:Lease,result:Result):Promise<void>;
}
export interface Adapter {
 authorizeDeveloperMfa():Promise<void>;
 inventory(table:string):Promise<Row[]>;
 list(table:string,productId:string):Promise<Row[]>;
 get(table:string,id:string):Promise<Row|null>;
 getRule(productId:string):Promise<Row|null>;
 getPair(key:Row):Promise<Row|null>;
 insert(table:string,row:Row):Promise<void>;
 image(path:string):Promise<Buffer|null>;
 upload(path:string,bytes:Buffer):Promise<void>;
 rpc(name:string,args:Row):Promise<unknown>;
 setAvailabilityVersioned(id:string,version:string,value:boolean):Promise<void>;
 tableRows():Promise<Row[]>;
}
export type Counters = {authChecks:number;reads:number;mutationAttempts:number;confirmedWrites:number};
export type Result = {version:7;phase:Phase;status:'PASS'|'BLOCKED'|'STOP_RECONCILIATION_REQUIRED';code:string;counters:Counters;requiresReconciliation:boolean;readiness:Row};
export class Stop extends Error {constructor(code:string){super(code);this.name='InitializationStop';}}
export function need(value:unknown,code:string):asserts value {if(!value)throw new Stop(code);}
