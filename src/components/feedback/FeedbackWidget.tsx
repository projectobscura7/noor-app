'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bug, Lightbulb, Star, MessageSquare, X, Send, Loader2, Heart, Smile, Frown, Meh } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';

type FeedbackType = 'BUG' | 'FEATURE' | 'RATING' | 'GENERAL';

interface FeedbackWidgetProps {
  triggerText?: string;
  showRating?: boolean;
}

export function FeedbackWidget({ triggerText = 'Feedback', showRating = true }: FeedbackWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FeedbackType>('GENERAL');
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [honeypot, setHoneypot] = useState('');
  const widgetRef = useRef<HTMLButtonElement>(null);

  const tabs: { id: FeedbackType; label: string; icon: React.ReactNode }[] = [
    { id: 'BUG', label: 'Bug Report', icon: <Bug className="w-4 h-4" /> },
    { id: 'FEATURE', label: 'Feature Request', icon: <Lightbulb className="w-4 h-4" /> },
    { id: 'RATING', label: 'Rate Us', icon: <Star className="w-4 h-4" /> },
    { id: 'GENERAL', label: 'General', icon: <MessageSquare className="w-4 h-4" /> },
  ];

  const handleSubmit = async () => {
    const isRatingTab = activeTab === 'RATING';

    // The RATING tab's real input is the stars; title/content are optional
    // there. Other tabs keep requiring both.
    if (isRatingTab) {
      if (rating < 1) {
        toast.error('Please select a star rating');
        return;
      }
    } else if (!title.trim() || !content.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    setStatus('loading');
    try {
      // The API/DB require non-empty title/content, so synthesize honest
      // fallbacks for a rating-only submission.
      const payloadTitle = title.trim() || (isRatingTab ? 'Rating' : title);
      const payloadContent =
        content.trim() || (isRatingTab ? `${rating}/5 stars` : content);

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: activeTab,
          title: payloadTitle,
          content: payloadContent,
          rating: rating >= 1 ? rating : undefined,
          email: email || undefined,
          url: window.location.href,
          userAgent: navigator.userAgent,
          honeypot,
        }),
      });

      // Read defensively: a gateway 502 may return HTML.
      const text = await res.text();
      let data: { error?: string } = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }

      if (!res.ok) throw new Error(data.error || `Failed to submit (${res.status})`);

      setStatus('success');
      setTitle('');
      setContent('');
      setEmail('');
      setRating(0);

      toast.success('Thanks for your feedback!', { description: 'We appreciate your input.' });
      setTimeout(() => setIsOpen(false), 2000);
    } catch (err) {
      setStatus('error');
      // Failures used to be completely silent.
      toast.error(err instanceof Error ? err.message : 'Failed to send feedback');
    }
  };

  const renderRatingStars = () => {
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            className="p-1 transition-transform hover:scale-110"
            aria-label={`${star} star${star > 1 ? 's' : ''}`}
          >
            <Star
              className={`w-8 h-8 ${star <= rating ? 'text-amber-400 fill-current' : 'text-white/20'}`}
            />
          </button>
        ))}
      </div>
    );
  };

  return (
    <>
      <motion.button
        ref={widgetRef}
        onClick={() => setIsOpen(true)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] end-6 z-50 px-4 py-2.5 bg-white/5 backdrop-blur-sm border border-white/10 rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-all duration-300 flex items-center gap-2 shadow-lg shadow-black/20"
        aria-label="Open feedback widget"
      >
        <MessageSquare className="w-5 h-5" />
        <span className="hidden sm:inline font-medium text-sm">{triggerText}</span>
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] end-6 z-50 w-full max-w-md sm:max-w-lg bg-white dark:bg-[#151210] rounded-2xl shadow-2xl border border-white/10 dark:border-white/5 overflow-hidden"
              role="dialog"
              aria-modal="true"
              aria-labelledby="feedback-title"
            >
              <div className="flex flex-col h-full max-h-[90dvh]">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-white/10">
                  <h2 id="feedback-title" className="text-lg font-semibold">Send Feedback</h2>
                  <motion.button
                    onClick={() => setIsOpen(false)}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5" />
                  </motion.button>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 p-3 border-b border-white/10 overflow-x-auto">
                  {tabs
                    .filter((tab) => showRating || tab.id !== 'RATING')
                    .map((tab) => (
                    <motion.button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                        activeTab === tab.id
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'text-white/60 hover:text-white hover:bg-white/5'
                      }`}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      {tab.icon}
                      <span className="hidden sm:inline">{tab.label}</span>
                    </motion.button>
                  ))}
                </div>

                {/* Content */}
                <div className="flex-1 overflow-hidden">
                  <ScrollArea className="h-full p-4 space-y-4">
                    {/* Honeypot: hidden from humans, filled by naive bots. */}
                    <input
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      className="absolute left-[-9999px] h-0 w-0 opacity-0"
                      onChange={(e) => setHoneypot(e.target.value)}
                      value={honeypot}
                    />
                    {/* Rating */}
                    {activeTab === 'RATING' && showRating && (
                      <div className="space-y-4">
                        <div className="text-center">
                          <p className="text-sm text-muted-foreground mb-2">How would you rate your experience?</p>
                          {renderRatingStars()}
                          <p className="text-sm text-muted-foreground">
                            {rating === 0 ? 'Click a star to rate' : `${rating} out of 5 stars`}
                          </p>
                        </div>
                        <Separator />
                        <div className="space-y-3">
                          <div>
                            <Label htmlFor="rating-title">Summary (optional)</Label>
                            <Input
                              id="rating-title"
                              placeholder="Summarize your experience..."
                              value={title}
                              onChange={(e) => setTitle(e.target.value)}
                            />
                          </div>
                          <div>
                            <Label htmlFor="rating-content">Details</Label>
                            <Textarea
                              id="rating-content"
                              placeholder="What did you like? What could be better?"
                              value={content}
                              onChange={(e) => setContent(e.target.value)}
                              rows={4}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Bug / Feature / General */}
                    {activeTab !== 'RATING' && (
                      <div className="space-y-4">
                        <div className="space-y-3">
                          <div>
                            <Label htmlFor="feedback-title">Title *</Label>
                            <Input
                              id="feedback-title"
                              placeholder={activeTab === 'BUG' ? 'Brief description of the bug...' : activeTab === 'FEATURE' ? 'Feature idea title...' : 'Subject...'}
                              value={title}
                              onChange={(e) => setTitle(e.target.value)}
                              required
                            />
                          </div>
                          <div>
                            <Label htmlFor="feedback-content">Details *</Label>
                            <Textarea
                              id="feedback-content"
                              placeholder={activeTab === 'BUG' 
                                ? 'Describe the bug, steps to reproduce, expected vs actual behavior...'
                                : activeTab === 'FEATURE'
                                ? 'Describe the feature, use cases, why it would be valuable...'
                                : 'Your message...'}
                              value={content}
                              onChange={(e) => setContent(e.target.value)}
                              rows={5}
                              required
                            />
                          </div>
                        </div>
                        <Separator />
                        <div className="space-y-3">
                          <div>
                            <Label htmlFor="feedback-email">Email (optional)</Label>
                            <Input
                              id="feedback-email"
                              type="email"
                              placeholder="your@email.com (for follow-up)"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            We'll only use your email to follow up on this feedback. We never spam.
                          </p>
                        </div>
                      </div>
                    )}
                  </ScrollArea>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-white/10 flex justify-end gap-3">
                  <motion.button
                    onClick={() => setIsOpen(false)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    onClick={handleSubmit}
                    disabled={
                      status === 'loading' ||
                      (activeTab === 'RATING' ? rating < 1 : !title.trim() || !content.trim())
                    }
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="px-6 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {status === 'loading' ? 'Sending...' : 'Send Feedback'}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}