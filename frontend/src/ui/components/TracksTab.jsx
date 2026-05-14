import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Plus, X, Trash2, FileText, History, RotateCcw, Archive, AlertTriangle } from 'lucide-react';
import NotesSection from './NotesSection';
import ActivityLogSection from './ActivityLogSection';
import QuickNoteButton from './QuickNoteButton';
import { tracksAPI, modulesAPI } from '../../services/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { TracksTabSkeleton } from './Skeleton';
import { transformTrack, transformModule, getColorHex, transformTrackDataForBackend } from '../../utils/transformers';

const TracksTab = ({ getColorName }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('form'); // 'form', 'notes', or 'activity'
  const [trackFilter, setTrackFilter] = useState('all');
  const [sortBy, setSortBy] = useState('');
  const [editingTrack, setEditingTrack] = useState(null);
  const [newTrack, setNewTrack] = useState({
    code: '',
    name: '',
    description: '',
    coreColor: 'blue',
    coreModuleIds: [],
    optionalModuleIds: [],
    optionalModulesMinRequired: null
  });

  // Local Search (moved from AdminLayout)
  const [search, setSearch] = useState('');

  // Data Fetching
  const { data: tracksData, isLoading: tracksLoading } = useQuery({
    queryKey: ['tracks'],
    queryFn: async () => {
      const response = await tracksAPI.getAll();
      return (response.data || []).map(transformTrack);
    },
  });

  const { data: modulesData, isLoading: modulesLoading } = useQuery({
    queryKey: ['modules', 'all'],
    queryFn: async () => {
      const response = await modulesAPI.getAll({ status: 'all' });
      return response.data || [];
    },
    enabled: !!tracksData,
  });

  const transformedModules = useMemo(() => {
    if (!modulesData || !tracksData) return [];
    return modulesData.map(m => transformModule(m, tracksData));
  }, [modulesData, tracksData]);

  const tracks = tracksData || [];
  const modules = useMemo(() => transformedModules || [], [transformedModules]);

  // Archive state
  const [showArchive, setShowArchive] = useState(false);
  const { data: archivedTracksData } = useQuery({
    queryKey: ['tracks', 'archived'],
    queryFn: async () => {
      const response = await tracksAPI.getArchived();
      return response.data || [];
    },
    enabled: showArchive,
  });
  const archivedTracks = archivedTracksData || [];

  // Get query client for cache invalidation
  const queryClient = useQueryClient();

  // Shared invalidation helper for track mutations
  const invalidateTrackRelated = () => {
    queryClient.invalidateQueries({ queryKey: ['tracks'] });
    queryClient.invalidateQueries({ queryKey: ['tracks', 'archived'] });
    queryClient.invalidateQueries({ queryKey: ['modules', 'all'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['statistics'] });
    queryClient.invalidateQueries({ queryKey: ['curriculumPlan'] });
    queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
    queryClient.invalidateQueries({ queryKey: ['students'] });
  };

  const createTrackMutation = useMutation({
    mutationFn: async (trackData) => {
      const payload = transformTrackDataForBackend(trackData);
      return tracksAPI.create(payload);
    },
    onSuccess: invalidateTrackRelated,
    onError: (error) => {
      alert(`Failed to create track: ${error.message}`);
    },
  });

  const [warningDialog, setWarningDialog] = useState({ isOpen: false, warnings: [], onConfirm: null });

  const updateTrackMutation = useMutation({
    mutationFn: async ({ trackData, confirm = false }) => {
      const payload = transformTrackDataForBackend(trackData);
      return tracksAPI.update(trackData.id, payload, confirm);
    },
    onSuccess: (data, variables) => {
      if (data?.requires_confirmation) {
        setWarningDialog({
          isOpen: true,
          title: 'Confirm Track Update',
          warnings: data.warnings || [data.message],
          affectedStudents: data.affected_students_count || 0,
          onConfirm: () => {
            updateTrackMutation.mutate({ trackData: variables.trackData, confirm: true });
            setWarningDialog({ isOpen: false, warnings: [], onConfirm: null });
          },
        });
        return;
      }
      invalidateTrackRelated();
    },
    onError: (error) => {
      alert(`Failed to update track: ${error.message}`);
    },
  });

  const deleteTrackMutation = useMutation({
    mutationFn: async ({ trackId, confirm = false }) => {
      return tracksAPI.delete(trackId, confirm);
    },
    onSuccess: async (data, variables) => {
      if (data?.requires_confirmation) {
        setWarningDialog({
          isOpen: true,
          title: 'Confirm Track Deletion',
          warnings: data.warnings || [data.message],
          affectedStudents: data.affected_students_count || 0,
          onConfirm: () => {
            deleteTrackMutation.mutate({ trackId: variables.trackId, confirm: true });
            setWarningDialog({ isOpen: false, warnings: [], onConfirm: null });
          },
        });
        return;
      }
      invalidateTrackRelated();
      await queryClient.refetchQueries({ queryKey: ['tracks', 'archived'] });
    },
    onError: (error) => {
      alert(`Failed to delete track: ${error.message}`);
    },
  });

  const restoreTrackMutation = useMutation({
    mutationFn: async (trackId) => tracksAPI.restore(trackId),
    onSuccess: invalidateTrackRelated,
    onError: (error) => { alert(`Failed to restore track: ${error.message}`); },
  });

  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    track: null
  });
  const [coreModuleSearch, setCoreModuleSearch] = useState('');
  const [optionalModuleSearch, setOptionalModuleSearch] = useState('');
  const [showCoreDropdown, setShowCoreDropdown] = useState(false);
  const [showOptionalDropdown, setShowOptionalDropdown] = useState(false);

  // Refs for click outside detection
  const coreDropdownRef = useRef(null);
  const optionalDropdownRef = useRef(null);

  // Get available modules (only published, excluding COMMON_ALL)
  const availableModules = useMemo(() => {
    return modules.filter(module =>
      module.status === 'published' &&
      !module.tracks?.includes('Common to All')
    );
  }, [modules]);

  // Click outside handler for dropdowns
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (coreDropdownRef.current && !coreDropdownRef.current.contains(event.target)) {
        setShowCoreDropdown(false);
      }
      if (optionalDropdownRef.current && !optionalDropdownRef.current.contains(event.target)) {
        setShowOptionalDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Apply sorting to filtered tracks
  const getSortedTracks = (tracksToSort) => {
    if (!sortBy) return tracksToSort;

    return [...tracksToSort].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          // Alphabetical A-Z
          return (a.name || '').toLowerCase().localeCompare((b.name || '').toLowerCase());

        case 'name-desc':
          // Alphabetical Z-A
          return (b.name || '').toLowerCase().localeCompare((a.name || '').toLowerCase());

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

  // Get modules not already selected
  const availableCoreModules = availableModules.filter(m =>
    !newTrack.coreModuleIds.includes(m.id) && !newTrack.optionalModuleIds.includes(m.id)
  );
  const availableOptionalModules = availableModules.filter(m =>
    !newTrack.coreModuleIds.includes(m.id) && !newTrack.optionalModuleIds.includes(m.id)
  );

  // Filter modules based on search
  const filteredCoreModules = availableCoreModules.filter(module =>
    (module.name || '').toLowerCase().includes(coreModuleSearch.toLowerCase()) ||
    (module.code || '').toLowerCase().includes(coreModuleSearch.toLowerCase())
  );

  const filteredOptionalModules = availableOptionalModules.filter(module =>
    (module.name || '').toLowerCase().includes(optionalModuleSearch.toLowerCase()) ||
    (module.code || '').toLowerCase().includes(optionalModuleSearch.toLowerCase())
  );

  const handleOpenModal = () => {
    setIsModalOpen(true);
    setEditingTrack(null);
    setNewTrack({
      code: '',
      name: '',
      description: '',
      coreColor: 'blue',
      coreModuleIds: [],
      optionalModuleIds: [],
      optionalModulesMinRequired: null
    });
    setCoreModuleSearch('');
    setOptionalModuleSearch('');
    setShowCoreDropdown(false);
    setShowOptionalDropdown(false);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingTrack(null);
    setNewTrack({
      code: '',
      name: '',
      description: '',
      coreColor: 'blue',
      coreModuleIds: [],
      optionalModuleIds: [],
      optionalModulesMinRequired: null
    });
    setCoreModuleSearch('');
    setOptionalModuleSearch('');
    setShowCoreDropdown(false);
    setShowOptionalDropdown(false);
  };

  const handleRowClick = (track) => {
    setEditingTrack(track);
    setModalTab('form');
    const colorName = getColorName ? getColorName(track.coreColor) : 'blue';
    setNewTrack({
      code: track.code,
      name: track.name,
      description: track.description || '',
      coreColor: colorName,
      coreModuleIds: track.coreModuleIds || [],
      optionalModuleIds: track.optionalModuleIds || [],
      optionalModulesMinRequired: track.optionalModulesMinRequired || null
    });
    setCoreModuleSearch('');
    setOptionalModuleSearch('');
    setShowCoreDropdown(false);
    setShowOptionalDropdown(false);
    setIsModalOpen(true);
  };


  const handleInputChange = (field, value) => {
    setNewTrack(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleModuleToggle = (moduleId, type) => {
    setNewTrack(prev => {
      const field = type === 'core' ? 'coreModuleIds' : 'optionalModuleIds';
      const otherField = type === 'core' ? 'optionalModuleIds' : 'coreModuleIds';
      const currentIds = prev[field] || [];
      const otherIds = prev[otherField] || [];

      // Remove from other list if present
      const newOtherIds = otherIds.filter(id => id !== moduleId);

      // Toggle in current list
      const isSelected = currentIds.includes(moduleId);
      const newIds = isSelected
        ? currentIds.filter(id => id !== moduleId)
        : [...currentIds, moduleId];

      return {
        ...prev,
        [field]: newIds,
        [otherField]: newOtherIds
      };
    });

    // Close dropdown after selection
    if (type === 'core') {
      setShowCoreDropdown(false);
      setCoreModuleSearch('');
    } else {
      setShowOptionalDropdown(false);
      setOptionalModuleSearch('');
    }
  };

  const handleCoreInputFocus = () => {
    setShowCoreDropdown(true);
  };

  const handleOptionalInputFocus = () => {
    setShowOptionalDropdown(true);
  };

  const handleSaveDraft = () => {
    if (!newTrack.code || !newTrack.name) {
      alert('Please fill in all required fields (Track Code and Track Name)');
      return;
    }

    const trackData = {
      id: editingTrack?.id,
      code: newTrack.code,
      name: newTrack.name,
      description: newTrack.description,
      coreColor: newTrack.coreColor,
      coreModuleIds: newTrack.coreModuleIds,
      optionalModuleIds: newTrack.optionalModuleIds,
      optionalModulesMinRequired: newTrack.optionalModulesMinRequired,
      status: 'draft' // ALWAYS set to 'draft' for draft saves
    };

    if (editingTrack) {
      updateTrackMutation.mutate({ trackData });
    } else {
      createTrackMutation.mutate(trackData);
    }
    handleCloseModal();
  };

  const handlePublish = () => {
    if (!newTrack.code || !newTrack.name) {
      alert('Please fill in all required fields (Track Code and Track Name)');
      return;
    }

    if (newTrack.coreModuleIds.length === 0) {
      alert('At least one core module is required to publish a track');
      return;
    }

    if (newTrack.optionalModuleIds.length > 0 && !newTrack.optionalModulesMinRequired) {
      alert('Please specify the minimum number of required optional modules before publishing');
      return;
    }

    const trackData = {
      id: editingTrack?.id,
      code: newTrack.code,
      name: newTrack.name,
      description: newTrack.description,
      coreColor: newTrack.coreColor,
      coreModuleIds: newTrack.coreModuleIds,
      optionalModuleIds: newTrack.optionalModuleIds,
      optionalModulesMinRequired: newTrack.optionalModulesMinRequired,
      status: 'published'
    };

    if (editingTrack) {
      updateTrackMutation.mutate({ trackData });
    } else {
      createTrackMutation.mutate(trackData);
    }
    handleCloseModal();
  };

  // Delete functionality
  const handleDeleteClick = (e, track) => {
    e.stopPropagation(); // Prevent row click
    setDeleteConfirm({
      isOpen: true,
      track: track
    });
  };

  const handleConfirmDelete = () => {
    if (deleteConfirm.track) {
      deleteTrackMutation.mutate({ trackId: deleteConfirm.track.id });
    }
    setDeleteConfirm({ isOpen: false, track: null });
  };

  const handleCancelDelete = () => {
    setDeleteConfirm({ isOpen: false, track: null });
  };

  // Get unique track names for the filter dropdown
  const uniqueTrackNames = [...new Set(tracks.map(track => track.name))];

  // Filter tracks based on search and dropdown filter
  const filteredTracks = tracks.filter(track => {
    const matchesSearch = (track.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (track.code || '').toLowerCase().includes(search.toLowerCase());
    const matchesFilter = trackFilter === 'all' || track.name === trackFilter;
    return matchesSearch && matchesFilter;
  });

  // Apply sorting to filtered tracks
  const sortedTracks = getSortedTracks(filteredTracks);

  if (tracksLoading || modulesLoading) return <TracksTabSkeleton />;

  return (
    <>
      <div className='tab-content'>
        <div className='tab-header'>
          <h2>Track Management ({sortedTracks.length})</h2>
          <button className='add-button' onClick={handleOpenModal}>
            <Plus className='button-icon' />
            Add Track
          </button>
        </div>

        <div className='search-filters'>
          <div className='search-bar'>
            <Search className='search-icon' />
            <input
              placeholder='Search tracks by name or code'
              className='search-input'
              aria-label="Search tracks"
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
            aria-label="Filter by status"
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
          >
            <option value='all'>All tracks</option>
            {uniqueTrackNames.map(trackName => (
              <option key={trackName} value={trackName}>
                {trackName}
              </option>
            ))}
          </select>
        </div>

        {/* Archived Tracks Toggle */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
          <button
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', fontSize: '0.875rem' }}
            onClick={() => setShowArchive(!showArchive)}
          >
            <Archive size={16} />
            {showArchive ? 'Hide Archived' : 'Show Archived'} {archivedTracks.length > 0 && `(${archivedTracks.length})`}
          </button>
        </div>

        {showArchive && (
          <div style={{ marginBottom: '1.5rem', backgroundColor: 'var(--color-bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
            <h3 style={{ fontSize: '0.9rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Archive size={16} /> Archived Tracks
            </h3>
            {archivedTracks.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>No archived tracks.</p>
            ) : (
              <div className="table-responsive archive-table-fit tracks-archive">
                <div className="data-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Name</th>
                        <th>Deleted</th>
                        <th style={{ width: '100px' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {archivedTracks.map(track => (
                        <tr key={track.track_id}>
                          <td><code>{track.track_code}</code></td>
                          <td>{track.track_name}</td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{track.deleted_at ? new Date(track.deleted_at).toLocaleDateString() : '—'}</td>
                          <td>
                            <button
                              className="btn btn-secondary"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                              onClick={() => { if (window.confirm(`Restore track "${track.track_name}"?`)) restoreTrackMutation.mutate(track.track_id); }}
                              disabled={restoreTrackMutation.isPending}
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
                  <th>Track ID</th>
                  <th>Track name</th>
                  <th className="hide-mobile">Number of modules</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedTracks.map((track) => (
                  <tr
                    key={track.id || track.code}
                    onClick={() => handleRowClick(track)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>{track.code}</td>
                    <td>
                      <div style={{ fontWeight: '500' }}>{track.name}</div>
                    </td>
                    <td className="hide-mobile">{track.modules}</td>
                    <td>
                      <span className={`status-badge ${track.status === 'published' ? 'success' : 'warning'}`}>
                        {track.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td>
                      <button
                        className="delete-button"
                        onClick={(e) => handleDeleteClick(e, track)}
                        title="Delete track"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sortedTracks.length === 0 && (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                No tracks found matching your criteria.
              </div>
            )}
          </div>
        </div>

        {/* Add/Edit Track Modal */}
        {isModalOpen && (
          <div className="modal-overlay" onClick={handleCloseModal}>
            <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '800px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>{editingTrack ? 'Edit Track' : 'Add a new track'}</h2>
                <p>{editingTrack ? 'Update track details' : 'Create a new track'}</p>
                <button className="modal-close" onClick={handleCloseModal}>
                  <X size={20} />
                </button>
              </div>

              {/* Modal Tabs - only show if editing */}
              {editingTrack && (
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
                      <p className="section-description">Enter the core details of the track</p>

                      <div className="form-group">
                        <label>Track Code*</label>
                        <input
                          type="text"
                          placeholder="e.g. CCS2300400"
                          value={newTrack.code}
                          onChange={(e) => handleInputChange('code', e.target.value)}
                          className="form-input"
                        />
                      </div>

                      <div className="form-group">
                        <label>Track Name*</label>
                        <input
                          type="text"
                          placeholder="e.g. Data Science"
                          value={newTrack.name}
                          onChange={(e) => handleInputChange('name', e.target.value)}
                          className="form-input"
                        />
                      </div>

                      <div className="form-group">
                        <label>Description</label>
                        <textarea
                          placeholder="Provide a brief description of the track..."
                          value={newTrack.description}
                          onChange={(e) => handleInputChange('description', e.target.value)}
                          className="form-textarea"
                          rows="3"
                        />
                      </div>
                    </div>

                    <div className="modal-section">
                      <h3>Track Details</h3>

                      <div className="form-group">
                        <label>Select Track Color</label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                          {['blue', 'red', 'green', 'yellow', 'purple'].map((color) => {
                            const isSelected = newTrack.coreColor === color;
                            const backgroundColor = getColorHex(color);

                            return (
                              <button
                                key={color}
                                type="button"
                                onClick={() => handleInputChange('coreColor', color)}
                                style={{
                                  borderRadius: '999px',
                                  border: isSelected ? '2px solid var(--color-text-primary)' : '1px solid var(--color-border-light)',
                                  backgroundColor,
                                  color: 'var(--color-bg-primary)',
                                  fontSize: '0.85rem',
                                  cursor: 'pointer',
                                  boxShadow: isSelected ? '0 0 0 2px rgba(59,130,246,0.4)' : 'var(--shadow-sm)',
                                  outline: 'none',
                                  transition: 'transform 0.1s ease, box-shadow 0.1s ease',
                                  width: '2rem',
                                  height: '2rem',
                                  padding: 0,
                                }}
                              >
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="modal-section">
                      <h3>Core Modules</h3>
                      <p className="section-description">Select modules that are mandatory for this track</p>

                      <div style={{
                        width: '90%',
                        border: '1px solid var(--color-border)',
                        borderRadius: '8px',
                        padding: '1rem',
                        maxHeight: '200px',
                        overflowY: 'auto',
                        marginBottom: '1rem'
                      }}>
                        {newTrack.coreModuleIds.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {newTrack.coreModuleIds.map(moduleId => {
                              const module = availableModules.find(m => m.id === moduleId);
                              return module ? (
                                <div key={moduleId} style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0.5rem',
                                  background: 'var(--color-bg-tertiary)',
                                  borderRadius: '4px'
                                }}>
                                  <span>{module.code} - {module.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleModuleToggle(moduleId, 'core')}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: 'var(--color-danger)',
                                      cursor: 'pointer',
                                      padding: '0.25rem 0.5rem'
                                    }}
                                  >
                                    <X size={16} />
                                  </button>
                                </div>
                              ) : null;
                            })}
                          </div>
                        ) : (
                          <p style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>No core modules selected</p>
                        )}
                      </div>

                      <div style={{ position: 'relative' }} ref={coreDropdownRef}>
                        <input
                          type="text"
                          placeholder="Search and add core module..."
                          value={coreModuleSearch}
                          onChange={(e) => setCoreModuleSearch(e.target.value)}
                          onFocus={handleCoreInputFocus}
                          className="form-input"
                          style={{ marginBottom: '0.5rem' }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && filteredCoreModules.length > 0) {
                              handleModuleToggle(filteredCoreModules[0].id, 'core');
                              e.preventDefault();
                            }
                          }}
                        />
                        {showCoreDropdown && (
                          <div
                            className="form-select"
                            style={{
                              position: 'absolute',
                              top: '100%',
                              left: 0,
                              right: 0,
                              zIndex: 10,
                              background: 'var(--color-bg-primary)',
                              border: '1px solid var(--color-border)',
                              borderRadius: '4px',
                              maxHeight: '200px',
                              overflowY: 'auto',
                              boxShadow: 'var(--shadow-md)'
                            }}
                          >
                            {filteredCoreModules.length > 0 ? (
                              filteredCoreModules.map(module => (
                                <div
                                  key={module.id}
                                  onClick={() => handleModuleToggle(module.id, 'core')}
                                  style={{
                                    padding: '0.5rem',
                                    cursor: 'pointer',
                                    borderBottom: '1px solid var(--color-bg-tertiary)'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.target.style.background = 'var(--color-bg-tertiary)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.target.style.background = 'var(--color-bg-primary)';
                                  }}
                                >
                                  {module.code} - {module.name}
                                </div>
                              ))
                            ) : (
                              <div style={{
                                padding: '0.5rem',
                                color: 'var(--color-text-secondary)',
                                fontStyle: 'italic',
                                textAlign: 'center'
                              }}>
                                {coreModuleSearch ? `No modules found matching "${coreModuleSearch}"` : 'No modules available'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="modal-section">
                      <h3>Optional Modules</h3>
                      <p className="section-description">Select modules that students can choose from</p>

                      <div style={{
                        width: '90%',
                        border: '1px solid var(--color-border)',
                        borderRadius: '8px',
                        padding: '1rem',
                        maxHeight: '200px',
                        overflowY: 'auto',
                        marginBottom: '1rem'
                      }}>
                        {newTrack.optionalModuleIds.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {newTrack.optionalModuleIds.map(moduleId => {
                              const module = availableModules.find(m => m.id === moduleId);
                              return module ? (
                                <div key={moduleId} style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '0.5rem',
                                  background: 'var(--color-bg-tertiary)',
                                  borderRadius: '4px'
                                }}>
                                  <span>{module.code} - {module.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleModuleToggle(moduleId, 'optional')}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: 'var(--color-danger)',
                                      cursor: 'pointer',
                                      padding: '0.25rem 0.5rem'
                                    }}
                                  >
                                    <X size={16} />
                                  </button>
                                </div>
                              ) : null;
                            })}
                          </div>
                        ) : (
                          <p style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>No optional modules selected</p>
                        )}
                      </div>

                      <div style={{ position: 'relative' }} ref={optionalDropdownRef}>
                        <input
                          type="text"
                          placeholder="Search and add optional module..."
                          value={optionalModuleSearch}
                          onChange={(e) => setOptionalModuleSearch(e.target.value)}
                          onFocus={handleOptionalInputFocus}
                          className="form-input"
                          style={{ marginBottom: '0.5rem' }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && filteredOptionalModules.length > 0) {
                              handleModuleToggle(filteredOptionalModules[0].id, 'optional');
                              e.preventDefault();
                            }
                          }}
                        />
                        {showOptionalDropdown && (
                          <div
                            className="form-select"
                            style={{
                              position: 'absolute',
                              top: '100%',
                              left: 0,
                              right: 0,
                              zIndex: 10,
                              background: 'var(--color-bg-primary)',
                              border: '1px solid var(--color-border)',
                              borderRadius: '4px',
                              maxHeight: '200px',
                              overflowY: 'auto',
                              boxShadow: 'var(--shadow-md)'
                            }}
                          >
                            {filteredOptionalModules.length > 0 ? (
                              filteredOptionalModules.map(module => (
                                <div
                                  key={module.id}
                                  onClick={() => handleModuleToggle(module.id, 'optional')}
                                  style={{
                                    padding: '0.5rem',
                                    cursor: 'pointer',
                                    borderBottom: '1px solid var(--color-bg-tertiary)'
                                  }}
                                  onMouseEnter={(e) => {
                                    e.target.style.background = 'var(--color-bg-tertiary)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.target.style.background = 'var(--color-bg-primary)';
                                  }}
                                >
                                  {module.code} - {module.name}
                                </div>
                              ))
                            ) : (
                              <div style={{
                                padding: '0.5rem',
                                color: 'var(--color-text-secondary)',
                                fontStyle: 'italic',
                                textAlign: 'center'
                              }}>
                                {optionalModuleSearch ? `No modules found matching "${optionalModuleSearch}"` : 'No modules available'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {newTrack.optionalModuleIds.length > 0 && (
                        <div className="form-group" style={{ marginTop: '1rem' }}>
                          <label>Minimum Required Optional Modules*</label>
                          <input
                            type="number"
                            min="1"
                            max={newTrack.optionalModuleIds.length}
                            value={newTrack.optionalModulesMinRequired || ''}
                            onChange={(e) => handleInputChange('optionalModulesMinRequired', e.target.value ? parseInt(e.target.value) : null)}
                            className="form-input"
                            placeholder={`Enter number (max: ${newTrack.optionalModuleIds.length})`}
                          />
                          <small style={{ color: 'var(--color-text-secondary)' }}>
                            Students must select exactly this many optional modules from the {newTrack.optionalModuleIds.length} available
                          </small>
                        </div>
                      )}
                    </div>

                    <div className="modal-actions">
                      <button className="btn-secondary" onClick={handleSaveDraft}>
                        {editingTrack ? 'Update Draft' : 'Save Draft'}
                      </button>
                      <button className="btn-primary" onClick={handlePublish}>
                        {editingTrack ? 'Publish Changes' : 'Publish'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {modalTab === 'notes' && editingTrack && (
                      <div style={{ padding: '1.5rem' }}>
                        <NotesSection entityType="track" entityId={editingTrack.id.toString()} entityName={editingTrack.name} tabName="Tracks" />
                      </div>
                    )}
                    {modalTab === 'activity' && editingTrack && (
                      <ActivityLogSection
                        entityType="track"
                        entityId={editingTrack.id.toString()}
                        getActivityLogs={tracksAPI.getActivityLogs}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirm.isOpen && (
          <div className="modal-overlay" onClick={handleCancelDelete}>
            <div className="modal-content" role="alertdialog" aria-modal="true" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2>Confirm Deletion</h2>
                <button className="modal-close" onClick={handleCancelDelete}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-divider"></div>

              <div className="modal-section">
                <p style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                  Are you sure you want to delete the track <strong>"{deleteConfirm.track?.name}"</strong>?
                  This action cannot be undone.
                </p>
              </div>

              <div className="modal-actions" style={{ justifyContent: 'center' }}>
                <button className="btn-secondary" onClick={handleCancelDelete}>
                  Cancel
                </button>
                <button className="btn-danger" onClick={handleConfirmDelete}>
                  Delete Track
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
      <QuickNoteButton tabName="Tracks" />
    </>
  );
};

export default TracksTab;