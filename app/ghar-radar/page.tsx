"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Radar, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Logo } from "@/components/logo";

export default function GharRadarComingSoon() {
  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-grid mask-radial opacity-60" />
        <div className="absolute left-1/2 top-1/2 h-[700px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blaze-500/20 blur-[140px]" />
      </div>

      <header className="container flex items-center justify-between pt-8">
        <Link href="/">
          <Logo />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link href="/">
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>
        </Button>
      </header>

      <section className="container flex flex-1 items-center justify-center py-20">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7 }}
            className="relative mx-auto mb-10 flex h-32 w-32 items-center justify-center"
          >
            <div className="absolute inset-0 animate-pulse-glow rounded-full bg-blaze-500/30 blur-2xl" />
            <div className="absolute inset-4 rounded-full border border-blaze-400/40" />
            <div className="absolute inset-8 rounded-full border border-blaze-400/30" />
            <div className="absolute inset-12 rounded-full border border-blaze-400/20" />

            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0"
            >
              <div className="absolute left-1/2 top-0 h-16 w-0.5 -translate-x-1/2 origin-bottom bg-gradient-to-t from-blaze-400 to-transparent" />
            </motion.div>

            <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blaze-400 to-blaze-600 shadow-[0_20px_60px_-10px_rgba(242,92,5,0.7)]">
              <Radar className="h-8 w-8 text-white" strokeWidth={2.5} />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
          >
            <Badge variant="glow" className="gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-blaze-400" />
              Calibrating signals
            </Badge>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="mt-6 font-display text-5xl font-bold tracking-tight sm:text-7xl"
          >
            Ghar Radar is <span className="gradient-text">coming soon</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground"
          >
            Our AI is locking onto every rooftop across 42 cities. We&apos;re
            putting the final polish on the radar — you&apos;ll be the first to
            know the moment it goes live.
          </motion.p>

          <motion.form
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.6 }}
            onSubmit={(e) => e.preventDefault()}
            className="mx-auto mt-10 flex w-full max-w-md flex-col gap-3 sm:flex-row"
          >
            <input
              type="email"
              required
              placeholder="you@email.com"
              className="h-12 flex-1 rounded-lg border border-border bg-background/60 px-4 text-sm outline-none ring-blaze-400/50 backdrop-blur-sm transition-all placeholder:text-muted-foreground focus:border-blaze-400/60 focus:ring-2"
            />
            <Button variant="blaze" size="lg" type="submit" className="group">
              <Bell className="h-4 w-4 transition-transform group-hover:scale-110" />
              Notify me
            </Button>
          </motion.form>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6, duration: 0.8 }}
            className="mt-12 flex items-center justify-center gap-8 text-xs uppercase tracking-[0.24em] text-muted-foreground"
          >
            <span>42 cities</span>
            <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
            <span>1.2M listings</span>
            <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
            <span>Launching Q3</span>
          </motion.div>
        </div>
      </section>

      <footer className="container pb-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Brick Blaze Labs
      </footer>
    </main>
  );
}
