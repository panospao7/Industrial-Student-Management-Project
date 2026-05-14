import React, { useState } from 'react';
import { FileText, X, Star, Tag } from 'lucide-react';
import { notesAPI } from '../../services/api';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { useAcademicYear } from '../../context/AcademicYearContext';

/**
 * Floating note button that appears in tabs to quickly create notes
 * @param {string} tabName - Name of the tab (e.g., "Overview", "Students", etc.)
 */
const QuickNoteButton = ({ tabName }) => {
  const [showModal, setShowModal] = useState(false);
  const [noteContent, setNoteContent] = useState('');
  const [isImportant, setIsImportant] = useState(false);
  const [tags, setTags] = useState([tabName]); // Pre-fill with tab name
  const [category, setCategory] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [availableTags, setAvailableTags] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const contentEditableRef = React.useRef(null);
  const queryClient = useQueryClient();
  const { currentYearId } = useAcademicYear();

  // Fetch available tags and categories
  const { data: tagsData } = useQuery({
    queryKey: ['notes', 'tags'],
    queryFn: () => notesAPI.getTags(),
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['notes', 'categories'],
    queryFn: () => notesAPI.getCategories(),
  });

  React.useEffect(() => {
    if (tagsData?.data) setAvailableTags(tagsData.data);
    if (categoriesData?.data) setAvailableCategories(categoriesData.data);
  }, [tagsData, categoriesData]);

  // Create note mutation
  const createMutation = useMutation({
    mutationFn: (data) => notesAPI.create({
      entity_type: 'general',
      entity_id: null,
      content: data.content,
      is_important: data.is_important,
      tags: data.tags,
      category: data.category,
      year_id: currentYearId || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes', 'general'] });
      queryClient.invalidateQueries({ queryKey: ['notes', 'tags'] });
      queryClient.invalidateQueries({ queryKey: ['notes', 'categories'] });
      setNoteContent('');
      setIsImportant(false);
      setTags([tabName]); // Reset to tab name
      setCategory('');
      setShowModal(false);
      if (contentEditableRef.current) {
        contentEditableRef.current.innerHTML = '';
      }
    },
  });

  const handleCreateNote = () => {
    const content = contentEditableRef.current?.innerText || noteContent;
    if (!content.trim()) return;
    
    createMutation.mutate({
      content: contentEditableRef.current?.innerHTML || noteContent,
      is_important: isImportant,
      tags: tags,
      category: category || null,
    });
  };

  const handleAddTag = (e) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      const tag = tagInput.trim();
      if (!tags.includes(tag)) {
        setTags([...tags, tag]);
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  const formatText = (command, value = null) => {
    document.execCommand(command, false, value);
    if (contentEditableRef.current) {
      contentEditableRef.current.focus();
    }
  };

  return (
    <>
      {/* Floating Note Button */}
      <button
        className="quick-note-fab"
        onClick={() => setShowModal(true)}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.1)';
          e.currentTarget.style.boxShadow = 'var(--shadow-lg)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = 'var(--shadow-md)';
        }}
        title={`Add note for ${tabName}`}
        aria-label="Add quick note"
      >
        <FileText size={24} />
      </button>

      {/* Note Modal */}
      {showModal && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowModal(false);
            }
          }}
        >
          <div
            className="modal-content"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '600px',
              maxHeight: '90vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div className="modal-header">
              <h2>Add Note - {tabName}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <div className="modal-divider"></div>

            <div style={{ overflowY: 'auto', flex: 1, padding: '1.5rem' }}>
              {/* Rich Text Editor */}
              <div className="form-group">
                <label>Note Content*</label>
                <div
                  ref={contentEditableRef}
                  contentEditable
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Note content"
                  onInput={(e) => setNoteContent(e.target.innerHTML)}
                  style={{
                    minHeight: '150px',
                    padding: '0.75rem',
                    border: '1px solid var(--color-border-light)',
                    borderRadius: '6px',
                    background: 'var(--color-bg-primary)',
                    outline: 'none',
                    fontSize: '0.875rem',
                    lineHeight: '1.5',
                  }}
                  data-placeholder="Enter your note here..."
                />
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => formatText('bold')}
                    style={{
                      padding: '0.25rem 0.5rem',
                      border: '1px solid var(--color-border-light)',
                      borderRadius: '4px',
                      background: 'var(--color-bg-primary)',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                    }}
                    title="Bold"
                  >
                    <strong>B</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => formatText('italic')}
                    style={{
                      padding: '0.25rem 0.5rem',
                      border: '1px solid var(--color-border-light)',
                      borderRadius: '4px',
                      background: 'var(--color-bg-primary)',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                    }}
                    title="Italic"
                  >
                    <em>I</em>
                  </button>
                  <button
                    type="button"
                    onClick={() => formatText('insertUnorderedList')}
                    style={{
                      padding: '0.25rem 0.5rem',
                      border: '1px solid var(--color-border-light)',
                      borderRadius: '4px',
                      background: 'var(--color-bg-primary)',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                    }}
                    title="Bullet List"
                  >
                    •
                  </button>
                </div>
              </div>

              {/* Tags */}
              <div className="form-group">
                <label>Tags</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.25rem 0.5rem',
                        background: 'var(--color-info-light)',
                        color: 'var(--color-info-dark)',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                      }}
                    >
                      <Tag size={12} />
                      {tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 0,
                          marginLeft: '0.25rem',
                          display: 'flex',
                          alignItems: 'center',
                        }}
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
                  placeholder="Add tag and press Enter"
                  className="form-input"
                  style={{ fontSize: '0.875rem' }}
                />
                {availableTags.length > 0 && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                    Suggestions: {availableTags.slice(0, 5).map(tag => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          if (!tags.includes(tag)) {
                            setTags([...tags, tag]);
                          }
                        }}
                        style={{
                          margin: '0 0.25rem',
                          padding: '0.125rem 0.25rem',
                          background: 'var(--color-bg-tertiary)',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                        }}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Category */}
              <div className="form-group">
                <label>Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Enter category"
                  className="form-input"
                  list="categories-list"
                  style={{ fontSize: '0.875rem' }}
                />
                {availableCategories.length > 0 && (
                  <datalist id="categories-list">
                    {availableCategories.map(cat => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                )}
              </div>

              {/* Important Flag */}
              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={isImportant}
                    onChange={(e) => setIsImportant(e.target.checked)}
                    style={{ width: '1rem', height: '1rem' }}
                  />
                  <Star size={16} style={{ color: isImportant ? 'var(--color-warning)' : 'var(--color-text-muted)' }} />
                  Mark as important
                </label>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={handleCreateNote}
                disabled={createMutation.isPending || !noteContent.trim()}
              >
                {createMutation.isPending ? 'Creating...' : 'Create Note'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default QuickNoteButton;

