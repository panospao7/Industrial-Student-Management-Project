import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Header from '../components/Header';
import TabNavigation from '../components/TabNavigation';
import OverviewTab from '../components/OverviewTab';
import StudentsTab from '../components/StudentsTab';
import ModulesTab from '../components/ModulesTab';
import StatisticsTab from '../components/StatisticsTab';
import TracksTab from '../components/TracksTab';
import NotesTab from '../components/NotesTab';
import ActivityTab from '../components/ActivityTab';
import AnalyticsTab from '../components/AnalyticsTab';
import FormConfigurationTab from '../components/FormConfigurationTab';
import CurriculumPlannerTab from '../components/CurriculumPlannerTab';
import AcademicYearManagement from '../components/AcademicYearManagement';
import EmailTab from '../components/EmailTab';
import SettingsTab from '../components/SettingsTab';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { analyticsAPI } from '../../services/api';

const AdminLayout = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const activeTab = searchParams.get('tab') || 'Overview';
    const setActiveTab = (tab) => setSearchParams({ tab });

    const navigate = useNavigate();
    const { currentYear } = useAcademicYear();

    // Trigger enrollment auto-transition check on admin dashboard load and periodically
    useQuery({
        queryKey: ['enrollmentStatus'],
        queryFn: () => analyticsAPI.getEnrollmentStatus().then(r => r.data),
        refetchInterval: 60000,
        staleTime: 15000,
    });

    const handleSwitchView = () => {
        navigate('/student/preview');
    };

    return (
        <div className='main-content'>
            <Header viewMode="admin" onSwitchView={handleSwitchView} activeTab={activeTab} onTabChange={setActiveTab}>
                <TabNavigation activeTab={activeTab} onTabChange={setActiveTab} />
            </Header>
            <main>
                {activeTab === 'Overview' && <OverviewTab academicYear={currentYear} />}
                {activeTab === 'Students' && <StudentsTab />}
                {activeTab === 'Modules' && <ModulesTab />}
                {activeTab === 'Statistics' && <StatisticsTab onNavigateToTab={setActiveTab} />}
                {activeTab === 'Tracks' && <TracksTab />}
                {activeTab === 'Notes' && <NotesTab />}
                {activeTab === 'Activity' && <ActivityTab />}
                {activeTab === 'Analytics' && <AnalyticsTab />}
                {activeTab === 'Academic Years' && <AcademicYearManagement />}
                {activeTab === 'Form Config' && <FormConfigurationTab />}
                {activeTab === 'Planner' && <CurriculumPlannerTab />}
                {activeTab === 'Email' && <EmailTab />}
                {activeTab === 'Settings' && <SettingsTab />}
            </main>
        </div>
    );
};

export default AdminLayout;
