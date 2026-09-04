'use client';

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { useLocalDhikr } from '@/lib/use-local-dhikr';
import { useT } from '@/lib/i18n';

interface DhikrType {
  id: string;
  name: string;
  arabic: string;
  meaning: string;
  target: number;
  reward: string;
}

const DHIKR_TYPES: DhikrType[] = [
  { id: 'subhanallah', name: 'SubhanAllah', arabic: 'سُبْحَانَ اللَّهِ', meaning: 'Glory be to Allah', target: 33, reward: 'A tree in Paradise' },
  { id: 'alhamdulillah', name: 'Alhamdulillah', arabic: 'الْحَمْدُ لِلَّهِ', meaning: 'Praise be to Allah', target: 33, reward: 'Scales filled with reward' },
  { id: 'allahuakbar', name: 'Allahu Akbar', arabic: 'اللَّهُ أَكْبَرُ', meaning: 'Allah is the Greatest', target: 34, reward: 'Exceeds all creation' },
  { id: 'lailahaillallah', name: 'La ilaha illallah', arabic: 'لَا إِلٰهَ إِلَّا اللَّهُ', meaning: 'There is no god but Allah', target: 100, reward: 'Best of all deeds' },
  { id: 'astaghfirullah', name: 'Astaghfirullah', arabic: 'أَسْتَغْفِرُ اللَّهَ', meaning: 'I seek forgiveness from Allah', target: 100, reward: 'Removes all worries' },
  { id: 'salawat', name: 'Salawat', arabic: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', meaning: 'O Allah, send blessings upon Muhammad', target: 100, reward: 'Intercession on Day of Judgment' },
];

export function DhikrSection() {
  const t = useT();
  const [activeDhikr, setActiveDhikr] = useState<DhikrType>(DHIKR_TYPES[0]);
  const [count, setCount] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const [isPressed, setIsPressed] = useState(false);
  const [showReward, setShowReward] = useState(false);
  const { loaded, getTodayTotal, getTodaySessions, addSession } = useLocalDhikr();

  const totalToday = loaded ? getTodayTotal() : 0;
  const sessionHistory = loaded ? getTodaySessions() : [];

  const handleTap = useCallback(() => {
    if (count >= activeDhikr.target) return;

    const newCount = count + 1;
    setCount(newCount);
    setIsPressed(true);
    setTimeout(() => setIsPressed(false), 100);

    if (newCount === activeDhikr.target) {
      setCompleted(prev => [...prev, activeDhikr.id]);
      setShowReward(true);
      setTimeout(() => setShowReward(false), 2000);

      addSession(activeDhikr.id, newCount, activeDhikr.target);
      toast.success(`${activeDhikr.name} completed! ${t(`dhikr.reward.${activeDhikr.id}`)}`);
    }
  }, [count, activeDhikr, addSession]);

  const resetCounter = () => {
    setCount(0);
  };

  const switchDhikr = (dhikr: DhikrType) => {
    setActiveDhikr(dhikr);
    setCount(0);
  };

  const progress = activeDhikr ? (count / activeDhikr.target) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">{t('dhikr.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('dhikr.subtitle')}</p>
        </div>
        <Badge variant="secondary" className="text-xs">
          <Sparkles className="w-3 h-3 mr-1" />
          {totalToday} {t('dhikr.todayCount')}
        </Badge>
      </div>

      {/* Dhikr Type Selector */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {DHIKR_TYPES.map(dhikr => (
          <button
            key={dhikr.id}
            onClick={() => switchDhikr(dhikr)}
            className={`shrink-0 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
              activeDhikr.id === dhikr.id
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {dhikr.name}
          </button>
        ))}
      </div>

      {/* Counter Card */}
      <Card className="overflow-hidden">
        <CardContent className="p-6">
          {/* Arabic */}
          <div className="text-center space-y-2 mb-6">
            <p className="text-3xl font-serif text-primary/80">{activeDhikr.arabic}</p>
            <p className="text-sm font-medium">{activeDhikr.meaning}</p>
          </div>

          {/* Counter Display */}
          <div className="flex flex-col items-center gap-4">
            {/* Circular Progress */}
            <div className="relative w-44 h-44">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 160 160">
                <circle cx="80" cy="80" r="70" fill="none" className="stroke-muted" strokeWidth="6" />
                <circle
                  cx="80" cy="80" r="70" fill="none" className="stroke-primary transition-all duration-300"
                  strokeWidth="6" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 70}`}
                  strokeDashoffset={`${2 * Math.PI * 70 * (1 - progress / 100)}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <motion.span
                  key={count}
                  initial={{ scale: 1.2, opacity: 0.5 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="text-4xl font-bold"
                >
                  {count}
                </motion.span>
                <span className="text-xs text-muted-foreground">of {activeDhikr.target}</span>
              </div>
            </div>

            {/* Tap Button */}
            <motion.button
              onClick={handleTap}
              whileTap={{ scale: 0.92 }}
              disabled={count >= activeDhikr.target}
              className={`w-28 h-28 rounded-full flex items-center justify-center transition-all duration-150 ${
                count >= activeDhikr.target
                  ? 'bg-primary/10 text-primary cursor-default'
                  : isPressed
                  ? 'bg-primary scale-95 text-primary-foreground shadow-lg'
                  : 'bg-primary/90 text-primary-foreground shadow-md hover:bg-primary hover:shadow-lg active:scale-95'
              }`}
            >
              <AnimatePresence mode="wait">
                {count >= activeDhikr.target ? (
                  <motion.div
                    key="done"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="flex flex-col items-center"
                  >
                    <Trophy className="w-8 h-8" />
                    <span className="text-[10px] mt-1 font-medium">{t('common.done')}</span>
                  </motion.div>
                ) : (
                  <motion.span
                    key={count}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.8, opacity: 0 }}
                    className="text-3xl font-bold"
                  >
                    {count + 1}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {/* Reset */}
            {count > 0 && (
              <Button variant="ghost" size="sm" onClick={resetCounter} className="text-xs text-muted-foreground gap-1">
                <RotateCcw className="w-3 h-3" /> {t('common.reset')}
              </Button>
            )}
          </div>

          {/* Reward Preview */}
          <AnimatePresence>
            {showReward && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 p-3 rounded-xl bg-accent/10 text-center"
              >
                <p className="text-xs font-medium text-accent-foreground">
                  <Trophy className="w-3 h-3 inline mr-1" />
                  {t(`dhikr.reward.${activeDhikr.id}`)}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Today's Sessions */}
      {sessionHistory.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-2">{t('dhikr.todaysSessions')}</h3>
          <div className="space-y-1.5">
            {sessionHistory.map((session, i) => (
              <Card key={i} className="p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span className="text-sm font-medium capitalize">{session.type.replace(/([A-Z])/g, ' $1')}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{session.count}/{session.target}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}