"use client";

import { motion } from "framer-motion";
import {
  Radar,
  Box,
  LineChart,
  ShieldCheck,
  MapPin,
  Zap,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const features = [
  {
    icon: Radar,
    title: "Ghar Radar",
    desc: "Real-time alerts on undervalued listings the moment they surface — before brokers pick them up.",
    accent: "from-blaze-500/30 to-blaze-600/10",
  },
  {
    icon: Box,
    title: "3D property twins",
    desc: "Walk through every floor plan rendered from live blueprints, sunlight data and material details.",
    accent: "from-amber-400/25 to-blaze-500/10",
  },
  {
    icon: LineChart,
    title: "Neighborhood pulse",
    desc: "AI forecasts for 18-month price trajectory, rental yield and infrastructure growth curves.",
    accent: "from-orange-400/25 to-rose-500/10",
  },
  {
    icon: MapPin,
    title: "Hyper-local scoring",
    desc: "Commute, schools, water quality, air index and crime — combined into a single Blaze Score.",
    accent: "from-blaze-400/25 to-fuchsia-500/10",
  },
  {
    icon: ShieldCheck,
    title: "Verified title chain",
    desc: "Blockchain-anchored ownership history so you never sign on a disputed document.",
    accent: "from-emerald-400/20 to-blaze-500/10",
  },
  {
    icon: Zap,
    title: "One-tap negotiations",
    desc: "Automated counter-offers powered by market comps, delivered to the seller in real time.",
    accent: "from-yellow-400/25 to-blaze-600/10",
  },
];

export function Features() {
  return (
    <section id="features" className="relative py-24 sm:py-32">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            className="text-sm font-semibold uppercase tracking-[0.24em] text-blaze-300"
          >
            Built to find what others miss
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true, margin: "-100px" }}
            className="mt-4 font-display text-4xl font-bold tracking-tight sm:text-5xl"
          >
            A property search that{" "}
            <span className="gradient-text">thinks ahead</span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            viewport={{ once: true, margin: "-100px" }}
            className="mt-5 text-lg text-muted-foreground"
          >
            Every tool is engineered for one outcome — finding the right home
            for the right price, faster than the market can react.
          </motion.p>
        </div>

        <div className="mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: i * 0.05 }}
              viewport={{ once: true, margin: "-80px" }}
            >
              <Card className="group relative h-full overflow-hidden border-border/60 transition-all duration-500 hover:-translate-y-1 hover:border-blaze-400/40">
                <div
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-br opacity-0 transition-opacity duration-500 group-hover:opacity-100 ${f.accent}`}
                />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blaze-400/70 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <CardHeader className="relative">
                  <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-lg border border-blaze-400/30 bg-blaze-500/10 text-blaze-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                    <f.icon className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-xl">{f.title}</CardTitle>
                </CardHeader>
                <CardContent className="relative">
                  <CardDescription className="text-base leading-relaxed">
                    {f.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
