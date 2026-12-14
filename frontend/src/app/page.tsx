'use client';

import { AuthForm } from '@/components/AuthForm';
import { Workspace } from '@/components/Workspace';
import { useAuth } from '@/lib/auth';

export default function Home() {
  const { ready, token } = useAuth();
  if (!ready) return <main className="center muted">Loading…</main>;
  return token ? <Workspace /> : <AuthForm />;
}
