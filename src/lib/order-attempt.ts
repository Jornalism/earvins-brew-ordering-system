// Recovery metadata for the existing persisted key/body, not a second idempotency system.
export type Submission={key:string;body:{tableQr:string;items:{productId:string;quantity:number;note:string;sizeOptionId?:string;sweetnessOptionId?:string;flavorOptionId?:string;temperatureOptionId?:string;optionRevision?:string}[]};automaticChecks?:number;retryAt?:number;blocked?:boolean};
export type SubmissionState='idle'|'submitting'|'checking'|'unconfirmed'|'confirmed';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function pendingValid(value:unknown):value is Submission {
 if(!value||typeof value!=='object')return false;const p=value as Submission;
 return typeof p.key==='string'&&uuid.test(p.key)&&!!p.body&&typeof p.body.tableQr==='string'&&uuid.test(p.body.tableQr)&&Array.isArray(p.body.items)&&p.body.items.length>0&&p.body.items.length<=50&&p.body.items.every(i=>i&&typeof i.productId==='string'&&uuid.test(i.productId)&&Number.isInteger(i.quantity)&&i.quantity>=1&&i.quantity<=99&&typeof i.note==='string'&&i.note.length<=500)&&
  (p.automaticChecks===undefined||Number.isSafeInteger(p.automaticChecks)&&p.automaticChecks>=0&&p.automaticChecks<=2)&&(p.retryAt===undefined||Number.isSafeInteger(p.retryAt)&&p.retryAt>=0)&&(p.blocked===undefined||typeof p.blocked==='boolean');
}
export function recoveryDelay(p:Submission,now:number):number|null {
 if(p.blocked||(p.automaticChecks||0)>=2)return null;
 return Math.max(2000,p.retryAt? p.retryAt-now:0);
}
export function failedAttempt(p:Submission,status:number|undefined,retryAfter=0,now=Date.now()):Submission {
 return{...p,blocked:[401,403,409].includes(status||0),retryAt:now+Math.max(2000*(1+(p.automaticChecks||0)),Math.min(300000,Math.max(0,retryAfter)))};
}
