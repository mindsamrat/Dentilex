"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#stats", label: "Impact" },
  { href: "#pricing", label: "Pricing" },
];

export function SiteNav() {
  return (
    <motion.header
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4"
    >
      <nav className="flex w-full max-w-6xl items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/60 px-4 py-2.5 shadow-[0_10px_50px_-20px_rgba(0,0,0,0.6)] backdrop-blur-xl">
        <Link href="/" className="flex items-center">
          <Logo />
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {navLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="hidden sm:inline-flex"
          >
            <Link href="/ghar-radar">Sign in</Link>
          </Button>
          <Button asChild variant="blaze" size="sm" className="group">
            <Link href="/ghar-radar">
              <Radar className="h-4 w-4 transition-transform group-hover:rotate-45" />
              Ghar Radar
            </Link>
          </Button>
        </div>
      </nav>
    </motion.header>
  );
}
