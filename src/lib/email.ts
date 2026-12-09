import { Resend } from 'resend';
import { getAppUrl } from '@/lib/env';
import {
  EmailDeliveryError,
  buildPasswordResetUrl,
  buildVerificationUrl,
  escapeHtml,
  isEmailConfigured,
} from '@/lib/email-shared';
import { isResendTestingModeError } from '@/lib/email-config';

const apiKey = process.env.RESEND_API_KEY?.trim();
const fromEmail = process.env.EMAIL_FROM?.trim() || '';

// Only initialize Resend when a real key AND sender address are configured.
// Template placeholders count as unconfigured (see src/lib/email-shared.ts).
const resend = isEmailConfigured() && apiKey ? new Resend(apiKey) : null;

function baseTemplate(content: string, preheader: string): string {
  return `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Noor</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #0C0A09; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
    <div style="display: none; max-height: 0; overflow: hidden;">${preheader}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #0C0A09; padding: 40px 20px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" max-width="600" cellpadding="0" cellspacing="0" style="background-color: #151210; border-radius: 16px; overflow: hidden; border: 1px solid #2A2522;">
            <tr>
              <td style="padding: 40px 32px;">
                ${content}
              </td>
            </tr>
            <tr>
              <td style="padding: 24px 32px; border-top: 1px solid #2A2522; text-align: center;">
                <p style="margin: 0; color: #6B635E; font-size: 12px;">
                  © ${new Date().getFullYear()} Noor — Your Islamic Companion
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;
}

function button(url: string, text: string): string {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
  <tr>
    <td style="border-radius: 10px; background: linear-gradient(135deg, #059669, #047857);">
      <a href="${url}" style="display: inline-block; padding: 14px 28px; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 16px; border-radius: 10px;">${text}</a>
    </td>
  </tr>
</table>
`;
}

export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  if (!resend || !fromEmail) {
    throw new EmailDeliveryError(
      'not_configured',
      'Email delivery is not configured (RESEND_API_KEY/EMAIL_FROM).'
    );
  }
  try {
    const result = await resend.emails.send({
      from: fromEmail,
      to,
      subject,
      html,
    });
    if (result.error) {
      const message = result.error.message || 'The email provider rejected the message.';
      throw new EmailDeliveryError(
        isResendTestingModeError(message) ? 'testing_mode' : 'provider_rejected',
        message
      );
    }
  } catch (error) {
    if (error instanceof EmailDeliveryError) throw error;
    const message = error instanceof Error ? error.message : 'Email delivery failed.';
    throw new EmailDeliveryError(
      isResendTestingModeError(message) ? 'testing_mode' : 'send_failed',
      message
    );
  }
}

export async function sendVerificationEmail(email: string, name: string, token: string): Promise<void> {
  const verifyUrl = buildVerificationUrl(token);
  const html = baseTemplate(
    `
    <h1 style="margin: 0 0 16px; color: #F5F0E8; font-size: 24px;">Welcome to Noor, ${escapeHtml(name)}!</h1>
    <p style="margin: 0 0 24px; color: #B8B0A8; line-height: 1.6;">Thank you for joining Noor. Please verify your email address to get started.</p>
    ${button(verifyUrl, 'Verify Email Address')}
    <p style="margin: 24px 0 0; color: #6B635E; font-size: 14px;">If you didn't create an account, you can safely ignore this email.</p>
    `,
    'Verify your email to start using Noor'
  );
  await sendEmail(email, 'Verify your Noor account', html);
}

export async function sendPasswordResetEmail(email: string, name: string, token: string): Promise<void> {
  const resetUrl = buildPasswordResetUrl(token);
  const html = baseTemplate(
    `
    <h1 style="margin: 0 0 16px; color: #F5F0E8; font-size: 24px;">Reset your password, ${escapeHtml(name)}</h1>
    <p style="margin: 0 0 24px; color: #B8B0A8; line-height: 1.6;">You requested a password reset. Click the button below to create a new password.</p>
    ${button(resetUrl, 'Reset Password')}
    <p style="margin: 24px 0 0; color: #6B635E; font-size: 14px;">If you didn't request this, you can safely ignore this email. The link expires in 1 hour.</p>
    `,
    'Reset your Noor password'
  );
  await sendEmail(email, 'Reset your Noor password', html);
}

export async function sendWelcomeEmail(email: string, name: string): Promise<void> {
  const appLink = `${getAppUrl()}/en/quran`;
  const html = baseTemplate(
    `
    <h1 style="margin: 0 0 16px; color: #F5F0E8; font-size: 24px;">Welcome to Noor, ${escapeHtml(name)}!</h1>
    <p style="margin: 0 0 24px; color: #B8B0A8; line-height: 1.6;">Your account is ready. Start exploring Quran, prayer times, dhikr, and more.</p>
    ${button(appLink, 'Open Noor App')}
    <p style="margin: 24px 0 0; color: #6B635E; font-size: 14px;">Questions? Just reply to this email — we're here to help.</p>
    `,
    'Welcome to Noor — Your Islamic Companion'
  );
  await sendEmail(email, 'Welcome to Noor', html);
}