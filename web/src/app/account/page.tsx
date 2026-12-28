"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001/api/v1";
type Session = { accessToken: string; user: { fullName: string; email: string } };
type Wishlist = { id: string; name: string; items: { id: string; variantId: string; addedAt: string }[] };
type Alert = { id: string; productVariantId: string; targetAmount: string | number; currency: string; status: string; createdAt: string };
type Notice = { id: string; priceAlertId: string; status: string; attempts: number; lastError?: string | null; createdAt: string; sentAt?: string | null };

export default function AccountPage() {
  const router = useRouter();
  const [session,setSession]=useState<Session|null>(null);
  const [wishlists,setWishlists]=useState<Wishlist[]>([]);
  const [alerts,setAlerts]=useState<Alert[]>([]);
  const [notifications,setNotifications]=useState<Notice[]>([]);
  const [wishlistName,setWishlistName]=useState("Saved products");
  const [variantId,setVariantId]=useState("");
  const [targetVariant,setTargetVariant]=useState("");
  const [targetAmount,setTargetAmount]=useState("");
  const [currency,setCurrency]=useState("INR");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const request=useCallback(async(path:string,init:RequestInit={},token?:string)=>{
    const response=await fetch(API+path,{...init,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...init.headers}});
    const body=await response.json().catch(()=>null);
    if(!response.ok)throw new Error(body?.message||"Request failed ("+response.status+")");
    return body;
  },[]);
  const load=useCallback(async(token:string)=>{
    const [w,a,n]=await Promise.all([request("/products/me/wishlists",{},token),request("/products/me/price-alerts",{},token),request("/products/me/notifications",{},token)]);
    setWishlists(w||[]);setAlerts(a||[]);setNotifications(n||[]);
  },[request]);

  useEffect(()=>{
    const requestedVariant=new URLSearchParams(window.location.search).get("variantId");
    if(requestedVariant)setTargetVariant(requestedVariant);
    const saved=sessionStorage.getItem("pricenest-session");
    if(!saved){router.replace("/");return;}
    try{const parsed=JSON.parse(saved) as Session;setSession(parsed);void load(parsed.accessToken).catch(e=>setError(e instanceof Error?e.message:"Could not load account data."));}
    catch{router.replace("/");}
  },[load,router]);

  async function createWishlist(e:FormEvent){
    e.preventDefault();if(!session)return;setBusy(true);setError("");setNotice("");
    try{await request("/products/me/wishlists",{method:"POST",body:JSON.stringify({name:wishlistName})},session.accessToken);setWishlistName("");setNotice("Wishlist created.");await load(session.accessToken);}
    catch(e){setError(e instanceof Error?e.message:"Could not create wishlist.");}finally{setBusy(false);}
  }
  async function addItem(e:FormEvent){
    e.preventDefault();if(!session||!wishlists[0])return;setBusy(true);setError("");setNotice("");
    try{await request("/products/me/wishlists/"+wishlists[0].id+"/items",{method:"POST",body:JSON.stringify({variantId})},session.accessToken);setVariantId("");setNotice("Variant saved to "+wishlists[0].name+".");await load(session.accessToken);}
    catch(e){setError(e instanceof Error?e.message:"Could not save variant.");}finally{setBusy(false);}
  }
  async function createAlert(e:FormEvent){
    e.preventDefault();if(!session)return;setBusy(true);setError("");setNotice("");
    try{await request("/products/me/price-alerts",{method:"POST",body:JSON.stringify({productVariantId:targetVariant,targetAmount:Number(targetAmount),currency})},session.accessToken);setTargetVariant("");setTargetAmount("");setNotice("Price alert created.");await load(session.accessToken);}
    catch(e){setError(e instanceof Error?e.message:"Could not create price alert.");}finally{setBusy(false);}
  }
  async function alertAction(alert:Alert,action:"pause"|"resume"|"archive"){
    if(!session)return;
    if(action==="archive"&&!window.confirm("Archive this price alert?"))return;
    setBusy(true);setError("");setNotice("");
    try{await request("/products/me/price-alerts/"+alert.id+"/"+action,{method:"PATCH"},session.accessToken);setNotice("Price alert updated.");await load(session.accessToken);}
    catch(e){setError(e instanceof Error?e.message:"Could not update price alert.");}finally{setBusy(false);}
  }
  if(!session)return <main className="app"><section className="main"><h1>Your account</h1>{error?<p className="error">{error}</p>:<p className="muted">Loading account…</p>}</section></main>;
  return <main className="app"><aside className="sidebar"><a className="logo" href="/">PRICENEST</a><p className="eyebrow">YOUR ACCOUNT</p><nav aria-label="Account navigation"><a className="nav" href="/">Product search</a><a className="nav active" href="#wishlists">Wishlists and alerts</a><a className="nav" href="#notifications">Notifications</a></nav><div className="profile">{session.user.fullName}<br/><span className="muted">{session.user.email}</span><a href="/">Back to catalogue</a></div></aside><section className="main">
    <header className="top"><div><p className="eyebrow">ACCOUNT / SAVED ITEMS</p><h1>Your saved products.</h1><p className="muted">Manage saved variants, target prices and delivery status.</p></div><a href="/">Product catalogue</a></header>
    {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="success" role="status">{notice}</p>}
    <div className="columns">
      <section className="panel" id="wishlists"><div className="section-head"><div><h3>Wishlists</h3><p>{wishlists.length} lists in your account</p></div></div>
        <form className="form" onSubmit={createWishlist}><label>New wishlist name<input value={wishlistName} onChange={e=>setWishlistName(e.target.value)} minLength={1} maxLength={80} required/></label><button className="primary" disabled={busy}>Create wishlist</button></form>
        {wishlists.map(w=><article className="review-item" key={w.id}><strong>{w.name}</strong><p className="muted">{w.items.length} saved variants</p>{w.items.map(item=><p className="small-row" key={item.id}>Variant <code>{item.variantId}</code> · saved {new Date(item.addedAt).toLocaleDateString()}</p>)}</article>)}
        <form className="form" onSubmit={addItem}><label>Add variant to most recent wishlist<input value={variantId} onChange={e=>setVariantId(e.target.value)} placeholder="Product variant ID" required/></label><button className="secondary" disabled={busy||!wishlists.length}>Save variant</button></form>
        {!wishlists.length&&<p className="empty">Create a wishlist before saving a variant.</p>}
      </section>
      <section className="panel"><div className="section-head"><div><h3>Price alerts</h3><p>Alerts are evaluated when a new matching price observation arrives.</p></div><span className="count">{alerts.length} alerts</span></div>
        <form className="form" onSubmit={createAlert}><label>Product variant ID<input value={targetVariant} onChange={e=>setTargetVariant(e.target.value)} required/></label><label>Target amount<input type="number" min="0.01" step="0.01" value={targetAmount} onChange={e=>setTargetAmount(e.target.value)} required/></label><label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}><option value="INR">INR</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option></select></label><button className="primary" disabled={busy}>Create price alert</button></form>
        {alerts.map(a=><article className="review-item" key={a.id}><div className="section-head"><strong>{a.currency} {Number(a.targetAmount).toLocaleString()}</strong><span className="tag">{a.status}</span></div><p className="small-row">Variant <code>{a.productVariantId}</code></p><div className="actions">{a.status==="ACTIVE"&&<button className="secondary" disabled={busy} onClick={()=>void alertAction(a,"pause")}>Pause</button>}{a.status==="PAUSED"&&<button className="secondary" disabled={busy} onClick={()=>void alertAction(a,"resume")}>Resume</button>}{["ACTIVE","PAUSED","TRIGGERED"].includes(a.status)&&<button className="secondary" disabled={busy} onClick={()=>void alertAction(a,"archive")}>Archive</button>}</div></article>)}
        {!alerts.length&&<p className="empty">No price alerts yet. Add a target amount to start monitoring a variant.</p>}
      </section>
    </div>
    <section className="panel" id="notifications"><div className="section-head"><div><h3>Notification delivery</h3><p>Latest outbox records and delivery attempts.</p></div><button className="secondary" onClick={()=>session&&void load(session.accessToken)}>Refresh</button></div>
      {notifications.length?notifications.map(n=><article className="review-item" key={n.id}><div className="section-head"><strong>Alert {n.priceAlertId}</strong><span className="tag">{n.status}</span></div><p className="small-row">Attempts: {n.attempts} · Created {new Date(n.createdAt).toLocaleString()}</p>{n.sentAt&&<p className="small-row">Sent {new Date(n.sentAt).toLocaleString()}</p>}{n.lastError&&<p className="error">{n.lastError}</p>}</article>):<p className="empty">No notification deliveries have been queued.</p>}
    </section>
    <footer className="footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/">Catalogue</a></footer>
  </section></main>;
}
