import {selectorError} from './product-selectors';
import type {Product} from './menu';

type CartSelection={productId:string;name:string;size:string;sweetness:string;quantity:number;price:number;sizeOptionId?:string;sweetnessOptionId?:string;flavorOptionId?:string;temperatureOptionId?:string;flavor?:string;temperature?:string;optionRevision?:string};

/** A fresh catalog can invalidate an unsubmitted saved cart. This is a UX
 * guard only: the database still validates IDs/options and computes totals.
 * Pending idempotent attempts must bypass this check and replay unchanged. */
export function cartCatalogError(cart:readonly CartSelection[],products:readonly Product[]):string {
 for(const item of cart){
  if(!item||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>99||!Number.isFinite(item.price))return 'Please review the items and quantities in your cart.';
  const product=products.find(p=>p.id===item.productId);
  if(!product||product.archived||product.soldOut)return 'An item is unavailable. Please review your cart.';
  const choiceError=selectorError(product,item);if(choiceError)return choiceError;
  const size=product.sizes?.find(s=>s.id===item.sizeOptionId);
  const sweetness=product.sweetnessOptions?.find(s=>s.id===item.sweetnessOptionId);
  const sizeChanged=product.sizes?.length?!size||size.label!==item.size:!!item.sizeOptionId||!!item.size;
  const sweetnessChanged=product.sweetnessOptions?.length?!sweetness||sweetness.label!==item.sweetness:!!item.sweetnessOptionId||!!item.sweetness;
  const price=size?.price??product.price;
  if(sizeChanged||sweetnessChanged||!Number.isFinite(price)||Math.round(price*100)!==Math.round(item.price*100))return 'The price or options for '+item.name+' changed. Edit or remove this item before placing your order.';
 }
 return '';
}
