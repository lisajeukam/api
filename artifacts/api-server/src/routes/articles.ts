import { Router, type IRouter } from "express";
import { eq, like } from "drizzle-orm";
import { z } from "zod";
import { db, articlesTable } from "../lib/sqlite";

const router: IRouter = Router();

const CreateArticleBody = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  author: z.string().min(1),
  category: z.string().min(1),
  tags: z.array(z.string()).optional().default([]),
  date: z.string().datetime().optional(),
});

const UpdateArticleBody = z.object({
  title: z.string().min(1).optional(),
  content: z.string().min(1).optional(),
  author: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
  date: z.string().datetime().optional(),
});

function parseId(raw: string | string[]): number | null {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const id = parseInt(str ?? "", 10);
  return Number.isNaN(id) ? null : id;
}

function serializeArticle(row: typeof articlesTable.$inferSelect) {
  return {
    ...row,
    tags: JSON.parse(row.tags) as string[],
    date: row.date,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

router.get("/articles", async (req, res): Promise<void> => {
  const { category, author } = req.query as { category?: string; author?: string };

  let rows = await db.select().from(articlesTable);

  if (category) {
    rows = rows.filter((r) => r.category === category);
  }
  if (author) {
    rows = rows.filter((r) => r.author === author);
  }

  res.json(rows.map(serializeArticle));
});

router.post("/articles", async (req, res): Promise<void> => {
  const parsed = CreateArticleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { title, content, author, category, tags, date } = parsed.data;
  const articleDate = date ?? new Date().toISOString();

  const [row] = await db
    .insert(articlesTable)
    .values({
      title,
      content,
      author,
      category,
      tags: JSON.stringify(tags),
      date: articleDate,
    })
    .returning();

  res.status(201).json(serializeArticle(row!));
});

router.get("/articles/:id", async (req, res): Promise<void> => {
  const id = parseId(req.params["id"] ?? "");
  if (id === null) {
    res.status(400).json({ error: "Invalid article ID" });
    return;
  }

  const [row] = await db.select().from(articlesTable).where(eq(articlesTable.id, id));
  if (!row) {
    res.status(404).json({ error: "Article not found" });
    return;
  }

  res.json(serializeArticle(row));
});

router.put("/articles/:id", async (req, res): Promise<void> => {
  const id = parseId(req.params["id"] ?? "");
  if (id === null) {
    res.status(400).json({ error: "Invalid article ID" });
    return;
  }

  const parsed = UpdateArticleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates: Partial<typeof articlesTable.$inferInsert> = {};
  const { title, content, author, category, tags, date } = parsed.data;

  if (title !== undefined) updates.title = title;
  if (content !== undefined) updates.content = content;
  if (author !== undefined) updates.author = author;
  if (category !== undefined) updates.category = category;
  if (tags !== undefined) updates.tags = JSON.stringify(tags);
  if (date !== undefined) updates.date = date;

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "No fields provided to update" });
    return;
  }

  updates.updatedAt = new Date().toISOString();

  const [row] = await db
    .update(articlesTable)
    .set(updates)
    .where(eq(articlesTable.id, id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Article not found" });
    return;
  }

  res.json(serializeArticle(row));
});

router.delete("/articles/:id", async (req, res): Promise<void> => {
  const id = parseId(req.params["id"] ?? "");
  if (id === null) {
    res.status(400).json({ error: "Invalid article ID" });
    return;
  }

  const [row] = await db
    .delete(articlesTable)
    .where(eq(articlesTable.id, id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Article not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
