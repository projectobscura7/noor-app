'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sun, Moon, BookOpen, Maximize2, Minimize2, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { type Ebook } from '@/lib/ebook-types';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

type Theme = 'light' | 'dark' | 'sepia';
type FontSize = 'sm' | 'md' | 'lg' | 'xl';

interface ContentReaderProps {
  ebook: Ebook | null;
  onClose: () => void;
}

const THEME_CONFIG: Record<Theme, { bg: string; text: string; toolbar: string; border: string; icon: React.ComponentType<{ className?: string }>; labelKey: string }> = {
  light: { bg: 'bg-stone-50', text: 'text-stone-900', toolbar: 'bg-white/95 border-stone-200', border: 'border-stone-200', icon: Sun, labelKey: 'reader.light' },
  dark: { bg: 'bg-zinc-950', text: 'text-zinc-100', toolbar: 'bg-zinc-900/95 border-zinc-800', border: 'border-zinc-800', icon: Moon, labelKey: 'reader.dark' },
  sepia: { bg: 'bg-[#f4ecd8]', text: 'text-[#5b4636]', toolbar: 'bg-[#ede0c8]/95 border-[#d4c4a0]', border: 'border-[#d4c4a0]', icon: BookOpen, labelKey: 'reader.sepia' },
};

const FONT_SIZES: Record<FontSize, { label: string; html: string }> = {
  sm: { label: 'S', html: '15px' },
  md: { label: 'M', html: '17px' },
  lg: { label: 'L', html: '19px' },
  xl: { label: 'XL', html: '22px' },
};

const STORAGE_KEY = 'noor-content-reader-settings';

const READER_CSS = `
        .reader-content h1 { font-size: 2em; font-weight: 800; margin: 1.5em 0 0.5em; line-height: 1.3; }
        .reader-content h2 { font-size: 1.5em; font-weight: 700; margin: 1.4em 0 0.5em; line-height: 1.3; }
        .reader-content h3 { font-size: 1.25em; font-weight: 700; margin: 1.2em 0 0.5em; }
        .reader-content h4 { font-size: 1.1em; font-weight: 600; margin: 1em 0 0.5em; }
        .reader-content p { margin: 0 0 1.2em; }
        .reader-content ul, .reader-content ol { margin: 0 0 1.2em; padding-left: 1.5em; }
        .reader-content ul { list-style: disc; }
        .reader-content ol { list-style: decimal; }
        .reader-content li { margin: 0.4em 0; }
        .reader-content blockquote { border-inline-start: 4px solid currentColor; padding: 0.8em 1.2em; margin: 1.2em 0; border-start-start-radius: 8px; border-end-start-radius: 8px; opacity: 0.9; }
        .reader-content blockquote p { margin: 0; }
        .reader-content hr { border: 0; border-top: 1px solid currentColor; opacity: 0.2; margin: 2em 0; }
        .reader-content strong { font-weight: 700; }
        .reader-content em { font-style: italic; }
        .reader-content [dir="rtl"] { text-align: right; font-family: 'Amiri', 'Times New Roman', serif; font-size: 1.4em; line-height: 2; }
      `;

export function ContentReader({ ebook, onClose }: ContentReaderProps) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<Theme>('light');
  const [fontSize, setFontSize] = useState<FontSize>('lg');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showToc, setShowToc] = useState(false);
  const [headings, setHeadings] = useState<{ id: string; text: string; level: number }[]>([]);

  useEffect(() => { try { const s = localStorage.getItem(STORAGE_KEY); if (s) { const p = JSON.parse(s); if (p.theme) setTheme(p.theme); if (p.fontSize) setFontSize(p.fontSize); } } catch {} }, []);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme, fontSize })); } catch {} }, [theme, fontSize]);

  useEffect(() => {
    if (!ebook?.content || !contentRef.current) return;
    const headingEls = contentRef.current.querySelectorAll('h1, h2, h3, h4');
    const hs: { id: string; text: string; level: number }[] = [];
    headingEls.forEach((el, i) => { const id = `heading-${i}`; el.id = id; hs.push({ id, text: el.textContent || `Section ${i + 1}`, level: parseInt(el.tagName.substring(1)) }); });
    setHeadings(hs);
  }, [ebook]);

  useEffect(() => {
    if (!ebook) return;
    const onScroll = () => { const el = containerRef.current; if (!el) return; const scrollTop = el.scrollTop; const scrollHeight = el.scrollHeight - el.clientHeight; setScrollProgress(scrollHeight > 0 ? (scrollTop / scrollHeight) * 100 : 0); };
    const el = containerRef.current; if (el) el.addEventListener('scroll', onScroll);
    return () => { if (el) el.removeEventListener('scroll', onScroll); };
  }, [ebook]);

  const toggleFullscreen = () => { if (!document.fullscreenElement) { document.documentElement.requestFullscreen?.(); setIsFullscreen(true); } else { document.exitFullscreen?.(); setIsFullscreen(false); } };

  useEffect(() => {
    if (!ebook) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (isFullscreen) { document.exitFullscreen?.(); setIsFullscreen(false); } else onClose(); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); }
      else if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); containerRef.current?.scrollBy({ top: 400, behavior: 'smooth' }); }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); containerRef.current?.scrollBy({ top: -400, behavior: 'smooth' }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ebook, isFullscreen, onClose]);

  const scrollToHeading = (id: string) => { const el = document.getElementById(id); if (el) { (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'start' }); setShowToc(false); } };

  if (!ebook) return null;
  const themeConfig = THEME_CONFIG[theme];
  const fontConfig = FONT_SIZES[fontSize];

  return (
    <AnimatePresence mode="wait">
      <motion.div key="reader-root" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cn('fixed inset-0 z-[200] flex flex-col', themeConfig.bg, themeConfig.text)}>
        <div className={cn('flex items-center justify-between px-4 h-14 border-b shrink-0 backdrop-blur-xl', themeConfig.toolbar, themeConfig.border)}>
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Button variant="ghost" size="sm" onClick={onClose} className={cn('gap-1 shrink-0', themeConfig.text)}><X className="w-4 h-4" /><span className="hidden sm:inline">{t('common.close')}</span></Button>
            <div className="min-w-0 flex-1 px-2"><p className="text-sm font-semibold truncate">{ebook.title}</p><p className="text-[10px] opacity-70 truncate">{t('reader.byAuthor', { author: ebook.author })}</p></div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {headings.length > 0 && <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0', themeConfig.text)} onClick={() => setShowToc(v => !v)} title={t('reader.toc')}><List className="w-4 h-4" /></Button>}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/5 dark:bg-white/5">
              {(['sm', 'md', 'lg', 'xl'] as FontSize[]).map(fs => (
                <button key={fs} onClick={() => setFontSize(fs)} className={cn('px-2 py-1 rounded-md text-xs font-medium transition-all', fontSize === fs ? 'bg-primary text-primary-foreground shadow-sm' : cn('opacity-60 hover:opacity-100', themeConfig.text))}>{FONT_SIZES[fs].label}</button>
              ))}
            </div>
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/5 dark:bg-white/5">
              {(Object.keys(THEME_CONFIG) as Theme[]).map((th) => { const cfg = THEME_CONFIG[th]; const Icon = cfg.icon; return (
                <button key={th} onClick={() => setTheme(th)} className={cn('p-1.5 rounded-md transition-all', theme === th ? 'bg-primary text-primary-foreground shadow-sm' : cn('opacity-60 hover:opacity-100', themeConfig.text))} title={t('reader.modeTitle', { mode: t(cfg.labelKey) })}><Icon className="w-3.5 h-3.5" /></button>
              ); })}
            </div>
            <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0 hidden sm:flex', themeConfig.text)} onClick={toggleFullscreen} title={t('reader.fullscreen')}>{isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</Button>
          </div>
        </div>
        <div className={cn('h-1 shrink-0', themeConfig.border, 'border-b')}><div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${scrollProgress}%` }} /></div>
        <div className="flex-1 flex overflow-hidden">
          <AnimatePresence>
            {showToc && headings.length > 0 && (
              <motion.div initial={{ width: 0, opacity: 0 }} animate={{ width: 240, opacity: 1 }} exit={{ width: 0, opacity: 0 }} className={cn('border-e overflow-y-auto custom-scrollbar shrink-0', themeConfig.border, theme === 'dark' ? 'bg-zinc-950/50' : theme === 'sepia' ? 'bg-[#e8dcc0]' : 'bg-white/50')}>
                <div className="p-3">
                  <div className="text-[10px] font-semibold opacity-60 mb-2 uppercase tracking-wide">{t('reader.contents')}</div>
                  {headings.map((h) => (
                    <button key={h.id} onClick={() => scrollToHeading(h.id)} className={cn('w-full text-start py-1.5 px-2 rounded-md text-xs transition-colors hover:bg-black/5 dark:hover:bg-white/5', h.level === 1 && 'font-bold', h.level === 2 && 'font-semibold ps-4', h.level === 3 && 'ps-6', h.level === 4 && 'ps-8 opacity-70')}>{h.text}</button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={containerRef} className="flex-1 overflow-y-auto custom-scrollbar">
            <div className="max-w-3xl mx-auto px-6 py-10 sm:px-10 sm:py-16">
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-10 text-center">
                <div className={cn('inline-block w-20 h-28 rounded-xl bg-gradient-to-br shadow-xl mb-6 flex items-center justify-center', ebook.coverGradient || 'from-emerald-600 to-teal-700')}><BookOpen className="w-8 h-8 text-white/80" /></div>
                <h1 className="text-3xl sm:text-4xl font-bold mb-2">{ebook.title}</h1>
                <p className="text-lg opacity-70">{t('reader.byAuthor', { author: ebook.author })}</p>
                <div className="flex justify-center gap-2 mt-4"><Badge variant="secondary">{ebook.category}</Badge><Badge variant="secondary">{ebook.language}</Badge>{ebook.pages > 0 && <Badge variant="secondary">{t('reader.pagesCount', { count: ebook.pages })}</Badge>}</div>
              </motion.div>
              <div ref={contentRef} className="reader-content" style={{ fontSize: fontConfig.html, lineHeight: 1.8 }} dangerouslySetInnerHTML={{ __html: ebook.content || `<p>${t('reader.noContent')}</p>` }} />
              <div className={cn('mt-16 pt-8 border-t text-center opacity-60', themeConfig.border)}><p className="text-sm">{t('reader.endOf', { title: ebook.title })}</p><p className="text-xs mt-1">{t('reader.readInMode', { mode: t(THEME_CONFIG[theme].labelKey) })}</p></div>
            </div>
          </div>
        </div>
      </motion.div>
      <style dangerouslySetInnerHTML={{ __html: READER_CSS }} />
    </AnimatePresence>
  );
}
