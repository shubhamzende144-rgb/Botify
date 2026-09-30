
export type CatalogVariant = {
  externalId: string;
  title: string;
  sku?: string;
  price?: number | null;
  compareAtPrice?: number | null;
  currency?: string;
  inventoryQuantity?: number;
  availability?: string;
  size?: string;
  color?: string;
  options?: Record<string, string>;
  imageUrl?: string | null;
  productUrl?: string | null;
  metadata?: Record<string, unknown>;
};

export type CatalogInput = { externalId: string; name: string; description?: string; category?: string; price?: number | null; currency?: string; imageUrl?: string | null; productUrl?: string | null; variants?: string[]; availability?: string; structuredVariants?: CatalogVariant[]; tags?: string[]; collections?: string[]; vendor?: string; metadata?: Record<string, unknown> };
export type ProductFilters = { minBudget: number | null; maxBudget: number | null; category: string[]; size: string[]; color: string[]; use: string[] };
export function productFilters(question: string): ProductFilters { const q=question.toLowerCase(); let maxBudget=Number(q.match(/(?:under|below|less than|budget of)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,.]+)\s*(?:dollars|bucks|₹|rs\.?|inr|\$)?/i)?.[1]?.replace(/,/g,""))||null; let minBudget=null; const between=q.match(/(?:between)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,.]+)\s*(?:and|to)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,.]+)/i); if(between){minBudget=Number(between[1]?.replace(/,/g,""))||null; maxBudget=Number(between[2]?.replace(/,/g,""))||null;} const words: string[] = q.match(/[a-z0-9]{3,}/g)??[]; const palette:string[]=["black","white","blue","red","green","silver","grey","gray","pink","yellow"];const dimensions:string[]=["xs","small","medium","large","xl","xxl","13inch","14inch","15inch","16inch"]; const colors=palette.filter(x=>words.indexOf(x)>=0); const sizes=dimensions.filter(x=>q.replace(/\s|-/g,"").indexOf(x)>=0); const ignored=new Set<string>(["suggest","recommend","recommendation","product","products","looking","under","below","than","item","items","with","that","for","the","and","what","have","you","sell","show","tell","does","do","can","your","store","shop","buy","get","see","find","got","all","available","list","catalog","any","how","much","many","price","cost","are","there","about","give","info","information","between"]); const uses:string[]=["gaming","travel","work","office","running","school","coding"]; return {minBudget,maxBudget,category:words.filter(w=>/[a-z]/.test(w)&&!ignored.has(w)&&colors.indexOf(w)<0&&sizes.indexOf(w)<0).slice(0,5),size:sizes,color:colors,use:words.filter(w=>uses.indexOf(w)>=0)}; }
function rows(text: string): string[][] { const out:string[][]=[]; let row:string[]=[], cell="", quoted=false; for(let i=0;i<text.length;i+=1){const c=text[i]??"", n=text[i+1]??""; if(c==='"'&&quoted&&n==='"'){cell+=c;i+=1;}else if(c==='"')quoted=!quoted;else if(c===','&&!quoted){row.push(cell.trim());cell="";}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&n==='\n')i+=1;row.push(cell.trim());if(row.some(Boolean))out.push(row);row=[];cell="";}else cell+=c;} row.push(cell.trim());if(row.some(Boolean))out.push(row);return out; }
function url(v:string):string|null { try { const u=new URL(v); return u.protocol==="http:"||u.protocol==="https:"?u.toString():null;}catch{return null;} }
export function parseCatalogCsv(text:string):CatalogInput[]{ if(text.length>1_000_000)throw new Error("Catalog file is too large");const [head,...data]=rows(text);if(!head)throw new Error("CSV needs a header row");const h=head.map(x=>x.toLowerCase().replace(/[^a-z0-9]/g,""));const get=(r:Record<string,string>,...n:string[])=>n.map(k=>r[k]).find(v=>v!==undefined)?.trim()??"";return data.slice(0,2000).flatMap((cells,i)=>{const r=Object.fromEntries(h.map((k,j)=>[k,cells[j]??""]));const name=get(r,"name","title","productname");if(!name)return [];const raw=get(r,"price","saleprice"), num=raw?Number(raw.replace(/[^0-9.]/g,"")):null;return [{externalId:get(r,"id","sku","productid")||`csv-${i+1}`,name,description:get(r,"description","body"),category:get(r,"category","type"),price:Number.isFinite(num)?num:null,currency:get(r,"currency"),imageUrl:url(get(r,"imageurl","image")),productUrl:url(get(r,"producturl","url","link")),variants:get(r,"variants","size","color").split(/[|;]/).map(v=>v.trim()).filter(Boolean),availability:get(r,"availability","stock","status")||"unknown"}];}); }
