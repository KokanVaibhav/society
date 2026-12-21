// src/pages/TermsPage.jsx
import React from 'react';
import { FileText, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8 text-slate-800">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Terms of Service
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
            <h2 className="text-base font-bold text-slate-900">1. Eligibility &amp; Access</h2>
            <p>
              Access to Kokan Vaibhav Digital Society is restricted solely to authorized flat
              owners, registered tenants, and committee members approved by the society
              administrator. Unauthorized login attempts using unregistered accounts will be
              automatically blocked and signed out.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">2. Account Responsibility</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Members must keep their login credentials (email/password or linked Google account)
                secure and must not share access with unauthorized persons.
              </li>
              <li>
                Committee administrators reserve the right to update, deactivate, or revoke access
                when a resident moves out or transfers ownership.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">3. Accuracy of Society Records</h2>
            <p>
              While we strive to keep dues, receipts, notices, and reports accurate and up to date,
              any discrepancy should be reported directly to the society committee for verification
              against official physical/accounting records.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">4. Acceptable Use</h2>
            <p>
              Users agree to use this portal strictly for legitimate society communication, dues
              tracking, and administrative purposes. Any misuse, spam, or attempt to bypass access
              controls is prohibited.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">5. Changes &amp; Contact</h2>
            <p>
              These terms may be updated periodically as the app evolves. For questions, contact the
              society admin at{' '}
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
