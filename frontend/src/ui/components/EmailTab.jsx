import React, { useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Mail, Edit2, Eye, Send, RefreshCw, Search, ChevronLeft, ChevronRight, Users, FileText, Clock, CheckCircle, XCircle, X } from 'lucide-react';
import { emailAPI } from '../../services/api';
import QuickNoteButton from './QuickNoteButton';

// Email Composer Modal Component
const EmailComposerModal = ({ isOpen, onClose, templates, preSelectedStudents = [], onSend }) => {
    const [selectedTemplate, setSelectedTemplate] = useState('custom');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [selectedStudents, setSelectedStudents] = useState([]);
    const [studentSearch, setStudentSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ACTIVE'); // ACTIVE, INACTIVE, or all
    const [submissionFilter, setSubmissionFilter] = useState('all');
    const [isSending, setIsSending] = useState(false);
    const [preview, setPreview] = useState(null);

    // Sync preSelectedStudents when modal opens or preSelectedStudents changes
    useEffect(() => {
        if (isOpen && preSelectedStudents.length > 0) {
            setSelectedStudents(preSelectedStudents);
        }
    }, [isOpen, preSelectedStudents]);

    // Reset state when modal closes
    useEffect(() => {
        if (!isOpen) {
            setSelectedStudents([]);
            setSubject('');
            setBody('');
            setSelectedTemplate('custom');
            setPreview(null);
        }
    }, [isOpen]);

    // Fetch students
    const { data: students = [], isLoading: studentsLoading } = useQuery({
        queryKey: ['email-students', statusFilter, submissionFilter],
        queryFn: () => emailAPI.getStudentsForEmail({
            status: statusFilter !== 'all' ? statusFilter : 'all',
            submission_status: submissionFilter !== 'all' ? submissionFilter : undefined
        }),
        enabled: isOpen,
    });

    // Preview mutation
    const previewMutation = useMutation({
        mutationFn: (data) => emailAPI.preview(data),
        onSuccess: (data) => setPreview(data),
    });

    // Handle template change
    const handleTemplateChange = (templateKey) => {
        setSelectedTemplate(templateKey);
        const template = templates.find(t => t.template_key === templateKey);
        if (template) {
            setSubject(template.subject);
            setBody(template.body);
        } else {
            setSubject('');
            setBody('');
        }
    };

    // Handle preview
    const handlePreview = () => {
        previewMutation.mutate({
            template_key: selectedTemplate,
            subject,
            body,
        });
    };

    // Handle send
    const handleSend = async () => {
        if (selectedStudents.length === 0) {
            alert('Please select at least one student');
            return;
        }
        setIsSending(true);
        try {
            await onSend({
                template_key: selectedTemplate,
                student_ids: selectedStudents.map(s => s.user_id),
                custom_subject: subject,
                custom_body: body,
            });
            onClose();
        } catch (error) {
            alert('Failed to send emails: ' + error.message);
        } finally {
            setIsSending(false);
        }
    };

    // Toggle student selection
    const toggleStudent = (student) => {
        setSelectedStudents(prev => {
            const isSelected = prev.some(s => s.user_id === student.user_id);
            if (isSelected) {
                return prev.filter(s => s.user_id !== student.user_id);
            } else {
                return [...prev, student];
            }
        });
    };

    // Select/deselect all
    const toggleAll = () => {
        const filtered = filteredStudents;
        const allSelected = filtered.every(s => selectedStudents.some(sel => sel.user_id === s.user_id));
        if (allSelected) {
            setSelectedStudents(prev => prev.filter(s => !filtered.some(f => f.user_id === s.user_id)));
        } else {
            const newSelections = filtered.filter(s => !selectedStudents.some(sel => sel.user_id === s.user_id));
            setSelectedStudents(prev => [...prev, ...newSelections]);
        }
    };

    // Filter students by search
    const filteredStudents = students.filter(s =>
        (s.name?.toLowerCase() || '').includes(studentSearch.toLowerCase()) ||
        (s.email?.toLowerCase() || '').includes(studentSearch.toLowerCase())
    );

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '900px', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Mail size={20} />
                        Compose Email
                    </h2>
                    <button className="modal-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
                </div>
                <div className="modal-divider"></div>
                <div className="modal-body email-compose-grid" style={{ padding: '1.5rem' }}>
                    {/* Left: Recipients */}
                    <div>
                        <h3 style={{ marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Users size={16} />
                            Recipients ({selectedStudents.length} selected)
                        </h3>

                        {/* Show currently selected students */}
                        {selectedStudents.length > 0 && (
                            <div style={{
                                marginBottom: '10px',
                                padding: '10px',
                                background: 'var(--color-bg-secondary)',
                                borderRadius: '8px',
                                border: '1px solid var(--color-border)'
                            }}>
                                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '8px' }}>
                                    Selected Recipients:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '100px', overflowY: 'auto' }}>
                                    {selectedStudents.map(s => (
                                        <span
                                            key={s.user_id}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                padding: '4px 8px',
                                                background: 'var(--color-bg-tertiary)',
                                                borderRadius: '4px',
                                                fontSize: '12px',
                                                color: 'var(--color-text-dark)'
                                            }}
                                        >
                                            {s.name || s.email}
                                            <X
                                                size={12}
                                                style={{ cursor: 'pointer' }}
                                                onClick={() => setSelectedStudents(prev => prev.filter(sel => sel.user_id !== s.user_id))}
                                            />
                                        </span>
                                    ))}
                                </div>
                                <button
                                    onClick={() => setSelectedStudents([])}
                                    className="btn-danger"
                                    style={{ marginTop: '8px', fontSize: '0.85rem', padding: '0.375rem 0.75rem' }}
                                >
                                    Clear All
                                </button>
                            </div>
                        )}

                        <div style={{ display: 'flex', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
                            <div className="search-bar" style={{ flex: 1, minWidth: '150px' }}>
                                <Search size={16} className="search-icon" />
                                <input
                                    type="text"
                                    placeholder="Search students..."
                                    value={studentSearch}
                                    onChange={(e) => setStudentSearch(e.target.value)}
                                    className="search-input"
                                />
                            </div>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="filter-select"
                                title="Filter by status"
                            >
                                <option value="ACTIVE">Active Only</option>
                                <option value="INACTIVE">Inactive Only</option>
                                <option value="all">All (Active + Inactive)</option>
                            </select>
                            <select
                                value={submissionFilter}
                                onChange={(e) => setSubmissionFilter(e.target.value)}
                                className="filter-select"
                                title="Filter by submission"
                            >
                                <option value="all">All Submissions</option>
                                <option value="submitted">Submitted</option>
                                <option value="not_submitted">Not Submitted</option>
                            </select>
                        </div>

                        <button
                            className="btn-secondary"
                            onClick={toggleAll}
                            style={{ marginBottom: '10px', width: '100%' }}
                        >
                            {filteredStudents.every(s => selectedStudents.some(sel => sel.user_id === s.user_id))
                                ? 'Deselect All' : 'Select All Visible'}
                        </button>

                        <div style={{
                            maxHeight: '250px',
                            overflowY: 'auto',
                            border: '1px solid var(--color-border)',
                            borderRadius: '8px',
                            padding: '8px'
                        }}>
                            {studentsLoading ? (
                                <div style={{ padding: '20px', textAlign: 'center' }}>Loading students...</div>
                            ) : filteredStudents.length === 0 ? (
                                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>No students found</div>
                            ) : (
                                filteredStudents.map(student => (
                                    <label
                                        key={student.user_id}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            padding: '8px',
                                            cursor: 'pointer',
                                            borderRadius: '4px',
                                            backgroundColor: selectedStudents.some(s => s.user_id === student.user_id) ? 'var(--color-info)' : 'transparent'
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedStudents.some(s => s.user_id === student.user_id)}
                                            onChange={() => toggleStudent(student)}
                                            style={{ marginRight: '10px' }}
                                        />
                                        <div>
                                            <div style={{ fontWeight: 500 }}>{student.name || 'Unknown'}</div>
                                            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{student.email}</div>
                                        </div>
                                    </label>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Right: Message */}
                    <div>
                        <h3 style={{ marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <FileText size={16} />
                            Message
                        </h3>

                        <div className="form-group">
                            <label>Template</label>
                            <select
                                value={selectedTemplate}
                                onChange={(e) => handleTemplateChange(e.target.value)}
                                className="form-input"
                            >
                                <option value="custom">Custom Message</option>
                                {templates.map(t => (
                                    <option key={t.template_key} value={t.template_key}>{t.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group">
                            <label>Subject</label>
                            <input
                                type="text"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder="Email subject..."
                                className="form-input"
                            />
                        </div>

                        <div className="form-group">
                            <label>Body</label>
                            <textarea
                                value={body}
                                onChange={(e) => setBody(e.target.value)}
                                placeholder="Email content... Use {{student_name}} for personalization."
                                rows={8}
                                className="form-textarea"
                            />
                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                                Available placeholders: {'{{student_name}}'}, {'{{student_email}}'}
                            </div>
                        </div>

                        <button
                            className="btn-secondary"
                            onClick={handlePreview}
                            disabled={previewMutation.isPending}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                        >
                            <Eye size={16} /> Preview
                        </button>

                        {preview && (
                            <div style={{
                                marginTop: '15px',
                                padding: '15px',
                                backgroundColor: 'var(--color-bg-secondary)',
                                borderRadius: '8px',
                                border: '1px solid var(--color-border)'
                            }}>
                                <strong>Preview:</strong>
                                <div style={{ marginTop: '10px' }}>
                                    <div><strong>Subject:</strong> {preview.subject}</div>
                                    <div style={{ marginTop: '10px' }} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(preview.body) }} />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button
                        className="btn-primary"
                        onClick={handleSend}
                        disabled={isSending || selectedStudents.length === 0}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                    >
                        {isSending ? (
                            <><RefreshCw size={16} className="spinning" /> Sending...</>
                        ) : (
                            <><Send size={16} /> Send to {selectedStudents.length} student(s)</>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

// Main EmailTab Component
const EmailTab = () => {
    const [activeSection, setActiveSection] = useState('templates'); // templates, logs, compose
    const [editingTemplate, setEditingTemplate] = useState(null);
    const [composerOpen, setComposerOpen] = useState(false);
    const [logsPage, setLogsPage] = useState(1);
    const [logsFilter, setLogsFilter] = useState({ template_key: 'all', status: 'all', search: '' });
    const queryClient = useQueryClient();

    // Fetch templates
    const { data: templates = [], isLoading: templatesLoading } = useQuery({
        queryKey: ['email-templates'],
        queryFn: emailAPI.getTemplates,
    });

    // Fetch logs
    const { data: logsData, isLoading: logsLoading } = useQuery({
        queryKey: ['email-logs', logsPage, logsFilter],
        queryFn: () => emailAPI.getLogs({
            page: logsPage,
            per_page: 15,
            ...logsFilter
        }),
    });

    const logs = logsData?.data || [];
    const logsPagination = {
        currentPage: logsData?.current_page || 1,
        lastPage: logsData?.last_page || 1,
        total: logsData?.total || 0,
    };

    // Update template mutation
    const updateTemplateMutation = useMutation({
        mutationFn: ({ id, data }) => emailAPI.updateTemplate(id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['email-templates'] });
            setEditingTemplate(null);
        },
    });

    // Send bulk mutation
    const sendBulkMutation = useMutation({
        mutationFn: emailAPI.sendBulk,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['email-logs'] });
            alert(`${data.message}`);
        },
    });

    // Handle template save
    const handleSaveTemplate = () => {
        if (!editingTemplate) return;
        updateTemplateMutation.mutate({
            id: editingTemplate.id,
            data: {
                subject: editingTemplate.subject,
                body: editingTemplate.body,
                is_active: editingTemplate.is_active,
            },
        });
    };

    const getStatusBadge = (status) => {
        const styles = {
            sent: { backgroundColor: 'var(--color-success-light)', color: 'var(--color-success)' },
            failed: { backgroundColor: 'var(--color-danger)', color: 'var(--color-danger-dark)' },
            pending: { backgroundColor: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' },
        };
        const icons = {
            sent: <CheckCircle size={14} />,
            failed: <XCircle size={14} />,
            pending: <Clock size={14} />,
        };
        return (
            <span className="status-badge" style={{ ...styles[status], display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {icons[status]} {status}
            </span>
        );
    };

    return (
        <>
        <div className="tab-content">
            <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ margin: 0 }}>Email Management</h2>
                <button className="btn-primary" onClick={() => setComposerOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Send size={16} /> Compose Email
                </button>
            </div>

            {/* Sub-navigation - Tab style buttons */}
            <div style={{
                display: 'flex',
                gap: '0',
                marginBottom: '20px',
                borderBottom: '2px solid var(--color-border)'
            }}>
                <button
                    style={{
                        padding: '10px 20px',
                        border: 'none',
                        background: activeSection === 'templates' ? 'var(--color-bg-primary)' : 'transparent',
                        borderBottom: activeSection === 'templates' ? '2px solid #f97316' : '2px solid transparent',
                        marginBottom: '-2px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        color: activeSection === 'templates' ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                        fontWeight: activeSection === 'templates' ? '600' : '500',
                        fontSize: '14px',
                        transition: 'all 0.2s'
                    }}
                    onClick={() => setActiveSection('templates')}
                >
                    <FileText size={16} /> Templates
                </button>
                <button
                    style={{
                        padding: '10px 20px',
                        border: 'none',
                        background: activeSection === 'logs' ? 'var(--color-bg-primary)' : 'transparent',
                        borderBottom: activeSection === 'logs' ? '2px solid #f97316' : '2px solid transparent',
                        marginBottom: '-2px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        color: activeSection === 'logs' ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                        fontWeight: activeSection === 'logs' ? '600' : '500',
                        fontSize: '14px',
                        transition: 'all 0.2s'
                    }}
                    onClick={() => setActiveSection('logs')}
                >
                    <Clock size={16} /> Email History
                </button>
            </div>

            {/* Templates Section */}
            {activeSection === 'templates' && (
                <div className="card">
                    <h3>Email Templates</h3>
                    <p style={{ color: 'var(--color-text-secondary)', marginBottom: '20px' }}>
                        Customize the email templates used for notifications. Use {'{{student_name}}'} and {'{{student_email}}'} as placeholders.
                    </p>

                    {templatesLoading ? (
                        <div>Loading templates...</div>
                    ) : (
                        <div className="table-responsive">
                            <div className="data-table-container">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>Template</th>
                                            <th>Subject</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {templates.map(template => (
                                            <tr key={template.id}>
                                                <td>
                                                    <div style={{ fontWeight: 500 }}>{template.name}</div>
                                                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{template.template_key}</div>
                                                </td>
                                                <td>{template.subject}</td>
                                                <td>
                                                    <span className="status-badge" style={{
                                                        backgroundColor: template.is_active ? 'var(--color-success-light)' : 'var(--color-bg-secondary)',
                                                        color: template.is_active ? 'var(--color-success)' : 'var(--color-text-secondary)'
                                                    }}>
                                                        {template.is_active ? 'Active' : 'Inactive'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => setEditingTemplate(template)}
                                                    >
                                                        <Edit2 size={14} /> Edit
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Logs Section */}
            {activeSection === 'logs' && (
                <div className="card">
                    <h3>Email History</h3>

                    <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
                        <div className="search-box">
                            <Search size={16} />
                            <input
                                type="text"
                                placeholder="Search by email or subject..."
                                value={logsFilter.search}
                                onChange={(e) => setLogsFilter(prev => ({ ...prev, search: e.target.value }))}

                            />
                        </div>
                        <select
                            value={logsFilter.template_key}
                            onChange={(e) => setLogsFilter(prev => ({ ...prev, template_key: e.target.value }))}
                            className="filter-select"
                        >
                            <option value="all">All Templates</option>
                            {templates.map(t => (
                                <option key={t.template_key} value={t.template_key}>{t.name}</option>
                            ))}
                        </select>
                        <select
                            value={logsFilter.status}
                            onChange={(e) => setLogsFilter(prev => ({ ...prev, status: e.target.value }))}
                            className="filter-select"
                        >
                            <option value="all">All Statuses</option>
                            <option value="sent">Sent</option>
                            <option value="failed">Failed</option>
                            <option value="pending">Pending</option>
                        </select>
                    </div>

                    {logsLoading ? (
                        <div>Loading email history...</div>
                    ) : logs.length === 0 ? (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                            <Mail size={48} style={{ marginBottom: '10px', opacity: 0.3 }} />
                            <p>No emails sent yet</p>
                        </div>
                    ) : (
                        <>
                            <div className="table-responsive">
                                <div className="data-table-container">
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Date</th>
                                                <th>Recipient</th>
                                                <th>Subject</th>
                                                <th className="hide-mobile">Template</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {logs.map(log => (
                                                <tr key={log.id}>
                                                    <td>
                                                        <div style={{ whiteSpace: 'nowrap' }}>
                                                            {new Date(log.created_at).toLocaleDateString()}
                                                        </div>
                                                        <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                                                            {new Date(log.created_at).toLocaleTimeString()}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div>{log.recipient_name || 'Unknown'}</div>
                                                        <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{log.recipient_email}</div>
                                                    </td>
                                                    <td>{log.subject}</td>
                                                    <td className="hide-mobile">
                                                        <span style={{
                                                            fontSize: '12px',
                                                            padding: '2px 8px',
                                                            backgroundColor: 'var(--color-bg-secondary)',
                                                            borderRadius: '4px'
                                                        }}>
                                                            {log.template_key || 'custom'}
                                                        </span>
                                                    </td>
                                                    <td>{getStatusBadge(log.status)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Pagination */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
                                <span style={{ color: 'var(--color-text-secondary)' }}>
                                    Total: {logsPagination.total} emails
                                </span>
                                <div style={{ display: 'flex', gap: '10px' }}>
                                    <button
                                        className="btn btn-secondary btn-sm"
                                        disabled={logsPagination.currentPage <= 1}
                                        onClick={() => setLogsPage(p => p - 1)}
                                    >
                                        <ChevronLeft size={16} /> Previous
                                    </button>
                                    <span style={{ padding: '6px 12px' }}>
                                        Page {logsPagination.currentPage} of {logsPagination.lastPage}
                                    </span>
                                    <button
                                        className="btn btn-secondary btn-sm"
                                        disabled={logsPagination.currentPage >= logsPagination.lastPage}
                                        onClick={() => setLogsPage(p => p + 1)}
                                    >
                                        Next <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* Template Edit Modal */}
            {editingTemplate && (
                <div className="modal-overlay" onClick={() => setEditingTemplate(null)}>
                    <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '700px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Edit2 size={20} />
                                Edit Template: {editingTemplate.name}
                            </h2>
                            <button className="modal-close" aria-label="Close" onClick={() => setEditingTemplate(null)}><X size={20} /></button>
                        </div>
                        <div className="modal-divider"></div>
                        <div className="modal-section">
                            <div className="form-group">
                                <label>Subject</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={editingTemplate.subject}
                                    onChange={(e) => setEditingTemplate(prev => ({ ...prev, subject: e.target.value }))}
                                />
                            </div>
                            <div className="form-group">
                                <label>Body (HTML)</label>
                                <textarea
                                    className="form-textarea"
                                    value={editingTemplate.body}
                                    onChange={(e) => setEditingTemplate(prev => ({ ...prev, body: e.target.value }))}
                                    rows={10}
                                    style={{ fontFamily: 'monospace', fontSize: '13px' }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={editingTemplate.is_active}
                                        onChange={(e) => setEditingTemplate(prev => ({ ...prev, is_active: e.target.checked }))}
                                    />
                                    Template is active
                                </label>
                            </div>
                        </div>
                        <div className="modal-actions">
                            <button className="btn-secondary" onClick={() => setEditingTemplate(null)}>Cancel</button>
                            <button
                                className="btn-primary"
                                onClick={handleSaveTemplate}
                                disabled={updateTemplateMutation.isPending}
                            >
                                {updateTemplateMutation.isPending ? 'Saving...' : 'Save Template'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Email Composer Modal */}
            <EmailComposerModal
                isOpen={composerOpen}
                onClose={() => setComposerOpen(false)}
                templates={templates}
                onSend={(data) => sendBulkMutation.mutateAsync(data)}
            />
        </div>
        <QuickNoteButton tabName="Email" />
        </>
    );
};

export default EmailTab;
export { EmailComposerModal };
