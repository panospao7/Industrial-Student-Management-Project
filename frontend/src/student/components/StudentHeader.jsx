import React from 'react';
import { LogOut } from 'lucide-react';

export default function StudentHeader({ name = '', id = '', email = '', department = '' }) {
  const handleLogout = async () => {
    try {
      const token = localStorage.getItem('auth_token');
      await fetch(`${process.env.REACT_APP_API_BASE_URL || ''}/api/auth/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
    } catch (e) {
      console.error('Logout API error:', e);
    } finally {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user_role');
      localStorage.removeItem('user_name');
      localStorage.removeItem('user_email');
      window.location.href = '/login';
    }
  };

  return (
    <div className="student-header-card">
      <div className="header-avatar">🎓</div>
      <div className="header-info">
        <h1>{name}</h1>
        <div className="header-details">
          <span>{id}</span> • <span>{email}</span>
        </div>
      </div>
      <div className="header-meta hide-mobile">
        <div className="header-dept">{department}</div>
        <div className="header-stage">Stage 3</div>
      </div>
      <button onClick={handleLogout} className="btn btn-danger btn-sm student-logout-btn">
        <LogOut size={16} />
        <span>Logout</span>
      </button>
    </div>
  );
}
