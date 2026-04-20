"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Radar, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const BrickScene = dynamic(
  () => import("@/components/scene/brick-scene").then((m) => m.BrickScene),
  { ssr: false }
);

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.12, delayChildren: 0.1 },
  },
};

const item = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: "easeOut" } },
};

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden pb-20 pt-36 sm:pt-40 lg:pb-32 lg:pt-48">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-grid mask-radial opacity-70" />
        <div className="absolute left-1/2 top-0 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blaze-500/20 blur-[120px]" />
      </div>

      <div className="container relative grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="flex flex-col gap-7"
        >
          <motion.div variants={item}>
            <Badge variant="glow" className="gap-2">
              <Sparkles className="h-3 w-3" />
              AI-powered real estate intelligence
            </Badge>
          </motion.div>

          <motion.h1
            variants={item}
            className="text-balance font-display text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl"
          >
            Light up every{" "}
            <span className="gradient-text">brick</span>
            <br className="hidden sm:block" /> of your next home.
          </motion.h1>

          <motion.p
            variants={item}
            className="max-w-xl text-balance text-lg text-muted-foreground sm:text-xl"
          >
            Brick Blaze fuses neighborhood signals, 3D property twins, and
            hyper-local market data so you find the right address before the
            listing goes live.
          </motion.p>

          <motion.div variants={item} className="flex flex-wrap items-center gap-3">
            <Button asChild variant="blaze" size="lg" className="group">
              <Link href="/ghar-radar">
                <Radar className="h-5 w-5 transition-transform group-hover:rotate-45" />
                Ghar Radar
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href="#features">See how it works</a>
            </Button>
          </motion.div>

          <motion.div
            variants={item}
            className="flex flex-wrap items-center gap-6 pt-4 text-sm text-muted-foreground"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Live in 42 cities
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-blaze-400" />
              1.2M listings indexed
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-amber-300" />
              Trusted by 58k buyers
            </div>
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.3, ease: "easeOut" }}
          className="relative h-[420px] w-full sm:h-[520px] lg:h-[600px]"
        >
          <div className="absolute inset-6 rounded-[28px] border border-blaze-400/20 bg-gradient-to-br from-blaze-500/10 via-transparent to-transparent shadow-[inset_0_0_80px_-20px_rgba(242,92,5,0.35)]" />
          <div className="absolute inset-0">
            <BrickScene />
          </div>
          <div className="pointer-events-none absolute inset-x-10 bottom-6 flex flex-col gap-2 rounded-2xl border border-border/60 bg-background/70 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                Live heat map
              </p>
              <p className="text-sm font-semibold">
                Koramangala · 3BHK · ₹ 1.42 Cr
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blaze-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-blaze-500" />
              </span>
              <span className="text-xs text-muted-foreground">Hot zone</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
