'use client';

import { useSession, signIn, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';

export function useUser() {
  const { data: session, status, update } = useSession();
  return {
    user: session?.user ?? null,
    isLoading: status === 'loading',
    isAuthenticated: status === 'authenticated',
    updateUser: update,
  };
}

export function useSignIn() {
  const router = useRouter();
  return useCallback(
    (provider?: 'credentials' | 'google' | 'github', options?: { callbackUrl?: string }) => {
      const callbackUrl = options?.callbackUrl || '/account';
      if (provider === 'credentials') {
        return signIn('credentials', { redirect: false, callbackUrl });
      }
      return signIn(provider, { callbackUrl });
    },
    [router]
  );
}

export function useSignOut() {
  const router = useRouter();
  return useCallback(
    (options?: { callbackUrl?: string }) => {
      const callbackUrl = options?.callbackUrl || '/';
      return signOut({ callbackUrl });
    },
    [router]
  );
}

export async function registerUser(data: { name: string; email: string; password: string }) {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function sendVerificationEmail(email: string) {
  const res = await fetch('/api/auth/send-verification', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return res.json();
}

export async function verifyEmail(token: string) {
  const res = await fetch('/api/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  return res.json();
}

export async function forgotPassword(email: string) {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return res.json();
}

export async function resetPassword(token: string, password: string) {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  return res.json();
}

export async function updateProfile(data: { name?: string; image?: string; preferences?: Record<string, unknown>; currentPassword?: string; newPassword?: string }) {
  const res = await fetch('/api/auth/user', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function deleteAccount(password: string, confirm: boolean) {
  const res = await fetch('/api/auth/user', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, confirm }),
  });
  return res.json();
}