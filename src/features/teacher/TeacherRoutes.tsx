import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { TeacherLayout } from './components/TeacherLayout';
import { TeacherHomePage } from './pages/TeacherHomePage';
import { ClassesListPage } from './pages/ClassesListPage';
import { ClassDetailPage } from './pages/ClassDetailPage';
import { LessonsListPage } from './pages/LessonsListPage';
import { LessonEditorPage } from './pages/LessonEditorPage';
import { TeacherResultsPage } from '@/features/results/TeacherResultsPage';

export const TeacherRoutes: React.FC = () => {
  return (
    <Routes>
      <Route element={<TeacherLayout />}>
        <Route index element={<TeacherHomePage />} />
        <Route path="classes" element={<ClassesListPage />} />
        <Route path="classes/:id" element={<ClassDetailPage />} />
        <Route path="lessons" element={<LessonsListPage />} />
        <Route path="lessons/new" element={<LessonEditorPage />} />
        <Route path="lessons/:id" element={<LessonEditorPage />} />
        <Route path="results" element={<TeacherResultsPage />} />
        <Route path="results/:classId" element={<TeacherResultsPage />} />
        <Route path="results/:classId/students/:studentId" element={<TeacherResultsPage />} />
        <Route path="*" element={<Navigate to="/teacher" replace />} />
      </Route>
    </Routes>
  );
};
