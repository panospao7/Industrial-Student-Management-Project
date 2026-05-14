import React, { useState, useRef, useEffect } from 'react';
import DOMPurify from 'dompurify';
import { Plus, Edit2, Trash2, Star, X, Tag, Folder } from 'lucide-react';
import { notesAPI } from '../../services/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAcademicYear } from '../../context/AcademicYearContext';

/**
 * Generic NotesSection component that works for any entity type (student, module, track, general)
 * @param {string} entityType - 'student', 'module', 'track', or 'general'
 * @param {string|null} entityId - ID of the entity (null for general notes)
 * @param {string|null} entityName - Name of the entity (for auto-tagging)
 * @param {string|null} tabName - Name of the tab (for auto-tagging with tab name)
 * @param {number|undefined} yearId - Academic year ID to filter notes (optional, used for general notes)
 */
const NotesSection = ({ entityType, entityId = null, entityName = null, tabName = null, yearId = undefined }) => {
  const [editingNote, setEditingNote] = useState(null);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [newNoteImportant, setNewNoteImportant] = useState(false);
  const [newNoteTags, setNewNoteTags] = useState([]);
  const [newNoteCategory, setNewNoteCategory] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [showNewNoteForm, setShowNewNoteForm] = useState(false);
  const [availableTags, setAvailableTags] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const contentEditableRef = useRef(null);
  const editContentEditableRef = useRef(null);
  const queryClient = useQueryClient();
  const { currentYearId } = useAcademicYear();

  // Fetch notes for this entity
  const queryKey = entityId
    ? ['notes', entityType, entityId]
    : ['notes', 'general', yearId];

  const { data: notesData, isLoading, error: notesError } = useQuery({
    queryKey,
    queryFn: () => entityId
      ? notesAPI.getEntityNotes(entityType, entityId)
      : notesAPI.getAll({ entity_type: 'general', year_id: yearId }),
    retry: 1,
  });

  // Fetch available tags and categories
  const { data: tagsData } = useQuery({
    queryKey: ['notes', 'tags'],
    queryFn: () => notesAPI.getTags(),
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['notes', 'categories'],
    queryFn: () => notesAPI.getCategories(),
  });

  useEffect(() => {
    if (tagsData?.data) setAvailableTags(tagsData.data);
    if (categoriesData?.data) setAvailableCategories(categoriesData.data);
  }, [tagsData, categoriesData]);

  const notes = notesData?.data || [];

  // Create note mutation
  const createMutation = useMutation({
    mutationFn: (data) => notesAPI.create({
      entity_type: entityType,
      entity_id: entityId,
      content: data.content,
      is_important: data.is_important,
      tags: data.tags,
      category: data.category,
      year_id: currentYearId || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ['notes', 'tags'] });
      queryClient.invalidateQueries({ queryKey: ['notes', 'categories'] });

      if (entityType === 'student') {
        queryClient.invalidateQueries({ queryKey: ['student'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      }

      setNewNoteContent('');
      setNewNoteImportant(false);
      // Reset tags, but keep tab name and entity name for next note
      const tagsToKeep = [];
      if (tabName) tagsToKeep.push(tabName);
      if (entityType !== 'general' && entityName) tagsToKeep.push(entityName);
      setNewNoteTags(tagsToKeep);
      setNewNoteCategory('');
      setShowNewNoteForm(false);
      if (contentEditableRef.current) {
        contentEditableRef.current.innerHTML = '';
      }
    },
  });

  // Update note mutation
  const updateMutation = useMutation({
    mutationFn: ({ noteId, data }) => notesAPI.update(noteId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ['notes', 'tags'] });
      queryClient.invalidateQueries({ queryKey: ['notes', 'categories'] });

      if (entityType === 'student') {
        queryClient.invalidateQueries({ queryKey: ['student'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      }

      setEditingNote(null);
    },
  });

  // Delete note mutation
  const deleteMutation = useMutation({
    mutationFn: (noteId) => notesAPI.delete(noteId),
    onSuccess: () => {
      queryClient.invalidateQueries(queryKey);

      if (entityType === 'student') {
        queryClient.invalidateQueries({ queryKey: ['student'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      }
    },
    onError: (error) => {
      alert(`Failed to delete note: ${error.message || 'Only the creator can delete this note'}`);
    },
  });

  const handleCreateNote = () => {
    const content = contentEditableRef.current?.innerText || newNoteContent;
    if (!content.trim()) return;

    createMutation.mutate({
      content: contentEditableRef.current?.innerHTML || newNoteContent,
      is_important: newNoteImportant,
      tags: newNoteTags,
      category: newNoteCategory || null,
    });
  };

  const handleUpdateNote = (noteId) => {
    if (!editingNote || !editingNote.content.trim()) return;
    updateMutation.mutate({
      noteId,
      data: {
        content: editingNote.content,
        is_important: editingNote.is_important,
        tags: editingNote.tags || [],
        category: editingNote.category || null,
      },
    });
  };

  const handleDeleteNote = (noteId) => {
    if (window.confirm('Are you sure you want to delete this note?')) {
      deleteMutation.mutate(noteId);
    }
  };

  const handleAddTag = (e) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      const tag = tagInput.trim();
      if (!newNoteTags.includes(tag)) {
        setNewNoteTags([...newNoteTags, tag]);
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove) => {
    setNewNoteTags(newNoteTags.filter(tag => tag !== tagToRemove));
  };


  const startEditing = (note) => {
    setEditingNote({
      note_id: note.note_id,
      content: note.content,
      is_important: note.is_important,
      tags: note.tags || [],
      category: note.category || '',
    });
  };

  // Rich text formatting helpers
  const formatText = (command, value = null) => {
    document.execCommand(command, false, value);
    if (contentEditableRef.current) {
      contentEditableRef.current.focus();
    }
  };

  if (isLoading) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading notes...</div>;
  }

  if (notesError) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-danger-dark)' }}>
        Error loading notes: {notesError.message || 'Unknown error'}
      </div>
    );
  }

  return (
    <div style={{ padding: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Notes</h4>
        {!showNewNoteForm && (
          <button
            className="btn btn-primary"
            onClick={() => {
              setShowNewNoteForm(true);
              // Auto-add tags: tab name + entity name (if applicable)
              const tagsToAdd = [];
              if (tabName && !tagsToAdd.includes(tabName)) {
                tagsToAdd.push(tabName);
              }
              if (entityType !== 'general' && entityName && !tagsToAdd.includes(entityName)) {
                tagsToAdd.push(entityName);
              }
              if (tagsToAdd.length > 0) {
                setNewNoteTags(tagsToAdd);
              }
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', padding: '0.5rem 1rem' }}
          >
            <Plus size={16} />
            Add Note
          </button>
        )}
      </div>

      {/* New Note Form */}
      {showNewNoteForm && (
        <div style={{
          marginBottom: '1.5rem',
          padding: '1rem',
          background: 'var(--color-bg-secondary)',
          borderRadius: '8px',
          border: '1px solid var(--color-border)',
          width: '100%',
          boxSizing: 'border-box'
        }}>
          <div style={{ marginBottom: '0.75rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}>
              Content
            </label>
            {/* Rich text editor toolbar */}
            <div style={{
              display: 'flex',
              gap: '0.25rem',
              marginBottom: '0.5rem',
              padding: '0.5rem',
              background: 'var(--color-bg-primary)',
              border: '1px solid var(--color-border)',
              borderRadius: '4px 4px 0 0',
              width: '100%',
              boxSizing: 'border-box'
            }}>
              <button
                type="button"
                onClick={() => formatText('bold')}
                style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                title="Bold"
              >
                <strong>B</strong>
              </button>
              <button
                type="button"
                onClick={() => formatText('italic')}
                style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                title="Italic"
              >
                <em>I</em>
              </button>
              <button
                type="button"
                onClick={() => formatText('insertUnorderedList')}
                style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                title="Bullet List"
              >
                •
              </button>
              <button
                type="button"
                onClick={() => formatText('insertOrderedList')}
                style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                title="Numbered List"
              >
                1.
              </button>
            </div>
            <div
              ref={contentEditableRef}
              contentEditable
              role="textbox"
              aria-multiline="true"
              aria-label="Note content"
              onInput={(e) => setNewNoteContent(e.target.innerText)}
              style={{
                minHeight: '100px',
                padding: '0.75rem',
                border: '1px solid var(--color-border)',
                borderRadius: '0 0 4px 4px',
                background: 'var(--color-bg-primary)',
                outline: 'none',
                fontSize: '0.875rem',
                lineHeight: '1.5',
                width: '100%',
                boxSizing: 'border-box',
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
                maxWidth: '100%'
              }}
              placeholder="Enter note content..."
            />
          </div>

          {/* Tags */}
          <div style={{ marginBottom: '0.75rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}>
              <Tag size={14} style={{ display: 'inline', marginRight: '0.25rem' }} />
              Tags
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              {newNoteTags.map(tag => (
                <span
                  key={tag}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    padding: '0.25rem 0.5rem',
                    background: 'var(--color-info-light)',
                    color: 'var(--color-info-dark)',
                    borderRadius: '4px',
                    fontSize: '0.75rem'
                  }}
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleAddTag}
              placeholder="Add tag (press Enter)"
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid var(--color-border)',
                borderRadius: '4px',
                fontSize: '0.875rem',
                boxSizing: 'border-box'
              }}
            />
            {availableTags.length > 0 && (
              <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                Suggestions: {availableTags.slice(0, 5).map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      if (!newNoteTags.includes(tag)) {
                        setNewNoteTags([...newNoteTags, tag]);
                      }
                    }}
                    style={{
                      margin: '0 0.25rem',
                      padding: '0.125rem 0.5rem',
                      background: 'var(--color-bg-tertiary)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '0.75rem'
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Category */}
          <div style={{ marginBottom: '0.75rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}>
              <Folder size={14} style={{ display: 'inline', marginRight: '0.25rem' }} />
              Category
            </label>
            <input
              type="text"
              value={newNoteCategory}
              onChange={(e) => setNewNoteCategory(e.target.value)}
              list="categories-list"
              placeholder="Enter category"
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid var(--color-border)',
                borderRadius: '4px',
                fontSize: '0.875rem',
                boxSizing: 'border-box'
              }}
            />
            <datalist id="categories-list">
              {availableCategories.map(cat => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          {/* Important checkbox */}
          <div style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              id="new-note-important"
              checked={newNoteImportant}
              onChange={(e) => setNewNoteImportant(e.target.checked)}
            />
            <label htmlFor="new-note-important" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer', fontSize: '0.875rem' }}>
              <Star size={14} style={{ color: newNoteImportant ? 'var(--color-warning)' : 'var(--color-text-muted)' }} />
              Mark as important
            </label>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setShowNewNoteForm(false);
                setNewNoteContent('');
                setNewNoteImportant(false);
                setNewNoteTags([]);
                setNewNoteCategory('');
                if (contentEditableRef.current) {
                  contentEditableRef.current.innerHTML = '';
                }
              }}
              disabled={createMutation.isPending}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleCreateNote}
              disabled={createMutation.isPending || !newNoteContent.trim()}
            >
              {createMutation.isPending ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </div>
      )}

      {/* Notes List */}
      {notes.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          No notes yet. Click "Add Note" to create one.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {notes.map((note) => (
            <div
              key={note.note_id}
              style={{
                padding: '1rem',
                background: note.is_important ? 'var(--color-warning-bg)' : 'var(--color-bg-primary)',
                border: `1px solid ${note.is_important ? 'var(--color-warning)' : 'var(--color-border)'}`,
                borderRadius: '8px',
                position: 'relative',
                overflow: 'visible',
                boxSizing: 'border-box',
                width: '100%'
              }}
            >
              {editingNote && editingNote.note_id === note.note_id ? (
                // Edit mode
                <div style={{ width: '100%', boxSizing: 'border-box' }}>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}>
                      Content
                    </label>
                    {/* Rich text editor toolbar */}
                    <div style={{
                      display: 'flex',
                      gap: '0.25rem',
                      marginBottom: '0.5rem',
                      padding: '0.5rem',
                      background: 'var(--color-bg-primary)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '4px 4px 0 0',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (editContentEditableRef.current) {
                            editContentEditableRef.current.focus();
                            document.execCommand('bold', false, null);
                          }
                        }}
                        style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                        title="Bold"
                      >
                        <strong>B</strong>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editContentEditableRef.current) {
                            editContentEditableRef.current.focus();
                            document.execCommand('italic', false, null);
                          }
                        }}
                        style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                        title="Italic"
                      >
                        <em>I</em>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editContentEditableRef.current) {
                            editContentEditableRef.current.focus();
                            document.execCommand('insertUnorderedList', false, null);
                          }
                        }}
                        style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                        title="Bullet List"
                      >
                        •
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editContentEditableRef.current) {
                            editContentEditableRef.current.focus();
                            document.execCommand('insertOrderedList', false, null);
                          }
                        }}
                        style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--color-border-light)', borderRadius: '4px', background: 'var(--color-bg-primary)', cursor: 'pointer' }}
                        title="Numbered List"
                      >
                        1.
                      </button>
                    </div>
                    <div
                      contentEditable
                      ref={editContentEditableRef}
                      role="textbox"
                      aria-multiline="true"
                      aria-label="Edit note content"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(editingNote.content) }}
                      onInput={(e) => setEditingNote({ ...editingNote, content: e.target.innerHTML })}
                      style={{
                        minHeight: '100px',
                        padding: '0.75rem',
                        border: '1px solid var(--color-border)',
                        borderTop: 'none',
                        borderRadius: '0 0 4px 4px',
                        background: 'var(--color-bg-primary)',
                        outline: 'none',
                        fontSize: '0.875rem',
                        lineHeight: '1.5',
                        color: 'var(--color-text-darker)',
                        width: '100%',
                        boxSizing: 'border-box',
                        wordWrap: 'break-word',
                        overflowWrap: 'break-word',
                        maxWidth: '100%'
                      }}
                    />
                  </div>

                  {/* Edit tags */}
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}>
                      <Tag size={14} style={{ display: 'inline', marginRight: '0.25rem' }} />
                      Tags
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      {editingNote.tags.map(tag => (
                        <span
                          key={tag}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.25rem 0.5rem',
                            background: 'var(--color-info-light)',
                            color: 'var(--color-info-dark)',
                            borderRadius: '4px',
                            fontSize: '0.75rem'
                          }}
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => setEditingNote({ ...editingNote, tags: editingNote.tags.filter(t => t !== tag) })}
                            aria-label={`Remove tag ${tag}`}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: 0
                            }}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                    <input
                      type="text"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target.value.trim()) {
                          e.preventDefault();
                          const newTag = e.target.value.trim();
                          if (!editingNote.tags.includes(newTag)) {
                            setEditingNote({ ...editingNote, tags: [...editingNote.tags, newTag] });
                          }
                          e.target.value = '';
                        }
                      }}
                      placeholder="Add tag (press Enter)"
                      style={{
                        width: '100%',
                        padding: '0.5rem',
                        border: '1px solid var(--color-border)',
                        borderRadius: '4px',
                        fontSize: '0.875rem',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  {/* Edit category */}
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}>
                      <Folder size={14} style={{ display: 'inline', marginRight: '0.25rem' }} />
                      Category
                    </label>
                    <input
                      type="text"
                      value={editingNote.category}
                      onChange={(e) => setEditingNote({ ...editingNote, category: e.target.value })}
                      placeholder="Enter category"
                      style={{
                        width: '100%',
                        padding: '0.5rem',
                        border: '1px solid var(--color-border)',
                        borderRadius: '4px',
                        fontSize: '0.875rem',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    marginBottom: '0.75rem'
                  }}>
                    <input
                      type="checkbox"
                      id={`edit-important-${note.note_id}`}
                      checked={editingNote.is_important}
                      onChange={(e) => setEditingNote({ ...editingNote, is_important: e.target.checked })}
                      style={{ cursor: 'pointer' }}
                    />
                    <label
                      htmlFor={`edit-important-${note.note_id}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        cursor: 'pointer',
                        fontSize: '0.875rem'
                      }}
                    >
                      <Star size={14} style={{ color: editingNote.is_important ? 'var(--color-warning)' : 'var(--color-text-muted)' }} />
                      Mark as important
                    </label>
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setEditingNote(null)}
                      disabled={updateMutation.isPending}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => handleUpdateNote(note.note_id)}
                      disabled={updateMutation.isPending}
                    >
                      {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              ) : (
                // View mode
                <>
                  <div
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(note.content) }}
                    style={{
                      marginBottom: '0.75rem',
                      fontSize: '0.875rem',
                      lineHeight: '1.6',
                      color: 'var(--color-text-darker)'
                    }}
                  />

                  {/* Tags */}
                  {note.tags && note.tags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      {note.tags.map(tag => (
                        <span
                          key={tag}
                          style={{
                            padding: '0.25rem 0.5rem',
                            background: 'var(--color-info-light)',
                            color: 'var(--color-info-dark)',
                            borderRadius: '4px',
                            fontSize: '0.75rem'
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Category */}
                  {note.category && (
                    <div style={{ marginBottom: '0.5rem', fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                      <Folder size={12} style={{ display: 'inline', marginRight: '0.25rem' }} />
                      {note.category}
                    </div>
                  )}

                  {/* Footer */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--color-border)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {note.creator && (
                        <span>
                          {note.creator.first_name} {note.creator.last_name}
                        </span>
                      )}
                      <span style={{ margin: '0 0.5rem' }}>•</span>
                      <span>{new Date(note.created_at).toLocaleString()}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => startEditing(note)}
                        aria-label="Edit note"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleDeleteNote(note.note_id)}
                        aria-label="Delete note"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NotesSection;

