import { Navigate, Route, Routes } from 'react-router';
import { GuestRoute, ProtectedRoute } from './auth/routeGuards';
import { AppLayout } from './components/AppLayout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';

const upcoming = [
  {
    path: 'resume',
    title: 'Resume',
    description: 'Upload a resume and review the skills SkillBridge extracts from it.',
  },
  {
    path: 'jobs',
    title: 'Jobs',
    description: 'Browse job descriptions ranked by how well they match your skills.',
  },
  {
    path: 'skill-gap',
    title: 'Skill gap',
    description: 'See which required skills you already have and which ones are missing.',
  },
  {
    path: 'roadmap',
    title: 'Roadmap',
    description: 'Follow a week-by-week learning plan built around your skill gaps.',
  },
  {
    path: 'applications',
    title: 'Applications',
    description: 'Track every application from saved to offer in one place.',
  },
];

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route element={<GuestRoute />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="profile" element={<ProfilePage />} />
          {upcoming.map((page) => (
            <Route
              key={page.path}
              path={page.path}
              element={<PlaceholderPage title={page.title} description={page.description} />}
            />
          ))}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
