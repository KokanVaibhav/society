// src/pages/public/DirectoryPage.jsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookUser,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { isSuperadminRole } from '../../utils/accessControlHelpers';
import {
  getDesignationRank,
  isActiveCommitteeMember,
  normalizePhoneForLinks,
} from '../../utils/directoryHelpers';
import DirectoryContactModal from '../../components/directory/DirectoryContactModal';
import { showError, showSuccess } from '../../utils/alert';

export default function DirectoryPage() {
  const { user, profile, activeRole } = useAuth();
  const { isMarathi } = useLanguage();

  const isSuperadmin =
    isSuperadminRole(activeRole) || isSuperadminRole(profile?.global_role);
  const actorName = profile?.full_name || user?.email || 'Superadmin';

  const [committeeList, setCommitteeList] = useState([]);
  const [contactsList, setContactsList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Order: ALL -> UTILITY (Services) -> CIVIC -> EMERGENCY -> COMMITTEE (last)
  const [chip, setChip] = useState('ALL');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);

    const [profRes, dirRes] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('id, full_name, mobile, designation, global_role, status'),
      supabase
        .from('directory_contacts')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
    ]);

    setLoading(false);

    if (profRes.error) {
      showError(
        isMarathi ? 'कमिटी यादी लोड झाली नाही' : 'Failed to load committee',
        profRes.error.message
      );
    } else {
      const activeComm = (Array.isArray(profRes.data) ? profRes.data : [])
        .filter(isActiveCommitteeMember)
        .sort(
          (a, b) =>
            getDesignationRank(a.designation, a.global_role) -
              getDesignationRank(b.designation, b.global_role) ||
            String(a.full_name || '').localeCompare(String(b.full_name || ''))
        )
        .map((m) => ({
          id: `comm_${m.id}`,
          sourceType: 'committee',
          category: 'committee',
          name: m.full_name || 'Committee Member',
          subtitle: m.designation || m.global_role || 'Committee Member',
          phone: m.mobile || '',
          notes: isMarathi ? 'सध्या कार्यरत कमिटी' : 'Active Committee',
        }));

      setCommitteeList(activeComm);
    }

    if (dirRes.error) {
      setContactsList([]);
    } else {
      const customRows = (Array.isArray(dirRes.data) ? dirRes.data : []).map((d) => ({
        ...d,
        category: String(d.category || 'utility').toLowerCase(),
        sourceType: 'custom',
      }));
      setContactsList(customRows);
    }
  }, [isMarathi]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const handleDeleteContact = async (item) => {
    if (!isSuperadmin || item.sourceType !== 'custom' || !item.id) return;
    const { error } = await supabase
      .from('directory_contacts')
      .delete()
      .eq('id', item.id);

    if (error) {
      showError(isMarathi ? 'डिलीट झाले नाही' : 'Delete failed', error.message);
      return;
    }

    showSuccess(isMarathi ? 'संपर्क डिलीट केला गेला' : 'Contact deleted');
    loadDirectory();
  };

  const counts = useMemo(() => {
    const utility = contactsList.filter((c) => c.category === 'utility').length;
    const civic = contactsList.filter((c) => c.category === 'civic').length;
    const emergency = contactsList.filter((c) => c.category === 'emergency').length;
    const committee = committeeList.length;
    return {
      all: contactsList.length + committee,
      utility,
      civic,
      emergency,
      committee,
    };
  }, [contactsList, committeeList]);

  const combinedItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    let pool = [];
    if (chip === 'ALL') {
      pool = [...contactsList, ...committeeList];
    } else if (chip === 'COMMITTEE') {
      pool = committeeList;
    } else {
      pool = contactsList.filter((c) => c.category === chip);
    }

    if (!q) return pool;
    return pool.filter(
      (it) =>
        String(it.name || '').toLowerCase().includes(q) ||
        String(it.subtitle || '').toLowerCase().includes(q) ||
        String(it.phone || '').toLowerCase().includes(q) ||
        String(it.notes || '').toLowerCase().includes(q)
    );
  }, [chip, committeeList, contactsList, search]);

  const chips = [
    {
      key: 'ALL',
      label: isMarathi ? `सर्व (${counts.all})` : `All (${counts.all})`,
    },
    {
      key: 'utility',
      label: isMarathi ? `सेवा (${counts.utility})` : `Services (${counts.utility})`,
    },
    {
      key: 'civic',
      label: isMarathi ? `महापालिका / BEST (${counts.civic})` : `Civic (${counts.civic})`,
    },
    {
      key: 'emergency',
      label: isMarathi ? `आणीबाणी (${counts.emergency})` : `Emergency (${counts.emergency})`,
    },
    {
      key: 'COMMITTEE',
      label: isMarathi ? `कमिटी (${counts.committee})` : `Committee (${counts.committee})`,
    },
  ];

  return (
    <div className="space-y-2.5 text-xs">
      {/* Header */}
      <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BookUser className="w-4 h-4 text-indigo-600 shrink-0" />
          <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
            {isMarathi ? 'संपर्क निर्देशिका (Directory)' : 'Directory'}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isSuperadmin && (
            <button
              type="button"
              onClick={() => {
                setEditingContact(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isMarathi ? 'जोडा' : 'Add'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadDirectory}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title={isMarathi ? 'रिफ्रेश' : 'Refresh'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter Chips + Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-2 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setChip(c.key)}
              className={`px-3 py-1 rounded-full font-extrabold text-[11px] transition cursor-pointer ${
                chip === c.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isMarathi
                ? 'नाव, पदनाम, Electrician, Plumber, BEST, BMC शोधा...'
                : 'Search name, designation, Electrician, Plumber, BEST, BMC...'
            }
            className="w-full pl-8 pr-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50"
          />
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-slate-500">
          {isMarathi ? 'लोड होत आहे...' : 'Loading...'}
        </div>
      ) : combinedItems.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-slate-400">
          {isMarathi ? 'कोणतेही संपर्क आढळले नाहीत.' : 'No directory contacts found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {combinedItems.map((item) => {
            const links = normalizePhoneForLinks(item.phone);
            const isComm = item.sourceType === 'committee';

            return (
              <div
                key={item.id}
                className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isComm ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    ) : (
                      <Wrench className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span className="font-extrabold text-slate-900 truncate">
                      {item.name}
                    </span>
                    {item.subtitle && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                          isComm
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {item.subtitle}
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] font-bold text-slate-700 tabular-nums">
                    {item.phone || (isMarathi ? 'नंबर उपलब्ध नाही' : 'No phone')}
                  </div>

                  {item.notes && (
                    <div className="text-[10px] text-slate-500 truncate">{item.notes}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {links.telHref && (
                    <a
                      href={links.telHref}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
                      title={isMarathi ? 'कॉल करा' : 'Call'}
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {isMarathi ? 'कॉल' : 'Call'}
                      </span>
                    </a>
                  )}

                  {links.waHref && (
                    <a
                      href={links.waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-50 hover:bg-green-100 text-green-800 border border-green-200 font-extrabold"
                      title="WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">WA</span>
                    </a>
                  )}

                  {isSuperadmin && !isComm && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingContact(item);
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                        title={isMarathi ? 'एडिट' : 'Edit'}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteContact(item)}
                        className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                        title={isMarathi ? 'डिलीट' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isSuperadmin && (
        <DirectoryContactModal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingContact(null);
          }}
          initialContact={editingContact}
          actorName={actorName}
          onSaved={loadDirectory}
        />
      )}
    </div>
  );
}
