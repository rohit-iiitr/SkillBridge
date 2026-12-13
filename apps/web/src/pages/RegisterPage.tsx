import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/context';
import { AuthCard } from '../components/AuthCard';
import { FormAlert, SubmitButton, TextField } from '../components/forms';
import { errorMessage, fieldErrors } from '../lib/errors';

export function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const mutation = useMutation({ mutationFn: register });
  const errors = fieldErrors(mutation.error);
  const hasFieldErrors = Object.keys(errors).length > 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ name, email, password });
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Upload a resume, find your skill gaps and get a learning roadmap."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-brand-600">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {mutation.isError && !hasFieldErrors ? (
          <FormAlert>{errorMessage(mutation.error)}</FormAlert>
        ) : null}
        <TextField
          label="Full name"
          name="name"
          autoComplete="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
        />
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
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          hint="At least 8 characters."
        />
        <SubmitButton pending={mutation.isPending}>
          {mutation.isPending ? 'Creating account…' : 'Create account'}
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
