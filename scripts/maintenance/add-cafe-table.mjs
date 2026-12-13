// Operator-only helper. No credentials, client construction, login or automatic CLI.
// The caller must obtain separate owner approval and use the existing protected
// official-SDK session workflow with auto-refresh/persistence/retries disabled.
import {tableQrAssets,tableMenuUrl} from '../../src/lib/table-qr.ts';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function tableAddition(client,pins){
 let used=false;
 return {async add(number){
  if(used)throw Error('TABLE_OPERATION_CLOSED');
  if(!Number.isSafeInteger(number)||number<1||number>9999)throw Error('INVALID_TABLE_NUMBER');
  if(pins?.projectRef!=='yzcyhxokibfyprpbkrkv'||pins.origin!==`https://${pins.projectRef}.supabase.co`||client.supabaseUrl?.replace(/\/$/,'')!==pins.origin||!uuid.test(pins.developerId||'')||typeof pins.email!=='string'||!pins.email.includes('@'))throw Error('DEVELOPER_PINS_REQUIRED');
  tableMenuUrl(pins.canonicalOrigin,'00000000-0000-4000-8000-000000000001');
  const user=await client.auth.getUser();if(user.error||!user.data?.user||user.data.user.id!==pins.developerId||user.data.user.email!==pins.email||!user.data.user.email_confirmed_at||user.data.user.is_anonymous!==false)throw Error('DEVELOPER_REQUIRED');
  const aal=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(aal.error||aal.data?.currentLevel!=='aal2')throw Error('DEVELOPER_AAL2_REQUIRED');
  const role=await client.from('user_roles').select('role,is_active').eq('user_id',pins.developerId).maybeSingle();if(role.error||role.data?.role!=='developer'||role.data.is_active!==true)throw Error('ACTIVE_DEVELOPER_REQUIRED');
  const factors=await client.auth.mfa.listFactors();if(factors.error||factors.data?.all?.length!==1||factors.data.all[0].factor_type!=='totp'||factors.data.all[0].status!=='verified')throw Error('MFA_STATE_CHANGED');
  const before=await client.from('cafe_tables').select('id').eq('table_number',number).maybeSingle();if(before.error)throw Error('TABLE_READ_UNAVAILABLE');if(before.data)throw Error('TABLE_NUMBER_EXISTS');
  used=true;let added;
  try{added=await client.from('cafe_tables').insert({table_number:number,is_active:true}).select('id,table_number,qr_identifier,is_active').single();}catch{throw Error('TABLE_WRITE_UNCONFIRMED_STOP_READ_ONLY_RECONCILIATION');}
  if(added.error)throw Error(added.error.code==='23505'?'TABLE_NUMBER_EXISTS':'TABLE_WRITE_UNCONFIRMED_STOP_READ_ONLY_RECONCILIATION');
  const row=added.data;if(!row||row.table_number!==number||row.is_active!==true||!uuid.test(row.id)||!uuid.test(row.qr_identifier))throw Error('TABLE_WRITE_UNCONFIRMED_STOP_READ_ONLY_RECONCILIATION');
  let read;try{read=await client.from('cafe_tables').select('id,table_number,qr_identifier,is_active').eq('id',row.id).single();}catch{throw Error('TABLE_CREATED_READBACK_REQUIRED_NO_REINSERT');}
  if(read.error||['id','table_number','qr_identifier','is_active'].some(k=>read.data?.[k]!==row[k]))throw Error('TABLE_CREATED_READBACK_REQUIRED_NO_REINSERT');
  try{return {table:read.data,downloads:await tableQrAssets(pins.canonicalOrigin,read.data)};}catch{throw Error('TABLE_CREATED_DOWNLOAD_RECOVERY_REQUIRED_NO_REINSERT');}
 }};
}
