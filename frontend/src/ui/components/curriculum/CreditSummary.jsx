import React from 'react';
import { Calculator } from 'lucide-react';

const CreditSummary = ({ tracks, planModules }) => {
    // Calculates total credits for each track per semester
    // planModules = [] array of UI module objects with .assignments[] array

    // Build a map of trackId -> { sem1: 0, sem2: 0, yearLong: 0, total: 0 }
    const creditMap = {};
    if (tracks) {
        tracks.forEach(t => {
            creditMap[t.track_id] = { track: t, SEMESTER_1: 0, SEMESTER_2: 0, FULL_YEAR: 0, total: 0 };
        });
    }

    if (planModules) {
        planModules.forEach(mod => {
            const credits = Number(mod.credits) || 0;
            mod.assignments.forEach(assign => {
                if (creditMap[assign.track_id]) {
                    const sem = assign.semester;
                    if (sem === 'SEMESTER_1' || sem === 'SEMESTER_2' || sem === 'FULL_YEAR') {
                        creditMap[assign.track_id][sem] += credits;
                        creditMap[assign.track_id].total += credits;
                    }
                }
            });
        });
    }

    return (
        <div style={{
            background: 'var(--color-bg-primary)',
            borderRadius: '8px',
            padding: '1.5rem',
            marginBottom: '1.5rem',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-sm)'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                <Calculator size={20} style={{ color: 'var(--color-info)' }} />
                <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>Credit Summary</h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {Object.values(creditMap).map(data => (
                    <div key={data.track.track_id} style={{
                        border: '1px solid var(--color-border)',
                        borderLeft: `4px solid ${data.track.color_hex || 'var(--color-primary)'}`,
                        borderRadius: '6px',
                        padding: '1rem',
                        position: 'relative'
                    }}>
                        <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                            {data.track.track_name}
                            {data.track.has_draft && (
                                <span style={{ marginLeft: '0.5rem', fontSize: '0.7rem', backgroundColor: 'var(--color-warning)', padding: '2px 4px', borderRadius: '4px', color: 'var(--color-badge-text)' }}>Draft</span>
                            )}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.5rem', fontSize: '0.875rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: 'var(--color-text-secondary)' }}>Sem 1:</span>
                                <strong>{data.SEMESTER_1}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: 'var(--color-text-secondary)' }}>Sem 2:</span>
                                <strong>{data.SEMESTER_2}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: 'var(--color-text-secondary)' }}>Year Long:</span>
                                <strong>{data.FULL_YEAR}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: '0.25rem', marginTop: '0.25rem' }}>
                                <span>Total:</span>
                                <strong style={{ color: 'var(--color-primary)' }}>{data.total}</strong>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CreditSummary;
