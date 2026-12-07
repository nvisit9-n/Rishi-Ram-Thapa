import { useEffect } from 'react';

export interface BreadcrumbEntry {
  name: string;
  path: string;
}

export interface PageSeoOptions {
  title: string;
  description: string;
  path: string;
  ogType?: 'website' | 'article';
  noIndex?: boolean;
  breadcrumbs?: BreadcrumbEntry[];
  articleSchema?: {
    headline: string;
    description: string;
    datePublished?: string;
    dateModified?: string;
    authorName: string;
    keywords?: string[];
  };
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function setCanonicalLink(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

export function usePageSeo({
  title,
  description,
  path,
  ogType = 'website',
  noIndex = false,
  breadcrumbs,
  articleSchema,
}: PageSeoOptions) {
  const breadcrumbsJson = JSON.stringify(breadcrumbs || []);
  const articleJson = JSON.stringify(articleSchema || null);

  useEffect(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://www.rishiramthapa.com.np';
    const canonicalUrl = `${origin}${path.startsWith('/') ? path : `/${path}`}`;

    document.title = title;
    setMetaTag('name', 'description', description);
    setMetaTag('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');
    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:site_name', 'Rishi Ram Thapa');
    setMetaTag('name', 'twitter:card', 'summary_large_image');
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', description);
    setCanonicalLink(canonicalUrl);

    const parsedBreadcrumbs: BreadcrumbEntry[] = JSON.parse(breadcrumbsJson);
    const parsedArticle = JSON.parse(articleJson) as PageSeoOptions['articleSchema'] | null;

    const ldObjects: Record<string, unknown>[] = [
      {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Rishi Ram Thapa',
        url: origin,
        jobTitle: 'Graphic Designer & Finance / Loksewa Learner',
        description:
          'Graphic Designer, Finance Learner, Loksewa Aspirant, and Banking Knowledge Enthusiast.',
        sameAs: [
          'https://www.behance.net/rishiramthapa',
          'https://www.youtube.com/@rishiramthapa1',
        ],
      },
    ];

    if (parsedBreadcrumbs.length > 0) {
      ldObjects.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: parsedBreadcrumbs.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.name,
          item: `${origin}${b.path.startsWith('/') ? b.path : `/${b.path}`}`,
        })),
      });
    }

    if (parsedArticle) {
      ldObjects.push({
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: parsedArticle.headline,
        description: parsedArticle.description,
        author: {
          '@type': 'Person',
          name: parsedArticle.authorName,
        },
        ...(parsedArticle.datePublished ? { datePublished: parsedArticle.datePublished } : {}),
        ...(parsedArticle.dateModified ? { dateModified: parsedArticle.dateModified } : {}),
        ...(parsedArticle.keywords && parsedArticle.keywords.length > 0
          ? { keywords: parsedArticle.keywords.join(', ') }
          : {}),
        mainEntityOfPage: canonicalUrl,
      });
    }

    const scriptId = 'rishi-structured-data-jsonld';
    let ldScript = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = scriptId;
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(ldObjects);
  }, [title, description, path, ogType, noIndex, breadcrumbsJson, articleJson]);
}
