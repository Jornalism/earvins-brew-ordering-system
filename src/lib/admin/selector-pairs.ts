export type SelectorPairRow={size_option_id:string;kind:'flavor'|'temperature';flavor_option_id:string|null;temperature_option_id:string|null;is_active:boolean};
// Pick fields explicitly. PostgREST rows also contain product_id and may gain
// more database-only columns; none belong in the strict RPC request shape.
export function serializeSelectorPairs(rows:readonly SelectorPairRow[]):SelectorPairRow[]{return rows.map(r=>({size_option_id:r.size_option_id,kind:r.kind,flavor_option_id:r.flavor_option_id??null,temperature_option_id:r.temperature_option_id??null,is_active:r.is_active}));}
