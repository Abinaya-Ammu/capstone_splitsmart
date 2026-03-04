import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { notificationAPI } from '../services/api';

// 6 most important pages for mobile
const NAV = [
  { to: '/dashboard',   icon: '⊞', label: 'Home'    },
  { to: '/groups',      icon: '◈', label: 'Groups'   },
  { to: '/settlements', icon: '⇄', label: 'Settle'   },
  { to: '/charts',      icon: '◉', label: 'Charts'   },
  { to: '/search',      icon: '⌕', label: 'Search'   },
  { to: '/ai',          icon: '✦', label: 'AI'       },
];

export default function MobileNav() {
  const [unread, setUnread] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    fetch(); const iv = setInterval(fetch, 30000); return () => clearInterval(iv);
  }, []);

  const fetch = async () => setUnread(Number(await notificationAPI.getUnreadCount()) || 0);

  return (
    <nav className="mobile-nav">
      <div className="mobile-nav-inner">
        {NAV.map(item => (
          <NavLink key={item.to} to={item.to}
            className={({ isActive }) => `mobile-nav-item${isActive ? ' active' : ''}`}>
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
        {/* Profile + notification badge */}
        <button className="mobile-nav-item" onClick={() => navigate('/profile')}
          style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', fontFamily:'var(--font-body)', fontSize:10, fontWeight:600 }}>
          {unread > 0 && <span className="mobile-nav-badge">{unread > 9 ? '9+' : unread}</span>}
          <span className="nav-icon">👤</span>
          <span>Me</span>
        </button>
      </div>
    </nav>
  );
}
