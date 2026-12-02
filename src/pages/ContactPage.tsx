import { FormEvent, useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, MapPin } from 'lucide-react';
import { SocialLinks } from '../data/siteData';
import { submitContactInquiry } from '../services/cmsSync';
import { usePageSeo } from '../utils/seo';
import { SocialIcons } from '../components/SocialIcons';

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

export function ContactPage({
  socials,
  isOwner,
  onConfigureContact,
}: ContactPageProps) {
  usePageSeo({
    title: 'Contact — Rishi Ram Thapa',
    description:
      'Get in touch with Rishi Ram Thapa for graphic design projects, visual communication, or study & research inquiries.',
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim() || !subject.trim() || message.trim().length < 5) {
      setError('Please enter your name, email address, subject, and a brief message (minimum 5 characters).');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactInquiry({
        senderName: name.trim(),
        senderEmail: email.trim(),
        inquiryType,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubmitted(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send your message right now. Please try email directly.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[75vh] transition-colors">
      <section className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-3">
          <div className="text-xs font-mono text-[var(--brand-accent)]">
            Direct Communication
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
            Contact &amp; Collaborations
          </h1>
          <p className="text-sm sm:text-base text-[#687386] dark:text-slate-300 max-w-2xl">
            Inquiries submitted here are delivered directly to Rishi Ram Thapa’s private inbox.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Contact Details */}
          <div className="lg:col-span-5 space-y-6">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-7 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-5"
            >
              <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                Professional Channels
              </h2>

              <div className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[var(--brand-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs text-[#687386] dark:text-slate-400">Email</div>
                    {socials.email ? (
                      <a
                        href={`mailto:${socials.email}`}
                        className="font-semibold text-[var(--brand-primary)] dark:text-white hover:text-[var(--brand-accent)]"
                      >
                        {socials.email}
                      </a>
                    ) : (
                      <span className="text-xs text-[#687386]">
                        Direct messages via form
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[var(--brand-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs text-[#687386] dark:text-slate-400">Base</div>
                    <div className="font-semibold text-[var(--brand-primary)] dark:text-white">
                      {socials.location || 'Kathmandu, Nepal'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-[#687386] dark:text-slate-400">
                  Social Profiles
                </div>
                <SocialIcons
                  socials={socials}
                  isOwner={isOwner}
                  onConfigureSocials={onConfigureContact}
                />
              </div>
            </div>
          </div>

          {/* Persisted Form */}
          <div className="lg:col-span-7">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-6 sm:p-8 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800"
            >
              {submitted ? (
                <div className="py-6 space-y-4">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    <span>Message Delivered</span>
                  </div>
                  <h2 className="text-xl font-bold text-[var(--brand-primary)] dark:text-white">
                    Thank you, {name}.
                  </h2>
                  <p className="text-sm text-[#687386] dark:text-slate-300 leading-relaxed">
                    Your inquiry has been saved to the private inbox. I will follow up at{' '}
                    <span className="font-semibold text-[var(--brand-primary)] dark:text-white">
                      {email}
                    </span>{' '}
                    shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="px-4 py-2 text-xs font-semibold text-[var(--brand-accent)] border border-[var(--brand-accent)]/40 rounded-md hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="c-name" className="block text-xs font-semibold mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="c-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="c-email" className="block text-xs font-semibold mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="c-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="c-type" className="block text-xs font-semibold mb-1.5">
                      Inquiry Category
                    </label>
                    <select
                      id="c-type"
                      value={inquiryType}
                      onChange={(e) => setInquiryType(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
                    >
                      {INQUIRY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="c-subject" className="block text-xs font-semibold mb-1.5">
                      Subject
                    </label>
                    <input
                      id="c-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief summary of your inquiry"
                      className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)]"
                    />
                  </div>

                  <div>
                    <label htmlFor="c-message" className="block text-xs font-semibold mb-1.5">
                      Message
                    </label>
                    <textarea
                      id="c-message"
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share details, timeline, or question..."
                      className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-[var(--brand-accent)] resize-y"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-60 rounded-md transition-opacity"
                  >
                    <span>{submitting ? 'Sending Inquiry...' : 'Send Message'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
