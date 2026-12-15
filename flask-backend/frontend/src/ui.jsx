import React from 'react';
export function Button({ variant = 'primary', className = '', children, ...props }) {
  const tone = variant === 'primary' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-foreground';
  return <button className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 font-semibold transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50 ${tone} ${className}`} {...props}>{children}</button>;
}
export function Card({ children, className = '' }) { return <div className={`rounded-lg border border-border bg-card p-5 ${className}`}>{children}</div>; }
export function Stat({ label, value }) { return <Card><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></Card>; }
export function List({ items }) { return <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{items.map(x => <li key={x}>{x}</li>)}</ul>; }
