import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useAuth } from '../auth/context';
import { fetchHealth } from '../lib/api';

type Tone = 'up' | 'down' | 'pending';

function StatusBadge({ label, tone, detail }: { label: string; tone: Tone; detail?: string }) {
  const styles: Record<Tone, string> = {
    up: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
    down: 'bg-rose-100 text-rose-800 ring-rose-200',
    pending: 'bg-slate-100 text-slate-600 ring-slate-200',
  };
  const text: Record<Tone, string> = { up: 'Online', down: 'Offline', pending: 'Checking…' };

  return (
    <li className="flex items-center justify-between rounded-xl bg-white px-5 py-4 shadow-sm ring-1 ring-slate-200">
      <div>
        <p className="font-medium">{label}</p>
        {detail ? <p className="mt-0.5 text-xs text-slate-500">{detail}</p> : null}
      </div>
      <span
        data-testid={`status-${label.toLowerCase()}`}
        className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${styles[tone]}`}
      >
        {text[tone]}
      </span>
    </li>
  );
}

const primaryLink =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-500';

export function HomePage() {
  const { status } = useAuth();
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 10_000,
    retry: false,
  });

  const apiTone: Tone = isPending ? 'pending' : isError ? 'down' : 'up';
  const dependencyTone = (key: 'database' | 'nlp'): Tone =>
    isPending ? 'pending' : data?.checks[key].status === 'up' ? 'up' : 'down';
  const dependencyDetail = (key: 'database' | 'nlp') => {
    const check = data?.checks[key];
    return check && check.status === 'down' ? check.error : undefined;
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold tracking-wide text-brand-600 uppercase">SkillBridge</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-brand-900">
        Intelligent job matching
      </h1>
      <p className="mt-4 text-slate-600">
        Parse your resume, compare it with job descriptions, find skill gaps and follow a
        personalised learning roadmap.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        {status === 'authenticated' ? (
          <Link to="/profile" className={primaryLink}>
            Open dashboard
          </Link>
        ) : (
          <>
            <Link to="/register" className={primaryLink}>
              Create account
            </Link>
            <Link
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-semibold text-brand-900 ring-1 ring-slate-300 hover:bg-white"
            >
              Sign in
            </Link>
          </>
        )}
      </div>

      <section className="mt-10">
        <h2 className="text-sm font-semibold text-slate-500">System status</h2>
        <ul className="mt-3 space-y-3">
          <StatusBadge
            label="API"
            tone={apiTone}
            detail={isError ? (error as Error).message : undefined}
          />
          <StatusBadge
            label="Database"
            tone={dependencyTone('database')}
            detail={dependencyDetail('database')}
          />
          <StatusBadge label="NLP" tone={dependencyTone('nlp')} detail={dependencyDetail('nlp')} />
        </ul>
      </section>
    </main>
  );
}
