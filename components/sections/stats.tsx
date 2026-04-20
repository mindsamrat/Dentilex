"use client";

import { motion } from "framer-motion";

const stats = [
  { value: "1.2M+", label: "Listings indexed nightly" },
  { value: "42", label: "Metro cities live" },
  { value: "₹ 9,800 Cr", label: "Transaction value tracked" },
  { value: "97%", label: "Match relevance accuracy" },
];

export function Stats() {
  return (
    <section id="stats" className="relative py-20 sm:py-28">
      <div className="container">
        <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-blaze-500/10 via-background to-background p-10 sm:p-14">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-blaze-500/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-blaze-600/20 blur-3xl" />

          <div className="relative grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: i * 0.08 }}
                viewport={{ once: true, margin: "-50px" }}
              >
                <div className="font-display text-5xl font-bold tracking-tight gradient-text sm:text-6xl">
                  {s.value}
                </div>
                <div className="mt-2 text-sm uppercase tracking-widest text-muted-foreground">
                  {s.label}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
