"use client";

import { motion } from "framer-motion";
import { Search, Sparkles, Home } from "lucide-react";

const steps = [
  {
    num: "01",
    icon: Search,
    title: "Tell Blaze what you want",
    desc: "Budget, commute, amenities, schools — plain English works. Blaze translates your wishlist into signals.",
  },
  {
    num: "02",
    icon: Sparkles,
    title: "Radar lights up matches",
    desc: "Ghar Radar scans 40+ listing sources, off-market leads and builder drops in real time.",
  },
  {
    num: "03",
    icon: Home,
    title: "Tour, negotiate, close",
    desc: "Immersive 3D tours, AI price negotiation and verified paperwork — all in one flow.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative py-24 sm:py-32">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
            Three steps from <span className="gradient-text">search</span> to{" "}
            <span className="gradient-text">sold</span>
          </h2>
          <p className="mt-5 text-lg text-muted-foreground">
            No broker loops. No ghost listings. Just the shortest path to the
            right key in your hand.
          </p>
        </div>

        <div className="relative mt-16 grid gap-8 md:grid-cols-3">
          <div className="pointer-events-none absolute inset-x-10 top-16 hidden h-px bg-gradient-to-r from-transparent via-blaze-400/50 to-transparent md:block" />
          {steps.map((s, i) => (
            <motion.div
              key={s.num}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: i * 0.1 }}
              viewport={{ once: true, margin: "-80px" }}
              className="relative"
            >
              <div className="shimmer-border relative rounded-2xl border border-border/60 bg-card/60 p-8 backdrop-blur-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blaze-500 to-blaze-700 text-white shadow-[0_10px_30px_-10px_rgba(242,92,5,0.6)]">
                    <s.icon className="h-6 w-6" />
                  </div>
                  <span className="font-display text-5xl font-bold text-blaze-500/20">
                    {s.num}
                  </span>
                </div>
                <h3 className="text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
