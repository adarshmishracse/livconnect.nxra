import fs from 'fs';
import path from 'path';

export type HelpRole = 'owner' | 'librarian' | 'founder';

export interface HelpArticle {
  id: string;
  title: string;
  roles: HelpRole[];
  keywords: string[];
  steps: string[];
  body: string;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'is', 'are', 'am', 'be', 'do', 'does', 'did', 'i', 'my', 'me', 'we',
  'our', 'you', 'your', 'it', 'its', 'can', 'could', 'should', 'would', 'will', 'how', 'what', 'where', 'when', 'which', 'who', 'why',
  'with', 'from', 'by', 'at', 'as', 'this', 'that', 'these', 'there', 'please', 'want', 'need', 'some', 'any', 'get', 'app', 'libconnect', 'livconnect',
  // Common Hinglish filler words
  'kaise', 'kese', 'kaisa', 'kare', 'karen', 'karu', 'karna', 'karne', 'karte', 'kya', 'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'me', 'mein',
  'se', 'kaha', 'kahan', 'kab', 'bhi', 'aur', 'ya', 'mujhe', 'muje', 'hum', 'apna', 'apne', 'koi', 'ek', 'wala', 'wale', 'raha', 'rahe', 'ho',
]);

/** Maps synonyms (English + common Hindi/Hinglish) to one canonical term. */
const SYNONYMS: Record<string, string> = {
  member: 'student', members: 'student', students: 'student', chhatra: 'student', vidyarthi: 'student', bacha: 'student', bachche: 'student',
  kursi: 'seat', seats: 'seat', chair: 'seat', desk: 'seat',
  librarians: 'librarian', manager: 'librarian', managers: 'librarian', staff: 'librarian',
  hazri: 'attendance', hajri: 'attendance', haziri: 'attendance', haaziri: 'attendance', attendence: 'attendance', present: 'attendance', presence: 'attendance',
  shikayat: 'complaint', complaints: 'complaint', problem: 'complaint', issue: 'complaint',
  chetavani: 'warning', warn: 'warning', warnings: 'warning',
  kharcha: 'expense', kharch: 'expense', expenses: 'expense', spend: 'expense', spending: 'expense', cost: 'expense', bill: 'expense',
  paisa: 'collection', paise: 'collection', fee: 'collection', fees: 'collection', payment: 'collection', payments: 'collection',
  collect: 'collection', collected: 'collection', collections: 'collection', cash: 'collection',
  earning: 'earnings', income: 'earnings', kamai: 'earnings', revenue: 'earnings', profit: 'earnings',
  daam: 'price', kimat: 'price', keemat: 'price', rate: 'price', prices: 'price', pricing: 'price', charge: 'price',
  samay: 'timing', time: 'timing', timings: 'timing', hours: 'timing', open: 'timing', close: 'timing', closing: 'timing', opening: 'timing',
  shifts: 'shift', paali: 'shift', pali: 'shift', batch: 'shift', slot: 'shift',
  qr: 'qr', code: 'qr', scan: 'qr', scanner: 'qr',
  request: 'request', requests: 'request', join: 'request', joining: 'request', approve: 'accept', approval: 'accept', confirm: 'accept', accept: 'accept',
  reject: 'reject', decline: 'reject', mana: 'reject',
  add: 'create', new: 'create', naya: 'create', nayi: 'create', banao: 'create', banana: 'create', banaye: 'create', create: 'create', make: 'create',
  remove: 'delete', hatao: 'delete', hatana: 'delete', delete: 'delete',
  change: 'change', badlo: 'change', badle: 'change', badalna: 'change', edit: 'change', update: 'change', modify: 'change', regenerate: 'change',
  expiry: 'expiry', expire: 'expiry', expired: 'expiry', ending: 'expiry', end: 'expiry', ended: 'expiry', khatam: 'expiry', renew: 'expiry',
  notification: 'notification', notifications: 'notification', notice: 'notification', message: 'notification', announce: 'notification', bhejo: 'send',
  location: 'location', gps: 'location', distance: 'location', radius: 'location',
  library: 'library', libraries: 'library', pustakalaya: 'library',
  password: 'password', login: 'login', id: 'login',
  dashboard: 'dashboard', graph: 'dashboard', chart: 'dashboard', occupancy: 'occupancy', occupied: 'occupancy', full: 'occupancy',
  top: 'top', best: 'top', topper: 'top',
  booking: 'booking', bookings: 'booking', book: 'booking', reserve: 'booking', reservation: 'booking',
  floor: 'floor', floors: 'floor', manzil: 'floor', storey: 'floor',
  plan: 'plan', plans: 'plan', membership: 'membership', memberships: 'membership', subscription: 'membership',
  receipt: 'receipt', receipts: 'receipt', rasid: 'receipt', raseed: 'receipt',
  report: 'report', reports: 'report', export: 'report', excel: 'report', pdf: 'report', download: 'report',
  refund: 'refund', refunds: 'refund', wapas: 'refund',
  log: 'activity', logs: 'activity', activity: 'activity', history: 'activity', audit: 'activity',
  setting: 'setting', settings: 'setting', profile: 'profile', session: 'session', sessions: 'session', device: 'session', devices: 'session',
  discount: 'discount', promo: 'discount', offer: 'discount',
  maintenance: 'maintenance', block: 'block', blocked: 'block', unblock: 'block',
  suspend: 'suspend', suspended: 'suspend', activate: 'activate', deactivate: 'deactivate',
};

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1 && !STOPWORDS.has(t))
    .map(t => SYNONYMS[t] ?? stem(t));
}

function stem(t: string) {
  if (t.length > 4 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 3 && t.endsWith('es')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s')) return t.slice(0, -1);
  return t;
}

/** Minimal frontmatter: title, roles: [a, b], keywords: [x, y]. Steps are the numbered lines. */
export function parseArticle(id: string, raw: string): HelpArticle {
  const fm = /^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/.exec(raw.replace(/\r\n/g, '\n'));
  const head = fm?.[1] ?? '';
  const body = (fm?.[2] ?? raw).trim();
  const field = (k: string) => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(head)?.[1]?.trim() ?? '';
  const list = (k: string) => field(k).replace(/^\[|\]$/g, '').split(',').map(s => s.trim()).filter(Boolean);
  const steps = body.split('\n').map(l => /^\s*\d+[.)]\s+(.*)$/.exec(l)?.[1]?.trim()).filter((s): s is string => !!s);
  return {
    id,
    title: field('title') || id,
    roles: list('roles').map(r => (r === 'manager' ? 'librarian' : r)).filter((r): r is HelpRole => r === 'owner' || r === 'librarian' || r === 'founder'),
    keywords: list('keywords'),
    steps,
    body,
  };
}

export function loadArticles(dir = path.join(__dirname, 'kb')): HelpArticle[] {
  // `tsc` doesn't copy .md files into dist/, so a compiled build reads them from src/.
  if (!fs.existsSync(dir)) dir = path.join(__dirname, '..', '..', 'src', 'help', 'kb');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .sort()
    .map(f => parseArticle(f.replace(/\.md$/, ''), fs.readFileSync(path.join(dir, f), 'utf8')));
}

interface IndexedDoc { article: HelpArticle; tf: Map<string, number>; len: number }

/** BM25 over title (weight 3), keywords (weight 3) and body (weight 1). Pure local computation. */
export class HelpIndex {
  private docs: IndexedDoc[];
  private df = new Map<string, number>();
  private avgLen: number;

  constructor(articles: HelpArticle[], private k1 = 1.4, private b = 0.6) {
    this.docs = articles.map(article => {
      const terms = [
        ...Array(3).fill(tokenize(article.title)).flat(),
        ...Array(3).fill(tokenize(article.keywords.join(' '))).flat(),
        ...tokenize(article.body),
      ];
      const tf = new Map<string, number>();
      for (const t of terms) tf.set(t, (tf.get(t) ?? 0) + 1);
      return { article, tf, len: terms.length };
    });
    for (const d of this.docs) for (const t of d.tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length);
  }

  search(question: string, role: HelpRole | 'all' = 'all', limit = 4) {
    const q = Array.from(new Set(tokenize(question)));
    const N = this.docs.length;
    return this.docs
      .filter(d => role === 'all' || d.article.roles.includes(role))
      .map(d => {
        let score = 0;
        for (const t of q) {
          const f = d.tf.get(t);
          if (!f) continue;
          const df = this.df.get(t) ?? 0;
          const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
          score += idf * ((f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / this.avgLen)));
        }
        return { article: d.article, score };
      })
      .filter(r => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }
}
