// src/pages/PublicJatraPage.jsx
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock, Sparkles } from 'lucide-react';
import { supabase } from '../config/supabaseClient';
import JatraPublicForm from '../components/jatra/JatraPublicForm';

export default function PublicJatraPage() {
  const [eventConfig, setEventConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadEventConfig = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      // Auto-picks the latest OPEN form (works for 2026, 2027, 2028... with zero code changes)
      const { data: openForm, error: openErr } = await supabase
        .from('event_forms')
        .select('*')
        .eq('is_public_open', true)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (openErr) throw openErr;

      if (openForm) {
        setEventConfig(openForm);
      } else {
        // Fallback: load latest form just to show its title on the "Closed" screen
        const { data: latestForm, error: latestErr } = await supabase
          .from('event_forms')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestErr) throw latestErr;
        setEventConfig(latestForm || null);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to load registration form.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEventConfig();
  }, [loadEventConfig]);

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-3 sm:px-4">
      <div className="max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/home"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>

          <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-indigo-700">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Kokan Vaibhav</span>
          </div>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-500">
              Loading registration form...
            </p>
          </div>
        ) : errorMsg ? (
          <div className="bg-white border border-rose-200 rounded-2xl p-6 text-center shadow-sm space-y-2">
            <p className="text-sm font-extrabold text-rose-700">
              Could not load form
            </p>
            <p className="text-xs text-slate-500">{errorMsg}</p>
            <button
              type="button"
              onClick={loadEventConfig}
              className="mt-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !eventConfig?.is_public_open ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm space-y-2">
            <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center">
              <Lock className="w-6 h-6 text-slate-500" />
            </div>
            <h1 className="text-base font-extrabold text-slate-900">
              {eventConfig?.title || 'Jatra Registration'}
            </h1>
            <p className="text-xs text-slate-500">
              Registrations are currently closed by the committee. Please check
              back later.
            </p>
          </div>
        ) : (
          <JatraPublicForm eventConfig={eventConfig} />
        )}
      </div>
    </div>
  );
}
