export const menuSections=['Pasta','Cakes','Croissants / Sandwiches','Belgian Waffle','Pastries / Cookies','Egg Creme Series','Seasonal Drinks','Fruit Soda','Ice Blended','Non-Coffee','Iced Coffee','Hot Coffee','Signature Coffee','Meals','Croffles','Nachos'] as const;
export type MenuSection=typeof menuSections[number];
export type SectionFilter='All Products'|MenuSection;
export type CatalogSection={id:string;name:string;sort_order:number;is_active:boolean;updated_at?:string};
export function catalogSections(products:readonly {menuSectionId?:string|null;menuSection?:string|null}[]):CatalogSection[]{
 const sections=new Map<string,CatalogSection>();
 for(const product of products)if(product.menuSectionId&&product.menuSection&&!sections.has(product.menuSectionId))sections.set(product.menuSectionId,{id:product.menuSectionId,name:product.menuSection,sort_order:sections.size,is_active:true});
 return [...sections.values()];
}
