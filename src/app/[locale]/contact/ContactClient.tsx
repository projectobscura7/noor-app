'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Mail, MapPin, Clock, Send, Loader2, CheckCircle, AlertCircle, ArrowLeft, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { useState } from 'react';

interface ContactClientProps {
  locale: string;
}

export default function ContactClient({ locale }: ContactClientProps) {
  const t = useTranslations('contact') as any;
  const tCommon = useTranslations('common') as any;
  const tNav = useTranslations('nav') as any;
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.email || !formData.subject || !formData.message) {
      toast.error(tCommon('error') || 'Please fill in all fields');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      toast.error(tCommon('error') || 'Please enter a valid email');
      return;
    }

    setStatus('loading');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, honeypot: '' }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed to send');

      setStatus('success');
      setFormData({ name: '', email: '', subject: '', message: '' });
      toast.success(t('success') || 'Message sent!', { description: 'We\'ll get back to you soon.' });
    } catch (err) {
      setStatus('error');
      toast.error(t('error') || 'Failed to send', { description: 'Please try again later.' });
    }
  };

  return (
    <div className="min-h-screen safe-area-page bg-[#0C0A09]">
      <section className="relative py-20 sm:py-28 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto text-center">
          <Link 
            href={`/${locale}`} 
            className="inline-flex items-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {tNav('home') || 'Home'}
          </Link>
          <span className="inline-block px-3 py-1 text-sm font-medium text-emerald-400 bg-emerald-500/10 rounded-full mb-6">
            {t('title') || 'Contact Us'}
          </span>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
            {t('subtitle') || 'Get in Touch'}
          </h1>
          <p className="text-xl sm:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            {t('description') || 'Have questions, suggestions, or just want to say hello? We\'d love to hear from you.'}
          </p>
        </div>
      </section>

      <section className="py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
            {/* Contact Form */}
            <Card className="bg-white/5 border-white/10 h-full">
              <CardHeader>
                <CardTitle className="text-2xl">{t('name') || 'Send us a Message'}</CardTitle>
                <CardDescription>{t('respondTime') || 'We typically respond within 24-48 hours'}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="name">{t('nameLabel') || 'Name'} <span className="text-red-500">*</span></Label>
                      <Input
                        id="name"
                        name="name"
                        placeholder={t('namePlaceholder') || 'Your name'}
                        value={formData.name}
                        onChange={handleChange}
                        required
                        disabled={status === 'loading'}
                      />
                    </div>
                    <div>
                      <Label htmlFor="email">{t('emailLabel') || 'Email'} <span className="text-red-500">*</span></Label>
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        placeholder={t('emailPlaceholder') || 'your@email.com'}
                        value={formData.email}
                        onChange={handleChange}
                        required
                        disabled={status === 'loading'}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="subject">{t('subjectLabel') || 'Subject'} <span className="text-red-500">*</span></Label>
                    <select
                      id="subject"
                      name="subject"
                      value={formData.subject}
                      onChange={handleChange}
                      required
                      disabled={status === 'loading'}
                      className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/30 transition-colors"
                    >
                      <option value="">{t('subjectPlaceholder') || 'Select a topic'}</option>
                      <option value="General Inquiry">{t('subjects.general') || 'General Inquiry'}</option>
                      <option value="Technical Support">{t('subjects.support') || 'Technical Support'}</option>
                      <option value="Feature Request">{t('subjects.feature') || 'Feature Request'}</option>
                      <option value="Bug Report">{t('subjects.bug') || 'Bug Report'}</option>
                      <option value="Partnership">{t('subjects.partnership') || 'Partnership / Business'}</option>
                      <option value="Press / Media">{t('subjects.press') || 'Press / Media'}</option>
                      <option value="Other">{t('subjects.other') || 'Other'}</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="message">{t('messageLabel') || 'Message'} <span className="text-red-500">*</span></Label>
                    <Textarea
                      id="message"
                      name="message"
                      placeholder={t('messagePlaceholder') || 'Tell us how we can help...'}
                      value={formData.message}
                      onChange={handleChange}
                      rows={5}
                      required
                      disabled={status === 'loading'}
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('minChars') || 'Minimum 10 characters'}</p>
                  </div>
                  
                  {/* Honeypot */}
                  <input type="hidden" name="honeypot" value="" />
                  
                  <Button type="submit" className="w-full" disabled={status === 'loading'}>
                    {status === 'loading' ? (
                      <>
                        <Loader2 className="w-4 h-4 me-2 animate-spin" />
                        {t('sending') || 'Sending...'}
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 me-2" />
                        {t('send') || 'Send Message'}
                      </>
                    )}
                  </Button>
                  
                  {status === 'success' && (
                    <div className="flex items-center gap-2 text-emerald-400 text-sm">
                      <CheckCircle className="w-4 h-4" />
                      {t('success') || 'Message sent successfully! We\'ll get back to you soon.'}
                    </div>
                  )}
                  {status === 'error' && (
                    <div className="flex items-center gap-2 text-red-400 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {t('error') || 'Failed to send. Please try again later.'}
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* Contact Info */}
            <Card className="bg-white/5 border-white/10 h-full">
              <CardHeader>
                <CardTitle className="text-2xl">{t('otherWays') || 'Other Ways to Reach Us'}</CardTitle>
                <CardDescription>{t('helpText') || 'We\'re here to help'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
                    <Mail className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg mb-1">{t('emailTitle') || 'Email Us'}</h3>
                    <p className="text-muted-foreground">{process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@noor.app'}</p>
                    <p className="text-sm text-muted-foreground mt-1">{t('emailDesc') || 'For general inquiries and support'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                    <MessageSquare className="w-6 h-6 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg mb-1">{t('feedbackTitle') || 'In-App Feedback'}</h3>
                    <p className="text-muted-foreground">{t('feedbackDesc') || 'Use the feedback widget in the app'}</p>
                    <p className="text-sm text-muted-foreground mt-1">{t('feedbackDetail') || 'For bug reports and feature requests'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                    <Clock className="w-6 h-6 text-purple-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg mb-1">{t('responseTitle') || 'Response Time'}</h3>
                    <p className="text-muted-foreground">{t('responseTime') || 'Usually within 24-48 hours'}</p>
                    <p className="text-sm text-muted-foreground mt-1">{t('businessDays') || 'Business days, Mon-Fri'}</p>
                  </div>
                </div>

                <Separator className="my-4" />

                <div>
                  <h4 className="font-semibold mb-3">{t('beforeContact') || 'Before you contact us...'}</h4>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-emerald-400" /> {t('checkFAQ') || 'Check our '}<Link href={`/${locale}/faq`} className="underline hover:text-emerald-400">{tNav('faq') || 'FAQ'}</Link>{t('forQuickAnswers') || ' for quick answers'}</li>
                    <li className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-emerald-400" /> {t('browseGuides') || 'Browse '}<Link href={`/${locale}/guides`} className="underline hover:text-emerald-400">{tNav('guides') || 'Guides'}</Link>{t('forTutorials') || ' for tutorials'}</li>
                    <li className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-emerald-400" /> {t('checkBlog') || 'Check '}<Link href={`/${locale}/blog`} className="underline hover:text-emerald-400">{tNav('blog') || 'Blog'}</Link>{t('forUpdates') || ' for updates'}</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Success State */}
          {status === 'success' && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white dark:bg-[#151210] rounded-2xl p-8 max-w-md w-full text-center"
              >
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-500/20 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                </div>
                <h2 className="text-2xl font-bold mb-2">{t('successModalTitle') || 'Message Sent!'}</h2>
                <p className="text-muted-foreground mb-6">{t('successModalDesc') || 'Thanks for reaching out. We\'ll get back to you within 24-48 hours.'}</p>
                <Button onClick={() => setStatus('idle')} className="w-full">
                  {t('close') || 'Close'}
                </Button>
              </motion.div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}