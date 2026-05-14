import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { academicYearsAPI } from '../services/academicYearsAPI';

const AcademicYearContext = createContext(null);

export const AcademicYearProvider = ({ children }) => {
    const [years, setYears] = useState([]);
    const [currentYear, setCurrentYear] = useState(null); // The actual active year in DB
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchYears = useCallback(async () => {
        try {
            setLoading(true);
            const data = await academicYearsAPI.getAll();
            setYears(data);

            const active = data.find(y => y.is_current);
            setCurrentYear(active || null);

            setError(null);
        } catch (err) {
            setError('Failed to load academic years');
        } finally {
            setLoading(false);
        }
    }, []);

    // Initial fetch
    useEffect(() => {
        fetchYears();
    }, [fetchYears]);

    const value = {
        years,
        currentYear,
        loading,
        error,
        refreshYears: fetchYears,
        // Helper to get ID quickly
        currentYearId: currentYear?.year_id
    };

    return (
        <AcademicYearContext.Provider value={value}>
            {children}
        </AcademicYearContext.Provider>
    );
};

export const useAcademicYear = () => {
    const context = useContext(AcademicYearContext);
    if (!context) {
        throw new Error('useAcademicYear must be used within an AcademicYearProvider');
    }
    return context;
};
