'use client';

import { useState, useCallback, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/admin-client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  ChevronDown,
  ChevronRight,
  Save,
  RotateCcw,
  Loader2,
  Pencil,
  Check,
  AlertCircle,
  Eye,
  Zap,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

interface ContentItem {
  id: string;
  key: string;
  value: string;
  type: string;
  section: string;
  updatedAt: string;
}

const SECTIONS = [
  { id: 'hero', label: 'Hero Section', icon: '🏠' },
  { id: 'features', label: 'Features Section', icon: '✨' },
  { id: 'how', label: 'How It Works', icon: '📋' },
  { id: 'faq', label: 'FAQ Section', icon: '❓' },
  { id: 'cta', label: 'Call to Action', icon: '🚀' },
  { id: 'footer', label: 'Footer', icon: '📄' },
];

const SECTION_FIELDS: Record<string, { key: string; label: string; type: 'input' | 'textarea' }[]> = {
  hero: [
    { key: 'hero_title', label: 'Hero Title', type: 'input' },
    { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'input' },
    { key: 'hero_description', label: 'Hero Description', type: 'textarea' },
  ],
  features: [
    { key: 'features_title', label: 'Features Title', type: 'input' },
    { key: 'features_subtitle', label: 'Features Subtitle', type: 'input' },
    { key: 'features_description', label: 'Features Description', type: 'textarea' },
  ],
  how: [
    { key: 'how_title', label: 'Section Title', type: 'input' },
    { key: 'how_subtitle', label: 'Section Subtitle', type: 'input' },
    { key: 'how_description', label: 'Section Description', type: 'textarea' },
  ],
  faq: [
    { key: 'faq_title', label: 'FAQ Title', type: 'input' },
    { key: 'faq_subtitle', label: 'FAQ Subtitle', type: 'input' },
    { key: 'faq_description', label: 'FAQ Description', type: 'textarea' },
  ],
  cta: [
    { key: 'cta_title', label: 'CTA Title', type: 'input' },
    { key: 'cta_subtitle', label: 'CTA Subtitle', type: 'input' },
    { key: 'cta_description', label: 'CTA Description', type: 'textarea' },
  ],
  footer: [
    { key: 'footer_text', label: 'Footer Text', type: 'input' },
    { key: 'footer_description', label: 'Footer Description', type: 'textarea' },
  ],
};

export default function ContentEditorView() {
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const queryClient = useQueryClient();

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        if (expandedSection) {
          handleSaveSection(expandedSection);
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'p') {
        e.preventDefault();
        setShowPreview((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expandedSection]);

  const { data: content, isLoading, isError, refetch } = useQuery<ContentItem[]>({
    queryKey: ['admin-content'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/content');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
  });

  const contentMap = useMemo(() => {
    const map: Record<string, ContentItem> = {};
    if (content) {
      for (const item of content) {
        map[item.key] = item;
      }
    }
    return map;
  }, [content]);

  const saveMutation = useMutation({
    mutationFn: async (items: { key: string; value: string; type: string; section: string }[]) => {
      const res = await adminFetch('/api/admin/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const result = await res.json();
      // The no-DB fallback answers { success: true, persisted: false } —
      // don't claim the content was saved when nothing was written.
      if (result?.persisted === false) {
        throw new Error('Database not available — changes were not saved');
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-content'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      setHasChanges(false);
      toast.success('Content saved successfully');
    },
    onError: () => {
      toast.error('Failed to save content');
    },
  });

  const handleEdit = useCallback((key: string, value: string) => {
    setEditValues((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  }, []);

  const handleSaveSection = useCallback(
    (sectionId: string) => {
      const fields = SECTION_FIELDS[sectionId];
      if (!fields) return;

      const items = fields
        .map((f) => {
          const val = editValues[f.key];
          if (val === undefined) return null;
          return {
            key: f.key,
            value: val,
            type: f.type === 'textarea' ? 'text' : 'text',
            section: sectionId,
          };
        })
        .filter(Boolean) as { key: string; value: string; type: string; section: string }[];

      if (items.length > 0) {
        saveMutation.mutate(items);
      }
    },
    [editValues, saveMutation]
  );

  const handleResetSection = useCallback(
    (sectionId: string) => {
      const fields = SECTION_FIELDS[sectionId];
      if (!fields) return;

      const newValues = { ...editValues };
      for (const f of fields) {
        const existing = contentMap[f.key];
        newValues[f.key] = existing ? existing.value : '';
      }
      setEditValues(newValues);
      setHasChanges(false);
      toast.info('Changes discarded');
    },
    [editValues, contentMap]
  );

  const toggleSection = useCallback(
    (sectionId: string) => {
      if (expandedSection === sectionId) {
        setExpandedSection(null);
        return;
      }

      setExpandedSection(sectionId);

      // Load current values into edit state
      const fields = SECTION_FIELDS[sectionId];
      if (fields) {
        const newValues = { ...editValues };
        for (const f of fields) {
          if (newValues[f.key] === undefined) {
            const existing = contentMap[f.key];
            newValues[f.key] = existing ? existing.value : '';
          }
        }
        setEditValues(newValues);
      }
    },
    [expandedSection, editValues, contentMap]
  );

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5">
              <Skeleton className="h-6 w-40 mb-2" />
              <Skeleton className="h-4 w-60" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-8 text-center">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-white mb-1">Failed to load content</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mb-4">
          Editing is disabled until the content loads, so a failed request can never overwrite stored text.
        </p>
        <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header with actions */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-stone-800 dark:text-stone-200">Content Editor</h1>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={showPreview ? 'default' : 'ghost'}
            onClick={() => setShowPreview((prev) => !prev)}
            className="gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Preview</span>
          </Button>
          <kbd className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 text-xs text-stone-400 bg-stone-100 dark:bg-stone-800 rounded">
            <kbd className="px-1.5 py-0.5 bg-stone-200 dark:bg-stone-700 rounded">Ctrl</kbd>
            <span>+</span>
            <kbd className="px-1.5 py-0.5 bg-stone-200 dark:bg-stone-700 rounded">P</kbd>
          </kbd>
        </div>
      </div>

      {/* Unsaved changes indicator */}
      <AnimatePresence>
        {hasChanges && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg"
          >
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="text-sm text-amber-700 dark:text-amber-300">You have unsaved changes</p>
          </motion.div>
        )}
      </AnimatePresence>

      {SECTIONS.map((section) => {
        const fields = SECTION_FIELDS[section.id];
        const isExpanded = expandedSection === section.id;
        const sectionHasChanges = fields?.some((f) => editValues[f.key] !== contentMap[f.key]?.value);

        return (
          <Card key={section.id} className="overflow-hidden">
            <button
              onClick={() => toggleSection(section.id)}
              className="w-full text-left"
            >
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-lg">{section.icon}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                          {section.label}
                        </h3>
                        {sectionHasChanges && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 border-amber-300 dark:text-amber-400 dark:border-amber-500/30">
                            Modified
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-stone-400 mt-0.5">
                        {fields?.length ?? 0} editable fields
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-stone-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-stone-400" />
                    )}
                  </div>
                </div>
              </CardContent>
            </button>

            <AnimatePresence>
              {isExpanded && fields && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] as any }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-stone-100 dark:border-stone-800">
                    <div className="p-4 sm:p-5 space-y-4">
                      {fields.map((field) => (
                        <div key={field.key} className="space-y-1.5">
                          <Label
                            htmlFor={field.key}
                            className="text-xs font-medium text-stone-600 dark:text-stone-400 uppercase tracking-wider"
                          >
                            {field.label}
                          </Label>
                          {field.type === 'input' ? (
                            <div className="relative group">
                              <Input
                                id={field.key}
                                value={editValues[field.key] ?? ''}
                                onChange={(e) => handleEdit(field.key, e.target.value)}
                                className="pr-8 bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 focus:border-emerald-500"
                                placeholder={`Enter ${field.label.toLowerCase()}`}
                              />
                              <Pencil className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-300 group-focus-within:text-emerald-500 transition-colors pointer-events-none" />
                            </div>
                          ) : (
                            <Textarea
                              id={field.key}
                              value={editValues[field.key] ?? ''}
                              onChange={(e) => handleEdit(field.key, e.target.value)}
                              className="min-h-[80px] bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 focus:border-emerald-500 resize-y"
                              placeholder={`Enter ${field.label.toLowerCase()}`}
                            />
                          )}
                        </div>
                      ))}

                      <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                        <Button
                          size="sm"
                          onClick={() => handleSaveSection(section.id)}
                          disabled={saveMutation.isPending}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          {saveMutation.isPending ? (
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5 mr-1.5" />
                          )}
                          Save Changes
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleResetSection(section.id)}
                          disabled={saveMutation.isPending}
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                          Reset
                        </Button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </Card>
        );
      })}
    </div>
  );
}