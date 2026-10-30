// Type-only declaration. Loaded at runtime only by the Workers build alias.
declare module 'cloudflare:workers'{
 export const env:{IMAGES?:import('../lib/admin/product-image-contract').ImagesBinding};
}
