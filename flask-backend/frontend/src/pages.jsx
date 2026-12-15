import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { BellRing, CloudRain, Crosshair, Droplets, Save, Search, Send, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { api, formatDay, formatTime } from './api';
import { Button, Card, List, Stat } from './ui';

export function Home() {
  return <><section className="relative flex min-h-[65vh] items-end bg-cover bg-center" style={{ backgroundImage: 'url(/hero-farm.jpg)' }}>
    <div className="absolute inset-0 bg-hero-shade" /><div className="relative mx-auto w-full max-w-6xl px-5 py-16 text-primary-foreground">
      <h1 className="text-5xl sm:text-6xl">AgriClimate AI</h1><p className="mt-4 max-w-xl text-xl">Know the weather. Save water. Protect crops.</p>
      <Link to="/dashboard" className="mt-7 inline-flex rounded-lg bg-primary px-6 py-3 font-semibold">Open my dashboard →</Link>
    </div></section><section className="mx-auto grid max-w-6xl gap-5 px-5 py-10 sm:grid-cols-2">
      {[[CloudRain,'Rainfall Prediction','/rainfall'],[Droplets,'Smart Irrigation','/irrigation'],[Sun,'Drought Warning','/drought'],[BellRing,'Weather Alerts','/alerts']].map(([Icon,title,to]) => <Link key={to} to={to}><Card><Icon className="mb-3 text-primary"/><h2>{title}</h2><p className="mt-3 text-primary">Open →</p></Card></Link>)}
    </section></>;
}
export function Dashboard({ data }) {
  const f = data.forecast;
  return <div className="space-y-6"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <Stat label="Now" value={`${Math.round(f.current.temperature)}°C`}/><Stat label="Rain today" value={`${f.daily[0]?.rain_sum || 0} mm`}/>
    <Stat label="Rain next 48 hours" value={`${data.rain_48h.rain_mm} mm`}/><Stat label="Soil moisture" value={data.soil_moisture == null ? 'Unknown' : `${data.soil_moisture}%`}/>
    </div><div className="grid gap-4 sm:grid-cols-2"><Link to="/irrigation"><Card><h2>{data.irrigation.title}</h2><p className="mt-2">{data.irrigation.amount_mm ? `Give about ${data.irrigation.amount_mm} mm of water.` : 'No watering recommended now.'}</p><p className="mt-4 text-primary">Irrigation details →</p></Card></Link>
    <Link to="/drought"><Card><h2>Drought risk: {data.drought.level}</h2><p className="mt-2">Score {data.drought.score}/100</p><p className="mt-4 text-primary">Drought details →</p></Card></Link></div><Rainfall data={data}/></div>;
}
export function Rainfall({ data }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{data.forecast.daily.map(d => <Card key={d.time}>
    <h2 className="text-base">{formatDay(d.time,data.forecast.timezone)}</h2><CloudRain className="my-4 text-rain"/><p className="text-3xl font-bold text-rain">{d.rain_sum.toFixed(1)} mm</p>
    <p className="mt-2">{d.rain_probability}% chance of rain</p><p className="mt-2 text-sm text-muted-foreground">{Math.round(d.temp_min)}–{Math.round(d.temp_max)}°C</p></Card>)}</div>;
}
export function Irrigation({ data }) {
  const a = data.irrigation;
  return <div className="space-y-5"><Card><h2 className="flex items-center gap-3"><Droplets className="text-primary"/>{a.title}</h2>
    {a.amount_mm > 0 && <p className="mt-4 text-lg">Give about <b>{a.amount_mm} mm</b> of water — approximately {a.litres.toLocaleString()} litres for {data.farm.farm_size_acres} acres.</p>}<List items={a.reasons}/></Card>
    <p className="text-muted-foreground">{data.crops[data.farm.crop_type].label} · {data.soils[data.farm.soil_type].label} · Moisture from {data.soil_moisture_source}</p><Link to="/profile" className="font-semibold text-primary">Update my crop or soil →</Link></div>;
}
export function Drought({ data }) {
  const d = data.drought;
  return <div className="space-y-5"><Card><h2 className="text-2xl">{d.level} drought risk</h2><p className="mt-3 font-semibold">Risk score {d.score}/100</p>
    <div className="mt-4 grid grid-cols-4 gap-1">{['Low','Moderate','High','Severe'].map(l => <span key={l} className={`rounded py-2 text-center text-sm ${d.level === l ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}>{l}</span>)}</div><List items={d.reasons}/></Card><Card><h2>What to do</h2><List items={d.advice}/></Card></div>;
}
export function Profile({ data, id, refresh }) {
  const navigate = useNavigate();
  const [farm,setFarm] = useState({ ...data.farm, location_name: data.has_profile ? data.farm.location_name : '' });
  const [query,setQuery] = useState(''); const [places,setPlaces] = useState([]); const [busy,setBusy] = useState(false);
  const change = (key,value) => setFarm(f => ({...f,[key]:value}));
  async function search() {
    if (query.trim().length < 2) return;
    setBusy(true);
    try { const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en`); if (!r.ok) throw new Error(); const j=await r.json(); setPlaces(j.results || []); if (!j.results?.length) toast.info('No place found. Try a nearby town.'); }
    catch { toast.error('Could not search places. Check your internet connection.'); } finally { setBusy(false); }
  }
  function gps() {
    if (!navigator.geolocation) { toast.error('GPS is unavailable. Search your town instead.'); return; }
    setBusy(true); navigator.geolocation.getCurrentPosition(p => { setFarm(f => ({...f,latitude:p.coords.latitude,longitude:p.coords.longitude,location_name:`My farm (GPS ${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)})`})); setBusy(false); }, () => { toast.error('Allow location access or search your town instead.'); setBusy(false); }, {timeout:15000});
  }
  async function save(e) {
    e.preventDefault(); if (!farm.location_name) { toast.error('Choose your farm location first.'); return; }
    setBusy(true); try { await api('/profile',{ ...farm,device_id:id,farm_size_acres:Number(farm.farm_size_acres),soil_moisture:farm.soil_moisture === '' || farm.soil_moisture == null ? null : Number(farm.soil_moisture)}); await refresh(); toast.success('Farm profile saved'); navigate({to:'/dashboard'}); } catch(e) {toast.error(e.message);} finally {setBusy(false);}
  }
  return <form onSubmit={save} className="grid gap-6 lg:grid-cols-2"><div className="space-y-5"><h2>About you</h2><label>Name<input maxLength={80} value={farm.name} onChange={e=>change('name',e.target.value)}/></label>
    <label>Phone (optional)<input maxLength={20} inputMode="tel" value={farm.phone} onChange={e=>change('phone',e.target.value)}/></label><h2>Farm location</h2><p>{farm.location_name || 'Not set yet'}</p>
    <div className="flex items-end gap-2"><label className="min-w-0 flex-1">Village or town<input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search();}}}/></label><Button type="button" variant="outline" title="Search places" onClick={search} disabled={busy}><Search size={20}/></Button></div>
    {places.map(p=><Button key={p.id} type="button" variant="outline" className="w-full justify-start text-left" onClick={()=>{setFarm(f=>({...f,latitude:p.latitude,longitude:p.longitude,location_name:[p.name,p.admin1].filter(Boolean).join(', ')}));setPlaces([]);setQuery('');}}>{p.name} · {p.admin1}</Button>)}
    <Button type="button" variant="outline" onClick={gps} disabled={busy}><Crosshair size={18}/>Use my current location</Button></div><div className="space-y-5"><h2>Your field</h2>
    <label>Crop<select value={farm.crop_type} onChange={e=>change('crop_type',e.target.value)}>{Object.entries(data.crops).map(([key,v])=><option value={key} key={key}>{v.label}</option>)}</select></label>
    <label>Soil type<select value={farm.soil_type} onChange={e=>change('soil_type',e.target.value)}>{Object.entries(data.soils).map(([key,v])=><option value={key} key={key}>{v.label}</option>)}</select></label>
    <label>Farm size (acres)<input type="number" min="0.1" max="10000" step="0.1" required value={farm.farm_size_acres} onChange={e=>change('farm_size_acres',e.target.value)}/></label>
    <label>Soil moisture % (optional)<input type="number" min="0" max="60" value={farm.soil_moisture ?? ''} onChange={e=>change('soil_moisture',e.target.value)}/></label><p className="text-sm text-muted-foreground">Leave empty to use the weather model estimate.</p>
    <Button type="submit" className="w-full" disabled={busy}><Save size={18}/>{busy?'Saving…':'Save my farm'}</Button></div></form>;
}
function bytes(s) { return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)); }
export function Alerts({ data, id }) {
  const [sub,setSub] = useState(null); const [history,setHistory] = useState([]); const [busy,setBusy] = useState(false); const [historyError,setHistoryError] = useState(false);
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const reload = () => api(`/alerts/history?device_id=${id}`).then(r=>{setHistory(r.history);setHistoryError(false);}).catch(()=>setHistoryError(true));
  useEffect(()=>{ reload(); if(supported) navigator.serviceWorker.getRegistration('/push-sw.js').then(r=>r?.pushManager.getSubscription()).then(s=>setSub(s || null)).catch(()=>{}); },[id]);
  async function enable() {
    setBusy(true); try {
      const permission = await Notification.requestPermission(); if(permission!=='granted') throw new Error('Allow notifications for this site in your browser settings, then try again.');
      const k = await api('/push/public-key'); const reg = await navigator.serviceWorker.register('/push-sw.js'); await navigator.serviceWorker.ready;
      const s = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(k.public_key)});
      const j=s.toJSON(); await api('/push/subscribe',{device_id:id,endpoint:s.endpoint,...j.keys}); setSub(s); toast.success('Alerts are on for this phone');
    } catch(e) {toast.error(e.message);} finally {setBusy(false);}
  }
  async function disable() {setBusy(true);try {await api('/push/unsubscribe',{device_id:id,endpoint:sub.endpoint});await sub.unsubscribe();setSub(null);toast.success('Alerts turned off');}catch(e){toast.error(e.message);}finally{setBusy(false);}}
  async function test(){setBusy(true);try{const r=await api('/push/test',{device_id:id});r.sent?toast.success('Test sent — check your phone'):toast.error('No notification sent. Turn alerts off and on again.');await reload();}catch(e){toast.error(e.message);}finally{setBusy(false);}}
  return <div className="grid gap-6 lg:grid-cols-2"><section className="space-y-5"><h2>Phone notifications</h2><p>{sub?'On for this device':'Off for this device'}</p>
    {!supported && <p className="bg-warning p-3">Use Chrome on Android. On iPhone, first add the app to your home screen.</p>}
    {!sub?<Button onClick={enable} disabled={!supported || busy}><BellRing size={18}/>Turn on weather alerts</Button>:<div className="flex flex-wrap gap-3"><Button onClick={test} disabled={busy}><Send size={18}/>Send test alert</Button><Button variant="outline" onClick={disable} disabled={busy}>Turn off</Button></div>}
    <p className="text-sm text-muted-foreground">Warnings for heavy rain, thunderstorms, strong wind, extreme heat and cold. We check every hour, about 2–3 hours before the event.</p><h2>Sent to this device</h2>
    {historyError?<p>Could not load alert history.</p>:!history.length?<p className="text-muted-foreground">No alerts sent yet.</p>:history.map(h=><Card key={h.id}><h2>{h.title}</h2><p className="mt-2">{h.message}</p><p className="mt-2 text-sm text-muted-foreground">{h.delivered?'Delivered':'Not delivered'}</p></Card>)}</section>
    <section><h2>Next 3 days</h2><div className="mt-4 space-y-3">{!data.alerts.length?<p className="text-muted-foreground">No dangerous weather expected.</p>:data.alerts.map(a=><Card key={`${a.type}-${a.start}`}><h2>{a.title}</h2><p className="mt-2">{formatDay(a.start,data.forecast.timezone)}, {formatTime(a.start,data.forecast.timezone)}</p><p className="mt-3 text-muted-foreground">{a.advice}</p></Card>)}</div></section></div>;
}
