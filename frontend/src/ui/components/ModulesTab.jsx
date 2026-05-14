import React, { useState, useMemo } from 'react';
import { Search, Plus, X, Trash2, Edit, FileText, History, RotateCcw, Archive, AlertTriangle } from 'lucide-react';
import NotesSection from './NotesSection';
import ActivityLogSection from './ActivityLogSection';
import QuickNoteButton from './QuickNoteButton';
import { modulesAPI, tracksAPI, curriculumAPI } from '../../services/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ModulesTabSkeleton } from './Skeleton';
import { transformTrack, transformModule, transformModuleDataForBackend } from '../../utils/transformers';

const ModulesTab = () => {

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('form'); // 'form', 'notes', or 'activity'
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const [editingModule, setEditingModule] = useState(null);
  const [sortBy, setSortBy] = useState('');
  const [newModule, setNewModule] = useState({
    code: '',
    name: '',
    description: '',
    credits: 10,
    minParticipants: 7,
    isCommonAll: false
  });

  // Local Search & Filter State (moved from AdminLayout)
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  // Data Fetching
  const { data: tracksData, isLoading: tracksLoading } = useQuery({
    queryKey: ['tracks'],
    queryFn: async () => {
      const response = await tracksAPI.getAll();
      return (response.data || []).map(transformTrack);
    },
  });

  const { data: rawModulesData, isLoading: modulesLoading } = useQuery({
    queryKey: ['modules', 'all'],
    queryFn: async () => {
      const response = await modulesAPI.getAll({ status: 'all' });
      return response.data || [];
    },
    enabled: !!tracksData,
  });

  const { data: curriculumPlanData } = useQuery({
    queryKey: ['curriculumPlan'],
    queryFn: async () => {
      const res = await curriculumAPI.getPlan();
      return res?.data || null;
    },
    enabled: !!tracksData,
  });

  const isLoading = tracksLoading || modulesLoading;
  const tracks = tracksData || [];
  const modules = useMemo(() => {
    if (!rawModulesData || !tracksData) return [];
    const enrollmentMap = {};
    (curriculumPlanData?.modules || []).forEach(mod => {
      enrollmentMap[mod.module_id] = {
        total_enrollment: mod.total_enrollment ?? 0,
        min_capacity: mod.min_capacity ?? 5,
      };
    });
    return rawModulesData.map(m => {
      const transformed = transformModule(m, tracksData);
      const enrollment = enrollmentMap[m.module_id];
      const minCap = enrollment?.min_capacity ?? transformed.minParticipants ?? 5;
      const total = enrollment?.total_enrollment ?? 0;
      transformed.studentsEnrolled = `${total} / ${minCap}`;
      return transformed;
    });
  }, [rawModulesData, tracksData, curriculumPlanData]);

  // Archive state
  const [showArchive, setShowArchive] = useState(false);
  const { data: archivedModulesData } = useQuery({
    queryKey: ['modules', 'archived'],
    queryFn: async () => {
      const response = await modulesAPI.getArchived();
      return response.data || [];
    },
    enabled: showArchive,
  });
  const archivedModules = archivedModulesData || [];

  // Get query client for cache invalidation
  const queryClient = useQueryClient();

  // Shared invalidation helper for module mutations
  const invalidateModuleRelated = () => {
    queryClient.invalidateQueries({ queryKey: ['modules'] });
    queryClient.invalidateQueries({ queryKey: ['modules', 'archived'] });
    queryClient.invalidateQueries({ queryKey: ['tracks'] });
    queryClient.invalidateQueries({ queryKey: ['commonModules'] });
    queryClient.invalidateQueries({ queryKey: ['curriculumPlan'] });
    queryClient.invalidateQueries({ queryKey: ['tracks', 'full_config'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['statistics'] });
    queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
    queryClient.invalidateQueries({ queryKey: ['students'] });
  };

  const createModuleMutation = useMutation({
    mutationFn: async (moduleData) => {
      const payload = transformModuleDataForBackend(moduleData, tracksData);
      return modulesAPI.create(payload);
    },
    onSuccess: invalidateModuleRelated,
    onError: (error) => {
      alert(`Failed to create module: ${error.message}`);
    },
  });

  const updateModuleMutation = useMutation({
    mutationFn: async (moduleData) => {
      const payload = transformModuleDataForBackend(moduleData, tracksData);
      return modulesAPI.update(moduleData.id, payload);
    },
    onSuccess: invalidateModuleRelated,
    onError: (error) => {
      alert(`Failed to update module: ${error.message}`);
    },
  });

  const [warningDialog, setWarningDialog] = useState({ isOpen: false, warnings: [], onConfirm: null });

  const deleteModuleMutation = useMutation({
    mutationFn: async ({ moduleId, confirm = false }) => {
      return modulesAPI.delete(moduleId, confirm);
    },
    onSuccess: async (data, variables) => {
      if (data?.requires_confirmation) {
        setWarningDialog({
          isOpen: true,
          title: 'Confirm Module Deletion',
          warnings: data.warnings || [data.message],
          affectedStudents: data.affected_students_count || 0,
          onConfirm: () => {
            deleteModuleMutation.mutate({ moduleId: variables.moduleId, confirm: true });
            setWarningDialog({ isOpen: false, warnings: [], onConfirm: null });
          },
        });
        return;
      }
      invalidateModuleRelated();
      await queryClient.refetchQueries({ queryKey: ['modules', 'archived'] });
    },
    onError: (error) => {
      alert(`Failed to delete module: ${error.message}`);
    },
  });

  const restoreModuleMutation = useMutation({
    mutationFn: async (moduleId) => modulesAPI.restore(moduleId),
    onSuccess: invalidateModuleRelated,
    onError: (error) => { alert(`Failed to restore module: ${error.message}`); },
  });

  if (isLoading) return <ModulesTabSkeleton />;

  const getTrackColor = (trackName) => {
    // Find track in tracks array to get its color
    const track = tracks.find(t => t.name === trackName);
    if (track && track.coreColor) {
      return track.coreColor;
    }
    // Fallback colors for common tracks
    const fallbackColors = {
      'Web Technologies': 'var(--color-info)',
      'AI and Data Science': 'var(--color-warning)',
      'Business Informatics': 'var(--color-success)',
      'Common to All': '#7b2985'
    };
    return fallbackColors[trackName] || 'var(--color-text-secondary)';
  };

  // Apply sorting to filtered modules
  const getSortedModules = (modulesToSort) => {
    if (!sortBy) return modulesToSort;

    return [...modulesToSort].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          // Alphabetical A-Z
          return a.name.toLowerCase().localeCompare(b.name.toLowerCase());

        case 'name-desc':
          // Alphabetical Z-A
          return b.name.toLowerCase().localeCompare(a.name.toLowerCase());

        case 'status-published-draft':
          // Status: Published first, then Draft
          const statusOrder1 = { published: 1, draft: 2 };
          return statusOrder1[a.status] - statusOrder1[b.status];

        case 'status-draft-published':
          // Status: Draft first, then Published
          const statusOrder2 = { draft: 1, published: 2 };
          return statusOrder2[a.status] - statusOrder2[b.status];

        case 'newest-oldest':
          // Newest to Oldest (by ID - assuming higher IDs are newer)
          return b.id - a.id;

        case 'oldest-newest':
          // Oldest to Newest (by ID - assuming lower IDs are older)
          return a.id - b.id;

        default:
          return 0;
      }
    });
  };

  const handleOpenModal = () => {
    setIsModalOpen(true);
    setEditingModule(null);
    setModalTab('form');
    setNewModule({
      code: '',
      name: '',
      description: '',
      credits: 10,
      minParticipants: 7,
      isCommonAll: false
    });
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingModule(null);
    setModalTab('form');
    setNewModule({
      code: '',
      name: '',
      description: '',
      credits: 10,
      minParticipants: 7,
      isCommonAll: false
    });
  };

  const handleRowClick = (module) => {
    setEditingModule(module);

    setNewModule({
      code: module.code,
      name: module.name,
      description: module.description || '',
      credits: module.credits,
      minParticipants: module.min_capacity || 7,
      isCommonAll: module.isCommonAll || false
    });
    setIsModalOpen(true);
  };


  const handleInputChange = (field, value) => {
    setNewModule(prev => ({ ...prev, [field]: value }));
  };

  // Handle credits input with validation
  const handleCreditsChange = (value) => {
    // Convert to number and ensure it's within 1-20 range
    const numValue = parseInt(value) || 0;
    if (numValue < 1) {
      handleInputChange('credits', 1);
    } else if (numValue > 20) {
      handleInputChange('credits', 20);
    } else {
      handleInputChange('credits', numValue);
    }
  };

  const handleSaveDraft = () => {
    if (!newModule.code || !newModule.name) {
      alert('Please fill in all required fields (Module Code and Module Name)');
      return;
    }

    const moduleData = {
      ...newModule,
      id: editingModule?.id,
      status: 'draft',
      tracks: editingModule ? editingModule.tracks : []
    };

    if (editingModule) {
      updateModuleMutation.mutate(moduleData);
    } else {
      createModuleMutation.mutate(moduleData);
    }
    handleCloseModal();
  };

  const handlePublish = () => {
    if (!newModule.code || !newModule.name) {
      alert('Please fill in all required fields (Module Code and Module Name)');
      return;
    }

    const moduleData = {
      ...newModule,
      id: editingModule?.id,
      status: 'published',
      tracks: editingModule ? editingModule.tracks : []
    };

    if (editingModule) {
      updateModuleMutation.mutate(moduleData);
    } else {
      createModuleMutation.mutate(moduleData);
    }
    handleCloseModal();
  };

  const handleDeleteClick = (module, e) => {
    e.stopPropagation(); // Prevent row click when deleting
    setDeleteConfirmation(module);
  };

  const handleConfirmDelete = () => {
    if (deleteConfirmation) {
      deleteModuleMutation.mutate({ moduleId: deleteConfirmation.id });
      setDeleteConfirmation(null);
    }
  };

  const handleCancelDelete = () => {
    setDeleteConfirmation(null);
  };

  // Filter modules based on search and track filter
  const filteredModules = modules.filter(module => {
    const matchesSearch = module.name.toLowerCase().includes(search.toLowerCase()) ||
      module.code.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'all' || module.tracks.includes(filter);
    return matchesSearch && matchesFilter;
  });

  // Apply sorting to filtered modules
  const sortedModules = getSortedModules(filteredModules);

  return (
    <>
      <div className='tab-content modules-tab'>
        <div className='tab-header modules-tab-header'>
          <h2>Module Management ({sortedModules.length})</h2>
          <button className='add-button' onClick={handleOpenModal}>
            <Plus className='button-icon' />
            Add Module
          </button>
        </div>

        <div className='modules-tab-toolbar'>
        <div className='search-filters'>
          <div className='search-bar'>
            <Search className='search-icon' />
            <input
              placeholder='Search modules by name or code'
              className='search-input'
              aria-label="Search modules"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Sort Dropdown */}
          <select
            className='filter-select'
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="">Sort by...</option>
            <option value="name-asc">Alphabetical (A-Z)</option>
            <option value="name-desc">Alphabetical (Z-A)</option>
            <option value="status-published-draft">Status (Published-Draft)</option>
            <option value="status-draft-published">Status (Draft-Published)</option>
            <option value="newest-oldest">Newest to Oldest</option>
            <option value="oldest-newest">Oldest to Newest</option>
          </select>

          <select
            className='filter-select'
            aria-label="Filter by track"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value='all'>All tracks</option>
            {tracks.map(track => (
              <option key={track.id} value={track.name}>{track.name}</option>
            ))}
            <option value='Common to All'>Common to All</option>
          </select>
        </div>

        {/* Archived Modules Toggle */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
          <button
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', fontSize: '0.875rem' }}
            onClick={() => setShowArchive(!showArchive)}
          >
            <Archive size={16} />
            {showArchive ? 'Hide Archived' : 'Show Archived'} {archivedModules.length > 0 && `(${archivedModules.length})`}
          </button>
        </div>
        </div>

        <div className="modules-tab-table-wrapper">
        {showArchive && (
          <div style={{ marginBottom: '1.5rem', backgroundColor: 'var(--color-bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--color-border)', flexShrink: 0 }}>
            <h3 style={{ fontSize: '0.9rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Archive size={16} /> Archived Modules
            </h3>
            {archivedModules.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>No archived modules.</p>
            ) : (
              <div className="table-responsive archive-table-fit modules-archive">
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Name</th>
                        <th>Credits</th>
                        <th>Deleted</th>
                        <th style={{ width: '100px' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {archivedModules.map(mod => (
                        <tr key={mod.module_id}>
                          <td><code>{mod.module_code}</code></td>
                          <td>{mod.module_name}</td>
                          <td>{mod.credits}</td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{mod.deleted_at ? new Date(mod.deleted_at).toLocaleDateString() : '—'}</td>
                          <td>
                            <button
                              className="btn btn-secondary"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                              onClick={() => { if (window.confirm(`Restore module "${mod.module_name}"?`)) restoreModuleMutation.mutate(mod.module_id); }}
                              disabled={restoreModuleMutation.isPending}
                            >
                              <RotateCcw size={12} /> Restore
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

        <div className="table-responsive">
          <div className='data-table'>
            <table>
              <thead>
                <tr>
                  <th>Module ID</th>
                  <th>Module Name</th>
                  <th className="hide-mobile">Track</th>
                  <th className="hide-mobile">Credits</th>
                  <th>Students enrolled</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedModules.map((module) => (
                  <tr
                    key={module.id}
                    className='clickable-row'
                    onClick={() => handleRowClick(module)}
                  >
                    <td>
                      <div className="module-code-cell">
                        {module.code}
                        {editingModule?.id === module.id && (
                          <Edit size={14} className="edit-indicator" />
                        )}
                      </div>
                    </td>
                    <td>
                      <div className='module-info'>
                        <div className='module-name'>{module.name}</div>
                      </div>
                    </td>
                    <td className="hide-mobile">
                      <div className='track-tags'>
                        {module.tracks.map((track, i) => (
                          <span
                            key={i}
                            className='track-tag'
                            style={{ backgroundColor: getTrackColor(track) }}
                          >
                            {track}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="hide-mobile">{module.credits}</td>
                    <td>{module.studentsEnrolled}</td>
                    <td>
                      <span className={`status-badge ${module.status === 'published' ? 'success' : 'warning'}`}>
                        {module.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td>
                      <button
                        className='delete-button'
                        onClick={(e) => handleDeleteClick(module, e)}
                        title="Delete module"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sortedModules.length === 0 && (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                No modules found matching your criteria.
              </div>
            )}
          </div>
        </div>
        </div>

        {/* Add/Edit Module Modal */}
        {isModalOpen && (
          <div className="modal-overlay" onClick={handleCloseModal}>
            <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '800px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>{editingModule ? 'Edit Module' : 'Add a new module'}</h2>
                <p>
                  {editingModule
                    ? `Edit ${editingModule.name} module`
                    : 'Create a new module'
                  }
                </p>
                <button className="modal-close" onClick={handleCloseModal}>
                  <X size={20} />
                </button>
              </div>

              {/* Modal Tabs - only show if editing */}
              {editingModule && (
                <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', padding: '0 1.5rem', marginTop: '0.5rem' }}>
                  <button
                    onClick={() => setModalTab('form')}
                    style={{
                      padding: '0.75rem 1rem',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      borderBottom: modalTab === 'form' ? '2px solid var(--color-info)' : '2px solid transparent',
                      color: modalTab === 'form' ? 'var(--color-info)' : 'var(--color-text-secondary)',
                      fontWeight: modalTab === 'form' ? 600 : 400,
                      fontSize: '0.875rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    Form
                  </button>
                  <button
                    onClick={() => setModalTab('notes')}
                    style={{
                      padding: '0.75rem 1rem',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      borderBottom: modalTab === 'notes' ? '2px solid var(--color-info)' : '2px solid transparent',
                      color: modalTab === 'notes' ? 'var(--color-info)' : 'var(--color-text-secondary)',
                      fontWeight: modalTab === 'notes' ? 600 : 400,
                      fontSize: '0.875rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    <FileText size={16} />
                    Notes
                  </button>
                  <button
                    onClick={() => setModalTab('activity')}
                    style={{
                      padding: '0.75rem 1rem',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      borderBottom: modalTab === 'activity' ? '2px solid var(--color-info)' : '2px solid transparent',
                      color: modalTab === 'activity' ? 'var(--color-info)' : 'var(--color-text-secondary)',
                      fontWeight: modalTab === 'activity' ? 600 : 400,
                      fontSize: '0.875rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    <History size={16} />
                    Activity
                  </button>
                </div>
              )}

              <div className="modal-divider"></div>

              <div style={{ overflowY: 'auto', flex: 1 }}>
                {modalTab === 'form' ? (
                  <>
                    <div className="modal-section">
                      <h3>Basic Information</h3>
                      <p className="section-description">Enter the core details of the module</p>

                      <div className="form-group">
                        <label>Module Code*</label>
                        <input
                          type="text"
                          placeholder="e.g. CC55200400"
                          value={newModule.code}
                          onChange={(e) => handleInputChange('code', e.target.value)}
                          className="form-input"
                        />
                      </div>

                      <div className="form-group">
                        <label>Module Name*</label>
                        <input
                          type="text"
                          placeholder="e.g. Data Science"
                          value={newModule.name}
                          onChange={(e) => handleInputChange('name', e.target.value)}
                          className="form-input"
                        />
                      </div>

                      <div className="form-group">
                        <label>Description</label>
                        <textarea
                          placeholder="Provide a brief description of the module..."
                          value={newModule.description}
                          onChange={(e) => handleInputChange('description', e.target.value)}
                          className="form-textarea"
                          rows="3"
                        />
                      </div>

                      <div className="form-group">
                        <label>
                          <input
                            type="checkbox"
                            checked={newModule.isCommonAll}
                            onChange={(e) => handleInputChange('isCommonAll', e.target.checked)}
                            className="form-checkbox"
                          />
                          Common to All Tracks
                        </label>
                        <small style={{ color: 'var(--color-text-secondary)', display: 'block', marginTop: '0.25rem' }}>
                          When checked, this module will be mandatory for all tracks and students
                        </small>
                      </div>
                    </div>

                    <div className="modal-section">
                      <h3>Module Details</h3>
                      <p className="section-description">Configure credits and minimum participants</p>

                      <div className="form-group">
                        <label>Credits</label>
                        <input
                          type="number"
                          placeholder="10"
                          value={newModule.credits}
                          onChange={(e) => handleCreditsChange(e.target.value)}
                          className="form-input"
                          min="1"
                          max="20"
                          step="1"
                        />
                        <small style={{ color: 'var(--color-text-secondary)', display: 'block', marginTop: '0.25rem' }}>
                          Enter a value between 1 and 20 credits
                        </small>
                      </div>

                      <div className="form-group">
                        <label>Minimum participants</label>
                        <input
                          type="number"
                          placeholder="7"
                          value={newModule.minParticipants}
                          onChange={(e) => handleInputChange('minParticipants', e.target.value)}
                          className="form-input"
                          min="1"
                          max="100"
                        />
                      </div>
                    </div>

                    <div className="modal-actions">
                      <button className="btn-secondary" onClick={handleSaveDraft}>
                        {editingModule ? 'Update Draft' : 'Save Draft'}
                      </button>
                      <button className="btn-primary" onClick={handlePublish}>
                        {editingModule ? 'Publish Changes' : 'Publish'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {modalTab === 'notes' && editingModule && (
                      <div style={{ padding: '1.5rem' }}>
                        <NotesSection entityType="module" entityId={editingModule.id.toString()} entityName={editingModule.name} tabName="Modules" />
                      </div>
                    )}
                    {modalTab === 'activity' && editingModule && (
                      <ActivityLogSection
                        entityType="module"
                        entityId={editingModule.id.toString()}
                        getActivityLogs={modulesAPI.getActivityLogs}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirmation && (
          <div className="modal-overlay" onClick={handleCancelDelete}>
            <div className="modal-content" role="alertdialog" aria-modal="true" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>Delete Module</h2>
                <button className="modal-close" onClick={handleCancelDelete}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-divider"></div>

              <div className="modal-section">
                <p>Are you sure you want to delete <strong>{deleteConfirmation.name}</strong> ({deleteConfirmation.code})? This action cannot be undone.</p>
              </div>

              <div className="modal-actions">
                <button className="btn-secondary" onClick={handleCancelDelete}>
                  Cancel
                </button>
                <button className="btn-danger" onClick={handleConfirmDelete}>
                  Delete Module
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Safety Warning Dialog */}
        {warningDialog.isOpen && (
          <div className="modal-overlay" onClick={() => setWarningDialog({ isOpen: false, warnings: [], onConfirm: null })}>
            <div className="modal-content warning-dialog" role="alertdialog" aria-modal="true" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-warning)' }}>
                  <AlertTriangle size={22} />
                  {warningDialog.title || 'Confirmation Required'}
                </h2>
                <button className="modal-close" onClick={() => setWarningDialog({ isOpen: false, warnings: [], onConfirm: null })}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-divider"></div>

              <div className="modal-section">
                <div className="warning-banner">
                  {(warningDialog.warnings || []).map((w, i) => (
                    <p key={i} className="warning-text">{w}</p>
                  ))}
                </div>
                <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                  Are you sure you want to proceed? This may affect student selections.
                </p>
              </div>

              <div className="modal-actions" style={{ justifyContent: 'center' }}>
                <button className="btn-secondary" onClick={() => setWarningDialog({ isOpen: false, warnings: [], onConfirm: null })}>
                  Cancel
                </button>
                <button className="btn-danger" onClick={warningDialog.onConfirm}>
                  Proceed Anyway
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <QuickNoteButton tabName="Modules" />
    </>
  );
};

export default ModulesTab;