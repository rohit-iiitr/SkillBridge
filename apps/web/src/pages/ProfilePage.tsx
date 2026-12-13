import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { FormAlert, SelectField, SubmitButton, TextField } from '../components/forms';
import {
  fetchMe,
  updateProfile,
  type MeResponse,
  type Profile,
  type ProfileUpdate,
  type RemotePreference,
} from '../lib/api';
import { errorMessage, fieldErrors } from '../lib/errors';

const remoteOptions: { value: RemotePreference; label: string }[] = [
  { value: 'any', label: 'No preference' },
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
];

interface FormState {
  targetRoles: string;
  location: string;
  remotePref: RemotePreference;
  hoursPerWeek: string;
  experienceYears: string;
}

function toFormState(profile: Profile): FormState {
  return {
    targetRoles: profile.targetRoles.join(', '),
    location: profile.location ?? '',
    remotePref: profile.remotePref,
    hoursPerWeek: profile.hoursPerWeek === null ? '' : String(profile.hoursPerWeek),
    experienceYears: profile.experienceYears === null ? '' : String(profile.experienceYears),
  };
}

function toNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : Number(trimmed);
}

function toUpdate(form: FormState): ProfileUpdate {
  return {
    targetRoles: form.targetRoles
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean),
    location: form.location.trim() || null,
    remotePref: form.remotePref,
    hoursPerWeek: toNumber(form.hoursPerWeek),
    experienceYears: toNumber(form.experienceYears),
  };
}

function ProfileForm({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toFormState(me.profile));
  const mutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (profile) => {
      queryClient.setQueryData<MeResponse>(['me'], (current) =>
        current ? { ...current, profile } : current,
      );
      setForm(toFormState(profile));
    },
  });
  const errors = fieldErrors(mutation.error);
  const hasFieldErrors = Object.keys(errors).length > 0;

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    if (mutation.isSuccess) {
      mutation.reset();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(toUpdate(form));
  }

  return (
    <form
      className="mt-8 max-w-xl space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
      onSubmit={handleSubmit}
      noValidate
    >
      {mutation.isError && !hasFieldErrors ? (
        <FormAlert>{errorMessage(mutation.error)}</FormAlert>
      ) : null}
      {mutation.isSuccess ? <FormAlert tone="success">Profile saved</FormAlert> : null}
      <TextField
        label="Target roles"
        name="targetRoles"
        value={form.targetRoles}
        onChange={(event) => update('targetRoles', event.target.value)}
        error={errors.targetRoles}
        hint="Separate roles with commas, for example: Frontend Engineer, Data Analyst."
      />
      <TextField
        label="Location"
        name="location"
        autoComplete="address-level2"
        value={form.location}
        onChange={(event) => update('location', event.target.value)}
        error={errors.location}
      />
      <SelectField
        label="Work arrangement"
        name="remotePref"
        value={form.remotePref}
        onChange={(value) => update('remotePref', value as RemotePreference)}
        options={remoteOptions}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Learning hours per week"
          name="hoursPerWeek"
          type="number"
          min={1}
          max={80}
          step={1}
          value={form.hoursPerWeek}
          onChange={(event) => update('hoursPerWeek', event.target.value)}
          error={errors.hoursPerWeek}
        />
        <TextField
          label="Years of experience"
          name="experienceYears"
          type="number"
          min={0}
          max={60}
          step={0.5}
          value={form.experienceYears}
          onChange={(event) => update('experienceYears', event.target.value)}
          error={errors.experienceYears}
        />
      </div>
      <div className="max-w-40">
        <SubmitButton pending={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save profile'}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ProfilePage() {
  const { data, isPending, isError, error } = useQuery({ queryKey: ['me'], queryFn: fetchMe });

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight text-brand-900">Your profile</h1>
      <p className="mt-2 text-slate-600">
        These preferences shape your job matches and the pace of your learning roadmap.
      </p>
      {isPending ? (
        <p role="status" className="mt-8 text-sm text-slate-500">
          Loading profile…
        </p>
      ) : isError ? (
        <div className="mt-8 max-w-xl">
          <FormAlert>{errorMessage(error)}</FormAlert>
        </div>
      ) : (
        <>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="font-medium">{data.user.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium">{data.user.email}</dd>
            </div>
          </dl>
          <ProfileForm key={data.user.id} me={data} />
        </>
      )}
    </section>
  );
}
