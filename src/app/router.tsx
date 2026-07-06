import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '@/app/AppShell';
import { SandboxPage } from '@/features/sandbox/pages/SandboxPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <SandboxPage /> },
      { path: 'sandbox', element: <SandboxPage /> },
    ],
  },
]);
