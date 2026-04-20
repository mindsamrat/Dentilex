"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CTA() {
  return (
    <section id="pricing" className="relative py-24 sm:py-32">
      <div className="container">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          viewport={{ once: true, margin: "-80px" }}
          className="relative overflow-hidden rounded-[28px] border border-blaze-400/30 bg-gradient-to-br from-blaze-600/20 via-blaze-500/10 to-blaze-400/5 p-10 text-center sm:p-16 shimmer-border"
        >
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-30" />
          <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-40 w-[60%] bg-blaze-500/30 blur-[100px]" />

          <div className="relative mx-auto max-w-2xl">
            <h2 className="font-display text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              Ready to <span className="gradient-text">ignite</span> your home
              search?
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
              Join the waitlist. Early users get priority Ghar Radar alerts and
              lifetime access to the Blaze Score.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Button asChild variant="blaze" size="xl" className="group">
                <Link href="/ghar-radar">
                  <Radar className="h-5 w-5 transition-transform group-hover:rotate-45" />
                  Launch Ghar Radar
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="xl">
                <a href="#features">Browse features</a>
              </Button>
            </div>

            <p className="mt-6 text-xs uppercase tracking-widest text-muted-foreground">
              No credit card · Free during beta · Cancel anytime
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
