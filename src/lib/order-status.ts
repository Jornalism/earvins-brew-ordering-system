const rank:Record<string,number>={'Pending Payment':0,Preparing:1,'Ready for Pickup':2,Completed:3,Cancelled:3};
export function confirmedStatusMayAdvance(previous:string|undefined,next:string){
 if(!Object.hasOwn(rank,next))return false;if(!previous)return true;
 if(previous==='Completed'||previous==='Cancelled')return next===previous;
 return next==='Cancelled'||rank[next]>=rank[previous];
}
