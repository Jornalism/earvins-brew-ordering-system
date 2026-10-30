'use client';
import {SectionNavigation}from '@/components/section-navigation';
export type AdminCategoryFilter=string;
export function CategoryFilters({selected,onChange,sections}:{selected:string;onChange:(id:string)=>void;sections:{id:string;name:string;is_active:boolean}[]}){
 return <SectionNavigation label="Product categories" className="admin-category-filters" selected={selected} onChange={onChange} options={[{id:'All Products',label:'All Products'},...sections.filter(s=>s.is_active||s.id===selected).map(s=>({id:s.id,label:s.name+(s.is_active?'':' (inactive)')}))]}/>;
}
