import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveGithubVerifiedEmail } from '@/lib/oauth-email';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function emailsResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('resolveGithubVerifiedEmail', () => {
  it('prefers the address NextAuth already selected when it is verified', async () => {
    fetchMock.mockResolvedValue(
      emailsResponse([
        { email: 'Other@Example.com', primary: true, verified: true },
        { email: 'octo@example.com', primary: false, verified: true },
      ])
    );

    const result = await resolveGithubVerifiedEmail('gho_token', 'octo@example.com');

    expect(result).toEqual({ email: 'octo@example.com', primary: false });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/user/emails',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer gho_token' }),
      })
    );
  });

  it('falls back to the primary verified address, then the first verified one', async () => {
    fetchMock.mockResolvedValueOnce(
      emailsResponse([
        { email: 'unverified@example.com', primary: true, verified: false },
        { email: 'secondary@example.com', primary: false, verified: true },
        { email: 'primary@example.com', primary: true, verified: true },
      ])
    );
    expect(await resolveGithubVerifiedEmail('gho_token')).toEqual({
      email: 'primary@example.com',
      primary: true,
    });

    fetchMock.mockResolvedValueOnce(
      emailsResponse([
        { email: 'first@example.com', primary: false, verified: true },
        { email: 'second@example.com', primary: false, verified: true },
      ])
    );
    expect(await resolveGithubVerifiedEmail('gho_token')).toEqual({
      email: 'first@example.com',
      primary: false,
    });
  });

  it('ignores unverified entries and malformed rows', async () => {
    fetchMock.mockResolvedValue(
      emailsResponse([
        { email: 'unverified@example.com', primary: true, verified: false },
        { email: 42, primary: true, verified: true },
        null,
      ])
    );
    expect(await resolveGithubVerifiedEmail('gho_token')).toBeNull();
  });

  it('fails closed without a token or when the API/network fails', async () => {
    expect(await resolveGithubVerifiedEmail(undefined)).toBeNull();
    expect(await resolveGithubVerifiedEmail('')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(emailsResponse({ message: 'Bad credentials' }, 401));
    expect(await resolveGithubVerifiedEmail('gho_token')).toBeNull();

    fetchMock.mockRejectedValueOnce(new Error('network down'));
    expect(await resolveGithubVerifiedEmail('gho_token')).toBeNull();

    fetchMock.mockRejectedValueOnce(new Error('socket hang up'));
    expect(await resolveGithubVerifiedEmail('gho_token')).toBeNull();
  });

  it('normalizes the selected address to lowercase', async () => {
    fetchMock.mockResolvedValue(
      emailsResponse([{ email: '  Octo@Example.COM ', primary: true, verified: true }])
    );
    expect(await resolveGithubVerifiedEmail('gho_token')).toEqual({
      email: 'octo@example.com',
      primary: true,
    });
  });
});
