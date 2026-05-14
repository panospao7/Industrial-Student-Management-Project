import { useState, useEffect, useCallback } from 'react';
import { GraduationCap, LogOut, Menu, X, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MENU_GROUPS } from './TabNavigation';

const Header = ({ viewMode = 'admin', onSwitchView, activeTab, onTabChange, children }) => {
  const isStudentView = viewMode === 'student';
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedSection, setExpandedSection] = useState(null);

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
    setExpandedSection(null);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 769px)');
    const handleChange = () => { if (mq.matches) closeMobileMenu(); };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [closeMobileMenu]);


  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [mobileMenuOpen]);


  useEffect(() => {
    if (mobileMenuOpen) {
      const group = MENU_GROUPS.find(g => g.items.some(i => i.name === activeTab));
      if (group) setExpandedSection(group.label);
    }
  }, [mobileMenuOpen, activeTab]);

  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    user = {};
  }
  const userEmail = user.email || 'Not logged in';

  const handleLogout = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || '';

      await fetch(`${apiBaseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
        },
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
      navigate('/login');
    }
  };

  const handleMobileTabChange = (name) => {
    onTabChange?.(name);
    closeMobileMenu();
  };

  const toggleSection = (label) => {
    setExpandedSection(prev => prev === label ? null : label);
  };

  return (
    <header className='header'>
      <div className='header-container'>
        <div className='header-left'>
          <div className='header-icon'>
            <GraduationCap />
          </div>
          <div>
            <h1 className='header-title'>
              {isStudentView ? 'Student Selection' : 'Admin Dashboard'}
            </h1>
            <p className='header-subtitle hide-mobile'>
              {isStudentView
                ? 'Configure your final-year preferences'
                : 'Head of Computer Science Department'}
            </p>
            <p className='header-subtitle hide-mobile'>{userEmail}</p>
          </div>
        </div>


        {!isStudentView && (
          <div className='header-nav-slot hide-mobile'>
            {children}
          </div>
        )}


        <div className='header-actions hide-mobile'>
          <button className='switch-view-button' onClick={onSwitchView}>
            {isStudentView ? 'Back to Admin' : 'Open Student Panel'}
          </button>
          <button
            onClick={handleLogout}
            className='switch-view-button logout-button'
            title="Sign out"
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>


        <button
          className='mobile-menu-toggle'
          onClick={() => setMobileMenuOpen(prev => !prev)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>


      {mobileMenuOpen && (
        <div className='mobile-menu open'>
          {!isStudentView && MENU_GROUPS.map((group) => {
            const isSingleItem = group.items.length === 1;
            const isExpanded = expandedSection === group.label;


            if (isSingleItem) {
              const item = group.items[0];
              const Icon = item.icon;
              return (
                <button
                  key={group.label}
                  className={`mobile-menu-item${activeTab === item.name ? ' mobile-menu-item--active' : ''}`}
                  onClick={() => handleMobileTabChange(item.name)}
                >
                  <Icon size={18} />
                  {group.label}
                </button>
              );
            }


            return (
              <div key={group.label} className='mobile-accordion'>
                <button
                  className={`mobile-accordion-trigger${isExpanded ? ' expanded' : ''}`}
                  onClick={() => toggleSection(group.label)}
                  aria-expanded={isExpanded}
                >
                  <span>{group.label}</span>
                  <ChevronDown size={16} className={`menu-chevron${isExpanded ? ' open' : ''}`} />
                </button>
                {isExpanded && (
                  <div className='mobile-accordion-panel'>
                    {group.items.map(({ name, icon: Icon }) => (
                      <button
                        key={name}
                        className={`mobile-menu-item mobile-accordion-item${activeTab === name ? ' mobile-menu-item--active' : ''}`}
                        onClick={() => handleMobileTabChange(name)}
                      >
                        <Icon size={16} />
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {!isStudentView && <div className='mobile-menu-divider' />}

          <button className='mobile-menu-item' onClick={() => { onSwitchView?.(); closeMobileMenu(); }}>
            <GraduationCap size={18} />
            {isStudentView ? 'Back to Admin' : 'Open Student Panel'}
          </button>
          <button className='mobile-menu-item mobile-menu-item--danger' onClick={handleLogout}>
            <LogOut size={18} />
            Logout
          </button>
        </div>
      )}
    </header>
  );
};

export default Header;
