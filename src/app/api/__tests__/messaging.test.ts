/**
 * Messaging API route integration tests (contact, feedback, newsletter).
 *
 * The route handlers are imported and executed directly with a mocked
 * `@/lib/db` (both `getDb` and `isDbAvailable`), a stubbed email transport,
 * a stubbed rate limiter, a stub logger and a deterministic token generator.
 * That means the full pipeline runs for real — rate limit → zod validation →
 * honeypot → DB/email side effects → status code + response shape — without a
 * database, network access or dev server.
 *
 * Contract asserted here (docs/BACKEND-AUDIT.md P2/P4 hardening):
 *   - rate-limit denials return 429,
 *   - invalid input returns 400,
 *   - an unavailable DB returns 503 (feedback/subscribe) or still tries email
 *     (contact), and a failed DB write is logged but never turns into a 500
 *     when the message itself was delivered,
 *   - honeypot submissions return the success shape without touching the DB,
 *   - feedback userId comes from the session, never from the body (F023),
 *   - newsletter verify collapses every invalid state into one generic error.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => {
  // `...args: any[]` keeps `.mock.calls[n][0]` typed as `any` in the tests —
  // the Prisma model mocks accept the same shape routes pass in.
  const createModelMock = () => ({
    findMany: vi.fn(async (..._args: any[]): Promise<any[]> => []),
    findFirst: vi.fn(async (..._args: any[]): Promise<any> => null),
    findUnique: vi.fn(async (..._args: any[]): Promise<any> => null),
    create: vi.fn(async (...args: any[]): Promise<any> => {
      const arg = args[0] as { data?: Record<string, unknown> } | undefined;
      return { id: 'mock-id', ...(arg?.data ?? {}) };
    }),
    update: vi.fn(async (..._args: any[]): Promise<any> => ({ id: 'mock-id' })),
    upsert: vi.fn(async (...args: any[]): Promise<any> => ({
      id: 'mock-id',
      ...((args[0] as { create?: Record<string, unknown> } | undefined)?.create ?? {}),
    })),
    delete: vi.fn(async (..._args: any[]): Promise<any> => ({ id: 'mock-id' })),
    deleteMany: vi.fn(async (..._args: any[]): Promise<any> => ({ count: 0 })),
    count: vi.fn(async (..._args: any[]): Promise<number> => 0),
  });

  return {
    dbMock: {
      feedback: createModelMock(),
      newsletterSubscriber: createModelMock(),
    },
    isDbAvailableMock: vi.fn(async () => true),
    checkRateLimitMock: vi.fn(async (_key: string, _options?: { limit?: number; windowMs?: number }) => true),
    sendEmailMock: vi.fn(async (_to: string, _subject: string, _html: string) => undefined),
    getSessionUserIdMock: vi.fn(async () => null as string | null),
    warnMock: vi.fn(),
    errorMock: vi.fn(),
    generateTokenMock: vi.fn(() => 'test-plain-token'),
  };
});

vi.mock('@/lib/db', () => ({
  getDb: () => mocks.dbMock,
  db: mocks.dbMock,
  isDbAvailable: mocks.isDbAvailableMock,
}));

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: mocks.getSessionUserIdMock,
}));

vi.mock('@/lib/email', () => ({
  sendEmail: mocks.sendEmailMock,
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: mocks.checkRateLimitMock,
  getClientIp: vi.fn(() => '203.0.113.7'),
}));

vi.mock('@/lib/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: mocks.warnMock,
    error: mocks.errorMock,
    child: vi.fn(),
  }),
}));

// Only generateToken is stubbed; hashToken stays real so the tests can prove
// the DB stores a sha256 hash of the emailed plain token.
vi.mock('@/lib/tokens', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/tokens')>();
  return { ...actual, generateToken: mocks.generateTokenMock };
});

import { hashToken } from '@/lib/tokens';
import { POST as contactPost } from '@/app/api/contact/route';
import { POST as feedbackPost } from '@/app/api/feedback/route';
import { POST as subscribePost } from '@/app/api/newsletter/subscribe/route';
import { GET as verifyGet } from '@/app/api/newsletter/verify/route';

const {
  dbMock,
  isDbAvailableMock,
  checkRateLimitMock,
  sendEmailMock,
  getSessionUserIdMock,
  warnMock,
  errorMock,
  generateTokenMock,
} = mocks;

const ORIGIN = 'http://localhost:3000';
const CLIENT_IP = '203.0.113.7';
const HOUR_MS = 60 * 60 * 1000;

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function request(path: string, init: NextInit = {}): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, init);
}

function postJson(path: string, body: unknown, headers: Record<string, string> = {}): NextRequest {
  return request(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function verifyRequest(params: Record<string, string>): NextRequest {
  return request(`/api/newsletter/verify?${new URLSearchParams(params).toString()}`);
}

function locationOf(res: Response): string {
  return res.headers.get('location') ?? '';
}

beforeEach(() => {
  vi.clearAllMocks();

  isDbAvailableMock.mockReset();
  isDbAvailableMock.mockResolvedValue(true);
  checkRateLimitMock.mockReset();
  checkRateLimitMock.mockResolvedValue(true);
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(undefined);
  getSessionUserIdMock.mockReset();
  getSessionUserIdMock.mockResolvedValue(null);
  generateTokenMock.mockReset();
  generateTokenMock.mockReturnValue('test-plain-token');

  dbMock.feedback.create.mockReset();
  dbMock.feedback.create.mockImplementation(async (args: { data?: Record<string, unknown> } = {}) => ({
    id: 'mock-id',
    ...(args.data ?? {}),
  }));
  dbMock.newsletterSubscriber.findUnique.mockReset();
  dbMock.newsletterSubscriber.findUnique.mockResolvedValue(null);
  dbMock.newsletterSubscriber.create.mockReset();
  dbMock.newsletterSubscriber.create.mockImplementation(async (args: { data?: Record<string, unknown> } = {}) => ({
    id: 'mock-id',
    ...(args.data ?? {}),
  }));
  dbMock.newsletterSubscriber.update.mockReset();
  dbMock.newsletterSubscriber.update.mockResolvedValue({ id: 'mock-id' });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const validContact = {
  name: 'Amina',
  email: 'amina@example.com',
  subject: 'Salam',
  message: 'Assalamu alaikum, I have a question about prayer times.',
};

describe('POST /api/contact', () => {
  it('returns 429 when the 3/min rate limiter denies the request', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await contactPost(postJson('/api/contact', validContact));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('Too many requests. Please try again later.');
    expect(checkRateLimitMock).toHaveBeenCalledWith(`contact:${CLIENT_IP}`, { limit: 3, windowMs: 60_000 });
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  const invalidBodies: Array<[string, Record<string, unknown>]> = [
    ['missing name', { email: 'a@b.co', subject: 'Hi', message: 'A sufficiently long message' }],
    ['missing email', { name: 'A', subject: 'Hi', message: 'A sufficiently long message' }],
    ['missing subject', { name: 'A', email: 'a@b.co', message: 'A sufficiently long message' }],
    ['message shorter than 10 chars', { name: 'A', email: 'a@b.co', subject: 'Hi', message: 'too short' }],
    ['invalid email', { name: 'A', email: 'not-an-email', subject: 'Hi', message: 'A sufficiently long message' }],
  ];

  it.each(invalidBodies)('returns 400 when %s', async (_case, body) => {
    const res = await contactPost(postJson('/api/contact', body));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('All fields are required and valid');
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('swallows a filled honeypot with a fake 200 and no DB/email side effects', async () => {
    const res = await contactPost(postJson('/api/contact', { ...validContact, honeypot: 'spam-bot' }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Message sent successfully' });
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('still sends the email and returns success when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await contactPost(postJson('/api/contact', validContact));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Message sent successfully' });
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0][0]).toBe('noreply@noor.app');
    expect(sendEmailMock.mock.calls[0][1]).toBe('Contact Form: Salam');
  });

  it('logs a warning but still returns 200 when the DB write fails (no false 500)', async () => {
    dbMock.feedback.create.mockRejectedValueOnce(new Error('insert failed'));

    const res = await contactPost(postJson('/api/contact', validContact));

    expect(res.status).toBe(200);
    expect((await res.json()).message).toContain("We'll get back to you soon");
    expect(warnMock).toHaveBeenCalledWith('contact DB write failed', { error: expect.any(Error) });
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });

  it('returns 500 when the email transport rejects', async () => {
    sendEmailMock.mockRejectedValueOnce(new Error('smtp down'));

    const res = await contactPost(postJson('/api/contact', validContact));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to send message. Please try again later.' });
    expect(errorMock).toHaveBeenCalledWith('contact form failed', { error: expect.any(Error) });
  });

  it('escapes HTML in the operator email and rejects CRLF in headers', async () => {
    const res = await contactPost(
      postJson('/api/contact', {
        ...validContact,
        name: '<b>Eve</b>',
        subject: 'Hello <script>',
        message: 'Line one\n<img src=x onerror=alert(1)>',
      })
    );

    expect(res.status).toBe(200);
    const html = sendEmailMock.mock.calls[0][2];
    expect(html).toContain('&lt;b&gt;Eve&lt;/b&gt;');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');

    const bad = await contactPost(
      postJson('/api/contact', {
        ...validContact,
        subject: 'Hi\r\nBcc: evil@example.com',
      })
    );
    expect(bad.status).toBe(400);
  });

  it('sends contact notifications to CONTACT_EMAIL when configured', async () => {
    vi.stubEnv('CONTACT_EMAIL', 'support@noor.test');

    const res = await contactPost(postJson('/api/contact', validContact));

    expect(res.status).toBe(200);
    expect(sendEmailMock.mock.calls[0][0]).toBe('support@noor.test');
  });

  it('stores a CONTACT feedback row and trims/lowercases the submitted values', async () => {
    const res = await contactPost(
      postJson('/api/contact', {
        name: '  Amina  ',
        email: '  Amina@Example.COM ',
        subject: '  Hello  ',
        message: '  This is a proper message.  ',
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "Message sent successfully. We'll get back to you soon!" });
    expect(dbMock.feedback.create).toHaveBeenCalledTimes(1);
    expect(dbMock.feedback.create).toHaveBeenCalledWith({
      data: {
        type: 'CONTACT',
        title: 'Hello',
        content: 'This is a proper message.',
        email: 'amina@example.com',
      },
    });
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0][2]).toContain('amina@example.com');
  });
});

const validFeedback = {
  type: 'GENERAL',
  title: 'A title',
  content: 'Some useful feedback content.',
};

describe('POST /api/feedback', () => {
  it('returns 429 when the 10/min rate limiter denies the request', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await feedbackPost(postJson('/api/feedback', validFeedback));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('Too many requests');
    expect(checkRateLimitMock).toHaveBeenCalledWith(`feedback:${CLIENT_IP}`, { limit: 10, windowMs: 60_000 });
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
  });

  const invalidFeedback: Array<[string, Record<string, unknown>]> = [
    ['invalid type', { ...validFeedback, type: 'NOT_A_TYPE' }],
    ['empty title', { ...validFeedback, title: '   ' }],
    ['empty content', { ...validFeedback, content: '' }],
    ['rating below 1', { ...validFeedback, rating: 0 }],
    ['rating above 5', { ...validFeedback, rating: 6 }],
    ['invalid email', { ...validFeedback, email: 'not-an-email' }],
    ['url longer than 2000 chars', { ...validFeedback, url: `https://example.com/${'a'.repeat(2000)}` }],
  ];

  it.each(invalidFeedback)('returns 400 for %s', async (_case, body) => {
    const res = await feedbackPost(postJson('/api/feedback', body));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Invalid request');
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
  });

  it('swallows a filled honeypot with a fake 200 and no DB write', async () => {
    const res = await feedbackPost(postJson('/api/feedback', { ...validFeedback, honeypot: 'bot' }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Feedback submitted successfully' });
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await feedbackPost(postJson('/api/feedback', validFeedback));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Service temporarily unavailable' });
    expect(dbMock.feedback.create).not.toHaveBeenCalled();
  });

  it('takes userId from the session, ignores a body-supplied userId (F023) and falls back to the user-agent header', async () => {
    getSessionUserIdMock.mockResolvedValue('session-user');

    const res = await feedbackPost(
      postJson(
        '/api/feedback',
        {
          type: 'BUG',
          title: 'Broken button',
          content: 'The button does not work on mobile.',
          userId: 'attacker-supplied',
          email: '  User@Example.COM ',
          url: 'https://noor.app/quran',
        },
        { 'user-agent': 'test-agent/1.0' }
      )
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Feedback submitted successfully', id: 'mock-id' });
    expect(getSessionUserIdMock).toHaveBeenCalledTimes(1);

    const data = dbMock.feedback.create.mock.calls[0][0].data;
    expect(data.userId).toBe('session-user');
    expect(data.userId).not.toBe('attacker-supplied');
    expect(data.userAgent).toBe('test-agent/1.0');
    expect(data.email).toBe('user@example.com');
    expect(data.status).toBe('OPEN');
    expect(data.priority).toBe(2);
  });

  it('maps priority BUG=2, FEATURE=1, everything else=0', async () => {
    getSessionUserIdMock.mockResolvedValue('session-user');
    const types = ['BUG', 'FEATURE', 'GENERAL'] as const;

    for (const type of types) {
      const res = await feedbackPost(postJson('/api/feedback', { type, title: 'T', content: 'C' }));
      expect(res.status).toBe(200);
    }

    expect(dbMock.feedback.create.mock.calls.map((call) => call[0].data.priority)).toEqual([2, 1, 0]);
  });

  it('returns 500 (not a fake success) when the DB write rejects', async () => {
    dbMock.feedback.create.mockRejectedValueOnce(new Error('insert failed'));

    const res = await feedbackPost(postJson('/api/feedback', validFeedback));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to submit feedback' });
    expect(errorMock).toHaveBeenCalledWith('feedback submit failed', { error: expect.any(Error) });
  });
});

describe('POST /api/newsletter/subscribe', () => {
  it('returns 429 when the 5/min rate limiter denies the request', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'a@b.co' }));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('Too many requests. Please try again later.');
    expect(checkRateLimitMock).toHaveBeenCalledWith(`newsletter:${CLIENT_IP}`, { limit: 5, windowMs: 60_000 });
    expect(dbMock.newsletterSubscriber.findUnique).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid email or an invalid source enum', async () => {
    const badEmail = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'not-an-email' }));
    expect(badEmail.status).toBe(400);
    expect((await badEmail.json()).error).toBe('Invalid email address');

    const badSource = await subscribePost(
      postJson('/api/newsletter/subscribe', { email: 'a@b.co', source: 'carrier-pigeon' })
    );
    expect(badSource.status).toBe(400);
    expect((await badSource.json()).error).toBe('Invalid email address');

    expect(dbMock.newsletterSubscriber.findUnique).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'a@b.co' }));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Service temporarily unavailable' });
  });

  it('returns 400 for an already verified subscriber without sending mail', async () => {
    dbMock.newsletterSubscriber.findUnique.mockResolvedValue({
      email: 'a@b.co',
      verified: true,
      token: 'some-hash',
      expires: new Date(Date.now() + HOUR_MS),
    });

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'A@B.co' }));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'This email is already subscribed' });
    expect(dbMock.newsletterSubscriber.create).not.toHaveBeenCalled();
    expect(dbMock.newsletterSubscriber.update).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('rotates the token and expiry for an existing unverified subscriber (no create)', async () => {
    dbMock.newsletterSubscriber.findUnique.mockResolvedValue({
      email: 'a@b.co',
      verified: false,
      token: 'old-leaked-hash',
      expires: new Date(Date.now() - HOUR_MS),
    });
    const before = Date.now();

    const res = await subscribePost(
      postJson('/api/newsletter/subscribe', { email: 'A@B.co', source: 'footer' })
    );
    const after = Date.now();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Verification email sent. Please check your inbox.' });
    expect(dbMock.newsletterSubscriber.create).not.toHaveBeenCalled();
    expect(dbMock.newsletterSubscriber.update).toHaveBeenCalledTimes(1);

    const args = dbMock.newsletterSubscriber.update.mock.calls[0][0];
    expect(args.where).toEqual({ email: 'a@b.co' });
    expect(args.data.token).toBe(hashToken('test-plain-token'));
    expect(args.data.token).not.toBe('old-leaked-hash');
    expect(args.data.token).toMatch(/^[0-9a-f]{64}$/);
    expect(args.data.source).toBe('footer');
    expect(args.data.expires).toBeInstanceOf(Date);
    expect(args.data.expires.getTime()).toBeGreaterThanOrEqual(before + 24 * HOUR_MS);
    expect(args.data.expires.getTime()).toBeLessThanOrEqual(after + 24 * HOUR_MS);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0][0]).toBe('a@b.co');
    expect(sendEmailMock.mock.calls[0][2]).toContain('test-plain-token');
  });

  it('creates a new subscriber with a hashed token, 24h expiry and default source', async () => {
    const before = Date.now();

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'New@Example.COM' }));
    const after = Date.now();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'Verification email sent. Please check your inbox.' });
    expect(dbMock.newsletterSubscriber.create).toHaveBeenCalledTimes(1);
    expect(dbMock.newsletterSubscriber.update).not.toHaveBeenCalled();

    const data = dbMock.newsletterSubscriber.create.mock.calls[0][0].data;
    expect(data.email).toBe('new@example.com');
    expect(data.token).toBe(hashToken('test-plain-token'));
    expect(data.token).not.toBe('test-plain-token');
    expect(data.source).toBe('landing');
    expect(data.expires).toBeInstanceOf(Date);
    expect(data.expires.getTime()).toBeGreaterThanOrEqual(before + 24 * HOUR_MS);
    expect(data.expires.getTime()).toBeLessThanOrEqual(after + 24 * HOUR_MS);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0][0]).toBe('new@example.com');
  });

  it('returns 200 with a development confirmation link when the email rejects', async () => {
    sendEmailMock.mockRejectedValueOnce(new Error('resend down'));

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'a@b.co' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toBe('Verification email sent. Please check your inbox.');
    expect(body.devConfirmationUrl).toContain('/newsletter/verify?token=test-plain-token');
    expect(body.devConfirmationUrl).toContain('email=a%40b.co');
    expect(warnMock).toHaveBeenCalled();
    expect(dbMock.newsletterSubscriber.create).toHaveBeenCalledTimes(1);
  });

  it('returns 503 before creating a subscriber when production email is unconfigured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', '');

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'a@b.co' }));

    expect(res.status).toBe(503);
    expect(dbMock.newsletterSubscriber.create).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns 502 when the provider rejects in production (subscriber already created)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', 're_test_1234567890');
    vi.stubEnv('EMAIL_FROM', 'Noor <noreply@noor.test>');
    sendEmailMock.mockRejectedValueOnce(new Error('provider down'));

    const res = await subscribePost(postJson('/api/newsletter/subscribe', { email: 'a@b.co' }));

    expect(res.status).toBe(502);
    expect(dbMock.newsletterSubscriber.create).toHaveBeenCalledTimes(1);
    expect(errorMock).toHaveBeenCalledWith(
      'newsletter email failed after subscribe',
      { error: expect.any(Error) }
    );
  });
});

describe('GET /api/newsletter/verify', () => {
  const REDIRECT = `${ORIGIN}/newsletter/verify`;

  async function expectRedirect(params: Record<string, string>, error: string): Promise<void> {
    const res = await verifyGet(verifyRequest(params));
    expect(res.status).toBe(307);
    expect(locationOf(res)).toBe(`${REDIRECT}?error=${error}`);
  }

  const malformedLinks: Array<[string, Record<string, string>]> = [
    ['missing token', { email: 'a@b.co' }],
    ['missing email', { token: 'token' }],
    ['token over 256 chars', { token: 'a'.repeat(257), email: 'a@b.co' }],
    ['email over 254 chars', { token: 'token', email: `${'a'.repeat(250)}@example.com` }],
  ];

  it.each(malformedLinks)('redirects with error=invalid_link for %s, before touching the DB', async (_case, params) => {
    await expectRedirect(params, 'invalid_link');
    expect(dbMock.newsletterSubscriber.findUnique).not.toHaveBeenCalled();
  });

  it('redirects with error=too_many when the 10/min rate limiter denies the request', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await verifyGet(verifyRequest({ token: 'token', email: 'a@b.co' }));

    expect(res.status).toBe(307);
    expect(locationOf(res)).toBe(`${REDIRECT}?error=too_many`);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`newsletter-verify:${CLIENT_IP}`, {
      limit: 10,
      windowMs: 60_000,
    });
    expect(dbMock.newsletterSubscriber.findUnique).not.toHaveBeenCalled();
  });

  it('redirects with error=unavailable when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    await expectRedirect({ token: 'token', email: 'a@b.co' }, 'unavailable');
  });

  it('redirects with error=server_error when the DB lookup throws', async () => {
    dbMock.newsletterSubscriber.findUnique.mockRejectedValueOnce(new Error('connection reset'));

    await expectRedirect({ token: 'token', email: 'a@b.co' }, 'server_error');
    expect(errorMock).toHaveBeenCalledWith('newsletter verify failed', { error: expect.any(Error) });
  });

  const invalidStates: Array<[string, unknown, string]> = [
    ['unknown subscriber', null, 'valid-token'],
    [
      'already verified subscriber',
      { email: 'a@b.co', verified: true, token: hashToken('valid-token'), expires: new Date(Date.now() + HOUR_MS) },
      'valid-token',
    ],
    [
      'token mismatch',
      { email: 'a@b.co', verified: false, token: hashToken('other-token'), expires: new Date(Date.now() + HOUR_MS) },
      'valid-token',
    ],
    [
      'expired token',
      { email: 'a@b.co', verified: false, token: hashToken('valid-token'), expires: new Date(Date.now() - HOUR_MS) },
      'valid-token',
    ],
  ];

  it.each(invalidStates)('uses one generic invalid_link state for %s', async (_case, subscriber, token) => {
    dbMock.newsletterSubscriber.findUnique.mockResolvedValueOnce(subscriber);

    await expectRedirect({ token, email: 'a@b.co' }, 'invalid_link');
    expect(dbMock.newsletterSubscriber.update).not.toHaveBeenCalled();
  });

  it('verifies a valid token, clears it, and redirects to success', async () => {
    dbMock.newsletterSubscriber.findUnique.mockResolvedValueOnce({
      email: 'user@example.com',
      verified: false,
      token: hashToken('valid-token'),
      expires: new Date(Date.now() + HOUR_MS),
    });

    const res = await verifyGet(verifyRequest({ token: 'valid-token', email: ' USER@Example.COM ' }));

    expect(res.status).toBe(307);
    expect(locationOf(res)).toBe(`${REDIRECT}?success=true`);
    expect(dbMock.newsletterSubscriber.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@example.com' },
    });
    expect(dbMock.newsletterSubscriber.update).toHaveBeenCalledTimes(1);
    expect(dbMock.newsletterSubscriber.update).toHaveBeenCalledWith({
      where: { email: 'user@example.com' },
      data: { verified: true, token: null, expires: null },
    });
  });
});
