// Next.js Node runtime. Workers builds MUST alias this exact module to
// workers-image-runtime.ts, so native Sharp is absent from the Worker graph.
export{prepareDraftImage}from'./local-draft-image';
