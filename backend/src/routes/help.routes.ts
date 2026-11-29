import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';
import { AppError } from '../utils/errors';
import { FOUNDER_ROLES, OWNER_PANEL_ROLES, LIBRARIAN_PANEL_ROLES } from '../utils/access';
import { logger } from '../utils/logger';
import { HelpArticle, HelpIndex, HelpRole, loadArticles } from '../help/search';

// Local help assistant: answers come from the markdown knowledge base in src/help/kb.
// No cloud API is ever called. If OLLAMA_URL is set, a LOCAL Ollama model rephrases the best articles.
const router = Router();
router.use(authenticate, requireRole(...FOUNDER_ROLES, ...OWNER_PANEL_ROLES, ...LIBRARIAN_PANEL_ROLES));

const articles = loadArticles();
const index = new HelpIndex(articles);

// Founders see every topic; owners see owner topics; librarians only librarian topics.
const scope = (role: string): HelpRole | 'all' => (FOUNDER_ROLES.includes(role) ? 'all' : OWNER_PANEL_ROLES.includes(role) ? 'owner' : 'librarian');

async function askOllama(question: string, top: HelpArticle[]): Promise<string[] | null> {
  const base = process.env.OLLAMA_URL;
  if (!base) return null;
  const context = top.map((a, i) => `Article ${i + 1}: ${a.title}\n${a.body}`).join('\n\n');
  const prompt = `You are the help assistant inside the LivConnect library app. Answer ONLY using the articles below.
If they don't cover the question, reply exactly "NOT_COVERED". Reply with short numbered steps, one per line, no other text.

${context}

Question: ${question}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OLLAMA_MODEL || 'llama3.2', prompt, stream: false, options: { temperature: 0.1 } }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { response?: string };
    const text = (json.response ?? '').trim();
    if (!text || text.includes('NOT_COVERED')) return null;
    const steps = text.split('\n').map(l => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean);
    return steps.length ? steps : null;
  } catch (err) {
    logger.warn('Ollama help request failed; using knowledge base answer', { error: (err as Error).message });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

router.get('/topics', (req: Request, res: Response) => {
  const role = scope(req.user!.role);
  return sendSuccess(res, articles.filter(a => role === 'all' || a.roles.includes(role)).map(a => ({ id: a.id, title: a.title })));
});

router.post('/ask', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    if (question.length < 2 || question.length > 300) throw new AppError('Type a question (2–300 characters)', 400, 'VALIDATION_ERROR');
    const role = scope(req.user!.role);
    // A topic id (from GET /help/topics) opens that article directly.
    const direct = articles.find(a => a.id === question && (role === 'all' || a.roles.includes(role)));
    const results = direct ? [{ article: direct, score: 1 }] : index.search(question, role, 4);
    if (!results.length) {
      return sendSuccess(res, {
        answer: {
          title: "I couldn't find that in the guide",
          steps: ['Try different words, e.g. "approve booking", "record payment", "add librarian" or "seat price".',
            'Or pick one of the suggested topics below.'],
        },
        related: articles.filter(a => role === 'all' || a.roles.includes(role)).slice(0, 3).map(a => ({ id: a.id, title: a.title })),
        source: 'kb',
      });
    }
    const best = results[0]!.article;
    const generated = direct ? null : await askOllama(question, results.slice(0, 3).map(r => r.article));
    return sendSuccess(res, {
      answer: { title: best.title, steps: generated ?? best.steps },
      related: results.slice(1, 4).map(r => ({ id: r.article.id, title: r.article.title })),
      source: generated ? 'ollama' : 'kb',
    });
  } catch (err) { next(err); }
});

export default router;
