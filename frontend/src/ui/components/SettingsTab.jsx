import React, { useState } from 'react';
import { Settings, Sun, Moon, Monitor, Type, Eye, Zap, RotateCcw, Shield, Plus, Trash2, ShieldAlert } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminManagementAPI } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';

const SettingsTab = () => {
    const {
        settings,
        resolvedTheme,
        updateSetting,
        resetSettings,
    } = useTheme();

    const queryClient = useQueryClient();
    const [newAdmin, setNewAdmin] = useState({ email: '', first_name: '', last_name: '', role: 'ADMIN' });

    // Fetch the current user to get their role and ID
    let currentUser = null;
    let userRole = null;
    try {
        currentUser = JSON.parse(localStorage.getItem('user') || 'null');
        userRole = localStorage.getItem('user_role');
    } catch (e) {
        console.error('Failed to parse current user from local storage');
    }

    // --- Admin Management Queries & Mutations ---
    const { data: admins, isLoading: isLoadingAdmins, error: errorAdmins } = useQuery({
        queryKey: ['system-admins'],
        queryFn: adminManagementAPI.getAll,
        enabled: userRole === 'SUPER_ADMIN',
    });

    const createAdminMutation = useMutation({
        mutationFn: adminManagementAPI.create,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['system-admins'] });
            setNewAdmin({ email: '', first_name: '', last_name: '', role: 'ADMIN' });
        },
        onError: (err) => {
            alert(err.message || 'Failed to add administrator.');
        }
    });

    const deleteAdminMutation = useMutation({
        mutationFn: adminManagementAPI.delete,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['system-admins'] });
        },
        onError: (err) => {
            alert(err.message || 'Failed to remove administrator.');
        }
    });

    const handleAddAdmin = (e) => {
        e.preventDefault();
        if (!newAdmin.email || !newAdmin.first_name || !newAdmin.last_name) return;
        createAdminMutation.mutate(newAdmin);
    };

    const themeOptions = [
        { value: 'light', label: 'Light', icon: Sun },
        { value: 'dark', label: 'Dark', icon: Moon },
        { value: 'system', label: 'System', icon: Monitor },
    ];

    const fontSizeOptions = [
        { value: 'small', label: 'Small' },
        { value: 'medium', label: 'Medium' },
        { value: 'large', label: 'Large' },
        { value: 'x-large', label: 'X-Large' },
    ];

    return (
        <div className='tab-content'>
            <div className='tab-header'>
                <div className='tab-header-left'>
                    <Settings className='tab-icon' />
                    <div>
                        <h2 className='tab-title'>Settings</h2>
                        <p className='tab-subtitle'>
                            Customize your dashboard appearance and accessibility preferences
                        </p>
                    </div>
                </div>
            </div>

            <div className='settings-container'>
                {/* Appearance Section */}
                <section className='settings-section'>
                    <div className='settings-section-header'>
                        <Sun className='settings-section-icon' />
                        <h3 className='settings-section-title'>Appearance</h3>
                    </div>
                    <p className='settings-section-description'>
                        Choose your preferred color theme. System will automatically match your device settings.
                    </p>

                    <div className='theme-selector'>
                        {themeOptions.map((option) => {
                            const Icon = option.icon;
                            const isActive = settings.theme === option.value;

                            return (
                                <button
                                    key={option.value}
                                    onClick={() => updateSetting('theme', option.value)}
                                    className={`theme-option ${isActive ? 'active' : ''}`}
                                    title={`${option.label} theme${option.value === 'system' ? ` (currently ${resolvedTheme})` : ''}`}
                                >
                                    <Icon className='theme-option-icon' />
                                    <span className='theme-option-label'>{option.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Accessibility Section */}
                <section className='settings-section'>
                    <div className='settings-section-header'>
                        <Eye className='settings-section-icon' />
                        <h3 className='settings-section-title'>Accessibility</h3>
                    </div>
                    <p className='settings-section-description'>
                        Adjust text size and visual options for better readability and comfort.
                    </p>

                    {/* Font Size */}
                    <div className='settings-option'>
                        <div className='settings-option-header'>
                            <Type className='settings-option-icon' />
                            <div>
                                <label className='settings-option-label'>Font Size</label>
                                <p className='settings-option-description'>
                                    Adjust the base text size across the application
                                </p>
                            </div>
                        </div>
                        <div className='font-size-selector'>
                            {fontSizeOptions.map((option) => (
                                <button
                                    key={option.value}
                                    onClick={() => updateSetting('fontSize', option.value)}
                                    className={`font-size-option ${settings.fontSize === option.value ? 'active' : ''}`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* High Contrast */}
                    <div className='settings-option'>
                        <div className='settings-option-header'>
                            <Eye className='settings-option-icon' />
                            <div>
                                <label className='settings-option-label'>High Contrast</label>
                                <p className='settings-option-description'>
                                    Increase contrast between text and backgrounds for better visibility
                                </p>
                            </div>
                        </div>
                        <label className='toggle-switch'>
                            <input
                                type='checkbox'
                                checked={settings.highContrast}
                                onChange={(e) => updateSetting('highContrast', e.target.checked)}
                            />
                            <span className='toggle-slider'></span>
                        </label>
                    </div>

                    {/* Reduced Motion */}
                    <div className='settings-option'>
                        <div className='settings-option-header'>
                            <Zap className='settings-option-icon' />
                            <div>
                                <label className='settings-option-label'>Reduce Motion</label>
                                <p className='settings-option-description'>
                                    Minimize animations and transitions for a calmer experience
                                </p>
                            </div>
                        </div>
                        <label className='toggle-switch'>
                            <input
                                type='checkbox'
                                checked={settings.reducedMotion}
                                onChange={(e) => updateSetting('reducedMotion', e.target.checked)}
                            />
                            <span className='toggle-slider'></span>
                        </label>
                    </div>
                </section>

                {/* Admin & Staff Management (Super Admin only) */}
                {userRole === 'SUPER_ADMIN' && (
                    <section className='settings-section'>
                        <div className='settings-section-header'>
                            <Shield className='settings-section-icon' />
                            <h3 className='settings-section-title'>Administrators & Staff</h3>
                        </div>
                        <p className='settings-section-description'>
                            Manage administrators (full access) and staff (view-only access).
                        </p>

                        <div className='admin-management-container'>
                            {/* Add Admin/Staff Form */}
                            <form className='add-admin-form' onSubmit={handleAddAdmin}>
                                <div className='form-row'>
                                    <input
                                        type='email'
                                        placeholder='Email Address'
                                        aria-label='Email Address'
                                        value={newAdmin.email}
                                        onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
                                        required
                                        className='input-field'
                                        disabled={createAdminMutation.isPending}
                                    />
                                    <input
                                        type='text'
                                        placeholder='First Name'
                                        aria-label='First Name'
                                        value={newAdmin.first_name}
                                        onChange={(e) => setNewAdmin({ ...newAdmin, first_name: e.target.value })}
                                        required
                                        className='input-field'
                                        disabled={createAdminMutation.isPending}
                                    />
                                    <input
                                        type='text'
                                        placeholder='Last Name'
                                        aria-label='Last Name'
                                        value={newAdmin.last_name}
                                        onChange={(e) => setNewAdmin({ ...newAdmin, last_name: e.target.value })}
                                        required
                                        className='input-field'
                                        disabled={createAdminMutation.isPending}
                                    />
                                    <select
                                        className='input-field'
                                        aria-label='Role'
                                        value={newAdmin.role}
                                        onChange={(e) => setNewAdmin({ ...newAdmin, role: e.target.value })}
                                        disabled={createAdminMutation.isPending}
                                    >
                                        <option value='ADMIN'>Admin</option>
                                        <option value='STAFF'>Staff</option>
                                    </select>
                                    <button
                                        type='submit'
                                        className='btn btn-primary'
                                        disabled={createAdminMutation.isPending || !newAdmin.email || !newAdmin.first_name || !newAdmin.last_name}
                                    >
                                        <Plus size={16} />
                                        <span>Add</span>
                                    </button>
                                </div>
                            </form>

                            {/* Admins & Staff List */}
                            {isLoadingAdmins ? (
                                <p className='loading-text'>Loading...</p>
                            ) : errorAdmins ? (
                                <p className='error-message'>Failed to load.</p>
                            ) : (
                                <div className='table-container'>
                                    <div className="table-responsive">
                                        <div className="data-table">
                                            <table>
                                                <thead>
                                                    <tr>
                                                        <th>Name</th>
                                                        <th>Email</th>
                                                        <th>Role</th>
                                                        <th>Status</th>
                                                        <th className='action-column'>Actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {admins?.data?.map((user) => (
                                                        <tr key={user.user_id}>
                                                            <td>
                                                                <div className='student-name'>
                                                                    {user.first_name} {user.last_name}
                                                                    {user.user_id === currentUser?.user_id && <span className='badge badge-blue ml-2'>You</span>}
                                                                </div>
                                                            </td>
                                                            <td>{user.email}</td>
                                                            <td>
                                                                {user.is_env_admin ? (
                                                                    <span className='badge badge-purple'>Super Admin</span>
                                                                ) : user.role === 'ADMIN' ? (
                                                                    <span className='badge badge-green'>Admin</span>
                                                                ) : user.role === 'STAFF' ? (
                                                                    <span className='badge badge-blue'>Staff</span>
                                                                ) : (
                                                                    <span className='badge'>{user.role}</span>
                                                                )}
                                                            </td>
                                                            <td>
                                                                {user.is_env_admin ? (
                                                                    <span className='badge badge-purple' title='Configured via Environment Variables'>Protected</span>
                                                                ) : (
                                                                    <span className='badge badge-green'>Active</span>
                                                                )}
                                                            </td>
                                                            <td className='action-column'>
                                                                {!user.is_env_admin && user.user_id !== currentUser?.user_id && (
                                                                    <button
                                                                        className='btn-icon btn-danger'
                                                                        onClick={() => {
                                                                            const label = user.role === 'STAFF' ? 'staff' : 'administrator';
                                                                            if (window.confirm(`Are you sure you want to remove ${user.first_name} as ${label}?`)) {
                                                                                deleteAdminMutation.mutate(user.user_id);
                                                                            }
                                                                        }}
                                                                        title={`Remove ${user.role === 'STAFF' ? 'Staff' : 'Administrator'}`}
                                                                        aria-label={`Remove ${user.role === 'STAFF' ? 'Staff' : 'Administrator'}`}
                                                                        disabled={deleteAdminMutation.isPending}
                                                                    >
                                                                        <Trash2 size={16} />
                                                                    </button>
                                                                )}
                                                                {user.is_env_admin && (
                                                                    <button className='btn-icon disabled' title='Super Admins cannot be removed from UI' aria-label='Super Admins cannot be removed from UI' disabled style={{ opacity: 0.5, cursor: 'not-allowed' }}>
                                                                        <ShieldAlert size={16} className="text-purple-500" />
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {/* Reset Button */}
                <div className='settings-footer'>
                    <button
                        onClick={resetSettings}
                        className='reset-button'
                    >
                        <RotateCcw size={16} />
                        Reset to Defaults
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SettingsTab;
