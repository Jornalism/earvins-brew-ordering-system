import QRCode from 'qrcode';
export type TableMapping={id:string;table_number:number;qr_identifier:string;is_active:boolean};
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function tableMenuUrl(origin:string,token:string){
 const url=new URL(origin);const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if(url.origin!==origin||url.pathname!=='/'||url.search||url.hash||url.username||url.password||!(url.protocol==='https:'&&!url.port||url.protocol==='http:'&&loopback)||!uuid.test(token))throw Error('TABLE_QR_UNAVAILABLE');
 return new URL('/menu?qr='+token,url).href;
}
export async function tableQrAssets(origin:string,table:TableMapping){
 if(!uuid.test(table.id)||!Number.isInteger(table.table_number)||table.table_number<1||table.table_number>9999||typeof table.is_active!=='boolean')throw Error('TABLE_QR_UNAVAILABLE');
 const url=tableMenuUrl(origin,table.qr_identifier),options={errorCorrectionLevel:'H' as const,margin:4,color:{dark:'#000000',light:'#ffffff'}};
 const [png,svg]=await Promise.all([QRCode.toDataURL(url,{...options,width:1024}),QRCode.toString(url,{...options,type:'svg'})]);return{url,png,svg};
}
