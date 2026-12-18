import { FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { SocialLinks } from '../data/siteData';
import { submitContactInquiry } from '../services/cmsSync';
import { usePageSeo } from '../utils/seo';
import { SocialIcons } from '../components/SocialIcons';
import {
  CONTACT_HONEYPOT_FIELD_NAME,
  checkContactThrottle,
  getSafeContactErrorMessage,
  isHoneypotTriggered,
  recordContactSubmission,
  sanitizePlainText,
} from '../utils/securityGuards';
import { getSafeMailtoUrl } from '../utils/url';

interface ContactPageProps {
  socials: SocialLinks;
  isOwner: boolean;
  onConfigureContact: () => void;
}

const INQUIRY_TYPES = [
  'Graphic Design / Branding Commission',
  'Website / Creative Collaboration',
  'Loksewa / NRB Study Inquiry',
  'General Professional Message',
];

const COLLABORATION_AREAS = [
  {
    index: '01.',
    title: 'Graphic Design & Visual Identity',
    detail: 'Logo systems, print brochures, campaign graphics, and editorial visuals.',
  },
  {
    index: '02.',
    title: 'Banking & Loksewa Study Exchange',
    detail: 'Questions or feedback on study notes, NRB guides, and practice resources.',
  },
  {
    index: '03.',
    title: 'Professional Collaborations',
    detail: 'Creative communication projects, research presentations, and partnerships.',
  },
];

export function ContactPage({
  socials,
  isOwner,
  onConfigureContact,
}: ContactPageProps) {
  usePageSeo({
    title: 'Contact — Rishi Ram Thapa',
    description:
      'Get in touch with Rishi Ram Thapa for graphic design commissions, creative collaborations, or Loksewa & banking study inquiries.',
    path: '/contact',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ],
  });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [inquiryType, setInquiryType] = useState(INQUIRY_TYPES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitInFlightRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedDetails, setSubmittedDetails] = useState<{
    senderName: string;
    senderEmail: string;
    inquiryType: string;
    subject: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || submitting) {
      return;
    }
    setError(null);

    if (isHoneypotTriggered(honeypot)) {
      setError('Unable to process this submission. Please refresh the page and try again.');
      return;
    }

    const cleanName = sanitizePlainText(name, 120);
    const cleanEmail = sanitizePlainText(email, 180);
    const cleanSubject = sanitizePlainText(subject, 200);
    const cleanMessage = sanitizePlainText(message, 4000);

    if (!cleanName || !cleanEmail || !cleanSubject || cleanMessage.length < 5) {
      setError('Please enter your name, email address, subject, and a message (minimum 5 characters).');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    const throttle = checkContactThrottle();
    if (!throttle.allowed) {
      setError(throttle.reason || 'Please wait briefly before sending another message.');
      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      await submitContactInquiry({
        senderName: cleanName,
        senderEmail: cleanEmail,
        inquiryType,
        subject: cleanSubject,
        message: cleanMessage,
      });
      recordContactSubmission();
      setSubmittedDetails({
        senderName: cleanName,
        senderEmail: cleanEmail,
        inquiryType,
        subject: cleanSubject,
      });
      setSubject('');
      setMessage('');
    } catch (err) {
      console.error('Contact form submission failed:', err);
      setError(getSafeContactErrorMessage(err));
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[75vh] transition-colors">
      {/* Header Band */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-3">
          <div className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.12em] text-[var(--brand-accent)]">
            <span className="w-5 h-px bg-[var(--brand-accent)] shrink-0" aria-hidden="true" />
            <span>Direct Communication</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
            Contact &amp; Collaborations
          </h1>
          <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 max-w-2xl leading-relaxed">
            Reach out for graphic design commissions, visual communication projects, or academic study inquiries. Messages sent here go straight to Rishi Ram Thapa’s private inbox.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Professional Details & Collaboration Scope */}
          <div className="lg:col-span-5 space-y-6">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-5"
            >
              <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                Professional Channels
              </h2>

              <div className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[var(--brand-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs text-[#64748B] dark:text-slate-400">Direct Inquiry</div>
                    {socials.email ? (
                      <a
                        href={getSafeMailtoUrl(socials.email)}
                        className="font-semibold text-[var(--brand-primary)] dark:text-white hover:text-[var(--brand-accent)]"
                      >
                        {socials.email}
                      </a>
                    ) : (
                      <span className="font-medium text-[var(--brand-primary)] dark:text-slate-200">
                        Direct messages via verified contact form
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[var(--brand-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs text-[#64748B] dark:text-slate-400">Location</div>
                    <div className="font-semibold text-[var(--brand-primary)] dark:text-white">
                      {socials.location || 'Kathmandu, Nepal'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                  Connected Platforms
                </div>
                <SocialIcons
                  socials={socials}
                  isOwner={isOwner}
                  onConfigureSocials={onConfigureContact}
                />
              </div>
            </div>

            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold text-[var(--brand-primary)] dark:text-white">
                How We Can Collaborate
              </h2>
              <div className="divide-y divide-[#E8EDF4] dark:divide-slate-800">
                {COLLABORATION_AREAS.map((area) => (
                  <div key={area.index} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--brand-primary)] dark:text-white">
                      <span className="font-mono text-[var(--brand-accent)] tabular-nums">
                        {area.index}
                      </span>
                      <span>{area.title}</span>
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed pl-6">
                      {area.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Persisted Contact Form */}
          <div className="lg:col-span-7">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-6 sm:p-8 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800"
            >
              {submittedDetails ? (
                <div className="py-4 space-y-5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    <span>Message Delivered Successfully</span>
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-2xl font-bold text-[var(--brand-primary)] dark:text-white">
                      Thank you, {submittedDetails.senderName}.
                    </h2>
                    <p className="text-sm text-[#64748B] dark:text-slate-300 leading-relaxed">
                      Your inquiry has been saved directly to the private inbox. I will follow up at{' '}
                      <strong className="text-[var(--brand-primary)] dark:text-white">
                        {submittedDetails.senderEmail}
                      </strong>{' '}
                      shortly.
                    </p>
                  </div>

                  <dl className="p-4 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#64748B] dark:text-slate-400">Category</dt>
                      <dd className="font-semibold text-[var(--brand-primary)] dark:text-white text-right">
                        {submittedDetails.inquiryType}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#64748B] dark:text-slate-400">Subject</dt>
                      <dd className="font-semibold text-[var(--brand-primary)] dark:text-white text-right">
                        {submittedDetails.subject}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSubmittedDetails(null)}
                      className="px-4 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95 transition-opacity"
                    >
                      Send Another Message
                    </button>
                    <Link
                      to="/portfolio"
                      className="px-4 py-2.5 text-xs font-semibold text-[var(--brand-primary)] dark:text-white border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)] transition-colors"
                    >
                      Browse Portfolio
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
                  <div
                    aria-hidden="true"
                    className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
                  >
                    <input
                      id="c-hp-x9k2"
                      name={CONTACT_HONEYPOT_FIELD_NAME}
                      type="text"
                      tabIndex={-1}
                      aria-hidden="true"
                      aria-label="Leave blank"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-dashlane-ignore="true"
                      data-form-type="other"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 pb-2 border-b border-[#E8EDF4] dark:border-slate-800">
                    <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                      Send an Inquiry
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      Complete the fields below and your message will be stored securely for review.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="c-name" className="block text-xs font-semibold text-[#17243A] dark:text-slate-200 mb-1.5">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="c-name"
                        type="text"
                        required
                        maxLength={120}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)] text-[#17243A] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label htmlFor="c-email" className="block text-xs font-semibold text-[#17243A] dark:text-slate-200 mb-1.5">
                        Email Address <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="c-email"
                        type="email"
                        required
                        maxLength={180}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)] text-[#17243A] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="c-type" className="block text-xs font-semibold text-[#17243A] dark:text-slate-200 mb-1.5">
                      Inquiry Category
                    </label>
                    <select
                      id="c-type"
                      value={inquiryType}
                      onChange={(e) => setInquiryType(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)] text-[#17243A] dark:text-slate-100"
                    >
                      {INQUIRY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="c-subject" className="block text-xs font-semibold text-[#17243A] dark:text-slate-200 mb-1.5">
                      Subject <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="c-subject"
                      type="text"
                      required
                      maxLength={200}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief summary of your inquiry"
                      className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)] text-[#17243A] dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="c-message" className="block text-xs font-semibold text-[#17243A] dark:text-slate-200">
                        Message <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 tabular-nums">
                        {message.length} / 4000
                      </span>
                    </div>
                    <textarea
                      id="c-message"
                      rows={5}
                      required
                      maxLength={4000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share project details, timeline, or study question..."
                      className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)] resize-y text-[#17243A] dark:text-slate-100"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300"
                    >
                      {error}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B] dark:text-slate-400">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                      <span>Delivered directly to private admin inbox</span>
                    </span>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-60 rounded-md transition-opacity whitespace-nowrap"
                    >
                      <span>{submitting ? 'Sending Inquiry...' : 'Send Message'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
