// Pure strict request parsing: IDs/revision only, never customer prices.
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function parseOrderItem(item:unknown){
 if(!item||typeof item!=='object'||Array.isArray(item))throw Error('INVALID_REQUEST');
 const x=item as Record<string,unknown>,allowed=['productId','quantity','sizeOptionId','sweetnessOptionId','flavorOptionId','temperatureOptionId','optionRevision','note'];
 if(Object.keys(x).some(k=>!allowed.includes(k))||typeof x.productId!=='string'||!uuid.test(x.productId)||!Number.isInteger(x.quantity)||Number(x.quantity)<1||Number(x.quantity)>99)throw Error('INVALID_REQUEST');
 const out:Record<string,unknown>={product_id:x.productId,quantity:x.quantity};
 for(const [from,to]of[['sizeOptionId','size_option_id'],['sweetnessOptionId','sweetness_option_id'],['flavorOptionId','flavor_option_id'],['temperatureOptionId','temperature_option_id']])if(x[from]!==undefined){if(typeof x[from]!=='string'||!uuid.test(x[from] as string))throw Error('INVALID_REQUEST');out[to]=x[from];}
 if(x.optionRevision!==undefined){if(typeof x.optionRevision!=='string'||x.optionRevision.length>50||!/^\d{4}-\d{2}-\d{2}T/.test(x.optionRevision)||!Number.isFinite(Date.parse(x.optionRevision)))throw Error('INVALID_REQUEST');out.option_revision=x.optionRevision;}
 if(x.note!==undefined){if(typeof x.note!=='string'||x.note.length>500||x.note.includes('\0'))throw Error('INVALID_REQUEST');out.note=x.note;}
 return out;
}
