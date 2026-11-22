import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BellRing, CloudRain, Droplets, MapPin, Smartphone, Sprout, Sun } from "lucide-react";
import heroImg from "@/assets/hero-farm.jpg";
import { Button } from "@/components/ui/button";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    pageMeta(
      "AgriClimate AI — Rain, irrigation & drought help for farmers",
      "Free 7-day rain forecasts, smart irrigation advice, drought warnings and phone alerts before storms — built for farmers.",
    ),
  component: Home,
});

const FEATURES = [
  {
    to: "/rainfall" as const,
    icon: CloudRain,
    title: "Rainfall Prediction",
    text: "7-day forecast for your farm: chance of rain and how many mm to expect.",
    tone: "bg-rain-soft text-rain",
  },
  {
    to: "/irrigation" as const,
    icon: Droplets,
    title: "Smart Irrigation",
    text: "Know if you should water today, based on rain, crop and soil moisture.",
    tone: "bg-leaf-soft text-primary",
  },
  {
    to: "/drought" as const,
    icon: Sun,
    title: "Drought Warning",
    text: "Low, Moderate, High or Severe — see the drought risk early and plan.",
    tone: "bg-sun-soft text-sun",
  },
  {
    to: "/alerts" as const,
    icon: BellRing,
    title: "Weather Alerts",
    text: "Phone notification 2–3 hours before heavy rain, storms, strong wind or heat.",
    tone: "bg-secondary text-secondary-foreground",
  },
];

function Home() {
  return (
    <div>
      <section className="relative isolate overflow-hidden">
        <img src={heroImg} alt="Green farm fields with rain clouds" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-hero-overlay" />
        <div className="mx-auto flex min-h-[78vh] max-w-6xl flex-col justify-end px-4 pb-14 pt-24 sm:pb-20">
          <span className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-card/90 px-3 py-1 text-xs font-semibold text-primary">
            <Sprout className="h-3.5 w-3.5" /> Live weather for every farm
          </span>
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.02] text-primary-foreground sm:text-7xl">
            Know the weather. <br className="hidden sm:block" />
            Save water. Protect crops.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-primary-foreground/90">
            AgriClimate AI turns weather forecasts into simple advice: when it will rain, when to irrigate, and when to
            get ready for drought or storms.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 rounded-full px-6 text-base">
              <Link to="/dashboard">
                Open my dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary" className="h-12 rounded-full px-6 text-base">
              <Link to="/profile">
                <MapPin className="h-4 w-4" /> Set up my farm
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-3xl font-bold text-foreground sm:text-4xl">Four tools, one simple app</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">Works on any phone. No login needed.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <Link key={f.to} to={f.to} className="card-surface group flex gap-4 p-6 transition-shadow hover:shadow-lift">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${f.tone}`}>
                <f.icon className="h-6 w-6" />
              </span>
              <div>
                <h3 className="text-xl font-bold text-foreground">{f.title}</h3>
                <p className="mt-1 text-muted-foreground">{f.text}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="field-pattern border-y border-border bg-secondary/50">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-3">
          {[
            { n: "1", icon: MapPin, t: "Add your farm", d: "Pick your village or use GPS, choose your crop and soil." },
            { n: "2", icon: CloudRain, t: "Get live advice", d: "We read the Open-Meteo forecast and apply simple farm rules." },
            { n: "3", icon: Smartphone, t: "Turn on alerts", d: "Install the app and get a warning before bad weather." },
          ].map((s) => (
            <div key={s.n}>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-leaf-gradient font-display font-bold text-primary-foreground">
                  {s.n}
                </span>
                <s.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="mt-4 text-xl font-bold text-foreground">{s.t}</h3>
              <p className="mt-1 text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
