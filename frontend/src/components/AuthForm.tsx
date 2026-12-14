'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/errors';

export function AuthForm() {
  const { api, signIn } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = mode === 'login' ? await api.login(email.trim(), password) : await api.register(email.trim(), password);
      signIn(res.accessToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-specimen" aria-hidden="true">
        <h1 className="wordmark">DocMind</h1>
        <div className="specimen">
          <p className="specimen-q">What did he build at Salahly?</p>
          <p className="specimen-a">
            The backend of an app that connects users with nearby technicians, in NestJS, TypeScript and MySQL
            <sup className="cite">1</sup>, including authentication and request validation
            <sup className="cite">2</sup>.
          </p>
          <div className="excerpt">
            <span className="tab">p. 2</span>
            <p>Built the backend of an app that connects users with nearby technicians. Implemented authentication, authorization and request validation.</p>
          </div>
        </div>
        <p className="auth-tagline">Ask your documents anything. Every claim points back to the page it came from.</p>
      </section>

      <form className="auth-form" onSubmit={submit}>
        <h2 className="auth-title">{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>

        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />

        <label htmlFor="password">Password</label>
        <div className="pw">
          <input
            id="password"
            type={show ? 'text' : 'password'}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'register' ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            className="eye"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {show && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </div>
        {mode === 'register' && <small className="muted">At least 8 characters.</small>}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button className="primary" disabled={busy}>
          {busy ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError(null);
          }}
        >
          {mode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}
        </button>
      </form>
    </main>
  );
}
