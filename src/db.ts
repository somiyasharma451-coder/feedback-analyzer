/**
 * Database utilities for feedback storage and retrieval
 */

export interface Feedback {
	id: string;
	source: string;
	title?: string;
	content: string;
	author?: string;
	url?: string;
	created_at: number;
	sentiment_score?: number;
	sentiment_label?: 'positive' | 'neutral' | 'negative';
	urgency_score?: number;
	value_score?: number;
	themes?: string[];
	summary?: string;
	embedding_id?: string;
	metadata?: Record<string, any>;
}

export interface FeedbackStats {
	id: string;
	date: string;
	source?: string;
	total_count: number;
	positive_count: number;
	neutral_count: number;
	negative_count: number;
	avg_urgency: number;
	avg_value: number;
	top_themes: string[];
	updated_at: number;
}

export class FeedbackDB {
	constructor(private db: D1Database) {}

	async initSchema(): Promise<void> {
		// Schema is created via migrations, but we can verify it exists
		const tables = await this.db.prepare(
			"SELECT name FROM sqlite_master WHERE type='table' AND name='feedback'"
		).first();
		
		if (!tables) {
			console.warn('Feedback table does not exist. Run migrations first.');
		}
	}

	async insertFeedback(feedback: Feedback): Promise<void> {
		await this.db.prepare(`
			INSERT INTO feedback (
				id, source, title, content, author, url, created_at,
				sentiment_score, sentiment_label, urgency_score, value_score,
				themes, summary, embedding_id, metadata
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`).bind(
			feedback.id,
			feedback.source,
			feedback.title || null,
			feedback.content,
			feedback.author || null,
			feedback.url || null,
			feedback.created_at,
			feedback.sentiment_score || null,
			feedback.sentiment_label || null,
			feedback.urgency_score || null,
			feedback.value_score || null,
			feedback.themes ? JSON.stringify(feedback.themes) : null,
			feedback.summary || null,
			feedback.embedding_id || null,
			feedback.metadata ? JSON.stringify(feedback.metadata) : null
		).run();
	}

	async getFeedback(limit: number = 50, offset: number = 0, source?: string): Promise<Feedback[]> {
		let query = 'SELECT * FROM feedback';
		const params: any[] = [];

		if (source) {
			query += ' WHERE source = ?';
			params.push(source);
		}

		query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
		params.push(limit, offset);

		const result = await this.db.prepare(query).bind(...params).all<Feedback>();
		return result.results.map(row => ({
			...row,
			themes: row.themes ? JSON.parse(row.themes as any) : [],
			metadata: row.metadata ? JSON.parse(row.metadata as any) : {}
		}));
	}

	async searchFeedback(searchQuery: string, limit: number = 50): Promise<Feedback[]> {
		const query = `
			SELECT * FROM feedback 
			WHERE content LIKE ? OR title LIKE ?
			ORDER BY created_at DESC 
			LIMIT ?
		`;
		const searchPattern = `%${searchQuery}%`;
		const result = await this.db.prepare(query).bind(searchPattern, searchPattern, limit).all<Feedback>();
		return result.results.map(row => ({
			...row,
			themes: row.themes ? JSON.parse(row.themes as any) : [],
			metadata: row.metadata ? JSON.parse(row.metadata as any) : {}
		}));
	}

	async getFeedbackById(id: string): Promise<Feedback | null> {
		const result = await this.db.prepare('SELECT * FROM feedback WHERE id = ?').bind(id).first<Feedback>();
		if (!result) return null;
		
		return {
			...result,
			themes: result.themes ? JSON.parse(result.themes as any) : [],
			metadata: result.metadata ? JSON.parse(result.metadata as any) : {}
		};
	}

	async getStats(days: number = 7, source?: string): Promise<{
		total: number;
		bySentiment: { positive: number; neutral: number; negative: number };
		avgUrgency: number;
		avgValue: number;
		topThemes: Array<{ theme: string; count: number }>;
		bySource: Record<string, number>;
	}> {
		const cutoffDate = Date.now() - (days * 24 * 60 * 60 * 1000);
		
		let query = 'SELECT * FROM feedback WHERE created_at >= ?';
		const params: any[] = [cutoffDate];

		if (source) {
			query += ' AND source = ?';
			params.push(source);
		}

		const results = await this.db.prepare(query).bind(...params).all<Feedback>();
		const feedbacks = results.results;

		const stats = {
			total: feedbacks.length,
			bySentiment: {
				positive: 0,
				neutral: 0,
				negative: 0
			},
			avgUrgency: 0,
			avgValue: 0,
			topThemes: [] as Array<{ theme: string; count: number }>,
			bySource: {} as Record<string, number>
		};

		const themeCounts: Record<string, number> = {};
		let urgencySum = 0;
		let valueSum = 0;
		let urgencyCount = 0;
		let valueCount = 0;

		for (const feedback of feedbacks) {
			// Count sentiment
			if (feedback.sentiment_label) {
				stats.bySentiment[feedback.sentiment_label]++;
			}

			// Count sources
			stats.bySource[feedback.source] = (stats.bySource[feedback.source] || 0) + 1;

			// Aggregate urgency and value
			if (feedback.urgency_score) {
				urgencySum += feedback.urgency_score;
				urgencyCount++;
			}
			if (feedback.value_score) {
				valueSum += feedback.value_score;
				valueCount++;
			}

			// Count themes
			if (feedback.themes) {
				const themes = Array.isArray(feedback.themes) ? feedback.themes : JSON.parse(feedback.themes as any);
				for (const theme of themes) {
					themeCounts[theme] = (themeCounts[theme] || 0) + 1;
				}
			}
		}

		stats.avgUrgency = urgencyCount > 0 ? urgencySum / urgencyCount : 0;
		stats.avgValue = valueCount > 0 ? valueSum / valueCount : 0;

		// Get top themes
		stats.topThemes = Object.entries(themeCounts)
			.map(([theme, count]) => ({ theme, count }))
			.sort((a, b) => b.count - a.count)
			.slice(0, 10);

		return stats;
	}
}

