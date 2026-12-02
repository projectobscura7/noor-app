'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Settings2, Check, Plus, Minus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useNoorStore } from '@/stores/useNoorStore';

const dhikrOptions = [
  { label: 'سُبْحَانَ اللَّهِ', meaning: 'SubhanAllah', description: 'Glory be to Allah' },
  { label: 'الْحَمْدُ لِلَّهِ', meaning: 'Alhamdulillah', description: 'All praise is for Allah' },
  { label: 'اللَّهُ أَكْبَرُ', meaning: 'Allahu Akbar', description: 'Allah is the Greatest' },
  { label: 'لَا إِلَهَ إِلَّا اللَّهُ', meaning: 'La ilaha illallah', description: 'There is no god but Allah' },
  { label: 'أَسْتَغْفِرُ اللَّهَ', meaning: 'Astaghfirullah', description: 'I seek forgiveness from Allah' },
  { label: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', meaning: 'La hawla wala quwwata', description: 'No power except with Allah' },
  { label: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', meaning: 'SubhanAllahi wa bihamdihi', description: 'Glory & Praise to Allah' },
];

const targetOptions = [33, 34, 99, 100, 1000];

export default function TasbeehCounter() {
  const { tasbeehCount, tasbeehTarget, tasbeehDhikr, incrementTasbeeh, resetTasbeeh, setTasbeehTarget, setTasbeehDhikr } = useNoorStore();
  const [showSettings, setShowSettings] = useState(false);
  const [showComplete, setShowComplete] = useState(false);
  const [totalSessions, setTotalSessions] = useState(0);

  const progress = Math.min((tasbeehCount / tasbeehTarget) * 100, 100);
  const isNearComplete = progress >= 90;
  const circumference = 2 * Math.PI * 90;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  const handleTap = () => {
    if (tasbeehCount + 1 >= tasbeehTarget) {
      setShowComplete(true);
      setTotalSessions(s => s + 1);
      setTimeout(() => setShowComplete(false), 1500);
    }
    incrementTasbeeh();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto reader-scroll">
        <div className="px-4 sm:px-6 pb-8">
          <div className="max-w-lg mx-auto">

            {/* Header */}
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="pt-6 pb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Tasbeeh</h1>
              <p className="text-xs text-muted-foreground mt-0.5">Digital Dhikr Counter</p>
            </motion.div>

            {/* Current Dhikr Display */}
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="mb-6 text-center">
              <p className="text-sm text-muted-foreground mb-1">Current Dhikr</p>
              <p className="text-3xl sm:text-4xl font-arabic text-foreground leading-relaxed" dir="rtl">
                {dhikrOptions.find(d => d.label === tasbeehDhikr)?.meaning || tasbeehDhikr}
              </p>
              <p className="text-lg sm:text-xl font-arabic text-foreground/70 mt-2" dir="rtl">{tasbeehDhikr}</p>
            </motion.div>

            {/* Counter Circle */}
            <div className="flex justify-center mb-6">
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={handleTap}
                className="relative w-56 h-56 sm:w-64 sm:h-64 focus:outline-none"
              >
                <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200">
                  <circle cx="100" cy="100" r="90" fill="none" stroke="currentColor" strokeWidth="6" className="text-muted/30" />
                  <circle
                    cx="100" cy="100" r="90" fill="none"
                    stroke="currentColor" strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
                    className={`transition-all duration-200 ${isNearComplete ? 'text-emerald-500' : 'text-amber-500'}`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <AnimatePresence mode="wait">
                    {showComplete ? (
                      <motion.div key="complete" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="text-center">
                        <Check className="h-10 w-10 text-emerald-500 mx-auto mb-1" />
                        <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Complete!</p>
                      </motion.div>
                    ) : (
                      <motion.div key="count" initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="text-center">
                        <p className="text-5xl sm:text-6xl font-bold text-foreground tabular-nums">{tasbeehCount}</p>
                        <p className="text-sm text-muted-foreground mt-1">of {tasbeehTarget}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.button>
            </div>

            {/* Progress bar */}
            <div className="mb-6">
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${isNearComplete ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.2 }}
                />
              </div>
              <div className="flex justify-between mt-1.5">
                <p className="text-xs text-muted-foreground">{Math.round(progress)}% complete</p>
                {totalSessions > 0 && (
                  <p className="text-xs text-muted-foreground">{totalSessions} session{totalSessions > 1 ? 's' : ''} completed</p>
                )}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-3 mb-6">
              <Button variant="outline" size="sm" className="flex-1" onClick={resetTasbeeh}>
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset
              </Button>
              <Button variant="outline" size="sm" className="flex-1" onClick={() => setShowSettings(!showSettings)}>
                <Settings2 className="h-3.5 w-3.5 mr-1.5" /> Change
              </Button>
            </div>

            {/* Settings Panel */}
            <AnimatePresence>
              {showSettings && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <Card className="border-0 shadow-sm mb-4">
                    <div className="p-4 space-y-4">
                      {/* Dhikr Selection */}
                      <div>
                        <p className="text-xs font-semibold text-foreground mb-2 uppercase tracking-wider">Dhikr</p>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {dhikrOptions.map((dhikr) => (
                            <button
                              key={dhikr.label}
                              onClick={() => { setTasbeehDhikr(dhikr.label); }}
                              className={`w-full text-left p-2.5 rounded-lg transition-colors ${
                                tasbeehDhikr === dhikr.label
                                  ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-300/50 dark:border-amber-700/50'
                                  : 'hover:bg-muted/50 border border-transparent'
                              }`}
                            >
                              <p className="text-sm font-medium text-foreground" dir="rtl">{dhikr.label}</p>
                              <p className="text-[11px] text-muted-foreground">{dhikr.meaning} — {dhikr.description}</p>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Target Selection */}
                      <div>
                        <p className="text-xs font-semibold text-foreground mb-2 uppercase tracking-wider">Target Count</p>
                        <div className="flex flex-wrap gap-2">
                          {targetOptions.map((t) => (
                            <button
                              key={t}
                              onClick={() => setTasbeehTarget(t)}
                              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                tasbeehTarget === t
                                  ? 'bg-amber-500 text-[#030208]'
                                  : 'bg-muted/60 text-foreground hover:bg-muted'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>

          </div>
        </div>
      </div>
    </div>
  );
}