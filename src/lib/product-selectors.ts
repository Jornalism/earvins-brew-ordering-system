import type {Product} from './menu';
export type SelectorOption={id:string;label:string;isActive?:boolean};
export type SelectorRules={flavorRequired:boolean;temperatureRequired:boolean;defaultFlavorOptionId:string|null;defaultTemperatureOptionId:string|null};
export type SelectorPair={sizeOptionId:string;flavorOptionId?:string;temperatureOptionId?:string};
export type SelectorSelection={sizeOptionId?:string;flavorOptionId?:string;temperatureOptionId?:string;flavor?:string;temperature?:string;optionRevision?:string};
export function selectorError(product:Product,item:SelectorSelection):string{
 const special=['1ef7a313-d2b1-57f4-8d35-00a699b29dbb','c962cfc9-5638-5473-8105-ce7662cf998c'].includes(product.id);
 if(special&&!product.selectionRules)return 'Product options are unavailable. Please review your selection.';
 for(const kind of ['flavor','temperature'] as const){
  const id=item[`${kind}OptionId`],label=item[kind],required=product.selectionRules?.[`${kind}Required`],options=product[`${kind}Options`]||[];
  if(!required){if(id||label)return 'Unexpected product option.';continue;}
  const option=options.find(x=>x.id===id&&x.isActive!==false);
  if(!option||label!==undefined&&label!==option.label)return `Please choose a valid ${kind}.`;
  if(!product.selectorPairs?.some(x=>x.sizeOptionId===item.sizeOptionId&&x[`${kind}OptionId`]===id))return 'This size and option combination is unavailable.';
 }
 if(product.optionRevision&&product.optionRevision!==item.optionRevision)return 'Product options changed. Please edit this cart item.';
 return '';
}
export function initialSelector(product:Product,kind:'flavor'|'temperature'):string{return product.selectionRules?.[kind==='flavor'?'defaultFlavorOptionId':'defaultTemperatureOptionId']||'';}
export function selectorPayload(item:SelectorSelection){return{...(item.flavorOptionId?{flavorOptionId:item.flavorOptionId}:{}),...(item.temperatureOptionId?{temperatureOptionId:item.temperatureOptionId}:{}),...(item.optionRevision?{optionRevision:item.optionRevision}:{})};}
export function selectionValidationMessage(selectorIssue:string,validSize:boolean,validSweetness:boolean):string{
 if(selectorIssue)return selectorIssue;
 if(!validSize)return 'Please choose a valid size.';
 if(!validSweetness)return 'Please choose a valid sweetness preference.';
 return '';
}
