import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/context';
import { AuthCard } from '../components/AuthCard';
import { FormAlert, SubmitButton, TextField } from '../components/forms';
import { errorMessage, fieldErrors } from '../lib/errors';

export function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const mutation = useMutation({ mutationFn: login });
  const errors = fieldErrors(mutation.error);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ email, password });
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to continue matching your skills to jobs."
      footer={
        <>
          New to SkillBridge?{' '}
          <Link to="/register" state={location.state} className="font-semibold text-brand-600">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {mutation.isError && !errors.email && !errors.password ? (
          <FormAlert>{errorMessage(mutation.error)}</FormAlert>
        ) : null}
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <SubmitButton pending={mutation.isPending}>
          {mutation.isPending ? 'Signing in…' : 'Sign in'}
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
