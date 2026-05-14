import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  LayoutDashboard, Users, BookOpen, Layers,
  Columns, Calendar, FileSliders,
  BarChart3, TrendingUp, Activity,
  Mail, StickyNote, Settings,
  ChevronDown
} from 'lucide-react';

const MENU_GROUPS = [
  {
    label: 'Dashboard',
    items: [{ name: 'Overview', icon: LayoutDashboard }],
  },
  {
    label: 'Academic',
    items: [
      { name: 'Students', icon: Users },
      { name: 'Modules', icon: BookOpen },
      { name: 'Tracks', icon: Layers },
    ],
  },
  {
    label: 'Planning',
    items: [
      { name: 'Planner', icon: Columns },
      { name: 'Academic Years', icon: Calendar },
      { name: 'Form Config', icon: FileSliders },
    ],
  },
  {
    label: 'Insights',
    items: [
      { name: 'Statistics', icon: BarChart3 },
      { name: 'Analytics', icon: TrendingUp },
      { name: 'Activity', icon: Activity },
    ],
  },
  {
    label: 'Tools',
    items: [
      { name: 'Email', icon: Mail },
      { name: 'Notes', icon: StickyNote },
      { name: 'Settings', icon: Settings },
    ],
  },
];

export { MENU_GROUPS };

const TabNavigation = ({ activeTab, onTabChange }) => {
  const [openMenu, setOpenMenu] = useState(null);
  const barRef = useRef(null);
  const closeTimerRef = useRef(null);


  useEffect(() => {
    const handleClickOutside = (e) => {
      if (barRef.current && !barRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);


  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, []);

  const handleMenuEnter = useCallback((label) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenMenu(label);
  }, []);

  const handleMenuLeave = useCallback(() => {
    closeTimerRef.current = setTimeout(() => {
      setOpenMenu(null);
    }, 150);
  }, []);

  const handleItemClick = useCallback((name) => {
    onTabChange(name);
    setOpenMenu(null);
  }, [onTabChange]);


  const activeGroup = MENU_GROUPS.find(g =>
    g.items.some(item => item.name === activeTab)
  );

  return (
    <nav className='menu-bar' ref={barRef} role='menubar'>
      {MENU_GROUPS.map((group) => {
        const isSingleItem = group.items.length === 1;
        const isGroupActive = activeGroup?.label === group.label;
        const isOpen = openMenu === group.label;


        if (isSingleItem) {
          const item = group.items[0];
          return (
            <button
              key={group.label}
              className={`menu-trigger${isGroupActive ? ' active' : ''}`}
              onClick={() => handleItemClick(item.name)}
              role='menuitem'
            >
              {group.label}
            </button>
          );
        }


        return (
          <div
            key={group.label}
            className='menu-group'
            onMouseEnter={() => handleMenuEnter(group.label)}
            onMouseLeave={handleMenuLeave}
          >
            <button
              className={`menu-trigger${isGroupActive ? ' active' : ''}`}
              onClick={() => setOpenMenu(isOpen ? null : group.label)}
              aria-expanded={isOpen}
              aria-haspopup='true'
              role='menuitem'
            >
              {group.label}
              <ChevronDown size={14} className={`menu-chevron${isOpen ? ' open' : ''}`} />
            </button>

            {isOpen && (
              <div className='menu-dropdown' role='menu'>
                {group.items.map(({ name, icon: Icon }) => (
                  <button
                    key={name}
                    className={`menu-dropdown-item${activeTab === name ? ' active' : ''}`}
                    onClick={() => handleItemClick(name)}
                    role='menuitem'
                  >
                    <Icon size={16} />
                    <span>{name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
};

export default TabNavigation;
