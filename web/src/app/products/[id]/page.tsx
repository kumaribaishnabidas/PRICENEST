"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001/api/v1";
type Session = { accessToken: string; user: { fullName: string; email: string } };
type Observation = { id: string; amount: string | number; currency: string; shippingAmount?: string | number | null; observedAt: string; availability?: string | null; sourceLabel?: string | null };
type Listing = { id: string; productUrl: string; titleAtSource: string; retailer: { id: string; name: string; websiteUrl?: string | null }; observations: Observation[] };
type Variant = { id: string; sku?: string | null; gtin?: string | null; mpn?: string | null; listings: Listing[] };
type Product = { id: string; name: string; brand?: string | null; category?: string | null; description?: string | null; variants: Variant[] };
type Offer = { listingId: string; retailer: { name: string }; productUrl: string; currency: string; amount: string | number; shippingAmount?: string | number | null; totalAmount: string | number; availability?: string | null; observedAt: string; ageMinutes: number | null; isFresh: boolean };
type Comparison = { variant: { id: string; sku?: string | null; gtin?: string | null }; currencyGroups: { currency: string; offers: Offer[] }[]; listingsWithoutObservations: number };

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [product,setProduct]=useState<Product|null>(null);
  const [comparisons,setComparisons]=useState<Record<string,Comparison>>({});
  const [histories,setHistories]=useState<Record<string,Observation[]>>({});
  const [session,setSession]=useState<Session|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);

  const request=useCallback(async(path:string,token?:string)=>{
    const response=await fetch(API+path,{headers:token?{Authorization:"Bearer "+token}:{}});
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw new Error(data?.message||"Request failed ("+response.status+")");
    return data;
  },[]);

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const p=await request("/products/"+id) as Product;
      setProduct(p);
      const compareResults=await Promise.all(p.variants.map(async v=>{
        try{return [v.id,await request("/products/variants/"+v.id+"/compare")] as const;}
        catch{return [v.id,null] as const;}
      }));
      setComparisons(Object.fromEntries(compareResults.filter(x=>x[1]).map(x=>[x[0],x[1]])));
      const listingIds=p.variants.flatMap(v=>v.listings.map(l=>l.id));
      const historyResults=await Promise.all(listingIds.map(async listingId=>{
        try{return [listingId,await request("/products/listings/"+listingId+"/history?limit=30")] as const;}
        catch{return [listingId,[]] as const;}
      }));
      setHistories(Object.fromEntries(historyResults));
    }catch(e){setError(e instanceof Error?e.message:"Could not load product.");}
    finally{setLoading(false);}
  },[id,request]);

  useEffect(()=>{
    const saved=sessionStorage.getItem("pricenest-session");
    if(saved){try{setSession(JSON.parse(saved) as Session);}catch{sessionStorage.removeItem("pricenest-session");}}
    void load();
  },[load]);

  async function saveVariant(variantId:string){
    if(!session){router.push("/");return;}
    setBusy(true);setNotice("");setError("");
    try{
      const lists=await request("/products/me/wishlists",session.accessToken);
      let list=Array.isArray(lists)?lists[0]:null;
      if(!list)list=await fetch(API+"/products/me/wishlists",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.accessToken},body:JSON.stringify({name:"Saved products"})}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.message||"Could not create wishlist.");return d;});
      const response=await fetch(API+"/products/me/wishlists/"+list.id+"/items",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.accessToken},body:JSON.stringify({variantId})});
      const data=await response.json().catch(()=>null);if(!response.ok)throw new Error(data?.message||"Could not save variant.");
      setNotice("Variant saved to "+list.name+".");
    }catch(e){setError(e instanceof Error?e.message:"Could not save variant.");}
    finally{setBusy(false);}
  }

  if(loading)return <main className="app"><section className="main"><a href="/">Back to catalogue</a><h1>Product details</h1><div className="skeleton wide"/><div className="skeleton"/><div className="skeleton"/></section></main>;
  if(!product)return <main className="app"><section className="main"><a href="/">Back to catalogue</a><h1>Product unavailable</h1><p className="error" role="alert">{error||"This product could not be found."}</p><button className="secondary" onClick={()=>void load()}>Retry</button></section></main>;

  return <main className="app"><aside className="sidebar"><a className="logo" href="/">PRICENEST</a><p className="eyebrow">PRODUCT INTELLIGENCE</p><nav aria-label="Product navigation"><a className="nav" href="/">Catalogue</a><a className="nav" href="/account">Wishlists and alerts</a><a className="nav active" href="#comparison">Compare offers</a></nav><div className="profile"><span className="muted">{session?.user.email||"Guest view"}</span><a href="/">Return to catalogue</a></div></aside><section className="main">
    <header className="top"><div><p className="eyebrow">{product.category||"PRODUCT"} / DETAIL</p><h1>{product.name}</h1><p className="muted">{product.brand||"Brand not specified"}</p></div><a className="button-link" href="/">All products</a></header>
    {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="success" role="status">{notice}</p>}
    <section className="panel"><div className="section-head"><div><h3>Product overview</h3><p>{product.description||"No product description has been supplied."}</p></div><span className="count">{product.variants.length} variants</span></div>
      {product.variants.map(v=><article className="review-item" key={v.id}><div className="section-head"><div><strong>Variant details</strong><p className="small-row">SKU: {v.sku||"Not supplied"} · GTIN: {v.gtin||"Not supplied"} · MPN: {v.mpn||"Not supplied"}</p><code>{v.id}</code></div><button className="secondary" disabled={busy} onClick={()=>void saveVariant(v.id)}>Save variant</button></div></article>)}
    </section>
    <section className="panel" id="comparison"><div className="section-head"><div><h3>Retailer comparison</h3><p>Offers are compared only within the same exact variant and currency. Known shipping is included in totals.</p></div><button className="secondary" onClick={()=>void load()}>Refresh prices</button></div>
      {product.variants.map(v=>{const comparison=comparisons[v.id];return <article className="review-item" key={v.id}><div className="section-head"><strong>Variant {v.sku||v.id.slice(0,10)}</strong><span className="count">{comparison?.listingsWithoutObservations??0} listings without prices</span></div>
        {comparison?.currencyGroups.length?comparison.currencyGroups.map(group=><div className="table-wrap" key={group.currency}><h4>{group.currency} offers</h4><p className="muted">Offers are ordered by total price. The first row is the lowest recorded delivered total; unknown shipping is excluded from that total.</p><table className="data-table"><thead><tr><th>Retailer</th><th>Item price</th><th>Shipping</th><th>Total</th><th>Observed</th><th>Freshness</th><th>Source</th></tr></thead><tbody>{group.offers.map((o,index)=><tr key={o.listingId}><td>{o.retailer.name}{index===0&&<span className="tag">Lowest total</span>}</td><td>{money(o.amount,group.currency)}</td><td>{o.shippingAmount==null?"Unknown":money(o.shippingAmount,group.currency)}</td><td><strong>{money(o.totalAmount,group.currency)}</strong></td><td>{new Date(o.observedAt).toLocaleString()}</td><td><span className="tag">{o.isFresh?"Fresh":"Older than 24h"}</span></td><td><a href={o.productUrl} target="_blank" rel="noreferrer">Retailer listing</a></td></tr>)}</tbody></table></div>):<p className="empty">No verified retailer offers with price observations are available for this variant.</p>}
      </article>})}
    </section>
    <section className="panel"><div className="section-head"><div><h3>Price history</h3><p>Recent observations from verified retailer listings. Each retailer is shown separately.</p></div></div>
      {product.variants.flatMap(v=>v.listings.map(l=>({variant:v,listing:l}))).map(({variant,listing})=>{const points=[...(histories[listing.id]||[])].reverse();const firstPrice=points.length?Number(points[0].amount):null;const latestPrice=points.length?Number(points[points.length-1].amount):null;const priceChange=firstPrice!==null&&latestPrice!==null?latestPrice-firstPrice:null;const changePercent=firstPrice!==null&&firstPrice>0&&priceChange!==null?(priceChange/firstPrice)*100:null;const trend=priceChange===null?"INSUFFICIENT_DATA":Math.abs(priceChange)<0.01?"STABLE":priceChange<0?"DOWN":"UP";return <article className="review-item" key={listing.id}><div className="section-head"><div><strong>{listing.retailer.name}</strong><p className="small-row">Variant {variant.sku||variant.id.slice(0,10)}</p></div><span className="count">{points.length} observations</span></div>
        {points.length>1&&<p className="history-trend">Trend: <strong>{trend==="DOWN"?"Decreased":trend==="UP"?"Increased":"Stable"}</strong> · {money(Math.abs(priceChange||0),points[points.length-1].currency)} ({changePercent===null?"":(changePercent>0?"+":"")+changePercent.toFixed(1)+"%"}) between first and latest recorded observations.</p>}
        {points.length?<><div className="history-bars" role="img" aria-label={"Price history for "+listing.retailer.name}>{points.map((o,i)=>{const values=points.map(x=>Number(x.amount));const min=Math.min(...values),max=Math.max(...values);const height=max===min?50:18+((Number(o.amount)-min)/(max-min))*82;return <div className="history-bar" key={o.id} title={new Date(o.observedAt).toLocaleString()+" · "+money(o.amount,o.currency)}><span style={{height:height+"%"}}/><small>{new Date(o.observedAt).toLocaleDateString()}</small></div>})}</div><div className="history-summary"><span>Earlier: {money(points[0].amount,points[0].currency)}</span><span>Latest: {money(points[points.length-1].amount,points[points.length-1].currency)}</span></div></>:<p className="empty">No price history is available for this retailer listing.</p>}
      </article>})}
    </section>
    <footer className="footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/faq">FAQ</a></footer>
  </section></main>;
}

function money(value:string|number,currency:string){return new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:2}).format(Number(value));}
