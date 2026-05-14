import React, { useState } from 'react';
import { Plus, Search, CheckCircle, Trash2, Edit, AlertTriangle, ArrowRightCircle } from 'lucide-react';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { academicYearsAPI } from '../../services/academicYearsAPI';
import QuickNoteButton from './QuickNoteButton';

const AcademicYearManagement = () => {
    const { years, refreshYears } = useAcademicYear();
    const [search, setSearch] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingYear, setEditingYear] = useState(null);
    const [formData, setFormData] = useState({
        year_label: '',
        start_date: '',
        end_date: ''
    });

    // Rollover wizard state
    const [isRolloverOpen, setIsRolloverOpen] = useState(false);
    const [rolloverTarget, setRolloverTarget] = useState(null);
    const [rolloverOptions, setRolloverOptions] = useState({
        archive_students: true,
        reset_form_config: true,
    });
    const [rolloverLoading, setRolloverLoading] = useState(false);
    const [rolloverResult, setRolloverResult] = useState(null);

    const currentYear = years.find(y => y.is_current);
    const filteredYears = years.filter(y =>
        y.year_label.toLowerCase().includes(search.toLowerCase())
    );

    // Auto-format year label: only allow digits and '/', auto-insert '/' after 4 digits
    const handleYearLabelChange = (e) => {
        const raw = e.target.value.replace(/[^\d/]/g, ''); // strip non-digit, non-slash
        let digits = raw.replace(/\//g, '');                // pure digits
        if (digits.length > 8) digits = digits.slice(0, 8);

        let formatted = digits;
        if (digits.length > 4) {
            formatted = digits.slice(0, 4) + '/' + digits.slice(4);
        }

        setFormData({ ...formData, year_label: formatted });
    };

    const yearLabelRegex = /^\d{4}\/\d{4}$/;
    const isYearLabelValid = yearLabelRegex.test(formData.year_label);
    const showYearLabelError = formData.year_label.length > 0 && !isYearLabelValid;

    const handleOpenModal = (year = null) => {
        if (year) {
            setEditingYear(year);
            setFormData({
                year_label: year.year_label,
                start_date: year.start_date ? year.start_date.slice(0, 10) : '',
                end_date: year.end_date ? year.end_date.slice(0, 10) : ''
            });
        } else {
            setEditingYear(null);
            setFormData({
                year_label: '',
                start_date: '',
                end_date: ''
            });
        }
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        try {
            if (editingYear) {
                await academicYearsAPI.update(editingYear.year_id, formData);
            } else {
                await academicYearsAPI.create(formData);
            }
            setIsModalOpen(false);
            refreshYears();
        } catch (error) {
            alert('Failed to save academic year');
            console.error(error);
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Are you sure you want to delete this academic year?')) {
            try {
                await academicYearsAPI.delete(id);
                refreshYears();
            } catch (error) {
                alert('Failed to delete year');
            }
        }
    };

    // Open rollover wizard
    const handleOpenRollover = (year) => {
        setRolloverTarget(year);
        setRolloverOptions({
            archive_students: true,
            reset_form_config: true,
        });
        setRolloverResult(null);
        setIsRolloverOpen(true);
    };

    // Execute rollover
    const handleExecuteRollover = async () => {
        if (!rolloverTarget) return;

        setRolloverLoading(true);
        try {
            const result = await academicYearsAPI.makeCurrent(rolloverTarget.year_id, rolloverOptions);
            setRolloverResult(result);
            refreshYears();
        } catch (error) {
            alert('Failed to execute rollover: ' + (error.message || 'Unknown error'));
            console.error(error);
        } finally {
            setRolloverLoading(false);
        }
    };

    const handleCloseRollover = () => {
        setIsRolloverOpen(false);
        setRolloverTarget(null);
        setRolloverResult(null);
    };

    return (
        <>
        <div className="tab-content">
            <div className="tab-header">
                <h2>Academic Year Management</h2>
                <button className="add-button" onClick={() => handleOpenModal()}>
                    <Plus size={16} className="button-icon" />
                    New Academic Year
                </button>
            </div>

            <div className="search-filters">
                <div className="search-bar">
                    <Search className="search-icon" />
                    <input
                        placeholder="Search years (e.g. 2025/2026)"
                        className="search-input"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
            </div>

            <div className="table-responsive">
                <div className="data-table">
                <table>
                    <thead>
                        <tr>
                            <th>Year Label</th>
                            <th className="hide-mobile">Start Date</th>
                            <th className="hide-mobile">End Date</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredYears.map(year => (
                            <tr key={year.year_id}>
                                <td><span style={{ fontWeight: 500 }}>{year.year_label}</span></td>
                                <td className="hide-mobile">{year.start_date}</td>
                                <td className="hide-mobile">{year.end_date}</td>
                                <td>
                                    {year.is_current ? (
                                        <span className="status-badge success">
                                            Current
                                        </span>
                                    ) : new Date(year.end_date) < new Date() ? (
                                        <span className="status-badge" style={{
                                            background: 'var(--color-text-muted)',
                                            color: 'var(--color-text-primary)',
                                            padding: '0.2rem 0.5rem',
                                            borderRadius: '0.25rem',
                                            fontSize: '0.8rem'
                                        }}>
                                            Passed
                                        </span>
                                    ) : (
                                        <button
                                            className="action-button"
                                            onClick={() => handleOpenRollover(year)}
                                            title="Click to start rollover to this year"
                                        >
                                            <ArrowRightCircle size={14} />
                                            Rollover
                                        </button>
                                    )}
                                </td>
                                <td>
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <button className="action-button" onClick={() => handleOpenModal(year)} title="Edit">
                                            <Edit size={16} />
                                        </button>
                                        {!year.is_current && (
                                            <button className="action-button danger" onClick={() => handleDelete(year.year_id)} title="Delete">
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            </div>

            {/* Create/Edit Modal */}
            {isModalOpen && (
                <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
                    <div className="modal-content" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>{editingYear ? 'Edit Year' : 'New Academic Year'}</h3>
                            <button className="modal-close" aria-label="Close" onClick={() => setIsModalOpen(false)}>×</button>
                        </div>
                        <div className="modal-divider"></div>
                        <div className="modal-section">
                            <div className="form-group">
                                <label>Year Label</label>
                                <input
                                    className={`form-input${showYearLabelError ? ' input-error' : ''}`}
                                    value={formData.year_label}
                                    onChange={handleYearLabelChange}
                                    placeholder="e.g. 2026/2027"
                                    maxLength={9}
                                />
                                {showYearLabelError ? (
                                    <span style={{ color: 'var(--color-danger, #e53e3e)', fontSize: '0.8rem', marginTop: '0.25rem', display: 'block' }}>
                                        Format must be YYYY/YYYY (e.g. 2026/2027)
                                    </span>
                                ) : (
                                    <span style={{ color: 'var(--color-text-muted, #888)', fontSize: '0.8rem', marginTop: '0.25rem', display: 'block' }}>
                                        Use format YYYY/YYYY — the slash is inserted automatically
                                    </span>
                                )}
                            </div>
                            <div className="form-group">
                                <label>Start Date</label>
                                <input
                                    type="date"
                                    className="form-input"
                                    value={formData.start_date}
                                    onChange={e => setFormData({ ...formData, start_date: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label>End Date</label>
                                <input
                                    type="date"
                                    className="form-input"
                                    value={formData.end_date}
                                    onChange={e => setFormData({ ...formData, end_date: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="modal-actions">
                            <button className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
                            <button
                                className="btn-primary"
                                onClick={handleSave}
                                disabled={!isYearLabelValid || !formData.start_date || !formData.end_date}
                                title={!isYearLabelValid ? 'Year label must be in YYYY/YYYY format' : ''}
                            >
                                Save
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Rollover Wizard Modal */}
            {isRolloverOpen && rolloverTarget && (
                <div className="modal-overlay" onClick={handleCloseRollover}>
                    <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <ArrowRightCircle size={20} />
                                Academic Year Rollover
                            </h3>
                            <button className="modal-close" aria-label="Close" onClick={handleCloseRollover}>×</button>
                        </div>
                        <div className="modal-divider"></div>
                        {!rolloverResult ? (
                            <>
                                <div className="modal-section">
                                    {/* Warning Banner */}
                                    <div style={{
                                        background: 'var(--color-warning-bg)',
                                        border: '1px solid var(--color-warning)',
                                        borderRadius: '8px',
                                        padding: '1rem',
                                        marginBottom: '1rem',
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: '0.75rem'
                                    }}>
                                        <AlertTriangle size={20} style={{ color: 'var(--color-warning)', flexShrink: 0, marginTop: '2px' }} />
                                        <div>
                                            <strong style={{ display: 'block', marginBottom: '0.25rem' }}>This action will:</strong>
                                            <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}>
                                                <li>Switch the current academic year from <strong>{currentYear?.year_label}</strong> to <strong>{rolloverTarget.year_label}</strong></li>
                                                {rolloverOptions.archive_students && <li>Archive all students from {currentYear?.year_label}</li>}
                                                {rolloverOptions.reset_form_config && <li>Close the enrollment form</li>}
                                            </ul>
                                        </div>
                                    </div>

                                    {/* Options */}
                                    <div className="form-group">
                                        <label style={{ fontWeight: 600, marginBottom: '0.75rem', display: 'block' }}>Rollover Options</label>

                                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', marginBottom: '0.5rem' }}>
                                            <input
                                                type="checkbox"
                                                checked={rolloverOptions.archive_students}
                                                onChange={e => setRolloverOptions({ ...rolloverOptions, archive_students: e.target.checked })}
                                            />
                                            <span>Archive students from current year</span>
                                        </label>

                                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                            <input
                                                type="checkbox"
                                                checked={rolloverOptions.reset_form_config}
                                                onChange={e => setRolloverOptions({ ...rolloverOptions, reset_form_config: e.target.checked })}
                                            />
                                            <span>Close enrollment form</span>
                                        </label>
                                    </div>
                                </div>

                                <div className="modal-actions">
                                    <button className="btn-secondary" onClick={handleCloseRollover}>Cancel</button>
                                    <button
                                        className="btn-danger"
                                        onClick={handleExecuteRollover}
                                        disabled={rolloverLoading}
                                    >
                                        {rolloverLoading ? 'Processing...' : 'Execute Rollover'}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                {/* Success Result */}
                                <div className="modal-section">
                                    <div style={{
                                        background: 'var(--color-success)',
                                        border: '1px solid var(--color-success-light)',
                                        borderRadius: '8px',
                                        padding: '1rem',
                                        textAlign: 'center'
                                    }}>
                                        <CheckCircle size={48} style={{ color: 'var(--color-success-light)', marginBottom: '0.5rem' }} />
                                        <h4 style={{ margin: '0 0 0.5rem 0' }}>Rollover Complete!</h4>
                                        <p style={{ margin: 0, fontSize: '0.9rem' }}>
                                            {rolloverResult.message}
                                        </p>
                                        {rolloverResult.archived_students > 0 && (
                                            <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                                                {rolloverResult.archived_students} student(s) archived
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="modal-actions" style={{ justifyContent: 'center' }}>
                                    <button className="btn-primary" onClick={handleCloseRollover}>
                                        Done
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
        <QuickNoteButton tabName="Academic Years" />
        </>
    );
};

export default AcademicYearManagement;
