'use client';

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Copy, Check, Terminal, ArrowLeft, Download, FolderOpen, Rocket, FileArchive, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function SetupExportView() {
  const [script, setScript] = useState<string | null>(null);
  const [scriptLoading, setScriptLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zipStatus, setZipStatus] = useState<'idle' | 'trying' | 'success' | 'failed'>('idle');

  // ── ZIP Download with multiple fallback methods ──
  const handleZipDownload = useCallback(async () => {
    setZipStatus('trying');
    setError(null);

    // Method 1: Direct link (most reliable if proxy allows)
    try {
      const link = document.createElement('a');
      link.href = '/noor-app.zip';
      link.download = 'noor-app.zip';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => document.body.removeChild(link), 200);
      setZipStatus('success');
      setTimeout(() => setZipStatus('idle'), 5000);
      return;
    } catch { /* fall through */ }

    // Method 2: Fetch as blob, create object URL
    try {
      const res = await fetch('/api/download-zip');
      if (!res.ok) throw new Error('Fetch failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'noor-app.zip';
      a.click();
      URL.revokeObjectURL(url);
      setZipStatus('success');
      setTimeout(() => setZipStatus('idle'), 5000);
      return;
    } catch { /* fall through */ }

    // Method 3: Fetch as array buffer → base64 → data URI
    try {
      const res = await fetch('/api/download-zip');
      if (!res.ok) throw new Error('Fetch failed');
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const b64 = btoa(binary);
      const a = document.createElement('a');
      a.href = 'data:application/zip;base64,' + b64;
      a.download = 'noor-app.zip';
      a.click();
      setZipStatus('success');
      setTimeout(() => setZipStatus('idle'), 5000);
      return;
    } catch { /* fall through */ }

    setZipStatus('failed');
    setError('ZIP download was blocked. Use the "Setup Script" tab below instead.');
  }, []);

  // ── Setup Script methods ──
  const fetchScript = useCallback(async () => {
    setScriptLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/setup-script');
      if (!res.ok) throw new Error('Failed to generate setup script');
      const text = await res.text();
      setScript(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setScriptLoading(false);
    }
  }, []);

  const handleCopy = useCallback(async () => {
    if (!script) return;
    try {
      await navigator.clipboard.writeText(script);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = script;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  }, [script]);

  const handleBack = useCallback(() => {
    window.location.hash = '';
  }, []);

  return (
    <div className="min-h-screen bg-[#0C0A09] text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-[#0C0A09]/80 backdrop-blur-md border-b border-white/5">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="text-white/60 hover:text-white hover:bg-white/10 -ml-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Back
          </Button>
          <div className="flex-1" />
          <span className="text-xs text-white/30 font-mono">Export</span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 sm:py-12">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-8"
        >
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-5">
            <Download className="w-8 h-8 text-emerald-400" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-3">
            Get Project on Your PC
          </h1>
          <p className="text-white/50 max-w-lg mx-auto leading-relaxed text-sm sm:text-base">
            Complete Noor Islamic App source code — 433 KB zip with all files
          </p>
        </motion.div>

        {/* Error Banner */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/20"
          >
            <AlertCircle className="w-5 h-5 text-red-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-red-300 text-sm font-medium">Download blocked</p>
              <p className="text-red-400/70 text-xs mt-1">{error}</p>
            </div>
          </motion.div>
        )}

        {/* Two Method Tabs */}
        <Tabs defaultValue="zip" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6 bg-white/[0.04] border border-white/[0.06] h-auto p-1">
            <TabsTrigger
              value="zip"
              className="py-2.5 text-sm data-[state=active]:bg-emerald-600 data-[state=active]:text-white rounded-lg transition-all"
            >
              <FileArchive className="w-4 h-4 mr-2" />
              ZIP Download
            </TabsTrigger>
            <TabsTrigger
              value="script"
              className="py-2.5 text-sm data-[state=active]:bg-emerald-600 data-[state=active]:text-white rounded-lg transition-all"
            >
              <Terminal className="w-4 h-4 mr-2" />
              Setup Script
            </TabsTrigger>
          </TabsList>

          {/* ── TAB 1: ZIP DOWNLOAD ── */}
          <TabsContent value="zip">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="bg-white/[0.03] border-white/[0.06]">
                <CardContent className="py-10 flex flex-col items-center gap-6">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                      <FileArchive className="w-7 h-7 text-emerald-400" />
                    </div>
                    <p className="text-white/60 text-sm">noor-app.zip — 433 KB</p>
                  </div>

                  <Button
                    onClick={handleZipDownload}
                    disabled={zipStatus === 'trying'}
                    size="lg"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-10 h-13 text-base rounded-xl shadow-lg shadow-emerald-900/30 transition-all duration-200 hover:shadow-emerald-800/40 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                  >
                    {zipStatus === 'trying' ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        Trying to download...
                      </>
                    ) : zipStatus === 'success' ? (
                      <>
                        <Check className="w-5 h-5 mr-2" />
                        Download Started!
                      </>
                    ) : (
                      <>
                        <Download className="w-5 h-5 mr-2" />
                        Download ZIP
                      </>
                    )}
                  </Button>

                  {zipStatus === 'failed' && (
                    <p className="text-amber-400/80 text-xs text-center max-w-sm">
                      If the download didn&apos;t start, the proxy may block zip files.
                      Switch to the <strong>Setup Script</strong> tab — it always works.
                    </p>
                  )}

                  <div className="w-full max-w-sm mt-2 space-y-3">
                    <div className="flex items-start gap-3 text-left">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center justify-center mt-0.5">1</span>
                      <p className="text-white/50 text-xs leading-relaxed">Click <strong className="text-white/70">Download ZIP</strong> above</p>
                    </div>
                    <div className="flex items-start gap-3 text-left">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center justify-center mt-0.5">2</span>
                      <p className="text-white/50 text-xs leading-relaxed">Extract the zip on your PC</p>
                    </div>
                    <div className="flex items-start gap-3 text-left">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center justify-center mt-0.5">3</span>
                      <p className="text-white/50 text-xs leading-relaxed">
                        Open terminal in the folder and run:
                        <code className="block mt-1 px-2 py-1 bg-[#0a0908] rounded text-emerald-300 font-mono text-[11px]">
                          npm install<br />npx prisma generate<br />npx prisma db push<br />npm run dev
                        </code>
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </TabsContent>

          {/* ── TAB 2: SETUP SCRIPT ── */}
          <TabsContent value="script">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-4"
            >
              {!script ? (
                <Card className="bg-white/[0.03] border-white/[0.06]">
                  <CardContent className="py-10 flex flex-col items-center gap-5">
                    <p className="text-white/50 text-sm">
                      This method copies a self-contained bash script that creates the entire project
                    </p>
                    <Button
                      onClick={fetchScript}
                      disabled={scriptLoading}
                      size="lg"
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-8 h-12 text-base rounded-xl shadow-lg shadow-emerald-900/30 transition-all duration-200 hover:shadow-emerald-800/40 hover:scale-[1.02] active:scale-[0.98]"
                    >
                      {scriptLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <Download className="w-5 h-5 mr-2" />
                          Load Setup Script
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <Card className="bg-white/[0.03] border-white/[0.06] overflow-hidden">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div>
                        <CardTitle className="text-base text-white/90 flex items-center gap-2">
                          <span className="text-emerald-400">📄</span>
                          Script Ready — {(script.length / 1024).toFixed(0)} KB
                        </CardTitle>
                        <CardDescription className="text-white/40 mt-1 text-xs">
                          Copy, paste into terminal, and run
                        </CardDescription>
                      </div>
                      <Button
                        onClick={handleCopy}
                        size="lg"
                        className={`font-semibold px-6 h-11 rounded-xl transition-all duration-200 active:scale-[0.97] ${
                          copied
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white hover:scale-[1.02]'
                        }`}
                      >
                        {copied ? (
                          <><Check className="w-4 h-4 mr-1.5" />Copied!</>
                        ) : (
                          <><Copy className="w-4 h-4 mr-1.5" />Copy Script</>
                        )}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="relative">
                      <pre className="bg-[#0a0908] border border-white/[0.06] rounded-xl p-4 text-[11px] sm:text-xs leading-relaxed text-white/50 font-mono max-h-80 overflow-y-auto">
                        {script}
                      </pre>
                      <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-[#0a0908] to-transparent rounded-b-xl pointer-events-none" />
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Script instructions */}
              <Card className="bg-white/[0.03] border-white/[0.06]">
                <CardContent className="pt-5 pb-5">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center justify-center">1</span>
                      <p className="text-white/50 text-xs">Click <strong className="text-white/70">Load Setup Script</strong>, then <strong className="text-white/70">Copy Script</strong></p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center justify-center">2</span>
                      <p className="text-white/50 text-xs">
                        Open terminal and paste:
                        <code className="block mt-1 px-2 py-1 bg-[#0a0908] rounded text-emerald-300 font-mono text-[11px]">bash &gt; setup-noor.sh</code>
                        Then press <kbd className="px-1 py-0.5 bg-emerald-950/60 text-emerald-300 rounded text-[11px] font-mono ml-1">Ctrl+D</kbd> to save
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center justify-center">3</span>
                      <p className="text-white/50 text-xs">
                        Run it:
                        <code className="block mt-1 px-2 py-1 bg-[#0a0908] rounded text-emerald-300 font-mono text-[11px]">bash setup-noor.sh</code>
                        Then:
                        <code className="block mt-1 px-2 py-1 bg-[#0a0908] rounded text-emerald-300 font-mono text-[11px]">cd noor-app && npm run dev</code>
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </TabsContent>
        </Tabs>

        {/* Note */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="mt-8 text-center text-white/20 text-xs"
        >
          Requires <span className="text-white/35">Node.js 18+</span> and <span className="text-white/35">npm</span> ·
          After extracting, create <code className="text-emerald-400/50">.env.local</code> with <code className="text-emerald-400/50">DATABASE_URL=&quot;file:./db/noor.db&quot;</code>
        </motion.p>
      </main>
    </div>
  );
}