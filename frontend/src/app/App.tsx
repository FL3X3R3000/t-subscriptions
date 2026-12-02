import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { CalendarPage } from '../features/calendar/CalendarPage';
import { SeriesListPage } from '../features/subscriptions/SeriesListPage';
import { HomePage } from '../features/home/HomePage';
import { SyncPage } from '../features/sync/SyncPage';
import { SeriesDetailPage } from '../features/series/SeriesDetailPage';
import { AppearancePage, SettingsPage } from '../features/settings/SettingsPage';
import { PhoneLayout } from './PhoneLayout';
import { Workspace } from './Workspace';

export function App() {
  return (
    <BrowserRouter>
      <Workspace>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<PhoneLayout fullscreen />}>
            <Route path="sync" element={<SyncPage />} />
            <Route path="series/:seriesId" element={<SeriesDetailPage />} />
            <Route path="archive" element={<SeriesListPage view="archive" />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="settings/appearance" element={<AppearancePage />} />
          </Route>
          <Route element={<PhoneLayout />}>
            <Route index element={<HomePage />} />
            <Route path="subscriptions" element={<SeriesListPage view="subscriptions" />} />
            <Route path="findings" element={<SeriesListPage view="findings" />} />
            <Route path="calendar" element={<CalendarPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Workspace>
    </BrowserRouter>
  );
}
