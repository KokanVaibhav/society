// src/context/LanguageContext.jsx
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatCategoryLabel, formatShortDate } from '../utils/formatters';

const STORAGE_KEY = 'kv_app_lang';

const MONTHS_SHORT_MR = [
  'जाने',
  'फेब्रु',
  'मार्च',
  'एप्रिल',
  'मे',
  'जून',
  'जुलै',
  'ऑग',
  'सप्टें',
  'ऑक्टो',
  'नोव्हें',
  'डिसें',
];

const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_FULL_MR = [
  'जानेवारी',
  'फेब्रुवारी',
  'मार्च',
  'एप्रिल',
  'मे',
  'जून',
  'जुलै',
  'ऑगस्ट',
  'सप्टेंबर',
  'ऑक्टोबर',
  'नोव्हेंबर',
  'डिसेंबर',
];

const MONTHS_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const TRANSLATIONS = {
  mr: {
    appName: 'कोकण वैभव',
    appSubtitle: 'डिजिटल गृहनिर्माण संस्था',
    langMarathi: 'मराठी',
    langEnglish: 'English',
    switchLang: 'अ / EN',
    back: 'मागे',
    home: 'होम',
    dues: 'पेमेंट / देयके',
    helpdesk: 'मदत केंद्र',
    more: 'मेनू',
    notices: 'नोटीस बोर्ड',
    directory: 'डिरेक्टरी',
    profile: 'प्रोफाइल',
    accounts: 'हिशोब',
    pendingDues: 'थकीत वसुली',
    cashbook: 'रोकड वही',
    rent: 'भाडेकरू व NOC',
    letters: 'पत्र व्यवहार',
    jatra: 'जत्रा उत्सव',
    reports: 'रिपोर्ट',
    investments: 'गुंतवणूक',
    archive: 'आर्काइव्ह',
    members: 'सभासद',
    settings: 'सेटिंग्ज',
    logout: 'लॉगआउट',
    welcomeUser: 'नमस्कार, {{name}}!',
    flatLabel: 'फ्लॅट नं.',
    roleLabel: 'भूमिका',
    loading: 'लोड होत आहे...',
    noData: 'डेटा उपलब्ध नाही.',
  },
  en: {
    appName: 'Kokan Vaibhav',
    appSubtitle: 'Digital Housing Society',
    langMarathi: 'मराठी',
    langEnglish: 'English',
    switchLang: 'अ / EN',
    back: 'Back',
    home: 'Home',
    dues: 'My Dues',
    helpdesk: 'Helpdesk',
    more: 'Menu',
    notices: 'Notice Board',
    directory: 'Directory',
    profile: 'Profile',
    accounts: 'Accounts',
    pendingDues: 'Pending Dues',
    cashbook: 'Cashbook',
    rent: 'Rent & NOC',
    letters: 'Letters',
    jatra: 'Jatra Utsav',
    reports: 'Reports',
    investments: 'Investments',
    archive: 'Archive',
    members: 'Members',
    settings: 'Settings',
    logout: 'Logout',
    welcomeUser: 'Hello, {{name}}!',
    flatLabel: 'Flat No.',
    roleLabel: 'Role',
    loading: 'Loading...',
    noData: 'No data available.',
  },
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'mr';
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((nextLang) => {
    setLangState(nextLang === 'en' ? 'en' : 'mr');
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'mr' ? 'en' : 'mr'));
  }, []);

  const isMarathi = lang === 'mr';

  const t = useCallback(
    (key, params = {}) => {
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.mr;
      const fallback = TRANSLATIONS.mr[key] ?? key;
      let text = dict[key] ?? fallback;

      Object.keys(params).forEach((paramKey) => {
        text = text.replace(
          new RegExp(`\\{\\{${paramKey}\\}\\}`, 'g'),
          String(params[paramKey] ?? '')
        );
      });

      return text;
    },
    [lang]
  );

  const tCategory = useCallback(
    (category) => formatCategoryLabel(category, { marathi: isMarathi }),
    [isMarathi]
  );

  const tDate = useCallback(
    (dateInput, { marathiDigits = false } = {}) =>
      formatShortDate(dateInput, { marathi: isMarathi, marathiDigits }),
    [isMarathi]
  );

  const value = useMemo(
    () => ({
      lang,
      isMarathi,
      isEnglish: lang === 'en',
      setLang,
      toggleLang,
      t,
      tCategory,
      tDate,
      monthsShort: isMarathi ? MONTHS_SHORT_MR : MONTHS_SHORT_EN,
      monthsFull: isMarathi ? MONTHS_FULL_MR : MONTHS_FULL_EN,
    }),
    [lang, isMarathi, setLang, toggleLang, t, tCategory, tDate]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
