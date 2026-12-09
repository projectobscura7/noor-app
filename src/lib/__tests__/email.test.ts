import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.EMAIL_FROM = 'Noor <onboarding@resend.dev>';
  return { send: vi.fn() };
});

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: h.send };
  },
}));

import { sendEmail } from '@/lib/email';
import { EmailDeliveryError } from '@/lib/email-shared';

beforeEach(() => {
  h.send.mockReset();
});

describe('sendEmail failure mapping', () => {
  it('maps a Resend testing-mode rejection to testing_mode', async () => {
    h.send.mockResolvedValue({
      error: {
        message:
          'You can only send testing emails to your own email address (owner@example.com). To send emails to other recipients, please verify a domain at resend.com/domains.',
      },
    });

    await expect(sendEmail('user@example.com', 'Hi', '<p>Hi</p>')).rejects.toMatchObject({
      name: 'EmailDeliveryError',
      code: 'testing_mode',
    });
  });

  it('maps other provider errors to provider_rejected', async () => {
    h.send.mockResolvedValue({ error: { message: 'Invalid API key' } });

    await expect(sendEmail('user@example.com', 'Hi', '<p>Hi</p>')).rejects.toMatchObject({
      code: 'provider_rejected',
    });
  });

  it('maps thrown network errors to send_failed', async () => {
    h.send.mockRejectedValue(new Error('socket hang up'));

    await expect(sendEmail('user@example.com', 'Hi', '<p>Hi</p>')).rejects.toMatchObject({
      code: 'send_failed',
    });
  });

  it('reports not_configured when the key or sender is empty', async () => {
    vi.resetModules();
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;

    const mod = await import('@/lib/email');
    await expect(mod.sendEmail('user@example.com', 'Hi', '<p>Hi</p>')).rejects.toMatchObject({
      code: 'not_configured',
    });

    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'Noor <onboarding@resend.dev>';
  });
});

describe('EmailDeliveryError', () => {
  it('preserves its code and name', () => {
    const error = new EmailDeliveryError('testing_mode', 'nope');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('EmailDeliveryError');
    expect(error.code).toBe('testing_mode');
  });
});
