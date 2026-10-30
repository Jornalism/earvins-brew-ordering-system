// Safe status classification; never exposes upstream messages, tokens or SQL.
export function adminUpstreamFailure(value:unknown){
 const e=value as {status?:number;code?:string;name?:string};
 if(e.status===429)return {status:429,code:'TRY_AGAIN_LATER'};
 if(e.status===0||(e.status||0)>=500||e.name==='AuthRetryableFetchError')return {status:503,code:'UPSTREAM_UNAVAILABLE'};
 if(e.code==='42501')return {status:403,code:'STAFF_ACCESS_REVOKED'};
 if(['PGRST301','PGRST303'].includes(e.code||''))return {status:401,code:'LOGIN_REQUIRED'};
 if(['40001','23505','55P03'].includes(e.code||''))return {status:409,code:'STATE_CONFLICT'};
 if(['22023','22P02','23514','23503'].includes(e.code||'')||e.status===400)return {status:422,code:'ACTION_REJECTED'};
 return {status:503,code:'UPSTREAM_UNAVAILABLE'};
}
