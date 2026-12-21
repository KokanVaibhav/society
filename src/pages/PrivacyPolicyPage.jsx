// src/pages/PrivacyPolicyPage.jsx
import React from 'react';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8 text-slate-800">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Privacy Policy
              </h1>
              <p className="text-xs text-slate-500">
                Kokan Vaibhav Digital Society • Last updated: December 2026
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-slate-700">
          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">1. Overview</h2>
            <p>
              Kokan Vaibhav Digital Society (&quot;we&quot;, &quot;our&quot;, or &quot;the App&quot;)
              is a private residential society management application built exclusively for
              registered members, committee office bearers, and authorized residents of Kokan
              Vaibhav Society.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">2. Information We Collect</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Account &amp; Profile Details:</strong> Full name, email address (including
                when signing in via Google OAuth), mobile number, and assigned flat/room number.
              </li>
              <li>
                <strong>Society Records:</strong> Maintenance/dues ledger, payment history, notices,
                and documents relevant to your assigned flat.
              </li>
              <li>
                <strong>Technical &amp; Notification Data:</strong> Browser/device tokens used
                solely to deliver important society alerts and push notifications.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              3. How We Use Google Sign-In Data
            </h2>
            <p>
              When you choose <strong>&quot;Continue with Google&quot;</strong>, we only request
              basic profile access (your email address and name) to verify your identity against our
              society member database. We do <strong>not</strong> access your Gmail messages,
              Google Drive files, contacts, or any other Google data.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">4. Data Sharing &amp; Security</h2>
            <p>
              Your personal information is never sold, rented, or shared with third-party
              advertisers. Access is restricted through database-level security and admin approval
              so that only verified society members with an assigned flat can log in.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">5. Contact</h2>
            <p>
              For data correction, account deactivation, or privacy-related questions, please
              contact the society committee or email us at{' '}
              <a
                href="mailto:kvsocietyapp@gmail.com"
                className="text-indigo-600 font-semibold hover:underline"
              >
                kvsocietyapp@gmail.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
