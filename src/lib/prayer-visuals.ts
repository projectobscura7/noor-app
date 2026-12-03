import { Clock, Moon, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react';
import type { PrayerKey } from '@/lib/prayer-times';

/**
 * Per-prayer presentation tokens.
 *
 * Kept as data (rather than scattered class strings in JSX) so the journey
 * strip, the next-prayer hero and the icon palette all stay in sync. Tiles are
 * intentionally borderless: the colour wash alone separates them.
 */
export interface PrayerVisual {
  icon: LucideIcon;
  /** Hero gradient for the "next prayer" card. */
  hero: string;
  /** Borderless tinted card in the prayer journey. */
  tile: string;
  iconBg: string;
  accent: string;
  glow: string;
}

export const PRAYER_VISUALS: Record<PrayerKey, PrayerVisual> = {
  fajr: {
    icon: Moon,
    hero: 'from-[#101c3a] via-[#142850] to-[#0d3b3a]',
    tile: 'bg-indigo-50/70 dark:bg-indigo-950/30',
    iconBg: 'from-indigo-400 to-blue-700',
    accent: 'text-indigo-700 dark:text-indigo-300',
    glow: 'bg-indigo-300/20',
  },
  sunrise: {
    icon: Sunrise,
    hero: 'from-[#3a1d0e] via-[#5a2a12] to-[#7a3a16]',
    tile: 'bg-orange-50/70 dark:bg-orange-950/30',
    iconBg: 'from-amber-400 to-orange-600',
    accent: 'text-orange-700 dark:text-orange-300',
    glow: 'bg-amber-300/20',
  },
  dhuhr: {
    icon: Sun,
    hero: 'from-[#3f2a04] via-[#5f3e06] to-[#7a4e08]',
    tile: 'bg-amber-50/70 dark:bg-amber-950/30',
    iconBg: 'from-amber-400 to-yellow-600',
    accent: 'text-amber-700 dark:text-amber-300',
    glow: 'bg-amber-200/25',
  },
  asr: {
    icon: Clock,
    hero: 'from-[#3a1b10] via-[#552614] to-[#6a3118]',
    tile: 'bg-rose-50/60 dark:bg-rose-950/25',
    iconBg: 'from-orange-500 to-rose-700',
    accent: 'text-rose-700 dark:text-rose-300',
    glow: 'bg-orange-300/20',
  },
  maghrib: {
    icon: Sunset,
    hero: 'from-[#3a0f2a] via-[#5a1738] to-[#2a1030]',
    tile: 'bg-rose-50/70 dark:bg-rose-950/30',
    iconBg: 'from-rose-500 to-pink-700',
    accent: 'text-rose-700 dark:text-rose-300',
    glow: 'bg-rose-300/20',
  },
  isha: {
    icon: Moon,
    hero: 'from-navy-950 via-navy-900 to-navy-800',
    tile: 'bg-navy-50/70 dark:bg-navy-950/30',
    iconBg: 'from-blue-400 to-navy-700',
    accent: 'text-navy-700 dark:text-navy-300',
    glow: 'bg-blue-400/20',
  },
};
