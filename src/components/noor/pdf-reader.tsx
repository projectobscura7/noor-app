'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Sun, Moon, BookOpen, Maximize2, Minimize2, ExternalLink,
  Loader2, List, Bookmark, BookmarkCheck,
  Download, AlertCircle, FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { type Ebook } from '@/lib/ebook-types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

type Theme = 'light' | 'dark' | 'sepia';

interface PdfReaderProps {
  ebook: Ebook | null;
  onClose: () => void;
}

const THEME_CONFIG: Record<Theme, {
  bg: string; text: string; toolbar: string; border: string; icon: React.ComponentType<{ className?: string }>; labelKey: string;
}> = {
  light: { bg: 'bg-stone-50', text: 'text-stone-900', toolbar: 'bg-white/95 border-stone-200', border: 'border-stone-200', icon: Sun, labelKey: 'reader.light' },
  dark: { bg: 'bg-zinc-950', text: 'text-zinc-100', toolbar: 'bg-zinc-900/95 border-zinc-800', border: 'border-zinc-800', icon: Moon, labelKey: 'reader.dark' },
  sepia: { bg: 'bg-[#f4ecd8]', text: 'text-[#5b4636]', toolbar: 'bg-[#ede0c8]/95 border-[#d4c4a0]', border: 'border-[#d4c4a0]', icon: BookOpen, labelKey: 'reader.sepia' },
};

const STORAGE_KEY = 'noor-pdf-reader-settings';

export function PdfReader({ ebook, onClose }: PdfReaderProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>('light');
  const [zoom, setZoom] = useState(1.2);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    try { const s = localStorage.getItem(STORAGE_KEY); if (s) { const p = JSON.parse(s); if (p.theme) setTheme(p.theme); if (p.zoom) setZoom(p.zoom); } } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme, zoom })); } catch {} }, [theme, zoom]);

  useEffect(() => {
    if (!ebook) return;
    let cancelled = false;
    async function loadPdf() {
      setLoading(true); setError(null); setPage(1); setTotalPages(0);
      try {
        const pdfjsLib: any = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const proxyUrl = `/api/ebooks/${ebook!.id}/stream`;
        const response = await fetch(proxyUrl);
        if (!response.ok) throw new Error(`Server returned ${response.status}`);
        const arrayBuffer = await response.arrayBuffer();
        if (cancelled) return;
        const doc = await pdfjsLib.getDocument({ data: arrayBuffer, cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/cmaps/', cMapPacked: true }).promise;
        if (cancelled) { try { doc.destroy(); } catch {} return; }
        pdfDocRef.current = doc;
        setTotalPages(doc.numPages);
        try { const bm = localStorage.getItem(`noor-pdf-bookmarks-${ebook!.id}`); if (bm) setBookmarks(JSON.parse(bm)); } catch {}
        setLoading(false);
        requestAnimationFrame(() => { requestAnimationFrame(() => { if (!cancelled) renderPage(1, doc); }); });
      } catch {
        if (!cancelled) { setError(t('reader.loadFailed')); setLoading(false); }
      }
    }
    loadPdf();
    return () => { cancelled = true; if (pdfDocRef.current) { try { pdfDocRef.current.destroy(); } catch {} pdfDocRef.current = null; } };
  }, [ebook, t]);

  const renderPage = useCallback(async (pageNum: number, doc?: any) => {
    const pdfDoc = doc || pdfDocRef.current;
    if (!pdfDoc || !canvasRef.current) return;
    setRendering(true);
    try {
      const page = await pdfDoc.getPage(pageNum);
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;
      const viewport = page.getViewport({ scale: zoom });
      const dpr = window.devicePixelRatio || 1;
      canvas.width = viewport.width * dpr;
      canvas.height = viewport.height * dpr;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      context.scale(dpr, dpr);
      await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise;
    } catch (err) { console.error('Page render error:', err); }
    finally { setRendering(false); }
  }, [zoom]);

  useEffect(() => { if (pdfDocRef.current && page > 0) renderPage(page); }, [zoom, page, renderPage]);

  useEffect(() => {
    if (!ebook) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (isFullscreen) { document.exitFullscreen?.(); setIsFullscreen(false); } else onClose(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); if (page > 1) setPage(p => p - 1); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); if (page < totalPages) setPage(p => p + 1); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(z => Math.min(z + 0.2, 3)); }
      else if (e.key === '-') { e.preventDefault(); setZoom(z => Math.max(z - 0.2, 0.5)); }
      else if (e.key === 'b' || e.key === 'B') { e.preventDefault(); toggleBookmark(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ebook, page, totalPages, isFullscreen]);

  const toggleBookmark = () => {
    setBookmarks(prev => {
      const next = prev.includes(page) ? prev.filter(p => p !== page) : [...prev, page].sort((a, b) => a - b);
      try { localStorage.setItem(`noor-pdf-bookmarks-${ebook?.id}`, JSON.stringify(next)); } catch {}
      toast.success(prev.includes(page) ? t('quran.toastBookmarkRemoved') : t('reader.pageBookmarked', { page }));
      return next;
    });
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) { document.documentElement.requestFullscreen?.(); setIsFullscreen(true); }
    else { document.exitFullscreen?.(); setIsFullscreen(false); }
  };

  if (!ebook) return null;
  const themeConfig = THEME_CONFIG[theme];

  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cn('fixed inset-0 z-[200] flex flex-col', themeConfig.bg, themeConfig.text)}>
        <div className={cn('flex items-center justify-between px-4 h-14 border-b shrink-0 backdrop-blur-xl', themeConfig.toolbar, themeConfig.border)}>
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Button variant="ghost" size="sm" onClick={onClose} className={cn('gap-1 shrink-0', themeConfig.text)}><X className="w-4 h-4" /><span className="hidden sm:inline">{t('common.close')}</span></Button>
            <div className="min-w-0 flex-1 px-2"><p className="text-sm font-semibold truncate">{ebook.title}</p><p className="text-[10px] opacity-70 truncate">{ebook.author} · {ebook.fileName}</p></div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {totalPages > 0 && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-black/5 dark:bg-white/5">
                <input type="number" min={1} max={totalPages} value={page} onChange={(e) => { const p = parseInt(e.target.value) || 1; if (p >= 1 && p <= totalPages) setPage(p); }} className="w-12 bg-transparent text-center text-sm font-mono outline-none" />
                <span className="text-xs opacity-60">/ {totalPages}</span>
              </div>
            )}
            <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0', bookmarks.includes(page) && 'text-amber-500')} onClick={toggleBookmark} title={t('reader.bookmarkPage')}>{bookmarks.includes(page) ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}</Button>
            <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0', themeConfig.text)} onClick={() => setZoom(z => Math.max(z - 0.2, 0.5))} title={t('reader.zoomOut')} disabled={zoom <= 0.5}><ZoomOut className="w-4 h-4" /></Button>
            <span className="text-xs font-mono w-12 text-center">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0', themeConfig.text)} onClick={() => setZoom(z => Math.min(z + 0.2, 3))} title={t('reader.zoomIn')} disabled={zoom >= 3}><ZoomIn className="w-4 h-4" /></Button>
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-black/5 dark:bg-white/5">
              {(Object.keys(THEME_CONFIG) as Theme[]).map((th) => { const cfg = THEME_CONFIG[th]; const Icon = cfg.icon; return (
                <button key={th} onClick={() => setTheme(th)} className={cn('p-1.5 rounded-md transition-all', theme === th ? 'bg-primary text-primary-foreground shadow-sm' : cn('opacity-60 hover:opacity-100', themeConfig.text))} title={t('reader.modeTitle', { mode: t(cfg.labelKey) })}><Icon className="w-3.5 h-3.5" /></button>
              ); })}
            </div>
            <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0 hidden sm:flex', themeConfig.text)} onClick={toggleFullscreen} title={t('reader.fullscreen')}>{isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</Button>
            <Button variant="ghost" size="sm" className={cn('h-8 w-8 p-0', themeConfig.text)} onClick={() => window.open(ebook.fileUrl, '_blank')} title={t('reader.openInNewTab')}><ExternalLink className="w-4 h-4" /></Button>
          </div>
        </div>
        <div className="flex-1 flex overflow-hidden">
          <AnimatePresence>
            {showThumbnails && totalPages > 0 && (
              <motion.div initial={{ width: 0, opacity: 0 }} animate={{ width: 200, opacity: 1 }} exit={{ width: 0, opacity: 0 }} className={cn('border-e overflow-y-auto custom-scrollbar shrink-0', themeConfig.border, theme === 'dark' ? 'bg-zinc-950/50' : theme === 'sepia' ? 'bg-[#e8dcc0]' : 'bg-white/50')}>
                <div className="p-2 space-y-2">
                  {bookmarks.length > 0 && (
                    <div className="mb-3 p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
                      <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 mb-1.5 flex items-center gap-1"><BookmarkCheck className="w-3 h-3" />{t('reader.bookmarksHeader', { count: bookmarks.length })}</div>
                      <div className="flex flex-wrap gap-1">{bookmarks.map(bm => <button key={bm} onClick={() => setPage(bm)} className="px-1.5 py-0.5 text-[10px] rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 font-mono">{bm}</button>)}</div>
                    </div>
                  )}
                  <div className="text-[10px] font-semibold opacity-60 px-1 mb-1">{t('reader.pages')}</div>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <button key={p} onClick={() => setPage(p)} className={cn('w-full flex items-center gap-2 p-1.5 rounded-md text-xs transition-colors', page === p ? 'bg-primary text-primary-foreground' : cn('hover:bg-black/5 dark:hover:bg-white/5', themeConfig.text))}>
                      <span className="font-mono w-8 text-center">{p}</span>
                      {bookmarks.includes(p) && <Bookmark className="w-2.5 h-2.5 fill-current" />}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex-1 flex flex-col items-center overflow-auto custom-scrollbar relative">
            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center"><Loader2 className="w-10 h-10 text-primary animate-spin mb-3" /><p className="text-sm opacity-70">{t('reader.loadingPdf')}</p><p className="text-xs opacity-50 mt-1">{ebook.fileName}</p></div>
            ) : error ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                <AlertCircle className="w-12 h-12 mb-3 text-destructive" />
                <p className="text-sm font-medium mb-1">{t('reader.renderFailed')}</p>
                <p className="text-xs opacity-60 mb-4 max-w-md">{error}</p>
                <div className="flex gap-2">
                  <Button onClick={() => window.open(ebook.fileUrl, '_blank')} className="gap-1.5"><ExternalLink className="w-4 h-4" />{t('reader.openInNewTabButton')}</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center p-4 min-h-full">
                {rendering && (<div className="absolute top-4 left-1/2 -translate-x-1/2 z-10"><div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/10 dark:bg-white/10 backdrop-blur"><Loader2 className="w-3 h-3 animate-spin" /><span className="text-xs">{t('reader.rendering')}</span></div></div>)}
                <canvas ref={canvasRef} className="shadow-xl rounded-sm" style={{ filter: theme === 'dark' ? 'invert(1) hue-rotate(180deg)' : theme === 'sepia' ? 'sepia(0.6) saturate(1.3) brightness(0.95)' : 'none' }} />
                <div className="flex items-center gap-2 mt-6 mb-2">
                  <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className={cn('gap-1', themeConfig.text, themeConfig.border)}><ChevronLeft className="w-4 h-4" />{t('reader.prev')}</Button>
                  <span className="text-xs font-mono px-3 py-1 rounded bg-black/5 dark:bg-white/5">{t('reader.pageOf', { page, total: totalPages })}</span>
                  <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className={cn('gap-1', themeConfig.text, themeConfig.border)}>{t('reader.next')}<ChevronRight className="w-4 h-4" /></Button>
                </div>
              </div>
            )}
          </div>
        </div>
        {!loading && !error && (
          <div className={cn('flex items-center justify-between px-4 h-8 border-t text-[10px] shrink-0', themeConfig.toolbar, themeConfig.border)}>
            <div className="flex items-center gap-3 opacity-70"><span className="flex items-center gap-1"><FileText className="w-3 h-3" />{ebook.category}</span><span>{t('reader.pagesCount', { count: ebook.pages })}</span><span>{t('reader.bookmarksCount', { count: bookmarks.length })}</span></div>
            <div className="flex items-center gap-3 opacity-60"><span className="hidden sm:inline">{t('reader.shortcuts')}</span><Button variant="ghost" size="sm" className={cn('h-6 px-2 text-[10px] gap-1', themeConfig.text)} onClick={() => setShowThumbnails(v => !v)}><List className="w-3 h-3" />{showThumbnails ? t('reader.hide') : t('reader.pages')}</Button></div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
