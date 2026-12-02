import { useEffect, useState, FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { SocialLinks } from '../data/siteData';
import { SectionReveal } from './MotionPrimitives';
import { SocialIcons } from './SocialIcons';

interface ContactSectionProps {
  socials: SocialLinks;
  prefilledSubject?: string;
  isOwner: boolean;
  onConfigureContact: () => void;
}

export function ContactSection({
  socials,
  prefilledSubject = '',
  isOwner,
  onConfigureContact,
}: ContactSectionProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState(prefilledSubject);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (prefilledSubject) {
      setSubject(prefilledSubject);
      setSubmitted(false);
    }
  }, [prefilledSubject]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      setError('Please fill in your name, email, subject, and message.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please provide a valid email address.');
      return;
    }

    setSubmitted(true);
  };

  const scrollToForm = () => {
    const input = document.getElementById('contact-name-input');
    input?.focus();
  };

  return (
    <section
      id="contact"
      className="bg-[var(--brand-primary)] text-white border-t border-slate-800 py-16 lg:py-24 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <SectionReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left Side */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-mono text-blue-300">DIRECT COMMUNICATION</p>
                <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Let's Connect.
                </h2>
                <p className="mt-3 text-base text-slate-300 leading-relaxed">
                  Have a project, idea or opportunity? Feel free to reach out.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={scrollToForm}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap"
                >
                  <span>Contact Me</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                {socials.email ? (
                  <a
                    href={`mailto:${socials.email}`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white border border-white/20 hover:bg-white/10 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    <span>Send an Email</span>
                  </a>
                ) : isOwner ? (
                  <button
                    type="button"
                    onClick={onConfigureContact}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white border border-white/20 hover:bg-white/10 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    <span>Configure Email</span>
                  </button>
                ) : null}
              </div>

              <div className="pt-4 border-t border-white/10 space-y-3">
                {(socials.email || isOwner) && (
                  <div className="text-xs text-slate-400">
                    {socials.email
                      ? `Email: ${socials.email}`
                      : 'Email address not yet added — click "Configure Email" anytime.'}
                  </div>
                )}
                <SocialIcons
                  socials={socials}
                  variant="dark"
                  isOwner={isOwner}
                  onConfigureSocials={onConfigureContact}
                />
              </div>
            </div>

            {/* Right Side: Validated Contact Form */}
            <div className="lg:col-span-7">
              <div
                style={{ borderRadius: 'var(--radius-card)' }}
                className="p-6 sm:p-8 bg-white/5 border border-white/10"
              >
                {submitted ? (
                  <div className="py-6 space-y-4">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400">
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                      <span>Message Prepared</span>
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      Thank you, {name}.
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
                      Your inquiry regarding <span className="font-semibold text-white">{subject}</span> has
                      been validated.{' '}
                      {socials.email
                        ? `You can also reach directly at ${socials.email}.`
                        : 'Thank you for reaching out.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setSubject('');
                        setMessage('');
                      }}
                      className="px-4 py-2 min-h-[40px] text-xs font-semibold text-white border border-white/25 hover:bg-white/10 rounded-md transition-colors"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="contact-name-input"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Full Name
                        </label>
                        <input
                          id="contact-name-input"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 bg-white/8 border border-white/15 rounded-md focus:outline-none focus:border-[var(--brand-accent)] transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="contact-email-input"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="contact-email-input"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 bg-white/8 border border-white/15 rounded-md focus:outline-none focus:border-[var(--brand-accent)] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="contact-subject-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Subject
                      </label>
                      <input
                        id="contact-subject-input"
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Design project, research collaboration, or inquiry"
                        className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 bg-white/8 border border-white/15 rounded-md focus:outline-none focus:border-[var(--brand-accent)] transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="contact-message-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Message
                      </label>
                      <textarea
                        id="contact-message-input"
                        rows={4}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Share project details, timeline, or message..."
                        className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 bg-white/8 border border-white/15 rounded-md focus:outline-none focus:border-[var(--brand-accent)] transition-colors resize-y"
                      />
                    </div>

                    {error && (
                      <p role="alert" className="text-xs font-medium text-rose-300">
                        {error}
                      </p>
                    )}

                    <div className="pt-1">
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 rounded-md transition-all duration-200 whitespace-nowrap"
                      >
                        <span>Send Message</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </SectionReveal>
      </div>
    </section>
  );
}
