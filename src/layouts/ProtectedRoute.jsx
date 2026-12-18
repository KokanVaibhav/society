// src/layouts/ProtectedRoute.jsx
import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Home } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePermission } from '../hooks/usePermission';

export default function ProtectedRoute({ module, children }) {
  const { activeRole, loading } = useAuth();
  const { isMarathi } = useLanguage();
  const { canView } = usePermission(activeRole);

  if (loading) {
    return (
      <div className="p-6 text-center text-sm text-slate-500">
        {isMarathi ? 'परवानगी तपासली जात आहे...' : 'Checking permissions...'}
      </div>
    );
  }

  if (module && !canView(module)) {
    return (
      <div className="p-6 max-w-md mx-auto mt-8 rounded-3xl bg-white border border-rose-100 shadow-sm text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-800 mb-1">
            {isMarathi ? 'प्रवेश मर्यादित आहे' : 'Access Restricted'}
          </h2>
          <p className="text-xs text-slate-500">
            {isMarathi
              ? 'हा विभाग पाहण्याची परवानगी तुमच्या भूमिकेला (Role) नाही.'
              : 'Your current role does not have permission to view this module.'}
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition"
        >
          <Home className="w-3.5 h-3.5" />
          <span>{isMarathi ? 'मुख्य पानावर जा' : 'Go to Home'}</span>
        </Link>
      </div>
    );
  }

  return children;
}
