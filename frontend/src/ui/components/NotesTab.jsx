import React, { useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import { Search, FileText, User, BookOpen, Folder, Star, X } from 'lucide-react';
import { notesAPI } from '../../services/api';
import { useQuery } from '@tanstack/react-query';
import NotesSection from './NotesSection';
import { NotesTabSkeleton } from './Skeleton';
import { useAcademicYear } from '../../context/AcademicYearContext';

const NotesTab = () => {
  const { years, currentYearId } = useAcademicYear();
  const [search, setSearch] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('all'); // 'all', 'student', 'module', 'track', 'general'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('');
  const [importantFilter, setImportantFilter] = useState('all'); // 'all', 'true', 'false'
  const [yearFilter, setYearFilter] = useState(currentYearId || 'all');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage] = useState(50);

  // Sync yearFilter to currentYearId once context finishes loading
  useEffect(() => {
    if (currentYearId && yearFilter === 'all') {
      setYearFilter(currentYearId);
    }
  }, [currentYearId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch notes with filters
  const { data: notesData, isLoading, error } = useQuery({
    queryKey: ['notes', 'all', search, entityTypeFilter, categoryFilter, tagFilter, importantFilter, yearFilter, sortBy, sortOrder, currentPage, perPage],
    queryFn: () => notesAPI.getAll({
      search,
      entity_type: entityTypeFilter !== 'all' ? entityTypeFilter : undefined,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      tag: tagFilter || undefined,
      important: importantFilter !== 'all' ? importantFilter : undefined,
      year_id: yearFilter !== 'all' ? yearFilter : undefined,
      sort_by: sortBy,
      sort_order: sortOrder,
      page: currentPage,
      per_page: perPage,
    }),
    retry: 1,
  });

  // Fetch available categories and tags
  const { data: categoriesData } = useQuery({
    queryKey: ['notes', 'categories'],
    queryFn: () => notesAPI.getCategories(),
  });

  const { data: tagsData } = useQuery({
    queryKey: ['notes', 'tags'],
    queryFn: () => notesAPI.getTags(),
  });

  const notes = notesData?.data || [];
  const meta = notesData?.meta || { total: 0, current_page: 1, last_page: 1 };

  const categories = categoriesData?.data || [];
  const tags = tagsData?.data || [];

  const getEntityIcon = (entityType) => {
    switch (entityType) {
      case 'student':
        return <User size={14} />;
      case 'module':
        return <BookOpen size={14} />;
      case 'track':
        return <Folder size={14} />;
      case 'general':
        return <FileText size={14} />;
      default:
        return <FileText size={14} />;
    }
  };

  const getEntityLabel = (entityType) => {
    switch (entityType) {
      case 'student':
        return 'Student';
      case 'module':
        return 'Module';
      case 'track':
        return 'Track';
      case 'general':
        return 'Common to All';
      default:
        return entityType;
    }
  };

  const getEntityName = (note) => {
    if (note.notable_type === 'general') {
      return 'Common to All';
    }

    const entity = note.notable;
    if (!entity) {
      return note.notable_id ? `ID: ${note.notable_id}` : 'N/A';
    }

    switch (note.notable_type) {
      case 'student':
        // Users are stored on the User model
        return `${entity.first_name ?? ''} ${entity.last_name ?? ''}`.trim() || (entity.email ?? `ID: ${note.notable_id}`);
      case 'module':
        return entity.module_name || entity.module_code || `ID: ${note.notable_id}`;
      case 'track':
        return entity.track_name || entity.track_code || `ID: ${note.notable_id}`;
      default:
        return note.notable_id ? `ID: ${note.notable_id}` : 'N/A';
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setCurrentPage(1);
  };

  if (isLoading) {
    return <NotesTabSkeleton />;
  }

  if (error) {
    return (
      <div className="tab-content">
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-danger)' }}>
          Error loading notes: {error.message || 'Unknown error'}
        </div>
      </div>
    );
  }

  return (
    <div className="tab-content">
      <div className="tab-header">
        <h2>Notes ({meta.total})</h2>
      </div>

      {/* Filters */}
      <div className="search-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div className="search-bar" style={{ flex: '1 1 300px' }}>
          <Search className="search-icon" />
          <input
            placeholder="Search notes..."
            className="search-input"
            aria-label="Search notes"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>

        <select
          className="filter-select"
          aria-label="Filter by type"
          value={entityTypeFilter}
          onChange={(e) => {
            setEntityTypeFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Types</option>
          <option value="student">Students</option>
          <option value="module">Modules</option>
          <option value="track">Tracks</option>
          <option value="general">General</option>
        </select>

        <select
          className="filter-select"
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Categories</option>
          {categories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>

        <select
          className="filter-select"
          aria-label="Filter by importance"
          value={importantFilter}
          onChange={(e) => {
            setImportantFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Notes</option>
          <option value="true">Important Only</option>
          <option value="false">Not Important</option>
        </select>

        <select
          className="filter-select"
          aria-label="Filter by academic year"
          value={yearFilter}
          onChange={(e) => {
            setYearFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Years</option>
          {years.map(year => (
            <option key={year.year_id} value={year.year_id}>
              {year.year_label}{year.is_current ? ' (Current)' : ''}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          aria-label="Sort by"
          value={`${sortBy}|${sortOrder}`}
          onChange={(e) => {
            const lastPipe = e.target.value.lastIndexOf('|');
            const field = e.target.value.substring(0, lastPipe);
            const order = e.target.value.substring(lastPipe + 1);
            setSortBy(field);
            setSortOrder(order);
            setCurrentPage(1);
          }}
        >
          <option value="created_at|desc">Newest First</option>
          <option value="created_at|asc">Oldest First</option>
          <option value="is_important|desc">Important First</option>
          <option value="is_important|asc">Not Important First</option>
        </select>
      </div>

      {/* Tag Filter */}
      {tags.length > 0 && (
        <div className="filter-bar" style={{ marginBottom: '1rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginRight: '0.5rem' }}>Filter by tag:</span>
          {tags.slice(0, 10).map(tag => (
            <button
              key={tag}
              onClick={() => {
                setTagFilter(tagFilter === tag ? '' : tag);
                setCurrentPage(1);
              }}
              className={`btn btn-sm ${tagFilter === tag ? 'btn-primary' : 'btn-secondary'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}
            >
              {tag}
              {tagFilter === tag && <X size={12} />}
            </button>
          ))}
        </div>
      )}

      {/* Notes List */}
      {notes.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          No notes found matching your criteria.
        </div>
      ) : (
        <>
          <div className="table-responsive">
            <div className="data-table">
            <table>
              <thead>
                <tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('notable_type')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('notable_type'); } }}>
                    Type {sortBy === 'notable_type' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th>Entity</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('content')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('content'); } }}>
                    Content {sortBy === 'content' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th>Tags</th>
                  <th>Category</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('is_important')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('is_important'); } }}>
                    <Star size={14} /> {sortBy === 'is_important' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th className="hide-mobile" style={{ cursor: 'pointer' }} onClick={() => handleSort('created_at')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('created_at'); } }}>
                    Created {sortBy === 'created_at' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th className="hide-mobile">Author</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((note) => (
                  <tr key={note.note_id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {getEntityIcon(note.notable_type)}
                        <span style={{ fontSize: '0.875rem' }}>{getEntityLabel(note.notable_type)}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.875rem' }}>
                        {getEntityName(note)}
                      </div>
                    </td>
                    <td>
                      <div
                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize((note.content || '').substring(0, 100) + ((note.content || '').length > 100 ? '...' : '')) }}
                        style={{ fontSize: '0.875rem', maxWidth: '300px', overflow: 'hidden' }}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                        {note.tags && note.tags.slice(0, 2).map(tag => (
                          <span
                            key={tag}
                            style={{
                              padding: '0.125rem 0.5rem',
                              background: 'var(--color-info)',
                              color: 'var(--color-text-primary)',
                              borderRadius: '4px',
                              fontSize: '0.75rem'
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                        {note.tags && note.tags.length > 2 && (
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>+{note.tags.length - 2}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                        {note.category || '-'}
                      </div>
                    </td>
                    <td>
                      {note.is_important && (
                        <Star size={14} style={{ color: 'var(--color-warning)', fill: 'var(--color-warning)' }} />
                      )}
                    </td>
                    <td className="hide-mobile">
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {new Date(note.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="hide-mobile">
                      <div style={{ fontSize: '0.875rem' }}>
                        {note.creator ? `${note.creator.first_name} ${note.creator.last_name}` : '-'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>

          {/* Pagination */}
          {meta.last_page > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                Showing {((meta.current_page - 1) * meta.per_page) + 1} to {Math.min(meta.current_page * meta.per_page, meta.total)} of {meta.total} notes
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={meta.current_page === 1}
                >
                  Previous
                </button>
                <span style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
                  Page {meta.current_page} of {meta.last_page}
                </span>
                <button
                  className="btn btn-secondary"
                  onClick={() => setCurrentPage(prev => Math.min(meta.last_page, prev + 1))}
                  disabled={meta.current_page === meta.last_page}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* General Notes Section */}
      <div style={{ marginTop: '2rem', padding: '1.5rem', background: 'var(--color-bg-secondary)', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
        <h3 style={{ marginBottom: '1rem', fontSize: '1.125rem', fontWeight: 600 }}>Create General Note</h3>
        <NotesSection entityType="general" entityId={null} yearId={yearFilter !== 'all' ? yearFilter : undefined} />
      </div>
    </div>
  );
};

export default NotesTab;

