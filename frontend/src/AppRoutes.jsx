import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import AuthCallback from './pages/AuthCallback';
import StudentDashboard from './student/StudentDashboard';
import AdminLayout from './ui/layout/AdminLayout';
import SessionManager from './components/SessionManager';
import { AcademicYearProvider } from './context/AcademicYearContext';

function RequireAdmin({ children }) {
    const token = localStorage.getItem('auth_token');
    const userRole = localStorage.getItem('user_role');

    if (!token) return <Navigate to="/login" replace />;
    if (userRole === 'STUDENT') return <Navigate to="/student" replace />;

    return <SessionManager>{children}</SessionManager>;
}

function StudentRoute({ children }) {
    const token = localStorage.getItem('auth_token');
    if (!token) return <Navigate to="/login" replace />;
    return <SessionManager>{children}</SessionManager>;
}

export default function AppRoutes() {
    return (
        <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/auth/callback" element={<AuthCallback />} />

            {/* Admin preview of student dashboard — must be before the wildcard */}
            <Route
                path="/student/preview/*"
                element={
                    <RequireAdmin>
                        <StudentDashboard previewMode={true} />
                    </RequireAdmin>
                }
            />

            <Route
                path="/student/*"
                element={
                    <StudentRoute>
                        <StudentDashboard />
                    </StudentRoute>
                }
            />

            <Route
                path="/*"
                element={
                    <RequireAdmin>
                        <AcademicYearProvider>
                            <AdminLayout />
                        </AcademicYearProvider>
                    </RequireAdmin>
                }
            />
        </Routes>
    );
}
