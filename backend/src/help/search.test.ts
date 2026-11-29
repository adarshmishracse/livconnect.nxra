import { HelpIndex, loadArticles, parseArticle, tokenize } from './search';

const articles = loadArticles();
const index = new HelpIndex(articles);
const top = (q: string, role: 'owner' | 'librarian' | 'founder' | 'all' = 'all') => index.search(q, role, 1)[0]?.article.id;

describe('help knowledge base', () => {
  it('loads every article with a title, roles and numbered steps', () => {
    expect(articles.length).toBeGreaterThanOrEqual(40);
    for (const a of articles) {
      expect(a.title.length).toBeGreaterThan(5);
      expect(a.roles.length).toBeGreaterThan(0);
      expect(a.steps.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('tokenize', () => {
  it('maps Hinglish and synonyms to canonical terms and drops filler words', () => {
    expect(tokenize('QR kaise change kare')).toEqual(['qr', 'change']);
    expect(tokenize('kursi ka daam')).toEqual(['seat', 'price']);
    expect(tokenize('Members hazri')).toEqual(['student', 'attendance']);
  });
});

describe('BM25 ranking', () => {
  it.each([
    ['how do I approve a booking request', 'librarian-approve-booking', 'librarian'],
    ['record payment from student', 'librarian-record-payment', 'librarian'],
    ['expense approve kaise kare', 'owner-expenses', 'owner'],
    ['add new librarian', 'owner-add-librarian', 'owner'],
    ['add seats in bulk', 'owner-add-seats', 'owner'],
    ['export report to excel', 'owner-reports', 'owner'],
    ['shikayat resolve kaise kare', 'librarian-complaints', 'librarian'],
    ['add a new floor', 'owner-floors', 'owner'],
    ['reject booking request', 'librarian-reject-booking', 'librarian'],
    ['manual attendance correction', 'librarian-manual-attendance', 'librarian'],
    ['deactivate any account', 'founder-manage-users', 'founder'],
  ] as const)('"%s" -> %s', (q, expected, role) => {
    expect(top(q, role)).toBe(expected);
  });

  it('hides owner-only articles from librarians', () => {
    const found = index.search('add librarian create library seat price floor', 'librarian', 10).map(r => r.article);
    expect(found.length).toBeGreaterThan(0);
    expect(found.every(a => a.roles.includes('librarian'))).toBe(true);
    expect(found.map(a => a.id)).not.toContain('owner-add-librarian');
  });

  it('returns nothing for unrelated text', () => {
    expect(index.search('zzzz qwerty', 'all')).toEqual([]);
  });
});

describe('parseArticle', () => {
  it('reads frontmatter lists, maps legacy "manager" to librarian, and numbered steps', () => {
    const a = parseArticle('x', '---\ntitle: T\nroles: [owner, manager]\nkeywords: [a b, c]\n---\n1. One\n2) Two\nnot a step');
    expect(a).toMatchObject({ title: 'T', roles: ['owner', 'librarian'], keywords: ['a b', 'c'], steps: ['One', 'Two'] });
  });
});
