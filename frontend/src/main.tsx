import '@mantine/core/styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { SessionProvider } from './features/auth/Session';
import { AppearanceProvider } from './theme/Appearance';

const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 0, networkMode: 'always' },
    mutations: { retry: false, networkMode: 'always' },
  },
});

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

createRoot(root).render(
  <AppearanceProvider>
    <QueryClientProvider client={client}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </QueryClientProvider>
  </AppearanceProvider>,
);
