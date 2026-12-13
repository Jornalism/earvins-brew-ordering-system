import type {Packet,Phase,Row} from './types.ts';
export const CONTRACT = Object.freeze({
 version:7,
 phases:Object.freeze(['STAGE_88_DRAFTS_IMAGES_INSERT_ONLY','APPROVE_88_OWNER_PRICES','PUBLISH_88_STILL_UNAVAILABLE','SET_88_OWNER_AVAILABILITY','INITIALIZE_8_DB_GENERATED_TABLES']) as readonly Phase[],
 selectorSqlSha256:'79ec4fbafc984c3f3e80ba00c05fbc2e73a9e05eff66cb64f0d39ff6c95c9564',
 maximumGrantMilliseconds:600000,
 states:Object.freeze(['OWNER_RULES_APPROVED','SOURCE_PINNED','SCHEMA_NOT_CHECKED','SCHEMA_ACCEPTED','LIVE_READBACK_NOT_CHECKED','DRAFTS_READ_BACK','PRICES_READ_BACK','PUBLISHED_UNAVAILABLE_READ_BACK','AVAILABILITY_READ_BACK','TABLES_READ_BACK']),
 schemaAndBackupAttestationsRequired:true,
 productionApprovalPortConfigured:false,
 note:'Historical orderingRulesReady is provenance, never live admission. Authenticated protected attestations plus actual readback govern transitions.'
});
export function initialReadiness(packet:Packet):Row {
 return {version:7,ownerCatalogRules:'APPROVED_PINNED_SOURCE',sourceIntegration:'PINNED_V06_SOURCE',databaseSchemaAdmission:'NOT_CHECKED',liveDatabaseReadback:'NOT_CHECKED',priceApproval:'NOT_CHECKED',publication:'NOT_CHECKED',availability:'NOT_CHECKED',tables:'NOT_CHECKED',productionRelease:'NOT_AUTHORIZED',historicalOrderingRulesReady:packet.ownerDecisions.map(d=>({productId:d.productId,value:d.orderingRulesReady})),productsRetained:88};
}
export function successfulReadiness(packet:Packet,phase:Phase):Row {
 const result=initialReadiness(packet);
 result.databaseSchemaAdmission='ACCEPTED_BY_INDEPENDENT_PROTECTED_PORT';
 result.liveDatabaseReadback=phase==='INITIALIZE_8_DB_GENERATED_TABLES'?'TABLES_READ_BACK':'FULL_CATALOG_AND_IMAGES_READ_BACK';
 if(phase==='APPROVE_88_OWNER_PRICES')result.priceApproval='READ_BACK';
 if(phase==='PUBLISH_88_STILL_UNAVAILABLE'){result.priceApproval='READ_BACK';result.publication='PUBLISHED_STILL_UNAVAILABLE_READ_BACK';}
 if(phase==='SET_88_OWNER_AVAILABILITY'){result.priceApproval='READ_BACK';result.publication='READ_BACK';result.availability='READ_BACK';}
 if(phase==='INITIALIZE_8_DB_GENERATED_TABLES')result.tables='EIGHT_DB_GENERATED_MAPPINGS_READ_BACK';
 return result;
}
