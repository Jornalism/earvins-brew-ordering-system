/** Normalize Supabase's SVG data URI (or raw SVG) without double encoding it.
 * Never log the input/output: either contains an MFA enrollment secret.
 * The result is used only as an unoptimized image, never inline HTML.
 */
export function enrollmentQrSource(value:string):string|null {
 try {
  if(typeof value!=='string'||value.length>1048576||new TextEncoder().encode(value).byteLength>1048576)return null;
  let svg=value.trim();
  if(svg.startsWith('data:')){
   const comma=svg.indexOf(',');if(comma<0)return null;
   const header=svg.slice(0,comma).toLowerCase();
   if(!/^data:image\/svg\+xml(?:;(?:utf-8|utf8|charset=utf-8|base64))*$/.test(header))return null;
   const content=svg.slice(comma+1);
   svg=header.endsWith(';base64')?new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(content),c=>c.charCodeAt(0))):content.trimStart().startsWith('<')?content:decodeURIComponent(content);
  }
  // The installed Auth service emits an XML declaration and generator comments.
  // Drop only that inert preamble; never inline SVG/HTML or resolve XML entities.
  svg=svg.trim().replace(/^<\?xml[^>]*\?>\s*/i,'').replace(/^(?:<!--[^]*?-->\s*)*/,'');
  if(!/^<svg\b/i.test(svg)||!/<\/svg>\s*$/i.test(svg))return null;
  // Conservative image-only policy; never inline SVG/HTML or load external references.
  if(/<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|\son[a-z]+\s*=|@import|(?:href|xlink:href)\s*=\s*["']\s*(?:https?:|javascript:|data:|\/\/)|url\(\s*["']?\s*(?:https?:|data:|\/\/)/i.test(svg))return null;
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 }catch{return null;}
}
