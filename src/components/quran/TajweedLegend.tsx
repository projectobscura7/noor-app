'use client';

import { useState } from 'react';
import { motion, type Variants } from 'framer-motion';
import { X, Info, Palette } from 'lucide-react';
import { useTajweedRules } from '@/hooks/useTajweedRules';
import { Button } from '@/components/ui/button';

interface TajweedLegendProps {
  open: boolean;
  onClose: () => void;
}

const overlayVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

const panelVariants: Variants = {
  hidden: { x: '100%' },
  visible: { x: '0%', transition: { type: 'spring', damping: 30, stiffness: 300 } },
  exit: { x: '100%', transition: { duration: 0.2, ease: 'easeIn' as const } },
};

export default function TajweedLegend({ open, onClose }: TajweedLegendProps) {
  const [selectedRule, setSelectedRule] = useState<string | null>(null);
  const { rules } = useTajweedRules();

  if (!open) return null;

  return (
    <>
      {/* Overlay */}
      <motion.div
        className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-sm lg:absolute lg:inset-0"
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="hidden"
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />

      {/* Panel */}
      <motion.div
        className="fixed right-0 top-0 bottom-0 z-[61] w-full sm:w-96 bg-card border-l border-border/50 shadow-2xl overflow-y-auto"
        variants={panelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-gradient-to-r from-emerald-700 via-emerald-800 to-emerald-900 text-white px-5 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Tajweed Rules</h2>
                <p className="text-[11px] text-emerald-200/80">Color-coded recitation guide</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="text-white/70 hover:text-white hover:bg-white/10 h-9 w-9"
              onClick={onClose}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        <div className="p-4 space-y-2">
          {/* Intro */}
          <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/50 dark:border-emerald-800/30 rounded-xl p-4 mb-4">
            <div className="flex items-start gap-2.5">
              <Info className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">About Tajweed</p>
                <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-1 leading-relaxed">
                  Tajweed is the set of rules governing the proper pronunciation of Quranic Arabic. Each color represents a specific rule to help you recite correctly.
                </p>
              </div>
            </div>
          </div>

          {/* Rule Cards */}
          {rules.map((rule) => (
            <button
              key={rule.id}
              className={`w-full text-left rounded-xl border transition-all duration-200 p-3.5 ${
                selectedRule === rule.id
                  ? 'border-foreground/20 bg-muted/60 shadow-sm'
                  : 'border-border/40 hover:border-border hover:bg-muted/30'
              }`}
              onClick={() => setSelectedRule(selectedRule === rule.id ? null : rule.id)}
            >
              <div className="flex items-center gap-3">
                {/* Color swatch */}
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-lg font-arabic font-bold shrink-0 shadow-sm"
                  style={{ backgroundColor: rule.color }}
                >
                  {rule.labelAr.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{rule.label}</span>
                    <span className="text-sm font-arabic text-muted-foreground" dir="rtl">
                      {rule.labelAr}
                    </span>
                  </div>
                  {selectedRule === rule.id && (
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {rule.description}
                    </p>
                  )}
                </div>
                {/* Color dot */}
                <div
                  className="w-3 h-3 rounded-full shrink-0 ring-2 ring-offset-1 ring-offset-card"
                  style={{ backgroundColor: rule.color, borderColor: rule.color }}
                />
              </div>
            </button>
          ))}

          {/* Bottom note */}
          <div className="pt-3 pb-2">
            <p className="text-[10px] text-center text-muted-foreground/50">
              Enable Tajweed mode in Settings → Tajweed Colors to see rules applied in the reader.
            </p>
          </div>
        </div>
      </motion.div>
    </>
  );
}