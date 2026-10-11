import { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle, XCircle, Loader2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Verify Newsletter Subscription — Noor',
  description: 'Confirm your email to start receiving the Noor newsletter.',
};

interface NewsletterVerifyPageProps {
  searchParams: Promise<{ 
    success?: string; 
    error?: string; 
    email?: string;
  }>;
}

export default async function NewsletterVerifyPage({ searchParams }: NewsletterVerifyPageProps) {
  const params = await searchParams;
  const success = params.success === 'true';
  const error = params.error;
  const email = params.email;

  return (
    <div className="min-h-screen bg-[#0C0A09] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-16">
      <Card className="max-w-md w-full bg-white/5 border-white/10">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 rounded-full flex items-center justify-center" 
               style={{ 
                 background: success ? 'linear-gradient(135deg, #059669, #047857)' 
                                     : 'linear-gradient(135deg, #DC2626, #B91C1C)' 
               }}>
          {success ? (
            <CheckCircle className="w-8 h-8 text-white" />
          ) : (
            <XCircle className="w-8 h-8 text-white" />
          )}
          </div>
          <CardTitle className="text-2xl font-bold">
            {success ? 'Subscription Confirmed!' : 'Verification Failed'}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {success 
              ? "You're now subscribed to the Noor newsletter. You'll receive our latest articles, guides, and app updates."
              : getErrorMessage(error)}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {success && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground text-center">
                Check your inbox for a welcome email. If you don't see it, check your spam folder.
              </p>
              <div className="flex gap-2">
                <Link href="/blog" className="flex-1">
                  <Button className="w-full">
                    Read Latest Articles
                  </Button>
                </Link>
                <Link href="/knowledge-hub" className="flex-1">
                  <Button variant="outline" className="w-full">
                    Browse Guides
                  </Button>
                </Link>
              </div>
            </div>
          )}
          {!success && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground text-center">
                The verification link may have expired or already been used.
              </p>
              <div className="flex gap-2">
                <Link href="/newsletter/resend" className="flex-1">
                  <Button variant="outline" className="w-full">
                    Resend Verification
                  </Button>
                </Link>
                <Link href="/" className="flex-1">
                  <Button className="w-full">
                    Go Home
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function getErrorMessage(error?: string) {
  switch (error) {
    case 'invalid_link':
      return 'This verification link is invalid. Please request a new one.';
    case 'invalid_or_verified':
      return 'This email is already verified or the link is invalid.';
    case 'invalid_token':
      return 'The verification token is incorrect. Please check the link.';
    case 'expired':
      return 'This verification link has expired. Please request a new one.';
    case 'unavailable':
      return 'Service is temporarily unavailable. Please try again later.';
    default:
      return 'An unexpected error occurred. Please try again or contact support.';
  }
}