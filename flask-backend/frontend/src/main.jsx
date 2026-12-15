import React, { createContext, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider } from '@tanstack/react-router';
import { BellRing, CloudRain, Droplets, LayoutDashboard, RefreshCw, Sun, UserRound } from 'lucide-react';
import { Toaster } from 'sonner';
import { api, deviceId } from './api';
import { Button } from './ui';
import { Alerts, Dashboard, Drought, Home, Irrigation, Profile, Rainfall } from './pages';
import './styles.css';

const FarmContext = createContext(null);
const NAV = [['/dashboard','Dashboard',LayoutDashboard],['/rainfall','Rainfall',CloudRain],['/irrigation','Irrigation',Droplets],['/drought','Drought',Sun],['/alerts','Alerts',BellRing]];
function Shell() {
  const [id,setId] = useState(null), [data,setData] = useState(null), [error,setError] = useState('');
  async function refresh(device=id) {
    if (!device) return;
    try { const r=await api(`/insights?device_id=${device}`);setData(r);setError('');return r; }
    catch(e){setError(e.message);}
  }
  useEffect(()=>{const d=deviceId();setId(d);refresh(d);},[]);
  return <FarmContext.Provider value={{data,id,refresh,error}}><header className="sticky top-0 z-20 border-b border-border bg-background"><div className="mx-auto flex h-16 max-w-6xl items-center gap-5 px-5">
    <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold"><img src="/icon-192.png" alt="" className="h-9 w-9"/>AgriClimate AI</Link>
    <nav className="ml-auto hidden gap-3 md:flex">{NAV.map(([to,label])=><Link key={to} to={to} activeProps={{className:'text-primary font-bold'}} className="text-sm">{label}</Link>)}</nav>
    <Link to="/profile" className="ml-auto flex items-center gap-2 rounded-lg border border-border px-3 py-2 md:ml-0"><UserRound size={18}/><span className="text-sm">Profile</span></Link>
  </div></header><main className="pb-24 md:pb-10"><Outlet/></main><nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
    {NAV.map(([to,label,Icon])=><Link key={to} to={to} activeProps={{className:'text-primary bg-secondary'}} className="flex min-w-0 flex-col items-center gap-1 py-3 text-[11px]"><Icon size={20}/>{label === 'Dashboard' ? 'Home' : label}</Link>)}
  </nav><Toaster richColors position="top-center"/></FarmContext.Provider>;
}
const PAGE_INFO = {
  dashboard:['Your farm today','Today’s weather and advice for your crops.'],
  rainfall:['Rainfall Prediction','Chance of rain and expected rainfall for the next 7 days.'],
  irrigation:['Irrigation Advisor','Should you water your field today?'],
  drought:['Drought Monitor','Rain, evaporation, heat and soil moisture for your farm.'],
  alerts:['Weather Alerts','Phone warnings before dangerous weather.'],
  profile:['Farmer Profile','Your farm location, crop and soil. No login needed.'],
};
function Page({name, View}) {
  const state=useContext(FarmContext), [title,description]=PAGE_INFO[name];
  useEffect(()=>{document.title=`${title} — AgriClimate AI`;const set=(key,content)=>{let meta=document.querySelector(`meta[${key[0]}="${key[1]}"]`);if(!meta){meta=document.createElement('meta');meta.setAttribute(key[0],key[1]);document.head.appendChild(meta);}meta.content=content;};set(['name','description'],description);set(['property','og:title'],document.title);set(['property','og:description'],description);set(['property','og:type'],'website');set(['name','twitter:card'],'summary_large_image');},[title,description]);
  return <div className="mx-auto max-w-6xl px-5 py-8"><h1>{name==='dashboard'&&state.data?.farm.name?`Hello, ${state.data.farm.name.split(' ')[0]}`:title}</h1><p className="mt-2 text-muted-foreground">{description}</p>
    {state.data && name!=='profile' && <div className="my-6 flex flex-wrap items-center gap-2 text-sm"><span className="rounded-lg border border-border px-3 py-1">{state.data.farm.location_name}</span><span className={`rounded-lg px-3 py-1 ${state.data.forecast.source==='demo'?'bg-warning':'bg-secondary text-primary'}`}>{state.data.forecast.source==='demo'?'DEMO DATA — live weather unavailable':'Live data · Open-Meteo'}</span><Button variant="outline" title="Refresh weather" onClick={()=>state.refresh()}><RefreshCw size={16}/></Button></div>}
    <div className="mt-6">{state.error?<div role="alert"><p>{state.error}</p><Button onClick={()=>state.refresh()} className="mt-3">Try again</Button></div>:!state.data?<p role="status">Loading your farm…</p>:<View {...state}/>}</div></div>;
}
const rootRoute=createRootRoute({component:Shell,notFoundComponent:()=> <div className="p-8"><h1>Page not found</h1><Link to="/">Go home</Link></div>});
const homeRoute=createRoute({getParentRoute:()=>rootRoute,path:'/',component:Home});
const routes=[["dashboard",Dashboard],["rainfall",Rainfall],["irrigation",Irrigation],["drought",Drought],["alerts",Alerts],["profile",Profile]].map(([name,View])=>createRoute({getParentRoute:()=>rootRoute,path:`/${name}`,component:()=> <Page name={name} View={View}/>}));
const router=createRouter({routeTree:rootRoute.addChildren([homeRoute,...routes]),scrollRestoration:true});
createRoot(document.getElementById('root')).render(<RouterProvider router={router}/>);
