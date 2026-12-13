import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { json, mockApi, renderApp } from '../test/utils';

const user = {
  id: 'u1',
  email: 'asha@example.com',
  name: 'Asha Rao',
  role: 'candidate',
  createdAt: '2026-12-13T00:00:00.000Z',
};

const profile = {
  targetRoles: ['Frontend Engineer', 'Data Analyst'],
  location: 'Pune',
  remotePref: 'hybrid',
  hoursPerWeek: 6,
  experienceYears: 2,
};

const session = () => json({ user, accessToken: 'token' });

describe('ProfilePage', () => {
  it('shows the saved profile values', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': session,
      'GET /api/v1/me': () => json({ user, profile }),
    });
    renderApp('/profile');

    expect(await screen.findByLabelText('Target roles')).toHaveValue(
      'Frontend Engineer, Data Analyst',
    );
    expect(screen.getByLabelText('Location')).toHaveValue('Pune');
    expect(screen.getByLabelText('Work arrangement')).toHaveValue('hybrid');
    expect(screen.getByLabelText('Learning hours per week')).toHaveValue(6);
    expect(screen.getByLabelText('Years of experience')).toHaveValue(2);
  });

  it('saves changes and confirms', async () => {
    let submitted: unknown;
    mockApi({
      'POST /api/v1/auth/refresh': session,
      'GET /api/v1/me': () => json({ user, profile }),
      'PATCH /api/v1/me/profile': ({ body }) => {
        submitted = body;
        return json({ profile: { ...profile, ...(body as object) } });
      },
    });
    renderApp('/profile');

    fireEvent.change(await screen.findByLabelText('Target roles'), {
      target: { value: ' Backend Engineer ,, ML Engineer ' },
    });
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Work arrangement'), { target: { value: 'remote' } });
    fireEvent.change(screen.getByLabelText('Learning hours per week'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Years of experience'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Profile saved');
    expect(submitted).toEqual({
      targetRoles: ['Backend Engineer', 'ML Engineer'],
      location: null,
      remotePref: 'remote',
      hoursPerWeek: 10,
      experienceYears: null,
    });
    expect(screen.getByLabelText('Target roles')).toHaveValue('Backend Engineer, ML Engineer');
  });
});
