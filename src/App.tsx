import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { envCheck } from '@/lib/env';
import { ConfigErrorScreen } from '@/components/ConfigErrorScreen';
import { HomePage } from '@/routes/HomePage';
import { HealthPage } from '@/routes/HealthPage';
import { UiDemoPage } from '@/routes/UiDemoPage';
import { ToastProvider } from '@/components/ui';

export const App: React.FC = () => {
  if (!envCheck.success) {
    return <ConfigErrorScreen missingVars={envCheck.errors} />;
  }

  return (
    <BrowserRouter>
      <ToastProvider />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/health" element={<HealthPage />} />
        {import.meta.env.DEV && <Route path="/ui" element={<UiDemoPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};
